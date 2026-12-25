import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLottieVector,normalizeLottieVector,LOTTIE_VECTOR_LIMITS} from '../core/lottie-vector.js';
import {originalVectorFixture} from '../../../tests/helpers/lottie-vector-fixture.mjs';
const constant=k=>({a:0,k});
const bytes=value=>new TextEncoder().encode(JSON.stringify(value));
test('bounded vector-only Lottie profile canonicalizes actual shape keyframes without losing authored values',()=>{
 const raw=originalVectorFixture(),result=parseLottieVector(bytes(raw));assert.deepEqual(result,raw);assert.deepEqual(normalizeLottieVector(result),result);assert.notEqual(result.layers,raw.layers);
 const path={ty:'sh',ks:constant({i:[[0,0],[0,0],[0,0]],o:[[0,0],[0,0],[0,0]],v:[[0,0],[12,0],[12,12]],c:true})};
 raw.layers[0].shapes.unshift(path);assert.deepEqual(parseLottieVector(bytes(raw)).layers[0].shapes[0],path);
});
test('Lottie vector rejects executable/external/unsupported and excess data before rendering',()=>{
 const rejects=[
 x=>x.layers[0].ks.p.x='alert(1)',x=>x.assets=[{u:'https://evil.invalid/',p:'x.jpg'}],x=>x.layers[0].ty=2,
 x=>x.fonts={list:[{fPath:'https://evil.invalid/font'}]},x=>x.layers[0].ln='unsafe',x=>x.layers[0].nm='<svg/onload>',
 x=>x.layers[0].shapes[1].ty='gf',x=>x.layers[0].shapes[0].s.k=[1,Infinity],x=>x.layers[0].ks.p.k[0].i.x='https:evil',
 x=>x.op=601,x=>x.w=1025,x=>x.fr=120,x=>x.layers.push(structuredClone(x.layers[0])),
 x=>x.layers[0].shapes[0].s.k=[-1,24],x=>x.layers[0].ks.p.k[1].t=0,
 x=>x.layers[0].shapes=[{ty:'sh',ks:constant({i:Array(65).fill([0,0]),o:Array(65).fill([0,0]),v:Array(65).fill([0,0]),c:true})}],
 x=>x.layers[0].shapes=Array.from({length:121},()=>structuredClone(x.layers[0].shapes[0])),
 x=>Object.defineProperty(x,'__proto__',{value:{polluted:true},enumerable:true}),
 x=>{let group=x.layers[0].shapes[0];for(let i=0;i<9;i++)group={ty:'gr',it:[group]};x.layers[0].shapes=[group]}
 ];
 for(const mutate of rejects){const x=originalVectorFixture();mutate(x);assert.throws(()=>parseLottieVector(bytes(x)),/UNSUPPORTED_LOTTIE_VECTOR/,String(mutate));}
 assert.throws(()=>parseLottieVector(new Uint8Array(LOTTIE_VECTOR_LIMITS.bytes+1)));assert.throws(()=>parseLottieVector(new Uint8Array([0xff])));assert.throws(()=>parseLottieVector(bytes({})));
});
