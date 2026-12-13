import {surveys,version,consentVersion} from './research-catalog.mjs';
const q=(e,s,...p)=>e.RESEARCH_DB.prepare(s).bind(...p);
const now=()=>Math.floor(Date.now()/1000);
const isAdmin=(e,m)=>typeof e.RESEARCH_ADMIN_WALLETS==='string'&&e.RESEARCH_ADMIN_WALLETS.split(',').map(x=>x.trim().toLowerCase()).includes(m.wallet.toLowerCase());
const enc=new TextEncoder();
async function subject(e,id){
 if(typeof e.RESEARCH_HMAC_KEY!=='string'||e.RESEARCH_HMAC_KEY.length<32)throw Error('research not configured');
 const k=await crypto.subtle.importKey('raw',enc.encode(e.RESEARCH_HMAC_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode('research-v1:'+id))),x=>x.toString(16).padStart(2,'0')).join('');
}
export function validated(id,a){
 const s=Object.hasOwn(surveys,id)?surveys[id]:null;
 if(!s||!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==s.items.length)return null;
 const clean={};
 for(const [key,,opts] of s.items){if(!Object.hasOwn(a,key)||!Number.isInteger(a[key])||a[key]<0||a[key]>=opts.length)return null;clean[key]=a[key]}
 return clean;
}
// Fixed one-dimensional distributions only. Suppress entire question if any observed category is small.
export function summarize(id,rows,min=20){
 const s=surveys[id];if(rows.length<min)return null;
 return s.items.map(([key,label,options])=>{
  const counts=options.map(()=>0);
  for(const row of rows)counts[row[key]]++;
  if(counts.some(n=>n>0&&n<min))return {key,label,status:'suppressed'};
  return {key,label,status:'released',categories:options.map((option,i)=>({option,count:counts[i]}))};
 });
}
export async function research(path,b,e,m,response){
 if(!e.RESEARCH_DB||!e.RESEARCH_HMAC_KEY||e.RESEARCH_ENABLED!=='true')return response({error:'Research pilot not enabled.'},503);
 const pid=await subject(e,m.id),admin=isAdmin(e,m);
 if(path==='catalog'){
  const rows=await q(e,'SELECT study FROM research_responses WHERE subject=? AND version=?',pid,version).all();
  const h=await q(e,'SELECT answers FROM research_responses WHERE subject=? AND study=? AND version=?',pid,'heritage',version).first();
  const a=h?JSON.parse(h.answers):null;
  return response({version,consentVersion,surveys,completed:rows.results.map(r=>r.study),eligible:!!a&&a.descent===0&&a.identity===0&&a.region!==4&&a.region!==5,admin});
 }
 if(path==='submit'){
  if(b.version!==version||b.consentVersion!==consentVersion||b.adult!==true||b.consent!==true||b.commercialConsent!==true||typeof b.study!=='string')return response({error:'Adult participation and separate research/commercial consent required.'},400);
  const a=validated(b.study,b.answers);if(!a)return response({error:'Invalid survey response.'},400);
  if(b.study!=='heritage'){
   const h=await q(e,'SELECT answers FROM research_responses WHERE subject=? AND study=? AND version=?',pid,'heritage',version).first();
   const v=h?JSON.parse(h.answers):null;
   if(!v||v.descent!==0||v.identity!==0||v.region===4||v.region===5)return response({error:'This research panel uses self-reported FBA lineage and U.S. residency. Membership is unaffected.'},403);
  }
  // No overwrite or duplicate response. No names, emails, wallets, free text or raw IDs in research DB.
  const insert=await q(e,'INSERT INTO research_responses(subject,study,version,consent_version,answers,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(subject,study,version) DO NOTHING',pid,b.study,version,consentVersion,JSON.stringify(a),now()).run();
  return insert.meta.changes===1?response({ok:true}):response({error:'Already submitted for this wave.'},409);
 }
 if(path==='withdraw'){
  await q(e,'DELETE FROM research_responses WHERE subject=?',pid).run();
  return response({ok:true,note:'Unreleased responses removed. Previously released statistical reports cannot be recalled.'});
 }
 if(!admin)return response({error:'Administrator access required.'},403);
 if(path==='admin/list'){
  const r=await q(e,'SELECT study,version,created_at FROM research_releases WHERE version=?',version).all();
  return response({releases:r.results,minimum:20});
 }
 if(path==='admin/release'){
  if(b.confirm!==true||typeof b.study!=='string'||!Object.hasOwn(surveys,b.study))return response({error:'Select a study and confirm release.'},400);
  const old=await q(e,'SELECT payload FROM research_releases WHERE study=? AND version=?',b.study,version).first();
  if(old)return response({error:'A fixed release already exists; use download.'},409);
  const result=await q(e,'SELECT answers FROM research_responses WHERE study=? AND version=? AND consent_version=?',b.study,version,consentVersion).all();
  const rows=result.results.map(x=>validated(b.study,JSON.parse(x.answers))).filter(Boolean);
  const items=summarize(b.study,rows);
  if(!items||items.every(x=>x.status==='suppressed'))return response({error:'Insufficient publishable responses.'},409);
  const payload={study:b.study,title:surveys[b.study].title,version,consentVersion,method:'Opt-in nonprobability panel, self-reported lineage; not nationally representative. One response per wallet-linked account, not proof of one unique person. No weighting. Small-cell suppression: entire item withheld if any observed category has fewer than 20 responses. No cross-tabs or raw microdata.',releasedAt:new Date().toISOString(),items};
  const inserted=await q(e,'INSERT INTO research_releases(study,version,payload,operator,created_at) VALUES(?,?,?,?,?) ON CONFLICT(study,version) DO NOTHING',b.study,version,JSON.stringify(payload),pid,now()).run();
  if(inserted.meta.changes!==1)return response({error:'Release already exists.'},409);
  return response(payload,201);
 }
 if(path==='admin/download'){
  const r=await q(e,'SELECT payload FROM research_releases WHERE study=? AND version=?',b.study||'',version).first();
  if(!r)return response({error:'No release.'},404);
  await q(e,'INSERT INTO research_export_audit(id,study,version,operator,created_at) VALUES(?,?,?,?,?)',crypto.randomUUID(),b.study,version,pid,now()).run();
  return response(JSON.parse(r.payload));
 }
 return response({error:'Not found.'},404);
}
