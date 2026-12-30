import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import {filterPageCatalog} from '../public/editor-v2/core/page-catalog-filter.js';
import {readPageLifecycleToken,verifyPageLifecycleAck} from '../public/editor-v2/core/page-lifecycle-token.js';
import {verifySaveResponse,failedWriteKind} from '../public/editor-v2/core/persistence-recovery.js';
import {sanciPageRoute,isSanciSiteShell,SANCI_SITE_SHELL_SLUG} from '../public/editor-v2/core/sanci-brand-routes.js';
import {validatePublicSanciShell} from '../public/editor-v2/core/sanci-site-shell.js';
const ACTIVE='initial',LIST='33333333-3333-4333-8333-333333333333',NEXT_LIST='44444444-4444-4444-8444-444444444444';
const app=readFileSync(new URL('../public/editor-v2/app.js',import.meta.url),'utf8');
const lifecycleHelpers=app.slice(app.indexOf('const expectedPageLifecycle='),app.indexOf('const setStatus='));
const authorScopeHelpers=app.slice(app.indexOf('const canvasAuthorBindings='),app.indexOf('function resolveNodeStyle('));
function action(start,end,context){runInNewContext(app.slice(app.indexOf(start),app.indexOf(end))+';this.act='+start.match(/function (\w+)/)[1],context);return context.act}
function editor(){
 const statuses=[],alerts=[];const meta={id:'p',slug:'p',isPublished:false,revision:1,lifecycleToken:ACTIVE,listLifecycleToken:LIST};const state={document:{revision:1,pages:{p:{id:'p'}}},persistence:{dirty:true,saving:false,lastSavedRevision:1,expectedParentPageId:null,expectedLifecycleToken:ACTIVE}};
 const context={state,filterPageCatalog,readPageLifecycleToken,verifyPageLifecycleAck,sanciPageRoute,isSanciSiteShell,SANCI_SITE_SHELL_SLUG,validatePublicSanciShell,loadedEditorScopes:new WeakMap(),localCrashSaveAcknowledged:()=>{},verifySaveResponse,failedWriteKind,persistenceBlocked:()=>Boolean(state.persistence.conflict||state.persistence.recovery),persistenceStatus:()=>state.persistence.dirty?'Nem mentett módosítás':'Mentve',pendingEditorInput:()=>false,beginPersistence:(s,op)=>{s.persistence.saving=true;s.persistence.operation=op},finishPersistence:s=>{s.persistence.saving=false;s.persistence.operation=null},clearPersistenceRecovery:()=>{state.persistence.recovery=null;state.persistence.conflict=null},showWriteRecovery:(e)=>{state.persistence.recovery={kind:failedWriteKind(e)}},renderRevisionPanel:()=>{},syncPublishControls:()=>{},pages:[meta],revisionHistory:[],page:()=>({id:'p'}),flushLayerRename:()=>true,pendingLayerRename:null,flushRichTextDraft:null,commitActiveInspectorControl:()=>true,inspectorValidationError:()=>null,revealInspectorValidationError:()=>{},validatePageForPublication:()=>{},setStatus:m=>statuses.push(m),alert:m=>alerts.push(m),structuredClone,markSaved:(s,v)=>{s.persistence.dirty=false;s.persistence.saving=false;s.persistence.lastSavedRevision=v},render:()=>{},renderPageList:()=>{},$:()=>null,showRevisionConflict:()=>{},api:async(_url,options)=>({data:{pageId:'p',version:JSON.parse(options.body).expectedVersion+1,revisionId:'r'+(JSON.parse(options.body).expectedVersion+1),lifecycleToken:ACTIVE}})};
 context.freezeClass=[];context.document={querySelector(selector){assert.equal(selector,'.editor-app');return {classList:{toggle:(name,on)=>context.freezeClass.push([name,on])}}}};
 // Execute the current real legacy scope helper, not a bypassing registry stub.
 runInNewContext(authorScopeHelpers+';this.canvasAuthorScope=canvasAuthorScope;',context);
 context.mediaRefreshes=[];
 context.mediaReferenceReplacement={refresh:()=>context.mediaRefreshes.push(context.pages[0].revision)};
 runInNewContext(lifecycleHelpers,context);
 return {context,statuses,alerts};
}
test('successful publish immediately marks a previously draft page LIVE; subsequent save keeps LIVE with pending draft',async()=>{
 const f=editor();const save=action('async function save(publish=false)','async function unpublishPage()',f.context);
 assert.deepEqual(JSON.parse(JSON.stringify(f.context.canvasAuthorScope())),{device:'desktop'});
 await save(true);assert.equal(f.context.pages[0].isPublished,true);assert.equal(f.context.pages[0].hasUnpublishedChanges,false);
 assert.deepEqual(f.context.mediaRefreshes,[2]);
 assert.equal(f.context.pages[0].publishedSlug,'p');
 assert.equal(f.context.revisionHistory.length,1);assert.equal(f.context.revisionHistory[0].id,'r2');assert.equal(f.context.revisionHistory[0].version,2);
 f.context.state.document.pages.p.title='New';f.context.state.persistence.dirty=true;await save(false);assert.equal(f.context.pages[0].isPublished,true);assert.equal(f.context.pages[0].hasUnpublishedChanges,true);
 assert.deepEqual(f.context.mediaRefreshes,[2,3]);
});
test('save and publish reject a previously blurred invalid property without any API request',async()=>{
 const f=editor();let requests=0;
 f.context.inspectorValidationError=()=>({textContent:'Hibás CSS-érték',getClientRects:()=>[]});
 f.context.api=async()=>{requests++;return {data:{pageId:'p',version:2,revisionId:'r2',lifecycleToken:ACTIVE}}};
 const save=action('async function save(publish=false)','async function unpublishPage()',f.context);
 await save(false);await save(true);
 assert.equal(requests,0,'invalid Inspector value blocks draft and publish HTTP requests');
 assert.equal(f.context.pages[0].isPublished,false);
 assert.equal(f.context.state.persistence.dirty,true);
 assert.match(f.statuses.at(-1),/Javítsd/);
 f.context.inspectorValidationError=()=>null;
 await save(false);
 assert.equal(requests,1,'repaired property allows draft save again');
 assert.equal(f.context.pages[0].isPublished,false,'draft save never publishes');
});
test('draft Save and Publish stop when the active layer rename cannot be committed',async()=>{
 for(const publish of [false,true]){
  const f=editor();let flushCalls=0,requests=0;
  f.context.flushLayerRename=()=>{flushCalls++;return false};
  f.context.api=async()=>{requests++;return {data:{pageId:'p',version:2,revisionId:'r2',lifecycleToken:ACTIVE}}};
  await action('async function save(publish=false)','async function unpublishPage()',f.context)(publish);
  assert.equal(flushCalls,1,'Save and Publish must flush the pending rename first');
  assert.equal(requests,0,'a rejected rename cannot be silently lost from the submitted document');
  assert.equal(f.context.state.persistence.dirty,true);
  assert.equal(f.context.pages[0].isPublished,false,'draft Save must never publish');
 }
});
test('failed publication preserves list publication state and local dirty document',async()=>{
 const f=editor();f.context.api=async()=>{throw Error('offline')};const original=JSON.stringify(f.context.state.document);
 await action('async function save(publish=false)','async function unpublishPage()',f.context)(true);
 assert.equal(f.context.pages[0].isPublished,false);assert.equal(f.context.state.persistence.dirty,true);assert.equal(JSON.stringify(f.context.state.document),original);
});
test('save submits flushed Rich Text and refuses a failed DOM-to-model sync',async()=>{
 const f=editor(),requests=[];
 f.context.flushRichTextDraft=()=>{f.context.state.document.pages.p.text='Latest focused text';return true};
 f.context.api=async(_path,options)=>{requests.push(JSON.parse(options.body));return {data:{pageId:'p',version:2,revisionId:'r2',lifecycleToken:ACTIVE}}};
 await action('async function save(publish=false)','async function unpublishPage()',f.context)(false);
 assert.equal(requests[0].document.pages.p.text,'Latest focused text');
 const blocked=editor();blocked.context.flushRichTextDraft=()=>false;
 blocked.context.api=async()=>assert.fail('failed Rich Text flush must not call the server');
 await action('async function save(publish=false)','async function unpublishPage()',blocked.context)(true);
 assert.equal(blocked.context.pages[0].isPublished,false);
});
test('page settings do not replace dirty content or run during an in-flight save',async()=>{
 for(const field of ['dirty','saving']){
  const f=editor();f.context.state.persistence={dirty:false,saving:false,[field]:true};f.context.prompt=()=>assert.fail('must guard before prompting');
  await action('async function editPageMeta(id)','async function duplicatePage(id)',f.context)('p');assert.equal(f.alerts.length,1);
 }
});
test('page list renders LIVE, unpublished draft changes and draft labels from server state',()=>{
 const f=editor();const list={children:[],replaceChildren(){this.children=[]},append(...xs){this.children.push(...xs)}};
 const select={replaceChildren(){},append(){}};f.context.$=id=>id==='#pageList'?list:select;f.context.archivedPages=[];f.context.escapeHtml=x=>x;
 f.context.pages=[{id:'p',title:'Pending',slug:'new',publishedSlug:'old',isPublished:true,hasUnpublishedChanges:true},{id:'live',title:'Live',isPublished:true,hasUnpublishedChanges:false},{id:'draft',title:'Draft',isPublished:false}];
 f.context.document={createElement:()=>({children:[],setAttribute(){},append(...xs){this.children.push(...xs)},innerHTML:''})};
 action('function renderPageList()','function focusScheduleNode()',f.context)();
 assert.match(list.children[0].children[0].innerHTML,/ÉLŐ · MÓDOSÍTOTT PISZKOZAT/);assert.equal(list.children[0].children[0].children[0].textContent,'Piszkozat: /p/new · Élő: /p/old');assert.match(list.children[2].children[0].children[0].textContent,/Nincs élő URL/);

 assert.match(list.children[1].children[0].innerHTML,/class="page-meta">ÉLŐ<\/small>/);
 assert.match(list.children[2].children[0].innerHTML,/class="page-meta">PISZKOZAT<\/small>/);
});
test('draft parent change enables explicit republish even when content revision did not change',()=>{
 const f=editor();const publish={};const mobilePublish={};const unpublish={};const mobileUnpublish={};
 f.context.pages[0]={id:'p',isPublished:true,hasUnpublishedChanges:true,revision:2,publishedRevisionVersion:2};
 f.context.state.persistence.dirty=false;
 f.context.$=id=>({'#publish':publish,'#mobilePublish':mobilePublish,'#unpublish':unpublish,'#mobileUnpublish':mobileUnpublish})[id];
 action('function syncPublishControls()','function renderRevisionPanel()',f.context)();
 assert.equal(publish.disabled,false);assert.equal(mobilePublish.disabled,false);
 assert.equal(publish.textContent,'Újrapublikálás');
 assert.deepEqual(f.context.freezeClass,[['authored-breakpoints-frozen',false]]);
});
test('authored read freeze disables save and publish without hiding authorized explicit withdrawal',async()=>{
 const f=editor(),publish={},mobilePublish={},unpublish={},mobileUnpublish={},saveButton={};
 f.context.pages[0]={id:'p',isPublished:true,hasUnpublishedChanges:true,revision:2,publishedRevisionVersion:1};
 f.context.state.persistence.authoredFrozen=true;f.context.$=id=>({'#publish':publish,'#mobilePublish':mobilePublish,'#unpublish':unpublish,'#mobileUnpublish':mobileUnpublish,'#save':saveButton})[id];
 const before=JSON.stringify(f.context.state.document);f.context.api=async()=>assert.fail('read freeze must not perform save or publish');
 action('function syncPublishControls()','function renderRevisionPanel()',f.context)();
 assert.equal(publish.disabled,true);assert.equal(mobilePublish.disabled,true);assert.equal(saveButton.disabled,true);assert.equal(unpublish.hidden,false);assert.equal(unpublish.disabled,false);assert.equal(mobileUnpublish.disabled,false);assert.deepEqual(f.context.freezeClass,[['authored-breakpoints-frozen',true]]);
 const save=action('async function save(publish=false)','async function unpublishPage()',f.context);await save(false);await save(true);assert.equal(JSON.stringify(f.context.state.document),before);assert.equal(f.context.state.persistence.dirty,true);
});
test('parent action excludes descendants and submits a draft-only parent change',async()=>{
 const f=editor();const calls=[];let promptText='';
 f.context.pages=[{id:'p',title:'Page',parentPageId:null,lifecycleToken:ACTIVE,listLifecycleToken:LIST},{id:'child',title:'Child',parentPageId:'p',lifecycleToken:ACTIVE,listLifecycleToken:LIST},{id:'other',title:'Other',parentPageId:null,lifecycleToken:ACTIVE,listLifecycleToken:LIST}];
 f.context.prompt=text=>{promptText=text;return '1'};
 f.context.api=async(path,options)=>{calls.push([path,JSON.parse(options.body)]);return {data:{id:'p',parentPageId:'other',lifecycleToken:ACTIVE,listLifecycleToken:NEXT_LIST}}};
 f.context.loadPages=async()=>{};
 await action('async function editPageParent(id)','async function changePageArchive(id,archive)',f.context)('p');
 assert.doesNotMatch(promptText,/Child/);assert.match(promptText,/Other/);
 assert.deepEqual(calls,[['/api/admin/pages',{action:'setParent',id:'p',parentPageId:'other',expectedParentPageId:null,expectedLifecycleToken:ACTIVE,expectedListLifecycleToken:LIST}]]);
});
