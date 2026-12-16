// The Nucleus UI. Green and gold, mobile first. No third-party scripts.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const html = (env, bp) => {
  const L = (items, f) => items.map(f).join('');
  const testnet = env.NETWORK !== 'eip155:8453';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Nucleus | The Marketplace Built Around the Deed</title><meta name="description" content="${esc(bp.hero.lead)}">
<style>
:root{color-scheme:dark;--bg:#0f1c17;--panel:#17271f;--panel2:#1d3128;--gold:#e7c878;--gold2:#f3dc9f;--muted:#b9cbc0;--line:#33483d;--white:#f7f4e9;--warn:#3a2a10}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--white);font:17px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}
a{color:var(--gold2)}header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px clamp(16px,5vw,64px);border-bottom:1px solid var(--line);flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:12px;font-weight:800;letter-spacing:2px}.brand small{display:block;color:var(--muted);font-size:10px;letter-spacing:3px}
.mark{display:grid;place-items:center;width:42px;height:42px;border:1px solid var(--gold);border-radius:50%;color:var(--gold);font-size:22px}
.banner{background:var(--warn);color:var(--gold2);padding:10px clamp(16px,5vw,64px);font-size:14px;border-bottom:1px solid #6b5426}
main{max-width:1200px;margin:auto;padding:20px clamp(14px,4vw,48px)}
h1{font-size:clamp(34px,6vw,64px);line-height:1.04;letter-spacing:-1.5px;margin:14px 0}h2{font-size:24px;margin:6px 0 14px}h3{font-size:17px;margin:0 0 6px}p{color:var(--muted)}
.eyebrow{font-size:11px;font-weight:800;color:var(--gold);letter-spacing:1.6px;text-transform:uppercase}
.doors{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:18px 0}
.door,.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px}
.door button{width:100%;margin-top:8px}
nav{display:flex;gap:6px;flex-wrap:wrap;margin:22px 0 12px;position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:2}
button{background:var(--gold);color:#13201a;border:0;border-radius:9px;font-weight:750;padding:10px 14px;cursor:pointer;font:inherit;font-size:14px;font-weight:750}
nav a{align-self:center;color:var(--gold);padding:8px}nav button,.secondary{background:transparent;color:var(--white);border:1px solid var(--line)}nav button[aria-current=true]{background:var(--gold);color:#13201a}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--gold2);outline-offset:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.pill{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.8px;border:1px solid #7e6d40;color:var(--gold);border-radius:30px;padding:2px 9px;margin:2px 4px 2px 0}
.pill.ok{border-color:#3f8f6a;color:#8fe0b6}.pill.gate{border-color:#8f5a3f;color:#f0b28f}
label{display:block;margin:8px 0;font-size:14px;color:var(--muted)}input,select,textarea{display:block;width:100%;margin-top:4px;padding:10px;border-radius:8px;border:1px solid var(--line);background:var(--panel2);color:var(--white);font:inherit}
.qr{background:#fff;border-radius:12px;padding:8px;width:220px;height:220px}.qr img{width:100%;height:100%}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--panel2);border-radius:10px;padding:12px;font-size:12.5px;color:var(--muted);max-height:340px;overflow:auto}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:left;padding:7px 6px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--gold);font-size:12px;letter-spacing:1px;text-transform:uppercase}
.xstatus{display:flex;align-items:center;gap:10px;margin:10px 0;padding:10px 12px;border-radius:10px;background:var(--panel2);border:1px solid var(--line);font-weight:650}.dot{width:12px;height:12px;border-radius:50%;flex:0 0 12px}.dot.ready{background:#8fe0b6}.dot.busy{background:var(--gold);animation:pulse 1s infinite}.dot.fail{background:#f0a58f}@keyframes pulse{50%{opacity:.3}}.loaded{background:var(--panel2);border:1px solid var(--gold);border-radius:12px;padding:12px 14px;margin:10px 0}.loaded code{overflow-wrap:anywhere;color:var(--gold2)}.steps{list-style:none;padding:0;margin:8px 0;font-size:14px}.steps li::before{content:'✓  ';color:#8fe0b6;font-weight:800}
.lv-ok{color:#8fe0b6}.lv-caution{color:var(--gold2)}.lv-risk{color:#f0a58f}.points{list-style:none;padding:0;margin:10px 0}.points li{padding:8px 0;border-bottom:1px solid var(--line)}.points b{display:block;color:var(--white)}.flags{background:#3a1d14;border:1px solid #8f4a35;border-radius:10px;padding:10px 14px;margin:10px 0}.disclaimer{font-size:13px;color:var(--muted);border-left:3px solid var(--gold);padding-left:10px}
.row{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}.row>*{flex:1 1 280px}[hidden]{display:none!important}footer{color:var(--muted);font-size:13px;padding:30px 0}

.hero{padding:26px 0 10px}.motto{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.motto span{border:1px solid var(--gold);color:var(--gold2);border-radius:30px;padding:4px 14px;font-weight:750;letter-spacing:1px}
.status{background:var(--warn);border:1px solid #6b5426;border-radius:12px;padding:12px 14px;color:var(--gold2);margin:14px 0}
.bp{border-top:1px solid var(--line);padding:30px 0 8px}.bp .num{float:right;color:var(--muted);font-size:12px;letter-spacing:2px}
.loop{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0}.loop .card b{display:block;color:var(--gold);font-size:13px;letter-spacing:1px}
.quote{font-size:19px;color:var(--white);border-left:3px solid var(--gold);padding-left:14px;margin:18px 0}
.boundary{background:#3a1d14;border:1px solid #8f4a35;border-radius:12px;padding:12px 14px;color:#f6d3c4;margin:14px 0}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}.cta a{display:inline-block;padding:10px 16px;border-radius:9px;font-weight:750;text-decoration:none}.cta a.primary{background:var(--gold);color:#13201a}.cta a.ghost{border:1px solid var(--line);color:var(--white)}
ul.plain{padding-left:20px;color:var(--muted)}ul.plain li{margin:4px 0}
.st-rehearsal,.st-current,.st-closed-gate,.st-decided{border-color:#3f8f6a!important;color:#8fe0b6!important}.st-gated,.st-open,.st-later{border-color:#7e6d40;color:var(--gold)}.st-closed{border-color:#8f5a3f;color:#f0b28f}.st-done{border-color:#3f8f6a;color:#8fe0b6}
.tools{border-top:2px solid var(--gold);margin-top:34px;padding-top:10px}
</style><script defer src="/app.js"></script></head><body>
<header><div class="brand"><div class="mark" aria-hidden="true">&#9675;</div><div>THE NUCLEUS<small>AFROLEDGER MASTER MARKETPLACE</small></div></div><div><span class="pill" id="net">${esc(env.NETWORK)}</span> <button class="secondary" id="connect">Connect wallet</button></div></header>
<div class="banner" id="notice" role="status" hidden></div><div class="banner" id="banner">${esc(bp.status)} ${testnet ? 'Network: Base Sepolia test koins.' : ''} The Nucleus never holds your funds or keys and never asks for a seed phrase.</div>
<main>
<section class="hero" aria-labelledby="t1"><span class="num" style="float:right;color:var(--muted);font-size:12px;letter-spacing:2px">01</span><p class="eyebrow">${esc(bp.hero.eyebrow)}</p><h1 id="t1">${esc(bp.hero.title)}</h1>
<p style="font-size:20px;color:var(--white)">${esc(bp.hero.lead)}</p>
<div class="motto">${L(bp.hero.motto, w => '<span>' + esc(w) + '</span>')}</div>
<p>${esc(bp.hero.summary)}</p>
<div class="status">${esc(bp.status)}</div>
<div class="cta"><a class="primary" href="/marketplace/#deeds">Find a deed</a><a class="ghost" href="#tools">Use the rehearsal tools</a><a class="ghost" href="/blueprint.pdf">Read the blueprint (PDF)</a></div></section>

<section class="bp" aria-labelledby="t2"><span class="num">02 · THE LOOP</span><p class="eyebrow">The founding idea</p><h2 id="t2">${esc(bp.loop.title)}</h2><p>${esc(bp.loop.lead)}</p>
<div class="loop">${L(bp.loop.steps, s => '<div class="card"><b>' + s.n + ' · ' + esc(s.name) + '</b><span>' + esc(s.text) + '</span></div>')}</div>
<div class="grid"><div class="card"><h3>What makes it different</h3><p>${esc(bp.loop.different)}</p></div><div class="card"><h3>What it refuses to become</h3><p>${esc(bp.loop.refuses)}</p></div></div>
<p class="quote">${esc(bp.loop.principle)}</p></section>

<section class="bp" aria-labelledby="t3"><span class="num">03 · ARCHITECTURE</span><p class="eyebrow">System architecture</p><h2 id="t3">One architecture, three doors</h2>
<table><thead><tr><th>Door</th><th>Who enters</th><th>What happens</th><th>Opens</th><th>Today</th></tr></thead><tbody>${L(bp.doors, d => '<tr><td><b>' + esc(d.name) + '</b></td><td>' + esc(d.who) + '</td><td>' + esc(d.what) + '</td><td>' + esc(d.opens) + '</td><td><span class="pill st-' + esc(d.state) + '">' + esc(d.stateLabel) + '</span></td></tr>')}</tbody></table>
<h3 style="margin-top:20px">Shared foundation</h3><div class="grid">${L(bp.foundation, f => '<div class="card"><h3>' + esc(f.name) + '</h3><p>' + esc(f.text) + '</p></div>')}</div>
<p class="disclaimer" style="margin-top:14px">${esc(bp.buildReceipt)}</p></section>

<section class="bp" aria-labelledby="t4"><span class="num">04 · MEMBERS</span><p class="eyebrow">Member experience</p><h2 id="t4">${esc(bp.members.title)}</h2><p>${esc(bp.members.lead)}</p>
<div class="grid">${L(bp.members.steps, s => '<div class="card"><b style="color:var(--gold)">' + esc(s.n) + '</b><h3>' + esc(s.name) + '</h3><p>' + esc(s.text) + '</p></div>')}</div>
<h3 style="margin-top:18px">Access requirements</h3><ul class="plain">${L(bp.members.access, a => '<li>' + esc(a) + '</li>')}</ul></section>

<section class="bp" aria-labelledby="t5"><span class="num">05 · COMMERCE</span><p class="eyebrow">Shop and Creators</p><h2 id="t5">${esc(bp.commerce.title)}</h2>
<div class="grid"><div class="card"><h3>The Shop</h3><p>${esc(bp.commerce.shop)}</p><p>${esc(bp.commerce.escrow)}</p></div><div class="card"><h3>Creators</h3><p>${esc(bp.commerce.creators)}</p><p>${esc(bp.commerce.events)}</p></div></div>
<h3 style="margin-top:18px">Proposed founding circle, not confirmed participants</h3><p>${esc(bp.commerce.circleNote)}</p><div class="grid" id="merchants"></div>
<table style="margin-top:16px"><thead><tr><th>Merchant tool</th><th>Design rule</th></tr></thead><tbody>${L(bp.commerce.tools, t => '<tr><td><b>' + esc(t.name) + '</b></td><td>' + esc(t.rule) + '</td></tr>')}</tbody></table></section>

<section class="bp" aria-labelledby="t6"><span class="num">06 · AI ECONOMY</span><p class="eyebrow">The engine room</p><h2 id="t6">${esc(bp.aiEconomy.title)}</h2><p>${esc(bp.aiEconomy.lead)}</p>
<div class="grid">${L(bp.aiEconomy.parts, x => '<div class="card"><h3>' + esc(x.name) + '</h3><p>' + esc(x.text) + '</p><span class="pill st-closed">Behind its gates</span></div>')}</div>
<div class="boundary">${esc(bp.aiEconomy.boundary)}</div><p class="quote">${esc(bp.aiEconomy.prize)}</p></section>

<section class="bp" aria-labelledby="t7"><span class="num">07 · TRUST</span><p class="eyebrow">Trust and safety</p><h2 id="t7">${esc(bp.trust.title)}</h2>
<div class="grid">${L(bp.trust.pillars, x => '<div class="card"><h3>' + esc(x.name) + '</h3><p>' + esc(x.text) + '</p></div>')}</div>
<h3 style="margin-top:18px">Controls before scale</h3><ul class="plain">${L(bp.trust.controls, c => '<li>' + esc(c) + '</li>')}</ul><p class="disclaimer">${esc(bp.trust.receiptNote)}</p></section>

<section class="bp" aria-labelledby="t8"><span class="num">08 · BLUEPRINT</span><p class="eyebrow">Sequence and decisions</p><h2 id="t8">Earn each door before opening it</h2>
<table><thead><tr><th>Phase</th><th>Build and prove</th><th>Exit evidence</th><th>Status</th></tr></thead><tbody>${L(bp.phases, x => '<tr><td><b>' + x.n + ' ' + esc(x.name) + '</b></td><td>' + esc(x.build) + '</td><td>' + esc(x.exit) + '</td><td><span class="pill st-' + x.state + '">' + (x.state === 'current' ? 'Current phase' : x.state === 'done' ? 'Done' : 'Not started') + '</span></td></tr>')}</tbody></table>
<div class="grid" style="margin-top:16px"><div class="card"><h3>Gates</h3><ul class="plain">${L(bp.gates, g => '<li>' + esc(g.name) + ' <span class="pill st-' + (g.status === 'closed' ? 'closed-gate' : 'open') + '">' + (g.status === 'closed' ? 'Cleared' : 'Not cleared') + '</span></li>')}</ul></div>
<div class="card"><h3>Founder decisions still open</h3><ul class="plain">${L(bp.decisions, d => '<li>' + esc(d.text) + ' <span class="pill st-' + d.status + '">' + (d.status === 'decided' ? 'Decided' : 'Open') + '</span></li>')}</ul></div></div>
<p class="quote">${esc(bp.closing)}</p></section>

<div class="tools" id="tools"><p class="eyebrow">Phase ${bp.currentPhase} tools</p><h2>Rehearse the loop</h2><p>Everything below runs on Base Sepolia with test koins that have no monetary value. Each tool sits behind the door it belongs to.</p></div>
<nav aria-label="Rehearsal tools"><a href="/marketplace/#deeds">Deed board</a><button data-tab="shop" aria-current="true">QR checkout</button><button data-tab="digital">Creators and listings</button><button data-tab="trust">Receipts and transparency</button><button data-tab="machine">AI economy (closed)</button><button data-tab="show">Daily show</button><button data-tab="steward">Steward</button></nav>

<section data-panel="shop"><h2>QR checkout rehearsal</h2><p>Community door, Phase 1. QR checkout shows exactly what will happen before confirmation. No founding circle business accepts koins yet, so the code opens a preview and nothing can be paid.</p><div class="row"><div class="card"><form id="payform">
<label>Business (proposed founding circle)<select name="merchant" id="paymerchant"></select></label>
<label>Pay with<select name="token"><option>GDK</option><option>AFK</option></select></label>
<label>Amount (test koins)<input name="amount" inputmode="decimal" value="5" required></label>
<label>Order reference<input name="ref" maxlength="80" placeholder="e.g. booking-1042"></label>
<label>Deed category<select name="purpose" id="deeds"><option value="0">None</option></select></label>
<label>Deed memory (optional)<input name="deed" maxlength="280" placeholder="What this payment supports"></label>
<button>Preview payment</button></form></div>
<div class="card"><div class="qr"><img id="qr" alt="Payment QR code" src="data:," hidden></div><pre id="payout">Fill in the form to preview exactly what a payment would do.</pre></div></div></section>

<section data-panel="digital" hidden><h2>Creators and listings</h2><p>Commerce door: rehearsal previews only. Rights, licenses and what a buyer actually receives must be stated before purchase. Royalty rules are designed to be enforced on supported resales; they are not guaranteed everywhere.</p>
<h2 style="margin-top:8px">Know who's in control before you buy</h2><div class="card"><p>Paste an NFT or token contract to see who appears to control it, what they may be able to change, and what the checker couldn't determine.</p><form id="explainform" class="row"><label style="flex:3 1 280px">Contract address<input name="address" placeholder="0x..." required pattern="0x[0-9a-fA-F]{40}"></label><div style="flex:0 0 auto;align-self:flex-end"><button id="explainbtn">Check contract</button></div></form><div id="xstatus" class="xstatus" role="status" aria-live="polite"><span class="dot ready"></span><span id="xstatustext">Ready for a contract. Paste an address to start.</span></div><div id="explain"></div></div>
<h2 style="margin-top:24px">Rehearsal listings</h2><div class="grid" id="listings"></div>
<h2 style="margin-top:24px">Submit a rehearsal listing</h2><div class="card"><form id="listform"><div class="row"><div>
<label>Type<select name="kind"><option value="good">Good</option><option value="service">Service</option><option value="nft">NFT</option><option value="digital">Digital work</option></select></label>
<label>Title<input name="title" required maxlength="120"></label><label>What is offered, and what the buyer actually receives<textarea name="description" rows="3" maxlength="2000"></textarea></label>
<label>Business or creator name<input name="merchant" required maxlength="80"></label></div><div>
<label>Price (whole test koins)<input name="price" inputmode="decimal" required></label><label>Test koin<select name="token"><option>GDK</option><option>AFK</option></select></label>
<label>Standard<select name="standard"><option value="">None (physical or service)</option><option>ERC-721</option><option>ERC-1155</option></select></label>
<label>Contract address (NFTs)<input name="contract" placeholder="0x..."></label><label>Token ID<input name="token_id"></label><label>Creator royalty (basis points, max 2500)<input name="royalty_bps" inputmode="numeric" value="0"></label></div></div>
<button>Sign and submit for review</button> <span id="listmsg"></span></form></div></section>

<section data-panel="trust" hidden><h2>Receipts and transparency</h2><p>Receipts connect spending to the member's own record. Public transparency covers the fixed supply of 100,000 GDK and 100,000 AFK, the allocation once decided, treasury movements, contract addresses and incident reports.</p>
<h3>Treasury wallets on chain</h3><pre id="reserves">loading...</pre>
<h3>Your receipts</h3><form id="csvform" class="card"><label>Wallet<input name="payer" placeholder="0x..." required></label><button>Download CSV</button></form><p><a href="/benchmark">How the $14 trillion benchmark is described</a></p></section>

<section data-panel="machine" hidden><h2>AI economy: closed</h2><div class="boundary">${esc(bp.aiEconomy.boundary)}</div><p>The rails below exist in code and are listed honestly. None takes payment or posts orders while this door is closed: x402 has no pay-to wallet configured, intents and quotes are refused, and agent listing types are not accepted.</p>
<div class="grid"><div class="card"><h3>x402 pay-per-request</h3><pre id="x402"></pre></div><div class="card"><h3>MCP tools (read-only)</h3><p>POST JSON-RPC to <code>/mcp</code>. The <code>blueprint</code> tool returns this page's status.</p><pre>{"jsonrpc":"2.0","id":1,"method":"tools/list"}</pre></div></div>
<h3 style="margin-top:20px">Every rail, honestly</h3><table><thead><tr><th>Area</th><th>What</th><th>Status</th></tr></thead><tbody id="rails"></tbody></table></section>

<section data-panel="show" hidden><h2>AfroLedger Daily</h2><p>A venue service from the blueprint. Written each morning by the Axiom0 producer; a steward approves before it airs.</p><pre id="show">loading...</pre></section>

<section data-panel="steward" hidden><h2>Steward desk</h2><p>Quick actions. The <a href="/admin">admin console</a> has the full moderation queue, members, settings (including blueprint phase, gates and founder decisions) and the audit log.</p><div class="card"><label>Steward token<input id="stoken" type="password" autocomplete="off"></label><p>Kept only in this tab.</p>
<label>Listing ID<input id="slisting"></label><button id="approve">Approve listing</button> <button class="secondary" id="hide">Hide listing</button>
<label>Show day (YYYY-MM-DD)<input id="sday"></label><button id="approveshow">Approve show</button><pre id="smsg"></pre></div></section>
<footer><a href="/blueprint.pdf">AFROLEDGER Master Marketplace Blueprint (PDF)</a> · <a href="/benchmark">Benchmark</a> · <a href="/admin">Admin</a><br>The Nucleus by AfroLedger. Non-custodial. No price, return or reward amount is promised. Derivatives, prediction markets, real-world-asset securities, custody and real-money exchange stay off.</footer>
</main></body></html>`;
};

export const appJs = `
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const get=p=>fetch(p).then(r=>r.json());
let account=null,chainId=null;
function tab(t){$$('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==t);$$('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===t))}
$$('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));$$('[data-go]').forEach(b=>b.onclick=()=>{tab(b.dataset.go);$('nav').scrollIntoView({behavior:'smooth'})});
const toAtomic=(v,d)=>{const[a,b='']=String(v).split('.');if(!/^\\d+$/.test(a)||!/^\\d*$/.test(b)||b.length>d)throw Error('bad amount');return (BigInt(a)*10n**BigInt(d)+BigInt((b+'0'.repeat(d)).slice(0,d))).toString()};
const dec=t=>t==='USDC'?6:18;
$('#connect').onclick=async()=>{if(!window.ethereum)return alert('Install a wallet such as Coinbase Wallet or MetaMask.');[account]=await ethereum.request({method:'eth_requestAccounts'});chainId=await ethereum.request({method:'eth_chainId'});$('#connect').textContent=account.slice(0,6)+'...'+account.slice(-4)};
async function sha(t){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')}
const canon=v=>JSON.stringify(v,Object.keys(v).sort());
async function signed(path,action,payload){if(!account)await $('#connect').onclick();const {nonce}=await get('/api/auth/nonce');const h=await get('/api/health');const cid=h.network.split(':')[1];
const msg='The Nucleus by AfroLedger\\nAction: '+action+'\\nOrigin: '+location.origin+'\\nChain ID: '+cid+'\\nNonce: '+nonce+'\\nPayload SHA-256: '+await sha(canon(payload))+'\\nThis signature does not move funds.';
const signature=await ethereum.request({method:'personal_sign',params:[msg,account]});const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nonce,payload,signature})});return r.json()}
(async()=>{
const ms=await get('/api/merchants');$('#merchants').innerHTML=ms.map(m=>'<div class="card"><h3>'+e(m.name)+'</h3><p>'+e(m.offers)+'</p><span class="pill">Proposed invite</span><span class="pill gate">Not accepting koins yet</span><p><small>'+e(m.note||'')+'</small></p></div>').join('');
$('#paymerchant').innerHTML=ms.map(m=>'<option value="'+e(m.slug)+'">'+e(m.name)+'</option>').join('');
const ds=await get('/api/deeds');$('#deeds').innerHTML+=ds.map(d=>'<option value="'+d.id+'">'+e(d.name)+'</option>').join('');
const ls=await get('/api/listings');$('#listings').innerHTML=ls.length?ls.map(l=>'<div class="card"><h3>'+e(l.title)+'</h3><p>'+e(l.description)+'</p><span class="pill">'+e(l.kind)+'</span><span class="pill">'+e(l.token)+'</span>'+(l.standard?'<span class="pill">'+e(l.standard)+'</span>':'')+(l.featured?'<span class="pill ok">featured</span>':'')+(l.contract?'<br><button class="secondary" data-explain="'+e(l.contract)+'" style="margin-top:8px">What this contract does</button>':'')+' <button class="secondary" data-report="'+e(l.id)+'" style="margin-top:8px">Report</button></div>').join(''):'<p>No rehearsal listings yet.</p>';$$('[data-explain]').forEach(b=>b.onclick=()=>{$('#explainform').address.value=b.dataset.explain;explain(b.dataset.explain);$('#explainform').scrollIntoView({behavior:'smooth'})});$$('[data-report]').forEach(b=>b.onclick=async()=>{const reason=prompt('What is wrong with this listing? A steward will review it.');if(!reason)return;try{const r=await signed('/api/reports','report-listing',{listing_id:b.dataset.report,reason});alert(r.error||r.note)}catch(x){alert(x.message)}});
const rails=await get('/api/rails');$('#rails').innerHTML=rails.map(r=>'<tr><td>'+e(r.area)+'</td><td>'+r.items.map(e).join('<br>')+'</td><td><span class="pill gate">'+e(r.status)+' · door closed</span></td></tr>').join('');
$('#x402').textContent=JSON.stringify(await get('/api/x402'),null,1);
get('/api/reserves').then(r=>$('#reserves').textContent=JSON.stringify(r,null,1));
get('/api/show').then(s=>$('#show').textContent=(s.day?s.day+' · '+s.source+'\\n\\n':'')+s.body);
})();
$('#payform').onsubmit=async ev=>{ev.preventDefault();const q=new URLSearchParams(new FormData(ev.target));const r=await get('/api/pay-request?'+q);$('#payout').textContent=JSON.stringify(r,null,1);if(!r.error){$('#qr').src='/api/pay-request.svg?'+q;$('#qr').hidden=false}};
let xbusy=false;
function xstatus(state,text){$('#xstatus .dot').className='dot '+state;$('#xstatustext').textContent=text}
async function explain(a){if(xbusy)return;xbusy=true;const btn=$('#explainbtn'),box=$('#explain');btn.disabled=true;btn.textContent='Working...';box.innerHTML='';
const net=$('#net').textContent;xstatus('busy','Step 1 of 2: Reading contract '+a+' on '+net+' and checking the explorer...');
let r;try{r=await get('/api/contract/explain?address='+encodeURIComponent(a))}catch{r={error:'network error'}}
if(r.error){xstatus('fail','Could not explain '+a+': '+r.error+'. Ready for a new contract.');btn.disabled=false;btn.textContent='Check contract';xbusy=false;return}
xstatus('busy','Step 2 of 2: Translating '+(r.name||'the contract')+' into plain English...');
const checked=new Date(r.checkedAt).toLocaleString();
box.innerHTML='<div class="loaded"><div class="eyebrow">Contract loaded</div><h3 style="margin:4px 0">'+e(r.name||'Unnamed contract')+(r.symbol?' ('+e(r.symbol)+')':'')+'</h3><code>'+e(r.address)+'</code><br><small>'+e(r.network)+' · '+e(r.standard)+' · checked '+e(checked)+'</small><p style="margin:8px 0 0"><span class="pill '+(r.verified?'ok':'gate')+'">'+e(r.explorer.verified)+'</span>'+(r.upgradeable?'<span class="pill gate">Upgradeable</span>':'<span class="pill ok">Fixed code</span>')+(r.redFlags.length?'<span class="pill gate">'+r.redFlags.length+' red flag'+(r.redFlags.length>1?'s':'')+'</span>':'<span class="pill ok">No red flags found</span>')+'</p></div>'
+'<ul class="steps"><li>Found the contract on chain</li><li>Checked the explorer: '+e(r.explorer.verified)+'</li><li>'+(r.steps.functionsRead?'Read '+r.steps.functionsRead+' functions from the verified code':'No verified code to read; answers use live state only')+'</li><li>Translated into plain English</li></ul>'
+'<h3>Summary</h3><p style="color:var(--white)">'+e(r.summary)+'</p>'+(r.redFlags.length?'<div class="flags"><b>Red flags</b><ul>'+r.redFlags.map(f=>'<li>'+e(f)+'</li>').join('')+'</ul></div>':'')+'<h3>Key points</h3><ul class="points">'+r.points.map(p=>'<li><b>'+e(p.question)+'</b><span class="lv-'+e(p.level)+'">'+e(p.answer)+'</span></li>').join('')+'</ul><p>Verified source: <a href="'+e(r.explorer.blockscout)+'" target="_blank" rel="noopener">Blockscout</a> · <a href="'+e(r.explorer.basescan)+'" target="_blank" rel="noopener">BaseScan</a></p><p class="disclaimer">'+e(r.disclaimer)+'</p>';
xstatus('ready','Done: explained '+(r.name||'contract')+' ('+r.address.slice(0,6)+'...'+r.address.slice(-4)+'). Ready for a new contract.');
const f=$('#explainform');f.address.value='';f.address.placeholder='Paste the next contract address';btn.disabled=false;btn.textContent='Check another contract';xbusy=false;f.address.focus({preventScroll:true})}
$('#explainform').onsubmit=ev=>{ev.preventDefault();explain(new FormData(ev.target).get('address').trim())};
$('#listform').onsubmit=async ev=>{ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));try{const p={kind:f.kind,title:f.title,description:f.description,merchant:f.merchant,token:f.token,price_atomic:toAtomic(f.price,dec(f.token)),royalty_bps:Number(f.royalty_bps||0)};if(f.standard)p.standard=f.standard;if(f.contract)p.contract=f.contract;if(f.token_id)p.token_id=f.token_id;$('#listmsg').textContent=JSON.stringify(await signed('/api/listings','create-listing',p))}catch(x){$('#listmsg').textContent=x.message}};
$('#csvform').onsubmit=ev=>{ev.preventDefault();location.href='/api/receipts.csv?payer='+encodeURIComponent(new FormData(ev.target).get('payer'))};
const st=async p=>{const r=await fetch(p,{method:'POST',headers:{authorization:'Bearer '+$('#stoken').value}});$('#smsg').textContent=JSON.stringify(await r.json())};
get('/api/health').then(h=>{if(h.notice){$('#notice').textContent=h.notice;$('#notice').hidden=false}}).catch(()=>{});
{const xq=new URLSearchParams(location.search).get('explain');if(xq&&/^0x[0-9a-fA-F]{40}$/.test(xq)){tab('digital');$('#explainform').address.value=xq;explain(xq)}}
$('#approve').onclick=()=>st('/api/listings/'+encodeURIComponent($('#slisting').value)+'/approve');$('#hide').onclick=()=>st('/api/listings/'+encodeURIComponent($('#slisting').value)+'/hide');$('#approveshow').onclick=()=>st('/api/show/'+encodeURIComponent($('#sday').value)+'/approve');
`;
