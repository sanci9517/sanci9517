import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCanvasAlignmentAccountSync} from '../core/canvas-alignment-account.js';
import {CANVAS_ALIGNMENT_DEFAULTS,writeCanvasAlignmentPreferences,readCanvasAlignmentPreferences} from '../core/canvas-alignment.js';
import {isValidCanvasAlignmentAccountPreferences} from '../core/canvas-alignment-preferences-contract.js';
const defaults={...CANVAS_ALIGNMENT_DEFAULTS},custom={...defaults,gridVisible:true,snapEnabled:false,gridSpacing:16},other={...defaults,guidesVisible:false,gridSpacing:24};
const record=(ownerUserId,canvasAlignment=null,revision=0)=>({ownerUserId,canvasAlignment,revisions:{canvasAlignment:revision}});
const failure=(code,status)=>Object.assign(Error(code),{code,status});
const memory=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}};
function harness(storage=memory()){
  const calls=[],status=[],changes=[],invalidated=[],accounts=new Map(),apiState={mode:'ok',before:null};
  const api=async(path,options)=>{
    assert.equal(path,'/api/admin/editor/preferences');assert.equal(options.method,'PUT');const body=JSON.parse(options.body);calls.push(body);
    if(apiState.before)await apiState.before;
    if(apiState.mode==='switched')throw failure('PREFERENCES_OWNER_CHANGED',409);
    if(apiState.mode==='revoked')throw failure('SITE_ACCESS_DENIED',403);
    if(apiState.mode==='uncertain')throw Error('Network failed');
    const current=accounts.get(body.ownerUserId)||record(body.ownerUserId);
    if(body.baseRevisions.canvasAlignment!==current.revisions.canvasAlignment)throw failure('PREFERENCES_CONFLICT',409);
    const next=record(body.ownerUserId,body.canvasAlignment,current.revisions.canvasAlignment+1);accounts.set(body.ownerUserId,next);
    return {data:apiState.mode==='malformed'?{...next,ownerUserId:undefined}:next};
  };
  const sync=createCanvasAlignmentAccountSync({api,storage,onChange:(prefs,disabled)=>changes.push({prefs,disabled}),onStatus:m=>status.push(m),onInvalidated:()=>invalidated.push(true)});
  return {sync,calls,status,changes,invalidated,storage,accounts,apiState};
}
test('account alignment sync migrates only existing owned cache, reloads across clean devices, resets explicitly, and keeps independent account fields',async()=>{
  const A=harness();writeCanvasAlignmentPreferences('user-a',custom,A.storage);writeCanvasAlignmentPreferences('user-b',other,A.storage);
  const ta=A.sync.setOwner('user-a');assert.ok(A.sync.disabled);assert.equal(await A.sync.update({gridVisible:false}),false);assert.equal(A.calls.length,0);
  assert.equal(A.sync.hydrate(ta,record('user-a')),true);await A.sync.settled();assert.deepEqual(A.calls,[{ownerUserId:'user-a',canvasAlignment:custom,baseRevisions:{canvasAlignment:0}}]);assert.deepEqual(A.accounts.get('user-a').canvasAlignment,custom);
  const B=harness();B.accounts.set('user-a',A.accounts.get('user-a'));B.sync.hydrate(B.sync.setOwner('user-a'),A.accounts.get('user-a'));assert.deepEqual(B.sync.snapshot(),custom);assert.equal(B.calls.length,0);
  await B.sync.update({},{reset:true});assert.deepEqual(B.sync.snapshot(),defaults);assert.deepEqual(B.calls.at(-1),{ownerUserId:'user-a',canvasAlignment:defaults,baseRevisions:{canvasAlignment:1}});
  A.sync.hydrate(A.sync.setOwner('user-b'),record('user-b',other,2));assert.deepEqual(A.sync.snapshot(),other);assert.deepEqual(readCanvasAlignmentPreferences('user-a',A.storage),custom);assert.deepEqual(readCanvasAlignmentPreferences('user-b',A.storage),other);
  const C=harness();C.sync.hydrate(C.sync.setOwner('user-c'),record('user-c'));assert.deepEqual(C.sync.snapshot(),defaults);assert.equal(C.calls.length,0,'opening a clean profile must not create a cloud row');
});
test('account alignment serial field CAS protects rapid edits and conflict keeps local-only state without auto retry',async()=>{
  const A=harness();A.sync.hydrate(A.sync.setOwner('user-a'),record('user-a'));
  await Promise.all([A.sync.update({gridVisible:true}),A.sync.update({snapEnabled:false}),A.sync.update({guidesVisible:false})]);
  assert.deepEqual(A.calls.map(c=>c.baseRevisions.canvasAlignment),[0,1,2]);assert.equal(A.accounts.get('user-a').revisions.canvasAlignment,3);
  assert.deepEqual(A.sync.snapshot(),{...defaults,gridVisible:true,snapEnabled:false,guidesVisible:false});
  A.accounts.set('user-a',record('user-a',other,4));await A.sync.update({gridSpacing:32});assert.match(A.status.at(-1),/másik munkamenet/);assert.equal(A.sync.snapshot().gridSpacing,32);
  await A.sync.update({gridVisible:false});assert.equal(A.calls.length,4,'no silent rebase or retry on conflict');assert.match(A.status.at(-1),/frissítsd/);assert.equal(A.accounts.get('user-a').canvasAlignment.gridSpacing,24);
});
test('account alignment rejects stale hydration and in-flight writes after owner switch or revocation; no other owned cache changes',async()=>{
  const A=harness();const stale=A.sync.setOwner('user-a'),same=A.sync.setOwner('user-a');
  assert.equal(A.sync.hydrate(stale,record('user-a',custom,1)),false);assert.equal(A.sync.hydrate(same,record('user-a')),true);
  let release;A.apiState.before=new Promise(r=>release=r);
  const first=A.sync.update({gridVisible:true}),queued=A.sync.update({guidesVisible:false});await new Promise(r=>setImmediate(r));assert.equal(A.calls.length,1);
  A.sync.hydrate(A.sync.setOwner('user-b'),record('user-b',other,1));release();await first;await queued;
  assert.equal(A.calls.length,1);assert.deepEqual(A.sync.snapshot(),other);assert.deepEqual(readCanvasAlignmentPreferences('user-b',A.storage),other);
  const B=harness();B.sync.hydrate(B.sync.setOwner('user-a'),record('user-a'));B.apiState.mode='revoked';await B.sync.update({gridVisible:true});assert.equal(B.sync.disabled,true);assert.deepEqual(B.sync.snapshot(),defaults);assert.equal(B.invalidated.length,1);await B.sync.update({gridVisible:true});assert.equal(B.calls.length,1);
  const C=harness();C.sync.hydrate(C.sync.setOwner('user-a'),record('user-b',other,1));assert.ok(C.sync.disabled);assert.deepEqual(C.sync.snapshot(),defaults);assert.equal(C.invalidated.length,1);assert.equal(C.calls.length,0);
});
test('account alignment unsupported, malformed or uncertain server replies stay local and refuse overwrite',async()=>{
  for(const data of [{},record('user-a',null,2),record('user-a',{...custom,gridSpacing:65},1)]){
    const A=harness();A.sync.hydrate(A.sync.setOwner('user-a'),data);assert.equal(A.sync.disabled,false);await A.sync.update({gridVisible:true});assert.equal(A.calls.length,0);
  }
  for(const mode of ['uncertain','malformed']){
    const A=harness();A.sync.hydrate(A.sync.setOwner('user-a'),record('user-a'));A.apiState.mode=mode;await A.sync.update({gridVisible:true});await A.sync.update({snapEnabled:false});assert.equal(A.calls.length,1);assert.match(A.status.at(-1),/frissítsd/);
  }
  assert.equal(isValidCanvasAlignmentAccountPreferences(defaults),true);assert.equal(isValidCanvasAlignmentAccountPreferences({...defaults,unknown:true}),false);
  assert.equal(isValidCanvasAlignmentAccountPreferences({...defaults,gridSpacing:'8'}),false);assert.equal(isValidCanvasAlignmentAccountPreferences({...defaults,version:2}),false);
});
