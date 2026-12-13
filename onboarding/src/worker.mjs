import { getAddress, verifyMessage, Interface } from 'ethers';
import { html, js } from './page.mjs';
import {research} from './research.mjs';
import {researchHtml,researchJs} from './research-page.mjs';
const PREFIX='/join-ledger';
const HEADERS={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const response=(body,status=200,headers={})=>Response.json(body,{status,headers:{...HEADERS,...headers}});
const now=()=>Math.floor(Date.now()/1000);
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const cookie=t=>'__Host-afroledger_session='+t+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400';
const expired='__Host-afroledger_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
const walletOf=w=>{try{const a=getAddress(w);return /^0x0{40}$/i.test(a)?null:a.toLowerCase()}catch{return null}};
const stmt=(e,q,...p)=>e.DB.prepare(q).bind(...p);
const areas=['compute','agents','intelligence','enterprise','service','education'];
const symbols=['AFK','GDK'];
const topics=['wallet','membership','enterprise','compute','service'];
const consent='2026-12-13-v1';
const abi=new Interface(['function valid(bytes32 id, bytes32 root) view returns (bool)']);
function message(origin,wallet,id,action,issued,expires){
 return ['AfroLedger account '+action,origin,'Wallet: '+wallet,'Chain ID: 84532','Nonce: '+id,'Issued: '+new Date(issued*1000).toISOString(),'Expires: '+new Date(expires*1000).toISOString(),'This signature only proves control of your wallet. It does not transfer funds, approve spending, or establish eligibility.'].join('\n');
}
async function session(req,e){
 const token=(req.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-afroledger_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!token)return null;
 return stmt(e,'SELECT m.id,m.wallet,m.chain_id,m.display_name,m.status,s.digest FROM sessions s JOIN members m ON m.id=s.member_id WHERE s.digest=? AND s.expires_at>? AND m.status=?',await digest(token),now(),'registered').first();
}
async function input(req){
 if(!(req.headers.get('content-type')||'').startsWith('application/json'))throw new Error('invalid input');
 const reader=req.body?.getReader();if(!reader)throw new Error('invalid input');
 let size=0;const parts=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();throw new Error('invalid input')}parts.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length}
 const data=JSON.parse(new TextDecoder().decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('invalid input');return data;
}
async function challenge(b,e){
 const wallet=walletOf(b.wallet);if(!wallet||!['register','login'].includes(b.action))return response({error:'Choose an Ethereum wallet and action.'},400);
 const id=random(),issued=now(),expires=issued+300,msg=message(e.PUBLIC_ORIGIN,wallet,id,b.action,issued,expires);
 await stmt(e,'INSERT INTO challenges(id,wallet,action,message,expires_at) VALUES(?,?,?,?,?)',id,wallet,b.action,msg,expires).run();
 return response({id,message:msg,expires});
}
async function verify(b,e){
 if(typeof b.id!=='string'||!/^[a-f0-9]{64}$/.test(b.id)||typeof b.signature!=='string'||!/^0x[0-9a-fA-F]{128,130}$/.test(b.signature))return response({error:'Invalid signature or challenge.'},400);
 const c=await stmt(e,'SELECT * FROM challenges WHERE id=? AND claim IS NULL AND expires_at>?',b.id,now()).first();
 if(!c)return response({error:'Challenge expired or already used.'},409);
 let recovered;try{recovered=walletOf(verifyMessage(c.message,b.signature))}catch{return response({error:'Wallet signature could not be verified.'},401)}
 if(recovered!==c.wallet)return response({error:'Signature does not match wallet.'},401);
 const register=c.action==='register';
 const chosen=Array.isArray(b.programs)?[...new Set(b.programs)]:[];
 const interests=Array.isArray(b.areas)?[...new Set(b.areas)]:[];
 const name=typeof b.name==='string'?b.name.trim():'', email=typeof b.email==='string'?b.email.trim():'';
 if(register&&(!chosen.length||chosen.some(x=>!symbols.includes(x))||interests.some(x=>!areas.includes(x))||b.consent!==true||name.length>100||email.length>254||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))))return response({error:'Select a program, review consent and check optional contact details.'},400);
 const claim=random(),id=crypto.randomUUID(),token=random(),hash=await digest(token),time=now();
 const sql=[stmt(e,'UPDATE challenges SET claim=? WHERE id=? AND claim IS NULL AND expires_at>?',claim,c.id,time)];
 if(register){
  sql.push(stmt(e,'INSERT INTO members(id,wallet,chain_id,created_at,consent_version,display_name,contact_email) SELECT ?,wallet,84532,?,?,?,? FROM challenges WHERE id=? AND claim=? ON CONFLICT(wallet) DO NOTHING',id,time,consent,name,email,c.id,claim));
  for(const s of chosen)sql.push(stmt(e,'INSERT INTO memberships(member_id,symbol) SELECT id,? FROM members WHERE id=?',s,id));
  for(const a of interests)sql.push(stmt(e,'INSERT INTO participation(member_id,area,created_at) SELECT id,?,? FROM members WHERE id=?',a,time,id));
 }
 sql.push(stmt(e,'INSERT INTO sessions(digest,member_id,expires_at) SELECT ?,m.id,? FROM members m JOIN challenges c ON c.wallet=m.wallet WHERE c.id=? AND c.claim=? AND m.status=?',hash,time+86400,c.id,claim,'registered'));
 const result=await e.DB.batch(sql);
 if(result[0].meta.changes!==1)return response({error:'Challenge already used.'},409);
 if(result.at(-1).meta.changes!==1)return response({error:'No active membership. Register first or contact support.'},403);
 return response({ok:true,existing:register&&result[1].meta.changes===0},200,{'set-cookie':cookie(token)});
}
async function checkAttestation(e,a){
 if(!e.BASE_RPC_URL||!walletOf(e.MEMBERSHIP_REGISTRY)||a.registry.toLowerCase()!==e.MEMBERSHIP_REGISTRY.toLowerCase()||a.chain_id!==84532)return 'not_configured';
 const rpc=async(method,params)=>{const r=await fetch(e.BASE_RPC_URL,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error();const j=await r.json();if(j.error||j.id!==1||typeof j.result!=='string')throw Error();return j.result};
 try{if(BigInt(await rpc('eth_chainId',[]))!==84532n)return 'unavailable';const data=abi.encodeFunctionData('valid',[a.decision_id,a.root]);return abi.decodeFunctionResult('valid',await rpc('eth_call',[{to:a.registry,data},'latest']))[0]?'valid':'invalid'}catch{return 'unavailable'}
}
async function profile(req,e){
 const m=await session(req,e);if(!m)return response({error:'Sign in with your wallet.'},401);
 const [p,a,i]=await Promise.all([stmt(e,'SELECT symbol,status FROM memberships WHERE member_id=? ORDER BY symbol',m.id).all(),stmt(e,'SELECT symbol,decision_id,root,chain_id,registry,tx_hash FROM attestations WHERE member_id=?',m.id).all(),stmt(e,'SELECT area FROM participation WHERE member_id=?',m.id).all()]);
 const checks=await Promise.all(a.results.map(async x=>({symbol:x.symbol,chainStatus:await checkAttestation(e,x)})));
 return response({id:m.id,wallet:m.wallet,chainId:m.chain_id,name:m.display_name,programs:p.results,interests:i.results,attestations:checks});
}
export default {
 async fetch(req,e){
  const u=new URL(req.url),path=u.pathname;
  if(u.origin!==e.PUBLIC_ORIGIN)return response({error:'Use the official AfroLedger domain.'},421);
  if(req.method==='GET'&&path==='/')return Response.redirect(e.PUBLIC_ORIGIN+PREFIX,302);
  if(req.method==='GET'&&(path===PREFIX||path===PREFIX+'/'))return new Response(html,{headers:{...HEADERS,'content-type':'text/html; charset=utf-8'}});
  if(req.method==='GET'&&path===PREFIX+'/app.js')return new Response(js,{headers:{...HEADERS,'content-type':'text/javascript; charset=utf-8'}});
  if(req.method==='GET'&&path===PREFIX+'/research')return new Response(researchHtml,{headers:{...HEADERS,'content-type':'text/html; charset=utf-8'}});
  if(req.method==='GET'&&path===PREFIX+'/research.js')return new Response(researchJs,{headers:{...HEADERS,'content-type':'text/javascript; charset=utf-8'}});
  if(!path.startsWith(PREFIX+'/api/'))return response({error:'Not found.'},404);
  if(!e.DB||!e.LIMITER)return response({error:'Membership service not configured.'},503);
  try{
   if(req.method==='GET'&&path===PREFIX+'/api/profile')return await profile(req,e);
   if(req.method==='GET'&&path===PREFIX+'/api/protocols')return response((await stmt(e,'SELECT symbol,name,role,status FROM protocol_catalog ORDER BY symbol').all()).results);
   if(req.method!=='POST')return response({error:'Method not allowed.'},405);
   if(req.headers.get('origin')!==e.PUBLIC_ORIGIN)return response({error:'Invalid origin.'},403);
   const ip=req.headers.get('cf-connecting-ip')||'unknown';if(!(await e.LIMITER.limit({key:ip})).success)return response({error:'Please retry in a minute.'},429);
   const b=await input(req);
   if(path===PREFIX+'/api/challenge')return await challenge(b,e);
   if(path===PREFIX+'/api/verify')return await verify(b,e);
   const m=await session(req,e);if(!m)return response({error:'Sign in first.'},401);
   if(path.startsWith(PREFIX+'/api/research/'))return await research(path.slice((PREFIX+'/api/research/').length),b,e,m,response);
   if(path===PREFIX+'/api/logout'){await stmt(e,'DELETE FROM sessions WHERE digest=?',m.digest).run();return response({ok:true},200,{'set-cookie':expired})}
   if(path===PREFIX+'/api/support'&&topics.includes(b.topic)){const id=crypto.randomUUID();await stmt(e,'INSERT INTO support_requests(id,member_id,topic,created_at) VALUES(?,?,?,?)',id,m.id,b.topic,now()).run();return response({ok:true,id},201)}
   return response({error:'Not found or invalid request.'},404);
  }catch(err){if(err instanceof SyntaxError||err.message==='invalid input')return response({error:'Invalid request.'},400);console.error('onboarding request failed');return response({error:'Membership service unavailable.'},503)}
 },
 async scheduled(_event,e){await e.DB.batch([stmt(e,'DELETE FROM challenges WHERE expires_at<=?',now()),stmt(e,'DELETE FROM sessions WHERE expires_at<=?',now())])}
};
export {message,walletOf};
