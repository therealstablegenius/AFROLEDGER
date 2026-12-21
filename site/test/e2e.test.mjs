// End-to-end API test against a running `wrangler dev` (BASE, default http://localhost:8811).
// Start dev with: wrangler dev --port 8811 --var EDITOR_WALLETS:<editor wallet below>
import test from 'node:test';
import assert from 'node:assert/strict';
import { Wallet } from 'ethers';

const BASE = process.env.BASE || 'http://localhost:8811';
const EDITOR_KEY = '0x' + '11'.repeat(32); // address 0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A
const users = { editor: new Wallet(EDITOR_KEY), a: Wallet.createRandom(), b: Wallet.createRandom(), c: Wallet.createRandom() };
const jar = {};
async function call(who, path, method = 'GET', data) {
  const headers = { origin: BASE };
  if (data !== undefined) headers['content-type'] = 'application/json';
  if (jar[who]) headers.cookie = jar[who];
  const r = await fetch(BASE + path, { method, headers, body: data !== undefined ? JSON.stringify(data) : undefined, redirect: 'manual' });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  const j = await r.json().catch(() => ({}));
  return { ...j, status: r.status, body: j };
}
async function signin(who, action, extra = {}) {
  const w = users[who];
  const c = await call(who, '/api/auth/challenge', 'POST', { wallet: w.address, action });
  assert.equal(c.status, 200, JSON.stringify(c));
  assert.match(c.message, new RegExp('Wallet: ' + w.address.toLowerCase()));
  return call(who, '/api/auth/verify', 'POST', { id: c.id, signature: await w.signMessage(c.message), ...extra });
}

test('sign-in and registration', async () => {
  assert.equal((await call('x', '/api/me')).authenticated, false);
  const login = await signin('a', 'login');
  assert.equal(login.status, 403, 'login before joining is refused');
  for (const [who, name] of [['editor', 'Howard'], ['a', 'Ada Member'], ['b', 'Ben Reviewer'], ['c', '']]) {
    const r = await signin(who, 'register', { name, email: who + '@example.com', programs: ['AFK', 'GDK'], consent: true });
    assert.equal(r.status, 200, JSON.stringify(r));
  }
  const me = await call('a', '/api/me');
  assert.equal(me.name, 'Ada Member'); assert.equal(me.editor, false);
  assert.equal((await call('editor', '/api/me')).editor, true);
  assert.match((await call('c', '/api/me')).name, /^Member [0-9A-F]{4}$/);
  // Signing in again with an existing membership works.
  delete jar.a; assert.equal((await signin('a', 'login')).status, 200);
  // A bad signature is refused.
  const ch = await call('z', '/api/auth/challenge', 'POST', { wallet: users.a.address, action: 'login' });
  assert.equal((await call('z', '/api/auth/verify', 'POST', { id: ch.id, signature: await users.b.signMessage(ch.message) })).status, 401);
  // Register without consent is refused.
  const d = Wallet.createRandom(); users.d = d;
  const ch2 = await call('d', '/api/auth/challenge', 'POST', { wallet: d.address, action: 'register' });
  assert.equal((await call('d', '/api/auth/verify', 'POST', { id: ch2.id, signature: await d.signMessage(ch2.message), programs: ['AFK'] })).status, 400);
});

test('feed, reactions, comments, reports, removal', async () => {
  assert.equal((await call('x', '/api/feed?saved=0')).status, 401);
  const p = await call('a', '/api/feed', 'POST', { body: 'Hello AfroBook', topic: 'Community' });
  assert.equal(p.status, 201);
  let f = await call('b', '/api/feed?saved=0');
  const post = f.items.find((x) => x.id === p.id);
  assert.equal(post.author, 'Ada Member'); assert.equal(post.mine, false);
  assert.equal((await call('b', `/api/posts/${p.id}/reaction`, 'PUT')).status, 200);
  assert.equal((await call('b', `/api/posts/${p.id}/bookmark`, 'PUT')).status, 200);
  assert.equal((await call('b', `/api/posts/${p.id}/comments`, 'POST', { body: 'Welcome' })).status, 201);
  f = await call('b', '/api/feed?saved=1');
  assert.equal(f.items[0].likes, 1); assert.equal(f.items[0].liked, true); assert.equal(f.items[0].replies, 1); assert.equal(f.items[0].saved, true);
  assert.equal((await call('a', `/api/posts/${p.id}/comments`)).items[0].author, 'Ben Reviewer');
  assert.equal((await call('b', `/api/posts/${p.id}/report`, 'POST', { reason: 'test' })).status, 201);
  assert.equal((await call('a', '/api/editor')).status, 403);
  const desk = await call('editor', '/api/editor');
  assert.equal(desk.reports[0].post_id, p.id);
  assert.equal((await call('b', `/api/posts/${p.id}`, 'DELETE')).status, 403);
  assert.equal((await call('editor', `/api/posts/${p.id}`, 'DELETE')).status, 200);
  assert.equal((await call('a', '/api/feed?saved=0')).items.length, 0);
  // Topic filter and paging cursor.
  for (let i = 0; i < 22; i++) await call('a', '/api/feed', 'POST', { body: 'Post ' + i, topic: i % 2 ? 'FBA' : 'Community' });
  const page1 = await call('a', '/api/feed?saved=0');
  assert.equal(page1.items.length, 20); assert.ok(page1.after);
  const page2 = await call('a', '/api/feed?saved=0&after=' + page1.after);
  assert.equal(page2.items.length, 2);
  assert.ok((await call('a', '/api/feed?saved=0&topic=FBA')).items.every((x) => x.topic === 'FBA'));
});

test('news, sponsors, newsletter, inquiries', async () => {
  const n = await call('x', '/api/news');
  assert.ok(n.items.length >= 10); assert.ok(n.lastRun.checked);
  const item = { url: 'https://example.com/story', title: 'Test story', source: 'Example', topic: 'Reparations', summary: 'Summary', published: '2026-12-13' };
  assert.equal((await call('a', '/api/editor/news', 'POST', { items: [item] })).status, 403);
  assert.equal((await call('editor', '/api/editor/news', 'POST', { items: [item], note: 'Editor updated the source library.' })).status, 200);
  assert.equal((await call('x', '/api/news')).items[0].url, item.url);
  assert.equal((await call('editor', '/api/editor/sponsors', 'POST', { placement: 'news', sponsor: 'KC Shop', headline: 'Shop local', copy: 'Copy', url: 'https://example.com' })).status, 201);
  assert.equal((await call('x', '/api/sponsors')).items[0].sponsor, 'KC Shop');
  assert.equal((await call('editor', '/api/editor/sponsors?placement=news', 'DELETE')).status, 200);
  assert.equal((await call('x', '/api/sponsors')).items.length, 0);
  assert.deepEqual((({ status, ready }) => ({ status, ready }))((await call('a', '/api/newsletter')).body), { status: 'none', ready: false });
  assert.equal((await call('a', '/api/advertise', 'POST', { organization: 'Org', email: 'o@example.com', placement: 'community', message: 'Hi' })).status, 201);
  assert.equal((await call('a', '/api/investors', 'POST', { name: 'Ada', email: 'a@example.com', message: 'Hi' })).status, 201);
  const desk = await call('editor', '/api/editor');
  assert.equal(desk.advertisers[0].organization, 'Org'); assert.equal(desk.interest[0].name, 'Ada');
  const nl = await call('editor', '/api/editor/newsletter'); assert.equal(nl.deliveryReady, false);
});

test('registration and surveys', async () => {
  assert.equal((await call('a', '/api/registration')).address, null);
  assert.equal((await call('a', '/api/registration', 'PUT', { address: users.a.address, consent: false })).status, 400);
  assert.equal((await call('a', '/api/registration', 'PUT', { address: users.a.address.toLowerCase(), consent: true })).status, 200);
  assert.equal((await call('a', '/api/registration')).address, users.a.address);
  assert.equal((await call('editor', '/api/editor/registration')).total, 1);
  assert.equal((await call('a', '/api/surveys/community', 'PUT', { first: 'Live workshops', second: 'Live workshops', consent: true })).status, 400);
  assert.equal((await call('a', '/api/surveys/community', 'PUT', { first: 'Crypto wallet education', second: 'Live workshops', consent: true })).status, 200);
  assert.equal((await call('a', '/api/surveys/community')).submitted, true);
  const s = await call('editor', '/api/editor/surveys');
  assert.equal(s.count, 1); assert.ok(s.questions[0].options.every((o) => o.count === null), 'hidden below 10 responses');
  assert.equal((await call('a', '/api/surveys/community', 'DELETE')).status, 200);
  assert.equal((await call('a', '/api/registration', 'DELETE')).status, 200);
});

test('jobs board', async () => {
  const jobs = await call('x', '/api/jobs');
  assert.equal(jobs.items.length, 5);
  const id = jobs.items[0].id;
  { const ap = await call('a', '/api/jobs/apply', 'POST', { jobId: id, experience: 'Years', availability: 'Evenings' }); assert.equal(ap.status, 201, JSON.stringify(ap)); }
  assert.equal((await call('a', '/api/jobs/apply', 'POST', { jobId: id, experience: 'Years', availability: 'Evenings' })).status, 409);
  assert.equal((await call('a', '/api/jobs/mine')).items[0].status, 'received');
  const ed = await call('editor', '/api/editor/jobs');
  assert.equal(ed.applications[0].applicant_name, 'Ada Member'); assert.equal(ed.applications[0].contact_email, 'a@example.com');
  assert.equal((await call('editor', '/api/editor/jobs/application', 'PUT', { id: ed.applications[0].id, status: 'in_review' })).status, 200);
  assert.equal((await call('editor', '/api/editor/jobs', 'POST', { title: 'New job', description: 'Do', qualifications: 'Qualified', hours: 'H', compensation: '$1', paySchedule: 'Weekly', status: 'open' })).status, 201);
  assert.equal((await call('x', '/api/jobs')).items.length, 6);
  const nj = (await call('editor', '/api/editor/jobs')).jobs.find((j) => j.title === 'New job');
  assert.equal((await call('editor', '/api/editor/jobs/listing', 'PUT', { id: nj.id, status: 'closed' })).status, 200);
  assert.equal((await call('x', '/api/jobs')).items.length, 5);
});

test('church portal with two-reviewer verification', async () => {
  const j = await call('a', '/api/church/join', 'POST', { name: 'Test Church', city: 'Kansas City, MO', website: '', note: 'Pastor' });
  assert.equal(j.status, 201);
  assert.equal((await call('a', '/api/church')).churches[0].status, 'pending');
  assert.equal((await call('a', '/api/church/event', 'POST', { churchId: j.id, title: 'Sunday', kind: 'attendance', starts: Date.now(), windowHours: 3 })).status, 403, 'pending church cannot create events');
  const adm = await call('editor', '/api/editor/churches');
  assert.equal(adm.items[0].email, 'a@example.com');
  assert.equal((await call('editor', '/api/editor/churches', 'PUT', { id: j.id, status: 'active' })).status, 200);
  assert.equal((await call('a', '/api/church/staff', 'POST', { churchId: j.id, email: 'not-a-wallet' })).status, 400);
  assert.equal((await call('a', '/api/church/staff', 'POST', { churchId: j.id, email: users.b.address })).status, 200);
  const ev = await call('a', '/api/church/event', 'POST', { churchId: j.id, title: 'Sunday service', kind: 'attendance', starts: Date.now(), windowHours: 3 });
  assert.equal(ev.code.length, 32);
  assert.equal((await call('c', '/api/church/checkin', 'POST', { code: ev.code, consent: true })).status, 201);
  assert.equal((await call('c', '/api/church/checkin', 'POST', { code: ev.code, consent: true })).status, 409);
  let q = (await call('a', '/api/church/manage?id=' + j.id)).queue;
  assert.equal(q.length, 1); assert.equal(q[0].own_check, false);
  assert.equal((await call('a', '/api/church/review', 'POST', { churchId: j.id, id: q[0].id, action: 'approve' })).status, 200);
  assert.equal((await call('a', '/api/church/review', 'POST', { churchId: j.id, id: q[0].id, action: 'approve' })).status, 409, 'same reviewer twice');
  assert.equal((await call('b', '/api/church/review', 'POST', { churchId: j.id, id: q[0].id, action: 'approve' })).status, 200);
  assert.equal((await call('c', '/api/church')).checkins[0].status, 'verified');
  // Reviewer cannot review own check-in.
  assert.equal((await call('b', '/api/church/checkin', 'POST', { code: ev.code, consent: true })).status, 201);
  q = (await call('b', '/api/church/manage?id=' + j.id)).queue;
  assert.equal(q[0].own_check, true);
  assert.equal((await call('b', '/api/church/review', 'POST', { churchId: j.id, id: q[0].id, action: 'approve' })).status, 403);
  const staff = (await call('a', '/api/church/manage?id=' + j.id)).staff;
  assert.equal(staff[0].email, users.b.address.toLowerCase());
  assert.equal((await call('a', '/api/church/staff', 'DELETE', { churchId: j.id, email: users.b.address })).status, 200);
  assert.equal((await call('b', '/api/church/manage?id=' + j.id)).status, 403);
  const evs = (await call('a', '/api/church/manage?id=' + j.id)).events;
  assert.equal((await call('a', '/api/church/event/close', 'POST', { churchId: j.id, id: evs[0].id })).status, 200);
  assert.equal((await call('d', '/api/church/checkin', 'POST', { code: ev.code, consent: true })).status, 401);
});

test('pages, redirects and sign-out', async () => {
  for (const p of ['/', '/signin', '/wallet-create', '/economic-restoration', '/ethers.min.js', '/app.js']) assert.equal((await fetch(BASE + p)).status, 200, p);
  const r = await fetch(BASE + '/signin-with-chatgpt?return_to=%2F%23feed', { redirect: 'manual' });
  assert.equal(r.status, 302); assert.match(r.headers.get('location'), /\/signin\?return_to=%2F%23feed$/);
  assert.match(await (await fetch(BASE + '/')).text(), /nucleus\.afroledger\.org/);
  const o = await fetch(BASE + '/signout', { headers: { cookie: jar.c }, redirect: 'manual' });
  assert.equal(o.status, 302);
  assert.equal((await call('c', '/api/me')).authenticated, false);
  // Cross-site writes are refused.
  const x = await fetch(BASE + '/api/feed', { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json', cookie: jar.a }, body: '{"body":"x","topic":"FBA"}' });
  assert.equal(x.status, 403);
});
