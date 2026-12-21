import json, base64
P = '/tmp/bb/index.js'
s = open(P).read()
def rep(a, b, n=1):
    global s
    c = s.count(a); assert c == n, (a[:90], c); s = s.replace(a, b)

# --- server: kinds, mixes, public item, media redirect, CSP, meta, credits ---
rep("const oaIsProgram = i => i.kind === 'music' || i.kind === 'show' || i.kind === 'youtube' || i.kind === 'mixcloud';",
    "const oaIsProgram = i => i.kind === 'music' || i.kind === 'show' || i.kind === 'youtube' || i.kind === 'mixcloud' || i.kind === 'soundcloud';\n"
    "// DJ mixes: Mixcloud and SoundCloud embeds, plus YouTube or Archive.org items marked as mixes.\n"
    "const oaIsMix = i => i.kind === 'mixcloud' || i.kind === 'soundcloud' || i.isMix === true;")
rep("(row.kind === 'show' || row.kind === 'youtube' || row.kind === 'mixcloud' || row.duration > 600)",
    "(row.kind === 'show' || row.kind === 'youtube' || row.kind === 'mixcloud' || row.kind === 'soundcloud' || row.duration > 600)")
a = s.index("function oaChoose(lib, st, genre, rem) {"); b = s.index("\n}\n", a)
body = s[a:b]
body2 = body.replace("i.kind === 'mixcloud'", "oaIsMix(i)").replace("i.kind !== 'mixcloud'", "!oaIsMix(i)")
s = s[:a] + body2 + s[b:]
rep("  if (i.kind === 'mixcloud') { out.mcKey = i.mcKey; out.src = null; if (i.sourceUrl) out.link = i.sourceUrl; }\n",
    "  if (i.kind === 'mixcloud') { out.mcKey = i.mcKey; out.src = null; if (i.sourceUrl) out.link = i.sourceUrl; }\n"
    "  if (i.kind === 'soundcloud') { out.scUrl = i.scUrl; out.src = null; if (i.sourceUrl) out.link = i.sourceUrl; }\n"
    "  if (i.extUrl && i.sourceUrl) out.link = i.sourceUrl;\n")
rep("      if (!item || !item.bytes) return oa404();\n      return await oaServeFile(request, env, item);",
    "      if (item && item.extUrl && item.enabled !== false) return new Response(null, {status:302, headers:{Location:item.extUrl, 'Cache-Control':'no-store'}});\n"
    "      if (!item || !item.bytes) return oa404();\n      return await oaServeFile(request, env, item);")
rep("script-src 'self' https://www.youtube.com https://widget.mixcloud.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player-widget.mixcloud.com https://www.mixcloud.com; img-src 'self' data:; media-src 'self' blob:;",
    "script-src 'self' https://www.youtube.com https://widget.mixcloud.com https://w.soundcloud.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player-widget.mixcloud.com https://www.mixcloud.com https://w.soundcloud.com; img-src 'self' data:; media-src 'self' blob: https://archive.org https://*.archive.org https://*.us.archive.org;")
rep("  const kind = current.kind === 'youtube' || current.kind === 'mixcloud' ? current.kind : b.kind ?? current.kind ?? 'music';",
    "  const kind = current.kind === 'youtube' || current.kind === 'mixcloud' || current.kind === 'soundcloud' ? current.kind : b.kind ?? current.kind ?? 'music';")
rep("  if (kind !== 'youtube' && kind !== 'mixcloud' && !Object.hasOwn(OA_KINDS, kind))",
    "  if (kind !== 'youtube' && kind !== 'mixcloud' && kind !== 'soundcloud' && !Object.hasOwn(OA_KINDS, kind))")
rep("  const mc = items.filter(i => i.kind === 'mixcloud').sort(byTitle);",
    "  const mc = items.filter(i => i.kind === 'mixcloud' || i.kind === 'soundcloud' || (i.isMix && i.kind !== 'youtube')).sort(byTitle);")

# --- client ---
ls = s.index('\nconst assets = ') + 1; le = s.index('\n', ls)
line = s[ls:le]; obj = json.loads(line[line.index('{'):line.rindex('}') + 1])
dec = lambda k: base64.b64decode(obj[k]).decode()
def enc(k, v): obj[k] = base64.b64encode(v.encode()).decode()
def r(t, a, b):
    assert t.count(a) == 1, (a[:80], t.count(a)); return t.replace(a, b)
js = dec('/onair.js')
js = r(js, "mixcloud:'DJ MIX'};", "mixcloud:'DJ MIX', soundcloud:'DJ MIX'};")
js = r(js, "|| k === 'youtube' || k === 'mixcloud';", "|| k === 'youtube' || k === 'mixcloud' || k === 'soundcloud';")
js = r(js, "  function ui() {", """  // SoundCloud mixes play in the official SoundCloud widget inside the same screen.
  let sc = null, scFor = '', scApi = null;
  function scLoadApi() {
    if (scApi) return scApi;
    scApi = new Promise((res, rej) => {
      if (window.SC && window.SC.Widget) { res(window.SC); return; }
      const t = document.createElement('script'); t.src = 'https://w.soundcloud.com/player/api.js';
      t.onload = () => window.SC ? res(window.SC) : rej(Error('sc')); t.onerror = () => { scApi = null; rej(Error('sc')); }; document.head.append(t);
    });
    return scApi;
  }
  async function scPlay(c) {
    media.pause(); media.removeAttribute('src'); media.loop = false; media.load();
    if (yt) { try { yt.destroy(); } catch {} yt = null; } ytFor = ''; mcFor = ''; mc = null;
    $('oaScreen').classList.remove('oa-yt-fail');
    const k = keyOf(c); scFor = k;
    const f = document.createElement('iframe');
    f.src = 'https://w.soundcloud.com/player/?visual=true&auto_play=true&show_comments=false&url=' + encodeURIComponent(c.scUrl);
    f.allow = 'autoplay; encrypted-media'; f.title = 'SoundCloud player: ' + c.title; f.loading = 'eager';
    ytBox.replaceChildren(f); ytBox.hidden = false; $('oaScreen').classList.add('oa-yt-on');
    let S; try { S = await scLoadApi(); } catch { say('If the mix has not started, press play on the SoundCloud player.'); return; }
    if (scFor !== k) return;
    try {
      const w = S.Widget(f); sc = w;
      w.bind(S.Widget.Events.READY, () => { if (scFor !== k) return; try { w.seekTo(Math.max(0, elapsed(c)) * 1000); w.play(); } catch {} });
      w.bind(S.Widget.Events.PLAY, () => { if (scFor === k) say(''); });
    } catch {}
    setTimeout(() => { if (scFor === k && sc) try { sc.isPaused(p => { if (p && scFor === k) say('If the mix has not started, press play on the SoundCloud player.'); }); } catch {} }, 6000);
  }
  function scDrift(c) {
    if (!sc) return;
    try { sc.isPaused(p => { if (p) return; sc.getPosition(ms => { const at = elapsed(c); if (Math.abs(ms / 1000 - at) > 5) sc.seekTo(at * 1000); }); }); } catch {}
  }

  function ui() {""")
js = r(js, "    if (c.kind === 'mixcloud' && c.mcKey) { mcPlay(c); session(c); return; }\n    if (mcFor || mc) mcStop();",
       "    if (c.kind === 'mixcloud' && c.mcKey) { scFor = ''; sc = null; mcPlay(c); session(c); return; }\n"
       "    if (c.kind === 'soundcloud' && c.scUrl) { scPlay(c); session(c); return; }\n"
       "    if (scFor || sc) { scFor = ''; sc = null; if (!yt && !mc) ytStop(); }\n    if (mcFor || mc) mcStop();")
js = r(js, "    if (mcFor || mc) { mcFor = ''; mc = null; }", "    if (mcFor || mc) { mcFor = ''; mc = null; }\n    if (scFor || sc) { scFor = ''; sc = null; }")
js = r(js, "    if (c.kind === 'mixcloud') { if (Date.now() - lastDrift > 8000) { lastDrift = Date.now(); mcDrift(c); } return; }",
       "    if (c.kind === 'mixcloud') { if (Date.now() - lastDrift > 8000) { lastDrift = Date.now(); mcDrift(c); } return; }\n"
       "    if (c.kind === 'soundcloud') { if (Date.now() - lastDrift > 8000) { lastDrift = Date.now(); scDrift(c); } return; }")
enc('/onair.js', js)
ad = dec('/admin-onair.js')
ad = r(ad, "mixcloud:'Mixcloud mix'};", "mixcloud:'Mixcloud mix', soundcloud:'SoundCloud mix'};")
ad = r(ad, "|| i.kind === 'youtube' || i.kind === 'mixcloud';\n", "|| i.kind === 'youtube' || i.kind === 'mixcloud' || i.kind === 'soundcloud';\n      if (i.kind === 'soundcloud') { const o = el('option', '', 'SoundCloud mix'); o.value = 'soundcloud'; k.append(o); k.value = 'soundcloud'; k.disabled = true; }\n")
ad = r(ad, "i.kind === 'mixcloud' ? `Mixcloud link${i.channel ? ' · ' + i.channel : ''} · added ${when(i.addedAt)}` :",
       "i.kind === 'mixcloud' ? `Mixcloud link${i.channel ? ' · ' + i.channel : ''} · added ${when(i.addedAt)}` : i.kind === 'soundcloud' ? `SoundCloud link${i.channel ? ' · ' + i.channel : ''} · added ${when(i.addedAt)}` : i.extUrl ? `Archive.org link${i.channel ? ' · ' + i.channel : ''} · added ${when(i.addedAt)}` :")
ad = r(ad, "i.kind === 'mixcloud' ? 'Listen on Mixcloud' : 'Play file'); pv.href = i.kind === 'youtube' ? 'https://www.youtube.com/watch?v=' + i.ytId : i.kind === 'mixcloud' ? i.sourceUrl :",
       "i.kind === 'mixcloud' ? 'Listen on Mixcloud' : i.kind === 'soundcloud' ? 'Listen on SoundCloud' : i.extUrl ? 'Listen on Archive.org' : 'Play file'); pv.href = i.kind === 'youtube' ? 'https://www.youtube.com/watch?v=' + i.ytId : (i.kind === 'mixcloud' || i.kind === 'soundcloud' || i.extUrl) ? i.sourceUrl :")
enc('/admin-onair.js', ad)
s = s[:ls] + line[:line.index('{')] + json.dumps(obj, separators=(',', ':')) + line[line.rindex('}') + 1:] + s[le:]
open(P, 'w').write(s)
print('ok')
