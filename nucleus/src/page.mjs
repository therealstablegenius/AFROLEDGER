// The Nucleus UI. Green and gold, mobile first. No third-party scripts.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const html = env => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Nucleus | AfroLedger Marketplace</title><meta name="description" content="Spend AfroKoin and GodKoin with Black-owned merchants. Goods and services, NFTs and digital assets, and token trading.">
<style>
:root{color-scheme:dark;--bg:#0f1c17;--panel:#17271f;--panel2:#1d3128;--gold:#e7c878;--gold2:#f3dc9f;--muted:#b9cbc0;--line:#33483d;--white:#f7f4e9;--warn:#3a2a10}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--white);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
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
</style><script defer src="/app.js"></script></head><body>
<header><div class="brand"><div class="mark" aria-hidden="true">&#9675;</div><div>THE NUCLEUS<small>AFROLEDGER MARKETPLACE</small></div></div><div><span class="pill" id="net">${esc(env.NETWORK)}</span> <button class="secondary" id="connect">Connect wallet</button></div></header>
<div class="banner" id="notice" role="status" hidden></div><div class="banner" id="banner">${env.NETWORK === 'eip155:8453' ? 'Base mainnet. Real koins. Payments are final and go wallet to wallet.' : 'Test koins on Base Sepolia for the 25-member genesis group. Nothing here has cash value yet.'} The Nucleus never holds your funds or keys.</div>
<main>
<p class="eyebrow">The spending economy</p><h1>Spend koins where we live.</h1>
<p>Pay founding merchants with AfroKoin (goods and bookings) or GodKoin (services and events). Every receipt carries a deed memory. Trade, list NFTs and digital assets, and let audited agents pay per call.</p>
<div class="doors">
<div class="door"><h3>Member</h3><p>Shop, scan to pay, export receipts.</p><button data-go="shop">Enter as member</button></div>
<div class="door"><h3>Merchant</h3><p>List goods, services, NFTs and digital assets.</p><button data-go="digital">Enter as merchant</button></div>
<div class="door"><h3>Steward</h3><p>Approve listings, review the daily show. Full controls are in the <a href="/admin">admin console</a>.</p><button data-go="steward">Enter as steward</button></div>
</div>
<nav aria-label="Sections"><a href="/marketplace/">Genesis marketplace</a><button data-tab="shop" aria-current="true">Goods &amp; services</button><button data-tab="digital">NFTs &amp; digital</button><button data-tab="trade">Token trading</button><button data-tab="machine">Agents &amp; machine</button><button data-tab="assets">AI asset layers</button><button data-tab="trust">Reserves &amp; receipts</button><button data-tab="show">Daily show</button><button data-tab="steward">Steward</button></nav>

<section data-panel="shop"><h2>Founding merchants</h2><div class="grid" id="merchants"></div>
<h2 style="margin-top:28px">QR checkout</h2><div class="row"><div class="card"><form id="payform">
<label>Merchant<select name="merchant" id="paymerchant"></select></label>
<label>Pay with<select name="token"><option>GDK</option><option>AFK</option></select></label>
<label>Amount<input name="amount" inputmode="decimal" value="5" required></label>
<label>Order reference<input name="ref" maxlength="80" placeholder="e.g. booking-1042"></label>
<label>Deed category<select name="purpose" id="deeds"><option value="0">None</option></select></label>
<label>Deed memory (optional)<input name="deed" maxlength="280" placeholder="What this payment supports"></label>
<button>Make QR</button></form></div>
<div class="card"><div class="qr"><img id="qr" alt="Payment QR code" src="data:,"></div><pre id="payout">Fill in the form to preview a payment request.</pre></div></div></section>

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
<footer><a href="/benchmark">How the $14 trillion benchmark is calculated</a><br>The Nucleus by AfroLedger. Non-custodial. Contracts: NucleusCheckout, AgentSpendVault, AgentRegistry, TaskEscrow, ComputeVoucher, ModelRoyaltySplitter. Regulated products stay off until licensed partners sign on.</footer>
</main></body></html>`;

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
const ms=await get('/api/merchants');$('#merchants').innerHTML=ms.map(m=>'<div class="card"><h3>'+e(m.name)+'</h3><p>'+e(m.offers)+'</p>'+m.accepts.map(a=>'<span class="pill">'+e(a)+'</span>').join('')+'<span class="pill">'+(m.street===1?'first street':'next street')+'</span><span class="pill gate">terms pending</span></div>').join('');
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
$('#payform').onsubmit=async ev=>{ev.preventDefault();const q=new URLSearchParams(new FormData(ev.target));const r=await get('/api/pay-request?'+q);$('#payout').textContent=JSON.stringify(r,null,1);if(!r.error)$('#qr').src='/api/pay-request.svg?'+q};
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
