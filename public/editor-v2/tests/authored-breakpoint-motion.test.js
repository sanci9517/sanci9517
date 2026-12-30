import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authoredBreakpointId,compileAuthoredBreakpointRegistry} from '../core/authored-breakpoint-registry.js';
import {defaultMotionKeyframes,defaultClickMotionKeyframes,validateMotionKeyframes,validatePageMotionKeyframes,resolveMotionKeyframes,patchMotionKeyframes,validatePageMotionChains,resolvePageMotionChain,patchPageMotionChain,remapPageMotionChains,MOTION_KEYFRAME_LIMITS} from '../core/motion-keyframes.js';
const wide=authoredBreakpointId('30000000-0000-4000-8000-000000000001'),narrow=authoredBreakpointId('30000000-0000-4000-8000-000000000002');
const input={version:1,scopes:[{id:wide,label:'Wide',maxWidth:null},{id:'desktop',label:'Desktop',maxWidth:1600},{id:'tablet',label:'Tablet',maxWidth:900},{id:'mobile',label:'Mobile',maxWidth:700},{id:narrow,label:'Narrow',maxWidth:480}]};
const registry=compileAuthoredBreakpointRegistry(input);
const timeline=()=>defaultMotionKeyframes();
const node=(id='one')=>({id,type:'heading',metadata:{unrelated:'preserve',motionKeyframes:{version:1,desktop:timeline()}}});

test('canonical motion resolves custom widths along the desktop base branch with explicit null and unchanged legacy behavior',()=>{
 const n=node(),base=structuredClone(n),w=timeline();w.duration=900;mixed(n,wide,w);assert.equal(resolveMotionKeyframes(n,wide,registry).timeline.duration,900);assert.equal(resolveMotionKeyframes(n,narrow,registry).timeline.duration,600);assert.equal(resolveMotionKeyframes(n,narrow,registry).source,'desktop');assert.ok(resolveMotionKeyframes(n,narrow,registry).inherited);assert.equal(resolveMotionKeyframes(n,'mobile',registry).source,'desktop');
 // Without registry even a known-looking custom scope is invalid; old callers
 // never accidentally render a partially integrated authored override.
 assert.equal(resolveMotionKeyframes(n,'desktop').timeline,null);assert.throws(()=>validateMotionKeyframes(n));assert.equal(resolveMotionKeyframes(base,'mobile').timeline.duration,600);
 mixed(n,narrow,null);assert.deepEqual(resolveMotionKeyframes(n,narrow,registry),{timeline:null,source:narrow,inherited:false});assert.equal(resolveMotionKeyframes(n,'mobile',registry).timeline.duration,600);mixed(n,narrow,undefined);assert.equal(resolveMotionKeyframes(n,narrow,registry).source,'desktop');assert.equal(n.metadata.unrelated,'preserve');
 const bad={...input,ids:[wide,'desktop']};assert.equal(resolveMotionKeyframes(n,wide,bad).timeline,null);assert.throws(()=>patchMotionKeyframes(n,wide,timeline(),bad));
 function mixed(n,id,value){n.metadata=patchMotionKeyframes(n,id,value,registry);}
});

test('custom scoped motion validates exact typed target/trigger and unknown scopes fail closed rather than silently discarding data',()=>{
 const n=node();assert.throws(()=>patchMotionKeyframes(n,narrow,defaultClickMotionKeyframes(),registry));const invalid={...n,metadata:{...n.metadata,motionKeyframes:{...n.metadata.motionKeyframes,foreign:timeline()}}};
 assert.throws(()=>validateMotionKeyframes(invalid,registry));assert.equal(resolveMotionKeyframes(invalid,narrow,registry).timeline,null);const before=JSON.stringify(invalid);assert.throws(()=>patchMotionKeyframes(invalid,narrow,timeline(),registry));assert.equal(JSON.stringify(invalid),before);
 const tooMany={nodes:Object.fromEntries(Array.from({length:MOTION_KEYFRAME_LIMITS.maxNodes+1},(_,i)=>{const n=node('n'+i);n.metadata.motionKeyframes={version:1,[narrow]:timeline()};return [n.id,n];}))};assert.throws(()=>validatePageMotionKeyframes(tooMany,registry));assert.throws(()=>validateMotionKeyframes({...node(),type:'root'},registry));
});

test('causal chains are exact explicit custom scope, remapped only via existing typed copy contract, no implicit chain inheritance',()=>{
 const a=node('a'),b=node('b'),page={nodes:{a,b},metadata:{unrelated:'yes'}};
 page.metadata=patchPageMotionChain(page,'desktop',['a','b'],registry);assert.deepEqual(resolvePageMotionChain(page,narrow,registry),{ids:[],valid:true});assert.deepEqual(resolvePageMotionChain(page,'desktop',registry),{ids:['a','b'],valid:true});
 page.metadata=patchPageMotionChain(page,narrow,['a','b'],registry);assert.deepEqual(resolvePageMotionChain(page,narrow,registry),{ids:['a','b'],valid:true});assert.equal(page.metadata.unrelated,'yes');assert.throws(()=>validatePageMotionChains(page),'legacy caller cannot admit new custom chain');
 assert.deepEqual(remapPageMotionChains(page,new Map([['a','a2'],['b','b2']]),registry),{version:1,desktop:['a2','b2'],[narrow]:['a2','b2']});assert.throws(()=>remapPageMotionChains(page,new Map([['a','a2']]),registry));
 a.metadata=patchMotionKeyframes(a,narrow,null,registry);assert.throws(()=>validatePageMotionChains(page,registry));assert.deepEqual(resolvePageMotionChain(page,narrow,registry),{ids:[],valid:false});
 // Even a removal cannot discard a malformed foreign scope; repair requires
 // a separately reviewed explicit registry migration, not side effects.
 page.metadata.motionChains.foreign=['a','b'];assert.throws(()=>patchPageMotionChain(page,narrow,null,registry));assert.ok(page.metadata.motionChains.foreign);
});
