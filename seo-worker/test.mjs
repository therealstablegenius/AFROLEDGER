import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.mjs';
const base='https://afroledger.org';
test('public restoration page renders HTML with canonical and calculators',async()=>{
 const r=await worker.fetch(new Request(base+'/economic-restoration'));
 assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);assert.equal(r.headers.get('x-robots-tag'),'index, follow');
 const body=await r.text();assert.match(body,/rel="canonical" href="https:\/\/afroledger\.org\/economic-restoration"/);assert.match(body,/wealth-result/);assert.match(body,/14\.3/);
});
test('sitemap serves canonical URL as XML',async()=>{
 const r=await worker.fetch(new Request(base+'/sitemap-economic-restoration.xml'));assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/application\/xml/);assert.match(await r.text(),/<loc>https:\/\/afroledger\.org\/economic-restoration<\/loc>/);
});
test('redirect, HEAD, unrelated path, and preview indexing',async()=>{
 const redirect=await worker.fetch(new Request(base+'/economic-restoration/'));assert.equal(redirect.status,301);assert.equal(redirect.headers.get('location'),base+'/economic-restoration');
 const head=await worker.fetch(new Request(base+'/economic-restoration',{method:'HEAD'}));assert.equal(head.status,200);assert.equal(await head.text(),'');
 const unrelated=await worker.fetch(new Request(base+'/signin-with-chatgpt'));assert.equal(unrelated.status,404);
 const post=await worker.fetch(new Request(base+'/economic-restoration',{method:'POST'}));assert.equal(post.status,405);
 const preview=await worker.fetch(new Request('https://example.workers.dev/economic-restoration'));assert.equal(preview.headers.get('x-robots-tag'),'noindex, follow');
});
