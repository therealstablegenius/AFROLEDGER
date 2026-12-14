import json, base64
P='/tmp/bb/index.js'; s=open(P).read()
ls = s.index('\nconst assets = ') + 1; le = s.index('\n', ls)
line = s[ls:le]; obj = json.loads(line[line.index('{'):line.rindex('}') + 1])
dec = lambda k: base64.b64decode(obj[k]).decode()
def enc(k, v): obj[k] = base64.b64encode(v.encode()).decode()
js = dec('/onair.js'); css = dec('/onair.css')
def r(a, b, n=1):
    global js
    c = js.count(a); assert c == n, (a[:80], c); js = js.replace(a, b)
# helper after say
r("  const say = t => { msg.textContent = t || ''; };\n",
  "  const say = t => { msg.textContent = t || ''; };\n"
  "  // Phones (iPhone most of all) only start a Mixcloud or SoundCloud mix after a tap on that player, so show a clear banner.\n"
  "  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);\n"
  "  function tapHint(on, src) {\n"
  "    let t = document.getElementById('oaTap');\n"
  "    if (!on) { if (t) t.hidden = true; return; }\n"
  "    const sc = document.getElementById('oaScreen'); if (!sc) return;\n"
  "    if (!t) { t = document.createElement('div'); t.id = 'oaTap'; t.className = 'oa-tap'; t.setAttribute('role', 'status'); sc.append(t); }\n"
  "    t.textContent = 'Tap \\u25B6 on the ' + src + ' player to start the mix. It jumps to the live spot.'; t.hidden = false;\n"
  "  }\n")
# mixcloud
r("    const k = keyOf(c); mcFor = k;\n", "    const k = keyOf(c); mcFor = k; tapHint(false);\n    if (IOS) setTimeout(() => { if (mcFor === k && (!mc || !mc.getIsPaused)) tapHint(true, 'Mixcloud'); }, 1500);\n")
r("      w.events.play.on(() => { if (mcFor === k) say(''); });",
  "      w.events.play.on(() => { if (mcFor !== k) return; say(''); tapHint(false); setTimeout(() => { if (mcFor === k) mcDrift(c); }, 1500); });")
r("if (p && mcFor === k) say('If the mix has not started, press play on the Mixcloud player.'); }).catch(() => {}); }, 6000);",
  "if (p && mcFor === k) { say('If the mix has not started, press play on the Mixcloud player.'); tapHint(true, 'Mixcloud'); } }).catch(() => {}); }, IOS ? 2500 : 4000);")
r("    let M; try { M = await mcLoadApi(); } catch { say('If the mix has not started, press play on the Mixcloud player.'); return; }",
  "    let M; try { M = await mcLoadApi(); } catch { say('If the mix has not started, press play on the Mixcloud player.'); tapHint(true, 'Mixcloud'); return; }")
# soundcloud
r("    const k = keyOf(c); scFor = k;\n", "    const k = keyOf(c); scFor = k; tapHint(false);\n")
r("      w.bind(S.Widget.Events.PLAY, () => { if (scFor === k) say(''); });",
  "      w.bind(S.Widget.Events.PLAY, () => { if (scFor !== k) return; say(''); tapHint(false); setTimeout(() => { if (scFor === k) scDrift(c); }, 1500); });")
r("if (p && scFor === k) say('If the mix has not started, press play on the SoundCloud player.'); }); } catch {} }, 6000);",
  "if (p && scFor === k) { say('If the mix has not started, press play on the SoundCloud player.'); tapHint(true, 'SoundCloud'); } }); } catch {} }, IOS ? 2500 : 4000);")
r("    let S; try { S = await scLoadApi(); } catch { say('If the mix has not started, press play on the SoundCloud player.'); return; }",
  "    let S; try { S = await scLoadApi(); } catch { say('If the mix has not started, press play on the SoundCloud player.'); tapHint(true, 'SoundCloud'); return; }")
# hide on other kinds
r("    if (ytFor || yt) ytStop();\n    $('oaScreen').classList.remove('oa-yt-fail'); media.loop = false;",
  "    if (ytFor || yt) ytStop();\n    tapHint(false);\n    $('oaScreen').classList.remove('oa-yt-fail'); media.loop = false;")
css += "\n/* Tap-to-start banner for phones (Mixcloud and SoundCloud players need one tap) */\n.oa-tap{position:absolute;left:10px;right:10px;bottom:10px;z-index:3;pointer-events:none;background:#ffd84d;color:#111;font-weight:700;font-size:15px;line-height:1.35;padding:10px 12px;border-radius:10px;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.45)}\n.oa-tap[hidden]{display:none}\n"
enc('/onair.js', js); enc('/onair.css', css)
s = s[:ls] + line[:line.index('{')] + json.dumps(obj, separators=(',', ':')) + line[line.rindex('}') + 1:] + s[le:]
open(P,'w').write(s); print('ok')
