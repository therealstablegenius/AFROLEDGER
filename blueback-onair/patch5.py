s=open('/tmp/bb/index.js').read()
old="""        if (!item || item.mime !== 'audio/mpeg' || !item.bytes || !(item.duration > 0)) { item = oaFind(lib, OA_STANDBY); elapsed = ((clock - c.started) / 1000) % item.duration; }
        const rate = item.bytes / item.duration;"""
new="""        // v3: Archive.org mixes (public MP3 files) are passed through with HTTP Range requests.
        let ext = null;
        if (item && item.extUrl && item.mime === 'audio/mpeg' && item.enabled !== false && item.duration > 0) {
          if (!(item.extUrl in extLen)) extLen[item.extUrl] = await oaExtLen(item.extUrl);
          if (extLen[item.extUrl] > 0) ext = {url:extLen[item.extUrl + '#u'] || item.extUrl, bytes:extLen[item.extUrl], duration:item.duration};
        }
        if (ext) item = ext;
        else if (!item || item.mime !== 'audio/mpeg' || !item.bytes || !(item.duration > 0)) { item = oaFind(lib, OA_STANDBY); elapsed = ((clock - c.started) / 1000) % item.duration; }
        const rate = item.bytes / item.duration;"""
assert old in s; s=s.replace(old,new)
old2="""        const probe = await env.BUCKET.get(item.key, {range:{offset:start, length:Math.min(8192, Math.max(1, end - start))}});"""
new2="""        const probe = await oaGetRange(env, item, start, Math.min(8192, Math.max(1, end - start)));"""
assert old2 in s; s=s.replace(old2,new2)
old3="""          const o = await env.BUCKET.get(item.key, {range:{offset:from, length:end - from}});"""
new3="""          const o = await oaGetRange(env, item, from, end - from);"""
assert old3 in s; s=s.replace(old3,new3)
old4="""    let lib, sim, clock = Date.now();"""
new4="""    let lib, sim, clock = Date.now(); const extLen = {};
    const oaExtLen = async u => { try { const r = await withTimeout(fetch(u, {method:'HEAD', redirect:'follow'}), 8000); const n = +r.headers.get('content-length') || 0;
      if (r.ok && n > 0) { extLen[u + '#u'] = r.url || u; return n; } } catch {} return 0; };"""
assert old4 in s; s=s.replace(old4,new4)
old5="""function oaStream(env) {"""
new5="""async function oaGetRange(env, item, offset, length) {
  if (!item.url) return env.BUCKET.get(item.key, {range:{offset, length}});
  try {
    const r = await withTimeout(fetch(item.url, {headers:{Range:'bytes=' + offset + '-' + (offset + length - 1)}, redirect:'follow'}), 15000);
    if (r.status !== 206 || !r.body) return null;
    return r;
  } catch { return null; }
}
function oaStream(env) {"""
assert old5 in s; s=s.replace(old5,new5,1)
open('/tmp/bb/index.js','w').write(s)
