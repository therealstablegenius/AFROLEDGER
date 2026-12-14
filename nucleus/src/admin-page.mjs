// The Nucleus admin console UI, served at /admin. No inline scripts (strict CSP), no third-party code.
// All data is rendered with textContent, never as HTML.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const adminHtml = env => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Admin | The Nucleus</title>
<style>
:root{color-scheme:dark;--bg:#0f1c17;--panel:#17271f;--panel2:#1d3128;--gold:#e7c878;--gold2:#f3dc9f;--muted:#b9cbc0;--line:#33483d;--white:#f7f4e9;--ok:#8fe0b6;--bad:#f0a58f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--white);font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.brand{font-weight:800;letter-spacing:2px}.brand small{display:block;color:var(--muted);font-size:10px;letter-spacing:3px}
.layout{display:grid;grid-template-columns:210px 1fr;min-height:calc(100vh - 62px)}@media(max-width:820px){.layout{grid-template-columns:1fr}aside{display:flex;flex-wrap:wrap;gap:4px;border-right:0!important;border-bottom:1px solid var(--line)}}
aside{border-right:1px solid var(--line);padding:12px}aside button{display:block;width:100%;text-align:left;margin:2px 0;background:transparent;color:var(--white);border:1px solid transparent}
aside button[aria-current=true]{background:var(--panel2);border-color:var(--gold);color:var(--gold2)}@media(max-width:820px){aside button{width:auto}}
main{padding:18px clamp(12px,3vw,32px);max-width:1280px;min-width:0}h1{font-size:22px;margin:0 0 12px}h2{font-size:17px;margin:18px 0 8px}p,.muted{color:var(--muted)}
button{background:var(--gold);color:#13201a;border:0;border-radius:8px;padding:7px 11px;cursor:pointer;font:inherit;font-size:13.5px;font-weight:700}
button.secondary{background:transparent;color:var(--white);border:1px solid var(--line)}button.danger{background:transparent;color:var(--bad);border:1px solid #8f4a35}button:disabled{opacity:.4;cursor:not-allowed}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid var(--gold2);outline-offset:2px}
input,select,textarea{padding:8px;border-radius:7px;border:1px solid var(--line);background:var(--panel2);color:var(--white);font:inherit;font-size:14px}textarea{width:100%;min-height:260px}
label{color:var(--muted);font-size:13px}.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 12px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.card b{display:block;font-size:24px;color:var(--gold2)}.card span{color:var(--muted);font-size:12.5px}
.tablewrap{overflow-x:auto;border:1px solid var(--line);border-radius:10px}table{width:100%;border-collapse:collapse;font-size:13.5px}
td,th{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--gold);font-size:11.5px;letter-spacing:1px;text-transform:uppercase;white-space:nowrap}
td code{font-size:12px;overflow-wrap:anywhere;color:var(--gold2)}td code.s{white-space:nowrap;overflow-wrap:normal}td.actions{white-space:nowrap}td.actions button{margin:1px}
.pill{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.6px;border:1px solid #7e6d40;color:var(--gold);border-radius:30px;padding:1px 8px}
.pill.ok{border-color:#3f8f6a;color:var(--ok)}.pill.bad{border-color:#8f5a3f;color:var(--bad)}
.check{list-style:none;padding:0;margin:0}.check li{padding:6px 0;border-bottom:1px solid var(--line)}.check .fix{display:block;color:var(--muted);font-size:12.5px}
#toast{position:fixed;right:16px;bottom:16px;max-width:420px;background:var(--panel2);border:1px solid var(--gold);border-radius:10px;padding:10px 14px;display:none;z-index:9}#toast.err{border-color:var(--bad);color:var(--bad)}
.signin{max-width:520px;margin:40px auto}.signin .card{padding:20px}.signin input{width:100%;margin:6px 0 10px}[hidden]{display:none!important}
</style><script defer src="/admin.js"></script></head><body>
<header><div class="brand">THE NUCLEUS<small>ADMIN CONSOLE</small></div><div class="bar" style="margin:0"><span class="pill">${esc(env.NETWORK)}</span><span id="who" class="muted"></span><button class="secondary" id="signout" hidden>Sign out</button></div></header>
<section class="signin" id="signin"><div class="card"><h1>Sign in</h1>
<p>Admins sign in with their wallet. The signature proves who you are and does not move funds. Sessions expire automatically.</p>
<button id="walletlogin">Sign in with wallet</button>
<h2>First-time setup</h2><p>Use the steward token (the STEWARD_TOKEN secret) to add your wallet as the first owner, then sign in with the wallet.</p>
<label for="tok">Steward token</label><input id="tok" type="password" autocomplete="off"><button class="secondary" id="toklogin">Use steward token</button>
<p class="muted" id="signmsg"></p></div></section>
<div class="layout" id="app" hidden><aside id="nav" aria-label="Admin sections"></aside><main id="view" tabindex="-1"></main></div>
<div id="toast" role="status" aria-live="polite"></div>
</body></html>`;

export const adminJs = String.raw`
'use strict';
const $=s=>document.querySelector(s);
let TOKEN=sessionStorage.getItem('nucleus_admin')||'',ME=null,CURRENT='overview';
function h(tag,attrs,...kids){const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k.startsWith('on'))el.addEventListener(k.slice(2),v);else if(k==='text')el.textContent=v;else el.setAttribute(k,v===true?'':v)}for(const c of kids.flat()){if(c==null||c===false)continue;el.append(c instanceof Node?c:document.createTextNode(String(c)))}return el}
function toast(msg,err){const t=$('#toast');t.textContent=msg;t.className=err?'err':'';t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',err?7000:3500)}
async function api(path,opts){opts=opts||{};const r=await fetch('/api/admin'+path,{method:opts.method||'GET',headers:Object.assign({'content-type':'application/json'},TOKEN?{authorization:'Bearer '+TOKEN}:{}),body:opts.body?JSON.stringify(opts.body):undefined});
  if(r.status===401&&path!=='/login'){signOut('Your session ended. Sign in again.');throw Error('signed out')}
  const ct=r.headers.get('content-type')||'';const data=ct.includes('json')?await r.json():await r.blob();if(!r.ok)throw Error(data.error||('HTTP '+r.status));return data}
const act=async(path,body,done)=>{try{await api(path,{method:'POST',body});toast('Done.');if(done)done();else show(CURRENT)}catch(x){toast(x.message,true)}};
const can=p=>ME&&ME.permissions.includes(p);
const when=t=>t?new Date(t*1000).toLocaleString():'';
const short=a=>a&&/^0x[0-9a-fA-F]{40}$/.test(a)?a.slice(0,6)+'...'+a.slice(-4):String(a||'');
const dec=t=>t==='USDC'?6:18;
function human(atomic,token){try{const d=dec(token),v=BigInt(atomic),w=v/10n**BigInt(d),f=(v%10n**BigInt(d)).toString().padStart(d,'0').replace(/0+$/,'');return w+(f?'.'+f.slice(0,6):'')+' '+token}catch(_){return atomic+' '+token}}
function table(cols,rows,empty){if(!rows.length)return h('p',{class:'muted',text:empty||'Nothing here.'});return h('div',{class:'tablewrap'},h('table',{},h('thead',{},h('tr',{},cols.map(c=>h('th',{text:c[0]})))),h('tbody',{},rows.map(r=>h('tr',{},cols.map(c=>{const v=c[1](r);return v instanceof Node&&v.tagName==='TD'?v:h('td',{},v)}))))))}
const btn=(label,fn,o)=>h('button',Object.assign({class:(o&&o.cls)||'secondary',onclick:fn,disabled:o&&o.perm&&!can(o.perm)},{}),label);
const pill=(t,k)=>h('span',{class:'pill '+(k||'')},t);
const statusPill=s=>pill(s,{live:'ok',active:'ok',approved:'ok',open:'',resolved:'ok',pending:'',hidden:'bad',suspended:'bad',inactive:'bad',paused:'bad',cancelled:'bad',dismissed:'',draft:'',filled:'ok',expired:''}[s]||'');
function filterBar(fields,onApply){const inputs={};const bar=h('div',{class:'bar'});for(const f of fields){const el=f.options?h('select',{'aria-label':f.label},f.options.map(o=>h('option',{value:o[0]},o[1]))):h('input',{placeholder:f.label,'aria-label':f.label});if(f.value!=null)el.value=f.value;inputs[f.key]=el;bar.append(el)}bar.append(btn('Apply',()=>onApply(Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]))),{cls:''}));return bar}
const qs=o=>{const u=new URLSearchParams();for(const [k,v] of Object.entries(o||{}))if(v)u.set(k,v);const s=u.toString();return s?'?'+s:''};
async function download(path,name){try{const b=await api(path);const a=h('a',{href:URL.createObjectURL(b),download:name});document.body.append(a);a.click();a.remove()}catch(x){toast(x.message,true)}}

const sumText=o=>{if(!o)return'';const lab=k=>k.replace(/([A-Z])/g,' $1').replace(/_/g,' ').toLowerCase();return Object.entries(o).filter(([,v])=>v!=null).map(([k,v])=>k==='checks'&&typeof v==='object'?Object.entries(v).map(([n,c])=>lab(n)+' '+(c.ok?'ok':'DOWN')).join(', '):(typeof v==='object'?lab(k)+': '+(Object.entries(v).map(([a,b])=>a+' '+b).join(', ')||'none'):lab(k)+': '+v)).join(' · ')};
const opPill=op=>!op.enabled?pill('off','bad'):!op.lastRun?pill('waiting for first run',''):op.lastRun.summary&&op.lastRun.summary.skipped?pill('skipped',''):pill(op.lastRun.ok?'running':'failed',op.lastRun.ok?'ok':'bad');
function autopilotPanel(a){if(!a)return h('p',{class:'muted',text:'Autopilot status unavailable (run migration 0003).'});
  return h('div',{},h('p',{},pill('Autopilot '+(a.master?'ON':'OFF'),a.master?'ok':'bad'),' ',a.autoNotice?h('span',{class:'muted',text:'Automatic notice up: "'+a.autoNotice+'"'}):h('span',{class:'muted',text:'Hands-off operators run on a schedule. Every decision is in the audit log as autopilot:<operator>.'})),
   table([['Operator',o=>h('div',{},h('b',{text:o.label}),h('div',{class:'muted',text:o.every}))],['Status',o=>opPill(o)],['Last run',o=>o.lastRun?when(o.lastRun.at):'never'],['Result',o=>o.lastRun?sumText(o.lastRun.summary):'']],a.operators))}
const SECTIONS=[['overview','Overview','overview.read'],['autopilot','Autopilot','autopilot.read'],['listings','Listings','listings.read'],['reports','Reports','reports.read'],['intents','Intents','intents.read'],['members','Members','members.read'],['merchants','Merchants','merchants.read'],['shows','Daily show','shows.read'],['receipts','Receipts','receipts.read'],['admins','Admins','admins.read'],['settings','Settings','settings.read'],['audit','Audit log','audit.read']];
function nav(){const n=$('#nav');n.replaceChildren(...SECTIONS.filter(s=>can(s[2])).map(s=>h('button',{'aria-current':String(s[0]===CURRENT),onclick:()=>show(s[0])},s[1])))}
async function show(name,state){CURRENT=name;nav();const v=$('#view');v.replaceChildren(h('p',{class:'muted',text:'Loading...'}));try{const node=await VIEWS[name](state||{});v.replaceChildren(...[].concat(node))}catch(x){if(x.message!=='signed out')v.replaceChildren(h('p',{class:'muted',text:'Could not load: '+x.message}))}}

const VIEWS={
async overview(){const o=await api('/overview');const sum=(rows,k)=>rows.filter(r=>!k||r.status===k).reduce((a,r)=>a+r.n,0);
  const r=o.readiness,gen=o.members.filter(x=>x.tier==='genesis').reduce((a,x)=>a+x.n,0);
  return [h('h1',{text:'Overview'}),h('p',{class:'muted',text:'Network '+r.network+(r.mainnet?' (mainnet: real koins)':' (test koins)')+' · live trading '+(r.liveTrading?'on':'off')+' · as of '+new Date(o.at).toLocaleString()}),
   h('div',{class:'cards'},[['Pending listings',sum(o.listings,'pending'),'listings'],['Live listings',sum(o.listings,'live'),'listings'],['Open reports',sum(o.reports,'open'),'reports'],['Open intents',sum(o.intents,'open'),'intents'],['Quotes (24h)',o.quotes24h,'intents'],['Genesis seats used',gen+' / '+o.settings.genesis_cap,'members'],['Show drafts',sum(o.shows,'draft'),'shows'],['Receipts',o.receipts.reduce((a,x)=>a+x.n,0),'receipts']].map(c=>h('div',{class:'card'},h('b',{text:String(c[1])}),h('span',{text:c[0]})))),
   h('h2',{text:'Kill switches'}),h('p',{},['listings_paused','intents_paused','require_member_to_list'].map(k=>h('span',{},pill(k.replace(/_/g,' ')+': '+(o.settings[k]==='1'?'ON':'off'),o.settings[k]==='1'?'bad':'ok'),' ')),o.settings.site_notice?h('span',{class:'muted'},' Site notice: "'+o.settings.site_notice+'"'):''),
   h('h2',{text:'Autopilot'}),autopilotPanel(o.autopilot),
   h('h2',{text:'Launch readiness'}),h('ul',{class:'check'},r.items.map(i=>h('li',{},pill(i.done?'done':'to do',i.done?'ok':'bad'),' ',i.label,i.done?'':h('span',{class:'fix',text:i.fix})))),
   h('h2',{text:'Recent admin activity'}),table([['When',a=>when(a.at)],['Who',a=>short(a.actor)+' ('+a.role+')'],['Action',a=>a.action],['Target',a=>h('code',{class:'s'},short(a.target||''))]],o.recent,'No admin activity yet.')]},
async autopilot(){const a=await api('/autopilot');
  const run=n=>act('/autopilot/run',{operator:n},()=>show('autopilot'));
  return [h('h1',{text:'Autopilot'}),h('p',{class:'muted',text:'These operators run The Nucleus with no one at the keyboard. Turn the whole autopilot or any one operator off in Settings; Run now works even when an operator is off.'}),
   autopilotPanel(a),
   h('div',{class:'bar'},a.operators.map(o=>btn('Run '+o.label.toLowerCase()+' now',()=>run(o.name),{perm:'autopilot.run'}))),
   h('h2',{text:'What the autopilot will never do'}),h('ul',{},a.limits.map(l=>h('li',{text:l}))),
   h('h2',{text:'Run history (last 60)'}),table([['When',r=>when(r.finished_at)],['Operator',r=>r.operator],['Result',r=>pill(r.summary&&r.summary.skipped?'skipped':(r.ok?'ok':'failed'),r.ok?'ok':'bad')],['Details',r=>sumText(r.summary)]],a.runs,'No runs yet. The first runs happen within 5 minutes of deploying.')]},
async listings(s){s=Object.assign({status:'pending'},s);const rows=await api('/listings'+qs(s));const sel=new Set();
  const bulk=a=>()=>{if(!sel.size)return toast('Select listings first.',true);act('/listings/bulk',{ids:[...sel],action:a},()=>show('listings',s))};
  const one=(id,a,extra)=>act('/listings/'+id,Object.assign({action:a},extra||{}),()=>show('listings',s));
  return [h('h1',{text:'Listings'}),h('p',{class:'muted',text:'New listings wait here until approved. Featured listings show first on the marketplace.'}),
   filterBar([{key:'status',label:'Status',value:s.status,options:[['','All'],['pending','Pending'],['live','Live'],['hidden','Hidden']]},{key:'kind',label:'Kind',value:s.kind,options:[['','All kinds'],['good','Goods'],['service','Services'],['nft','NFT'],['digital','Digital'],['model','Model'],['gpu','GPU'],['agent','Agent'],['data','Data']]},{key:'q',label:'Search title, merchant, seller',value:s.q}],f=>show('listings',f)),
   h('div',{class:'bar'},btn('Approve selected',bulk('approve'),{cls:'',perm:'listings.moderate'}),btn('Hide selected',bulk('hide'),{perm:'listings.moderate'}),btn('Feature selected',bulk('feature'),{perm:'listings.moderate'})),
   table([['',l=>h('input',{type:'checkbox','aria-label':'Select '+l.title,onchange:e=>e.target.checked?sel.add(l.id):sel.delete(l.id)})],['Listing',l=>h('div',{},h('b',{text:l.title}),h('div',{class:'muted',text:l.kind+' · '+l.merchant+(l.standard?' · '+l.standard:'')}),l.contract?h('code',{},l.contract):'',l.moderation_note?h('div',{class:'muted',text:'Note: '+l.moderation_note}):'')],
    ['Price',l=>human(l.price_atomic,l.token)+(l.royalty_bps?' · royalty '+(l.royalty_bps/100)+'%':'')],['Seller',l=>h('code',{class:'s'},short(l.seller))],['Status',l=>h('div',{},statusPill(l.status),l.featured?' ':'',l.featured?pill('featured'):'',l.open_reports?' ':'',l.open_reports?pill(l.open_reports+' report(s)','bad'):'')],['Created',l=>when(l.created_at)],
    ['Actions',l=>h('td',{class:'actions'},l.status!=='live'?btn('Approve',()=>one(l.id,'approve'),{cls:'',perm:'listings.moderate'}):'',l.status!=='hidden'?btn('Hide',()=>{const n=prompt('Reason for hiding (shown to stewards):','');if(n!==null)one(l.id,'hide',{note:n})},{perm:'listings.moderate'}):'',
      btn(l.featured?'Unfeature':'Feature',()=>one(l.id,l.featured?'unfeature':'feature'),{perm:'listings.moderate'}),btn('Note',()=>{const n=prompt('Moderation note:',l.moderation_note||'');if(n!==null)one(l.id,'note',{note:n})},{perm:'listings.moderate'}),
      l.contract?h('a',{href:'/?explain='+encodeURIComponent(l.contract),target:'_blank',rel:'noopener',class:'muted'},' explain'):'',btn('Delete',()=>{if(confirm('Delete "'+l.title+'" for good? This cannot be undone.'))one(l.id,'delete')},{cls:'danger',perm:'listings.delete'}))]],rows,'No listings match.')]},
async reports(s){s=Object.assign({status:'open'},s);const rows=await api('/reports'+qs(s));
  const close=(r,a)=>{const res=prompt(a==='resolve'?'What was done?':'Why dismiss?','');if(res===null)return;const hide=a==='resolve'&&r.listing_status!=='hidden'&&confirm('Also hide the listing "'+(r.listing_title||r.listing_id)+'"?');act('/reports/'+r.id,{action:a,resolution:res,hideListing:hide},()=>show('reports',s))};
  return [h('h1',{text:'Reports'}),h('p',{class:'muted',text:'Buyers report listings by signing with their wallet. One open report per wallet per listing.'}),filterBar([{key:'status',label:'Status',value:s.status,options:[['open','Open'],['resolved','Resolved'],['dismissed','Dismissed']]}],f=>show('reports',f)),
   table([['Listing',r=>h('div',{},h('b',{text:r.listing_title||'(deleted)'}),' ',r.listing_status?statusPill(r.listing_status):'')],['Reason',r=>r.reason],['Reporter',r=>h('code',{class:'s'},short(r.reporter))],['Filed',r=>when(r.created_at)],['Outcome',r=>r.resolution||''],['Actions',r=>h('td',{class:'actions'},r.status==='open'?[btn('Resolve',()=>close(r,'resolve'),{cls:'',perm:'reports.close'}),btn('Dismiss',()=>close(r,'dismiss'),{perm:'reports.close'})]:'')]],rows,'No reports.')]},
async intents(s){s=Object.assign({status:'open'},s);const rows=await api('/intents'+qs(s));
  return [h('h1',{text:'Intents'}),filterBar([{key:'status',label:'Status',value:s.status,options:[['','All'],['open','Open'],['filled','Filled'],['cancelled','Cancelled'],['expired','Expired']]}],f=>show('intents',f)),
   table([['Wants',i=>h('code',{},i.want)],['Max',i=>human(i.max_atomic,i.token)],['Owner',i=>h('code',{class:'s'},short(i.owner))],['Quotes',i=>String(i.quote_count)],['Status',i=>statusPill(i.status)],['Expires',i=>when(i.expires_at)],['Actions',i=>h('td',{class:'actions'},i.status==='open'?btn('Cancel',()=>{const n=prompt('Reason for cancelling:','');if(n!==null)act('/intents/'+i.id,{action:'cancel',note:n},()=>show('intents',s))},{cls:'danger',perm:'intents.cancel'}):'')]],rows,'No intents.')]},
async members(s){const d=await api('/members'+qs(s));const g=d.genesis;
  const f={address:h('input',{placeholder:'0x wallet','aria-label':'Wallet address',size:44}),label:h('input',{placeholder:'Name or label','aria-label':'Label'}),tier:h('select',{'aria-label':'Tier'},h('option',{value:'genesis'},'Genesis'),h('option',{value:'member'},'Member'))};
  const one=(a,body)=>act('/members/'+a,body,()=>show('members',s));
  return [h('h1',{text:'Members'}),h('div',{class:'cards'},h('div',{class:'card'},h('b',{text:g.used+' / '+g.cap}),h('span',{text:'Genesis seats used'})),h('div',{class:'card'},h('b',{text:String(g.open)}),h('span',{text:'Genesis seats open'}))),
   h('h2',{text:'Add to roster'}),h('div',{class:'bar'},f.address,f.label,f.tier,btn('Add',()=>act('/members',{address:f.address.value.trim(),label:f.label.value,tier:f.tier.value},()=>show('members',s)),{cls:'',perm:'members.manage'})),
   filterBar([{key:'status',label:'Status',value:s.status,options:[['','All'],['active','Active'],['suspended','Suspended']]},{key:'tier',label:'Tier',value:s.tier,options:[['','All tiers'],['genesis','Genesis'],['member','Member']]},{key:'q',label:'Search wallet or name',value:s.q}],x=>show('members',x)),
   table([['Member',m=>h('div',{},h('b',{text:m.label||'(no label)'}),h('div',{},h('code',{},m.address)))],['Tier',m=>pill(m.tier)],['Status',m=>statusPill(m.status)],['Note',m=>m.note],['Added',m=>when(m.created_at)+' by '+short(m.added_by)],
    ['Actions',m=>h('td',{class:'actions'},m.status==='active'?btn('Suspend',()=>{const n=prompt('Reason for suspending:','');if(n===null)return;one(m.address,{action:'suspend',note:n,hideListings:confirm('Also hide their live listings?')})},{cls:'danger',perm:'members.manage'}):btn('Reinstate',()=>one(m.address,{action:'reinstate'}),{cls:'',perm:'members.manage'}),
      btn(m.tier==='genesis'?'Make member':'Make genesis',()=>one(m.address,{action:'tier',tier:m.tier==='genesis'?'member':'genesis'}),{perm:'members.manage'}),btn('Note',()=>{const n=prompt('Note:',m.note);if(n!==null)one(m.address,{action:'note',note:n})},{perm:'members.note'}),btn('Remove',()=>{if(confirm('Remove '+(m.label||m.address)+' from the roster?'))one(m.address,{action:'remove'})},{cls:'danger',perm:'members.manage'}))]],d.members,'No members on the roster yet.')]},
async merchants(){const rows=await api('/merchants');const one=(slug,body)=>act('/merchants/'+slug,body,()=>show('merchants'));
  return [h('h1',{text:'Merchants'}),h('p',{class:'muted',text:'Pausing a merchant stops new QR checkout requests for them. It does not touch payments already made.'}),
   table([['Merchant',m=>h('div',{},h('b',{text:m.name}),h('div',{class:'muted',text:m.slug+(m.street?' · street '+m.street:'')}))],['Accepts',m=>(m.accepts||[]).join(', ')],['Checkout',m=>statusPill(m.checkout)],['Listings',m=>Object.entries(m.listings).map(e=>e[0]+': '+e[1]).join(', ')||'none'],['Admin note',m=>m.adminNote],
    ['Actions',m=>h('td',{class:'actions'},m.checkout==='paused'?btn('Resume',()=>one(m.slug,{action:'resume'}),{cls:'',perm:'merchants.manage'}):btn('Pause',()=>{const n=prompt('Reason for pausing checkout:','');if(n!==null)one(m.slug,{action:'pause',note:n})},{cls:'danger',perm:'merchants.manage'}),btn('Note',()=>{const n=prompt('Note:',m.adminNote);if(n!==null)one(m.slug,{action:'note',note:n})},{perm:'merchants.manage'}))]],rows)]},
async shows(s){const rows=await api('/shows');const pick=rows.find(r=>r.day===s.day)||rows[0];
  if(!pick)return [h('h1',{text:'Daily show'}),h('p',{class:'muted',text:'No episodes yet. The Axiom0 + Ollama producer uploads drafts here with --upload.'})];
  const ta=h('textarea',{'aria-label':'Episode script'});ta.value=pick.body;const one=(a,extra)=>act('/shows/'+pick.day,Object.assign({action:a},extra||{}),()=>show('shows',{day:pick.day}));
  return [h('h1',{text:'Daily show'}),table([['Day',r=>h('button',{class:'secondary',onclick:()=>show('shows',{day:r.day})},r.day)],['Status',r=>statusPill(r.status)],['Source',r=>r.source],['Uploaded',r=>when(r.created_at)]],rows),
   h('h2',{text:'Episode '+pick.day+' ('+pick.status+')'}),ta,h('div',{class:'bar'},btn('Approve and air',()=>one('approve'),{cls:'',perm:'shows.publish'}),btn('Save edits as draft',()=>one('edit',{body:ta.value}),{perm:'shows.publish'}),pick.status==='approved'?btn('Unpublish',()=>one('unpublish'),{perm:'shows.publish'}):'',btn('Delete',()=>{if(confirm('Delete the '+pick.day+' episode?'))one('delete')},{cls:'danger',perm:'shows.publish'}))]},
async receipts(s){const d=await api('/receipts'+qs(s));
  return [h('h1',{text:'Receipts'}),h('p',{class:'muted',text:'Checkout receipts are read from NucleusCheckout events on chain; x402 receipts come from settled paid API calls. Nothing here is a balance the Nucleus holds.'}),
   h('div',{class:'bar'},btn('Index checkout receipts now',()=>act('/receipts/index',{},()=>show('receipts',s)),{cls:'',perm:'receipts.index'}),btn('Export all (CSV)',()=>download('/receipts.csv','nucleus-receipts-all.csv'),{perm:'receipts.export'})),
   h('div',{class:'cards'},d.totals.map(t=>h('div',{class:'card'},h('b',{text:human(t.totalAtomic,t.token)}),h('span',{text:t.source+' · '+t.count+' receipt(s)'})))),
   filterBar([{key:'source',label:'Source',value:s.source,options:[['','All sources'],['checkout','Checkout'],['x402','x402']]},{key:'q',label:'Search wallet or tx hash',value:s.q}],x=>show('receipts',x)),
   table([['When',r=>when(r.created_at)],['Source',r=>r.source],['Payer',r=>h('code',{class:'s'},short(r.payer))],['Payee',r=>h('code',{class:'s'},short(r.payee))],['Amount',r=>human(r.amount_atomic,r.token&&r.token.startsWith('0x')?'atomic':r.token)],['Tx',r=>h('code',{class:'s'},short(r.tx_hash||''))],['Memo',r=>r.memo||'']],d.receipts,'No receipts yet.')]},
async admins(){const rows=await api('/admins');const ROLES=['viewer','support','moderator','steward','owner'];
  const f={address:h('input',{placeholder:'0x wallet','aria-label':'Wallet address',size:44}),label:h('input',{placeholder:'Name','aria-label':'Name'}),role:h('select',{'aria-label':'Role'},ROLES.map(r=>h('option',{value:r},r)))};f.role.value='moderator';
  const one=(a,body)=>act('/admins/'+a,body,()=>show('admins'));
  return [h('h1',{text:'Admins'}),h('p',{class:'muted',text:'Viewer: read only. Support: members, receipts, close reports. Moderator: listings and intents. Steward: daily show, roster, merchants, exports. Owner: settings and admins. At least one owner must stay active.'}),
   h('h2',{text:'Add an admin'}),h('div',{class:'bar'},f.address,f.label,f.role,btn('Add',()=>act('/admins',{address:f.address.value.trim(),label:f.label.value,role:f.role.value},()=>show('admins')),{cls:'',perm:'admins.manage'})),
   table([['Admin',a=>h('div',{},h('b',{text:a.label||'(no name)'}),h('div',{},h('code',{},a.address)))],['Role',a=>{if(!can('admins.manage'))return a.role;const sel=h('select',{'aria-label':'Role for '+(a.label||a.address),onchange:e=>one(a.address,{action:'role',role:e.target.value})},ROLES.map(r=>h('option',{value:r},r)));sel.value=a.role;return sel}],['Status',a=>statusPill(a.active?'active':'inactive')],['Sessions',a=>a.sessions?a.sessions+' until '+when(a.sessionUntil):'none'],['Last sign-in',a=>when(a.last_login_at)],
    ['Actions',a=>h('td',{class:'actions'},a.active?btn('Deactivate',()=>{if(confirm('Deactivate '+(a.label||a.address)+'? Their sessions end now.'))one(a.address,{action:'deactivate'})},{cls:'danger',perm:'admins.manage'}):btn('Activate',()=>one(a.address,{action:'activate'}),{cls:'',perm:'admins.manage'}),btn('End sessions',()=>one(a.address,{action:'revoke-sessions'}),{perm:'admins.manage'}))]],rows,'No admin wallets yet. Add yourself as owner.'),
   h('div',{class:'bar'},btn('End every admin session',()=>{if(confirm('Sign every admin out now?'))act('/sessions/revoke-all',{})},{cls:'danger',perm:'sessions.manage'}))]},
async settings(){const rows=await api('/settings');
  return [h('h1',{text:'Settings'}),h('p',{class:'muted',text:'Changes take effect right away and are recorded in the audit log.'}),
   table([['Setting',r=>h('div',{},h('b',{text:r.key}),h('div',{class:'muted',text:r.help}))],['Value',r=>{const flag=r.default==='0'||r.default==='1';const el=flag?h('select',{'aria-label':r.key},h('option',{value:'0'},'off'),h('option',{value:'1'},'ON')):h('input',{'aria-label':r.key,size:r.key==='site_notice'?50:6,maxlength:280});el.value=r.value;return h('td',{},el,' ',btn('Save',()=>act('/settings',{key:r.key,value:el.value}),{cls:'',perm:'settings.write'}))}],['Default',r=>r.default===''?'(empty)':r.default]],rows)]},
async audit(s){const rows=await api('/audit'+qs(Object.assign({limit:'100'},s)));
  return [h('h1',{text:'Audit log'}),h('p',{class:'muted',text:'Every admin action and sign-in attempt, newest first. Entries cannot be edited or deleted from the console.'}),
   h('div',{class:'bar'},btn('Export all (CSV)',()=>download('/audit.csv','nucleus-audit-log.csv'),{perm:'audit.export'})),
   filterBar([{key:'actor',label:'Who (wallet or steward-token)',value:s.actor},{key:'action',label:'Action starts with (e.g. listings.)',value:s.action}],x=>show('audit',x)),
   table([['#',a=>String(a.id)],['When',a=>when(a.at)],['Who',a=>h('code',{class:'s'},short(a.actor))],['Role',a=>a.role],['Action',a=>a.action],['Target',a=>h('code',{},a.target||'')],['Detail',a=>h('code',{},a.detail||'')],['IP',a=>a.ip||'']],rows,'No entries.')]},
};

async function start(){try{ME=await api('/me')}catch(x){return}
  $('#signin').hidden=true;$('#app').hidden=false;$('#signout').hidden=false;$('#who').textContent=(ME.label||short(ME.actor))+' · '+ME.role;show('overview')}
function signOut(msg){if(TOKEN&&TOKEN.startsWith('adm_'))fetch('/api/admin/logout',{method:'POST',headers:{authorization:'Bearer '+TOKEN}}).catch(()=>{});TOKEN='';ME=null;sessionStorage.removeItem('nucleus_admin');$('#app').hidden=true;$('#signin').hidden=false;$('#signout').hidden=true;$('#who').textContent='';$('#signmsg').textContent=msg||''}
async function sha(t){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')}
$('#walletlogin').onclick=async()=>{try{if(!window.ethereum)throw Error('No wallet found in this browser. Install Coinbase Wallet or MetaMask, or use the steward token.');
  const [account]=await ethereum.request({method:'eth_requestAccounts'});const n=await (await fetch('/api/auth/nonce')).json();const hl=await (await fetch('/api/health')).json();
  const payload={purpose:'admin-login'};const msg='The Nucleus by AfroLedger\nAction: admin-login\nOrigin: '+location.origin+'\nChain ID: '+hl.network.split(':')[1]+'\nNonce: '+n.nonce+'\nPayload SHA-256: '+await sha(JSON.stringify(payload,Object.keys(payload).sort()))+'\nThis signature does not move funds.';
  const signature=await ethereum.request({method:'personal_sign',params:[msg,account]});TOKEN='';const r=await api('/login',{method:'POST',body:{nonce:n.nonce,payload,signature}});
  TOKEN=r.token;sessionStorage.setItem('nucleus_admin',TOKEN);start()}catch(x){$('#signmsg').textContent=x.message}};
$('#toklogin').onclick=async()=>{TOKEN=$('#tok').value.trim();$('#tok').value='';if(!TOKEN)return;sessionStorage.setItem('nucleus_admin',TOKEN);await start();if(!ME){signOut('That token was not accepted.')}};
$('#signout').onclick=()=>signOut('Signed out.');
if(TOKEN)start();
`;
