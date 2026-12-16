// afroledger.org on Cloudflare. Static site from ./public plus member APIs backed by the shared
// afroledger-members D1 database (same members, challenges and sessions as join.afroledger.org).
import { getAddress, verifyMessage } from 'ethers';
import { restorationHtml } from './restoration.mjs';

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { ...HEADERS, ...headers } });
const fail = (msg, status = 400) => json({ error: msg }, status);
const now = () => Math.floor(Date.now() / 1000);
const ms = () => Date.now();
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const random = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const digest = async (s) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const COOKIE = '__Host-afroledger_session';
const cookie = (t) => COOKIE + '=' + t + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400';
const expired = COOKIE + '=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
const CONSENT = '2026-12-13-v1';
const SYMBOLS = ['AFK', 'GDK'];
const NEWS_TOPICS = ['FBA', 'Reparations', 'Kansas City'];
const SURVEY = { id: 'community-priorities-v1', questions: [
  { id: 'first', title: 'Which topic would you most like AfroLedger to cover?', options: ['Family history and archives', 'Reparations news and policy', 'Kansas City community news', 'Crypto wallet education'] },
  { id: 'second', title: 'What would help you use AfroLedger more confidently?', options: ['Step-by-step guides', 'Live workshops', 'Clearer data-use explanations', 'More ways to give feedback'] },
] };
const walletOf = (w) => { try { const a = getAddress(String(w)); return /^0x0{40}$/i.test(a) ? null : a.toLowerCase(); } catch { return null; } };
const q = (e, sql, ...p) => e.DB.prepare(sql).bind(...p);
const all = async (e, sql, ...p) => (await q(e, sql, ...p).all()).results;
const one = (e, sql, ...p) => q(e, sql, ...p).first();
const str = (v, max, min = 0) => { const s = typeof v === 'string' ? v.trim() : ''; if (s.length < min || s.length > max) throw new Bad(); return s; };
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const isUrl = (s) => { try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } };
class Bad extends Error {}
const nameOf = (m) => (m.display_name || '').trim() || 'Member ' + m.wallet.slice(2, 6).toUpperCase();

export function message(origin, wallet, id, action, issued, expires) {
  return ['AfroLedger account ' + action, origin, 'Wallet: ' + wallet, 'Chain ID: 84532', 'Nonce: ' + id, 'Issued: ' + new Date(issued * 1000).toISOString(), 'Expires: ' + new Date(expires * 1000).toISOString(), 'This signature only proves control of your wallet. It does not transfer funds, approve spending, or establish eligibility.'].join('\n');
}

async function session(req, e) {
  const token = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})(?:;|$)'))?.[1];
  if (!token) return null;
  const m = await one(e, 'SELECT m.id,m.wallet,m.display_name,m.contact_email,s.digest FROM sessions s JOIN members m ON m.id=s.member_id WHERE s.digest=? AND s.expires_at>? AND m.status=?', await digest(token), now(), 'registered');
  if (!m) return null;
  const listed = String(e.EDITOR_WALLETS || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
  m.editor = listed.includes(m.wallet) || !!(await one(e, 'SELECT 1 AS x FROM site_editors WHERE member_id=?', m.id));
  m.name = nameOf(m);
  return m;
}

async function body(req) {
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) throw new Bad();
  const text = await req.text();
  if (text.length > 16384) throw new Bad();
  const d = JSON.parse(text || '{}');
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Bad();
  return d;
}

// ---------- Auth ----------
async function challenge(b, e) {
  const wallet = walletOf(b.wallet);
  if (!wallet || !['register', 'login'].includes(b.action)) return fail('Choose an Ethereum wallet and action.');
  const id = random(), issued = now(), expires = issued + 300, msg = message(e.PUBLIC_ORIGIN, wallet, id, b.action, issued, expires);
  await q(e, 'INSERT INTO challenges(id,wallet,action,message,expires_at) VALUES(?,?,?,?,?)', id, wallet, b.action, msg, expires).run();
  return json({ id, message: msg, expires });
}
async function verify(b, e) {
  if (typeof b.id !== 'string' || !/^[a-f0-9]{64}$/.test(b.id) || typeof b.signature !== 'string' || !/^0x[0-9a-fA-F]{128,130}$/.test(b.signature)) return fail('Invalid signature or challenge.');
  const c = await one(e, 'SELECT * FROM challenges WHERE id=? AND claim IS NULL AND expires_at>?', b.id, now());
  if (!c) return fail('Sign-in request expired. Please try again.', 409);
  let recovered; try { recovered = walletOf(verifyMessage(c.message, b.signature)); } catch { return fail('Wallet signature could not be verified.', 401); }
  if (recovered !== c.wallet) return fail('Signature does not match wallet.', 401);
  const register = c.action === 'register';
  const chosen = Array.isArray(b.programs) ? [...new Set(b.programs)] : [];
  const name = typeof b.name === 'string' ? b.name.trim() : '', email = typeof b.email === 'string' ? b.email.trim() : '';
  if (register && (!chosen.length || chosen.some((x) => !SYMBOLS.includes(x)) || b.consent !== true || name.length > 100 || email.length > 254 || (email && !isEmail(email)))) return fail('Choose a program, agree to the consent and check your contact details.');
  const claim = random(), id = crypto.randomUUID(), token = random(), hash = await digest(token), time = now();
  const sql = [q(e, 'UPDATE challenges SET claim=? WHERE id=? AND claim IS NULL AND expires_at>?', claim, c.id, time)];
  if (register) {
    sql.push(q(e, 'INSERT INTO members(id,wallet,chain_id,created_at,consent_version,display_name,contact_email) SELECT ?,wallet,84532,?,?,?,? FROM challenges WHERE id=? AND claim=? ON CONFLICT(wallet) DO NOTHING', id, time, CONSENT, name, email, c.id, claim));
    for (const s of chosen) sql.push(q(e, 'INSERT INTO memberships(member_id,symbol) SELECT id,? FROM members WHERE id=?', s, id));
  }
  sql.push(q(e, 'INSERT INTO sessions(digest,member_id,expires_at) SELECT ?,m.id,? FROM members m JOIN challenges c ON c.wallet=m.wallet WHERE c.id=? AND c.claim=? AND m.status=?', hash, time + 86400, c.id, claim, 'registered'));
  const r = await e.DB.batch(sql);
  if (r[0].meta.changes !== 1) return fail('Sign-in request already used.', 409);
  if (r.at(-1).meta.changes !== 1) return fail('No AfroLedger membership for this wallet yet. Use "New to AfroLedger" to join.', 403);
  return json({ ok: true, existing: register && r[1].meta.changes === 0 }, 200, { 'set-cookie': cookie(token) });
}

// ---------- Feed ----------
async function feed(u, e, m) {
  const saved = u.searchParams.get('saved') === '1', topic = (u.searchParams.get('topic') || '').slice(0, 60), after = Number(u.searchParams.get('after')) || 0;
  const where = ['p.removed=0'], p = [m.id, m.id, m.id];
  if (saved) where.push('EXISTS(SELECT 1 FROM site_bookmarks b WHERE b.post_id=p.id AND b.member_id=?)'), p.push(m.id);
  if (topic) where.push('p.topic=?'), p.push(topic);
  if (after) where.push('p.created<?'), p.push(after);
  const rows = await all(e, `SELECT p.id,p.topic,p.body,p.created,p.member_id,m.display_name,m.wallet,
    (SELECT COUNT(*) FROM site_reactions r WHERE r.post_id=p.id) likes,
    EXISTS(SELECT 1 FROM site_reactions r WHERE r.post_id=p.id AND r.member_id=?) liked,
    (SELECT COUNT(*) FROM site_comments c WHERE c.post_id=p.id) replies,
    EXISTS(SELECT 1 FROM site_bookmarks b WHERE b.post_id=p.id AND b.member_id=?) saved,
    p.member_id=? mine
    FROM site_posts p JOIN members m ON m.id=p.member_id WHERE ${where.join(' AND ')} ORDER BY p.created DESC LIMIT 21`, ...p);
  const items = rows.slice(0, 20).map((r) => ({ id: r.id, author: nameOf(r), created: r.created, topic: r.topic, body: r.body, likes: r.likes, liked: !!r.liked, replies: r.replies, saved: !!r.saved, mine: !!r.mine }));
  return json({ items, after: rows.length > 20 ? items.at(-1).created : null });
}
async function postRoutes(method, parts, req, e, m) {
  const id = parts[0];
  const post = await one(e, 'SELECT id,member_id FROM site_posts WHERE id=? AND removed=0', id);
  if (!post) return fail('Post not found.', 404);
  const sub = parts[1] || '';
  if (sub === '' && method === 'DELETE') {
    if (post.member_id !== m.id && !m.editor) return fail('You can remove only your own posts.', 403);
    await e.DB.batch([q(e, 'UPDATE site_posts SET removed=1 WHERE id=?', id), q(e, 'UPDATE site_reports SET resolved=1 WHERE post_id=?', id)]);
    return json({ ok: true });
  }
  if (sub === 'reaction' || sub === 'bookmark') {
    const t = sub === 'reaction' ? 'site_reactions' : 'site_bookmarks';
    if (method === 'PUT') await q(e, sub === 'reaction' ? `INSERT OR IGNORE INTO ${t}(post_id,member_id) VALUES(?,?)` : `INSERT OR IGNORE INTO ${t}(post_id,member_id,created) VALUES(?,?,${ms()})`, id, m.id).run();
    else if (method === 'DELETE') await q(e, `DELETE FROM ${t} WHERE post_id=? AND member_id=?`, id, m.id).run();
    else return fail('Method not allowed.', 405);
    return json({ ok: true });
  }
  if (sub === 'comments') {
    if (method === 'GET') return json({ items: (await all(e, 'SELECT c.body,m.display_name,m.wallet FROM site_comments c JOIN members m ON m.id=c.member_id WHERE c.post_id=? ORDER BY c.created LIMIT 200', id)).map((r) => ({ author: nameOf(r), body: r.body })) });
    if (method === 'POST') { const b = await body(req); await q(e, 'INSERT INTO site_comments(id,post_id,member_id,body,created) VALUES(?,?,?,?,?)', crypto.randomUUID(), id, m.id, str(b.body, 600, 1), ms()).run(); return json({ ok: true }, 201); }
  }
  if (sub === 'report' && method === 'POST') { const b = await body(req); await q(e, 'INSERT INTO site_reports(id,post_id,member_id,reason,created) VALUES(?,?,?,?,?)', crypto.randomUUID(), id, m.id, str(b.reason, 500, 1), ms()).run(); return json({ ok: true }, 201); }
  return fail('Not found.', 404);
}

// ---------- News, sponsors ----------
async function news(e) {
  const items = await all(e, 'SELECT url,title,source,topic,summary,published FROM site_news ORDER BY published DESC, created DESC LIMIT 100');
  const last = await one(e, "SELECT v FROM site_kv WHERE k='news_last_run'");
  return json({ items, lastRun: last ? JSON.parse(last.v) : null });
}
function newsItem(x) {
  const item = { url: str(x.url, 1300, 8), title: str(x.title, 180, 1), source: str(x.source, 80, 1), topic: str(x.topic, 40, 1), summary: str(x.summary, 450, 1), published: str(x.published, 10, 10) };
  if (!isUrl(item.url) || !NEWS_TOPICS.includes(item.topic) || !/^\d{4}-\d{2}-\d{2}$/.test(item.published)) throw new Bad();
  return item;
}
async function saveNews(e, items, note) {
  const t = ms(), sql = items.map((x) => q(e, 'INSERT INTO site_news(url,title,source,topic,summary,published,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,source=excluded.source,topic=excluded.topic,summary=excluded.summary,published=excluded.published', x.url, x.title, x.source, x.topic, x.summary, x.published, t));
  sql.push(q(e, "INSERT INTO site_kv(k,v) VALUES('news_last_run',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", JSON.stringify({ checked: t, note })));
  await e.DB.batch(sql);
}

// ---------- Church portal ----------
const churchRole = async (e, churchId, m) => {
  const c = await one(e, 'SELECT * FROM site_churches WHERE id=?', String(churchId || ''));
  if (!c) return null;
  const staff = c.owner_id === m.id || !!(await one(e, 'SELECT 1 x FROM site_church_staff WHERE church_id=? AND member_id=?', c.id, m.id));
  return staff ? { church: c, owner: c.owner_id === m.id } : null;
};
async function church(method, path, u, req, e, m) {
  if (path === '/api/church' && method === 'GET') {
    const churches = (await all(e, 'SELECT c.id,c.name,c.status,c.owner_id FROM site_churches c WHERE c.owner_id=? OR EXISTS(SELECT 1 FROM site_church_staff s WHERE s.church_id=c.id AND s.member_id=?) ORDER BY c.created', m.id, m.id)).map((c) => ({ id: c.id, name: c.name, status: c.status, owner: c.owner_id === m.id }));
    const checkins = await all(e, "SELECT k.id,v.title,c.name church,k.status FROM site_church_checkins k JOIN site_church_events v ON v.id=k.event_id JOIN site_churches c ON c.id=v.church_id WHERE k.member_id=? AND k.status!='withdrawn' ORDER BY k.created DESC", m.id);
    return json({ churches, checkins });
  }
  if (path === '/api/church/manage' && method === 'GET') {
    const r = await churchRole(e, u.searchParams.get('id'), m); if (!r || r.church.status !== 'active') return fail('Access to this congregation is not active.', 403);
    const staff = r.owner ? (await all(e, 'SELECT m.wallet FROM site_church_staff s JOIN members m ON m.id=s.member_id WHERE s.church_id=? ORDER BY s.created', r.church.id)).map((x) => ({ email: x.wallet })) : [];
    const events = await all(e, 'SELECT id,title,kind,starts,status FROM site_church_events WHERE church_id=? ORDER BY starts DESC LIMIT 100', r.church.id);
    const queue = (await all(e, `SELECT k.id,k.status,k.member_id,v.title,m.display_name,m.wallet,EXISTS(SELECT 1 FROM site_church_reviews x WHERE x.checkin_id=k.id AND x.reviewer_id=?) mine
      FROM site_church_checkins k JOIN site_church_events v ON v.id=k.event_id JOIN members m ON m.id=k.member_id WHERE v.church_id=? AND k.status IN ('submitted','first_review') ORDER BY k.created`, m.id, r.church.id))
      .map((x) => ({ id: x.id, member_name: nameOf(x), title: x.title, status: x.status, own_check: x.member_id === m.id, reviewed_by_me: !!x.mine }));
    return json({ staff, events, queue });
  }
  if (method !== 'POST' && !(path === '/api/church/staff' && method === 'DELETE')) return fail('Method not allowed.', 405);
  const b = await body(req);
  if (path === '/api/church/join') {
    const website = str(b.website, 240); if (website && !isUrl(website)) throw new Bad();
    const id = crypto.randomUUID();
    await q(e, 'INSERT INTO site_churches(id,owner_id,name,city,website,request_note,created) VALUES(?,?,?,?,?,?,?)', id, m.id, str(b.name, 120, 2), str(b.city, 100, 2), website, str(b.note, 1000), ms()).run();
    return json({ id }, 201);
  }
  if (path === '/api/church/checkin') {
    if (b.consent !== true) return fail('Agree to share your check-in with reviewers.');
    const code = str(b.code, 32, 32);
    const ev = await one(e, "SELECT id,starts,ends FROM site_church_events v WHERE code_digest=? AND status='open' AND EXISTS(SELECT 1 FROM site_churches c WHERE c.id=v.church_id AND c.status='active')", await digest(code));
    if (!ev || ms() < ev.starts - 3600000 || ms() > ev.ends) return fail('That code is not open for check-in right now.', 404);
    const r = await q(e, 'INSERT OR IGNORE INTO site_church_checkins(id,event_id,member_id,created) VALUES(?,?,?,?)', crypto.randomUUID(), ev.id, m.id, ms()).run();
    if (!r.meta.changes) return fail('You already checked in to this event.', 409);
    return json({ ok: true }, 201);
  }
  if (path === '/api/church/withdraw') {
    await q(e, "UPDATE site_church_checkins SET status='withdrawn' WHERE id=? AND member_id=? AND status IN ('submitted','first_review','returned')", str(b.id, 64, 1), m.id).run();
    return json({ ok: true });
  }
  const r = await churchRole(e, b.churchId, m);
  if (!r || r.church.status !== 'active') return fail('Access to this congregation is not active.', 403);
  if (path === '/api/church/event') {
    const starts = Number(b.starts), hours = Number(b.windowHours);
    if (!Number.isFinite(starts) || !Number.isInteger(hours) || hours < 1 || hours > 12 || !['attendance', 'service'].includes(b.kind)) throw new Bad();
    const code = random(16);
    await q(e, 'INSERT INTO site_church_events(id,church_id,title,kind,starts,ends,code_digest,created) VALUES(?,?,?,?,?,?,?,?)', crypto.randomUUID(), r.church.id, str(b.title, 120, 2), b.kind, starts, starts + hours * 3600000, await digest(code), ms()).run();
    return json({ code }, 201);
  }
  if (path === '/api/church/event/close') { await q(e, "UPDATE site_church_events SET status='closed' WHERE id=? AND church_id=?", str(b.id, 64, 1), r.church.id).run(); return json({ ok: true }); }
  if (path === '/api/church/review') {
    if (!['approve', 'return'].includes(b.action)) throw new Bad();
    const k = await one(e, "SELECT k.id,k.status,k.member_id FROM site_church_checkins k JOIN site_church_events v ON v.id=k.event_id WHERE k.id=? AND v.church_id=? AND k.status IN ('submitted','first_review')", str(b.id, 64, 1), r.church.id);
    if (!k) return fail('Check-in not found or already reviewed.', 404);
    if (k.member_id === m.id) return fail('You cannot review your own check-in.', 403);
    const ins = await q(e, 'INSERT OR IGNORE INTO site_church_reviews(checkin_id,reviewer_id,action,created) VALUES(?,?,?,?)', k.id, m.id, b.action, ms()).run();
    if (!ins.meta.changes) return fail('You already reviewed this check-in. A second reviewer is needed.', 409);
    const next = b.action === 'return' ? 'returned' : k.status === 'submitted' ? 'first_review' : 'verified';
    await q(e, 'UPDATE site_church_checkins SET status=? WHERE id=? AND status=?', next, k.id, k.status).run();
    return json({ ok: true, status: next });
  }
  if (path === '/api/church/staff') {
    if (!r.owner) return fail('Only the congregation owner can manage reviewers.', 403);
    const wallet = walletOf(b.email); if (!wallet) return fail('Enter the reviewer’s member wallet address (starts with 0x).');
    const who = await one(e, "SELECT id FROM members WHERE wallet=? AND status='registered'", wallet);
    if (!who) return fail('No AfroLedger member uses that wallet yet. Ask them to join first.', 404);
    if (method === 'DELETE') await q(e, 'DELETE FROM site_church_staff WHERE church_id=? AND member_id=?', r.church.id, who.id).run();
    else { if (who.id === m.id) return fail('You already have access as the owner.'); await q(e, 'INSERT OR IGNORE INTO site_church_staff(church_id,member_id,created) VALUES(?,?,?)', r.church.id, who.id, ms()).run(); }
    return json({ ok: true });
  }
  return fail('Not found.', 404);
}

// ---------- Editor ----------
async function editor(method, path, u, req, e) {
  if (path === '/api/editor' && method === 'GET') {
    const [advertisers, interest, reports] = await Promise.all([
      all(e, 'SELECT organization,email,placement,message FROM site_advertisers ORDER BY created DESC LIMIT 100'),
      all(e, 'SELECT name,email,message FROM site_investors ORDER BY created DESC LIMIT 100'),
      all(e, 'SELECT r.post_id,p.body,r.reason FROM site_reports r JOIN site_posts p ON p.id=r.post_id WHERE r.resolved=0 AND p.removed=0 ORDER BY r.created DESC LIMIT 100'),
    ]);
    return json({ advertisers, interest, reports });
  }
  if (path === '/api/editor/newsletter') return json({ confirmed: (await one(e, "SELECT COUNT(*) n FROM site_newsletter WHERE status='confirmed'")).n, deliveryReady: false, edition: null });
  if (path === '/api/editor/registration') return json({ total: (await one(e, 'SELECT COUNT(*) n FROM site_registrations')).n });
  if (path === '/api/editor/surveys') {
    const rows = await all(e, 'SELECT first,second FROM site_survey WHERE survey=?', SURVEY.id), count = rows.length;
    return json({ count, questions: SURVEY.questions.map((qq) => ({ title: qq.title, options: qq.options.map((label) => { const n = rows.filter((r) => r[qq.id] === label).length; return { label, count: count >= 10 && n >= 5 ? n : null }; }) })) });
  }
  if (path === '/api/editor/churches') {
    if (method === 'GET') return json({ items: (await all(e, 'SELECT c.id,c.name,c.status,c.city,c.website,c.request_note,m.contact_email,m.wallet FROM site_churches c JOIN members m ON m.id=c.owner_id ORDER BY c.created DESC')).map((x) => ({ id: x.id, name: x.name, status: x.status, city: x.city, email: x.contact_email || x.wallet, website: x.website, request_note: x.request_note })) });
    if (method === 'PUT') { const b = await body(req); if (!['active', 'paused', 'pending'].includes(b.status)) throw new Bad(); await q(e, 'UPDATE site_churches SET status=? WHERE id=?', b.status, str(b.id, 64, 1)).run(); return json({ ok: true }); }
  }
  if (path === '/api/editor/news' && method === 'POST') {
    const b = await body(req); if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw new Bad();
    await saveNews(e, b.items.map(newsItem), str(b.note || 'Editor updated the source library.', 200));
    return json({ ok: true });
  }
  if (path === '/api/editor/sponsors') {
    if (method === 'DELETE') { await q(e, 'DELETE FROM site_sponsors WHERE placement=?', u.searchParams.get('placement') || '').run(); return json({ ok: true }); }
    if (method === 'POST') {
      const b = await body(req), url = str(b.url, 1300, 8);
      if (!['community', 'news'].includes(b.placement) || !isUrl(url)) throw new Bad();
      await q(e, 'INSERT INTO site_sponsors(placement,sponsor,headline,copy,url,created) VALUES(?,?,?,?,?,?) ON CONFLICT(placement) DO UPDATE SET sponsor=excluded.sponsor,headline=excluded.headline,copy=excluded.copy,url=excluded.url,created=excluded.created', b.placement, str(b.sponsor, 100, 1), str(b.headline, 120, 1), str(b.copy, 300, 1), url, ms()).run();
      return json({ ok: true }, 201);
    }
  }
  if (path === '/api/editor/jobs') {
    if (method === 'GET') {
      const [jobs, applications] = await Promise.all([
        all(e, 'SELECT id,title,status FROM site_jobs ORDER BY created DESC'),
        all(e, 'SELECT a.id,j.title,a.experience,a.availability,a.status,m.display_name,m.wallet,m.contact_email FROM site_job_applications a JOIN site_jobs j ON j.id=a.job_id JOIN members m ON m.id=a.member_id ORDER BY a.created DESC LIMIT 200'),
      ]);
      return json({ jobs, applications: applications.map((x) => ({ id: x.id, title: x.title, applicant_name: nameOf(x), contact_email: x.contact_email || x.wallet, experience: x.experience, availability: x.availability, status: x.status })) });
    }
    if (method === 'POST') {
      const b = await body(req); if (!['interest', 'open'].includes(b.status)) throw new Bad();
      await q(e, 'INSERT INTO site_jobs(id,title,description,qualifications,hours,compensation,pay_schedule,status,created) VALUES(?,?,?,?,?,?,?,?,?)', crypto.randomUUID(), str(b.title, 110, 2), str(b.description, 1400, 2), str(b.qualifications, 1000, 2), str(b.hours, 250, 1), str(b.compensation, 150, 1), str(b.paySchedule, 200, 1), b.status, ms()).run();
      return json({ ok: true }, 201);
    }
  }
  if ((path === '/api/editor/jobs/listing' || path === '/api/editor/jobs/application') && method === 'PUT') {
    const b = await body(req), listing = path.endsWith('listing');
    if (!(listing ? ['interest', 'open', 'closed'] : ['received', 'in_review', 'contacted', 'closed']).includes(b.status)) throw new Bad();
    await q(e, `UPDATE ${listing ? 'site_jobs' : 'site_job_applications'} SET status=? WHERE id=?`, b.status, str(b.id, 64, 1)).run();
    return json({ ok: true });
  }
  return fail('Not found.', 404);
}

// ---------- Member API ----------
async function api(req, u, e) {
  const method = req.method, path = u.pathname;
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = req.headers.get('origin');
    if (origin && origin !== u.origin) return fail('Invalid origin.', 403);
  }
  if (path === '/api/auth/challenge' && method === 'POST') { if (e.LIMITER && !(await e.LIMITER.limit({ key: req.headers.get('cf-connecting-ip') || 'x' })).success) return fail('Please retry in a minute.', 429); return challenge(await body(req), { ...e, PUBLIC_ORIGIN: u.origin }); }
  if (path === '/api/auth/verify' && method === 'POST') return verify(await body(req), e);
  if (path === '/api/news' && method === 'GET') return news(e);
  if (path === '/api/sponsors' && method === 'GET') return json({ items: await all(e, 'SELECT placement,sponsor,headline,copy,url FROM site_sponsors') });
  if (path === '/api/jobs' && method === 'GET') return json({ items: await all(e, "SELECT id,title,description,qualifications,hours,compensation,pay_schedule,status FROM site_jobs WHERE status!='closed' ORDER BY created DESC") });
  const m = await session(req, e);
  if (path === '/api/me') return json(m ? { id: m.id, name: m.name, wallet: m.wallet, editor: m.editor } : { authenticated: false });
  if (!m) return fail('Sign in to continue.', 401);
  if (path.startsWith('/api/editor')) { if (!m.editor) return fail('Editor access is required.', 403); return editor(method, path, u, req, e); }
  if (path.startsWith('/api/church')) return church(method, path, u, req, e, m);
  if (path === '/api/feed') {
    if (method === 'GET') return feed(u, e, m);
    if (method === 'POST') { const b = await body(req); const id = crypto.randomUUID(); await q(e, 'INSERT INTO site_posts(id,member_id,topic,body,created) VALUES(?,?,?,?,?)', id, m.id, str(b.topic, 60, 1), str(b.body, 1800, 1), ms()).run(); return json({ id }, 201); }
  }
  if (path.startsWith('/api/posts/')) return postRoutes(method, path.slice(11).split('/'), req, e, m);
  if (path === '/api/jobs/mine') return json({ items: await all(e, 'SELECT a.job_id,j.title,a.status FROM site_job_applications a JOIN site_jobs j ON j.id=a.job_id WHERE a.member_id=? ORDER BY a.created DESC', m.id) });
  if (path === '/api/jobs/apply' && method === 'POST') {
    const b = await body(req), job = await one(e, "SELECT id FROM site_jobs WHERE id=? AND status!='closed'", str(b.jobId, 64, 1));
    if (!job) return fail('That listing is closed.', 404);
    const r = await q(e, 'INSERT OR IGNORE INTO site_job_applications(id,job_id,member_id,experience,availability,created) VALUES(?,?,?,?,?,?)', crypto.randomUUID(), job.id, m.id, str(b.experience, 1500, 1), str(b.availability, 350, 1), ms()).run();
    if (!r.meta.changes) return fail('You already applied to this listing.', 409);
    return json({ ok: true }, 201);
  }
  if (path === '/api/registration') {
    if (method === 'GET') return json({ address: (await one(e, 'SELECT address FROM site_registrations WHERE member_id=?', m.id))?.address || null });
    if (method === 'DELETE') { await q(e, 'DELETE FROM site_registrations WHERE member_id=?', m.id).run(); return json({ ok: true }); }
    if (method === 'PUT') { const b = await body(req), a = walletOf(b.address); if (!a || b.consent !== true) return fail('Enter a valid 0x address and agree to the consent.'); await q(e, 'INSERT INTO site_registrations(member_id,address,consent,updated) VALUES(?,?,1,?) ON CONFLICT(member_id) DO UPDATE SET address=excluded.address,updated=excluded.updated', m.id, getAddress(a), ms()).run(); return json({ ok: true }); }
  }
  if (path === '/api/surveys/community') {
    if (method === 'GET') return json({ submitted: !!(await one(e, 'SELECT 1 x FROM site_survey WHERE member_id=? AND survey=?', m.id, SURVEY.id)) });
    if (method === 'DELETE') { await q(e, 'DELETE FROM site_survey WHERE member_id=? AND survey=?', m.id, SURVEY.id).run(); return json({ ok: true }); }
    if (method === 'PUT') { const b = await body(req); if (b.consent !== true || !SURVEY.questions[0].options.includes(b.first) || !SURVEY.questions[1].options.includes(b.second)) return fail('Choose an answer for each question and agree to the consent.'); await q(e, 'INSERT OR REPLACE INTO site_survey(member_id,survey,first,second,created) VALUES(?,?,?,?,?)', m.id, SURVEY.id, b.first, b.second, ms()).run(); return json({ ok: true }); }
  }
  if (path === '/api/newsletter') {
    if (method === 'GET' || method === 'POST') { const r = await one(e, 'SELECT status FROM site_newsletter WHERE member_id=?', m.id); return json({ status: r?.status || 'none', ready: false }); }
  }
  if (path === '/api/advertise' && method === 'POST') {
    const b = await body(req), email = str(b.email, 254, 3); if (!isEmail(email) || !['community', 'news'].includes(b.placement)) throw new Bad();
    await q(e, 'INSERT INTO site_advertisers(id,member_id,organization,email,placement,message,created) VALUES(?,?,?,?,?,?,?)', crypto.randomUUID(), m.id, str(b.organization, 100, 1), email, b.placement, str(b.message, 1200), ms()).run();
    return json({ ok: true }, 201);
  }
  if (path === '/api/investors' && method === 'POST') {
    const b = await body(req), email = str(b.email, 254, 3); if (!isEmail(email)) throw new Bad();
    await q(e, 'INSERT INTO site_investors(id,member_id,name,email,message,created) VALUES(?,?,?,?,?,?)', crypto.randomUUID(), m.id, str(b.name, 100, 1), email, str(b.message, 1200), ms()).run();
    return json({ ok: true }, 201);
  }
  return fail('Not found.', 404);
}

const cleanup = (e) => e.DB.batch([q(e, 'DELETE FROM challenges WHERE expires_at<=?', now()), q(e, 'DELETE FROM sessions WHERE expires_at<=?', now())]);
export default {
  async fetch(req, e, ctx) {
    // Expired sign-in cleanup runs now and then on normal traffic (the account has no free cron slots left).
    if (ctx && Math.random() < 0.02) ctx.waitUntil(cleanup(e).catch(() => {}));
    const u = new URL(req.url), path = u.pathname;
    if (path === '/signin-with-chatgpt' || path === '/sign-in' || path === '/login') return Response.redirect(u.origin + '/signin' + u.search, 302);
    if (path === '/signout' || path === '/signout-with-chatgpt' || path === '/logout') {
      const token = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})'))?.[1];
      if (token) await q(e, 'DELETE FROM sessions WHERE digest=?', await digest(token)).run();
      return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': expired, 'cache-control': 'no-store' } });
    }
    if (path === '/economic-restoration' || path === '/economic-restoration/') return new Response(restorationHtml, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
    if (path === '/nucleus' || path === '/marketplace') return Response.redirect('https://nucleus.afroledger.org/', 302);
    if (path === '/benchmark') return Response.redirect('https://nucleus.afroledger.org/benchmark', 302);
    if (path.startsWith('/api/')) {
      try { return await api(req, u, e); }
      catch (err) { if (err instanceof Bad || err instanceof SyntaxError) return fail('Check the form and try again.'); console.error('afroledger.org api error', err && err.message); return fail('AfroLedger is temporarily unavailable. Please try again.', 503); }
    }
    return e.ASSETS.fetch(req);
  },
  async scheduled(_ev, e) { await cleanup(e); },
};
export { walletOf };
