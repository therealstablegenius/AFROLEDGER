// Public directory only. No identity, token, wallet, checkout or ledger operations.
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function approvedBluebackOrigin(value){
  if(typeof value!=='string'||!value||value.trim()!==value) return null;
  let u;try{u=new URL(value);}catch{return null;}
  const host=u.hostname.replace(/\.$/,'').toLowerCase();
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||u.hostname.endsWith('.')||
     !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/i.test(host)||
     ['afroledger.org','bluebackgaming.com','mandingofoundry.com'].some(domain=>host===domain||host.endsWith('.'+domain))) return null;
  return u.origin+'/';
}
export function marketplaceDirectory(env={}){
  const candidate=approvedBluebackOrigin(env.BLUEBACK_MARKETPLACE_URL);
  const approved=env.BLUEBACK_MARKETPLACE_LINK_ENABLED===true||env.BLUEBACK_MARKETPLACE_LINK_ENABLED==='true';
  const blueback=approved?candidate:null;
  return {mode:'NAVIGATION_ONLY',balanceSharing:false,walletSharing:false,liveTransfers:false,
    venues:[
      {name:'The Nucleus',href:'/marketplace/',status:'AFROLEDGER_MARKETPLACE',label:'Open the Nucleus marketplace'},
      {name:'Blueback Marketplace',href:blueback,status:blueback?'PAPER_PREVIEW_LINK_CONFIGURED':candidate?'PENDING_APPROVAL':'PENDING_DOMAIN',label:'Open independent Blueback marketplace'},
      {name:'Mandingo Foundry',href:'https://mandingofoundry.com/studio.html',status:'CREATOR_STUDIO',label:'Open Foundry Studio'}
    ]};
}
export function linkedMarketplaces(req,env){
  const u=new URL(req.url);
  if(req.method!=='GET'||!['/connected-marketplaces','/api/connected-marketplaces'].includes(u.pathname))return null;
  const d=marketplaceDirectory(env),headers={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  if(u.pathname==='/api/connected-marketplaces')return Response.json(d,{headers});
  const desc=['AfroLedger’s own marketplace for merchants, deeds, goods, services and creator assets. AFK/GDK test tokens have no cash value.','Independent USDC-denominated trading and commerce rehearsal. No real crypto deposits, conversion or withdrawals.','Creator tools for preparing NFT and digital-asset metadata. No ownership certification or automatic asset transfer.'];
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connected marketplaces | The Nucleus</title><style>body{margin:0;background:#f7ecd4;color:#23190e;font:1rem/1.6 system-ui,sans-serif}main{max-width:840px;margin:auto;padding:2rem 1.25rem}h1,h2{font-family:Georgia,serif;line-height:1.2}article{background:#fff9ec;border:1px solid #bc9b62;border-radius:8px;padding:1.2rem;margin:1rem 0}a{color:#55370b;font-weight:700;text-decoration:underline;text-underline-offset:.2em}a:focus-visible{outline:3px solid #805000;outline-offset:4px}.status{font-weight:700;color:#684518}</style></head><body><main><a href="/">The Nucleus home</a><h1>Connected marketplaces</h1><p>Explore each independent service. No account information, AFK, GDK, USDC, casino balances or wallet credentials are shared by these links.</p>'+d.venues.map((v,i)=>'<article><h2>'+esc(v.name)+'</h2><p>'+esc(desc[i])+'</p>'+(v.href?'<a href="'+esc(v.href)+'"'+(i===0?'':' target="_blank" rel="noopener noreferrer"')+'>'+esc(v.label)+'</a>':'<p class="status">Awaiting approved marketplace URL, Azure staging, and explicit launch authorization.</p>')+'</article>').join('')+'</main></body></html>',{headers:{...headers,'content-type':'text/html;charset=utf-8'}});
}
