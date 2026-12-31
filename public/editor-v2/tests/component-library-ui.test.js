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

test('site family registry is strict, stable, bounded and keeps independent component snapshots unchanged',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry,isValidComponentFamilyRegistry,findComponentFamily,filterComponentFamilyEntries,componentFamilyMemberLabel}=await import('../core/component-families.js');
 const token=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');let counter=100;const opts={makeId:()=>token(counter++)};const edit=(r,a)=>editComponentFamilyRegistry(r,a,opts).registry;
 const initial=emptyComponentFamilyRegistry();let r=edit(initial,{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']});const f=r.families[0];
 r=edit(r,{type:'add-axis',familyId:f.id,axisLabel:'Téma',values:['Világos','Sötét']});const axes=r.families[0].axes;
 const coords=(i,j)=>axes.map((a,k)=>({axisId:a.id,valueId:a.values[k===0?i:j].id}));
 r=edit(r,{type:'set-member',familyId:f.id,componentId:token(1),coordinates:coords(0,0)});
 r=edit(r,{type:'set-member',familyId:f.id,componentId:token(2),coordinates:coords(1,1)});
 assert.equal(r.revision,4);assert.deepEqual(initial,emptyComponentFamilyRegistry());assert.equal(isValidComponentFamilyRegistry(r),true);
 assert.equal(findComponentFamily(r,token(2)).id,f.id);assert.equal(componentFamilyMemberLabel(r.families[0],r.families[0].members[0]),'Méret: Kicsi · Téma: Világos');
 assert.deepEqual(filterComponentFamilyEntries([{id:token(2)},{id:token(3)}],r.families[0]),[{id:token(2)}]);
 assert.throws(()=>edit(r,{type:'set-member',familyId:f.id,componentId:token(3),coordinates:coords(0,0)}));
 assert.throws(()=>edit(r,{type:'add-axis',familyId:f.id,axisLabel:'Másik',values:['A','B']}));
 assert.throws(()=>edit(r,{type:'remove-value',familyId:f.id,axisId:axes[0].id,valueId:axes[0].values[0].id}));
 assert.throws(()=>edit(r,{type:'create',name:'cta',axisLabel:'Másik',values:['A','B']}));
 let duplicate=structuredClone(r);duplicate.families[0].members[0].coordinates.reverse();assert.equal(isValidComponentFamilyRegistry(duplicate),false);
 duplicate=structuredClone(r);duplicate.families[0].members[0].snapshot={private:'x'};assert.equal(isValidComponentFamilyRegistry(duplicate),false);
 duplicate=structuredClone(r);duplicate.families[0].members[1].coordinates=duplicate.families[0].members[0].coordinates;assert.equal(isValidComponentFamilyRegistry(duplicate),false);
 r=edit(r,{type:'rename-value',familyId:f.id,axisId:axes[0].id,valueId:axes[0].values[0].id,label:'Compact'});assert.match(componentFamilyMemberLabel(r.families[0],r.families[0].members[0]),/Compact/);
 r=edit(r,{type:'remove-member',familyId:f.id,componentId:token(1)});assert.equal(findComponentFamily(r,token(1)),null);r=edit(r,{type:'delete',familyId:f.id});assert.deepEqual(r.families,[]);
});

test('instance family picker plans only real own active combinations and exact clean-instance expectations',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js');
 const {planComponentFamilySelection,componentFamilySelectionExpectation,matchesComponentFamilySelectionExpectation}=await import('../core/component-family-selection.js');
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');let next=20;const edit=(r,a)=>editComponentFamilyRegistry(r,a,{makeId:()=>uid(next++)}).registry;
 let registry=edit(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']});const familyId=registry.families[0].id;
 registry=edit(registry,{type:'add-axis',familyId,axisLabel:'Téma',values:['Világos','Sötét']});const axes=registry.families[0].axes;
 const coords=(a,b)=>[{axisId:axes[0].id,valueId:axes[0].values[a].id},{axisId:axes[1].id,valueId:axes[1].values[b].id}];
 for(const [id,a,b] of [[uid(1),0,0],[uid(2),1,1],[uid(3),0,1]])registry=edit(registry,{type:'set-member',familyId,componentId:id,coordinates:coords(a,b)});
 const items=[{id:uid(1),name:'Small light',revision:2,archivedAt:null},{id:uid(2),name:'Large dark',revision:1,archivedAt:null},{id:uid(3),name:'Archived',revision:1,archivedAt:'2026-12-30'},{id:uid(4),name:'Other family',revision:1,archivedAt:null}];
 const selection={id:'node',instance:{linked:true,libraryId:uid(1),revision:1,canRefresh:true,locallyModified:false}};
 const before=JSON.stringify({registry,items,selection}),plan=planComponentFamilySelection(registry,items,selection);
 assert.equal(plan.available,true);assert.deepEqual(plan.choices.map(x=>x.componentId),[uid(2)]);assert.equal(plan.choices[0].label,'Méret: Nagy · Téma: Sötét');assert.deepEqual(plan.source.coordinates,coords(0,0));
 const expected=componentFamilySelectionExpectation(plan,uid(2));assert.equal(matchesComponentFamilySelectionExpectation(expected,registry,items,selection),true);
 assert.equal(componentFamilySelectionExpectation(plan,uid(3)),null);assert.equal(componentFamilySelectionExpectation(plan,uid(4)),null);
 assert.equal(matchesComponentFamilySelectionExpectation(expected,registry,items.map(x=>x.id===uid(2)?{...x,revision:2}:x),selection),false);
 assert.equal(matchesComponentFamilySelectionExpectation(expected,edit(registry,{type:'rename',familyId,name:'New CTA'}),items,selection),false);
 assert.equal(matchesComponentFamilySelectionExpectation(expected,registry,items,{...selection,id:'other'}),false);
 for(const changed of [{...selection,locked:true},{...selection,instance:{...selection.instance,locallyModified:true}},{...selection,instance:{...selection.instance,canRefresh:false}}])assert.equal(planComponentFamilySelection(registry,items,changed).available,false);
 assert.equal(planComponentFamilySelection(registry,items.filter(x=>x.id!==uid(1)),selection).reason,'source-unavailable');
 assert.equal(planComponentFamilySelection(registry,[...items,items[0]],selection).reason,'source-unavailable');
 assert.equal(JSON.stringify({registry,items,selection}),before);
});

test('named family text slot declarations bind only actual compatible exact master fields without storing content',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js');
 const {emptyComponentFamilySlots,isValidComponentFamilySlots,editComponentFamilySlots,verifiedComponentFamilySlotBinding,componentFamilySlotBindingOptions,resolveComponentFamilySlotPairs}=await import('../core/component-family-slots.js');
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 for(const [id,i] of [[uid(1),0],[uid(2),1]])catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]},opts).registry;
 const snap=sourceSnapshot(),site=snap.clipboard.siteId;
 const source={id:uid(1),name:snap.name,revision:1,archivedAt:null,snapshot:snap},target={...source,id:uid(2),snapshot:structuredClone(snap)};
 const options=componentFamilySlotBindingOptions(catalog,f.id,source,site);assert.ok(options.length>0);assert.ok(!options.some(o=>Object.hasOwn(o,'text')));
 let slots=editComponentFamilySlots(emptyComponentFamilySlots(),catalog,{type:'create',familyId:f.id,name:'Fő szöveg'},opts);const slotId=slots.families[0].slots[0].id;
 for(const entry of [source,target])slots=editComponentFamilySlots(slots,catalog,{type:'bind',familyId:f.id,slotId,binding:verifiedComponentFamilySlotBinding(catalog,f.id,entry,site,options[0].nodeId)},opts);
 assert.equal(isValidComponentFamilySlots(slots),true);assert.equal(resolveComponentFamilySlotPairs(slots,catalog,f.id,source,target,site).length,1);
 assert.equal(resolveComponentFamilySlotPairs(slots,catalog,f.id,source,{...target,revision:2},site).length,0);
 const extra=structuredClone(slots);extra.families[0].slots[0].bindings[0].text='content';assert.equal(isValidComponentFamilySlots(extra),false);
 assert.throws(()=>verifiedComponentFamilySlotBinding(catalog,f.id,source,site,'missing'));
});

test('dirty variant candidates require explicit slot bindings at pinned and target exact revisions',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js');
 const {planComponentFamilySelection,componentFamilySelectionExpectation,matchesComponentFamilySelectionExpectation}=await import('../core/component-family-selection.js');
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy','Közepes']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 for(const [id,i] of [[uid(1),0],[uid(2),1],[uid(3),2]])catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]},opts).registry;
 const items=[{id:uid(1),name:'Source current',revision:2,archivedAt:null},{id:uid(2),name:'Target',revision:1,archivedAt:null},{id:uid(3),name:'Unbound',revision:1,archivedAt:null}];
 const selection={id:'node',instance:{linked:true,libraryId:uid(1),revision:1,canRefresh:false,canMerge:true,locallyModified:true}};
 const bind=(id,n)=>({componentId:id,masterRevision:1,nodeId:n,nodeType:'heading',field:'text'});
 const slots={version:1,revision:1,families:[{familyId:f.id,slots:[{id:uid(5),name:'Title',kind:'plain-text',bindings:[bind(uid(1),'old'),bind(uid(2),'new')]}]}]};
 assert.equal(planComponentFamilySelection(catalog,items,selection).available,false);
 const plan=planComponentFamilySelection(catalog,items,selection,slots);assert.equal(plan.available,true);assert.equal(plan.slotRevision,1);assert.deepEqual(plan.choices.map(c=>c.componentId),[uid(2)]);
 const expected=componentFamilySelectionExpectation(plan,uid(2));assert.equal(expected.source.masterRevision,2);assert.equal(expected.source.pinnedRevision,1);
 assert.equal(matchesComponentFamilySelectionExpectation(expected,catalog,items,selection,slots),true);
 assert.equal(matchesComponentFamilySelectionExpectation(expected,catalog,items,selection,{...slots,revision:2}),false);
 const maxSlots={version:1,revision:2,families:[{familyId:f.id,slots:Array.from({length:16},(_,i)=>({id:uid(100+i),name:'S'+i,kind:'plain-text',bindings:[bind(uid(1),'old-'+i),bind(uid(2),'new-'+i)]}))}]};
 assert.equal(planComponentFamilySelection(catalog,items,selection,maxSlots).available,true);const tooMany=structuredClone(maxSlots);tooMany.families[0].slots.push({id:uid(200),name:'Extra',kind:'plain-text',bindings:[]});assert.equal(planComponentFamilySelection(catalog,items,selection,tooMany).available,false);

});

test('typed link-url declarations expose no values, support same-node dual bindings and require exact safe field types',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js');
 const {emptyComponentFamilySlots,isValidComponentFamilySlots,editComponentFamilySlots,verifiedComponentFamilySlotBinding,componentFamilySlotBindingOptions,resolveComponentFamilySlotPairs}=await import('../core/component-family-slots.js');
 const {planComponentFamilySelection}=await import('../core/component-family-selection.js');
 const uid=n=>'83000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 for(const [id,i] of [[uid(1),0],[uid(2),1]])catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]},opts).registry;
 const site='component-alternatives-site';
 const make=(id,href)=>{const document=createDocument(createPage(),{modern:true});document.siteId=site;const state=createEditorState(document);execute(state,{type:'element.add',payload:{type:'link',parentId:activePage(state).rootId,authored:true,props:{text:'CTA',href,target:'_self'}}});const s=captureEditorBlock(state.document,state.selection.primaryId);return {id,name:s.name,revision:1,archivedAt:null,snapshot:s}};
 const source=make(uid(1),'/p/first'),target=make(uid(2),'https://example.org/target');
 const options=componentFamilySlotBindingOptions(catalog,f.id,source,site,'link-url');assert.equal(options.length,1);assert.equal(options[0].field,'href');assert.ok(!JSON.stringify(options).includes('/p/first'));
 assert.equal(componentFamilySlotBindingOptions(catalog,f.id,make(uid(1),'http://example.org'),site,'link-url').length,0);
 assert.equal(componentFamilySlotBindingOptions(catalog,f.id,source,site,'unknown').length,0);
 let slots=emptyComponentFamilySlots();
 for(const kind of ['plain-text','link-url']){
  slots=editComponentFamilySlots(slots,catalog,{type:'create',familyId:f.id,name:kind,kind},opts);const slotId=slots.families[0].slots.at(-1).id;
  for(const entry of [source,target])slots=editComponentFamilySlots(slots,catalog,{type:'bind',familyId:f.id,slotId,binding:verifiedComponentFamilySlotBinding(catalog,f.id,entry,site,entry.snapshot.clipboard.rootIds[0],kind)},opts);
 }
 assert.equal(isValidComponentFamilySlots(slots),true);assert.deepEqual(resolveComponentFamilySlotPairs(slots,catalog,f.id,source,target,site).map(p=>p.kind),['plain-text','link-url']);
 const bad=structuredClone(slots);bad.families[0].slots[1].bindings[0].field='text';assert.equal(isValidComponentFamilySlots(bad),false);
 const wrong=structuredClone(slots);wrong.families[0].slots[1].bindings[0].nodeType='heading';assert.equal(isValidComponentFamilySlots(wrong),false);
 assert.equal(resolveComponentFamilySlotPairs(slots,catalog,f.id,source,{...target,revision:2},site).length,0);
 const linkOnly=structuredClone(slots);linkOnly.families[0].slots.shift();
 const sourceCurrent={...source,revision:2},linkSlotId=linkOnly.families[0].slots[0].id;
 const currentBinding=verifiedComponentFamilySlotBinding(catalog,f.id,sourceCurrent,site,sourceCurrent.snapshot.clipboard.rootIds[0],'link-url');
 const retained=editComponentFamilySlots(linkOnly,catalog,{type:'bind',familyId:f.id,slotId:linkSlotId,binding:currentBinding},opts);
 assert.equal(retained.families[0].slots[0].bindings.length,3);
 for(const entry of [source,sourceCurrent])assert.equal(resolveComponentFamilySlotPairs(retained,catalog,f.id,entry,target,site)[0].source.masterRevision,entry.revision);
 assert.throws(()=>editComponentFamilySlots(retained,catalog,{type:'unbind',familyId:f.id,slotId:linkSlotId,componentId:source.id},opts),/pontos mesterverzió/);
 const removed=editComponentFamilySlots(retained,catalog,{type:'unbind',familyId:f.id,slotId:linkSlotId,componentId:source.id,masterRevision:2},opts);
 assert.equal(resolveComponentFamilySlotPairs(removed,catalog,f.id,source,target,site).length,1);assert.equal(resolveComponentFamilySlotPairs(removed,catalog,f.id,sourceCurrent,target,site).length,0);
 assert.equal(planComponentFamilySelection(catalog,[source,target],{id:'local',instance:{linked:true,libraryId:source.id,revision:1,canRefresh:false,canMerge:true,locallyModified:true}},linkOnly).available,true);
});

test('family slot capacity preserves existing exact revision rebinding and never silently evicts historical declarations',async()=>{
 const {editComponentFamilyRegistry,emptyComponentFamilyRegistry}=await import('../core/component-families.js');
 const {FAMILY_SLOT_LIMITS,isValidComponentFamilySlots,editComponentFamilySlots}=await import('../core/component-family-slots.js');
 const uid=n=>'84000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:uid(1),coordinates:[{axisId:axis.id,valueId:axis.values[0].id}]},opts).registry;
 const bind=masterRevision=>({componentId:uid(1),masterRevision,nodeId:'link-node',nodeType:'link',field:'href'}),slot={id:uid(9),name:'URL',kind:'link-url',bindings:Array.from({length:FAMILY_SLOT_LIMITS.bindings},(_,i)=>bind(i+1))};
 const registry={version:1,revision:1,families:[{familyId:f.id,slots:[slot]}]};assert.equal(isValidComponentFamilySlots(registry),true);
 const add=binding=>({type:'bind',familyId:f.id,slotId:slot.id,binding});
 assert.throws(()=>editComponentFamilySlots(registry,catalog,add(bind(33)),opts),/kapacitást/);
 assert.equal(editComponentFamilySlots(registry,catalog,add(bind(32)),opts).families[0].slots[0].bindings.length,32);
 const reduced=editComponentFamilySlots(registry,catalog,{type:'unbind',familyId:f.id,slotId:slot.id,componentId:uid(1),masterRevision:1},opts);
 const after=editComponentFamilySlots(reduced,catalog,add(bind(33)),opts);assert.deepEqual(after.families[0].slots[0].bindings.map(b=>b.masterRevision),Array.from({length:32},(_,i)=>i+2));
 const full={version:1,revision:1,families:[{familyId:f.id,slots:Array.from({length:FAMILY_SLOT_LIMITS.slots},(_,i)=>({id:uid(10+i),name:'Slot '+i,kind:'plain-text',bindings:[]}))}]};
 assert.throws(()=>editComponentFamilySlots(full,catalog,{type:'create',familyId:f.id,name:'Extra'},opts),/kapacitását/);
});

test('explicit batch slot bindings use one registry revision, preserve history, and reject partial invalid plans',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js');
 const {emptyComponentFamilySlots,editComponentFamilySlots}=await import('../core/component-family-slots.js');
 const uid=n=>'85000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy','Közepes']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 for(const [id,i] of [[uid(1),0],[uid(2),1],[uid(3),2]])catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]},opts).registry;
 const bind=(id,rev,node)=>({componentId:id,masterRevision:rev,nodeId:node,nodeType:'heading',field:'text'});
 let registry=editComponentFamilySlots(emptyComponentFamilySlots(),catalog,{type:'create',familyId:f.id,name:'Cím'},opts);const slotId=registry.families[0].slots[0].id;
 registry=editComponentFamilySlots(registry,catalog,{type:'bind',familyId:f.id,slotId,binding:bind(uid(1),1,'old')},opts);
 registry=editComponentFamilySlots(registry,catalog,{type:'bind',familyId:f.id,slotId,binding:bind(uid(3),1,'third')},opts);
 const original=structuredClone(registry),bindings=[bind(uid(1),2,'current'),bind(uid(2),1,'second')];
 const apply=list=>editComponentFamilySlots(registry,catalog,{type:'bind-many',familyId:f.id,slotId,bindings:list},opts);
 const next=apply(bindings);assert.equal(next.revision,registry.revision+1);assert.deepEqual(next.families[0].slots[0].bindings,[bind(uid(1),1,'old'),bind(uid(3),1,'third'),...bindings]);
 assert.deepEqual(registry,original);
 assert.throws(()=>apply([bindings[0],bind(uid(1),3,'duplicate')]),/egyedi/);
 assert.throws(()=>apply([bindings[0],bind(uid(9),1,'foreign')]),/aktív tag/);
 assert.throws(()=>apply([bindings[0],{...bindings[1],field:'mobile-font-size'}]));
 assert.throws(()=>apply([]),/egyedi/);assert.deepEqual(registry,original);
});

test('one-master multi-slot map is atomic and keeps nonselected and pinned bindings',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js'),{editComponentFamilySlots}=await import('../core/component-family-slots.js');
 const uid=n=>'85000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 for(const [id,i] of [[uid(1),0],[uid(2),1]])catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]},opts).registry;
 const bind=(id,rev,field,nodeId='link')=>({componentId:id,masterRevision:rev,nodeId,nodeType:'link',field});
 const registry={version:1,revision:7,families:[{familyId:f.id,slots:[{id:uid(10),name:'Cím',kind:'plain-text',bindings:[bind(uid(1),1,'text'),bind(uid(2),2,'text')]},{id:uid(11),name:'URL',kind:'link-url',bindings:[bind(uid(1),1,'href')]},{id:uid(12),name:'Vastagság',kind:'mobile-font-weight',bindings:[]},{id:uid(13),name:'Másik cím',kind:'plain-text',bindings:[bind(uid(1),2,'text','other-link')]}]}]};
 const before=structuredClone(registry),assignments=[{slotId:uid(10),binding:bind(uid(1),2,'text')},{slotId:uid(11),binding:bind(uid(1),2,'href')},{slotId:uid(12),binding:bind(uid(1),2,'mobile-font-weight')}],apply=values=>editComponentFamilySlots(registry,catalog,{type:'bind-master-map',familyId:f.id,assignments:values},opts);
 const next=apply(assignments);assert.equal(next.revision,8);for(let i=0;i<3;i++)assert.deepEqual(next.families[0].slots[i].bindings,[...registry.families[0].slots[i].bindings,assignments[i].binding]);assert.deepEqual(next.families[0].slots[3],registry.families[0].slots[3]);
 assert.throws(()=>apply([assignments[0],assignments[0]]),/egyedi/);assert.throws(()=>apply([assignments[0],{...assignments[1],binding:bind(uid(2),2,'href')}]),/pontos mesterverzióhoz/);assert.throws(()=>apply([assignments[0],{...assignments[1],binding:bind(uid(1),3,'href')}]),/pontos mesterverzióhoz/);assert.throws(()=>apply([assignments[0],{...assignments[1],slotId:uid(99)}]),/nem található/);
 assert.throws(()=>apply([assignments[0],{slotId:uid(13),binding:bind(uid(1),2,'text')}]),/Érvénytelen/);assert.throws(()=>apply([{slotId:uid(10),binding:bind(uid(99),2,'text')}]),/aktív tag/);assert.deepEqual(registry,before);
});

test('verified family coverage distinguishes exact valid, incompatible and unbound layers without content or mutations',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js'),{verifyComponentFamilySlotCoverage,componentFamilySlotBindingOptions}=await import('../core/component-family-slots.js');
 const uid=n=>'85000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:uid(1),coordinates:[{axisId:axis.id,valueId:axis.values[0].id}]},opts).registry;
 const snap=sourceSnapshot(),site=snap.clipboard.siteId,entry={id:uid(1),name:snap.name,revision:2,archivedAt:null,snapshot:snap};
 const option=componentFamilySlotBindingOptions(catalog,f.id,entry,site)[0],{name,...binding}=option;
 const registry={version:1,revision:1,families:[{familyId:f.id,slots:[{id:uid(10),name:'Valid',kind:'plain-text',bindings:[binding]},{id:uid(11),name:'Invalid',kind:'plain-text',bindings:[{...binding,nodeId:'missing-node'}]},{id:uid(12),name:'Unbound',kind:'plain-text',bindings:[]},{id:uid(13),name:'Weight',kind:'mobile-font-weight',bindings:[]}]}]};
 const before=JSON.stringify({registry,catalog,entry}),result=verifyComponentFamilySlotCoverage(registry,catalog,f.id,entry,site);
 assert.deepEqual(result.cells.map(c=>c.state),['verified','incompatible','assignable','no-layer']);assert.equal(result.cells[0].optionCount,result.cells[2].optionCount);assert.equal(result.cells[3].optionCount,0);assert.deepEqual(Object.keys(result.cells[0]),['slotId','state','optionCount']);assert.equal(JSON.stringify({registry,catalog,entry}),before);
 assert.throws(()=>verifyComponentFamilySlotCoverage(registry,catalog,f.id,{...entry,id:uid(99)},site));assert.throws(()=>verifyComponentFamilySlotCoverage(registry,catalog,f.id,entry,'foreign-site'));
});

test('family slot coverage reports exact current, historical, missing and unavailable master declarations',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js');
 const {summarizeComponentFamilySlotCoverage}=await import('../core/component-family-slots.js');
 const uid=n=>'86000000-0000-4000-8000-'+String(n).padStart(12,'0');let seq=40;const opts={makeId:()=>uid(seq++)};
 let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy','Közepes']},opts).registry;const f=catalog.families[0],axis=f.axes[0];
 for(const [id,i] of [[uid(1),0],[uid(2),1],[uid(3),2]])catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]},opts).registry;
 const bind=(id,rev,field)=>({componentId:id,masterRevision:rev,nodeId:'layer',nodeType:'heading',field});
 const registry={version:1,revision:2,families:[{familyId:f.id,slots:[{id:uid(4),name:'Title',kind:'plain-text',bindings:[bind(uid(1),1,'text'),bind(uid(1),2,'text'),bind(uid(2),1,'text'),bind(uid(3),1,'text')]},{id:uid(5),name:'Phone font',kind:'mobile-font-size',bindings:[bind(uid(1),1,'mobile-font-size')]}]}]};
 const items=[{id:uid(1),name:'Own A',revision:2,archivedAt:null},{id:uid(2),name:'Own B',revision:2,archivedAt:null},{id:uid(3),name:'Archived',revision:1,archivedAt:'2026-01-01'},{id:uid(9),name:'Other family',revision:1,archivedAt:null}];
 const before=JSON.stringify({registry,catalog,items}),board=summarizeComponentFamilySlotCoverage(registry,catalog,f.id,items);
 assert.deepEqual([board.current,board.total,board.unavailable],[1,4,1]);
 assert.deepEqual(board.members.map(m=>m.cells.map(c=>[c.state,c.previousCount])),[[['current',1],['historical',1]],[['historical',1],['missing',0]],[['unavailable',1],['unavailable',0]]]);
 assert.ok(!JSON.stringify(board).includes('Other family'));assert.ok(!JSON.stringify(board).includes('nodeId'));
 assert.equal(summarizeComponentFamilySlotCoverage(registry,catalog,uid(9),items),null);
 assert.equal(summarizeComponentFamilySlotCoverage(registry,catalog,f.id,[...items,items[0]]).members[0].available,false);
 assert.equal(JSON.stringify({registry,catalog,items}),before);
});

test('portable family blueprint carries only names and axes, creates fresh empty family atomically',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry,createComponentFamilyBlueprint,parseComponentFamilyBlueprint,isValidComponentFamilyBlueprint,FAMILY_BLUEPRINT_MAX_BYTES}=await import('../core/component-families.js');
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');let i=100;const options={makeId:()=>uid(i++)};const edit=(r,a)=>editComponentFamilyRegistry(r,a,options).registry;
 let r=edit(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']});const f=r.families[0];r=edit(r,{type:'add-axis',familyId:f.id,axisLabel:'Téma',values:['Világos','Sötét']});
 r=edit(r,{type:'set-member',familyId:f.id,componentId:uid(1),coordinates:r.families[0].axes.map(a=>({axisId:a.id,valueId:a.values[0].id}))});const before=JSON.stringify(r),value=createComponentFamilyBlueprint(r,f.id);
 const expected={format:'youfreely-component-family-blueprint',version:1,name:'CTA',axes:[{label:'Méret',values:['Kicsi','Nagy']},{label:'Téma',values:['Világos','Sötét']}]};assert.deepEqual(value,expected);assert.deepEqual(parseComponentFamilyBlueprint(JSON.stringify(value)),expected);assert.ok(!JSON.stringify(value).includes(uid(1)));assert.ok(!JSON.stringify(value).includes(f.id));
 assert.throws(()=>edit(r,{type:'import-blueprint',name:'cta',blueprint:value}));assert.throws(()=>editComponentFamilyRegistry(r,{type:'import-blueprint',name:'Másolat',blueprint:value},{makeId:()=>f.id}));
 const result=editComponentFamilyRegistry(r,{type:'import-blueprint',name:'Másolat',blueprint:value},options);assert.equal(result.registry.revision,r.revision+1);assert.equal(JSON.stringify(r),before);assert.deepEqual(result.registry.families[0],r.families[0]);const imported=result.registry.families[1];assert.equal(result.selected,imported.id);assert.deepEqual(imported.members,[]);assert.deepEqual(createComponentFamilyBlueprint(result.registry,imported.id),{...value,name:'Másolat'});
 const ids=x=>[x.id,...x.axes.flatMap(a=>[a.id,...a.values.map(v=>v.id)])];assert.equal(new Set([...ids(r.families[0]),...ids(imported)]).size,ids(r.families[0]).length+ids(imported).length);
 for(const invalid of [{...value,version:2},{...value,members:[]},{...value,siteId:'secret'},{...value,axes:[{label:'X',values:['Á','a']}]},{...value,axes:[{label:'X',values:['1','2'],id:uid(2)}]},{...value,axes:[]},{...value,axes:[{label:'X',values:['<b>','safe']}]},{...value,axes:[{label:'X',values:['A','B']},{label:'x',values:['C','D']}]}]){assert.equal(isValidComponentFamilyBlueprint(invalid),false);assert.throws(()=>parseComponentFamilyBlueprint(JSON.stringify(invalid)));assert.throws(()=>edit(r,{type:'import-blueprint',name:'Másolat',blueprint:invalid}));}
 assert.throws(()=>parseComponentFamilyBlueprint(' '.repeat(FAMILY_BLUEPRINT_MAX_BYTES+1)));assert.throws(()=>parseComponentFamilyBlueprint('bad JSON'));
});

test('finite family combination matrix distinguishes empty, occupied and unavailable without writing or exposing foreign names',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry,summarizeComponentFamilyCombinations}=await import('../core/component-families.js');const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');let i=100;const options={makeId:()=>uid(i++)};const edit=(r,a)=>editComponentFamilyRegistry(r,a,options).registry;
 let r=edit(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']});const f=r.families[0];r=edit(r,{type:'add-axis',familyId:f.id,axisLabel:'Téma',values:['Világos','Sötét']});const axes=r.families[0].axes;const coords=(a,b)=>[{axisId:axes[0].id,valueId:axes[0].values[a].id},{axisId:axes[1].id,valueId:axes[1].values[b].id}];
 r=edit(r,{type:'set-member',familyId:f.id,componentId:uid(1),coordinates:coords(0,0)});r=edit(r,{type:'set-member',familyId:f.id,componentId:uid(2),coordinates:coords(1,1)});const before=JSON.stringify(r);
 const items=[{id:uid(1),name:'Own active',revision:2,archivedAt:null},{id:uid(2),name:'Archived label',revision:1,archivedAt:'old'},{id:uid(3),name:'Foreign label',revision:1,archivedAt:null}];const m=summarizeComponentFamilyCombinations(r,f.id,items);assert.deepEqual([m.total,m.occupied,m.empty,m.unavailable],[4,1,2,1]);assert.deepEqual(m.rows.map(x=>x.state),['occupied','empty','empty','unavailable']);assert.equal(m.rows.at(-1).componentName,null);assert.equal(m.rows.at(-1).componentId,null);assert.ok(!JSON.stringify(m).includes('Foreign label'));assert.ok(!JSON.stringify(m).includes('Archived label'));
 const filtered=summarizeComponentFamilyCombinations(r,f.id,items,{[axes[0].id]:axes[0].values[1].id});assert.equal(filtered.rows.length,2);assert.deepEqual(filtered.rows.map(x=>x.state),['empty','unavailable']);assert.equal(filtered.total,4);assert.equal(summarizeComponentFamilyCombinations(r,f.id,items,{[uid(99)]:uid(98)}),null);assert.equal(summarizeComponentFamilyCombinations(r,f.id,[items[0],items[0]]).occupied,0);assert.equal(JSON.stringify(r),before);
 const empty=summarizeComponentFamilyCombinations(r,f.id,items,{},'empty');assert.deepEqual(empty.rows.map(x=>x.state),['empty','empty']);assert.deepEqual([empty.total,empty.occupied,empty.empty,empty.unavailable],[4,1,2,1]);assert.equal(summarizeComponentFamilyCombinations(r,f.id,items,{[axes[0].id]:axes[0].values[1].id},'occupied').rows.length,0);assert.equal(summarizeComponentFamilyCombinations(r,f.id,items,{},'forged'),null);assert.equal(summarizeComponentFamilyCombinations(r,f.id,items,{},'unavailable').rows[0].componentName,null);assert.equal(JSON.stringify(r),before);
 let max=emptyComponentFamilyRegistry();const values=Array.from({length:8},(_,n)=>'V'+n);max=edit(max,{type:'create',name:'Max',axisLabel:'A',values});const id=max.families[0].id;max=edit(max,{type:'add-axis',familyId:id,axisLabel:'B',values});max=edit(max,{type:'add-axis',familyId:id,axisLabel:'C',values});assert.equal(summarizeComponentFamilyCombinations(max,id,[]).rows.length,512);
});

test('v2 portable family blueprint exports empty typed declarations only and plans one revision each with fresh IDs',async()=>{
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../core/component-families.js'),{emptyComponentFamilySlots,editComponentFamilySlots}=await import('../core/component-family-slots.js');const {createComponentFamilyBlueprintV2,parsePortableFamilyBlueprint,isValidComponentFamilyBlueprintV2,planComponentFamilyBlueprintV2Import,matchesComponentFamilyBlueprintV2Receipt}=await import('../core/component-family-blueprint.js');
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');let i=100;const options={makeId:()=>uid(i++)};let catalog=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'CTA',axisLabel:'Méret',values:['Kicsi','Nagy']},options).registry;const f=catalog.families[0];catalog=editComponentFamilyRegistry(catalog,{type:'set-member',familyId:f.id,componentId:uid(1),coordinates:[{axisId:f.axes[0].id,valueId:f.axes[0].values[0].id}]},options).registry;
 const registry={version:1,revision:1,families:[{familyId:f.id,slots:[{id:uid(200),name:'Felirat',kind:'plain-text',bindings:[{componentId:uid(1),masterRevision:1,nodeId:'node-A',nodeType:'text',field:'text'}]},{id:uid(201),name:'Lekerekítés',kind:'mobile-border-radius',bindings:[]}]}]};
 const bp=createComponentFamilyBlueprintV2(catalog,registry,f.id);assert.deepEqual(bp,{format:'youfreely-component-family-blueprint',version:2,name:'CTA',axes:[{label:'Méret',values:['Kicsi','Nagy']}],slots:[{name:'Felirat',kind:'plain-text'},{name:'Lekerekítés',kind:'mobile-border-radius'}]});assert.ok(!JSON.stringify(bp).includes(uid(1)));assert.ok(!JSON.stringify(bp).includes('node-A'));assert.deepEqual(parsePortableFamilyBlueprint(JSON.stringify(bp)),bp);
 const result=planComponentFamilyBlueprintV2Import(catalog,registry,bp,'Másolat',options);assert.equal(result.catalog.revision,catalog.revision+1);assert.equal(result.registry.revision,registry.revision+1);assert.deepEqual(result.catalog.families[0],catalog.families[0]);assert.deepEqual(result.registry.families[0],registry.families[0]);assert.deepEqual(result.catalog.families[1].members,[]);assert.ok(result.registry.families[1].slots.every(s=>s.bindings.length===0));assert.equal(matchesComponentFamilyBlueprintV2Receipt(catalog,registry,result,bp,'Másolat'),true);
 assert.equal(isValidComponentFamilyBlueprintV2({...bp,slots:Array.from({length:16},(_,i)=>({name:'S'+i,kind:'plain-text'}))}),true);
 const reordered={slots:bp.slots,name:bp.name,axes:bp.axes,version:2,format:bp.format};assert.equal(matchesComponentFamilyBlueprintV2Receipt(catalog,registry,result,reordered,'Másolat'),true);
 for(const invalid of [{...bp,slots:[]},{...bp,slots:[{name:'X',kind:'text'}]},{...bp,slots:[{name:'X',kind:'plain-text',bindings:[]}]},{...bp,slots:[{name:'X',kind:'plain-text',id:uid(9)}]},{...bp,slots:[{name:'Á',kind:'plain-text'},{name:'a',kind:'link-url'}]},{...bp,slots:Array.from({length:17},(_,i)=>({name:'S'+i,kind:'plain-text'}))},{...bp,siteId:'private'}]){assert.equal(isValidComponentFamilyBlueprintV2(invalid),false);assert.throws(()=>parsePortableFamilyBlueprint(JSON.stringify(invalid)));assert.throws(()=>planComponentFamilyBlueprintV2Import(catalog,registry,invalid,'Más',options));}
 assert.throws(()=>planComponentFamilyBlueprintV2Import(catalog,registry,bp,'CTA',options));assert.throws(()=>planComponentFamilyBlueprintV2Import(catalog,registry,bp,'Más',{makeId:()=>f.id}));const bad=structuredClone(result);bad.registry.families[1].slots[0].bindings=registry.families[0].slots[0].bindings;assert.equal(matchesComponentFamilyBlueprintV2Receipt(catalog,registry,bad,bp,'Másolat'),false);
});

test('sixteen slots per family retain 64 site declarations and 256 total bindings bounds',async()=>{
 const {FAMILY_SLOT_LIMITS,isValidComponentFamilySlots}=await import('../core/component-family-slots.js');
 const uid=n=>'85000000-0000-4000-8000-'+String(n).padStart(12,'0');
 assert.deepEqual([FAMILY_SLOT_LIMITS.slots,FAMILY_SLOT_LIMITS.totalSlots,FAMILY_SLOT_LIMITS.totalBindings,FAMILY_SLOT_LIMITS.bytes],[16,64,256,48000]);
 const family=(n,count)=>({familyId:uid(n+1),slots:Array.from({length:count},(_,i)=>({id:uid(1000+n*16+i),name:'S'+i,kind:'plain-text',bindings:[]}))});
 const full={version:1,revision:1,families:Array.from({length:4},(_,n)=>family(n,16))};assert.equal(isValidComponentFamilySlots(full),true);
 assert.equal(isValidComponentFamilySlots({...full,families:[...full.families,family(4,1)]}),false);
 const tooMany=structuredClone(full);tooMany.families[0].slots.push({id:uid(9999),name:'Extra',kind:'plain-text',bindings:[]});assert.equal(isValidComponentFamilySlots(tooMany),false);
 const bound=structuredClone(full);for(const [f,family] of bound.families.entries())for(const [i,slot] of family.slots.entries())slot.bindings=Array.from({length:4},(_,n)=>({componentId:uid(5000+f*4+n),masterRevision:1,nodeId:'layer-'+i,nodeType:'heading',field:'text'}));
 assert.equal(isValidComponentFamilySlots(bound),true);bound.families[0].slots[0].bindings.push({componentId:uid(9998),masterRevision:1,nodeId:'extra',nodeType:'heading',field:'text'});assert.equal(isValidComponentFamilySlots(bound),false);
});

test('no-code slot-kind filter matches accent-insensitive terms and exact device scope without altering choices',async()=>{
 const {filterComponentFamilySlotKindOptions}=await import('../ui/component-family-slot-library.js');
 const options=[['plain-text','Szöveg'],['desktop-border-color','Asztali szegélyszín (HEX)'],['mobile-border-style','Telefonos szegélystílus'],['mobile-border-width','Telefonos szegélyvastagság'],['tablet-font-size','Tablet betűméret']];const before=JSON.stringify(options);
 assert.deepEqual(filterComponentFamilySlotKindOptions(options,'SZEGELY mobil').map(x=>x[0]),['mobile-border-style','mobile-border-width']);assert.deepEqual(filterComponentFamilySlotKindOptions(options,'betumeret','tablet'),[options[4]]);assert.deepEqual(filterComponentFamilySlotKindOptions(options,'szegely','desktop'),[options[1]]);assert.deepEqual(filterComponentFamilySlotKindOptions(options,'','universal'),[options[0]]);assert.deepEqual(filterComponentFamilySlotKindOptions(options,'missing'),[]);assert.deepEqual(filterComponentFamilySlotKindOptions(options,'','unknown'),[]);assert.equal(JSON.stringify(options),before);
});

test('master map filters keep staged, saved and unavailable rows distinct without changing selections',async()=>{
 const {filterComponentFamilyMasterMapRows}=await import('../ui/component-family-slot-library.js');const rows=[{slotId:'a',name:'Szöveg',kind:'plain-text',options:[{}],current:'node'},{slotId:'b',name:'Telefonos szegély',kind:'mobile-border-style',options:[{}]},{slotId:'c',name:'Hiányzó',kind:'desktop-text-color',options:[]},{slotId:'d',name:'Tablet méret',kind:'tablet-font-size',options:[{}]}],selected={b:'node-b',d:'node-d'};const before=JSON.stringify([rows,selected]);const ids=(query,mode)=>filterComponentFamilyMasterMapRows(rows,selected,query,mode).map(r=>r.slotId);assert.deepEqual(ids('','current'),['a']);assert.deepEqual(ids('','unbound'),['b','d']);assert.deepEqual(ids('','incompatible'),['c']);assert.deepEqual(ids('','staged'),['b','d']);assert.deepEqual(ids('szegely','staged'),['b']);assert.deepEqual(ids('tablet meret','all'),['d']);assert.deepEqual(ids('','unknown'),[]);assert.equal(JSON.stringify([rows,selected]),before);
});

test('portable combination CSV reports filtered labels only, neutralizes formulas and hides unavailable master identity',async()=>{
 const {createComponentFamilyCombinationCsv}=await import('../core/component-families.js');const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const axes=[{id:uid(1),label:'@tengely',values:[{id:uid(2),label:'V;"egy"'},{id:uid(3),label:'-ketto'}]},{id:uid(4),label:'Méret',values:[{id:uid(5),label:'S'},{id:uid(6),label:'L'}]}],coords=(a,b)=>[{axisId:axes[0].id,valueId:axes[0].values[a].id},{axisId:axes[1].id,valueId:axes[1].values[b].id}],family={id:uid(10),name:'=Csalad',axes,members:[{componentId:uid(20),coordinates:coords(0,0)},{componentId:uid(21),coordinates:coords(0,1)}]},registry={version:1,revision:1,families:[family]},items=[{id:uid(20),name:'+Aktiv',revision:1,archivedAt:null},{id:uid(21),name:'SECRET archived master',revision:1,archivedAt:'2026-01-01'}];const before=JSON.stringify([registry,items]);
 const full=createComponentFamilyCombinationCsv(registry,family.id,items);assert.equal(full.charCodeAt(0),0xfeff);assert.equal(full.trim().split('\r\n').length,5);assert.match(full,/"'@tengely"/);assert.match(full,/"'=Csalad"/);assert.match(full,/"V;""egy"""/);assert.match(full,/"'\+Aktiv"/);assert.match(full,/"'-ketto"/);assert.match(full,/"Nem elérhető";""/);assert.doesNotMatch(full,/SECRET|81000000/);const filtered=createComponentFamilyCombinationCsv(registry,family.id,items,{[axes[0].id]:axes[0].values[1].id});assert.equal(filtered.trim().split('\r\n').length,3);assert.doesNotMatch(filtered,/Aktiv|Nem elérhető/);const missing=createComponentFamilyCombinationCsv(registry,family.id,items,{},'unavailable');assert.equal(missing.trim().split('\r\n').length,2);assert.match(missing,/"Nem elérhető";""/);assert.doesNotMatch(missing,/SECRET|Aktiv|81000000/);assert.throws(()=>createComponentFamilyCombinationCsv(registry,family.id,items,{},'forged'));assert.throws(()=>createComponentFamilyCombinationCsv(registry,family.id,items,{bad:'bad'}));assert.equal(JSON.stringify([registry,items]),before);
});
