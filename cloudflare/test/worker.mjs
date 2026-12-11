import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../src/worker.mjs';

const request=(path,method='GET')=>new Request('https://afroledger.example'+path,{method});
const bucket={
  head:async key=>key==='release.json'?{}:null,
  get:async key=>key==='release.json'?{body:'{"stage":"development"}'}:null
};
test('the Worker exposes only configured read-only artifacts',async()=>{
  const env={KOIN_ARTIFACTS:bucket};
  const health=await worker.fetch(request('/health'),env);
  assert.deepEqual(await health.json(),{worker:'ok',bucket:'connected',releaseArtifact:'present',roadmapArtifact:'missing'});
  const artifact=await worker.fetch(request('/artifacts/release.json'),env);
  assert.equal(artifact.headers.get('content-disposition'),'attachment; filename="release.json"');
  assert.equal((await worker.fetch(request('/artifacts/private.json'),env)).status,404);
  assert.equal((await worker.fetch(request('/artifacts/release.json','PUT'),env)).status,405);
  assert.equal((await worker.fetch(request('/health'),{})).status,503);
});
test('supply checks the chain and validates the ABI response',async(t)=>{
  const env={AFK_ADDRESS:'0x'+'1'.repeat(40),NETWORK_CHAIN_ID:'84532',BASE_RPC_URL:'https://rpc.example'};
  let chain='0x14a34';
  const encoded='0x'+(100000n*10n**18n).toString(16).padStart(64,'0');
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    const {method}=JSON.parse(init.body);
    return Response.json({id:1,result:method==='eth_chainId'?chain:encoded});
  });
  assert.equal((await (await worker.fetch(request('/api/supply'),{})).json()).status,'awaiting-testnet-configuration');
  assert.equal((await (await worker.fetch(request('/api/supply'),env)).json()).coins[0].totalSupplyBaseUnits,'100000000000000000000000');
  chain='0x2105';
  assert.equal((await worker.fetch(request('/api/supply'),env)).status,503);
});

test('supply cache expires, ignores request query, isolates configuration and skips failures',async(t)=>{
  const storage=new Map();
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'caches');
  t.after(()=>descriptor?Object.defineProperty(globalThis,'caches',descriptor):delete globalThis.caches);
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{
    async match(key){return storage.get(key.url)?.clone();},
    async put(key,value){storage.set(key.url,value.clone());}
  }}});
  let now=Date.now(), calls=0, unhealthy=false;
  t.mock.method(Date,'now',()=>now);
  t.mock.method(console,'error',()=>{});
  t.mock.method(globalThis,'fetch',async(_,init)=>{
    calls++;
    if(unhealthy) throw new Error('private-rpc-credential');
    const {method}=JSON.parse(init.body);
    return Response.json({id:1,result:method==='eth_chainId'?'0x14a34':'0x'+'0'.repeat(63)+'1'});
  });
  const env={AFK_ADDRESS:'0x'+'1'.repeat(40),NETWORK_CHAIN_ID:'84532',BASE_RPC_URL:'https://rpc.example/secret'};
  const first=await worker.fetch(request('/api/supply'),env);
  assert.equal(first.headers.get('x-supply-cache'),'MISS');
  assert.equal(first.headers.get('cache-control'),'no-store');
  assert.equal(first.headers.has('access-control-allow-origin'),false);
  assert.equal(calls,2);
  now+=14000;
  const second=await worker.fetch(request('/api/supply?unrelated=1'),env);
  assert.equal(second.headers.get('x-supply-cache'),'HIT');
  assert.equal(second.headers.get('age'),'14');
  assert.equal(calls,2);
  now+=31000;
  assert.equal((await worker.fetch(request('/api/supply'),env)).headers.get('x-supply-cache'),'MISS');
  assert.equal(calls,4);
  assert.equal((await worker.fetch(request('/api/supply'),{...env,AFK_ADDRESS:'0x'+'2'.repeat(40)})).headers.get('x-supply-cache'),'MISS');
  assert.equal(calls,6);
  unhealthy=true;
  now+=46000;
  const failure=await worker.fetch(request('/api/supply'),env);
  assert.equal(failure.status,503);
  assert.doesNotMatch(await failure.text(),/private-rpc-credential/);
  assert.equal((await worker.fetch(request('/api/supply'),env)).status,503);
  assert.equal(calls,8);
  for(const call of console.error.mock.calls) assert.doesNotMatch(call.arguments[0],/private-rpc-credential|https:\/\//);
});

test('health checks both artifacts and bucket failures log only stable codes',async(t)=>{
  const seen=[];
  const bucket={head:async key=>{seen.push(key);return {};},get:async()=>{throw new Error('private object path');}};
  t.mock.method(console,'error',()=>{});
  const response=await worker.fetch(request('/health'),{KOIN_ARTIFACTS:bucket});
  assert.deepEqual(seen.sort(),['release.json','roadmap.md']);
  assert.equal((await response.json()).roadmapArtifact,'present');
  for(const [path,env,operation] of [
    ['/artifacts/release.json',{KOIN_ARTIFACTS:bucket},'artifact'],
    ['/health',{},'health']
  ]){
    const result=await worker.fetch(request(path),env);
    assert.equal(result.status,503);
    assert.doesNotMatch(await result.text(),/private object path/);
    const record=JSON.parse(console.error.mock.calls.at(-1).arguments[0]);
    assert.equal(record.operation,operation);
    assert.deepEqual(Object.keys(record).sort(),['code','level','operation','service']);
  }
});
