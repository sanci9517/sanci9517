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
