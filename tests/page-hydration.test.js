import test from 'node:test';
import assert from 'node:assert/strict';
import {readHydrationJson} from '../public/assets/page-hydration.js';
globalThis.location={origin:'https://fixture.test'};
test('hydration uses bounded same-origin credentialed GET, preserves binding and retries transient failures once',async()=>{
 const calls=[];const input='/api/public/pages?slug=home&preview=1&binding=abc&pageId=xyz';
 const result=await readHydrationJson(input,{delay:async()=>{},fetchImpl:async(url,options)=>{
  calls.push([url,options]);return calls.length===1?new Response(null,{status:503}):Response.json({ok:true});
 }});
 assert.deepEqual(result,{status:200,payload:{ok:true}});
 assert.equal(calls.length,2);
 for(const [url,opts] of calls){assert.equal(url,input);assert.equal(opts.credentials,'same-origin');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.ok(opts.signal instanceof AbortSignal)}
});
test('auth, notfound, conflict, malformed JSON, external URL: never retry',async()=>{
 for(const status of [400,401,403,404,409]){let calls=0;assert.deepEqual(await readHydrationJson('/api/public/pages',{fetchImpl:async()=>{calls++;return new Response(null,{status})}}),{status,payload:null});assert.equal(calls,1)}
 let calls=0;
 await assert.rejects(readHydrationJson('/api/public/pages',{fetchImpl:async()=>{calls++;return new Response('invalid json')}}),SyntaxError);
 assert.equal(calls,1);
 await assert.rejects(readHydrationJson('https://outside.test/api/public/pages',{fetchImpl:async()=>{calls++;return Response.json({})}}));
 assert.equal(calls,1);
});
test('network and stalled response bodies time out at most twice; rate limit respects Retry-After',async()=>{
 let calls=0;
 await assert.rejects(readHydrationJson('/api/public/presentation',{timeoutMs:10,delay:async()=>{},fetchImpl:async(url,{signal})=>{
  calls++;return {ok:true,status:200,json:()=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))};
 }}),/aborted/i);assert.equal(calls,2);
 calls=0;
 assert.deepEqual(await readHydrationJson('/api/public/pages',{delay:async()=>{},fetchImpl:async()=>{calls++;return new Response(null,{status:429,headers:{'Retry-After':'60'}})}}),{status:429,payload:null});assert.equal(calls,1);
 calls=0;
 assert.deepEqual(await readHydrationJson('/api/public/pages',{delay:async()=>{},fetchImpl:async()=>{calls++;return new Response(null,{status:429})}}),{status:429,payload:null});assert.equal(calls,2);
});
