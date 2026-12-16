// The Nucleus admin console back end.
// - Wallet sign-in (EIP-191, single-use nonce) for named admins with roles, plus the STEWARD_TOKEN
//   bootstrap (acts as owner, so the first owner wallet can be added and the daily show can upload).
// - Every action is checked against a role and written to an append-only audit log.
// - Admin responses are never cached and never get a wildcard CORS header.
// The console never holds keys or moves funds. Payments stay wallet to wallet on chain.
import { MERCHANTS } from './catalog.mjs';
import { autopilotStatus, runOperator, OPERATORS } from './autopilot.mjs';
import { wallet, now, csv as receiptsCsv, sha256Hex } from './core.mjs';

export const ROLES = ['viewer', 'support', 'moderator', 'steward', 'owner'];
const RANK = Object.fromEntries(ROLES.map((r, i) => [r, i + 1]));

// Minimum role for each permission.
export const PERMS = {
  'overview.read': 'viewer', 'listings.read': 'viewer', 'intents.read': 'viewer', 'shows.read': 'viewer',
  'reports.read': 'viewer', 'merchants.read': 'viewer', 'audit.read': 'viewer', 'settings.read': 'viewer',
  'receipts.read': 'support', 'members.read': 'support', 'reports.close': 'support',
  'listings.moderate': 'moderator', 'intents.cancel': 'moderator', 'members.note': 'moderator',
  'shows.publish': 'steward', 'members.manage': 'steward', 'merchants.manage': 'steward', 'receipts.index': 'steward',
  'receipts.export': 'steward', 'cache.purge': 'steward', 'listings.delete': 'steward', 'audit.export': 'steward', 'admins.read': 'steward',
  'autopilot.read': 'viewer', 'autopilot.run': 'steward',
  'settings.write': 'owner', 'admins.manage': 'owner', 'sessions.manage': 'owner',
};
export const can = (role, perm) => !!PERMS[perm] && (RANK[role] || 0) >= RANK[PERMS[perm]];

export const SETTINGS = {
  listings_paused: { def: '0', check: v => v === '0' || v === '1', help: 'Stop new listings (existing ones stay up).' },
  intents_paused: { def: '0', check: v => v === '0' || v === '1', help: 'Stop new intents and solver quotes.' },
  require_member_to_list: { def: '0', check: v => v === '0' || v === '1', help: 'Only active roster members can list.' },
  genesis_cap: { def: '25', check: v => /^\d{1,4}$/.test(v) && +v >= 1, help: 'Seats in the genesis group.' },
  session_hours: { def: '8', check: v => /^\d{1,2}$/.test(v) && +v >= 1 && +v <= 24, help: 'Admin sign-in lifetime (1 to 24 hours).' },
  site_notice: { def: '', check: v => v.length <= 280, help: 'Banner shown on the marketplace (280 characters max, plain text).' },
  autopilot: { def: '1', check: v => v === '0' || v === '1', help: 'Master switch for the hands-off operators. Off = every operator stops; humans run everything.' },
  autopilot_listings: { def: '1', check: v => v === '0' || v === '1', help: 'Listing reviewer: approve or reject pending listings against policy every 5 minutes.' },
  autopilot_reports: { def: '1', check: v => v === '0' || v === '1', help: 'Report handler: hide listings that reach the report threshold or fail a re-check.' },
  autopilot_show: { def: '1', check: v => v === '0' || v === '1', help: 'Show producer: check and publish the daily show, or write a facts-only episode.' },
  autopilot_watchdog: { def: '1', check: v => v === '0' || v === '1', help: 'Watchdog: check chain, explorer and x402 every 5 minutes and post an automatic notice when the chain is down.' },
  autopilot_report_threshold: { def: '3', check: v => /^\d{1,2}$/.test(v) && +v >= 1, help: 'Separate reports that hide a listing automatically.' },
  blueprint_phase: { def: '1', check: v => /^[1-5]$/.test(v), help: 'Current blueprint phase: 1 Rehearse, 2 Decide, 3 Assure, 4 Launch loop, 5 Extend. Shown on the homepage.' },
  gate_founder_decisions: { def: 'open', check: v => v === 'open' || v === 'closed', help: 'Phase 2 gate: set to closed only when founder decisions are signed.' },
  gate_independent_audit: { def: 'open', check: v => v === 'open' || v === 'closed', help: 'Phase 3 gate: set to closed only when the independent audit findings are fixed or accepted in writing.' },
  gate_legal_review: { def: 'open', check: v => v === 'open' || v === 'closed', help: 'Phase 3 gate: set to closed only when legal review findings are fixed or accepted in writing.' },
  decision_allocation: { def: 'open', check: v => v === 'open' || v === 'decided', help: 'Founder decision: allocation and governance (60/20/10/10 draft).' },
  decision_merchants: { def: 'open', check: v => v === 'open' || v === 'decided', help: 'Founder decision: which businesses are invited first, and on what written terms.' },
  decision_fees: { def: 'open', check: v => v === 'open' || v === 'decided', help: 'Founder decision: marketplace fees, escrow rules and who hears appeals.' },
  decision_privacy: { def: 'open', check: v => v === 'open' || v === 'decided', help: 'Founder decision: what member information is public, private or reviewer-only.' },
  decision_trading: { def: 'open', check: v => v === 'open' || v === 'decided', help: 'Founder decision: whether any trading pool is ever wanted.' },
  autopilot_hold_hours: { def: '24', check: v => /^\d{1,3}$/.test(v) && +v >= 1, help: 'Hours a held listing waits for a human before the reviewer turns it down.' },
};

export async function getSettings(env) {
  const out = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.def]));
  try { for (const r of (await env.DB.prepare('SELECT key,value FROM settings').all()).results) if (r.key in out) out[r.key] = r.value; } catch {}
  return out;
}

// Gate used by the public write routes (listings, intents, quotes).
export async function writeGate(env, signer, kind) {
  const s = await getSettings(env);
  if (kind === 'listing' && s.listings_paused === '1') return { status: 503, error: 'new listings are paused by the stewards' };
  if ((kind === 'intent' || kind === 'quote') && s.intents_paused === '1') return { status: 503, error: 'new intents and quotes are paused by the stewards' };
  let m = null; try { m = await env.DB.prepare('SELECT status FROM members WHERE address=?').bind(signer).first(); } catch {}
  if (m?.status === 'suspended') return { status: 403, error: 'this wallet is suspended on The Nucleus' };
  if (kind === 'listing' && s.require_member_to_list === '1' && m?.status !== 'active') return { status: 403, error: 'listing is open to roster members only right now' };
  return null;
}
export async function merchantPaused(env, slug) {
  try { return (await env.DB.prepare("SELECT status FROM merchant_overrides WHERE slug=?").bind(slug).first())?.status === 'paused'; } catch { return false; }
}
export async function merchantOverrides(env) {
  try { return Object.fromEntries((await env.DB.prepare('SELECT * FROM merchant_overrides').all()).results.map(r => [r.slug, r])); } catch { return {}; }
}

const enc = new TextEncoder();
function sameSecret(a, b) {
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
const ADMIN_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cache-control': 'no-store' };
const ok = (v, status = 200) => Response.json(v, { status, headers: ADMIN_HEADERS });
const no = (error, status = 400) => ok({ error }, status);
const clampInt = (v, d, lo, hi) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

export async function resolveAdmin(req, env) {
  const h = req.headers.get('authorization') || '';
  if (!h.startsWith('Bearer ')) return null;
  const t = h.slice(7);
  if (t.startsWith('adm_') && /^adm_[0-9a-f]{64}$/.test(t)) {
    const r = await env.DB.prepare('SELECT a.address,a.role,a.label,s.expires_at FROM admin_sessions s JOIN admins a ON a.address=s.address WHERE s.token_hash=? AND s.expires_at>? AND a.active=1')
      .bind(await sha256Hex(t), now()).first();
    return r ? { actor: r.address, role: r.role, label: r.label, via: 'wallet', expiresAt: r.expires_at } : null;
  }
  if (env.STEWARD_TOKEN && sameSecret(t, env.STEWARD_TOKEN)) return { actor: 'steward-token', role: 'owner', label: 'Steward token', via: 'token' };
  return null;
}
export async function audit(env, who, action, target = null, detail = null, ip = null) {
  try {
    await env.DB.prepare('INSERT INTO audit_log(at,actor,role,action,target,detail,ip) VALUES(?,?,?,?,?,?,?)')
      .bind(now(), who?.actor || 'anonymous', who?.role || 'none', action, target, detail ? JSON.stringify(detail).slice(0, 4000) : null, ip).run();
  } catch {}
}
// For the older steward-only routes: token or a wallet session with enough role.
export async function requireAdmin(req, env, perm) {
  const who = await resolveAdmin(req, env).catch(() => null);
  return who && can(who.role, perm) ? who : null;
}

function csvRows(cols, rows) {
  const esc = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) || /^[=+\-@\t\r]/.test(s) ? '"' + s.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"' : s; };
  return [cols.join(','), ...rows.map(r => cols.map(c => esc(c === 'at' && r.at ? new Date(r.at * 1000).toISOString() : r[c])).join(','))].join('\n') + '\n';
}
const csvResponse = (body, name) => new Response(body, { headers: { ...ADMIN_HEADERS, 'content-type': 'text/csv;charset=utf-8', 'content-disposition': `attachment; filename="${name}"` } });

async function readiness(env) {
  const owners = (await env.DB.prepare("SELECT COUNT(*) n FROM admins WHERE role='owner' AND active=1").first()).n;
  const addr = k => !!wallet(env[k]);
  const items = [
    ['Steward token secret set', !!env.STEWARD_TOKEN, 'wrangler secret put STEWARD_TOKEN'],
    ['At least one owner wallet', owners > 0, 'Admins tab: add your wallet as owner, then sign in with it'],
    ['x402 payee (X402_PAY_TO) set', addr('X402_PAY_TO'), 'Set X402_PAY_TO to the treasury wallet in wrangler.toml'],
    ['AFK address set', addr('AFK_ADDRESS'), 'Fill AFK_ADDRESS after deployment'],
    ['GDK address set', addr('GDK_ADDRESS'), 'Fill GDK_ADDRESS after deployment'],
    ['NucleusCheckout address set', addr('NUCLEUS_CHECKOUT'), 'Fill NUCLEUS_CHECKOUT after deployment'],
    ['Treasury wallets listed', String(env.TREASURY_ADDRESSES || '').split(',').some(a => wallet(a.trim())), 'Comma-separated TREASURY_ADDRESSES'],
    ['Public origin set', /^https:\/\//.test(env.PUBLIC_ORIGIN || ''), 'PUBLIC_ORIGIN must match the site address members sign on'],
  ].map(([label, done, fix]) => ({ label, done, fix }));
  return { network: env.NETWORK, mainnet: env.NETWORK === 'eip155:8453', liveTrading: env.LIVE_TRADING === 'true', items };
}

// Public (wallet-signed) report endpoint: POST /api/reports
export async function handleReport(req, env, signed) {
  const s = await signed(req, env, 'report-listing'); if (s.error) return no(s.error, 401);
  const listingId = String(s.payload.listing_id || ''), reason = text(s.payload.reason, 500);
  if (!/^[0-9a-f-]{36}$/.test(listingId) || reason.length < 3) return no('listing_id and a reason are required');
  if (!(await env.DB.prepare('SELECT id FROM listings WHERE id=?').bind(listingId).first())) return no('listing not found', 404);
  if (await env.DB.prepare("SELECT id FROM reports WHERE listing_id=? AND reporter=? AND status='open'").bind(listingId, s.signer).first()) return no('you already have an open report on this listing', 409);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO reports(id,listing_id,reporter,reason,status,created_at) VALUES(?,?,?,?,?,?)').bind(id, listingId, s.signer, reason, 'open', now()).run();
  return ok({ id, status: 'open', note: 'Thanks. A steward will review this listing.' }, 201);
}

// Routes under /api/admin/*. ctx: { signed, body, broadcast, indexReceipts, origin, ip }
export async function handleAdmin(req, env, url, ctx) {
  const p = url.pathname.slice('/api/admin'.length), m = req.method, ip = ctx.ip;
  let mm;

  if (m === 'POST' && p === '/login') {
    const s = await ctx.signed(req, env, 'admin-login');
    if (s.error) { await audit(env, null, 'login.failed', null, { reason: s.error }, ip); return no(s.error, 401); }
    if (s.payload?.purpose !== 'admin-login') return no('payload.purpose must be admin-login');
    const a = await env.DB.prepare('SELECT * FROM admins WHERE address=? AND active=1').bind(s.signer).first();
    if (!a) { await audit(env, { actor: s.signer, role: 'none' }, 'login.denied', s.signer, null, ip); return no('this wallet is not an active admin', 403); }
    const st = await getSettings(env), hours = Number(st.session_hours);
    const raw = 'adm_' + [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
    const exp = now() + hours * 3600;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at<=?').bind(now()),
      env.DB.prepare('INSERT INTO admin_sessions(token_hash,address,created_at,expires_at,ip) VALUES(?,?,?,?,?)').bind(await sha256Hex(raw), a.address, now(), exp, ip),
      env.DB.prepare('UPDATE admins SET last_login_at=? WHERE address=?').bind(now(), a.address),
    ]);
    await audit(env, { actor: a.address, role: a.role }, 'login', a.address, { hours }, ip);
    return ok({ token: raw, address: a.address, role: a.role, label: a.label, expiresAt: exp });
  }

  const who = await resolveAdmin(req, env);
  if (!who) return no('sign in required', 401);
  const need = perm => (can(who.role, perm) ? null : no(`your role (${who.role}) cannot do this; needs ${PERMS[perm]}`, 403));
  const log = (action, target, detail) => audit(env, who, action, target, detail, ip);
  const body = async () => (await ctx.body(req)) || {};
  const q = url.searchParams, limit = clampInt(q.get('limit'), 50, 1, 200), offset = clampInt(q.get('offset'), 0, 0, 100000);

  if (m === 'POST' && p === '/logout') {
    const h = (req.headers.get('authorization') || '').slice(7);
    if (who.via === 'wallet') await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash=?').bind(await sha256Hex(h)).run();
    await log('logout', who.actor); return ok({ ok: true });
  }
  if (m === 'GET' && p === '/me') return ok({ ...who, permissions: Object.keys(PERMS).filter(k => can(who.role, k)) });

  if (m === 'GET' && p === '/overview') {
    let e; if ((e = need('overview.read'))) return e;
    const count = (sql, ...b) => env.DB.prepare(sql).bind(...b).all().then(r => r.results);
    const day = now() - 86400;
    const [listings, intents, quotes24, receipts, shows, reports, members, admins, recent] = await Promise.all([
      count('SELECT status, COUNT(*) n FROM listings GROUP BY status'),
      count('SELECT status, COUNT(*) n FROM intents GROUP BY status'),
      count('SELECT COUNT(*) n FROM quotes WHERE created_at>?', day),
      count('SELECT source, token, COUNT(*) n FROM receipts GROUP BY source, token'),
      count('SELECT status, COUNT(*) n FROM shows GROUP BY status'),
      count('SELECT status, COUNT(*) n FROM reports GROUP BY status'),
      count('SELECT tier, status, COUNT(*) n FROM members GROUP BY tier, status'),
      count('SELECT role, COUNT(*) n FROM admins WHERE active=1 GROUP BY role'),
      count('SELECT * FROM audit_log ORDER BY id DESC LIMIT 12'),
    ]);
    return ok({ at: new Date().toISOString(), listings, intents, quotes24h: quotes24[0]?.n || 0, receipts, shows, reports, members, admins, recent, settings: await getSettings(env), readiness: await readiness(env), autopilot: await autopilotStatus(env).catch(() => null) });
  }

  // Listings moderation
  if (m === 'GET' && p === '/listings') {
    let e; if ((e = need('listings.read'))) return e;
    const where = [], b = [];
    if (q.get('status')) { where.push('l.status=?'); b.push(q.get('status')); }
    if (q.get('kind')) { where.push('l.kind=?'); b.push(q.get('kind')); }
    if (q.get('q')) { where.push('(l.title LIKE ? OR l.merchant LIKE ? OR l.seller LIKE ?)'); const s = '%' + text(q.get('q'), 80) + '%'; b.push(s, s, s); }
    const sql = `SELECT l.*, (SELECT COUNT(*) FROM reports r WHERE r.listing_id=l.id AND r.status='open') AS open_reports FROM listings l ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY CASE l.status WHEN 'pending' THEN 0 ELSE 1 END, l.created_at DESC LIMIT ? OFFSET ?`;
    return ok((await env.DB.prepare(sql).bind(...b, limit, offset).all()).results);
  }
  const LISTING_ACTIONS = { approve: "status='live'", hide: "status='hidden'", feature: 'featured=1', unfeature: 'featured=0' };
  if (m === 'POST' && p === '/listings/bulk') {
    let e; if ((e = need('listings.moderate'))) return e;
    const b = await body(); const ids = Array.isArray(b.ids) ? b.ids.filter(x => /^[0-9a-f-]{36}$/.test(x)).slice(0, 100) : [];
    if (!ids.length || !LISTING_ACTIONS[b.action]) return no('ids and action (approve|hide|feature|unfeature) required');
    const note = text(b.note, 500);
    await env.DB.batch(ids.map(id => env.DB.prepare(`UPDATE listings SET ${LISTING_ACTIONS[b.action]}, reviewed_by=?, updated_at=?${note ? ', moderation_note=?' : ''} WHERE id=?`).bind(who.actor, now(), ...(note ? [note] : []), id)));
    for (const id of ids) await ctx.broadcast(env, { type: 'listing', id, status: b.action });
    await log('listings.' + b.action, ids.join(','), { count: ids.length, note }); return ok({ ok: true, count: ids.length });
  }
  if (m === 'POST' && (mm = p.match(/^\/listings\/([0-9a-f-]{36})$/))) {
    const b = await body(), id = mm[1], note = text(b.note, 500);
    const row = await env.DB.prepare('SELECT id,status,title FROM listings WHERE id=?').bind(id).first(); if (!row) return no('listing not found', 404);
    if (b.action === 'delete') {
      let e; if ((e = need('listings.delete'))) return e;
      await env.DB.batch([env.DB.prepare('DELETE FROM listings WHERE id=?').bind(id), env.DB.prepare("UPDATE reports SET status='resolved', resolution='listing deleted', closed_at=?, closed_by=? WHERE listing_id=? AND status='open'").bind(now(), who.actor, id)]);
      await ctx.broadcast(env, { type: 'listing', id, status: 'hide' });
      await log('listings.delete', id, { title: row.title, note }); return ok({ ok: true });
    }
    let e; if ((e = need('listings.moderate'))) return e;
    if (b.action === 'note') { await env.DB.prepare('UPDATE listings SET moderation_note=?, reviewed_by=?, updated_at=? WHERE id=?').bind(note, who.actor, now(), id).run(); await log('listings.note', id, { note }); return ok({ ok: true }); }
    if (!LISTING_ACTIONS[b.action]) return no('action must be approve, hide, feature, unfeature, note or delete');
    await env.DB.prepare(`UPDATE listings SET ${LISTING_ACTIONS[b.action]}, reviewed_by=?, updated_at=?${note ? ', moderation_note=?' : ''} WHERE id=?`).bind(who.actor, now(), ...(note ? [note] : []), id).run();
    await ctx.broadcast(env, { type: 'listing', id, status: b.action });
    await log('listings.' + b.action, id, { from: row.status, note }); return ok({ ok: true });
  }

  // Intents
  if (m === 'GET' && p === '/intents') {
    let e; if ((e = need('intents.read'))) return e;
    const st = q.get('status');
    const rows = (await env.DB.prepare(`SELECT i.*, (SELECT COUNT(*) FROM quotes x WHERE x.intent_id=i.id) AS quote_count FROM intents i ${st ? 'WHERE i.status=?' : ''} ORDER BY i.created_at DESC LIMIT ? OFFSET ?`).bind(...(st ? [st] : []), limit, offset).all()).results;
    return ok(rows);
  }
  if (m === 'POST' && (mm = p.match(/^\/intents\/([0-9a-f-]{36})$/))) {
    let e; if ((e = need('intents.cancel'))) return e;
    const b = await body(); if (b.action !== 'cancel') return no('action must be cancel');
    const r = await env.DB.prepare("UPDATE intents SET status='cancelled' WHERE id=? AND status='open'").bind(mm[1]).run();
    if (!r.meta?.changes) return no('intent is not open', 409);
    await ctx.broadcast(env, { type: 'intent', id: mm[1], status: 'cancelled' });
    await log('intents.cancel', mm[1], { note: text(b.note, 500) }); return ok({ ok: true });
  }

  // Reports
  if (m === 'GET' && p === '/reports') {
    let e; if ((e = need('reports.read'))) return e;
    const st = q.get('status') || 'open';
    return ok((await env.DB.prepare('SELECT r.*, l.title AS listing_title, l.status AS listing_status, l.seller FROM reports r LEFT JOIN listings l ON l.id=r.listing_id WHERE r.status=? ORDER BY r.created_at DESC LIMIT ? OFFSET ?').bind(st, limit, offset).all()).results);
  }
  if (m === 'POST' && (mm = p.match(/^\/reports\/([0-9a-f-]{36})$/))) {
    let e; if ((e = need('reports.close'))) return e;
    const b = await body(); if (!['resolve', 'dismiss'].includes(b.action)) return no('action must be resolve or dismiss');
    const rep = await env.DB.prepare("SELECT * FROM reports WHERE id=? AND status='open'").bind(mm[1]).first(); if (!rep) return no('report is not open', 409);
    const stmts = [env.DB.prepare('UPDATE reports SET status=?, resolution=?, closed_at=?, closed_by=? WHERE id=?').bind(b.action === 'resolve' ? 'resolved' : 'dismissed', text(b.resolution, 500), now(), who.actor, mm[1])];
    if (b.hideListing) { if ((e = need('listings.moderate'))) return e; stmts.push(env.DB.prepare("UPDATE listings SET status='hidden', reviewed_by=?, updated_at=?, moderation_note=? WHERE id=?").bind(who.actor, now(), 'hidden after report: ' + text(b.resolution, 400), rep.listing_id)); }
    await env.DB.batch(stmts);
    if (b.hideListing) await ctx.broadcast(env, { type: 'listing', id: rep.listing_id, status: 'hide' });
    await log('reports.' + b.action, mm[1], { listing: rep.listing_id, hideListing: !!b.hideListing, resolution: text(b.resolution, 500) }); return ok({ ok: true });
  }

  // Daily show
  if (m === 'GET' && p === '/shows') {
    let e; if ((e = need('shows.read'))) return e;
    return ok((await env.DB.prepare('SELECT day,status,source,created_at,body FROM shows ORDER BY day DESC LIMIT ? OFFSET ?').bind(limit, offset).all()).results);
  }
  if (m === 'POST' && (mm = p.match(/^\/shows\/(\d{4}-\d{2}-\d{2})$/))) {
    let e; if ((e = need('shows.publish'))) return e;
    const b = await body(), day = mm[1];
    if (!(await env.DB.prepare('SELECT day FROM shows WHERE day=?').bind(day).first())) return no('no episode for that day', 404);
    if (b.action === 'approve') await env.DB.prepare("UPDATE shows SET status='approved' WHERE day=?").bind(day).run();
    else if (b.action === 'unpublish') await env.DB.prepare("UPDATE shows SET status='draft' WHERE day=?").bind(day).run();
    else if (b.action === 'edit') { if (typeof b.body !== 'string' || !b.body.trim() || b.body.length > 20000) return no('body required (20,000 characters max)'); await env.DB.prepare("UPDATE shows SET body=?, status='draft', source=source||' (edited)' WHERE day=?").bind(b.body, day).run(); }
    else if (b.action === 'delete') await env.DB.prepare('DELETE FROM shows WHERE day=?').bind(day).run();
    else return no('action must be approve, unpublish, edit or delete');
    await log('shows.' + b.action, day, b.action === 'edit' ? { chars: b.body.length } : null); return ok({ ok: true });
  }

  // Members (genesis roster)
  if (m === 'GET' && p === '/members') {
    let e; if ((e = need('members.read'))) return e;
    const where = [], b = [];
    if (q.get('status')) { where.push('status=?'); b.push(q.get('status')); }
    if (q.get('tier')) { where.push('tier=?'); b.push(q.get('tier')); }
    if (q.get('q')) { where.push('(address LIKE ? OR label LIKE ?)'); const s = '%' + text(q.get('q'), 80) + '%'; b.push(s, s); }
    const rows = (await env.DB.prepare(`SELECT * FROM members ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY tier, created_at LIMIT ? OFFSET ?`).bind(...b, limit, offset).all()).results;
    const cap = Number((await getSettings(env)).genesis_cap), used = (await env.DB.prepare("SELECT COUNT(*) n FROM members WHERE tier='genesis'").first()).n;
    return ok({ members: rows, genesis: { cap, used, open: Math.max(0, cap - used) } });
  }
  const genesisFull = async (except = null) => {
    const cap = Number((await getSettings(env)).genesis_cap);
    const used = (await env.DB.prepare("SELECT COUNT(*) n FROM members WHERE tier='genesis' AND address<>?").bind(except || '').first()).n;
    return used >= cap ? `the genesis group is full (${used} of ${cap})` : null;
  };
  if (m === 'POST' && p === '/members') {
    let e; if ((e = need('members.manage'))) return e;
    const b = await body(), addr = wallet(b.address); if (!addr) return no('valid wallet address required');
    const tier = b.tier === 'genesis' ? 'genesis' : 'member';
    if (tier === 'genesis') { const full = await genesisFull(); if (full) return no(full, 409); }
    if (await env.DB.prepare('SELECT address FROM members WHERE address=?').bind(addr).first()) return no('already on the roster', 409);
    await env.DB.prepare('INSERT INTO members(address,label,tier,status,note,added_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').bind(addr, text(b.label, 80), tier, 'active', text(b.note, 500), who.actor, now(), now()).run();
    await log('members.add', addr, { tier, label: text(b.label, 80) }); return ok({ ok: true, address: addr, tier }, 201);
  }
  if (m === 'POST' && (mm = p.match(/^\/members\/(0x[0-9a-fA-F]{40})$/))) {
    const b = await body(), addr = wallet(mm[1]);
    const row = await env.DB.prepare('SELECT * FROM members WHERE address=?').bind(addr).first(); if (!row) return no('not on the roster', 404);
    let e;
    if (b.action === 'note') { if ((e = need('members.note'))) return e; await env.DB.prepare('UPDATE members SET note=?, updated_at=? WHERE address=?').bind(text(b.note, 500), now(), addr).run(); }
    else {
      if ((e = need('members.manage'))) return e;
      if (b.action === 'suspend') {
        const stmts = [env.DB.prepare("UPDATE members SET status='suspended', note=CASE WHEN ?<>'' THEN ? ELSE note END, updated_at=? WHERE address=?").bind(text(b.note, 500), text(b.note, 500), now(), addr)];
        if (b.hideListings) stmts.push(env.DB.prepare("UPDATE listings SET status='hidden', reviewed_by=?, updated_at=?, moderation_note='seller suspended' WHERE seller=? AND status='live'").bind(who.actor, now(), addr));
        await env.DB.batch(stmts);
      } else if (b.action === 'reinstate') await env.DB.prepare("UPDATE members SET status='active', updated_at=? WHERE address=?").bind(now(), addr).run();
      else if (b.action === 'tier') {
        const tier = b.tier === 'genesis' ? 'genesis' : 'member';
        if (tier === 'genesis' && row.tier !== 'genesis') { const full = await genesisFull(addr); if (full) return no(full, 409); }
        await env.DB.prepare('UPDATE members SET tier=?, updated_at=? WHERE address=?').bind(tier, now(), addr).run();
      } else if (b.action === 'remove') await env.DB.prepare('DELETE FROM members WHERE address=?').bind(addr).run();
      else return no('action must be note, suspend, reinstate, tier or remove');
    }
    await log('members.' + b.action, addr, { note: text(b.note, 500), tier: b.tier, hideListings: !!b.hideListings }); return ok({ ok: true });
  }

  // Merchants (catalog plus overrides)
  if (m === 'GET' && p === '/merchants') {
    let e; if ((e = need('merchants.read'))) return e;
    const ov = await merchantOverrides(env);
    const counts = {};
    for (const r of (await env.DB.prepare('SELECT merchant, status, COUNT(*) n FROM listings GROUP BY merchant, status').all()).results) (counts[r.merchant] ||= {})[r.status] = r.n;
    return ok(MERCHANTS.map(mc => ({ ...mc, checkout: ov[mc.slug]?.status || 'active', adminNote: ov[mc.slug]?.note || '', listings: counts[mc.slug] || {} })));
  }
  if (m === 'POST' && (mm = p.match(/^\/merchants\/([a-z0-9-]{1,60})$/))) {
    let e; if ((e = need('merchants.manage'))) return e;
    if (!MERCHANTS.some(x => x.slug === mm[1])) return no('unknown merchant', 404);
    const b = await body(); if (!['pause', 'resume', 'note'].includes(b.action)) return no('action must be pause, resume or note');
    const cur = (await merchantOverrides(env))[mm[1]] || { status: 'active', note: '' };
    const status = b.action === 'pause' ? 'paused' : b.action === 'resume' ? 'active' : cur.status;
    const note = b.action === 'note' || b.note ? text(b.note, 500) : cur.note;
    await env.DB.prepare('INSERT INTO merchant_overrides(slug,status,note,updated_by,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET status=excluded.status, note=excluded.note, updated_by=excluded.updated_by, updated_at=excluded.updated_at').bind(mm[1], status, note, who.actor, now()).run();
    await log('merchants.' + b.action, mm[1], { note }); return ok({ ok: true, status });
  }

  // Receipts
  if (m === 'GET' && p === '/receipts') {
    let e; if ((e = need('receipts.read'))) return e;
    const where = [], b = [];
    if (q.get('source')) { where.push('source=?'); b.push(q.get('source')); }
    if (q.get('q')) { where.push('(lower(payer) LIKE ? OR lower(payee) LIKE ? OR lower(tx_hash) LIKE ?)'); const s = '%' + text(q.get('q'), 80).toLowerCase() + '%'; b.push(s, s, s); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const [rows, totals] = await Promise.all([
      env.DB.prepare(`SELECT * FROM receipts ${w} ORDER BY created_at DESC LIMIT ? OFFSET ?`).bind(...b, limit, offset).all(),
      env.DB.prepare(`SELECT source, token, COUNT(*) n, GROUP_CONCAT(amount_atomic) amounts FROM receipts ${w} GROUP BY source, token`).bind(...b).all(),
    ]);
    return ok({ receipts: rows.results, totals: totals.results.map(t => ({ source: t.source, token: t.token, count: t.n, totalAtomic: String(t.amounts || '').split(',').filter(Boolean).reduce((s, x) => s + BigInt(x), 0n).toString() })) });
  }
  if (m === 'GET' && p === '/receipts.csv') {
    let e; if ((e = need('receipts.export'))) return e;
    const rows = (await env.DB.prepare('SELECT * FROM receipts ORDER BY created_at').all()).results;
    await log('receipts.export', null, { rows: rows.length }); return csvResponse(receiptsCsv(rows), 'nucleus-receipts-all.csv');
  }
  if (m === 'POST' && p === '/receipts/index') {
    let e; if ((e = need('receipts.index'))) return e;
    try { const n = await ctx.indexReceipts(env); await log('receipts.index', null, { indexed: n }); return ok({ indexed: n }); } catch (x) { return no('indexing failed: ' + String(x.message).slice(0, 200), 502); }
  }

  // Contract explainer cache
  if (m === 'POST' && p === '/cache/explain') {
    let e; if ((e = need('cache.purge'))) return e;
    const b = await body(), a = wallet(b.address); if (!a) return no('valid contract address required');
    const deleted = await caches.default.delete(new Request(ctx.origin + '/api/contract/explain?a=' + a.toLowerCase() + '&n=' + env.NETWORK)).catch(() => false);
    await log('cache.purge', a, { deleted }); return ok({ ok: true, deleted });
  }

  // Settings
  if (m === 'GET' && p === '/autopilot') { let e; if ((e = need('autopilot.read'))) return e; return ok(await autopilotStatus(env)); }
  if (m === 'POST' && p === '/autopilot/run') {
    let e; if ((e = need('autopilot.run'))) return e;
    const b = await ctx.body(req); const name = String(b?.operator || '');
    if (!OPERATORS[name]) return no('unknown operator');
    const r = await runOperator(env, name, ctx.autopilotDeps || {}, { force: true });
    await log('autopilot.run', name, { ok: r.ok }); return ok(r);
  }
  if (m === 'GET' && p === '/settings') {
    let e; if ((e = need('settings.read'))) return e;
    const vals = await getSettings(env);
    return ok(Object.entries(SETTINGS).map(([key, s]) => ({ key, value: vals[key], default: s.def, help: s.help })));
  }
  if (m === 'POST' && p === '/settings') {
    let e; if ((e = need('settings.write'))) return e;
    const b = await body(), key = String(b.key || ''), value = key === 'site_notice' ? text(b.value, 280) : String(b.value ?? '');
    if (!SETTINGS[key]) return no('unknown setting');
    if (!SETTINGS[key].check(value)) return no('invalid value for ' + key);
    const before = (await getSettings(env))[key];
    await env.DB.prepare('INSERT INTO settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at').bind(key, value, who.actor, now()).run();
    await log('settings.set', key, { before, after: value }); return ok({ ok: true, key, value });
  }

  // Admin accounts and sessions
  if (m === 'GET' && p === '/admins') {
    let e; if ((e = need('admins.read'))) return e;
    const [admins, sessions] = await Promise.all([
      env.DB.prepare('SELECT * FROM admins ORDER BY active DESC, created_at').all(),
      env.DB.prepare('SELECT address, COUNT(*) n, MAX(expires_at) until FROM admin_sessions WHERE expires_at>? GROUP BY address').bind(now()).all(),
    ]);
    const live = Object.fromEntries(sessions.results.map(s => [s.address, s]));
    return ok(admins.results.map(a => ({ ...a, sessions: live[a.address]?.n || 0, sessionUntil: live[a.address]?.until || null })));
  }
  const ownersLeft = async except => (await env.DB.prepare("SELECT COUNT(*) n FROM admins WHERE role='owner' AND active=1 AND address<>?").bind(except).first()).n;
  if (m === 'POST' && p === '/admins') {
    let e; if ((e = need('admins.manage'))) return e;
    const b = await body(), addr = wallet(b.address); if (!addr) return no('valid wallet address required');
    if (!ROLES.includes(b.role)) return no('role must be one of ' + ROLES.join(', '));
    if (await env.DB.prepare('SELECT address FROM admins WHERE address=?').bind(addr).first()) return no('already an admin; change the role instead', 409);
    await env.DB.prepare('INSERT INTO admins(address,role,label,active,added_by,created_at) VALUES(?,?,?,1,?,?)').bind(addr, b.role, text(b.label, 80), who.actor, now()).run();
    await log('admins.add', addr, { role: b.role, label: text(b.label, 80) }); return ok({ ok: true, address: addr, role: b.role }, 201);
  }
  if (m === 'POST' && (mm = p.match(/^\/admins\/(0x[0-9a-fA-F]{40})$/))) {
    let e; if ((e = need('admins.manage'))) return e;
    const b = await body(), addr = wallet(mm[1]);
    const a = await env.DB.prepare('SELECT * FROM admins WHERE address=?').bind(addr).first(); if (!a) return no('not an admin', 404);
    const losingOwner = a.role === 'owner' && a.active && (b.action === 'deactivate' || (b.action === 'role' && b.role !== 'owner'));
    if (losingOwner && (await ownersLeft(addr)) === 0) return no('keep at least one active owner: add another owner first', 409);
    if (b.action === 'role') { if (!ROLES.includes(b.role)) return no('role must be one of ' + ROLES.join(', ')); await env.DB.prepare('UPDATE admins SET role=? WHERE address=?').bind(b.role, addr).run(); }
    else if (b.action === 'deactivate') await env.DB.batch([env.DB.prepare('UPDATE admins SET active=0 WHERE address=?').bind(addr), env.DB.prepare('DELETE FROM admin_sessions WHERE address=?').bind(addr)]);
    else if (b.action === 'activate') await env.DB.prepare('UPDATE admins SET active=1 WHERE address=?').bind(addr).run();
    else if (b.action === 'revoke-sessions') await env.DB.prepare('DELETE FROM admin_sessions WHERE address=?').bind(addr).run();
    else return no('action must be role, deactivate, activate or revoke-sessions');
    await log('admins.' + b.action, addr, { from: a.role, to: b.role }); return ok({ ok: true });
  }
  if (m === 'POST' && p === '/sessions/revoke-all') {
    let e; if ((e = need('sessions.manage'))) return e;
    const r = await env.DB.prepare('DELETE FROM admin_sessions').run();
    await log('sessions.revoke-all', null, { revoked: r.meta?.changes || 0 }); return ok({ ok: true, revoked: r.meta?.changes || 0 });
  }

  // Audit log
  if (m === 'GET' && p === '/audit') {
    let e; if ((e = need('audit.read'))) return e;
    const where = [], b = [];
    if (q.get('actor')) { where.push('actor LIKE ?'); b.push('%' + text(q.get('actor'), 80) + '%'); }
    if (q.get('action')) { where.push('action LIKE ?'); b.push(text(q.get('action'), 60) + '%'); }
    return ok((await env.DB.prepare(`SELECT * FROM audit_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...b, limit, offset).all()).results);
  }
  if (m === 'GET' && p === '/audit.csv') {
    let e; if ((e = need('audit.export'))) return e;
    const rows = (await env.DB.prepare('SELECT * FROM audit_log ORDER BY id').all()).results;
    await log('audit.export', null, { rows: rows.length });
    return csvResponse(csvRows(['id', 'at', 'actor', 'role', 'action', 'target', 'detail', 'ip'], rows), 'nucleus-audit-log.csv');
  }

  return no('not found', 404);
}
export { csvRows };
