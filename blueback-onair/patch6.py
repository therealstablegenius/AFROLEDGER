s=open('/tmp/bb/index.js').read()
old="""        else if (!item || item.mime !== 'audio/mpeg' || !item.bytes || !(item.duration > 0)) { item = oaFind(lib, OA_STANDBY); elapsed = ((clock - c.started) / 1000) % item.duration; }"""
new="""        else if (!item || item.mime !== 'audio/mpeg' || !item.bytes || !(item.duration > 0)) {
          // v3: items that can only play in their own player (Mixcloud, SoundCloud, YouTube) are covered
          // with the station's stored songs, in a fixed order per item, instead of the quiet standby bed.
          if (!fill) fill = (lib.items || []).filter(i => i.kind === 'music' && i.enabled !== false && i.mime === 'audio/mpeg' && i.bytes > 0 && i.duration > 0 && i.key).sort((a, b) => String(a.id).localeCompare(String(b.id)));
          if (fill.length) {
            let t = Math.max(0, (clock - c.started) / 1000), k = 0;
            for (const ch of String(c.id) + c.started) k = (k * 31 + ch.charCodeAt(0)) % 100003;
            let j = k % fill.length, guard = 0;
            while (t >= fill[j].duration && guard++ < 5000) { t -= fill[j].duration; j = (j + 1) % fill.length; }
            item = fill[j]; elapsed = t; remain = Math.max(0.25, Math.min(remain, item.duration - t));
          } else { item = oaFind(lib, OA_STANDBY); elapsed = ((clock - c.started) / 1000) % item.duration; }
        }"""
assert old in s; s=s.replace(old,new)
old2="let lib, sim, clock = Date.now(); const extLen = {};"
assert old2 in s; s=s.replace(old2,"let lib, sim, clock = Date.now(), fill = null; const extLen = {};")
s=s.replace("let item = oaFind(lib, c.id), elapsed","let item = oaFind(lib, c.id), elapsed",1)
open('/tmp/bb/index.js','w').write(s)
