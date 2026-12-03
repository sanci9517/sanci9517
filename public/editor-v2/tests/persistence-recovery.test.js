import test from 'node:test';
import assert from 'node:assert/strict';
import {editorSnapshotVersion,verifySaveResponse,failedWriteKind,withPersistenceDeadline,persistenceError} from '../core/persistence-recovery.js';

test('loaded server snapshot revision is strict and authoritative',()=>{
 assert.equal(editorSnapshotVersion({page:{version:5},revisions:[{version:5},{version:4}]}),5);
 assert.equal(editorSnapshotVersion({page:{},revisions:[{version:2}]}),2);
 assert.equal(editorSnapshotVersion({page:{version:0},revisions:[]}),0);
 for(const snapshot of [null,{}, {page:{version:'2'},revisions:[{version:2}]},{page:{version:2},revisions:[{version:3}]},{page:{version:-1},revisions:[]},{page:{version:1.5},revisions:[]},{page:{},revisions:[{version:null}]}]){
   assert.throws(()=>editorSnapshotVersion(snapshot),{code:'INVALID_SNAPSHOT'});
 }
});
test('write acknowledgment must be for the exact page and next version; publish stays distinct',()=>{
 const response={data:{pageId:'page',version:6,revisionId:'r6',published:false}};
 assert.equal(verifySaveResponse(response,'page',5,false),6);
 for(const patch of [{pageId:'other'},{version:5},{version:'6'},{version:7},{revisionId:''},{published:true}]){
   assert.throws(()=>verifySaveResponse({data:{...response.data,...patch}},'page',5,false),{code:'AMBIGUOUS_WRITE'});
 }
});
test('failed writes do not authorize a retry without a server check',()=>{
 assert.equal(failedWriteKind(persistenceError('offline','OFFLINE_BEFORE_WRITE')),'offline');
 assert.equal(failedWriteKind(persistenceError('timeout','PERSISTENCE_TIMEOUT')),'unknown');
 assert.equal(failedWriteKind(new TypeError('network')),'unknown');
 assert.equal(failedWriteKind({status:503}),'unknown');
 assert.equal(failedWriteKind({status:409,code:'REVISION_CONFLICT'}),'conflict');
 assert.equal(failedWriteKind({status:409,code:'UNSUPPORTED_EDITOR_NODE_TYPE'}),'rejected');
});
test('deadline aborts a pending response body and returns explicit ambiguous timeout',async()=>{
 await assert.rejects(withPersistenceDeadline(signal=>new Promise((resolve,reject)=>{
  signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true});
 }),5),{code:'PERSISTENCE_TIMEOUT'});
 assert.equal(await withPersistenceDeadline(async()=>42,100),42);
});
