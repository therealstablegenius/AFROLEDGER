import { Wallet } from 'ethers';
// End-to-end check of the admin console against a running `wrangler dev` (local D1 only).
// Run from nucleus/: NUCLEUS_URL=http://127.0.0.1:8799 STEWARD_TOKEN=localsteward node scripts/admin-smoke.mjs
// Needs .dev.vars with PUBLIC_ORIGIN equal to NUCLEUS_URL, and an empty local admins table
// (wrangler d1 execute afroledger-nucleus --local --command "DELETE FROM admins; DELETE FROM admin_sessions; DELETE FROM members;").
// Never point this at production: it creates test listings, members and admins.
import { signedMessage } from '../src/core.mjs';
const B = process.env.NUCLEUS_URL || 'http://127.0.0.1:8799', ORIGIN = B, CHAIN = '84532', STEW = process.env.STEWARD_TOKEN || 'localsteward';
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(B)) { console.error('Refusing to run against a non-local URL.'); process.exit(2); }
let pass = 0; const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else { pass++; console.log('ok  ', m); } };
const call = async (p, { method = 'GET', body, auth } = {}) => { const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + auth } : {}) }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers }; };
const sign = async (w, action, payload) => { const { j } = await call('/api/auth/nonce'); return { nonce: j.nonce, payload, signature: await w.signMessage(await signedMessage(ORIGIN, CHAIN, action, j.nonce, payload)) }; };
const DAY = new Date().toISOString().slice(0, 10); // today (UTC), so it is the newest approved episode
const owner = Wallet.createRandom(), mod = Wallet.createRandom(), seller = Wallet.createRandom(), other = Wallet.createRandom();

let r = await call('/admin'); ok(r.s === 200 && /script-src 'self'/.test(r.h.get('content-security-policy')) && r.h.get('cache-control') === 'no-store', 'admin page served with strict CSP, no-store');
ok((await call('/api/admin/me')).s === 401, 'no auth -> 401');
ok((await call('/api/admin/me', { auth: 'wrong' })).s === 401, 'wrong token -> 401');
r = await call('/api/admin/me', { auth: STEW }); ok(r.j.role === 'owner' && r.j.via === 'token', 'steward token -> owner');
ok(!r.h.get('access-control-allow-origin'), 'admin API has no wildcard CORS');
ok((await call('/api/admin/admins', { method: 'POST', auth: STEW, body: { address: owner.address, role: 'owner', label: 'Howard' } })).s === 201, 'add owner wallet');
ok((await call('/api/admin/admins', { method: 'POST', auth: STEW, body: { address: mod.address, role: 'moderator', label: 'Mod' } })).s === 201, 'add moderator wallet');
ok((await call('/api/admin/login', { method: 'POST', body: await sign(other, 'admin-login', { purpose: 'admin-login' }) })).s === 403, 'non-admin wallet login refused');
const replay = await sign(owner, 'admin-login', { purpose: 'admin-login' });
r = await call('/api/admin/login', { method: 'POST', body: replay }); const OT = r.j.token; ok(/^adm_[0-9a-f]{64}$/.test(OT) && r.j.role === 'owner', 'owner wallet sign-in');
ok((await call('/api/admin/login', { method: 'POST', body: replay })).s === 401, 'login signature replay blocked');
r = await call('/api/admin/login', { method: 'POST', body: await sign(mod, 'admin-login', { purpose: 'admin-login' }) }); const MT = r.j.token; ok(r.j.role === 'moderator', 'moderator sign-in');

r = await call('/api/listings', { method: 'POST', body: await sign(seller, 'create-listing', { kind: 'good', title: 'Smoke test tee', merchant: 'nonstop-beatz', token: 'AFK', price_atomic: '1000000000000000000' }) }); const L = r.j.id; ok(r.s === 201, 'seller lists (pending)');
r = await call('/api/admin/overview', { auth: MT }); ok(r.j.listings.some(x => x.status === 'pending') && r.j.readiness.items.length === 8, 'overview counts and readiness checklist');
r = await call('/api/admin/listings?status=pending', { auth: MT }); ok(r.j.some(x => x.id === L), 'pending queue shows listing');
ok((await call('/api/admin/listings/' + L, { method: 'POST', auth: MT, body: { action: 'approve', note: 'looks good' } })).s === 200, 'moderator approves');
ok((await call('/api/admin/listings/' + L, { method: 'POST', auth: MT, body: { action: 'feature' } })).s === 200, 'moderator features');
r = await call('/api/listings'); ok(r.j[0]?.id === L && r.j[0].featured === 1, 'featured listing first on marketplace');
ok((await call('/api/admin/listings/' + L, { method: 'POST', auth: MT, body: { action: 'delete' } })).s === 403, 'moderator cannot delete');
ok((await call('/api/admin/settings', { method: 'POST', auth: MT, body: { key: 'listings_paused', value: '1' } })).s === 403, 'moderator cannot change settings');
ok((await call('/api/admin/admins', { auth: MT })).s === 403, 'moderator cannot see admins');

r = await call('/api/reports', { method: 'POST', body: await sign(other, 'report-listing', { listing_id: L, reason: 'Counterfeit item' }) }); const R = r.j.id; ok(r.s === 201, 'buyer reports listing');
ok((await call('/api/reports', { method: 'POST', body: await sign(other, 'report-listing', { listing_id: L, reason: 'again' }) })).s === 409, 'duplicate open report blocked');
r = await call('/api/admin/listings?status=live', { auth: MT }); ok(r.j.find(x => x.id === L)?.open_reports === 1, 'listing shows open report count');
ok((await call('/api/admin/reports/' + R, { method: 'POST', auth: MT, body: { action: 'resolve', resolution: 'confirmed counterfeit', hideListing: true } })).s === 200, 'report resolved and listing hidden');
r = await call('/api/listings'); ok(!r.j.some(x => x.id === L), 'hidden listing gone from marketplace');

ok((await call('/api/admin/settings', { method: 'POST', auth: OT, body: { key: 'listings_paused', value: '1' } })).s === 200, 'owner pauses listings');
r = await call('/api/listings', { method: 'POST', body: await sign(seller, 'create-listing', { kind: 'good', title: 'Blocked', merchant: 'nonstop-beatz', token: 'AFK', price_atomic: '1' }) }); ok(r.s === 503, 'new listing refused while paused');
await call('/api/admin/settings', { method: 'POST', auth: OT, body: { key: 'listings_paused', value: '0' } });
ok((await call('/api/admin/settings', { method: 'POST', auth: OT, body: { key: 'genesis_cap', value: 'lots' } })).s === 400, 'invalid setting value refused');
await call('/api/admin/settings', { method: 'POST', auth: OT, body: { key: 'site_notice', value: 'Genesis week: test koins only.' } });
r = await call('/api/health'); ok(r.j.notice === 'Genesis week: test koins only.', 'site notice shows on marketplace');

ok((await call('/api/admin/members', { method: 'POST', auth: OT, body: { address: seller.address, label: 'Seller One', tier: 'genesis' } })).s === 201, 'add genesis member');
await call('/api/admin/settings', { method: 'POST', auth: OT, body: { key: 'genesis_cap', value: '1' } });
ok((await call('/api/admin/members', { method: 'POST', auth: OT, body: { address: other.address, tier: 'genesis' } })).s === 409, 'genesis cap enforced');
await call('/api/admin/settings', { method: 'POST', auth: OT, body: { key: 'genesis_cap', value: '25' } });
ok((await call('/api/admin/members/' + seller.address, { method: 'POST', auth: OT, body: { action: 'suspend', note: 'test', hideListings: true } })).s === 200, 'suspend member');
r = await call('/api/intents', { method: 'POST', body: await sign(seller, 'post-intent', { want: { what: 'x' }, max_atomic: '1', token: 'USDC', ttl_seconds: 600 }) }); ok(r.s === 403, 'suspended wallet cannot post intents');
await call('/api/admin/members/' + seller.address, { method: 'POST', auth: OT, body: { action: 'reinstate' } });
r = await call('/api/intents', { method: 'POST', body: await sign(seller, 'post-intent', { want: { what: 'x' }, max_atomic: '1', token: 'USDC', ttl_seconds: 600 }) }); const I = r.j.id; ok(r.s === 201, 'reinstated wallet can post');
ok((await call('/api/admin/intents/' + I, { method: 'POST', auth: MT, body: { action: 'cancel', note: 'spam' } })).s === 200, 'moderator cancels intent');

r = await call('/api/admin/merchants', { auth: MT }); const slug = r.j[0].slug; ok(r.j.length >= 7, 'merchants listed');
ok((await call('/api/admin/merchants/' + slug, { method: 'POST', auth: OT, body: { action: 'pause', note: 'closed for holiday' } })).s === 200, 'pause merchant');
ok((await call('/api/pay-request?merchant=' + slug + '&token=GDK&amount=1')).s === 409, 'paused merchant checkout refused');
await call('/api/admin/merchants/' + slug, { method: 'POST', auth: OT, body: { action: 'resume' } });
ok((await call('/api/pay-request?merchant=' + slug + '&token=' + r.j[0].accepts[0] + '&amount=1')).s === 200, 'resumed merchant checkout works');

ok((await call('/api/show', { method: 'POST', auth: STEW, body: { day: DAY, body: 'Draft script', source: 'smoke' } })).s === 200, 'daily show upload with steward token');
ok((await call('/api/admin/shows/' + DAY, { method: 'POST', auth: OT, body: { action: 'edit', body: 'Edited script' } })).s === 200, 'edit show');
ok((await call('/api/admin/shows/' + DAY, { method: 'POST', auth: OT, body: { action: 'approve' } })).s === 200, 'approve show');
r = await call('/api/show'); ok(r.j.body === 'Edited script', 'approved edited show airs');

ok((await call('/api/admin/admins/' + owner.address, { method: 'POST', auth: OT, body: { action: 'deactivate' } })).s === 409, 'cannot remove last owner');
ok((await call('/api/listings/' + L + '/approve', { method: 'POST', auth: MT })).s === 200, 'older steward route accepts moderator session');
r = await call('/api/admin/audit?limit=200', { auth: OT }); ok(['login', 'login.denied', 'listings.approve', 'reports.resolve', 'settings.set', 'members.suspend', 'merchants.pause', 'shows.upload', 'shows.approve'].every(a => r.j.some(x => x.action === a)), 'audit log records actions incl. denied login');
r = await call('/api/admin/audit.csv', { auth: OT }); ok(r.s === 200 && /^id,at,actor/.test(r.j), 'audit CSV export');
r = await call('/api/admin/receipts', { auth: MT }); ok(r.s === 200 && Array.isArray(r.j.receipts), 'receipts view');
ok((await call('/api/admin/logout', { method: 'POST', auth: OT })).s === 200, 'logout');
ok((await call('/api/admin/me', { auth: OT })).s === 401, 'session token dead after logout');
await call('/api/admin/admins/' + mod.address, { method: 'POST', auth: STEW, body: { action: 'deactivate' } });
ok((await call('/api/admin/me', { auth: MT })).s === 401, 'deactivated admin session ends immediately');
await call('/api/admin/settings', { method: 'POST', auth: STEW, body: { key: 'site_notice', value: '' } });
console.log(pass, 'checks passed');
