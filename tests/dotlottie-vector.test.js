import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importDotLottieVector, DOTLOTTIE_MIME} from '../src/core/dotlottie-vector.ts';
import {parseLottieVector} from '../public/editor-v2/core/lottie-vector.js';
import {originalVectorFixture} from './helpers/lottie-vector-fixture.mjs';
import {dotLottieFixture,manifestFixture,zipFixture} from './helpers/dotlottie-vector-fixture.mjs';
const canonical=()=>Buffer.from(JSON.stringify(parseLottieVector(new TextEncoder().encode(JSON.stringify(originalVectorFixture())))));
const cpos=b=>b.readUInt32LE(b.length-6);
const mutate=(fn)=>{const b=dotLottieFixture();fn(b,cpos(b));return b};
const vector=originalVectorFixture();
test('dotLottie v2 single local vector deflate/store and UTF-8 flags produce exactly canonical JSON',async()=>{
 for(const options of [{method:8},{method:0},{method:8,flags:0x800},{method:8,flags:2}]) assert.deepEqual(Buffer.from(await importDotLottieVector(dotLottieFixture(undefined,undefined,options))),canonical());
 assert.equal(DOTLOTTIE_MIME,'application/zip+dotlottie');
 const directory=zipFixture([['a/',Buffer.alloc(0)],['manifest.json',manifestFixture()],['a/vector.json',vector]],{method:0});assert.deepEqual(Buffer.from(await importDotLottieVector(directory)),canonical());
 const rev=zipFixture([['a/vector.json',vector],['manifest.json',manifestFixture()]]);assert.deepEqual(Buffer.from(await importDotLottieVector(rev)),canonical());
});
test('unsupported content and manifests fail closed',async()=>{
 const cases=[dotLottieFixture({...manifestFixture(),version:'1'}),dotLottieFixture({...manifestFixture(),version:2}),dotLottieFixture({...manifestFixture(),animations:[{id:'vector'},{id:'other'}]}),dotLottieFixture({...manifestFixture(),animations:[{id:'../vector'}]}),dotLottieFixture({...manifestFixture(),stateMachines:[{id:'machine'}]}),dotLottieFixture({...manifestFixture(),themes:[{id:'theme'}]}),dotLottieFixture({...manifestFixture(),initial:{stateMachine:'machine'}}),dotLottieFixture({...manifestFixture(),initial:{animation:'different'}}),dotLottieFixture({...manifestFixture(),animations:[{id:'vector',background:0}]}),dotLottieFixture({...manifestFixture(),unknown:true}),dotLottieFixture(manifestFixture(),{...vector,assets:[{p:'https://example.invalid/x'}]}),dotLottieFixture(manifestFixture(),{...vector,layers:[{...vector.layers[0],ty:2}]}),zipFixture([['manifest.json',manifestFixture()],['a/../vector.json',vector]]),zipFixture([['manifest.json',manifestFixture()],['manifest.json',manifestFixture()]]),zipFixture([['manifest.json',manifestFixture()],['a/vector.json',vector],['i/evil.png',Buffer.from('x')]]),zipFixture([['manifest.json',manifestFixture()],['a/different.json',vector]]),dotLottieFixture({...manifestFixture(),generator:'a'.repeat(5000)}),dotLottieFixture(manifestFixture(),Buffer.alloc(98305,65))];
 for(const item of cases)await assert.rejects(importDotLottieVector(item));
});
test('inconsistent sizes, CRC, offsets, flags, extra data, special types and truncation fail closed',async()=>{
 const damaged=[Buffer.alloc(12),Buffer.concat([dotLottieFixture(),Buffer.from([0])]),dotLottieFixture().subarray(1),dotLottieFixture(undefined,undefined,{flags:1}),dotLottieFixture(undefined,undefined,{flags:8}),mutate((b,c)=>b.writeUInt16LE(45,c+6)),mutate((b,c)=>b.writeUInt16LE(1,c+30)),mutate((b,c)=>b.writeUInt16LE(1,c+32)),mutate((b,c)=>b.writeUInt32LE(0xa0000000,c+38)),mutate((b,c)=>b.writeUInt32LE(1,c+42)),mutate((b,c)=>b.writeUInt32LE(0,c+16)),mutate((b,c)=>{b.writeUInt32LE(0,c+16);b.writeUInt32LE(0,14)}),mutate((b,c)=>{b.writeUInt32LE(1,c+24);b.writeUInt32LE(1,22)}),mutate((b,c)=>{b.writeUInt32LE(4096,c+24);b.writeUInt32LE(4096,22)}),mutate((b,c)=>b.writeUInt32LE(0xffffffff,c+20)),mutate((b,c)=>{b[30]^=1}),mutate((b,c)=>b.writeUInt16LE(1,b.length-18))];
 for(const item of damaged)await assert.rejects(importDotLottieVector(item));
});

test('native Workerd DecompressionStream imports valid raw-deflate and rejects oversized and malformed input',async t=>{
 const {build}=await import('esbuild');const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
 const script=(await build({stdin:{contents:`import {importDotLottieVector} from './src/core/dotlottie-vector.ts';export default{async fetch(request){try{return new Response(await importDotLottieVector(new Uint8Array(await request.arrayBuffer())),{headers:{'content-type':'application/json'}})}catch{return new Response('invalid',{status:415})}}}`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false})).outputFiles[0].text;
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script,compatibilityDate:'2026-09-08'}));t.after(()=>mf.dispose());
 const call=body=>mf.dispatchFetch('https://fixture.invalid/',{method:'POST',body});
 const response=await call(dotLottieFixture());assert.equal(response.status,200,await response.clone().text());assert.deepEqual(Buffer.from(await response.arrayBuffer()),canonical());
 const bomb=dotLottieFixture(manifestFixture(),Buffer.alloc(500000,65));const dir=cpos(bomb),second=dir+46+bomb.readUInt16LE(dir+28),offset=bomb.readUInt32LE(second+42);bomb.writeUInt32LE(1024,offset+22);bomb.writeUInt32LE(1024,second+24);
 for(const damaged of [bomb,dotLottieFixture(undefined,undefined,{flags:8}),mutate((b,c)=>{b.writeUInt32LE(0,c+16);b.writeUInt32LE(0,14)})])assert.equal((await call(damaged)).status,415);
});
