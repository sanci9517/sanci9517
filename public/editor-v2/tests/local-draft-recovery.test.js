import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,createPage} from '../core/schema.js';
import {LOCAL_DRAFT_PREFIX,LOCAL_DRAFT_TTL_MS,LOCAL_DRAFT_MAX_RECORDS,localDraftScope,sameLocalDraftScope,localDraftContentKey,listLocalDrafts,readLocalDraft,writeLocalDraft,removeLocalDraft,localDraftMatchesBase} from '../core/local-draft-recovery.js';

function storage(){
 const data=new Map(),reads=[];
 return {data,reads,get length(){return data.size},key(i){return [...data.keys()][i]??null},getItem(key){reads.push(key);return data.get(key)??null},setItem(key,value){data.set(key,value)},removeItem(key){data.delete(key)}};
}
const scope={ownerUserId:'user-a',siteId:'site-a',pageId:'page-a'};
function fixture(s=scope){
 const document=createDocument(createPage({id:s.pageId,name:'Recovery',slug:'recovery'}));document.siteId=s.siteId;
 return {scope:s,writerId:'writer-a',baseVersion:1,baseParentPageId:null,document};
}
const now=1234567;
test('scope is based only on authenticated editor snapshot owner, site and page',()=>{
 const f=fixture();
 assert.deepEqual(localDraftScope({ownerUserId:'user-a',page:{id:scope.pageId,document:f.document}}),scope);
 assert.equal(localDraftScope({page:{id:scope.pageId,document:f.document}}),null);
 assert.equal(localDraftScope({ownerUserId:'user-a',page:{id:'other',document:f.document}}),null);
 assert.equal(sameLocalDraftScope(scope,{...scope,siteId:'site-b'}),false);
});
test('immutable writer generations isolate tabs; only exact-scope contents read',()=>{
 const s=storage(),f=fixture(),first=writeLocalDraft(s,f,{now,recordId:()=> 'first'}),other=writeLocalDraft(s,{...f,writerId:'writer-b'},{now,recordId:()=> 'other'});
 assert.ok(first.ok&&other.ok);assert.notEqual(first.key,other.key);
 f.document.pages[scope.pageId].name='new local edit';
 const second=writeLocalDraft(s,{...f,previousKey:first.key},{now:now+1,recordId:()=> 'second'});
 assert.ok(second.ok);assert.equal(s.data.has(first.key),false);assert.equal(s.data.has(other.key),true);
 assert.equal(listLocalDrafts(s,scope,{now:now+2}).records.length,2);
 const foreign={...scope,ownerUserId:'different-user'};s.reads.length=0;
 assert.deepEqual(listLocalDrafts(s,foreign,{now:now+2}).records,[]);assert.deepEqual(s.reads,[]);
 assert.equal(readLocalDraft(s,foreign,other.key,{now:now+2}).ok,false);
 assert.equal(removeLocalDraft(s,foreign,other.key,{now:now+2}).ok,false);assert.equal(s.data.has(other.key),true);
 assert.equal(removeLocalDraft(s,scope,second.key,{now:now+2,expectedContent:'different-content'}).code,'MISMATCH');
 assert.ok(removeLocalDraft(s,scope,second.key,{now:now+2,expectedContent:localDraftContentKey(f.document)}).ok);assert.equal(s.data.has(other.key),true);
});
test('expired, tampered, invalid, oversize and capacity-limited drafts fail closed',()=>{
 const s=storage(),f=fixture(),result=writeLocalDraft(s,f,{now,recordId:()=> 'ttl'});assert.ok(result.ok);
 assert.deepEqual(listLocalDrafts(s,scope,{now:now+LOCAL_DRAFT_TTL_MS}).records,[]);assert.equal(s.data.has(result.key),false);
 assert.equal(writeLocalDraft(s,{...f,document:{...f.document,siteId:'wrong'}},{now}).code,'INVALID');
 const invalid={...f.document,pages:{...f.document.pages,other:{}}};assert.equal(writeLocalDraft(s,{...f,document:invalid},{now}).code,'INVALID');
 const large=structuredClone(f.document);large.pages[scope.pageId].name='a'.repeat(221000);
 assert.ok(['INVALID','SIZE'].includes(writeLocalDraft(s,{...f,document:large},{now}).code));
 for(let n=0;n<LOCAL_DRAFT_MAX_RECORDS;n++)assert.ok(writeLocalDraft(s,{...f,writerId:'writer-'+n},{now,recordId:()=>String(n)}).ok);
 assert.equal(writeLocalDraft(s,{...f,writerId:'writer-extra'},{now}).code,'CAPACITY');
 const keys=[...s.data.keys()],raw=JSON.parse(s.data.get(keys[0]));raw.scope.ownerUserId='foreign';s.data.set(keys[0],JSON.stringify(raw));
 assert.equal(listLocalDrafts(s,scope,{now}).records.length,LOCAL_DRAFT_MAX_RECORDS-1);
 assert.equal(listLocalDrafts(null,scope,{now}).code,'STORAGE');
 const quota=storage();quota.setItem=()=>{throw new Error('QuotaExceededError')};assert.equal(writeLocalDraft(quota,f,{now}).code,'STORAGE');
});
test('base match includes parent CAS and ignores revision counters for server acknowledgment content',()=>{
 const f=fixture(),record={...f};
 assert.equal(localDraftMatchesBase(record,{version:1,baseParentPageId:null}),true);
 assert.equal(localDraftMatchesBase(record,{version:2,baseParentPageId:null}),false);
 assert.equal(localDraftMatchesBase(record,{version:1,baseParentPageId:'new-parent'}),false);
 const other=structuredClone(f.document);other.revision=22;other.pages[scope.pageId].revision=22;
 assert.equal(localDraftContentKey(f.document),localDraftContentKey(other));
 other.pages[scope.pageId].name='different';assert.notEqual(localDraftContentKey(f.document),localDraftContentKey(other));
});

test('a same-revision archive/restore epoch forbids stale local draft recovery, including old no-epoch journals',()=>{
 const s=storage(),epoch='89d11904-80af-43d2-8b64-5229be301847',f=fixture();
 const old=writeLocalDraft(s,f,{now,recordId:()=> 'legacy'}),fresh=writeLocalDraft(s,{...f,baseLifecycleToken:'initial'},{now,recordId:()=> 'current'});
 const oldRecord=readLocalDraft(s,scope,old.key,{now}).record,record=readLocalDraft(s,scope,fresh.key,{now}).record;
 const server={version:1,baseParentPageId:null,baseLifecycleToken:'initial'};
 assert.equal(localDraftMatchesBase(oldRecord,server),false);
 assert.equal(localDraftMatchesBase(record,server),true);
 assert.equal(localDraftMatchesBase(record,{...server,baseLifecycleToken:epoch}),false);
 assert.equal(writeLocalDraft(s,{...f,baseLifecycleToken:'forged'},{now}).code,'SCOPE');
 assert.equal(listLocalDrafts(s,scope,{now}).records.length,2,'stale journals remain exportable');
});
