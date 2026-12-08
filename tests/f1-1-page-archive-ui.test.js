import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import {readPageLifecycleToken,verifyPageLifecycleAck} from '../public/editor-v2/core/page-lifecycle-token.js';

// Execute the actual UI action, replacing only browser/network boundaries.
const app=readFileSync(new URL('../public/editor-v2/app.js',import.meta.url),'utf8');
const lifecycleHelpers=app.slice(app.indexOf('const expectedPageLifecycle='),app.indexOf('const setStatus='));
const ACTIVE='initial',ARCHIVED='11111111-1111-4111-8111-111111111111',ROTATED='22222222-2222-4222-8222-222222222222',LIST='33333333-3333-4333-8333-333333333333';
const action=app.slice(app.indexOf('async function changePageArchive('),app.indexOf('async function deletePage('));
function fixture(){
 const requests=[],alerts=[],statuses=[];
 const context={state:{document:{},persistence:{dirty:false,saving:false,lastSavedRevision:1,expectedLifecycleToken:ACTIVE}},readPageLifecycleToken,verifyPageLifecycleAck,commitActiveInspectorControl:()=>true,inspectorValidationError:()=>null,persistenceBlocked:()=>false,pendingEditorInput:()=>false,beginPersistence:s=>{s.persistence.saving=true},finishPersistence:s=>{s.persistence.saving=false},failedWriteKind:()=> 'rejected',flushLayerRename:()=>true,pendingLayerRename:null,flushRichTextDraft:null,pages:[{id:'p',title:'Test',revision:1,lifecycleToken:ACTIVE,listLifecycleToken:LIST}],archivedPages:[{id:'a',title:'Archived',revision:3,lifecycleToken:ARCHIVED,listLifecycleToken:LIST}],revisionHistory:[{id:'rev'}],
  page:()=>({id:'p'}),alert:message=>alerts.push(message),confirm:()=>true,
  api:async(url,options)=>{const body=JSON.parse(options.body);requests.push({url,...body});return {data:{id:body.id,archivedAt:body.action==='archive'?'2026-01-01':null,isPublished:false,changed:true,lifecycleToken:ROTATED,listLifecycleToken:LIST}}},loadPages:async()=>{},rememberPageId:()=>{},setStatus:message=>statuses.push(message)};
 runInNewContext(lifecycleHelpers+action+';this.act=changePageArchive',context);
 return {context,requests,alerts,statuses};
}
test('archive UI blocks dirty documents, pending saves and cancelled confirmation',async()=>{
 for(const field of ['dirty','saving']){const f=fixture();f.context.state.persistence[field]=true;await f.context.act('p',true);assert.equal(f.requests.length,0);assert.equal(f.alerts.length,1)}
 const f=fixture();f.context.confirm=()=>false;await f.context.act('p',true);assert.equal(f.requests.length,0);
 const pending=fixture();pending.context.flushRichTextDraft=()=>{pending.context.state.persistence.dirty=true;return true};await pending.context.act('p',true);assert.equal(pending.requests.length,0);assert.match(pending.alerts[0],/mentsd/);
});
test('archive and restore stop when an active layer rename cannot be committed',async()=>{
 for(const archive of [true,false]){
  const f=fixture(),original=f.context.state;
  let flushCalls=0;
  f.context.flushLayerRename=()=>{flushCalls++;return false};
  await f.context.act(archive?'p':'a',archive);
  assert.equal(flushCalls,1,'the pending layer name is committed before a page lifecycle action');
  assert.deepEqual(f.requests,[],'a failed rename commit must not reach the archive endpoint');
  assert.equal(f.context.state,original,'the current Editor state is retained');
 }
});
test('archive UI clears the archived active editor only after success; restore never publishes',async()=>{
 const f=fixture();await f.context.act('p',true);assert.deepEqual(f.requests,[{url:'/api/admin/pages',id:'p',action:'archive',expectedVersion:1,expectedLifecycleToken:ACTIVE}]);assert.equal(f.context.state,null);assert.equal(f.context.revisionHistory.length,0);
 const restored=fixture();await restored.context.act('a',false);assert.deepEqual(restored.requests,[{url:'/api/admin/pages',id:'a',action:'restore',expectedVersion:3,expectedLifecycleToken:ARCHIVED}]);assert.match(restored.statuses.at(-1),/piszkozat/);
 const failed=fixture();const original=failed.context.state;failed.context.api=async()=>{throw Error('PAGE_IN_USE')};await assert.rejects(()=>failed.context.act('p',true),/PAGE_IN_USE/);assert.equal(failed.context.state,original);
});

test('archive acknowledgment never drops a new local edit created while the request was pending',async()=>{
 const f=fixture(),original=f.context.state;let conflict=false;
 f.context.showRevisionConflict=()=>{conflict=true};
 f.context.api=async()=>{original.persistence.dirty=true;return {data:{id:'p',archivedAt:'2026-01-01',isPublished:false,changed:true,lifecycleToken:ROTATED,listLifecycleToken:LIST}}};
 await f.context.act('p',true);
 assert.equal(f.context.state,original);
 assert.equal(f.context.state.persistence.dirty,true);assert.equal(conflict,true);
});
