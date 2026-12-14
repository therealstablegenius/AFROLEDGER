
// ---------- AI mix finder ----------
// Twice a day (about 6 AM and 6 PM Kansas City time) the station searches Mixcloud and YouTube for classic
// hip hop mixes and radio shows, has Cloudflare AI judge each find, and keeps the Hip Hop Mixes block stocked.
// Sources: Mixcloud, SoundCloud, YouTube and Archive.org. Finds the AI rates as a good fit and likely clean go on the air;
// unclear ones wait in Admin, switched off. Mixes that vanish are switched off automatically.
const MB_KEY = 'editor/onair-mixbot.json';
const MB_GENRE = 'Hip Hop Mixes';
const MB_ON_CAP = 30;          // most AI-picked mixes on the air at once (mixes you add yourself never count)
const MB_HOLD_CAP = 60;        // most AI finds kept switched off, waiting
const MB_PER_RUN = 8;          // new finds per run
const MB_MIN = 20 * 60, MB_MAX = 90 * 60; // seconds; 90 minutes fits the 95-minute block
const MB_MC_QUERIES = ['mr magic rap attack', 'red alert kiss fm', 'wbls 1986', 'wrks kiss fm 1987', 'wjlb detroit', 'chuck chillout kiss fm',
  'marley marl rap attack', 'awesome 2 radio', 'old school hip hop radio show 1980s', 'hip hop mixtape 1987', 'hip hop mixtape 1988',
  'kansas city hip hop mix', 'kc hip hop mixtape', '80s hip hop mixtape', 'golden era hip hop radio', 'stretch armstrong bobbito',
  'power 106 1988', 'wpgc 1980s', 'hot 97 1994', 'dj red alert 1988', 'old school hip hop mix', 'boom bap classics mix', 'dj fresh 1988', 'new jack swing mix'];
const MB_YT_QUERIES = ['old school hip hop radio show 1986', '80s hip hop mixtape full', 'golden era hip hop mix 1988', 'kansas city hip hop mix',
  'mr magic rap attack full show', 'kiss fm red alert 1987 full', 'classic hip hop radio aircheck', '90s hip hop radio mix show'];
const MB_SC_QUERIES = ['red alert kiss fm', 'mr magic rap attack', 'old school hip hop mixtape', 'wbls 1980s', 'kiss fm 1988 hip hop', 'kansas city hip hop mix',
  '80s hip hop radio show', 'golden era hip hop mix', 'wrks 98.7 kiss fm', 'chuck chillout', 'hip hop mixtape 1989', 'boom bap classics mix'];
const MB_AR_QUERIES = ['"rap attack"', '"red alert" AND kiss', 'subject:"hip hop" AND (mixtape OR "mix tape")', '"old school" AND "hip hop" AND radio',
  'wbls AND rap', '"kiss fm" AND hip hop', 'subject:"hip-hop" AND radio', 'mixtape AND (1986 OR 1987 OR 1988 OR 1989)'];
const MB_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast'];
const mbUA = {'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept-Language':'en-US,en;q=0.9'};

async function mbReadState(env) {
  try { const o = await env.BUCKET.get(MB_KEY); if (o) return {runs:0, seen:{}, log:[], ...(await o.json())}; } catch {}
  return {runs:0, seen:{}, log:[]};
}
async function mbSaveState(env, s) {
  const keys = Object.keys(s.seen); if (keys.length > 3000) for (const k of keys.sort((a, b) => s.seen[a] - s.seen[b]).slice(0, keys.length - 3000)) delete s.seen[k];
  s.log = s.log.slice(-40);
  await env.BUCKET.put(MB_KEY, JSON.stringify(s), {httpMetadata:{contentType:'application/json'}});
}
const mbPick = (list, n, run) => Array.from({length:Math.min(n, list.length)}, (_, i) => list[(run * n + i) % list.length]);
const mbHms = s => { const p = String(s || '').split(':').map(Number); return p.some(isNaN) ? 0 : p.reduce((a, v) => a * 60 + v, 0); };

async function mbMixcloudSearch(q) {
  try {
    const r = await withTimeout(fetch('https://api.mixcloud.com/search/?' + new URLSearchParams({q, type:'cloudcast', limit:'20'})), 6000);
    if (!r.ok) return [];
    return ((await r.json()).data || []).map(c => ({platform:'mixcloud', ref:c.key, title:oaLine(c.name, 200), uploader:oaLine(c.user?.name || c.user?.username, 100),
      channel:c.user?.username || '', duration:Number(c.audio_length) || 0, tags:(c.tags || []).map(t => t.name).slice(0, 6), plays:c.play_count || 0}));
  } catch { return []; }
}
async function mbMixcloudDetail(key) {
  try {
    const r = await withTimeout(fetch('https://api.mixcloud.com' + key), 5000);
    if (r.status === 404) return {gone:true};
    if (!r.ok) return null;
    const d = await r.json();
    return {description:oaLine(d.description, 500), tracks:(d.sections || []).map(s => oaLine((s.track?.artist?.name || '') + ' - ' + (s.track?.name || ''), 90)).filter(Boolean).slice(0, 25)};
  } catch { return null; }
}
async function mbYoutubeSearch(q) {
  try {
    const r = await withTimeout(fetch('https://www.youtube.com/results?sp=EgIQAQ%253D%253D&search_query=' + encodeURIComponent(q), {headers:mbUA}), 6000);
    if (!r.ok) return [];
    const html = await r.text(), out = [];
    for (const chunk of html.split('"videoRenderer":{"videoId":"').slice(1, 30)) {
      const body = chunk.slice(0, 9000), vid = /^([\w-]{11})"/.exec(body)?.[1]; if (!vid) continue;
      const len = /"lengthText":\{"accessibility":\{[^}]*\}\},"simpleText":"([\d:]+)"/.exec(body)?.[1] || /"lengthText":\{[^{}]*"simpleText":"([\d:]+)"/.exec(body)?.[1] || '';
      const title = /"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(body)?.[1] || '';
      const owner = /"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(body)?.[1] || '';
      let t = title, o = owner; try { t = JSON.parse('"' + title + '"'); o = JSON.parse('"' + owner + '"'); } catch {}
      if (len && !out.some(x => x.ref === vid)) out.push({platform:'youtube', ref:vid, title:oaLine(t, 200), uploader:oaLine(o, 100), duration:mbHms(len), tags:[]});
    }
    return out.slice(0, 12);
  } catch { return []; }
}
async function mbScClientId(env) {
  try { const c = env.STATION && await env.STATION.get('mixbot:scid', 'json'); if (c && c.id && Date.now() - c.at < 86400000) return c.id; } catch {}
  try {
    const h = await (await withTimeout(fetch('https://soundcloud.com/', {headers:mbUA}), 6000)).text();
    const urls = [...h.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js/g)].map(m => m[0]).reverse().slice(0, 4);
    for (const u of urls) {
      const id = /client_id:"([A-Za-z0-9]{32})"/.exec(await (await withTimeout(fetch(u, {headers:mbUA}), 6000)).text())?.[1];
      if (id) { if (env.STATION) await env.STATION.put('mixbot:scid', JSON.stringify({id, at:Date.now()})); return id; }
    }
  } catch {}
  return '';
}
async function mbSoundcloudSearch(env, q) {
  const id = await mbScClientId(env); if (!id) return [];
  try {
    const r = await withTimeout(fetch('https://api-v2.soundcloud.com/search/tracks?' + new URLSearchParams({q, limit:'20', client_id:id}), {headers:mbUA}), 6000);
    if (!r.ok) { if (r.status === 401 || r.status === 403) await env.STATION?.delete('mixbot:scid'); return []; }
    return ((await r.json()).collection || []).filter(t => t.embeddable_by === 'all' && t.streamable !== false && t.policy !== 'BLOCK' && t.permalink_url)
      .map(t => ({platform:'soundcloud', ref:t.permalink_url, title:oaLine(t.title, 200), uploader:oaLine(t.user?.username, 100), channel:t.user?.permalink_url || '',
        duration:Math.round((t.full_duration || t.duration || 0) / 1000), tags:[t.genre, ...String(t.tag_list || '').split(/\s+/)].filter(Boolean).slice(0, 6),
        description:oaLine(t.description, 500), plays:t.playback_count || 0}));
  } catch { return []; }
}
const mbLen = v => { const n = Number(v); return isFinite(n) ? n : mbHms(v); };
async function mbArchiveSearch(q) {
  try {
    const u = 'https://archive.org/advancedsearch.php?' + new URLSearchParams({q:'(' + q + ') AND mediatype:audio', 'fl[]':'identifier', rows:'12', sort:'downloads desc', output:'json'});
    const r = await withTimeout(fetch(u + '&fl[]=title&fl[]=creator&fl[]=downloads'), 6000);
    if (!r.ok) return [];
    return ((await r.json()).response?.docs || []).map(d => ({platform:'archive', id:d.identifier, ref:d.identifier, title:oaLine(Array.isArray(d.title) ? d.title[0] : d.title, 200),
      uploader:oaLine(Array.isArray(d.creator) ? d.creator[0] : d.creator, 100), channel:'', duration:0, tags:[], plays:d.downloads || 0}));
  } catch { return []; }
}
async function mbArchiveDetail(c) {
  try {
    const r = await withTimeout(fetch('https://archive.org/metadata/' + encodeURIComponent(c.id)), 6000);
    if (!r.ok) return null;
    const d = await r.json(); if (!d || !d.files) return {gone:true};
    const files = d.files.filter(f => /mp3/i.test(f.format || '') && /\.mp3$/i.test(f.name || '')).map(f => ({name:f.name, len:mbLen(f.length)}))
      .filter(f => f.len >= MB_MIN && f.len <= MB_MAX).sort((a, b) => b.len - a.len);
    if (!files.length) return {gone:true};
    const f = files[0], m = d.metadata || {};
    return {file:f.name, duration:Math.round(f.len), ref:c.id + '/' + f.name, description:oaLine(String(m.description || '').replace(/<[^>]+>/g, ' '), 500),
      tags:[].concat(m.subject || []).slice(0, 6), uploader:c.uploader || oaLine(m.creator, 100)};
  } catch { return null; }
}
const mbKeyOf = i => i.kind === 'mixcloud' ? 'mixcloud:' + i.mcKey : i.kind === 'youtube' ? 'youtube:' + i.ytId : i.kind === 'soundcloud' ? 'soundcloud:' + i.scUrl : i.extId ? 'archive:' + i.extId : '';
async function mbAvailable(i) {
  try {
    if (i.kind === 'mixcloud') { const r = await withTimeout(fetch('https://api.mixcloud.com' + i.mcKey), 5000); return r.status === 404 ? false : r.ok ? true : null; }
    if (i.kind === 'soundcloud') { const r = await withTimeout(fetch('https://soundcloud.com/oembed?format=json&url=' + encodeURIComponent(i.scUrl)), 5000); return r.ok ? true : (r.status === 404 || r.status === 403) ? false : null; }
    if (i.extUrl) { const r = await withTimeout(fetch(i.extUrl, {method:'HEAD', redirect:'follow'}), 6000); return r.ok ? true : (r.status === 404 || r.status === 403 || r.status === 401) ? false : null; }
    if (i.kind === 'youtube') { const r = await withTimeout(fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + i.ytId)), 5000); return r.ok ? true : (r.status === 404 || r.status === 401 || r.status === 403) ? false : null; }
  } catch {}
  return null;
}

// Ask Cloudflare AI to judge a batch. Returns [{i, fit, clean, radio, artist, reason}].
async function mbJudge(env, cands) {
  if (!env.AI || !cands.length) return [];
  const list = cands.map((c, i) => ({i, platform:c.platform, title:c.title, uploader:c.uploader, minutes:Math.round(c.duration / 60), tags:c.tags,
    description:c.description || '', tracks:c.tracks || []}));
  const system = 'You program the Hip Hop Mixes block on Blueback Radio, a Kansas City station. The block plays classic hip hop: old school and golden era ' +
    'mixtapes, DJ mixes and recorded radio rap shows (about 1979 to 1999), like Mr. Magic\'s Rap Attack on WBLS, Red Alert on KISS FM, WJLB Detroit, ' +
    'and Kansas City DJs such as DJ Fresh. The station plays clean content only. For each candidate decide: fit (0-10, how well it matches that vein; ' +
    'modern trap, EDM, reggaeton, pop or non-hip-hop mixes score low; a 2020s DJ playing 1980s classics can still score well), clean ("likely" if a ' +
    'radio broadcast edit, labeled clean, or the tracklist is radio-friendly; "explicit" if labeled explicit, dirty, uncut, NSFW, or built around ' +
    'explicit records; "unknown" otherwise), radio (true if it is a recording of an actual radio broadcast), artist (a short credit, the DJ or station), ' +
    'reason (under 15 words). Reply with only a JSON array like [{"i":0,"fit":8,"clean":"likely","radio":true,"artist":"Mr. Magic, WBLS","reason":"..."}].';
  for (const model of MB_MODELS) {
    try {
      const r = await env.AI.run(model, {messages:[{role:'system', content:system}, {role:'user', content:JSON.stringify(list)}], max_tokens:1800, temperature:0.1});
      const txt = typeof r?.response === 'string' ? r.response : JSON.stringify(r?.response ?? '');
      const a = txt.indexOf('['), b = txt.lastIndexOf(']');
      if (a < 0 || b < a) continue;
      const arr = JSON.parse(txt.slice(a, b + 1));
      if (Array.isArray(arr) && arr.length) return arr.filter(x => x && Number.isInteger(x.i) && x.i >= 0 && x.i < cands.length).map(x => ({...x, model}));
    } catch {}
  }
  return [];
}

async function mbRun(env, why = 'schedule') {
  const s = await mbReadState(env); s.runs = (s.runs || 0) + 1;
  const report = {at:oaNow(), why, searched:[], found:0, judged:0, added:[], held:[], rejected:0, unavailable:[], back:[], rotated:[], errors:[]};
  const {lib} = await oaReadLib(env, true);
  const have = new Set(lib.items.map(mbKeyOf).filter(Boolean));

  // 1. Health check: rotate through the mixes in the block (12 per run).
  const mixes = lib.items.filter(i => i.kind === 'mixcloud' || i.kind === 'soundcloud' || i.isMix || (i.kind === 'youtube' && i.genre === MB_GENRE));
  const checks = mbPick(mixes, 10, s.runs - 1), health = {};
  for (const i of checks) health[i.id] = await mbAvailable(i);

  // 2. Search: 5 Mixcloud and 2 YouTube searches per run, rotating through the lists.
  const qs = [...mbPick(MB_MC_QUERIES, 3, s.runs - 1).map(q => ['mixcloud', q]), ...mbPick(MB_SC_QUERIES, 2, s.runs - 1).map(q => ['soundcloud', q]),
    ...mbPick(MB_YT_QUERIES, 2, s.runs - 1).map(q => ['youtube', q]), ...mbPick(MB_AR_QUERIES, 2, s.runs - 1).map(q => ['archive', q])];
  let arDetails = 0;
  let cands = [];
  for (const [pf, q] of qs) {
    const got = pf === 'mixcloud' ? await mbMixcloudSearch(q) : pf === 'soundcloud' ? await mbSoundcloudSearch(env, q) : pf === 'archive' ? await mbArchiveSearch(q) : await mbYoutubeSearch(q);
    report.searched.push(pf + ': ' + q + ' (' + got.length + ')');
    for (const c of got) {
      const k = c.platform + ':' + c.ref;
      if (have.has(k) || s.seen[k] || cands.some(x => x.platform + ':' + x.ref === k)) continue;
      if (c.platform === 'archive') {
        if ([...have].some(h => h.startsWith('archive:' + c.id + '/')) || arDetails >= 6) continue;
        arDetails++; s.seen[k] = Date.now();
        const d = await mbArchiveDetail(c); if (!d || d.gone) continue;
        Object.assign(c, d); if (have.has('archive:' + c.ref)) continue;
      }
      if (!(c.duration >= MB_MIN && c.duration <= MB_MAX)) continue;
      cands.push(c);
    }
  }
  report.found = cands.length;
  cands.sort((a, b) => (b.plays || 0) - (a.plays || 0));
  // Keep a mix of platforms in each batch.
  const byPf = {}; for (const c of cands) (byPf[c.platform] ||= []).push(c);
  cands = []; for (let n = 0; cands.length < 16 && Object.values(byPf).some(a => a.length); n++) for (const a of Object.values(byPf)) if (a.length && cands.length < 16) cands.push(a.shift());
  for (const c of cands.filter(c => c.platform === 'mixcloud').slice(0, 5)) {
    const d = await mbMixcloudDetail(c.ref);
    if (d?.gone) c.gone = true; else if (d) Object.assign(c, d);
  }
  cands = cands.filter(c => !c.gone);

  // 3. AI judging.
  const verdicts = await mbJudge(env, cands);
  report.judged = verdicts.length;
  if (cands.length && !verdicts.length) report.errors.push('AI did not return a usable answer; nothing new was added this run.');
  const now = Date.now(), fresh = [];
  for (const v of verdicts) {
    const c = cands[v.i]; if (!c) continue;
    s.seen[c.platform + ':' + c.ref] = now;
    const fit = Math.max(0, Math.min(10, Number(v.fit) || 0)), clean = ['likely', 'explicit', 'unknown'].includes(v.clean) ? v.clean : 'unknown';
    if (fit < 7 || clean === 'explicit') { report.rejected++; continue; }
    fresh.push({c, fit, clean, radio:Boolean(v.radio), artist:oaLine(v.artist, 120) || c.uploader, reason:oaLine(v.reason, 160), model:v.model});
  }
  fresh.sort((a, b) => b.fit - a.fit || (b.clean === 'likely') - (a.clean === 'likely'));

  // 4. Save everything in one library write.
  await oaLibTx(env, l => {
    for (const [id, ok] of Object.entries(health)) {
      const i = l.items.find(x => x.id === id); if (!i || ok === null) continue;
      if (ok === false && i.enabled !== false) { i.enabled = false; i.unavailable = oaNow(); report.unavailable.push(i.title); oaAudit(l, 'mixbot', 'unavailable', i.id, {title:i.title}); }
      else if (ok === true && i.unavailable) { delete i.unavailable; if (i.enabled === false) { i.enabled = true; report.back.push(i.title); oaAudit(l, 'mixbot', 'available_again', i.id, {title:i.title}); } }
    }
    const bot = () => l.items.filter(i => i.mixbot);
    let onCount = bot().filter(i => i.enabled !== false).length, holdCount = bot().filter(i => i.enabled === false && !i.unavailable).length;
    for (const f of fresh.slice(0, MB_PER_RUN)) {
      const c = f.c, k = c.platform + ':' + c.ref;
      if (l.items.some(i => mbKeyOf(i) === k)) continue;
      const canAir = f.clean === 'likely' && onCount < MB_ON_CAP;
      const onDeck = f.clean === 'likely';
      if (!canAir && holdCount >= MB_HOLD_CAP) continue;
      const id = oaRand(8), base = {id, title:c.title, artist:f.artist, genre:MB_GENRE, kcmo:/\b(kc|kansas city|kcmo|kck)\b/i.test(c.title + ' ' + c.tags.join(' ')),
        enabled:canAir, duration:c.duration, bytes:0, key:null, addedAt:oaNow(), channel:c.platform === 'mixcloud' ? c.channel : c.uploader, rightsConfirmedAt:null,
        mixbot:{at:oaNow(), fit:f.fit, clean:f.clean, radio:f.radio, reason:f.reason, model:f.model, onDeck,
          review:canAir ? '' : onDeck ? 'On deck: goes on when an AI pick rotates out.' : 'Clean status unknown: listen first, then turn it on.'}};
      const item = c.platform === 'mixcloud'
        ? {...base, kind:'mixcloud', mcKey:c.ref, video:false, mime:'audio/mixcloud', source:'mixcloud', sourceUrl:'https://www.mixcloud.com' + c.ref, channelUrl:'https://www.mixcloud.com/' + c.channel + '/', license:'Mixcloud official embed', credit:'Official Mixcloud embed, uploaded by ' + (c.uploader || c.channel)}
        : c.platform === 'soundcloud'
        ? {...base, kind:'soundcloud', scUrl:c.ref, video:false, mime:'audio/soundcloud', source:'soundcloud', sourceUrl:c.ref, channelUrl:c.channel, license:'SoundCloud official embed', credit:'Official SoundCloud embed, uploaded by ' + c.uploader}
        : c.platform === 'archive'
        ? {...base, kind:'show', isMix:true, extId:c.ref, extUrl:'https://archive.org/download/' + encodeURIComponent(c.id) + '/' + c.file.split('/').map(encodeURIComponent).join('/'), video:false, mime:'audio/mpeg', source:'archive', sourceUrl:'https://archive.org/details/' + c.id, channel:c.uploader || 'Internet Archive', channelUrl:'https://archive.org/details/' + c.id, license:'Internet Archive item', credit:'From the Internet Archive' + (c.uploader ? ', uploaded as ' + c.uploader : '')}
        : {...base, kind:'youtube', isMix:true, ytId:c.ref, video:true, mime:'video/youtube', source:'youtube', sourceUrl:'https://www.youtube.com/watch?v=' + c.ref, channelUrl:'', license:'YouTube official embed', credit:'Official YouTube embed from ' + c.uploader};
      l.items.push(item); oaAudit(l, 'mixbot', 'add', id, {title:item.title, via:c.platform, on:canAir, fit:f.fit, clean:f.clean});
      if (canAir) { onCount++; report.added.push(item.title); } else { holdCount++; report.held.push(item.title); }
    }
    // Keep the selection fresh: when the AI picks are full, swap up to 2 of the longest-running out for on-deck picks.
    const deck = bot().filter(i => i.enabled === false && !i.unavailable && i.mixbot.onDeck).sort((a, b) => b.mixbot.fit - a.mixbot.fit);
    const live = bot().filter(i => i.enabled !== false).sort((a, b) => String(a.mixbot.onAt || a.addedAt).localeCompare(String(b.mixbot.onAt || b.addedAt)));
    if (onCount >= MB_ON_CAP) for (let n = 0; n < 2 && deck.length && live.length; n++) {
      const out = live.shift(), inn = deck.shift();
      out.enabled = false; out.mixbot.onDeck = true; out.mixbot.review = 'Rested by the mix finder; it will come back in rotation.';
      inn.enabled = true; inn.mixbot.onAt = oaNow(); inn.mixbot.review = '';
      report.rotated.push(out.title + ' -> ' + inn.title); oaAudit(l, 'mixbot', 'rotate', inn.id, {out:out.id, title:inn.title});
    }
    oaAudit(l, 'mixbot', 'run', null, {added:report.added.length, held:report.held.length, unavailable:report.unavailable.length});
    return {};
  });
  s.last = report; s.log.push({at:report.at, why, added:report.added.length, held:report.held.length, rejected:report.rejected, unavailable:report.unavailable.length, errors:report.errors.length});
  await mbSaveState(env, s);
  return report;
}
async function mbCron(env, event) {
  try {
    const t = new Date(event && event.scheduledTime || Date.now());
    if (!env.BUCKET) return;
    if (env.STATION && (await env.STATION.get('mixbot:runnow')) === '1') { await env.STATION.delete('mixbot:runnow'); await mbRun(env, 'requested'); return; }
    if (t.getUTCMinutes() !== 5 || (t.getUTCHours() !== 12 && t.getUTCHours() !== 0)) return;
    if (env.STATION) {
      const slot = t.toISOString().slice(0, 13);
      if ((await env.STATION.get('mixbot:slot')) === slot) return;
      await env.STATION.put('mixbot:slot', slot);
    }
    await mbRun(env, 'schedule');
  } catch (e) {
    try { const s = await mbReadState(env); s.log.push({at:oaNow(), why:'schedule', error:String(e && e.message || e).slice(0, 200)}); await mbSaveState(env, s); } catch {}
  }
}
