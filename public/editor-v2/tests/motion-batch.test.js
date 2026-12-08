import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,getPage} from '../core/schema.js';
import {createEditorState,setSelection} from '../core/state.js';
import {execute,executeBatch} from '../core/commands.js';
import {planBatchMotion} from '../core/motion-batch.js';
import {getProperty} from '../core/property-registry.js';
const preset={animationName:'sanci-entry-left',animationDuration:'600ms',animationTimingFunction:'ease-in-out',motionTrigger:'on-load',delayMode:'forward'};
function fixture(){
 const state=createEditorState(createDocument()),p=()=>getPage(state.document),root=p().rootId;
 const add=(type,parentId)=>{execute(state,{type:'element.add',payload:{type,parentId}});return state.selection.primaryId};
 const container=add('section',root),a=add('heading',container),b=add('text',container),c=add('button',container),outside=add('text',root);
 return {state,p,root,container,a,b,c,outside};
}
test('batch animation stagger follows layer order and applies one atomic mobile history step',()=>{
 const {state,p,a,b,c}=fixture();setSelection(state,[c,a,b],c);
 const before=structuredClone(state.document),prior=state.history.past.length;
 const planned=planBatchMotion(p(),state.selection,'mobile',preset);
 assert.deepEqual(planned.orderedIds,[a,b,c]);
 assert.deepEqual(planned.actions.map(action=>action.payload.patch.animationDelay),['0ms','80ms','120ms']);
 assert.deepEqual(state.document,before,'planning is read-only');
 executeBatch(state,planned.actions,{atomic:true,label:'Motion batch'});
 assert.equal(state.history.past.length,prior+1);assert.equal(p().nodes[b].responsive.mobile.animationDelay,'80ms');
 assert.equal(p().nodes[a].responsive.desktop.animationName,undefined);
 assert.equal(planBatchMotion(p(),state.selection,'mobile',preset).actions.length,0);
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.equal(p().nodes[c].responsive.mobile.animationDelay,'120ms');
});
test('reverse stagger, exact timing inputs, and unchanged / zero delays are deliberate',()=>{
 const {state,p,a,b,c}=fixture();setSelection(state,[b,a,c],a);
 const plan=planBatchMotion(p(),state.selection,'desktop',{...preset,delayMode:'reverse'});
 assert.deepEqual(plan.orderedIds,[c,b,a]);assert.deepEqual(plan.actions.map(action=>action.payload.patch.animationDelay),['0ms','80ms','120ms']);
 const keep=planBatchMotion(p(),state.selection,'desktop',{...preset,delayMode:'keep'});
 assert.ok(keep.actions.every(action=>!Object.hasOwn(action.payload.patch,'animationDelay')));
 const zero=planBatchMotion(p(),state.selection,'desktop',{...preset,delayMode:'zero',motionTrigger:'in-view'});
 assert.ok(zero.actions.every(action=>action.payload.patch.animationDelay==='0ms'));
});
test('batch planner rejects malformed preset, invalid hierarchy, mixed levels, root and locks',()=>{
 const {state,p,root,container,a,b,outside}=fixture();const sel={ids:[a,b]};
 for(const settings of [{...preset,animationDuration:'900000ms'},{...preset,animationName:'evil()'},{...preset,animationTimingFunction:'url(https://evil.test)'},{...preset,motionTrigger:'in-view'},{...preset,animationName:'none'}])assert.equal(planBatchMotion(p(),sel,'mobile',settings).actions.length,0);
 assert.equal(planBatchMotion(p(),{ids:[a,outside]},'mobile',preset).actions.length,0);
 assert.equal(planBatchMotion(p(),{ids:[root,a]},'mobile',preset).actions.length,0);
 assert.equal(planBatchMotion(p(),{ids:[a,'missing']},'mobile',preset).actions.length,0);
 assert.equal(planBatchMotion(p(),sel,'invalid',preset).actions.length,0);
 assert.equal(planBatchMotion(p(),{ids:[a,a]},'mobile',preset).actions.length,0);
 execute(state,{type:'element.lock.set',payload:{nodeId:container,locked:true}});
 assert.match(planBatchMotion(p(),sel,'mobile',preset).reason,/Zárolt/);
});
test('stagger limit is exactly the finite delay library and no partial batch is produced',()=>{
 const {state,p,container,a,b,c}=fixture(),ids=[a,b,c],limit=getProperty('motion.delay').options.length;
 while(ids.length<=limit){execute(state,{type:'element.add',payload:{type:'text',parentId:container}});ids.push(state.selection.primaryId)}
 const plan=planBatchMotion(p(),{ids},'desktop',preset);
 assert.equal(plan.actions.length,0);assert.match(plan.reason,new RegExp(String(limit)));
 assert.equal(planBatchMotion(p(),{ids:ids.slice(0,limit)},'desktop',preset).actions.length,limit);
});

test('custom keyframe bulk copy is detached, bounded, ordered and a single responsive Undo/Redo step',async()=>{
 const {planBatchKeyframes}=await import('../core/motion-batch.js');
 const {defaultMotionKeyframes,resolveMotionKeyframes}=await import('../core/motion-keyframes.js');
 const {state,p,a,b,c}=fixture(),timeline=defaultMotionKeyframes();
 timeline.delay=100;timeline.frames[0].x=16;
 execute(state,{type:'motion.keyframes.set',payload:{nodeId:c,device:'desktop',value:timeline}});
 setSelection(state,[c,b,a],c);
 const before=structuredClone(state.document),past=state.history.past.length;
 const plan=planBatchKeyframes(p(),state.selection,'mobile',{mode:'copy',order:'forward',step:80});
 assert.deepEqual(plan.orderedIds,[a,b,c]);
 assert.deepEqual(plan.actions.map(action=>action.payload.value.delay),[0,80,160]);
 assert.equal(plan.actions[0].payload.value.frames[0].x,16);
 assert.notEqual(plan.actions[0].payload.value.frames,plan.actions[1].payload.value.frames);
 assert.deepEqual(state.document,before);
 executeBatch(state,plan.actions,{atomic:true,label:'Custom motion group'});
 assert.equal(state.history.past.length,past+1);
 assert.equal(p().nodes[c].metadata.motionKeyframes.desktop.delay,100);
 assert.equal(resolveMotionKeyframes(p().nodes[a],'mobile').timeline.delay,0);
 assert.equal(resolveMotionKeyframes(p().nodes[b],'mobile').timeline.delay,80);
 assert.equal(resolveMotionKeyframes(p().nodes[c],'mobile').timeline.delay,160);
 assert.equal(planBatchKeyframes(p(),state.selection,'mobile',{mode:'copy',order:'forward',step:80}).actions.length,0,'repeating a stagger does not drift');
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.equal(resolveMotionKeyframes(p().nodes[b],'mobile').timeline.delay,80);
 assert.equal(planBatchMotion(p(),state.selection,'mobile',preset).actions.length,0,'preset cannot silently override an unseen custom timeline');
 const off=planBatchKeyframes(p(),state.selection,'mobile',{mode:'off'});
 executeBatch(state,off.actions,{atomic:true});assert.ok([a,b,c].every(id=>resolveMotionKeyframes(p().nodes[id],'mobile').timeline===null));
 assert.equal(p().nodes[c].metadata.motionKeyframes.desktop.delay,100);
 const reset=planBatchKeyframes(p(),state.selection,'mobile',{mode:'inherit'});
 executeBatch(state,reset.actions,{atomic:true});assert.equal(resolveMotionKeyframes(p().nodes[c],'mobile').timeline.delay,100);
 assert.equal(resolveMotionKeyframes(p().nodes[a],'mobile').timeline,null);
 assert.equal(planBatchKeyframes(p(),state.selection,'mobile',{mode:'inherit'}).actions.length,0);
});

test('custom keyframe batch rejects missing source, locked/invalid hierarchy, incompatible stagger, excess delay and page budget atomically',async()=>{
 const {planBatchKeyframes}=await import('../core/motion-batch.js');
 const {defaultMotionKeyframes}=await import('../core/motion-keyframes.js');
 const {state,p,root,container,a,b,c,outside}=fixture();
 const sel={ids:[a,b],primaryId:a};
 assert.match(planBatchKeyframes(p(),sel,'desktop').reason,/nincs érvényes/);
 const timeline=defaultMotionKeyframes();timeline.trigger='in-view';
 execute(state,{type:'motion.keyframes.set',payload:{nodeId:a,device:'desktop',value:timeline}});
 assert.match(planBatchKeyframes(p(),sel,'desktop',{order:'forward'}).reason,/betöltéskor/);
 assert.equal(planBatchKeyframes(p(),sel,'desktop',{order:'together'}).actions.length,1);
 for(const invalid of [{mode:'bad'},null,{step:9999},{order:'evil'},{raw:'x'}])assert.equal(planBatchKeyframes(p(),sel,'desktop',invalid).actions.length,0);
 timeline.trigger='on-load';execute(state,{type:'motion.keyframes.set',payload:{nodeId:a,device:'desktop',value:timeline}});
 assert.equal(planBatchKeyframes(p(),{ids:[a,outside],primaryId:a},'desktop',{order:'forward'}).actions.length,0);
 assert.equal(planBatchKeyframes(p(),{ids:[a,root],primaryId:a},'desktop').actions.length,0);
 assert.equal(planBatchKeyframes(p(),{ids:[a,'missing'],primaryId:a},'desktop').actions.length,0);
 assert.equal(planBatchKeyframes(p(),{ids:[a,b],primaryId:c},'desktop').actions.length,0);
 const snapshot=structuredClone(p());snapshot.nodes[b].parentId='not-a-parent';
 assert.equal(planBatchKeyframes(snapshot,sel,'desktop').actions.length,0);
 execute(state,{type:'element.lock.set',payload:{nodeId:container,locked:true}});
 assert.match(planBatchKeyframes(p(),sel,'desktop').reason,/Zárolt/);
 execute(state,{type:'element.lock.set',payload:{nodeId:container,locked:false}});
 const ids=[a,b,c];while(ids.length<6){execute(state,{type:'element.add',payload:{type:'text',parentId:container}});ids.push(state.selection.primaryId)}
 assert.match(planBatchKeyframes(p(),{ids,primaryId:a},'desktop',{order:'forward',step:250}).reason,/1000 ms/);
 const newPage=structuredClone(p());
 for(let index=0;index<63;index++){const id='budget'+index;newPage.nodes[id]={...structuredClone(newPage.nodes[a]),id,parentId:root};newPage.nodes[root].children.push(id)}
 const before=structuredClone(newPage);
 assert.match(planBatchKeyframes(newPage,sel,'desktop').reason,/64/);
 assert.deepEqual(newPage,before);
});

test('scroll-progress batch copy preserves the explicit range; stagger stays unavailable',async()=>{
 const {planBatchKeyframes}=await import('../core/motion-batch.js');
 const {defaultMotionKeyframes,resolveMotionKeyframes}=await import('../core/motion-keyframes.js');
 const {state,p,a,b}=fixture(),timeline={...defaultMotionKeyframes(),trigger:'scroll-progress',scrollRange:{start:80,end:10}};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId:a,device:'desktop',value:timeline}});
 const selection={ids:[a,b],primaryId:a},before=structuredClone(state.document);
 assert.match(planBatchKeyframes(p(),selection,'desktop',{order:'forward'}).reason,/betöltéskor/);
 const together=planBatchKeyframes(p(),selection,'mobile',{order:'together'});
 assert.ok(together.actions.length>0);
 for(const action of together.actions)assert.deepEqual(action.payload.value,timeline);
 executeBatch(state,together.actions,{atomic:true});
 assert.deepEqual(resolveMotionKeyframes(p().nodes[b],'mobile').timeline,timeline);
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
});

test('viewport-replay custom Bézier copies are detached together, while time stagger is deliberately rejected',async()=>{
 const {planBatchKeyframes}=await import('../core/motion-batch.js');
 const {defaultMotionKeyframes,resolveMotionKeyframes}=await import('../core/motion-keyframes.js');
 const {state,p,a,b}=fixture(),timeline={...defaultMotionKeyframes(),trigger:'in-view-replay',easing:'custom',curve:{x1:.45,y1:0,x2:.55,y2:1}};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId:a,device:'desktop',value:timeline}});
 const selection={ids:[a,b],primaryId:a},before=structuredClone(state.document);
 assert.equal(planBatchKeyframes(p(),selection,'mobile',{order:'reverse'}).actions.length,0);
 const together=planBatchKeyframes(p(),selection,'mobile',{order:'together'});
 assert.equal(together.actions.length,2);assert.notEqual(together.actions[0].payload.value.curve,together.actions[1].payload.value.curve);
 executeBatch(state,together.actions,{atomic:true});assert.deepEqual(resolveMotionKeyframes(p().nodes[b],'mobile').timeline,timeline);
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
});

test('finite staggered on-load copies preserve detached per-segment curves and playback across responsive, undo and redo',async()=>{
 const {planBatchKeyframes}=await import('../core/motion-batch.js');
 const {defaultMotionKeyframes,resolveMotionKeyframes}=await import('../core/motion-keyframes.js');
 const {state,p,a,b}=fixture(),timeline={...defaultMotionKeyframes(),duration:500,playback:{iterations:3,direction:'alternate'}};
 timeline.frames[0].segment={easing:'custom',curve:{x1:.25,y1:.05,x2:.75,y2:.95}};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId:a,device:'desktop',value:timeline}});
 const before=structuredClone(state.document),plan=planBatchKeyframes(p(),{ids:[a,b],primaryId:a},'mobile',{order:'forward',step:100});
 assert.equal(plan.actions.length,2);
 const [first,second]=plan.actions.map(a=>a.payload.value);
 assert.notEqual(first.playback,second.playback);assert.notEqual(first.frames[0].segment.curve,second.frames[0].segment.curve);
 executeBatch(state,plan.actions,{atomic:true});
 assert.deepEqual(resolveMotionKeyframes(p().nodes[b],'mobile').timeline,{...timeline,delay:100});
 assert.equal(resolveMotionKeyframes(p().nodes[a],'desktop').timeline.delay,0);
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.deepEqual(resolveMotionKeyframes(p().nodes[b],'mobile').timeline,{...timeline,delay:100});
});
