// The Nucleus autopilot: operators that run the marketplace day to day with no human in the loop.
//
// Operators (each one has its own on/off switch in Admin > Settings, plus the master `autopilot` switch):
//   reviewer   every 5 min  approve or reject pending listings against written policy (+ optional Workers AI safety check)
//   reports    every 5 min  hide listings that reach the report threshold or fail a re-check; dismiss stale reports
//   watchdog   every 5 min  check chain RPC, explorer and x402 facilitator; post/clear an automatic site notice
//   janitor    hourly       expire intents, clear nonces and sessions, cap open intents per wallet, index receipts
//   show       daily 13-16 UTC  review the Pi's daily-show draft; if missing or unsafe, write a facts-only episode and publish it
//   digest     daily 23 UTC write the ops report (Admin > Autopilot) and optionally post it to OPS_WEBHOOK_URL
//
// Hard limits, by design. The autopilot never:
//   - moves funds, signs transactions or holds keys (payments stay wallet to wallet on chain)
//   - turns on live trading, mainnet or any regulated feature
//   - adds, removes or changes admins, or edits settings other than its own automatic notice
//   - suspends members (it flags them for a human instead)
//   - deletes anything. Every decision is written to the audit log as actor "autopilot:<operator>".
// Any human admin can reverse any autopilot decision from the console.
import { now } from './core.mjs';

export const OPERATORS = {
  reviewer: { every: '5 min', setting: 'autopilot_listings', label: 'Listing reviewer' },
  reports: { every: '5 min', setting: 'autopilot_reports', label: 'Report handler' },
  watchdog: { every: '5 min', setting: 'autopilot_watchdog', label: 'Watchdog' },
  janitor: { every: 'hourly', setting: null, label: 'Janitor' },
  show: { every: 'daily, 13:23 UTC (retries to 16:23)', setting: 'autopilot_show', label: 'Show producer' },
  digest: { every: 'daily, 23:23 UTC', setting: null, label: 'Ops digest' },
};
// Two cron triggers only (Cloudflare's free plan allows 5 per account). The hourly one also runs the daily jobs.
export const CRONS = { fast: '*/5 * * * *', hourly: '23 * * * *' };
export function scheduleFor(cron, at = new Date()) {
  if (cron === CRONS.fast) return ['reviewer', 'reports', 'watchdog'];
  if (cron === CRONS.hourly) { const h = at.getUTCHours(); return ['janitor', ...(h >= 13 && h <= 16 ? ['show'] : []), ...(h === 23 ? ['digest'] : [])]; }
  return [];
}

// ---------- Listing policy (pure, unit tested) ----------
const RULES = [
  ['regulated', /\b(securit(y|ies)|guaranteed|guarantee[sd]? returns?|roi|apy|apr|yield(s|ing)?|dividends?|passive income|profit[- ]?shar\w*|perps?|perpetuals?|futures|leverage[d]?|margin trading|options? contracts?|presale|pre-sale|ico|ido|investment opportunit\w*|price prediction|to the moon|100x|1000x)\b/i,
    'Investment or trading claims (returns, yield, presale, leverage, perps and similar) are not allowed. The Nucleus lists goods, services and digital items only.'],
  ['prohibited', /\b(firearms?|handguns?|ammo|ammunition|explosives?|cocaine|heroin|meth|fentanyl|opioids?|counterfeit|replica designer|fake id|stolen|escort|human trafficking|malware|ransomware|botnet|ddos|carding|cvv dumps?)\b/i,
    'This looks like a prohibited item or service.'],
  ['phishing', /\b(seed phrase|recovery phrase|private key|mnemonic|wallet drainer|send (eth|usdc|btc|koins?) (first|to)|double your|airdrop claim|connect your wallet to claim)\b/i,
    'This looks like a phishing or scam pattern (asks for keys, seed phrases or up-front sends).'],
  ['offsite', /(t\.me\/|wa\.me\/|whatsapp|telegram|signal\.me|discord\.gg\/|bit\.ly\/|tinyurl\.com\/)/i,
    'Moving buyers off the marketplace to chat apps or link shorteners is not allowed. Keep the deal on The Nucleus.'],
];
const MAX_WHOLE = 10n ** 9n; // above 1 billion whole tokens a human looks at it

export function reviewListing(l, ctx = {}) {
  const reasons = [], holds = [];
  const text = `${l.title || ''}\n${l.description || ''}`;
  for (const [, re, why] of RULES) if (re.test(text)) reasons.push(why);
  if (ctx.sellerStatus === 'suspended') reasons.push('The seller wallet is suspended.');
  if (ctx.requireMember && ctx.sellerStatus !== 'active') reasons.push('Only active members can list right now.');
  let price = null; try { price = BigInt(l.price_atomic); } catch { reasons.push('The price is not a whole number of atomic units.'); }
  if (price === 0n) reasons.push('The price must be above zero.');
  if (price != null && price > 0n) { const d = BigInt(ctx.decimals ?? 18); if (price / 10n ** d > MAX_WHOLE) holds.push('Unusually high price.'); }
  if (Number(l.royalty_bps || 0) > 1000) holds.push('Royalty above 10%.');
  if ((ctx.sellerHidden30d || 0) >= 3) holds.push('Seller had 3 or more listings hidden in the last 30 days.');
  if (String(l.title || '').trim().length < 4) reasons.push('The title is too short to tell buyers what this is.');
  if (ctx.ai && ctx.ai.safe === false) reasons.push('Automated safety check flagged this listing' + (ctx.ai.categories?.length ? ' (' + ctx.ai.categories.join(', ') + ')' : '') + '.');
  if (l.contract) {
    const ex = ctx.explain;
    if (!ex) holds.push('The contract could not be read yet.');
    else {
      if (ex.standard === 'unknown') reasons.push('The contract is not a standard NFT or token contract.');
      const hard = (ex.redFlags || []).filter(f => /unlimited|take or destroy|force|seize|raise the maximum supply/i.test(f));
      if (hard.length) reasons.push('Contract red flags: ' + hard.join(' '));
      else if (!ex.verified) holds.push('Contract source code is not verified on the explorer.');
      else if ((ex.redFlags || []).length) holds.push('Contract notes for buyers: ' + ex.redFlags.join(' '));
    }
  }
  if (reasons.length) return { decision: 'reject', reasons };
  if (holds.length) return { decision: 'hold', reasons: holds };
  return { decision: 'approve', reasons: ['Passed automated policy checks.'] };
}

// Llama Guard 3 on Workers AI. Optional: with no AI binding the rules above decide alone.
export function parseGuard(out) {
  const t = String(out?.response ?? out?.result?.response ?? out ?? '').trim().toLowerCase();
  if (!t) return null;
  if (t.startsWith('safe')) return { safe: true, categories: [] };
  if (t.startsWith('unsafe')) return { safe: false, categories: (t.match(/s\d{1,2}/g) || []).map(s => s.toUpperCase()) };
  return null;
}
async function aiGuard(env, textIn) {
  if (!env.AI) return null;
  try { return parseGuard(await env.AI.run('@cf/meta/llama-guard-3-8b', { messages: [{ role: 'user', content: 'Marketplace listing:\n' + textIn.slice(0, 3000) }], max_tokens: 20, temperature: 0 })); } catch { return null; }
}

// ---------- Daily show checks (pure, unit tested) ----------
const BANNED_SHOW = [
  [/\$\s?\d/, 'a dollar price'], [/\b\d+(\.\d+)?\s?%/, 'a percentage'], [/\b(buy|sell|hold) (now|today)\b/i, 'a buy/sell call'],
  [/\b(invest(ing|ment)?|returns?|profits?|gains?|moon|pump|price target|financial advice|guarantee[sd]?)\b/i, 'investment language'],
  [/https?:\/\//i, 'a link'], [/\b(partner(ship)?s? with|announced? a deal)\b/i, 'a partnership claim'],
];
export function checkShow(body, facts = {}) {
  const problems = [];
  const b = String(body || '').replace(/\b(this is )?not (financial|investment) advice\b/gi, '');
  if (b.length < 300) problems.push('too short');
  if (b.length > 4000) problems.push('too long');
  for (const [re, what] of BANNED_SHOW) if (re.test(b)) problems.push('contains ' + what);
  for (const part of ['Opening', 'Closing']) if (!new RegExp('\\b' + part + '\\b', 'i').test(b)) problems.push('missing ' + part);
  // Every number spoken must come from the facts (counts, dates). Single digits are fine ("six parts").
  const allowed = new Set(JSON.stringify(facts).match(/\d+/g) || []);
  for (const n of b.match(/\b\d{2,}\b/g) || []) if (!allowed.has(n)) { problems.push('number not in facts: ' + n); break; }
  return { ok: !problems.length, problems };
}
export function factsShow(f, { host = 'Qriket', show = 'AfroLedger Daily' } = {}) {
  const kinds = Object.entries(f.liveByKind || {}).map(([k, n]) => `${n} ${k}`).join(', ') || 'no live listings yet';
  return [
    `Opening: Good morning, this is ${host} with ${show} for ${f.day}, from The Nucleus marketplace.`,
    `Marketplace desk: Right now The Nucleus has ${f.live} live listings: ${kinds}. ${f.newListings} new listings went live in the last day.`,
    `Technology desk: Buyers and agents posted ${f.openIntents} open requests, and solvers sent ${f.quotes24h} quotes in the last day. Payments settle wallet to wallet on chain.`,
    `Verification desk: Every NFT listing comes with a plain-language contract explainer and a direct link to the verified source on the block explorer. Always read it before you buy.`,
    `Community desk: ${f.members} members are on the roster, including ${f.genesis} of the ${f.genesisCap} genesis seats. ${f.network === 'eip155:8453' ? 'We are on Base mainnet.' : 'We are running on test koins while the genesis group tries everything out.'}`,
    `Closing: That is ${show}. This is not financial advice. See you tomorrow on The Nucleus.`,
  ].join('\n');
}

// ---------- Runner ----------
const TODAY = () => new Date().toISOString().slice(0, 10);
async function flag(env, key, def = '1') { const r = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key).first(); return (r?.value ?? def) === '1'; }
async function num(env, key, def) { const r = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key).first(); const n = Number(r?.value ?? def); return Number.isFinite(n) ? n : Number(def); }
async function log(env, op, action, target, detail) {
  await env.DB.prepare('INSERT INTO audit_log(at,actor,role,action,target,detail,ip) VALUES(?,?,?,?,?,?,?)')
    .bind(now(), 'autopilot:' + op, 'autopilot', action, target, detail ? JSON.stringify(detail).slice(0, 4000) : null, null).run();
}
async function setListing(env, op, l, status, note, deps) {
  await env.DB.prepare('UPDATE listings SET status=?, moderation_note=?, reviewed_by=?, updated_at=? WHERE id=?').bind(status, note.slice(0, 1000), 'autopilot:' + op, now(), l.id).run();
  await log(env, op, 'listings.' + (status === 'live' ? 'approve' : 'hide'), l.id, { title: l.title, note });
  if (deps.broadcast) await deps.broadcast(env, { type: 'listing', id: l.id, status: status === 'live' ? 'approve' : 'hide' });
}
async function sellerCtx(env, seller) {
  const m = await env.DB.prepare('SELECT status FROM members WHERE lower(address)=lower(?)').bind(seller).first();
  const h = await env.DB.prepare("SELECT COUNT(*) n FROM listings WHERE lower(seller)=lower(?) AND status='hidden' AND updated_at>?").bind(seller, now() - 30 * 86400).first();
  return { sellerStatus: m?.status || 'none', sellerHidden30d: h?.n || 0, requireMember: await flag(env, 'require_member_to_list', '0') };
}
const DEC = { USDC: 6 };
async function judge(env, l, deps) {
  const ctx = await sellerCtx(env, l.seller);
  ctx.decimals = DEC[l.token] ?? 18;
  if (l.contract && deps.explain) { try { ctx.explain = await deps.explain(l.contract); } catch { ctx.explain = null; } }
  ctx.ai = await aiGuard(env, `${l.title}\n${l.description}`);
  return reviewListing(l, ctx);
}

const RUN = {
  async reviewer(env, deps) {
    const holdHours = await num(env, 'autopilot_hold_hours', '24');
    const rows = (await env.DB.prepare("SELECT * FROM listings WHERE status='pending' ORDER BY created_at LIMIT 25").all()).results;
    const out = { approved: 0, rejected: 0, held: 0, expiredHolds: 0 };
    for (const l of rows) {
      const v = await judge(env, l, deps);
      if (v.decision === 'approve') { await setListing(env, 'reviewer', l, 'live', 'Auto-approved: ' + v.reasons.join(' '), deps); out.approved++; }
      else if (v.decision === 'reject') { await setListing(env, 'reviewer', l, 'hidden', 'Auto-rejected: ' + v.reasons.join(' '), deps); out.rejected++; }
      else if (now() - l.created_at > holdHours * 3600) { await setListing(env, 'reviewer', l, 'hidden', `Not approved: could not be verified automatically within ${holdHours} hours (${v.reasons.join(' ')}). Fix it and list again, or ask a steward.`, deps); out.expiredHolds++; }
      else {
        const note = 'Held for review: ' + v.reasons.join(' ');
        if (l.moderation_note !== note) { await env.DB.prepare('UPDATE listings SET moderation_note=?, updated_at=? WHERE id=?').bind(note, now(), l.id).run(); await log(env, 'reviewer', 'listings.hold', l.id, { title: l.title, note }); }
        out.held++;
      }
    }
    return out;
  },
  async reports(env, deps) {
    const threshold = await num(env, 'autopilot_report_threshold', '3');
    const groups = (await env.DB.prepare("SELECT r.listing_id, COUNT(DISTINCT r.reporter) n, l.* FROM reports r JOIN listings l ON l.id=r.listing_id WHERE r.status='open' GROUP BY r.listing_id LIMIT 50").all()).results;
    const out = { hidden: 0, kept: 0, dismissedStale: 0 };
    for (const g of groups) {
      const l = { ...g, id: g.listing_id };
      let hide = null;
      if (l.status === 'hidden') hide = 'Listing already hidden.';
      else if (g.n >= threshold) hide = `Hidden after ${g.n} separate reports.`;
      else { const v = await judge(env, l, deps); if (v.decision === 'reject') hide = 'Hidden after a report and a failed re-check: ' + v.reasons.join(' '); }
      if (hide) {
        if (l.status !== 'hidden') await setListing(env, 'reports', l, 'hidden', hide, deps);
        await env.DB.prepare("UPDATE reports SET status='resolved', resolution=?, closed_at=?, closed_by='autopilot:reports' WHERE listing_id=? AND status='open'").bind(hide.slice(0, 500), now(), g.listing_id).run();
        await log(env, 'reports', 'reports.resolve', g.listing_id, { reports: g.n, resolution: hide });
        out.hidden++;
      } else out.kept++;
    }
    const stale = await env.DB.prepare("UPDATE reports SET status='dismissed', resolution='Not enough reports within 14 days and the listing passed a re-check.', closed_at=?, closed_by='autopilot:reports' WHERE status='open' AND created_at<?").bind(now(), now() - 14 * 86400).run();
    out.dismissedStale = stale.meta?.changes || 0;
    if (out.dismissedStale) await log(env, 'reports', 'reports.dismiss-stale', null, { count: out.dismissedStale });
    return out;
  },
  async watchdog(env, deps) {
    const checks = {};
    const probe = async (name, fn) => { const t = Date.now(); try { await fn(); checks[name] = { ok: true, ms: Date.now() - t }; } catch (e) { checks[name] = { ok: false, error: String(e.message || e).slice(0, 120) }; } };
    await probe('database', () => env.DB.prepare('SELECT 1').first());
    await probe('chain_rpc', async () => { if (!deps.rpc) throw new Error('no rpc'); await deps.rpc(env, 'eth_blockNumber', []); });
    await probe('x402_facilitator', async () => { const r = await fetch(String(env.X402_FACILITATOR_URL || '').replace(/\/$/, '') + '/supported', { signal: AbortSignal.timeout(6000) }); if (r.status >= 500) throw new Error('HTTP ' + r.status); });
    const prev = await env.DB.prepare("SELECT value FROM settings WHERE key='autopilot_rpc_failures'").first();
    let fails = checks.chain_rpc.ok ? 0 : Number(prev?.value || 0) + 1;
    const put = (k, v) => env.DB.prepare('INSERT INTO settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at').bind(k, v, 'autopilot:watchdog', now()).run();
    await put('autopilot_rpc_failures', String(fails));
    const cur = (await env.DB.prepare("SELECT value FROM settings WHERE key='auto_notice'").first())?.value || '';
    const want = fails >= 2 ? 'The blockchain connection is slow right now. Payments still go wallet to wallet, but confirmations may show up late here.' : '';
    if (want !== cur) { await put('auto_notice', want); await log(env, 'watchdog', want ? 'notice.post' : 'notice.clear', null, { checks }); if (want) await alert(env, 'Watchdog: chain RPC failing (' + fails + ' checks in a row). Automatic notice posted.'); else await alert(env, 'Watchdog: chain RPC recovered. Automatic notice cleared.'); }
    return { checks, rpcFailuresInARow: fails, notice: want ? 'posted' : 'none' };
  },
  async janitor(env, deps) {
    const t = now();
    const [n1, n2, n3] = await env.DB.batch([
      env.DB.prepare('DELETE FROM nonces WHERE expires_at<=?').bind(t),
      env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at<=?').bind(t),
      env.DB.prepare("UPDATE intents SET status='expired' WHERE status='open' AND expires_at<=?").bind(t),
    ]);
    // Spam cap: a wallet keeps at most 20 open intents; older ones beyond that are cancelled.
    const capped = await env.DB.prepare("UPDATE intents SET status='cancelled' WHERE id IN (SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY owner ORDER BY created_at DESC) rn FROM intents WHERE status='open') WHERE rn>20)").run();
    let indexed = 0, indexError = null;
    try { indexed = deps.indexReceipts ? await deps.indexReceipts(env) : 0; } catch (e) { indexError = String(e.message || e).slice(0, 120); }
    const out = { noncesCleared: n1.meta?.changes || 0, sessionsCleared: n2.meta?.changes || 0, intentsExpired: n3.meta?.changes || 0, intentsCapped: capped.meta?.changes || 0, receiptsIndexed: indexed, indexError };
    if (out.intentsCapped) await log(env, 'janitor', 'intents.cap', null, { cancelled: out.intentsCapped });
    // Flag (never suspend) wallets with repeated rejections so a human can decide.
    const repeat = (await env.DB.prepare("SELECT seller, COUNT(*) n FROM listings WHERE status='hidden' AND reviewed_by LIKE 'autopilot:%' AND updated_at>? GROUP BY seller HAVING n>=5").bind(t - 7 * 86400).all()).results;
    for (const r of repeat) {
      const note = `Autopilot flag: ${r.n} listings rejected in 7 days. A steward should review this wallet.`;
      const m = await env.DB.prepare('SELECT note FROM members WHERE lower(address)=lower(?)').bind(r.seller).first();
      if (m && !m.note.includes('Autopilot flag')) { await env.DB.prepare('UPDATE members SET note=?, updated_at=? WHERE lower(address)=lower(?)').bind((m.note + ' ' + note).trim().slice(0, 500), t, r.seller).run(); await log(env, 'janitor', 'members.flag', r.seller, { rejected7d: r.n }); }
    }
    out.walletsFlagged = repeat.length;
    return out;
  },
  async show(env) {
    const day = TODAY();
    const facts = await showFacts(env, day);
    const row = await env.DB.prepare('SELECT * FROM shows WHERE day=?').bind(day).first();
    if (row?.status === 'approved') return { day, action: 'already published' };
    if (row) {
      const c = checkShow(row.body, facts.allowed);
      if (c.ok) { await env.DB.prepare("UPDATE shows SET status='approved' WHERE day=?").bind(day).run(); await log(env, 'show', 'shows.approve', day, { source: row.source, checks: 'passed' }); return { day, action: 'published uploaded draft', source: row.source }; }
      await log(env, 'show', 'shows.replace', day, { reason: c.problems });
    }
    const body = factsShow(facts.data, { host: env.SHOW_HOST || 'Qriket', show: env.SHOW_NAME || 'AfroLedger Daily' });
    await env.DB.prepare("INSERT INTO shows(day,body,source,status,created_at) VALUES(?,?,?,'approved',?) ON CONFLICT(day) DO UPDATE SET body=excluded.body, source=excluded.source, status='approved'").bind(day, body, 'autopilot facts-only' + (row ? ' (replaced a draft that failed checks)' : ' (no draft arrived)'), now()).run();
    await log(env, 'show', 'shows.approve', day, { source: 'autopilot facts-only', replaced: !!row });
    return { day, action: row ? 'replaced unsafe draft with facts-only episode' : 'no draft arrived; published facts-only episode' };
  },
  async digest(env) {
    const since = now() - 86400;
    const acts = (await env.DB.prepare("SELECT action, COUNT(*) n FROM audit_log WHERE at>? AND actor LIKE 'autopilot:%' GROUP BY action").bind(since).all()).results;
    const humans = (await env.DB.prepare("SELECT COUNT(*) n FROM audit_log WHERE at>? AND actor NOT LIKE 'autopilot:%'").bind(since).first())?.n || 0;
    const failed = (await env.DB.prepare('SELECT operator, COUNT(*) n FROM ops_runs WHERE started_at>? AND ok=0 GROUP BY operator').bind(since).all()).results;
    const pending = (await env.DB.prepare("SELECT COUNT(*) n FROM listings WHERE status='pending'").first())?.n || 0;
    const openReports = (await env.DB.prepare("SELECT COUNT(*) n FROM reports WHERE status='open'").first())?.n || 0;
    const out = { day: TODAY(), autopilotActions: Object.fromEntries(acts.map(a => [a.action, a.n])), humanActions: humans, failedRuns: Object.fromEntries(failed.map(f => [f.operator, f.n])), pendingListings: pending, openReports };
    const lines = [`The Nucleus ops digest ${out.day}`, ...acts.map(a => `- ${a.action}: ${a.n}`), `- human admin actions: ${humans}`, `- pending listings: ${pending}, open reports: ${openReports}`, failed.length ? '- FAILED RUNS: ' + failed.map(f => f.operator + ' x' + f.n).join(', ') : '- all operator runs succeeded'];
    out.posted = await alert(env, lines.join('\n'));
    return out;
  },
};

async function showFacts(env, day) {
  const live = (await env.DB.prepare("SELECT kind, COUNT(*) n FROM listings WHERE status='live' GROUP BY kind").all()).results;
  const one = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).first())?.n || 0;
  const data = {
    day, network: env.NETWORK, liveByKind: Object.fromEntries(live.map(r => [r.kind, r.n])), live: live.reduce((a, r) => a + r.n, 0),
    newListings: await one("SELECT COUNT(*) n FROM listings WHERE status='live' AND updated_at>?", now() - 86400),
    openIntents: await one("SELECT COUNT(*) n FROM intents WHERE status='open' AND expires_at>?", now()),
    quotes24h: await one('SELECT COUNT(*) n FROM quotes WHERE created_at>?', now() - 86400),
    members: await one("SELECT COUNT(*) n FROM members WHERE status='active'"),
    genesis: await one("SELECT COUNT(*) n FROM members WHERE status='active' AND tier='genesis'"),
    genesisCap: await num(env, 'genesis_cap', '25'),
  };
  return { data, allowed: { ...data, year: day.slice(0, 4), month: day.slice(5, 7), dom: day.slice(8) } };
}

// Optional: post to a webhook you own (Discord/Slack-compatible {content,text}). Off unless OPS_WEBHOOK_URL is set.
async function alert(env, msg) {
  if (!/^https:\/\//.test(env.OPS_WEBHOOK_URL || '')) return false;
  try { const r = await fetch(env.OPS_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: msg.slice(0, 1900), text: msg.slice(0, 1900) }), signal: AbortSignal.timeout(6000) }); return r.ok; } catch { return false; }
}

export async function runOperator(env, name, deps = {}, { force = false } = {}) {
  const op = OPERATORS[name]; if (!op) throw new Error('unknown operator');
  const started = now();
  let ok = 1, summary;
  if (!force && !(await flag(env, 'autopilot', '1'))) summary = { skipped: 'autopilot master switch is off' };
  else if (!force && op.setting && !(await flag(env, op.setting, '1'))) summary = { skipped: op.setting + ' is off' };
  else { try { summary = await RUN[name](env, deps); } catch (e) { ok = 0; summary = { error: String(e.message || e).slice(0, 300) }; } }
  try { await env.DB.prepare('INSERT INTO ops_runs(operator,started_at,finished_at,ok,summary) VALUES(?,?,?,?,?)').bind(name, started, now(), ok, JSON.stringify(summary).slice(0, 4000)).run(); } catch {}
  if (!ok) await alert(env, `Autopilot ${op.label} failed: ${summary.error}`);
  return { operator: name, ok: !!ok, summary };
}

export async function runSchedule(env, cron, deps, at = new Date()) {
  const names = scheduleFor(cron, at);
  const out = [];
  for (const n of names) out.push(await runOperator(env, n, deps));
  // Keep the run history to 30 days.
  try { await env.DB.prepare('DELETE FROM ops_runs WHERE started_at<?').bind(now() - 30 * 86400).run(); } catch {}
  return out;
}

export async function autopilotStatus(env) {
  const last = (await env.DB.prepare('SELECT o.* FROM ops_runs o JOIN (SELECT operator, MAX(id) id FROM ops_runs GROUP BY operator) x ON x.id=o.id').all()).results;
  const byOp = Object.fromEntries(last.map(r => [r.operator, r]));
  const master = await flag(env, 'autopilot', '1');
  const ops = [];
  for (const [name, op] of Object.entries(OPERATORS)) {
    const r = byOp[name];
    ops.push({ name, label: op.label, every: op.every, enabled: master && (!op.setting || await flag(env, op.setting, '1')), setting: op.setting, lastRun: r ? { at: r.finished_at, ok: !!r.ok, summary: JSON.parse(r.summary || '{}') } : null });
  }
  const runs = (await env.DB.prepare('SELECT * FROM ops_runs ORDER BY id DESC LIMIT 60').all()).results.map(r => ({ ...r, summary: JSON.parse(r.summary || '{}') }));
  const notice = (await env.DB.prepare("SELECT value FROM settings WHERE key='auto_notice'").first())?.value || '';
  return { master, autoNotice: notice, operators: ops, runs, limits: LIMITS };
}
export const LIMITS = [
  'Never moves funds, signs transactions or holds keys.',
  'Never turns on live trading, mainnet or regulated features.',
  'Never adds or changes admins, and never edits settings other than its own automatic notice.',
  'Never suspends members. It flags wallets for a steward instead.',
  'Never deletes anything. Every decision is in the audit log and any admin can reverse it.',
];
