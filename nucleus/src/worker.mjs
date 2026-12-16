import { masterApi } from './master/venue.mjs';
export { MasterVenue } from './master/venue.mjs';
// The Nucleus Worker: marketplace for goods & services, NFTs / digital assets and token trading.
// Non-custodial by design. No private keys, no balances held, no orders executed on anyone's behalf.
import { DurableObject } from 'cloudflare:workers';
import { assets, MERCHANTS, NATIVE_LISTINGS, RAILS, DEED_CATEGORIES, permission } from './catalog.mjs';
import { payRequest, swapLink, recoverSigner, validListing, validIntent, csv, now, wallet, tokenAddress, checkoutIface } from './core.mjs';
import { withPayment, paymentRequired } from './x402.mjs';
import { handleMcp } from './mcp.mjs';
import { explainContract } from './explain.mjs';
import { html, appJs } from './page.mjs';
import { handleAdmin, handleReport, requireAdmin, audit, writeGate, merchantPaused, merchantOverrides, getSettings } from './admin.mjs';
import { adminHtml, adminJs } from './admin-page.mjs';
import { deployHtml, deployJs, deployKeccakJs } from './deploy-page.mjs';
import { benchmarkHtml } from './benchmark-page.mjs';
import { runSchedule } from './autopilot.mjs';
import { blueprint, REHEARSAL_KINDS, AI_DOOR_CLOSED, TRADING_CLOSED } from './blueprint.mjs';
import qrcode from 'qrcode-generator';

export function qrSvg(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 4, scalable: true }); }

const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY' };
const json = (v, status = 200, extra = {}) => Response.json(v, { status, headers: { ...SEC, 'access-control-allow-origin': '*', ...extra } });
const bad = (msg, status = 400) => json({ error: msg }, status);
// Steward routes accept the STEWARD_TOKEN (acts as owner) or a signed-in admin wallet with enough role.
const ADMIN_CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

async function body(req) { try { const t = await req.text(); if (t.length > 20000) return null; return JSON.parse(t); } catch { return null; } }

async function consumeNonce(env, nonce) {
  const r = await env.DB.prepare('DELETE FROM nonces WHERE nonce=? AND expires_at>? RETURNING nonce').bind(nonce, now()).first();
  return !!r;
}
async function signed(req, env, action) {
  const b = await body(req); if (!b) return { error: 'invalid JSON' };
  const signer = await recoverSigner(env.PUBLIC_ORIGIN, env.CHAIN_ID, action, b);
  if (!signer) return { error: 'bad signature' };
  if (!(await consumeNonce(env, b.nonce))) return { error: 'nonce expired or used' };
  return { signer, payload: b.payload };
}
async function broadcast(env, event) {
  try { await env.FEED.get(env.FEED.idFromName('main')).fetch('https://feed/publish', { method: 'POST', body: JSON.stringify(event) }); } catch {}
}

async function rpc(env, method, params) {
  const r = await fetch(env.BASE_RPC_URL, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(6000) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
}
async function reserves(env) {
  const treasuries = String(env.TREASURY_ADDRESSES || '').split(',').map(wallet).filter(Boolean);
  const out = { network: env.NETWORK, at: new Date().toISOString(), method: 'live eth_call balanceOf/totalSupply against ' + env.NETWORK, tokens: [] };
  for (const sym of ['AFK', 'GDK', 'USDC']) {
    const addr = tokenAddress(env, sym);
    if (!addr) { out.tokens.push({ symbol: sym, status: 'not deployed' }); continue; }
    try {
      const supply = sym === 'USDC' ? null : BigInt(await rpc(env, 'eth_call', [{ to: addr, data: '0x18160ddd' }, 'latest'])).toString();
      const held = [];
      for (const t of treasuries) held.push({ wallet: t, balanceAtomic: BigInt(await rpc(env, 'eth_call', [{ to: addr, data: '0x70a08231' + t.slice(2).toLowerCase().padStart(64, '0') }, 'latest'])).toString() });
      out.tokens.push({ symbol: sym, address: addr, totalSupplyAtomic: supply, treasuries: held });
    } catch { out.tokens.push({ symbol: sym, address: addr, status: 'rpc unavailable' }); }
  }
  out.note = 'Shows what treasury wallets hold on chain. It is not an audited proof of reserves and does not net liabilities.';
  return out;
}

// Pull Receipt events from NucleusCheckout into D1 (called by cron and on demand by stewards).
async function indexReceipts(env) {
  const checkout = wallet(env.NUCLEUS_CHECKOUT); if (!checkout) return 0;
  const topic = checkoutIface.getEvent('Receipt').topicHash;
  const latest = BigInt(await rpc(env, 'eth_blockNumber', []));
  const from = latest > 9000n ? latest - 9000n : 0n;
  const logs = await rpc(env, 'eth_getLogs', [{ address: checkout, topics: [topic], fromBlock: '0x' + from.toString(16), toBlock: '0x' + latest.toString(16) }]);
  let n = 0;
  for (const l of logs) {
    const ev = checkoutIface.parseLog(l);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO receipts(id,source,payer,payee,token,amount_atomic,tx_hash,network,memo,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(l.transactionHash + ':' + Number(l.logIndex), 'checkout', ev.args.payer, ev.args.payout, ev.args.token, ev.args.amount.toString(), l.transactionHash, env.NETWORK, 'deed:' + ev.args.deedMemory + ' purpose:' + ev.args.purpose, now()).run();
    n += r.meta?.changes || 0;
  }
  return n;
}

// What the autopilot operators may call. Read-only chain access and the receipts indexer; nothing that signs or pays.
const autopilotDeps = env => ({ rpc, broadcast, indexReceipts, explain: a => explainContract({ address: a, network: env.NETWORK, rpc: (mm, pp) => rpc(env, mm, pp) }) });

const listings = (env, kind) => env.DB.prepare(`SELECT * FROM listings WHERE status='live' ${kind ? 'AND kind=?' : ''} ORDER BY featured DESC, created_at DESC LIMIT 200`).bind(...(kind ? [kind] : [])).all().then(r => r.results);
const intents = env => env.DB.prepare(`SELECT i.*, (SELECT json_group_array(json_object('solver',q.solver,'price_atomic',q.price_atomic,'route',json(q.route))) FROM quotes q WHERE q.intent_id=i.id) AS quotes FROM intents i WHERE status='open' AND expires_at>? ORDER BY created_at DESC LIMIT 200`).bind(now()).all().then(r => r.results.map(x => ({ ...x, want: JSON.parse(x.want), quotes: JSON.parse(x.quotes || '[]') })));

async function runCron(env, cron, at = new Date()) {
  if (cron === '23 * * * *') {
    await env.DB.batch([env.DB.prepare('DELETE FROM nonces WHERE expires_at<=?').bind(now()), env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at<=?').bind(now()), env.DB.prepare("UPDATE intents SET status='expired' WHERE status='open' AND expires_at<=?").bind(now())]);
    try { await indexReceipts(env); } catch {}
  }
  await runSchedule(env, cron, autopilotDeps(env), at);
}

// Visit-driven ticks: on accounts with no free cron slots, site traffic drives the same schedule.
// Each slot is claimed atomically in settings so only one request per window runs it.
const TICKS = [['tick_fast', 300, '*/5 * * * *'], ['tick_hourly', 3600, '23 * * * *']];
async function visitTick(env) {
  if (env.VISIT_TICKS === 'false') return;
  for (const [key, every, cron] of TICKS) {
    try {
      const t = now();
      await env.DB.prepare("INSERT OR IGNORE INTO settings (key,value,updated_by,updated_at) VALUES (?,'0','autopilot:tick',?)").bind(key, t).run();
      const r = await env.DB.prepare("UPDATE settings SET value=?, updated_at=? WHERE key=? AND CAST(value AS INTEGER)<=?").bind(String(t), t, key, t - every).run();
      if (r.meta?.changes) await runCron(env, cron);
    } catch {}
  }
}

export default {
  async fetch(req, env, ctx) {
    if (ctx?.waitUntil && env.DB) ctx.waitUntil(visitTick(env));
    const url = new URL(req.url), p = url.pathname, m = req.method;
    if (m === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type,authorization,PAYMENT-SIGNATURE', 'access-control-expose-headers': 'PAYMENT-REQUIRED,PAYMENT-RESPONSE' } });
    // Public writes and admin sign-in share the strict limiter; signed-in admin actions get their own, larger bucket.
    if (m === 'POST') {
      const adminAction = p.startsWith('/api/admin/') && p !== '/api/admin/login' && env.ADMIN_LIMITER;
      const lim = adminAction ? env.ADMIN_LIMITER : env.LIMITER;
      if (lim) { const { success } = await lim.limit({ key: req.headers.get('cf-connecting-ip') || 'anon' }); if (!success) return bad('slow down', 429); }
    }
    try {
      if (p.startsWith('/marketplace/v1/') || p === '/marketplace/ws') return await masterApi(req, env);
      if (m === 'GET' && p === '/') return new Response(html(env, blueprint(await getSettings(env))), { headers: { ...SEC, 'content-type': 'text/html;charset=utf-8', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:; frame-ancestors 'none'" } });
      if (m === 'GET' && (p === '/admin' || p === '/admin/')) return new Response(adminHtml(env), { headers: { ...SEC, 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'content-security-policy': ADMIN_CSP } });
      if (m === 'GET' && (p === '/benchmark' || p === '/benchmark/')) return new Response(benchmarkHtml(), { headers: { ...SEC, 'content-type': 'text/html;charset=utf-8', 'cache-control': 'public, max-age=300', 'content-security-policy': ADMIN_CSP } });
      if (m === 'GET' && (p === '/deploy' || p === '/deploy/')) return new Response(deployHtml(), { headers: { ...SEC, 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'content-security-policy': ADMIN_CSP } });
      if (m === 'GET' && p === '/deploy.js') return new Response(deployJs, { headers: { ...SEC, 'content-type': 'text/javascript;charset=utf-8', 'cache-control': 'no-store' } });
      if (m === 'GET' && p === '/deploy-keccak.js') return new Response(deployKeccakJs, { headers: { ...SEC, 'content-type': 'text/javascript;charset=utf-8', 'cache-control': 'public, max-age=3600' } });
      if (m === 'GET' && p === '/admin.js') return new Response(adminJs, { headers: { ...SEC, 'content-type': 'text/javascript;charset=utf-8', 'cache-control': 'no-store' } });
      if (p.startsWith('/api/admin/')) return await handleAdmin(req, env, url, { signed, body, broadcast, indexReceipts, autopilotDeps: autopilotDeps(env), origin: url.origin, ip: req.headers.get('cf-connecting-ip') || null });
      if (m === 'POST' && p === '/api/reports') return await handleReport(req, env, signed);
      if (m === 'GET' && (p === '/blueprint' || p === '/blueprint/')) return Response.redirect(url.origin + '/blueprint.pdf', 302);
      if (m === 'GET' && p === '/app.js') return new Response(appJs, { headers: { ...SEC, 'content-type': 'text/javascript;charset=utf-8' } });
      if (m === 'GET' && p === '/api/health') { const st = await getSettings(env); const auto = st.site_notice ? null : (await env.DB.prepare("SELECT value FROM settings WHERE key='auto_notice'").first().catch(() => null))?.value; return json({ ok: true, network: env.NETWORK, liveTrading: env.LIVE_TRADING === 'true', mode: env.NETWORK === 'eip155:8453' ? 'mainnet' : 'test koins (Base Sepolia)', notice: st.site_notice || auto || null, listingsOpen: st.listings_paused !== '1', intentsOpen: st.intents_paused !== '1' }); }
      if (m === 'GET' && p === '/api/blueprint') return json(blueprint(await getSettings(env)));
      if (m === 'GET' && p === '/api/merchants') { const ov = await merchantOverrides(env); return json(MERCHANTS.map(x => ({ ...x, checkout: ov[x.slug]?.status || 'active' }))); }
      if (m === 'GET' && p === '/api/assets') return json(assets(env).filter(a => !url.searchParams.get('layer') || a.layer === url.searchParams.get('layer')));
      if (m === 'GET' && p === '/api/native') return json(NATIVE_LISTINGS);
      if (m === 'GET' && p === '/api/rails') return json(RAILS);
      if (m === 'GET' && p === '/api/deeds') return json(DEED_CATEGORIES);
      if (m === 'GET' && p === '/api/permissions') return json(permission({ symbol: url.searchParams.get('symbol'), jurisdiction: url.searchParams.get('jurisdiction') || 'US' }));
      if ((p === '/api/pay-request' || p === '/api/pay-request.svg') && await merchantPaused(env, url.searchParams.get('merchant'))) return bad('this merchant has paused QR checkout for now', 409);
      if (m === 'GET' && p === '/api/pay-request') { try { return json(payRequest(env, Object.fromEntries(url.searchParams))); } catch (e) { return bad(e.message); } }
      if (m === 'GET' && p === '/api/pay-request.svg') {
        let r; try { r = payRequest(env, Object.fromEntries(url.searchParams)); } catch (e) { return bad(e.message); }
        // Until the checkout is deployed, the QR opens this page's preview so nothing can be paid by mistake.
        const target = r.uri || url.origin + '/?preview=' + encodeURIComponent(url.search);
        return new Response(qrSvg(target), { headers: { ...SEC, 'content-type': 'image/svg+xml', 'cache-control': 'no-store' } });
      }
      if (m === 'GET' && p === '/api/contract/explain') {
        const network = url.searchParams.get('network') || env.NETWORK;
        if (network !== env.NETWORK) return bad('this Nucleus reads ' + env.NETWORK + ' only');
        const cacheKey = new Request(url.origin + '/api/contract/explain?a=' + String(url.searchParams.get('address')).toLowerCase() + '&n=' + network);
        const hit = await caches.default.match(cacheKey); if (hit) return hit;
        try {
          const res = json(await explainContract({ address: url.searchParams.get('address'), network, rpc: (mm, pp) => rpc(env, mm, pp) }), 200, { 'cache-control': 'public, max-age=600' });
          await caches.default.put(cacheKey, res.clone()); return res;
        } catch (e) { return bad(e.message); }
      }
      if (m === 'GET' && p === '/api/swap') return json({ ready: false, gated: true, reason: TRADING_CLOSED });
      if (m === 'GET' && p === '/api/reserves') return json(await reserves(env));
      if (m === 'GET' && p === '/api/x402') return json(paymentRequired(env, url.origin + '/api/x402/market', 'The Nucleus machine market snapshot'));
      if (m === 'GET' && p === '/api/x402/market') return withPayment(req, env, 'The Nucleus machine market snapshot', async () => ({ at: new Date().toISOString(), assets: assets(env), native: NATIVE_LISTINGS, listings: await listings(env), intents: await intents(env) }), {
        onSettled: async r => { await env.DB.prepare('INSERT OR IGNORE INTO receipts(id,source,payer,payee,token,amount_atomic,tx_hash,network,memo,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(r.tx || crypto.randomUUID(), 'x402', r.payer, r.payee, r.token, r.amount, r.tx, r.network, '/api/x402/market', now()).run(); },
      });
      if (m === 'POST' && p === '/mcp') {
        const msg = await body(req); if (!msg) return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
        const ctx = { env, origin: url.origin, settings: await getSettings(env), explain: a => explainContract({ address: a, network: env.NETWORK, rpc: (mm, pp) => rpc(env, mm, pp) }), intents: () => intents(env), listings: k => listings(env, k) };
        const out = Array.isArray(msg) ? (await Promise.all(msg.map(x => handleMcp(x, ctx)))).filter(Boolean) : await handleMcp(msg, ctx);
        return out == null || (Array.isArray(out) && !out.length) ? new Response(null, { status: 202 }) : json(out);
      }
      if (m === 'GET' && p === '/ws') return env.FEED.get(env.FEED.idFromName('main')).fetch(req);

      if (m === 'GET' && p === '/api/auth/nonce') {
        const nonce = crypto.randomUUID().replace(/-/g, '');
        await env.DB.prepare('INSERT INTO nonces(nonce,expires_at) VALUES(?,?)').bind(nonce, now() + 600).run();
        return json({ nonce, expiresIn: 600 });
      }
      if (m === 'GET' && p === '/api/listings') return json(await listings(env, url.searchParams.get('kind')));
      if (m === 'POST' && p === '/api/listings') {
        const s = await signed(req, env, 'create-listing'); if (s.error) return bad(s.error, 401);
        const g = await writeGate(env, s.signer, 'listing'); if (g) return bad(g.error, g.status);
        if (!REHEARSAL_KINDS.includes(s.payload?.kind)) return bad(AI_DOOR_CLOSED, 403);
        if (!['AFK', 'GDK'].includes(s.payload?.token)) return bad('Rehearsal listings use AFK or GDK test koins only. The marketplace is not open for real money.', 403);
        const e = validListing(s.payload); if (e.length) return bad('invalid: ' + e.join(', '));
        const x = s.payload, idv = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO listings(id,kind,merchant,title,description,price_atomic,token,standard,contract,token_id,royalty_bps,seller,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .bind(idv, x.kind, x.merchant, x.title, x.description || '', String(x.price_atomic), x.token, x.standard || null, x.contract || null, x.token_id ? String(x.token_id) : null, Number(x.royalty_bps || 0), s.signer, 'pending', now()).run();
        return json({ id: idv, status: 'pending', note: 'New listings are checked against marketplace policy (usually within 5 minutes) before they go live.' }, 201);
      }
      let mm;
      if (m === 'POST' && (mm = p.match(/^\/api\/listings\/([0-9a-f-]{36})\/(approve|hide)$/))) {
        const who = await requireAdmin(req, env, 'listings.moderate'); if (!who) return bad('steward only', 403);
        await env.DB.prepare('UPDATE listings SET status=?, reviewed_by=?, updated_at=? WHERE id=?').bind(mm[2] === 'approve' ? 'live' : 'hidden', who.actor, now(), mm[1]).run();
        await audit(env, who, 'listings.' + mm[2], mm[1], null, req.headers.get('cf-connecting-ip'));
        await broadcast(env, { type: 'listing', id: mm[1], status: mm[2] });
        return json({ ok: true });
      }
      if (m === 'GET' && p === '/api/intents') return json(await intents(env));
      if (m === 'POST' && (p === '/api/intents' || /^\/api\/intents\/[0-9a-f-]{36}\/quotes$/.test(p))) return bad(AI_DOOR_CLOSED, 403);
      if (m === 'POST' && p === '/api/intents') {
        const s = await signed(req, env, 'post-intent'); if (s.error) return bad(s.error, 401);
        const g = await writeGate(env, s.signer, 'intent'); if (g) return bad(g.error, g.status);
        const e = validIntent(s.payload); if (e.length) return bad('invalid: ' + e.join(', '));
        const x = s.payload, idv = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO intents(id,owner,want,max_atomic,token,expires_at,status,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(idv, s.signer, JSON.stringify(x.want), String(x.max_atomic), x.token, now() + Number(x.ttl_seconds), 'open', now()).run();
        await broadcast(env, { type: 'intent', id: idv, want: x.want, max_atomic: String(x.max_atomic), token: x.token });
        return json({ id: idv, status: 'open' }, 201);
      }
      if (m === 'POST' && (mm = p.match(/^\/api\/intents\/([0-9a-f-]{36})\/quotes$/))) {
        const s = await signed(req, env, 'quote-intent'); if (s.error) return bad(s.error, 401);
        const g = await writeGate(env, s.signer, 'quote'); if (g) return bad(g.error, g.status);
        const it = await env.DB.prepare("SELECT * FROM intents WHERE id=? AND status='open' AND expires_at>?").bind(mm[1], now()).first();
        if (!it) return bad('intent not open', 404);
        if (!/^\d{1,40}$/.test(String(s.payload.price_atomic)) || BigInt(s.payload.price_atomic) > BigInt(it.max_atomic)) return bad('quote above intent max');
        const route = JSON.stringify(s.payload.route || {}); if (route.length > 2000) return bad('route too large');
        const qid = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO quotes(id,intent_id,solver,price_atomic,route,created_at) VALUES(?,?,?,?,?,?)').bind(qid, mm[1], s.signer, String(s.payload.price_atomic), route, now()).run();
        await broadcast(env, { type: 'quote', intent: mm[1], solver: s.signer, price_atomic: String(s.payload.price_atomic) });
        return json({ id: qid }, 201);
      }
      if (m === 'POST' && (mm = p.match(/^\/api\/intents\/([0-9a-f-]{36})\/(filled|cancelled)$/))) {
        const s = await signed(req, env, 'close-intent'); if (s.error) return bad(s.error, 401);
        const r = await env.DB.prepare("UPDATE intents SET status=? WHERE id=? AND owner=? AND status='open'").bind(mm[2], mm[1], s.signer).run();
        return r.meta?.changes ? json({ ok: true }) : bad('not your open intent', 403);
      }
      if (m === 'GET' && p === '/api/receipts.csv') {
        const payer = wallet(url.searchParams.get('payer')); if (!payer) return bad('payer wallet required');
        const rows = (await env.DB.prepare('SELECT * FROM receipts WHERE lower(payer)=lower(?) OR lower(payee)=lower(?) ORDER BY created_at').bind(payer, payer).all()).results;
        return new Response(csv(rows), { headers: { ...SEC, 'content-type': 'text/csv;charset=utf-8', 'content-disposition': `attachment; filename="nucleus-receipts-${payer}.csv"` } });
      }
      if (m === 'POST' && p === '/api/receipts/index') { const who = await requireAdmin(req, env, 'receipts.index'); if (!who) return bad('steward only', 403); const n = await indexReceipts(env); await audit(env, who, 'receipts.index', null, { indexed: n }, req.headers.get('cf-connecting-ip')); return json({ indexed: n }); }
      if (m === 'GET' && p === '/api/show') return json(await env.DB.prepare("SELECT day,body,source FROM shows WHERE status='approved' ORDER BY day DESC LIMIT 1").first() || { day: null, body: 'No approved episode yet.' });
      if (m === 'POST' && p === '/api/show') {
        const who = await requireAdmin(req, env, 'shows.publish'); if (!who) return bad('steward only', 403);
        const b = await body(req); if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b.day) || typeof b.body !== 'string' || b.body.length > 20000) return bad('day and body required');
        await env.DB.prepare("INSERT INTO shows(day,body,source,status,created_at) VALUES(?,?,?,'draft',?) ON CONFLICT(day) DO UPDATE SET body=excluded.body, source=excluded.source, status='draft'").bind(b.day, b.body, String(b.source || 'unknown').slice(0, 200), now()).run();
        await audit(env, who, 'shows.upload', b.day, { source: String(b.source || '').slice(0, 200), chars: b.body.length }, req.headers.get('cf-connecting-ip'));
        return json({ day: b.day, status: 'draft' });
      }
      if (m === 'POST' && (mm = p.match(/^\/api\/show\/(\d{4}-\d{2}-\d{2})\/approve$/))) {
        const who = await requireAdmin(req, env, 'shows.publish'); if (!who) return bad('steward only', 403);
        await env.DB.prepare("UPDATE shows SET status='approved' WHERE day=?").bind(mm[1]).run();
        await audit(env, who, 'shows.approve', mm[1], null, req.headers.get('cf-connecting-ip'));
        return json({ ok: true });
      }
      return bad('not found', 404);
    } catch (e) {
      return bad('server error', 500);
    }
  },
  // Hands-off operators (src/autopilot.mjs). The hourly janitor still expires intents, clears nonces and
  // sessions and indexes receipts even when the autopilot switch is off.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(env, event.cron, new Date(event.scheduledTime || Date.now())));
  },
};

// Live feed: intents, quotes and listing changes pushed over WebSocket (hibernation API).
export class NucleusFeed extends DurableObject {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/publish') { const msg = await req.text(); for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch {} } return new Response('ok'); }
    if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ type: 'hello', schema: { intent: { id: 'uuid', want: 'object', max_atomic: 'string', token: 'AFK|GDK|USDC' }, quote: { intent: 'uuid', solver: 'address', price_atomic: 'string' }, listing: { id: 'uuid', status: 'approve|hide' } } }));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, msg) { if (msg === 'ping') ws.send('pong'); }
  webSocketClose(ws, code) { try { ws.close(code, 'bye'); } catch {} }
}
