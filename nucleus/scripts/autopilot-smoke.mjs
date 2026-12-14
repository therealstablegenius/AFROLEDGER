// End-to-end check of the hands-off operators against a running local `npm run dev` (local D1 only).
// Run from nucleus/: NUCLEUS_URL=http://127.0.0.1:8799 STEWARD_TOKEN=localsteward node scripts/autopilot-smoke.mjs
// Never point this at production: it creates test listings, reports and a show draft.
import { Wallet } from 'ethers';
import { signedMessage } from '../src/core.mjs';
const B = process.env.NUCLEUS_URL || 'http://127.0.0.1:8799', CHAIN = '84532', STEW = process.env.STEWARD_TOKEN || 'localsteward';
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(B)) { console.error('Refusing to run against a non-local URL.'); process.exit(2); }
let pass = 0; const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else { pass++; console.log('ok  ', m); } };
const call = async (p, { method = 'GET', body, auth } = {}) => { const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + auth } : {}) }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
const sign = async (w, action, payload) => { const { j } = await call('/api/auth/nonce'); return { nonce: j.nonce, payload, signature: await w.signMessage(await signedMessage(B, CHAIN, action, j.nonce, payload)) }; };
const tick = () => fetch(B + '/__scheduled?cron=' + encodeURIComponent('*/5 * * * *')).then(r => r.status);
const set = (key, value) => call('/api/admin/settings', { method: 'POST', auth: STEW, body: { key, value } });
const list = async (w, title, description) => (await call('/api/listings', { method: 'POST', body: await sign(w, 'create-listing', { kind: 'good', title, description, merchant: 'nonstop-beatz', token: 'AFK', price_atomic: '5000000000000000000' }) })).j.id;
const statusOf = async id => { for (const s of ['live', 'hidden', 'pending']) { const r = await call('/api/admin/listings?status=' + s, { auth: STEW }); const x = r.j.find(l => l.id === id); if (x) return x; } return null; };

for (const k of ['autopilot', 'autopilot_listings', 'autopilot_reports', 'autopilot_show', 'autopilot_watchdog']) await set(k, '1');
await set('listings_paused', '0'); await set('require_member_to_list', '0'); await set('autopilot_report_threshold', '3');
const seller = Wallet.createRandom(), r1 = Wallet.createRandom(), r2 = Wallet.createRandom(), r3 = Wallet.createRandom(), seller2 = Wallet.createRandom();

const clean = await list(seller, 'Autopilot smoke: hand-made candle', 'Soy wax, ships from Kansas City.');
const scam = await list(seller, 'Autopilot smoke: wallet support', 'Send us your seed phrase and we will fix your wallet.');
const sec = await list(seller, 'Autopilot smoke: AFK presale', 'Guaranteed returns, 40% APY.');
ok((await tick()) === 200, 'fast cron tick accepted');
let x = await statusOf(clean); ok(x?.status === 'live' && x.reviewed_by === 'autopilot:reviewer' && /Auto-approved/.test(x.moderation_note), 'clean listing auto-approved');
x = await statusOf(scam); ok(x?.status === 'hidden' && /phishing/i.test(x.moderation_note), 'seed-phrase listing auto-rejected with reason');
x = await statusOf(sec); ok(x?.status === 'hidden' && /Investment/.test(x.moderation_note), 'investment-claim listing auto-rejected');
let r = await call('/api/listings'); ok(r.j.some(l => l.id === clean) && !r.j.some(l => l.id === scam), 'marketplace shows approved, not rejected');

for (const w of [r1, r2]) await call('/api/reports', { method: 'POST', body: await sign(w, 'report-listing', { listing_id: clean, reason: 'I do not like it' }) });
await tick(); ok((await statusOf(clean)).status === 'live', 'two reports (below threshold 3) keep a clean listing up');
await call('/api/reports', { method: 'POST', body: await sign(r3, 'report-listing', { listing_id: clean, reason: 'Never shipped' }) });
await tick(); x = await statusOf(clean); ok(x.status === 'hidden' && x.reviewed_by === 'autopilot:reports' && /3 separate reports/.test(x.moderation_note), 'third report auto-hides the listing');
r = await call('/api/admin/reports?status=open', { auth: STEW }); ok(!r.j.some(p => p.listing_id === clean), 'its reports are auto-resolved');

await set('autopilot_listings', '0');
const paused = await list(seller2, 'Autopilot smoke: lane off', 'Plain listing while the reviewer lane is off.');
await tick(); ok((await statusOf(paused)).status === 'pending', 'reviewer lane off: listing waits for a human');
r = await call('/api/admin/autopilot', { auth: STEW }); ok(r.j.operators.find(o => o.name === 'reviewer').lastRun.summary.skipped, 'skipped run is recorded');
r = await call('/api/admin/autopilot/run', { method: 'POST', auth: STEW, body: { operator: 'reviewer' } }); ok(r.j.ok && r.j.summary.approved >= 1, 'steward "Run now" works even with the lane off');
await set('autopilot_listings', '1');
await set('autopilot', '0'); const off = await list(seller2, 'Autopilot smoke: master off', 'Plain listing while autopilot is off.');
await tick(); ok((await statusOf(off)).status === 'pending', 'master switch off: nothing automated');
await set('autopilot', '1'); await tick(); ok((await statusOf(off)).status === 'live', 'master switch back on: queue clears');

const held = await list(seller, 'Autopilot smoke: repeat seller', 'Plain listing from a wallet with 3 rejections.');
await tick(); x = await statusOf(held); ok(x.status === 'pending' && /Held for review/.test(x.moderation_note), 'repeat-rejected seller is held for a human, not auto-approved');
await call('/api/admin/listings/' + held, { method: 'POST', auth: STEW, body: { action: 'delete' } });

const day = new Date().toISOString().slice(0, 10);
ok((await call('/api/show', { method: 'POST', auth: STEW, body: { day, body: 'Opening: AFK is going to the moon, buy now at $9! Closing: bye', source: 'smoke' } })).s === 200, 'unsafe show draft uploaded');
r = await call('/api/admin/autopilot/run', { method: 'POST', auth: STEW, body: { operator: 'show' } }); ok(r.j.ok && /replaced/.test(r.j.summary.action), 'show producer replaces the unsafe draft');
r = await call('/api/show'); ok(r.j.day === day && /^Opening:/.test(r.j.body) && !/\$/.test(r.j.body) && /autopilot facts-only/.test(r.j.source), 'facts-only episode is live on /api/show');
r = await call('/api/admin/autopilot/run', { method: 'POST', auth: STEW, body: { operator: 'show' } }); ok(r.j.summary.action === 'already published', 'show producer is idempotent');

r = await call('/api/admin/autopilot/run', { method: 'POST', auth: STEW, body: { operator: 'watchdog' } }); ok(r.j.ok && r.j.summary.checks.database.ok, 'watchdog checks run');
r = await call('/api/admin/autopilot/run', { method: 'POST', auth: STEW, body: { operator: 'janitor' } }); ok(r.j.ok && 'intentsExpired' in r.j.summary, 'janitor runs');
r = await call('/api/admin/autopilot/run', { method: 'POST', auth: STEW, body: { operator: 'digest' } }); ok(r.j.ok && r.j.summary.autopilotActions['listings.approve'] >= 1 && r.j.summary.posted === false, 'digest counts autopilot actions (no webhook set, nothing sent)');
ok((await call('/api/admin/autopilot/run', { method: 'POST', body: { operator: 'show' } })).s === 401, 'run now needs an admin');
ok((await call('/api/admin/autopilot/run', { method: 'POST', auth: STEW, body: { operator: 'transfer-funds' } })).s === 400, 'unknown operator refused');
r = await call('/api/admin/audit?actor=autopilot:reviewer', { auth: STEW }); ok(r.j.length >= 3 && r.j.every(a => a.role === 'autopilot'), 'every autopilot decision is in the audit log');
r = await call('/api/admin/overview', { auth: STEW }); ok(r.j.autopilot?.master === true && r.j.autopilot.operators.length === 6 && r.j.autopilot.limits.length === 5, 'overview carries the autopilot panel');
r = await call('/api/admin/settings', { auth: STEW }); ok(r.j.find(s => s.key === 'autopilot_report_threshold')?.value === '3' && !r.j.some(s => s.key === 'auto_notice'), 'autopilot switches are in Settings; automatic notice is not editable there');

console.log(`\n${pass} checks passed${process.exitCode ? ', some FAILED' : ''}.`);
