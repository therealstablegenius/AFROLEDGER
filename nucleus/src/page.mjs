// The Nucleus UI. Styled to match the AFROLEDGER master blueprint PDF: Noto Serif/Sans, cream and night pages, gold accents. No third-party scripts.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const html = (env, bp) => {
  const L = (items, f) => items.map(f).join('');
  const testnet = env.NETWORK !== 'eip155:8453';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Nucleus | The Marketplace Built Around the Deed</title><meta name="description" content="${esc(bp.hero.lead)}">
<style>
@font-face{font-family:'Noto Serif';font-weight:400;font-display:swap;src:url(/fonts/NotoSerif-Regular.woff2) format('woff2')}
@font-face{font-family:'Noto Serif';font-weight:700;font-display:swap;src:url(/fonts/NotoSerif-Bold.woff2) format('woff2')}
@font-face{font-family:'Noto Sans';font-weight:400;font-display:swap;src:url(/fonts/NotoSans-Regular.woff2) format('woff2')}
@font-face{font-family:'Noto Sans';font-weight:700;font-display:swap;src:url(/fonts/NotoSans-Bold.woff2) format('woff2')}
:root{--ink:#21180d;--night:#15100a;--tile:#21180d;--cream:#f7f1e5;--paper:#fffaf0;--rule:#d8c49b;--brown:#8a5a12;--gold:#e8b84b;--goldbar:#b37a18;--callout:#f1e6d2;--muted:#5b5348;--on-dark:#f7ecd4;--dim-dark:#cdbfa6;
  --bg:var(--cream);--panel:var(--paper);--panel2:#f7ecd4;--gold2:var(--brown);--white:var(--ink);--line:var(--rule);--warn:var(--callout)}
*{box-sizing:border-box}html{background:var(--cream)}body{margin:0;background:var(--cream);color:var(--ink);font:17px/1.6 'Noto Sans',system-ui,-apple-system,Segoe UI,sans-serif}
a{color:var(--brown)}
.pg{padding:clamp(40px,7vw,88px) clamp(20px,6vw,72px) 26px;display:flex;flex-direction:column}
.pg>.in{max-width:1040px;width:100%;margin:0 auto;flex:1}
.pg.dark{background:var(--night);color:var(--on-dark)}.pg.hero{min-height:min(100vh,980px)}
.pg.cream{background:var(--cream);color:var(--ink)}
.pg+.pg.cream{border-top:1px solid #e6dccb}
.foot{max-width:1040px;width:100%;margin:40px auto 0;display:flex;justify-content:space-between;font-size:11px;letter-spacing:2.4px;text-transform:uppercase;color:#9a8f80}
.dark .foot{color:#8c7f6a}
.eyebrow{font-size:11.5px;font-weight:700;letter-spacing:2.6px;text-transform:uppercase;color:#b37a18;margin:0 0 28px}
.dark .eyebrow{color:#c8922e}
h1,h2,.serif{font-family:'Noto Serif',Georgia,serif}
h1{font-size:clamp(44px,8vw,86px);line-height:1.02;font-weight:700;color:var(--on-dark);margin:0 0 30px;max-width:9.5em;letter-spacing:-.5px}
.hr{width:72px;height:2px;background:#b37a18;margin:0 0 30px}
.hero-lead{font-size:clamp(18px,2.2vw,22px);line-height:1.5;color:var(--on-dark);max-width:44em;margin:0 0 46px}
.seal{width:min(250px,64vw);aspect-ratio:1;border:1.5px solid #b37a18;border-radius:50%;display:grid;place-items:center;text-align:center;font-family:'Noto Serif',Georgia,serif;color:var(--gold);font-size:clamp(17px,2.2vw,21px);line-height:1.5;margin:0 0 56px 2px}
.summary{font-size:15px;color:var(--on-dark);max-width:44em}
.statusbox{background:#21180d;border-left:4px solid #b37a18;padding:14px 18px;font-size:15px;color:var(--on-dark);max-width:44em;margin:18px 0 26px}
.statusbox b{color:#fff}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin:6px 0}.cta a{display:inline-block;padding:10px 18px;border-radius:8px;font-weight:700;text-decoration:none;font-size:15px}
.cta a.primary{background:var(--gold);color:#15100a}.cta a.ghost{border:1px solid #6b5632;color:var(--on-dark)}
h2{font-size:clamp(30px,4.4vw,46px);line-height:1.12;font-weight:700;color:var(--ink);margin:0 0 16px;letter-spacing:-.3px}
.dark h2{color:var(--on-dark)}
.lead{font-size:clamp(17px,2vw,20px);line-height:1.5;color:var(--ink);max-width:46em;margin:0 0 34px}
.dark .lead{color:var(--on-dark)}
.tiles{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:0 0 30px}
.tile{background:var(--tile);border-radius:10px;padding:14px 14px 18px;color:var(--on-dark);font-size:14.5px;line-height:1.45}
.tile b{display:block;color:var(--gold);font-size:15px;margin-bottom:6px}
.cards{display:grid;grid-template-columns:repeat(2,1fr);gap:18px;margin:0 0 30px}
.c{background:var(--paper);border:1.5px solid var(--rule);border-radius:12px;padding:20px 22px;font-size:15px;line-height:1.6;color:var(--ink)}
.c h3{font-family:'Noto Sans',sans-serif;font-size:17px;font-weight:700;color:var(--brown);margin:0 0 10px}
.c p{margin:0 0 12px;color:var(--ink)}.c p:last-child{margin:0}
.c .n{font-family:'Noto Serif',Georgia,serif;font-size:36px;line-height:1;color:var(--brown);display:block;margin-bottom:6px}
.dark .c{background:#21180d;border-color:#5a4422;color:var(--on-dark)}.dark .c h3{color:var(--gold)}.dark .c p{color:var(--on-dark)}
.big{font-family:'Noto Serif',Georgia,serif;font-size:clamp(22px,3vw,30px);line-height:1.35;color:var(--ink);max-width:30em;margin:24px 0 0}
.sub{font-family:'Noto Sans',sans-serif;font-size:17px;font-weight:700;color:var(--brown);margin:8px 0 12px}
.callout{background:var(--callout);border-left:4px solid #b37a18;padding:16px 20px;font-size:15px;line-height:1.6;color:var(--ink);margin:8px 0 0;max-width:42em}
.dark .callout{background:#21180d;color:var(--on-dark)}.dark .callout b{color:#fff}
.small{font-size:15px;color:var(--on-dark);max-width:46em}
.bt{width:100%;border-collapse:collapse;font-size:15px;margin:0 0 30px}
.bt th{text-align:left;color:var(--brown);font-weight:700;font-size:14.5px;padding:10px 10px 12px;border-bottom:1.5px solid var(--rule);vertical-align:top;letter-spacing:0;text-transform:none}
.bt td{padding:14px 10px;border-bottom:1px solid var(--rule);vertical-align:top;color:var(--ink)}
.bt td:first-child{font-weight:700}
.bt.plainfirst td:first-child{font-weight:400}
.ul{padding-left:20px;margin:0 0 10px;font-size:15px;line-height:1.6}.ul li{margin:0 0 8px}
.intro{font-size:15.5px;line-height:1.6;max-width:50em;margin:0 0 22px}
@media(max-width:860px){.tiles{grid-template-columns:repeat(2,1fr)}.cards{grid-template-columns:1fr}.pg{min-height:0}}
@media(max-width:560px){.bt{font-size:14px}.bt th,.bt td{padding:10px 6px}}
/* Rehearsal tools, in the blueprint palette */
.toolsbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 10px}
.banner{background:var(--callout);border-left:4px solid #b37a18;color:var(--ink);padding:12px 16px;font-size:14px;margin:0 0 14px}
main.tools-main{max-width:1040px;margin:0 auto}
h3{font-size:17px;margin:0 0 6px}
.door,.card{background:var(--paper);border:1.5px solid var(--rule);border-radius:12px;padding:16px}
nav{display:flex;gap:6px;flex-wrap:wrap;margin:18px 0 14px;position:sticky;top:0;background:var(--cream);padding:8px 0;z-index:2}
button{background:var(--ink);color:var(--on-dark);border:0;border-radius:8px;padding:10px 14px;cursor:pointer;font:inherit;font-size:14px;font-weight:700}
nav a{align-self:center;color:var(--brown);padding:8px;font-weight:700}nav button,.secondary{background:transparent;color:var(--ink);border:1.5px solid var(--rule)}nav button[aria-current=true]{background:var(--ink);color:var(--on-dark);border-color:var(--ink)}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #b37a18;outline-offset:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.pill{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.6px;border:1px solid var(--rule);color:var(--brown);border-radius:30px;padding:2px 9px;margin:2px 4px 2px 0;background:var(--paper)}
.pill.ok{border-color:#6fa386;color:#1f6b45}.pill.gate{border-color:#c9826b;color:#8a2f17}
label{display:block;margin:8px 0;font-size:14px;color:var(--muted)}input,select,textarea{display:block;width:100%;margin-top:4px;padding:10px;border-radius:8px;border:1.5px solid var(--rule);background:#fff;color:var(--ink);font:inherit}
.qr{background:#fff;border-radius:12px;padding:8px;width:220px;height:220px;border:1.5px solid var(--rule)}.qr img{width:100%;height:100%}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:12px;font-size:12.5px;color:var(--ink);max-height:340px;overflow:auto}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:left;padding:7px 6px;border-bottom:1px solid var(--rule);vertical-align:top}th{color:var(--brown);font-size:12px;letter-spacing:1px;text-transform:uppercase}
.xstatus{display:flex;align-items:center;gap:10px;margin:10px 0;padding:10px 12px;border-radius:10px;background:var(--paper);border:1px solid var(--rule);font-weight:600}.dot{width:12px;height:12px;border-radius:50%;flex:0 0 12px}.dot.ready{background:#2f8a5a}.dot.busy{background:#b37a18;animation:pulse 1s infinite}.dot.fail{background:#b8462a}@keyframes pulse{50%{opacity:.3}}.loaded{background:var(--paper);border:1.5px solid #b37a18;border-radius:12px;padding:12px 14px;margin:10px 0}.loaded code{overflow-wrap:anywhere;color:var(--brown)}.steps{list-style:none;padding:0;margin:8px 0;font-size:14px}.steps li::before{content:'✓  ';color:#1f6b45;font-weight:700}
.lv-ok{color:#1f6b45}.lv-caution{color:var(--brown)}.lv-risk{color:#8a2f17}.points{list-style:none;padding:0;margin:10px 0}.points li{padding:8px 0;border-bottom:1px solid var(--rule)}.points b{display:block;color:var(--ink)}.flags{background:#f6e3da;border:1px solid #c9826b;border-radius:10px;padding:10px 14px;margin:10px 0}.disclaimer{font-size:13px;color:var(--muted);border-left:3px solid #b37a18;padding-left:10px}
.row{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}.row>*{flex:1 1 280px}[hidden]{display:none!important}footer{color:var(--muted);font-size:13px;padding:30px 0}
.boundary{background:#21180d;border-left:4px solid #b37a18;border-radius:4px;padding:14px 18px;color:var(--on-dark);margin:14px 0}
.doors{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:18px 0}.door button{width:100%;margin-top:8px}
.path{grid-template-columns:repeat(2,1fr)}@media(max-width:860px){.path{grid-template-columns:1fr}}
.mlead{max-width:46em;margin:0 0 20px;color:var(--muted)}
.mgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:20px}
.merchant{background:var(--paper);border:1px solid var(--rule);border-radius:14px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 1px 2px rgba(33,24,13,.06),0 8px 24px rgba(33,24,13,.06);transition:transform .2s,box-shadow .2s}
.merchant:hover{transform:translateY(-3px);box-shadow:0 2px 4px rgba(33,24,13,.08),0 14px 32px rgba(33,24,13,.12)}
.mimg{position:relative;aspect-ratio:4/3;background:#21180d;overflow:hidden}.mimg img{width:100%;height:100%;object-fit:cover;display:block}
.mimg::after{content:'';position:absolute;inset:auto 0 0 0;height:45%;background:linear-gradient(transparent,rgba(21,16,10,.55))}
.mcat{position:absolute;left:14px;bottom:12px;z-index:1;color:#f7ecd4;font-size:11.5px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase}
.mfirst{position:absolute;right:12px;top:12px;z-index:1;background:#e8b84b;color:#15100a;font-size:11px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;padding:4px 10px;border-radius:20px}
.mbody{padding:18px 20px 18px;display:flex;flex-direction:column;flex:1}
.mbody h3{font-family:'Noto Serif',Georgia,serif;font-size:21px;line-height:1.25;color:var(--ink);margin:0 0 4px}
.tools-main .moff{color:var(--muted);font-size:15px;margin:0 0 16px}
.mfoot{margin-top:auto;padding-top:14px;border-top:1px solid #eadfca;display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px}
.macc{color:var(--muted)}.macc b{color:var(--brown)}
.mstat{color:#8a5a12;font-weight:700;font-size:12px;white-space:nowrap}.mstat::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:#d29a2e;margin-right:6px;vertical-align:1px}
.tools-main section h2{font-size:28px;margin-top:18px}
.tools-main p{color:var(--muted)}.tools-main .card p{color:var(--ink)}
</style><script defer src="/app.js"></script></head><body>
<div class="banner" id="notice" role="status" hidden></div>

<section class="pg dark hero" aria-labelledby="t1"><div class="in">
<p class="eyebrow">${esc(bp.hero.eyebrow)}</p>
<h1 id="t1">${esc(bp.hero.title)}</h1>
<div class="hr"></div>
<p class="hero-lead">${esc(bp.hero.lead)}</p>
<div class="seal" aria-label="Do, Verify, Earn, Spend, Thrive"><div>Do · Verify<br>Earn · Spend<br>Thrive</div></div>
<p class="summary">${esc(bp.hero.summary)}</p>
<div class="statusbox"><b>Status:</b> ${esc(bp.status.replace(/^Status:\s*/, ''))}</div>
<div class="cta"><a class="primary" href="#start">Genesis onboarding: January 12</a><a class="ghost" href="/marketplace/#deeds">Find a deed</a><a class="ghost" href="#tools">The full marketplace</a><a class="ghost" href="/blueprint.pdf">Blueprint PDF</a></div>
</div><div class="foot"><span>Master marketplace</span><span>01</span></div></section>

<section class="pg cream" id="start" aria-labelledby="t0"><div class="in">
<p class="eyebrow">Genesis onboarding · Monday, January 12, 2027</p><h2 id="t0">Your path into the ledger</h2>
<p class="lead">Seven steps, in order. Each one links to the exact page you need. You never need blockchain vocabulary, and nobody from AfroLedger will ever ask for your seed phrase.</p>
<div class="cards path">
<div class="c"><span class="n">1</span><h3>Before January 12: register</h3><p>Go to <a href="https://join.afroledger.org/join-ledger">join.afroledger.org/join-ledger</a> and add your wallet's public address. A person reviews every registration, so register early.</p></div>
<div class="c"><span class="n">2</span><h3>Set up a wallet</h3><p>Install Coinbase Wallet or MetaMask on your phone and switch it to the Base Sepolia test network. Write your recovery words on paper and keep them private. No one can recover them for you.</p></div>
<div class="c"><span class="n">3</span><h3>January 12: onboarding session</h3><p>Trainer mode walks the genesis group through the site together: a scam drill, a teach-back check, and connecting your wallet here with the Connect wallet button.</p></div>
<div class="c"><span class="n">4</span><h3>Find your first deed</h3><p>Open the <a href="/marketplace/#deeds">deed board</a>, search by place, skill, time or accessibility, and claim one deed that fits you.</p></div>
<div class="c"><span class="n">5</span><h3>Prove it simply</h3><p>Do the deed, then submit the evidence the posting asks for. A named reviewer decides and gives reasons. If it's rejected, you can appeal once to a different reviewer.</p></div>
<div class="c"><span class="n">6</span><h3>Earn and spend test koins</h3><p>Verified deeds record AFK or GDK test koins. Practice paying a founding business with <a href="#tools" data-go="shop">QR checkout</a> and download your receipts. Test koins have no monetary value.</p></div>
<div class="c"><span class="n">7</span><h3>Explore the rest</h3><p>Creators and NFTs, the contract checker, token trading, the Exchange, the AI asset layers, agents and reserves are all in <a href="#tools">the full marketplace</a> below and at <a href="/marketplace/">/marketplace</a>.</p></div>
<div class="c"><h3>Need help?</h3><p>Bring your phone, charged, to the session. If a step fails, stop and ask a trainer rather than retrying. Nothing in the rehearsal can cost you money.</p></div>
</div>
</div><div class="foot"><span>Start here</span><span>00</span></div></section>

<section class="pg cream" aria-labelledby="t2"><div class="in">
<p class="eyebrow">The founding idea</p><h2 id="t2">${esc(bp.loop.title)}</h2><p class="lead">${esc(bp.loop.lead)}</p>
<div class="tiles">${L(bp.loop.steps, s => '<div class="tile"><b>' + s.n + ' · ' + esc(s.name) + '</b>' + esc(s.text) + '</div>')}</div>
<div class="cards"><div class="c"><h3>What makes it different</h3><p>${esc(bp.loop.different)}</p></div><div class="c"><h3>What it refuses to become</h3><p>${esc(bp.loop.refuses)}</p></div></div>
<p class="big">${esc(bp.loop.principle)}</p>
</div><div class="foot"><span>The loop</span><span>02</span></div></section>

<section class="pg cream" aria-labelledby="t3"><div class="in">
<p class="eyebrow">System architecture</p><h2 id="t3">One architecture, three doors</h2>
<table class="bt"><thead><tr><th>Door</th><th>Who enters</th><th>What happens</th><th>Opens</th><th>Today</th></tr></thead><tbody>${L(bp.doors, d => '<tr><td>' + esc(d.name) + '</td><td>' + esc(d.who) + '</td><td>' + esc(d.what) + '</td><td>' + esc(d.opens) + '</td><td>' + esc(d.stateLabel) + '</td></tr>')}</tbody></table>
<p class="sub">Shared foundation</p>
<div class="cards">${L(bp.foundation, f => '<div class="c"><h3>' + esc(f.name) + '</h3><p>' + esc(f.text) + '</p></div>')}</div>
<div class="callout">${esc(bp.buildReceipt)}</div>
</div><div class="foot"><span>Architecture</span><span>03</span></div></section>

<section class="pg cream" aria-labelledby="t4"><div class="in">
<p class="eyebrow">Member experience</p><h2 id="t4">${esc(bp.members.title)}</h2><p class="lead">${esc(bp.members.lead)}</p>
<div class="cards">${L(bp.members.steps, s => '<div class="c"><span class="n">' + esc(s.n) + '</span><h3>' + esc(s.name) + '</h3><p>' + esc(s.text) + '</p></div>')}</div>
<p class="sub">Access requirements</p><ul class="ul">${L(bp.members.access, a => '<li>' + esc(a) + '</li>')}</ul>
</div><div class="foot"><span>Members</span><span>04</span></div></section>

<section class="pg cream" aria-labelledby="t5"><div class="in">
<p class="eyebrow">Shop and Creators</p><h2 id="t5">${esc(bp.commerce.title)}</h2>
<div class="cards"><div class="c"><h3>The Shop</h3><p>${esc(bp.commerce.shop)}</p><p>${esc(bp.commerce.escrow)}</p></div><div class="c"><h3>Creators</h3><p>${esc(bp.commerce.creators)}</p><p>${esc(bp.commerce.events)}</p></div></div>
<p class="sub">Proposed founding circle, not confirmed participants</p><p class="intro">${esc(bp.commerce.circleNote)}</p>
<table class="bt plainfirst"><thead><tr><th>Merchant tool</th><th>Design rule</th></tr></thead><tbody>${L(bp.commerce.tools, t => '<tr><td>' + esc(t.name) + '</td><td>' + esc(t.rule) + '</td></tr>')}</tbody></table>
</div><div class="foot"><span>Commerce</span><span>05</span></div></section>

<section class="pg dark" aria-labelledby="t6"><div class="in">
<p class="eyebrow">The engine room</p><h2 id="t6">${esc(bp.aiEconomy.title)}</h2><p class="lead">${esc(bp.aiEconomy.lead)}</p>
<div class="cards">${L(bp.aiEconomy.parts, x => '<div class="c"><h3>' + esc(x.name) + '</h3><p>' + esc(x.text) + '</p></div>')}</div>
<div class="callout"><b>Hard boundary:</b> ${esc(bp.aiEconomy.boundary.replace(/^Hard boundary:\s*/, ''))}</div>
<p class="small" style="margin-top:28px">${esc(bp.aiEconomy.prize)}</p>
</div><div class="foot"><span>AI economy</span><span>06</span></div></section>

<section class="pg cream" aria-labelledby="t7"><div class="in">
<p class="eyebrow">Trust and safety</p><h2 id="t7">${esc(bp.trust.title)}</h2>
<div class="cards">${L(bp.trust.pillars, x => '<div class="c"><h3>' + esc(x.name) + '</h3><p>' + esc(x.text) + '</p></div>')}</div>
<p class="sub">Controls before scale</p><ul class="ul">${L(bp.trust.controls, c => '<li>' + esc(c) + '</li>')}</ul>
<div class="callout">${esc(bp.trust.receiptNote)}</div>
</div><div class="foot"><span>Trust</span><span>07</span></div></section>

<section class="pg cream" aria-labelledby="t8"><div class="in">
<p class="eyebrow">Sequence and decisions</p><h2 id="t8">Earn each door before opening it</h2>
<table class="bt"><thead><tr><th>Phase</th><th>Build and prove</th><th>Exit evidence</th></tr></thead><tbody>${L(bp.phases, x => '<tr><td>' + x.n + ' ' + esc(x.name) + '</td><td>' + esc(x.build) + '</td><td>' + esc(x.exit) + '</td></tr>')}</tbody></table>
<p class="sub">Founder decisions still open</p><ul class="ul">${L(bp.decisions, d => '<li>' + esc(d.text) + '</li>')}</ul>
<p class="big">${esc(bp.closing)}</p>
</div><div class="foot"><span>Blueprint</span><span>08</span></div></section>

<section class="pg cream" id="tools" aria-labelledby="t9" style="min-height:0"><main class="in tools-main">
<p class="eyebrow">Phase ${bp.currentPhase} · The full marketplace</p><h2 id="t9">Spend koins where we live.</h2>
<div class="toolsbar"><p class="intro" style="margin:0">Pay founding merchants with AfroKoin (goods and bookings) or GodKoin (services and events). Every receipt carries a deed memory. Trade, list NFTs and digital assets, and let audited agents pay per call.</p><div><span class="pill" id="net">${esc(env.NETWORK)}</span> <button class="secondary" id="connect">Connect wallet</button></div></div>
<div class="banner" id="banner">${env.NETWORK === 'eip155:8453' ? 'Base mainnet. Real koins. Payments are final and go wallet to wallet.' : 'Test koins on Base Sepolia for the 25-member genesis group. Nothing here has cash value yet.'} The Nucleus never holds your funds or keys and never asks for a seed phrase.</div>
<div class="doors">
<div class="door"><h3>Member</h3><p>Shop, scan to pay, export receipts.</p><button data-go="shop">Enter as member</button></div>
<div class="door"><h3>Merchant</h3><p>List goods, services, NFTs and digital assets.</p><button data-go="digital">Enter as merchant</button></div>
<div class="door"><h3>Steward</h3><p>Approve listings, review the daily show. Full controls are in the <a href="/admin">admin console</a>.</p><button data-go="steward">Enter as steward</button></div>
</div>
<nav aria-label="Sections"><a href="/marketplace/">Genesis marketplace</a><a href="/connected-marketplaces">Connected marketplaces</a><a href="/marketplace/#deeds">Deed board</a><button data-tab="shop" aria-current="true">Goods &amp; services</button><button data-tab="digital">NFTs &amp; digital</button><button data-tab="trade">Token trading</button><button data-tab="machine">Agents &amp; machine</button><button data-tab="assets">AI asset layers</button><button data-tab="trust">Reserves &amp; receipts</button><button data-tab="show">Daily show</button><button data-tab="steward">Steward</button></nav>

<section data-panel="shop"><p class="eyebrow" style="margin:18px 0 6px">Where koins will be spent</p><h2>Founding merchants</h2><p class="mlead">Seven Kansas City businesses invited to accept AfroKoin and GodKoin. Each one starts taking koins only after a written agreement and terms are in place.</p><div class="mgrid" id="merchants"></div>
<h2 style="margin-top:28px">QR checkout</h2><div class="row"><div class="card"><form id="payform">
<label>Merchant<select name="merchant" id="paymerchant"></select></label>
<label>Pay with<select name="token"><option>GDK</option><option>AFK</option></select></label>
<label>Amount<input name="amount" inputmode="decimal" value="5" required></label>
<label>Order reference<input name="ref" maxlength="80" placeholder="e.g. booking-1042"></label>
<label>Deed category<select name="purpose" id="deeds"><option value="0">None</option></select></label>
<label>Deed memory (optional)<input name="deed" maxlength="280" placeholder="What this payment supports"></label>
<button>Make QR</button></form></div>
<div class="card"><div class="qr"><img id="qr" alt="Payment QR code" src="data:," hidden></div><pre id="payout">Fill in the form to preview a payment request.</pre></div></div></section>

<section data-panel="digital" hidden><h2>NFTs and digital assets</h2><p>ERC-721 and ERC-1155 items, model licenses with royalty splits, GPU-hour vouchers, data feeds and agent services. New listings are signed by the seller's wallet and reviewed by a steward.</p>
<h2 style="margin-top:8px">What this contract does</h2><div class="card"><p>Paste any NFT or token contract to get a plain-English summary: can the creator change the art, mint more, or change royalties, and are there red flags?</p><form id="explainform" class="row"><label style="flex:3 1 280px">Contract address<input name="address" placeholder="0x..." required pattern="0x[0-9a-fA-F]{40}"></label><div style="flex:0 0 auto;align-self:flex-end"><button id="explainbtn">Explain contract</button></div></form><div id="xstatus" class="xstatus" role="status" aria-live="polite"><span class="dot ready"></span><span id="xstatustext">Ready for a contract. Paste an address to start.</span></div><div id="explain"></div></div>
<h2 style="margin-top:24px">Machine-native listing types</h2><div class="grid" id="native"></div><h2 style="margin-top:24px">Live listings</h2><div class="grid" id="listings"></div>
<h2 style="margin-top:24px">Create a listing</h2><div class="card"><form id="listform"><div class="row"><div>
<label>Type<select name="kind"><option value="good">Good</option><option value="service">Service</option><option value="nft">NFT</option><option value="digital">Digital asset</option><option value="model">Model weights license</option><option value="gpu">GPU-hour voucher</option><option value="agent">Agent service</option><option value="data">Data feed</option></select></label>
<label>Title<input name="title" required maxlength="120"></label><label>Description<textarea name="description" rows="3" maxlength="2000"></textarea></label>
<label>Merchant or shop name<input name="merchant" required maxlength="80"></label></div><div>
<label>Price (whole koins)<input name="price" inputmode="decimal" required></label><label>Token<select name="token"><option>GDK</option><option>AFK</option><option>USDC</option></select></label>
<label>Standard<select name="standard"><option value="">None (physical or service)</option><option>ERC-721</option><option>ERC-1155</option></select></label>
<label>Contract address (NFTs)<input name="contract" placeholder="0x..."></label><label>Token ID<input name="token_id"></label><label>Creator royalty (basis points, max 2500)<input name="royalty_bps" inputmode="numeric" value="0"></label></div></div>
<button>Sign and submit</button> <span id="listmsg"></span></form></div></section>

<section data-panel="trade" hidden><h2>Token trading</h2><p>Swaps happen in your own wallet on an existing Base exchange. The Nucleus only builds the link. AFK and GDK route only after a liquidity pool exists.</p>
<div class="row"><div class="card"><form id="swapform"><label>Sell<select name="sell"><option>USDC</option><option>GDK</option><option>AFK</option></select></label><label>Buy<select name="buy"><option>GDK</option><option>AFK</option><option>USDC</option></select></label><label>Amount<input name="amount" inputmode="decimal"></label><button>Build swap link</button></form><pre id="swapout"></pre></div>
<div class="card"><h3>Intent board</h3><p>Post what you want and the most you will pay. Solver bots compete with signed quotes. Live over WebSocket.</p>
<form id="intentform"><label>I want<input name="what" placeholder="e.g. 10 H100 GPU-hours, Kansas City photo shoot" required></label><label>Max (whole koins)<input name="max" inputmode="decimal" required></label><label>Token<select name="token"><option>GDK</option><option>AFK</option><option>USDC</option></select></label><label>Open for (hours)<input name="hours" inputmode="numeric" value="24"></label><button>Sign and post intent</button></form><div id="intents"></div></div></div></section>

<section data-panel="machine" hidden><h2>Agents and machine payments</h2><div class="grid">
<div class="card"><h3>x402 pay-per-call</h3><p>GET <code>/api/x402/market</code> answers HTTP 402 with a PAYMENT-REQUIRED header. Agents pay in USDC (EIP-3009, gasless) and retry with PAYMENT-SIGNATURE.</p><pre id="x402"></pre></div>
<div class="card"><h3>MCP server</h3><p>POST JSON-RPC to <code>/mcp</code>. Tools: merchants, assets, payments, x402, swaps, intents, listings.</p><pre>{"jsonrpc":"2.0","id":1,"method":"tools/list"}</pre></div>
<div class="card"><h3>Live feed</h3><p>WebSocket <code>/ws</code> streams intents, solver quotes and listing changes as JSON.</p><pre id="feed">connecting...</pre></div></div>
<h2 style="margin-top:24px">Every rail, honestly</h2><table><thead><tr><th>Area</th><th>What</th><th>Status</th></tr></thead><tbody id="rails"></tbody></table></section>

<section data-panel="assets" hidden><h2>AI asset catalog by layer</h2><p>Identifiers for research and routing. No prices and no advice. Only issuer-verified contract addresses are shown.</p><div id="assets"></div></section>

<section data-panel="trust" hidden><h2>Reserves</h2><p>Live on-chain balances of the AfroLedger treasury wallets. Read <a href="/benchmark">how the $14 trillion benchmark is calculated</a>.</p><pre id="reserves">loading...</pre>
<h2>Receipts for tax and audit</h2><form id="csvform" class="card"><label>Wallet<input name="payer" placeholder="0x..." required></label><button>Download CSV</button></form></section>

<section data-panel="show" hidden><h2>AfroLedger Daily</h2><p>Written each morning by the Axiom0 + Ollama producer. A steward approves before it airs.</p><pre id="show">loading...</pre></section>

<section data-panel="steward" hidden><h2>Steward desk</h2><p>Quick actions. The <a href="/admin">admin console</a> has the full moderation queue, members, merchants, settings and audit log.</p><div class="card"><label>Steward token<input id="stoken" type="password" autocomplete="off"></label><p>Kept only in this tab.</p>
<label>Listing ID<input id="slisting"></label><button id="approve">Approve listing</button> <button class="secondary" id="hide">Hide listing</button>
<label>Show day (YYYY-MM-DD)<input id="sday"></label><button id="approveshow">Approve show</button><pre id="smsg"></pre></div></section>
<footer><a href="/blueprint.pdf">AFROLEDGER Master Marketplace Blueprint (PDF)</a> · <a href="/benchmark">How the $14 trillion benchmark is calculated</a><br>The Nucleus by AfroLedger. Non-custodial. Contracts: NucleusCheckout, AgentSpendVault, AgentRegistry, TaskEscrow, ComputeVoucher, ModelRoyaltySplitter. Regulated products stay off until licensed partners sign on.</footer>
</main></section></body></html>`;
};

export const appJs = `
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const get=p=>fetch(p).then(r=>r.json());
let account=null,chainId=null;
function tab(t){$$('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==t);$$('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===t))}
$$('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));$$('[data-go]').forEach(b=>b.onclick=ev=>{ev.preventDefault();tab(b.dataset.go);$('#tools nav').scrollIntoView({behavior:'smooth'})});
const toAtomic=(v,d)=>{const[a,b='']=String(v).split('.');if(!/^\\d+$/.test(a)||!/^\\d*$/.test(b)||b.length>d)throw Error('bad amount');return (BigInt(a)*10n**BigInt(d)+BigInt((b+'0'.repeat(d)).slice(0,d))).toString()};
const dec=t=>t==='USDC'?6:18;
$('#connect').onclick=async()=>{if(!window.ethereum)return alert('Install a wallet such as Coinbase Wallet or MetaMask.');[account]=await ethereum.request({method:'eth_requestAccounts'});chainId=await ethereum.request({method:'eth_chainId'});$('#connect').textContent=account.slice(0,6)+'...'+account.slice(-4)};
async function sha(t){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')}
const canon=v=>JSON.stringify(v,Object.keys(v).sort());
async function signed(path,action,payload){if(!account)await $('#connect').onclick();const {nonce}=await get('/api/auth/nonce');const h=await get('/api/health');const cid=h.network.split(':')[1];
const msg='The Nucleus by AfroLedger\\nAction: '+action+'\\nOrigin: '+location.origin+'\\nChain ID: '+cid+'\\nNonce: '+nonce+'\\nPayload SHA-256: '+await sha(canon(payload))+'\\nThis signature does not move funds.';
const signature=await ethereum.request({method:'personal_sign',params:[msg,account]});const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nonce,payload,signature})});return r.json()}
(async()=>{
const ms=await get('/api/merchants');$('#merchants').innerHTML=ms.map(m=>'<article class="merchant"><div class="mimg"><img src="'+e(m.image)+'" alt="'+e(m.name)+'" loading="lazy" width="960" height="720"><span class="mcat">'+e(m.category||'')+'</span>'+(m.firstInvite?'<span class="mfirst">First invite</span>':'')+'</div><div class="mbody"><h3>'+e(m.name)+'</h3><p class="moff">'+e(m.offers)+'</p><div class="mfoot"><span class="macc">Will accept '+m.accepts.map(a=>'<b>'+e(a)+'</b>').join(' · ')+'</span><span class="mstat">Terms pending</span></div></div></article>').join('');
$('#paymerchant').innerHTML=ms.map(m=>'<option value="'+e(m.slug)+'">'+e(m.name)+'</option>').join('');
const ds=await get('/api/deeds');$('#deeds').innerHTML+=ds.map(d=>'<option value="'+d.id+'">'+e(d.name)+'</option>').join('');
const nat=await get('/api/native');$('#native').innerHTML=nat.map(n=>'<div class="card"><h3>'+e(n.name)+'</h3><p>'+e(n.contract)+' · '+e(n.standard)+'</p><span class="pill ok">'+e(n.status)+'</span>'+(n.note?'<p>'+e(n.note)+'</p>':'')+'</div>').join('');
const ls=await get('/api/listings');$('#listings').innerHTML=ls.length?ls.map(l=>'<div class="card"><h3>'+e(l.title)+'</h3><p>'+e(l.description)+'</p><span class="pill">'+e(l.kind)+'</span><span class="pill">'+e(l.token)+'</span>'+(l.standard?'<span class="pill">'+e(l.standard)+'</span>':'')+(l.featured?'<span class="pill ok">featured</span>':'')+(l.contract?'<br><button class="secondary" data-explain="'+e(l.contract)+'" style="margin-top:8px">What this contract does</button>':'')+' <button class="secondary" data-report="'+e(l.id)+'" style="margin-top:8px">Report</button></div>').join(''):'<p>No live listings yet.</p>';$$('[data-explain]').forEach(b=>b.onclick=()=>{$('#explainform').address.value=b.dataset.explain;explain(b.dataset.explain);$('#explainform').scrollIntoView({behavior:'smooth'})});$$('[data-report]').forEach(b=>b.onclick=async()=>{const reason=prompt('What is wrong with this listing? A steward will review it.');if(!reason)return;try{const r=await signed('/api/reports','report-listing',{listing_id:b.dataset.report,reason});alert(r.error||r.note)}catch(x){alert(x.message)}});
const rails=await get('/api/rails');$('#rails').innerHTML=rails.map(r=>'<tr><td>'+e(r.area)+'</td><td>'+r.items.map(e).join('<br>')+'</td><td><span class="pill '+(r.status.startsWith('built')?'ok':r.status.includes('licensed')?'gate':'')+'">'+e(r.status)+'</span></td></tr>').join('');
const as=await get('/api/assets');const layers=[...new Set(as.map(a=>a.layer))];$('#assets').innerHTML=layers.map(L=>'<h3 style="margin-top:18px">'+e(L)+'</h3><table><tbody>'+as.filter(a=>a.layer===L).map(a=>'<tr><td><b>'+e(a.symbol)+'</b></td><td>'+e(a.name)+(a.note?'<br><small>'+e(a.note)+'</small>':'')+'</td><td>'+a.deployments.map(d=>'<small>'+e(d.network)+'<br><code>'+e(d.address)+'</code></small>').join('<br>')+'</td><td><span class="pill '+(a.status.includes('licensed')?'gate':a.tradable?'ok':'')+'">'+e(a.status)+'</span></td></tr>').join('')+'</tbody></table>').join('');
$('#x402').textContent=JSON.stringify(await get('/api/x402'),null,1);
get('/api/reserves').then(r=>$('#reserves').textContent=JSON.stringify(r,null,1));
get('/api/show').then(s=>$('#show').textContent=(s.day?s.day+' · '+s.source+'\\n\\n':'')+s.body);
loadIntents();
try{const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');const lines=[];ws.onmessage=m=>{lines.unshift(m.data);$('#feed').textContent=lines.slice(0,20).join('\\n');if(/"intent"|"quote"/.test(m.data))loadIntents()};ws.onerror=()=>$('#feed').textContent='feed unavailable'}catch{}
})();
async function loadIntents(){const is=await get('/api/intents');$('#intents').innerHTML=is.length?is.map(i=>'<div class="card" style="margin-top:8px"><b>'+e(i.want.what||JSON.stringify(i.want))+'</b><br><small>max '+e(i.max_atomic)+' atomic '+e(i.token)+' · '+i.quotes.length+' quotes</small></div>').join(''):'<p>No open intents.</p>'}
$('#payform').onsubmit=async ev=>{ev.preventDefault();const q=new URLSearchParams(new FormData(ev.target));const r=await get('/api/pay-request?'+q);$('#payout').textContent=JSON.stringify(r,null,1);if(!r.error){$('#qr').src='/api/pay-request.svg?'+q;$('#qr').hidden=false}};
let xbusy=false;
function xstatus(state,text){$('#xstatus .dot').className='dot '+state;$('#xstatustext').textContent=text}
async function explain(a){if(xbusy)return;xbusy=true;const btn=$('#explainbtn'),box=$('#explain');btn.disabled=true;btn.textContent='Working...';box.innerHTML='';
const net=$('#net').textContent;xstatus('busy','Step 1 of 2: Reading contract '+a+' on '+net+' and checking the explorer...');
let r;try{r=await get('/api/contract/explain?address='+encodeURIComponent(a))}catch{r={error:'network error'}}
if(r.error){xstatus('fail','Could not explain '+a+': '+r.error+'. Ready for a new contract.');btn.disabled=false;btn.textContent='Explain contract';xbusy=false;return}
xstatus('busy','Step 2 of 2: Translating '+(r.name||'the contract')+' into plain English...');
const checked=new Date(r.checkedAt).toLocaleString();
box.innerHTML='<div class="loaded"><div class="eyebrow">Contract loaded</div><h3 style="margin:4px 0">'+e(r.name||'Unnamed contract')+(r.symbol?' ('+e(r.symbol)+')':'')+'</h3><code>'+e(r.address)+'</code><br><small>'+e(r.network)+' · '+e(r.standard)+' · checked '+e(checked)+'</small><p style="margin:8px 0 0"><span class="pill '+(r.verified?'ok':'gate')+'">'+e(r.explorer.verified)+'</span>'+(r.upgradeable?'<span class="pill gate">Upgradeable</span>':'<span class="pill ok">Fixed code</span>')+(r.redFlags.length?'<span class="pill gate">'+r.redFlags.length+' red flag'+(r.redFlags.length>1?'s':'')+'</span>':'<span class="pill ok">No red flags found</span>')+'</p></div>'
+'<ul class="steps"><li>Found the contract on chain</li><li>Checked the explorer: '+e(r.explorer.verified)+'</li><li>'+(r.steps.functionsRead?'Read '+r.steps.functionsRead+' functions from the verified code':'No verified code to read; answers use live state only')+'</li><li>Translated into plain English</li></ul>'
+'<h3>Summary</h3><p style="color:var(--white)">'+e(r.summary)+'</p>'+(r.redFlags.length?'<div class="flags"><b>Red flags</b><ul>'+r.redFlags.map(f=>'<li>'+e(f)+'</li>').join('')+'</ul></div>':'')+'<h3>Key points</h3><ul class="points">'+r.points.map(p=>'<li><b>'+e(p.question)+'</b><span class="lv-'+e(p.level)+'">'+e(p.answer)+'</span></li>').join('')+'</ul><p>Verified source: <a href="'+e(r.explorer.blockscout)+'" target="_blank" rel="noopener">Blockscout</a> · <a href="'+e(r.explorer.basescan)+'" target="_blank" rel="noopener">BaseScan</a></p><p class="disclaimer">'+e(r.disclaimer)+'</p>';
xstatus('ready','Done: explained '+(r.name||'contract')+' ('+r.address.slice(0,6)+'...'+r.address.slice(-4)+'). Ready for a new contract.');
const f=$('#explainform');f.address.value='';f.address.placeholder='Paste the next contract address';btn.disabled=false;btn.textContent='Explain another contract';xbusy=false;f.address.focus({preventScroll:true})}
$('#explainform').onsubmit=ev=>{ev.preventDefault();explain(new FormData(ev.target).get('address').trim())};
$('#swapform').onsubmit=async ev=>{ev.preventDefault();const r=await get('/api/swap?'+new URLSearchParams(new FormData(ev.target)));$('#swapout').innerHTML=r.ready?'<a href="'+e(r.url)+'" target="_blank" rel="noopener">Open swap in your wallet</a>\\n'+e(r.note||''):e(r.reason)};
$('#listform').onsubmit=async ev=>{ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));try{const p={kind:f.kind,title:f.title,description:f.description,merchant:f.merchant,token:f.token,price_atomic:toAtomic(f.price,dec(f.token)),royalty_bps:Number(f.royalty_bps||0)};if(f.standard)p.standard=f.standard;if(f.contract)p.contract=f.contract;if(f.token_id)p.token_id=f.token_id;$('#listmsg').textContent=JSON.stringify(await signed('/api/listings','create-listing',p))}catch(x){$('#listmsg').textContent=x.message}};
$('#intentform').onsubmit=async ev=>{ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));try{const r=await signed('/api/intents','post-intent',{want:{what:f.what},max_atomic:toAtomic(f.max,dec(f.token)),token:f.token,ttl_seconds:Math.round(Number(f.hours)*3600)});alert(JSON.stringify(r));loadIntents()}catch(x){alert(x.message)}};
$('#csvform').onsubmit=ev=>{ev.preventDefault();location.href='/api/receipts.csv?payer='+encodeURIComponent(new FormData(ev.target).get('payer'))};
const st=async p=>{const r=await fetch(p,{method:'POST',headers:{authorization:'Bearer '+$('#stoken').value}});$('#smsg').textContent=JSON.stringify(await r.json())};
get('/api/health').then(h=>{if(h.notice){$('#notice').textContent=h.notice;$('#notice').hidden=false}}).catch(()=>{});
{const xq=new URLSearchParams(location.search).get('explain');if(xq&&/^0x[0-9a-fA-F]{40}$/.test(xq)){tab('digital');$('#explainform').address.value=xq;explain(xq)}}
$('#approve').onclick=()=>st('/api/listings/'+encodeURIComponent($('#slisting').value)+'/approve');$('#hide').onclick=()=>st('/api/listings/'+encodeURIComponent($('#slisting').value)+'/hide');$('#approveshow').onclick=()=>st('/api/show/'+encodeURIComponent($('#sday').value)+'/approve');
`;
