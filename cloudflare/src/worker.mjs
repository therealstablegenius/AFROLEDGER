const ARTIFACTS = new Map([
  ['/artifacts/release.json', ['release.json','application/json; charset=utf-8']],
  ['/artifacts/roadmap.md', ['roadmap.md','text/markdown; charset=utf-8']]
]);
const HEADERS = {
  'cache-control':'no-store', 'x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer', 'content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
};
const json=(body,status=200)=>Response.json(body,{status,headers:HEADERS});
const address=/^0x[0-9a-fA-F]{40}$/;
const zero=/^0x0{40}$/;
const SUPPLY_TTL_SECONDS = 45;
const SUPPLY_SELECTOR = '0x18160ddd'; // ERC-20 totalSupply()
const uint256=/^0x[0-9a-fA-F]{64}$/;

class SupplyError extends Error {
  constructor(code) {
    super(code);
    this.code=code;
  }
}

function logFailure(operation, code) {
  console.error(JSON.stringify({level:'error',service:'afroledger-koin-preview',operation,code}));
}

async function rpc(env,method,params) {
  const response=await fetch(env.BASE_RPC_URL,{
    method:'POST',redirect:'error',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),
    signal:AbortSignal.timeout(7000)
  });
  if(!response.ok) throw new SupplyError('rpc_http');
  const data=await response.json();
  if(data.error||data.id!==1||typeof data.result!=='string') throw new SupplyError('rpc_invalid_response');
  return data.result;
}

async function supplyCacheKey(request, env, entries) {
  const config = JSON.stringify([env.NETWORK_CHAIN_ID, env.BASE_RPC_URL, entries]);
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(config));
  const fingerprint = Array.from(new Uint8Array(bytes), value=>value.toString(16).padStart(2,'0')).join('');
  return new Request(new URL('/api/supply',request.url).href+'?cache-v1='+fingerprint);
}

function supplyResponse(body, checkedAt, cacheStatus) {
  return new Response(body,{headers:{...HEADERS,'content-type':'application/json; charset=utf-8',
    'age':String(Math.max(0,Math.floor((Date.now()-checkedAt)/1000))),
    'x-supply-cache':cacheStatus,'x-supply-checked-at':new Date(checkedAt).toISOString()}});
}

async function supply(request,env,ctx) {
  const addresses={AFK:env.AFK_ADDRESS||'',GDK:env.GDK_ADDRESS||''};
  const entries=Object.entries(addresses).filter(([,value])=>value!=='');
  if(!entries.length||!env.BASE_RPC_URL) return json({status:'awaiting-testnet-configuration',chainId:84532});
  try {
    if(env.NETWORK_CHAIN_ID!=='84532'||entries.some(([,value])=>!address.test(value)||zero.test(value))) {
      throw new SupplyError('invalid_configuration');
    }
    const cache = globalThis.caches?.default;
    let key;
    if(cache){
      try {
        key=await supplyCacheKey(request,env,entries);
        const cached=await cache.match(key);
        const checkedAt=Number(cached?.headers.get('x-supply-checked-at-ms'));
        if(checkedAt>0&&Date.now()-checkedAt>=0&&Date.now()-checkedAt<SUPPLY_TTL_SECONDS*1000) {
          return supplyResponse(cached.body,checkedAt,'HIT');
        }
      }catch{logFailure('supply.cache_read','cache_read_failed');}
    }
    if(BigInt(await rpc(env,'eth_chainId',[]))!==84532n) throw new SupplyError('wrong_chain');
    const coins=await Promise.all(entries.map(async ([symbol,token])=>{
      const result=await rpc(env,'eth_call',[{to:token,data:SUPPLY_SELECTOR},'latest']);
      if(!uint256.test(result)) throw new SupplyError('rpc_invalid_supply');
      return {symbol,address:token,totalSupplyBaseUnits:BigInt(result).toString()};
    }));
    const checkedAt=Date.now();
    const body=JSON.stringify({status:'reported-by-rpc',chainId:84532,coins});
    if(cache&&key){
      const write=cache.put(key,new Response(body,{headers:{
        'cache-control':'public, max-age='+SUPPLY_TTL_SECONDS,
        'content-type':'application/json',
        'x-supply-checked-at-ms':String(checkedAt)
      }})).catch(()=>logFailure('supply.cache_write','cache_write_failed'));
      if(ctx?.waitUntil) ctx.waitUntil(write);
      else await write;
    }
    return supplyResponse(body,checkedAt,cache&&key?'MISS':'BYPASS');
  } catch(error) {
    logFailure('supply',error instanceof SupplyError?error.code:'rpc_request_failed');
    return json({error:'Supply is unavailable. Verify testnet configuration.'},503);
  }
}

export default {
  async fetch(request,env,ctx) {
    if(request.method!=='GET') return new Response(null,{status:405,headers:{...HEADERS,allow:'GET'}});
    const path=new URL(request.url).pathname;
    if(path==='/') return json({
      project:'AfroLedger Koin pilot',network:'Base Sepolia',stage:'development',
      links:{release:'/artifacts/release.json',roadmap:'/artifacts/roadmap.md',supply:'/api/supply',health:'/health'}
    });
    if(path==='/api/supply') return supply(request,env,ctx);
    if(path==='/health'){
      try {
        const [release,roadmap]=await Promise.all([
          env.KOIN_ARTIFACTS.head('release.json'),env.KOIN_ARTIFACTS.head('roadmap.md')
        ]);
        return json({worker:'ok',bucket:'connected',
          releaseArtifact:release?'present':'missing',roadmapArtifact:roadmap?'present':'missing'});
      } catch {
        logFailure('health','bucket_unavailable');
        return json({worker:'ok',bucket:'unavailable',releaseArtifact:'unknown',roadmapArtifact:'unknown'},503);
      }
    }
    const artifact=ARTIFACTS.get(path);
    if(!artifact) return json({error:'Not found.'},404);
    try {
      const [key,type]=artifact;
      const object=await env.KOIN_ARTIFACTS.get(key);
      if(!object) return json({error:'Artifact has not been uploaded.'},404);
      return new Response(object.body,{headers:{...HEADERS,'content-type':type,
        'content-disposition':'attachment; filename="'+key+'"'}});
    } catch {
      logFailure('artifact','bucket_read_failed');
      return json({error:'Artifact storage is unavailable.'},503);
    }
  }
};
