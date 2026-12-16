import { DurableObject } from 'cloudflare:workers';
import { DeedBoard } from './board.js';
import { DeedAuth, deedDetails } from './auth.js';
import { BeaconRegistry } from './registry.js';
import { dualPrice } from './pricing.js';
import { genesisInfo, isExchangeRoute } from './mode.js';
import catalog from './assets.json';
import { requireAdmin } from '../admin.mjs';

const prefix = '/marketplace';
const json = (value, status = 200) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
const split = value => (value || '').split(',').map(x => x.trim()).filter(Boolean);
// Blueprint hard boundary: derivatives, prediction markets and real-world-asset securities stay off and are not shown.
// Everything else in the AI economy sits behind its door; AFK and GDK are test rehearsal koins.
const OFF = new Set(['rwa', 'derivatives']);
const gatedCatalog = {
  verticals: catalog.verticals.filter(v => !OFF.has(v.id)),
  assets: catalog.assets.filter(a => !OFF.has(a.vertical)).map(a => ({ ...a, status: ['AFK', 'GDK'].includes(a.symbol) ? 'test-rehearsal' : 'door-closed' })),
};

export async function masterApi(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.slice(prefix.length);
  if (isExchangeRoute(path) || path === '/ws') return json({error: genesisInfo(true).exchangeGate}, 403);
  if (req.method === 'GET') {
    if (path === '/v1/genesis') return json(genesisInfo(true));
    if (path === '/v1/assets') return json(gatedCatalog.assets.filter(asset =>
      ['vertical', 'status', 'complianceClass'].every(k => !url.searchParams.has(k) || asset[k] === url.searchParams.get(k))));
    if (path === '/v1/verticals') return json(gatedCatalog.verticals);
    if (path === '/v1/price') {
      const cents = Number(url.searchParams.get('usdCents'));
      if (!Number.isSafeInteger(cents) || cents < 0) return json({error:'Invalid cents'}, 400);
      try { return json(dualPrice({usdCents:cents, koin:url.searchParams.get('koin') || 'AFK', koinsPerUsd:1})); }
      catch { return json({error:'Choose AFK or GDK'}, 400); }
    }
    if (path.startsWith('/v1/por/')) return json({error:'No reserve snapshot published for the genesis marketplace'}, 404);
    if (path === '/v1/deeds/chain') return json({enabled:false, detail:'Cloud genesis records signed actions off-chain.'});
  }
  if (path.startsWith('/v1/admin/') && !await requireAdmin(req, env, 'listings.moderate')) return json({error:'Steward access required'}, 403);
  return env.MASTER_VENUE.get(env.MASTER_VENUE.idFromName('genesis')).fetch(req);
}

function apply(board, verifier, action, id, body, actor) {
  const details = deedDetails(action, body);
  switch (action) {
    case 'post':
      verifier.requireOrg(actor);
      if (!Number.isFinite(Number(details.rewardAmount))) throw Error('Invalid reward amount');
      return board.postDeed({...details, orgId:actor});
    case 'claim': return board.claim(id, {...details, memberWallet:actor});
    case 'release': return board.release(id, {actor});
    case 'cancel': return board.cancel(id, {orgId:actor});
    case 'submit': return board.submit(id, {...details, memberWallet:actor});
    case 'verify': verifier.requireReviewer(actor); return board.verify(id, {...details, reviewerId:actor});
    case 'appeal': return board.appeal(id, {...details, memberWallet:actor});
    case 'reject': verifier.requireReviewer(actor); return board.reject(id, {...details, reviewerId:actor});
    case 'record-reward': verifier.requireReviewer(actor); return board.recordReward(id, {recordedBy:actor});
    default: throw Error('Unknown action');
  }
}

export class MasterVenue extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = ctx.storage.sql;
    this.db.exec('CREATE TABLE IF NOT EXISTS deeds(id INTEGER PRIMARY KEY, doc TEXT NOT NULL, reward TEXT); CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, event TEXT NOT NULL); CREATE TABLE IF NOT EXISTS challenges(k TEXT PRIMARY KEY, expires INTEGER, doc TEXT NOT NULL); CREATE INDEX IF NOT EXISTS challenge_expiry ON challenges(expires); CREATE TABLE IF NOT EXISTS beacon_state(id INTEGER PRIMARY KEY, doc TEXT NOT NULL)');
  }
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname.slice(prefix.length);
    let body = {};
    if (req.method === 'POST') {
      if (!req.headers.get('content-type')?.startsWith('application/json')) return json({error:'Expected JSON'},415);
      if (Number(req.headers.get('content-length')) > 16384) return json({error:'Request too large'},413);
      const bytes = await req.arrayBuffer();
      if (bytes.byteLength > 16384) return json({error:'Request too large'},413);
      try {body = JSON.parse(new TextDecoder().decode(bytes));} catch {return json({error:'Invalid JSON'},400);}
      if (!body || Array.isArray(body) || typeof body !== 'object') return json({error:'Invalid request'},400);
    }
    try {
      return this.ctx.storage.transactionSync(() => this.route(req.method, path, url, body));
    } catch (e) {
      if (e instanceof RangeError || e instanceof TypeError) return json({error:'Invalid request'},400);
      return json({error:e.message}, e.status || 400);
    }
  }
  route(method, path, url, body) {
    const auth = new DeedAuth({instance:url.origin + prefix, reviewers:split(this.env.DEED_REVIEWERS), orgs:split(this.env.DEED_ORGS)});
    if (method === 'GET' && path === '/v1/deeds/auth/config') return json({mode:'signed',signed:true,reviewersConfigured:auth.reviewers.size > 0, notice:auth.reviewers.size ? 'Deed actions require a wallet signature.' : 'Deed actions require a wallet signature. Reviewer enrollment is pending.'});
    if (method === 'POST' && path === '/v1/deeds/auth/challenge') {
      this.db.exec('DELETE FROM challenges WHERE expires < ?', Math.floor(Date.now()/1000));
      const result = auth.issueChallenge(body);
      const [key, doc] = [...auth.challenges][0];
      this.db.exec('INSERT INTO challenges VALUES(?,?,?)',key,doc.expiry,JSON.stringify(doc));
      return json(result);
    }
    if (path.startsWith('/v1/admin/') || path === '/v1/acceptors' || path === '/v1/beacons/nearby') {
      const row = this.db.exec('SELECT doc FROM beacon_state WHERE id=1').toArray()[0];
      const reg = row ? BeaconRegistry.restore(JSON.parse(row.doc)) : new BeaconRegistry();
      if (method === 'GET' && path === '/v1/acceptors') return json(reg.listAcceptors({verifiedOnly:true}));
      if (method !== 'POST') return json({error:'Unknown route'},404);
      if (path === '/v1/beacons/nearby') return json(reg.nearby(body.sightings || []));
      const match = path.match(/^\/v1\/admin\/acceptors\/([^/]+)\/verify$/);
      let result;
      if (match) result = reg.setVerified(decodeURIComponent(match[1]),body.verified !== false);
      else if (path === '/v1/admin/acceptors') result = reg.registerAcceptor(body);
      else if (path === '/v1/admin/beacons') result = reg.registerBeacon(body);
      else return json({error:'Unknown route'},404);
      this.db.exec('INSERT OR REPLACE INTO beacon_state VALUES(1,?)',JSON.stringify(reg.serialize()));
      return json(result);
    }
    const match = path.match(/^\/v1\/deeds(?:\/(\d+)(?:\/(claim|release|submit|verify|reject|cancel|record-reward|appeal))?)?$/);
    if (!match && !(path === '/v1/rewards' && method === 'GET')) return json({error:'Unknown route'},404);
    const id = Number(match?.[1] || 0);
    if (method === 'GET' && !match?.[2]) {
      const params = Object.fromEntries(url.searchParams);
      const rows = id ? this.db.exec('SELECT * FROM deeds WHERE id=?',id) : this.db.exec('SELECT * FROM deeds ORDER BY id');
      const values = [];
      for (const row of rows) {
        const board = this.board(row);
        if (id) return json(board.publicDeed(id));
        values.push(...(path === '/v1/rewards' ? board.listRewards(params) : board.listDeeds(params)));
      }
      return id ? json({error:'Unknown deed'},404) : json(values);
    }
    if (method !== 'POST' || (id && !match[2])) return json({error:'Unknown route'},404);
    const action = match[2] || 'post';
    const key = String(body.auth?.actor || '').toLowerCase() + ':' + String(body.auth?.nonce || '');
    const row = this.db.exec('SELECT doc FROM challenges WHERE k=?',key).toArray()[0];
    if (row) auth.challenges.set(key,JSON.parse(row.doc));
    const actor = auth.verify({action,deedId:id,body,auth:body.auth});
    this.db.exec('DELETE FROM challenges WHERE k=?',key);
    const board = this.board(id && this.db.exec('SELECT * FROM deeds WHERE id=?',id).toArray()[0]);
    if (!id) board.nextId = this.db.exec('SELECT COALESCE(MAX(id),0)+1 AS id FROM deeds').one().id;
    let result;
    try { result = apply(board,auth,action,id,body,actor); }
    catch (e) { return json({error:e.message},e.status || 400); }
    const deed = [...board.deeds.values()][0];
    this.db.exec('INSERT OR REPLACE INTO deeds VALUES(?,?,?)',deed.id,JSON.stringify(deed),JSON.stringify(board.rewards.get(deed.id) || null));
    for (const event of board.audit) this.db.exec('INSERT INTO events(event) VALUES(?)',JSON.stringify(event));
    return json(result);
  }
  board(row) {
    if (!row) return new DeedBoard();
    const reward = JSON.parse(row.reward);
    return DeedBoard.restore({version:1,deeds:[JSON.parse(row.doc)],rewards:reward ? [reward] : []});
  }
}
