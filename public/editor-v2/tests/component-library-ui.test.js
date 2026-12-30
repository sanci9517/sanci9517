import assert from 'node:assert/strict';
import test from 'node:test';
import {filterComponentLibraryEntries,suggestComponentAlternativeName,createComponentAlternativeSnapshot} from '../ui/component-library.js';
import {createDocument,createPage} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
import {captureEditorBlock} from '../core/editor-blocks.js';
import {validateLibrarySnapshot} from '../core/component-instances.js';
test('component library list search is accent-insensitive, does not mutate order and returns every match',()=>{
 const entries=Object.freeze([{name:'Közösségi CTA'},{name:'Támogató blokk'},{name:'KÖZÖSSÉGI cím'}]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'  KOZOSSEGI  '),[entries[0],entries[2]]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'támogató'),[entries[1]]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'nem létezik'),[]);
 assert.deepEqual(filterComponentLibraryEntries(entries,''),entries);
});

test('alternative names are accent-insensitive and bounded without splitting a Unicode code point',()=>{
 assert.equal(suggestComponentAlternativeName(' Közösségi CTA '),'Közösségi CTA – változat');
 const entries=Object.freeze([{name:'KOZOSSEGI CTA – VALTOZAT'},{name:'Közösségi CTA – változat 2'}]);
 assert.equal(suggestComponentAlternativeName('Közösségi CTA',entries),'Közösségi CTA – változat 3');
 const source='🚀'.repeat(80),suggestion=suggestComponentAlternativeName(source);
 assert.ok(suggestion.length<=160);
 assert.ok(suggestion.endsWith(' – változat'));
 assert.ok(!/[\uD800-\uDBFF]$/.test(suggestion.replace(' – változat','')));
 assert.equal(entries.length,2,'name suggestions never modify the library list');
});

function sourceSnapshot(){
 const document=createDocument(createPage(),{modern:true});document.siteId='component-alternatives-site';
 const state=createEditorState(document);
 execute(state,{type:'block.insert',payload:{templateId:'article-outline',parentId:activePage(state).rootId}});
 const captured=captureEditorBlock(state.document,state.selection.primaryId);
 return validateLibrarySnapshot({...captured,name:'Közösségi CTA'},document.siteId);
}

test('a component alternative copies the canonical tree, styles and internal links without modifying its source',()=>{
 const snapshot=sourceSnapshot(),before=structuredClone(snapshot);
 assert.ok(Object.values(snapshot.clipboard.nodes).some(node=>node.interactions.length>0),'fixture contains real internal action targets');
 const variant=createComponentAlternativeSnapshot(snapshot,'  Kampány CTA  ',snapshot.clipboard.siteId);
 assert.deepEqual(variant,{...before,name:'Kampány CTA'});
 assert.notEqual(variant.clipboard,snapshot.clipboard);
 const rootId=variant.clipboard.rootIds[0];
 assert.notEqual(variant.clipboard.nodes[rootId],snapshot.clipboard.nodes[rootId]);
 variant.clipboard.nodes[rootId].name='Másik változat';
 assert.deepEqual(snapshot,before);
});

test('alternative creation retains same-site admission and refuses invalid or equivalent names',()=>{
 const snapshot=sourceSnapshot(),site=snapshot.clipboard.siteId;
 for(const name of ['','   ','<script>','x\n', 'x'.repeat(161),' KOZOSSEGI CTA ']){
  assert.throws(()=>createComponentAlternativeSnapshot(snapshot,name,site),/eltérő, érvényes nevet/);
 }
 assert.throws(()=>createComponentAlternativeSnapshot(snapshot,'Másik változat','foreign-site'),/létrehozó webhelyen/);
 const malformed=structuredClone(snapshot);malformed.clipboard.nodes[malformed.clipboard.rootIds[0]].locked=true;
 assert.throws(()=>createComponentAlternativeSnapshot(malformed,'Másik változat',site),/zárolt/);
 const oversized=structuredClone(snapshot);oversized.clipboard.nodes[oversized.clipboard.rootIds[0]].name='x'.repeat(160001);
 assert.throws(()=>createComponentAlternativeSnapshot(oversized,'Másik változat',site),/nagy/);
});

import {createComponentCheckpoint,validateComponentCheckpoint,compareComponentCheckpoint,COMPONENT_CHECKPOINT_MAX_BYTES} from '../core/component-instances.js';
test('manual component checkpoint is strict same-site data; preview reports content/style/name changes independent of node IDs',()=>{
 const snapshot=sourceSnapshot(),site=snapshot.clipboard.siteId,id='00000000-0000-4000-8000-000000000001';
 const point=createComponentCheckpoint({id,revision:1,snapshot},site),before=structuredClone(point);
 assert.deepEqual(Object.keys(point).sort(),['componentId','format','siteId','snapshot','sourceRevision','version']);
 assert.equal(point.sourceRevision,1);assert.equal(point.componentId,id);assert.deepEqual(point.snapshot,snapshot);
 const current=structuredClone(snapshot),root=current.clipboard.nodes[current.clipboard.rootIds[0]];current.name='Új név';root.name='Módosult réteg';root.style.backgroundColor='#112233';
 const comparison=compareComponentCheckpoint({id,revision:2,snapshot:current},point,site);
 assert.equal(comparison.currentRevision,2);assert.equal(comparison.sourceRevision,1);assert.equal(comparison.nameChanged,true);assert.equal(comparison.contentChanged,true);assert.equal(comparison.styleChanged,true);assert.equal(comparison.structureChanged,false);assert.deepEqual(point,before);
 assert.throws(()=>compareComponentCheckpoint({id,revision:1,snapshot:current},point,site),/régebbi/);
 assert.throws(()=>compareComponentCheckpoint({id:'00000000-0000-4000-8000-000000000002',revision:2,snapshot:current},point,site),/kiválasztott/);
 assert.throws(()=>validateComponentCheckpoint(point,'site-b'),/webhely/);
 for(const damaged of [{...point,version:2},{...point,sourceRevision:0},{...point,ownerUserId:'alice'},{...point,sourceRevision:1.5}])assert.throws(()=>validateComponentCheckpoint(damaged,site));
 const malicious=structuredClone(point);malicious.snapshot.clipboard.nodes[malicious.snapshot.clipboard.rootIds[0]].props.password='secret';assert.throws(()=>validateComponentCheckpoint(malicious,site));
 const oversized=structuredClone(point);oversized.snapshot.name='x'.repeat(COMPONENT_CHECKPOINT_MAX_BYTES);assert.throws(()=>validateComponentCheckpoint(oversized,site),/nagy/);
});

import {COMPONENT_HISTORY_VERSION_LIMIT,validateComponentHistoryList} from '../core/component-instances.js';
test('immutable history list is scoped, metadata-only, contiguous and bounded; no unrecorded past can appear',()=>{
 const siteId='site-history',componentId='00000000-0000-4000-8000-000000000001',currentRevision=6;
 const ctx={siteId,componentId,currentRevision};
 const row=(revision,captureKind)=>({revision,name:`Version ${revision}`,updatedAt:'2026-12-08T10:00:00Z',archivedAt:null,captureKind,recordedAt:'2026-12-08T10:00:01Z'});
 const history={id:componentId,siteId,currentRevision,items:[row(6,'change'),row(5,'restore'),row(4,'baseline')],historyStart:4,remainingVersions:COMPONENT_HISTORY_VERSION_LIMIT-3};
 assert.deepEqual(validateComponentHistoryList(history,ctx),history);assert.notEqual(validateComponentHistoryList(history,ctx).items,history.items);
 const uncaptured={...history,items:[],historyStart:null,remainingVersions:COMPONENT_HISTORY_VERSION_LIMIT-1};
 assert.deepEqual(validateComponentHistoryList(uncaptured,ctx),uncaptured);
 assert.throws(()=>validateComponentHistoryList(history,{...ctx,siteId:'foreign'}));
 assert.throws(()=>validateComponentHistoryList(history,{...ctx,currentRevision:7}));
 for(const damaged of [{...history,items:[row(6,'change'),row(4,'baseline')]},{...history,items:[row(6,'change'),row(5,'baseline'),row(4,'baseline')]},{...history,items:[row(6,'change'),row(5,'restore'),row(4,'create')]},{...history,items:history.items.toReversed()},{...history,items:[{...row(6,'change'),snapshot:{secret:true}},...history.items.slice(1)]},{...history,historyStart:3},{...history,remainingVersions:100},{...history,actorId:'private'}])assert.throws(()=>validateComponentHistoryList(damaged,ctx));
});

test('private component shortcuts resolve only the verified current site and preserve typed identity, recency and bounds',async()=>{
 const {MAX_COMPONENT_FAVORITES,MAX_COMPONENT_RECENTS,isValidComponentShortcutRefs,normalizeComponentShortcutRefs,componentShortcutIds,toggleComponentFavorite,recordComponentRecent,orderComponentShortcutEntries}=await import('../core/component-library-shortcuts.js');
 const id='81000000-0000-4000-8000-000000000001',id2='81000000-0000-4000-8000-000000000002',a={siteId:'site-default',componentId:id},b={siteId:'peer',componentId:id},c={siteId:'site-default',componentId:id2};
 assert.deepEqual(normalizeComponentShortcutRefs([a,b],MAX_COMPONENT_FAVORITES),[a,b]);assert.deepEqual(componentShortcutIds([b,c],'site-default'),[id2]);assert.equal(isValidComponentShortcutRefs([a,{...a,componentId:id.toUpperCase()}],MAX_COMPONENT_FAVORITES),false);
 assert.equal(isValidComponentShortcutRefs([{...a,name:'not an opaque ref'}],MAX_COMPONENT_FAVORITES),false);
 assert.deepEqual(toggleComponentFavorite([a,b],a),[b]);assert.deepEqual(toggleComponentFavorite([b],c),[b,c]);
 const recent=recordComponentRecent([b,a],c);assert.deepEqual(recordComponentRecent(recent,a),[a,c,b]);
 const bounded=Array.from({length:MAX_COMPONENT_FAVORITES},(_,i)=>({siteId:'s'+i,componentId:id}));assert.throws(()=>toggleComponentFavorite(bounded,a));assert.ok(recordComponentRecent(bounded.slice(0,MAX_COMPONENT_RECENTS),a).length===MAX_COMPONENT_RECENTS);
 const list=[{id,name:'Zéta'},{id:id2,name:'Árnyék'}];assert.deepEqual(orderComponentShortcutEntries(list,'favorites',componentShortcutIds([b,c],'site-default')),[list[1]]);assert.deepEqual(orderComponentShortcutEntries(list,'recent',[],[id2,'81000000-0000-4000-8000-000000000003',id]),[list[1],list[0]]);
 assert.deepEqual(orderComponentShortcutEntries(list,'name'),[list[1],list[0]]);assert.deepEqual(list.map(i=>i.id),[id,id2]);
});
