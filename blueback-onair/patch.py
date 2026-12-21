import json,base64,re
s=open('/tmp/bb/index.v56.js').read()
def rep(a,b,n=1):
    global s
    c=s.count(a); assert c==n,(a[:80],c); s=s.replace(a,b)
rep("const oaIsProgram = i => i.kind === 'music' || i.kind === 'show' || i.kind === 'youtube';",
    "const oaIsProgram = i => i.kind === 'music' || i.kind === 'show' || i.kind === 'youtube' || i.kind === 'mixcloud';")
rep("(row.kind === 'show' || row.kind === 'youtube' || row.duration > 600)","(row.kind === 'show' || row.kind === 'youtube' || row.kind === 'mixcloud' || row.duration > 600)")
rep("  if (i.kind === 'youtube') { out.ytId = i.ytId; out.src = null; }\n",
    "  if (i.kind === 'youtube') { out.ytId = i.ytId; out.src = null; }\n  if (i.kind === 'mixcloud') { out.mcKey = i.mcKey; out.src = null; if (i.sourceUrl) out.link = i.sourceUrl; }\n")
rep("const OA_PAGE_CSP = \"default-src 'self'; script-src 'self' https://www.youtube.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com;",
    "const OA_PAGE_CSP = \"default-src 'self'; script-src 'self' https://www.youtube.com https://widget.mixcloud.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player-widget.mixcloud.com https://www.mixcloud.com;")
rep("  const kind = current.kind === 'youtube' ? 'youtube' : b.kind ?? current.kind ?? 'music';\n  if (!title) throw new OaError('Give it a title.');\n  if (kind !== 'youtube' && ",
    "  const kind = current.kind === 'youtube' || current.kind === 'mixcloud' ? current.kind : b.kind ?? current.kind ?? 'music';\n  if (!title) throw new OaError('Give it a title.');\n  if (kind !== 'youtube' && kind !== 'mixcloud' && ")
rep("  const yt = items.filter(i => i.kind === 'youtube').sort(byTitle);\n",
    "  const yt = items.filter(i => i.kind === 'youtube').sort(byTitle);\n  const mc = items.filter(i => i.kind === 'mixcloud').sort(byTitle);\n")
rep("<ol class=\"oa-list oa-credits\">${li(ytRows)}</ol></section></main>`;",
    "<ol class=\"oa-list oa-credits\">${li(ytRows)}</ol></section>\n<section class=\"wrap oa-recent\" aria-labelledby=\"oaCrMc\"><p class=\"eyebrow\">MIXCLOUD</p><h2 id=\"oaCrMc\">DJ mixes</h2><p class=\"oa-note\">Played with the official Mixcloud embedded player, which reports plays to Mixcloud for licensing.</p><ol class=\"oa-list oa-credits\">${li(mc.map(i => `\"${oaEsc(i.title)}\" · ${oaEsc(i.artist)}${i.channel ? ' · uploaded by ' + oaEsc(i.channel) : ''} · <a href=\"${oaEsc(i.sourceUrl)}\" rel=\"noopener\" target=\"_blank\">Listen on Mixcloud</a>`))}</ol></section></main>`;")
rep("function oaChoose(lib, st, genre) {\n  const g = String(genre || '').toLowerCase();\n  let pool = lib.items.filter(i => oaIsProgram(i) && oaPlayable(i) && (g === OA_ALL.toLowerCase() || String(i.genre || '').toLowerCase() === g));\n  if (st.skipId) { pool = pool.filter(i => i.id !== st.skipId); st.skipId = null; }\n",
"function oaChoose(lib, st, genre, rem) {\n  const g = String(genre || '').toLowerCase();\n  let pool = lib.items.filter(i => oaIsProgram(i) && oaPlayable(i) && (g === OA_ALL.toLowerCase() || String(i.genre || '').toLowerCase() === g));\n  if (st.skipId) { pool = pool.filter(i => i.id !== st.skipId); st.skipId = null; }\n  // DJ mix blocks: start a Mixcloud mix only when it can finish before the block ends, rotate mixes by\n  // least recently played (no Kansas City priority among mixes), and fill any leftover time with music.\n  if (rem > 0 && pool.some(i => i.kind === 'mixcloud')) {\n    const fit = pool.filter(i => i.kind !== 'mixcloud' || i.duration * 1000 <= rem + 60000);\n    if (fit.some(i => i.kind === 'mixcloud')) {\n      let best = null;\n      for (const i of fit) if (i.kind === 'mixcloud' && (!best || (st.lastPlayed[i.id] || 0) < (st.lastPlayed[best.id] || 0))) best = i;\n      return best;\n    }\n    pool = fit.filter(i => i.kind !== 'mixcloud');\n    if (!pool.length) pool = lib.items.filter(i => i.kind === 'music' && oaPlayable(i));\n  }\n")
rep("    row = oaChoose(lib, st, b.genre);","    row = oaChoose(lib, st, b.genre, b.end - t);")
# assets
line_start=s.index('\nconst assets = ')+1; line_end=s.index('\n',line_start)
line=s[line_start:line_end]; obj=json.loads(line[line.index('{'):line.rindex('}')+1])
def dec(k): return base64.b64decode(obj[k]).decode()
def enc(k,v): obj[k]=base64.b64encode(v.encode()).decode()
js=dec('/onair.js')
def r(t,a,b):
    assert t.count(a)==1,(a[:70],t.count(a)); return t.replace(a,b)
js=r(js,"youtube:'NOW PLAYING'};","youtube:'NOW PLAYING', mixcloud:'DJ MIX'};")
js=r(js,"const program = k => k === 'music' || k === 'show' || k === 'youtube';","const program = k => k === 'music' || k === 'show' || k === 'youtube' || k === 'mixcloud';")
js=r(js,"""  function ui() {""","""  // Mixcloud DJ mixes play in the official Mixcloud widget inside the same screen.
  let mc = null, mcFor = '', mcApi = null;
  function mcLoadApi() {
    if (mcApi) return mcApi;
    mcApi = new Promise((res, rej) => {
      if (window.Mixcloud && window.Mixcloud.PlayerWidget) { res(window.Mixcloud); return; }
      const sc = document.createElement('script'); sc.src = 'https://widget.mixcloud.com/media/js/widgetApi.js';
      sc.onload = () => window.Mixcloud ? res(window.Mixcloud) : rej(Error('mc')); sc.onerror = () => { mcApi = null; rej(Error('mc')); }; document.head.append(sc);
    });
    return mcApi;
  }
  function mcStop() { mcFor = ''; mc = null; if (!yt) ytStop(); }
  async function mcPlay(c) {
    media.pause(); media.removeAttribute('src'); media.loop = false; media.load();
    if (yt) { try { yt.destroy(); } catch {} yt = null; } ytFor = '';
    $('oaScreen').classList.remove('oa-yt-fail');
    const k = keyOf(c); mcFor = k;
    const f = document.createElement('iframe');
    f.src = 'https://player-widget.mixcloud.com/widget/iframe/?autoplay=1&feed=' + encodeURIComponent(c.mcKey);
    f.allow = 'autoplay; encrypted-media'; f.title = 'Mixcloud player: ' + c.title; f.loading = 'eager';
    ytBox.replaceChildren(f); ytBox.hidden = false; $('oaScreen').classList.add('oa-yt-on');
    let M; try { M = await mcLoadApi(); } catch { say('If the mix has not started, press play on the Mixcloud player.'); return; }
    if (mcFor !== k) return;
    try {
      const w = M.PlayerWidget(f); mc = w;
      await w.ready; if (mcFor !== k) return;
      try { await w.seek(Math.max(0, elapsed(c))); } catch {}
      try { await w.play(); } catch {}
      w.events.play.on(() => { if (mcFor === k) say(''); });
    } catch {}
    setTimeout(() => { if (mcFor === k) mc && mc.getIsPaused && mc.getIsPaused().then(p => { if (p && mcFor === k) say('If the mix has not started, press play on the Mixcloud player.'); }).catch(() => {}); }, 6000);
  }
  async function mcDrift(c) {
    if (!mc || !mc.getPosition) return;
    try { if (await mc.getIsPaused()) return; const p = await mc.getPosition(), at = elapsed(c); if (Math.abs(p - at) > 5) await mc.seek(at); } catch {}
  }

  function ui() {""")
js=r(js,"    if (c.kind === 'youtube' && c.ytId) { ytPlay(c); session(c); return; }\n    if (ytFor || yt) ytStop();",
        "    if (c.kind === 'youtube' && c.ytId) { if (mcFor || mc || !document.getElementById('oaYt')) { mcFor = ''; mc = null; ytStop(); } ytPlay(c); session(c); return; }\n    if (c.kind === 'mixcloud' && c.mcKey) { mcPlay(c); session(c); return; }\n    if (mcFor || mc) mcStop();\n    if (ytFor || yt) ytStop();")
js=r(js,"    listening = false; key = '';\n    if (ytFor || yt) ytStop();","    listening = false; key = '';\n    if (mcFor || mc) { mcFor = ''; mc = null; }\n    if (ytFor || yt || !ytBox.hidden) ytStop();")
js=r(js,"    if (c.kind === 'youtube') { if (Date.now() - lastDrift > 4000) { lastDrift = Date.now(); ytDrift(c); } return; }",
        "    if (c.kind === 'youtube') { if (Date.now() - lastDrift > 4000) { lastDrift = Date.now(); ytDrift(c); } return; }\n    if (c.kind === 'mixcloud') { if (Date.now() - lastDrift > 8000) { lastDrift = Date.now(); mcDrift(c); } return; }")
enc('/onair.js',js)
ad=dec('/admin-onair.js')
ad=r(ad,"youtube:'YouTube video'};","youtube:'YouTube video', mixcloud:'Mixcloud mix'};")
ad=r(ad,"|| i.kind === 'youtube';\n      if (i.kind === 'youtube') {","|| i.kind === 'youtube' || i.kind === 'mixcloud';\n      if (i.kind === 'mixcloud') { const o = el('option', '', 'Mixcloud mix'); o.value = 'mixcloud'; k.append(o); k.value = 'mixcloud'; k.disabled = true; }\n      if (i.kind === 'youtube') {")
ad=r(ad,"i.kind === 'youtube' ? `YouTube link${i.channel ? ' · ' + i.channel : ''} · added ${when(i.addedAt)}` :","i.kind === 'youtube' ? `YouTube link${i.channel ? ' · ' + i.channel : ''} · added ${when(i.addedAt)}` : i.kind === 'mixcloud' ? `Mixcloud link${i.channel ? ' · ' + i.channel : ''} · added ${when(i.addedAt)}` :")
ad=r(ad,"const pv = el('a', '', i.kind === 'youtube' ? 'Watch on YouTube' : 'Play file'); pv.href = i.kind === 'youtube' ? 'https://www.youtube.com/watch?v=' + i.ytId : '/onair/media/' + i.id;",
        "const pv = el('a', '', i.kind === 'youtube' ? 'Watch on YouTube' : i.kind === 'mixcloud' ? 'Listen on Mixcloud' : 'Play file'); pv.href = i.kind === 'youtube' ? 'https://www.youtube.com/watch?v=' + i.ytId : i.kind === 'mixcloud' ? i.sourceUrl : '/onair/media/' + i.id;")
enc('/admin-onair.js',ad)
css=dec('/onair.css')+'\n.oa-player>*{min-width:0}.oa-screen{min-width:0;max-width:100%}.oa-screen video{max-width:100%}\n'
enc('/onair.css',css)
s=s[:line_start]+line[:line.index('{')]+json.dumps(obj,separators=(',',':'))+line[line.rindex('}')+1:]+s[line_end:]
open('/tmp/bb/index.js','w').write(s)
print('ok')
