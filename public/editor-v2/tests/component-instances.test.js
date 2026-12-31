import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,createPage,createNode} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261205-studio-tools-v1';
import {execute} from '../core/commands.js?v=20261205-studio-tools-v1';
import {captureEditorBlock,captureEditorSelection,listEditorBlocks} from '../core/editor-blocks.js?v=20261205-studio-tools-v1';
import {validateLibrarySnapshot,createPortableComponentTransfer,validatePortableComponentTransfer,materializePortableComponentTransfer,validateLibraryEntry,getLibraryInstanceState,compareLibraryInstance,compareLibraryInstanceAlternative,compareLibraryInstanceBatch,assertLibraryInstanceBatchExpectation,COMPONENT_BATCH_REFRESH_LIMIT,libraryInstanceFingerprint,isLinkedComponentInstance,LIBRARY_SNAPSHOT_MAX_BYTES} from '../core/component-instances.js';
import {hasPublicNodeCapability} from '../core/capability-matrix.js?v=20261205-studio-tools-v1';
import {validatePageForPublication} from '../core/authored-content.js?v=20261216-safe-svg-v1';
import {createNodeClipboard} from '../core/node-clipboard.js?v=20261201-edt038-site-clipboard-v2';

const site='site-library-test';
const command=(state,type,payload={})=>execute(state,{type,payload});
const stateAtSite=(siteId=site)=>{
  const document=createDocument(createPage(),{modern:true});document.siteId=siteId;
  return createEditorState(document);
};
function source(templateId='creator-hero'){
  const state=stateAtSite();
  command(state,'block.insert',{templateId,parentId:activePage(state).rootId});
  const nodeId=state.selection.primaryId;
  return {state,nodeId,snapshot:captureEditorBlock(state.document,nodeId)};
}
function libraryEntry(snapshot,revision=1,id=crypto.randomUUID()){
  const canonical=validateLibrarySnapshot(snapshot,site);
  return {id,name:canonical.name,revision,archivedAt:null,snapshot:canonical};
}
function linked(state,entry,parentId=activePage(state).rootId){
  command(state,'block.insert-library',{entry,parentId,mode:'linked'});
  return state.selection.primaryId;
}
function below(page,id){return [page.nodes[id],...page.nodes[id].children.flatMap(child=>below(page,child))]}
function unchanged(state,callback,match){
  const before=structuredClone({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence});
  assert.throws(callback,match);
  assert.deepEqual({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence},before);
}
function mutate(snapshot,callback){
  const copy=structuredClone(snapshot),root=copy.clipboard.nodes[copy.clipboard.rootIds[0]];
  callback(copy,root);return copy;
}

test('library persists only canonical, same-site typed detached snapshots; source page metadata is removed',()=>{
  for(const item of listEditorBlocks()){
    const {snapshot}=source(item.id);
    const bytes=JSON.stringify(snapshot);
    const canonical=validateLibrarySnapshot(snapshot,site);
    assert.equal(canonical.clipboard.siteId,site);
    assert.equal(canonical.clipboard.pageId,'library-snapshot');
    assert.equal(canonical.clipboard.nodes[canonical.clipboard.rootIds[0]].parentId,null);
    assert.equal(JSON.stringify(snapshot),bytes,'validation never mutates the selected Page Model copy');
    assert.deepEqual(validateLibrarySnapshot(canonical,site),canonical,'normalization is idempotent');
    assert.ok(new TextEncoder().encode(JSON.stringify(canonical)).length<=LIBRARY_SNAPSHOT_MAX_BYTES);
  }
  const state=stateAtSite();
  command(state,'element.add',{type:'container',parentId:activePage(state).rootId});const container=state.selection.primaryId;
  command(state,'element.add',{type:'text',parentId:container,props:{text:'Régi szerkeszthető szöveg'}});
  command(state,'element.add',{type:'image',parentId:container,authored:true,props:{assetId:'11111111-2222-4333-8444-555555555555',alt:'Kép'}});
  command(state,'element.add',{type:'form',parentId:container,authored:true,props:{formId:'22222222-3333-4444-8555-666666666666',formBindingVersion:1}});
  command(state,'element.add',{type:'live',parentId:container,authored:true,props:{channelLogin:'test_creator'}});
  const canonical=validateLibrarySnapshot(captureEditorBlock(state.document,container),site);
  assert.ok(Object.values(canonical.clipboard.nodes).some(n=>n.type==='form'&&n.props.formId));
  assert.ok(Object.values(canonical.clipboard.nodes).some(n=>n.type==='image'&&n.props.assetId));
  assert.ok(Object.values(canonical.clipboard.nodes).some(n=>n.type==='live'&&n.props.channelLogin==='test_creator'));
});

test('persistent snapshot guards site, schema, bounds, executable data, hidden metadata, private URLs and references',()=>{
  const {snapshot}=source();
  assert.throws(()=>validateLibrarySnapshot(snapshot,'foreign-site'),/webhelyen/);
  assert.throws(()=>validateLibrarySnapshot(snapshot,null),/webhely-azonosító/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,s=>s.version=2),site),/ismeretlen/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,s=>s.extra='private'),site),/komponensmező/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(_,root)=>root.metadata.apiToken='secret'),site),/komponensmező/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(_,root)=>root.props.hiddenToken='secret'),site),/tartalommező/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(_,root)=>root.style.background='url(https://evil.invalid/private)'),site),/Tiltott/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(_,root)=>root.dataBindings.apiKey='secret'),site),/komponensmező/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(_,root)=>root.props.text='<script>alert(1)</script>'),site),/Futtatható kód/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(_,root)=>root.type='code'),site),/nem támogatott/);
  const dangerous=mutate(snapshot,(_,root)=>Object.defineProperty(root.props,'__proto__',{value:{polluted:true},enumerable:true,writable:true}));
  assert.throws(()=>validateLibrarySnapshot(dangerous,site),/JSON-kulcs/);
  assert.equal({}.polluted,undefined);
  const state=stateAtSite();
  command(state,'element.add',{type:'link',parentId:activePage(state).rootId,authored:true,props:{text:'Teszt',href:'https://example.com'}});
  const href=captureEditorBlock(state.document,state.selection.primaryId);
  for(const url of ['/api/admin/editor','/%2561pi%252fadmin%252fmedia?id=123','https://example.com/private?access_token=secret',
    'https://storage.example/file?sig=secret','javascript:alert(1)','#outside']){
    assert.throws(()=>validateLibrarySnapshot(mutate(href,(_,root)=>root.props.href=url),site),undefined,url);
  }
  const fragment=mutate(snapshot,(s,root)=>{
    const button=Object.values(s.clipboard.nodes).find(n=>n.type==='button');button.interactions[0].targetId='outside';
  });
  assert.throws(()=>validateLibrarySnapshot(fragment,site),/komponensen belül/);
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(s,root)=>root.children.push(root.id)),site),/sérült/);
  const big=stateAtSite();
  command(big,'element.add',{type:'section',parentId:activePage(big).rootId});const parent=big.selection.primaryId;
  for(let i=0;i<5;i++)command(big,'element.add',{type:'text',parentId:parent,props:{text:'🎮'.repeat(9000)}});
  assert.throws(()=>validateLibrarySnapshot(captureEditorBlock(big.document,parent),site),/160 KB/,'UTF-8 bytes, not just character count, are bounded');
});

test('persistent copies and linked revisions are independent; a saved/reloaded pinned baseline remains clean',()=>{
  const entry=libraryEntry(source().snapshot),state=stateAtSite(),root=activePage(state).rootId;
  command(state,'block.insert-library',{entry,parentId:root,mode:'copy'});
  const copyId=state.selection.primaryId;
  const instanceId=linked(state,entry);
  const page=activePage(state),copy=page.nodes[copyId],instance=page.nodes[instanceId];
  assert.equal(copy.component,null);
  assert.equal(isLinkedComponentInstance(instance),true);
  assert.ok(hasPublicNodeCapability(instance));
  assert.ok(hasPublicNodeCapability({...instance,component:null}),'public redaction keeps ordinary detached rendering');
  assert.equal(state.history.past.length,2);
  assert.equal(state.document.revision,2);
  assert.equal(activePage(state).status,'draft');
  assert.ok(below(page,instanceId).every(node=>!below(page,copyId).some(other=>other.id===node.id)));
  const persisted=createEditorState(JSON.parse(JSON.stringify(state.document)));
  assert.equal(getLibraryInstanceState(persisted.document,instanceId).locallyModified,false);
  assert.equal(getLibraryInstanceState(persisted.document,instanceId).canRefresh,true);
  assert.doesNotThrow(()=>validatePageForPublication(activePage(persisted)));
  assert.throws(()=>captureEditorBlock(state.document,instanceId),/nem támogatott/,'a linked instance must be detached first');
  command(state,'element.duplicate',{nodeId:instanceId});
  const duplicate=activePage(state).nodes[state.selection.primaryId];
  assert.equal(duplicate.component,null,'normal duplication creates an independent copy');
  const clipboard=createNodeClipboard(activePage(state),[instanceId],{siteId:site});
  command(state,'element.paste',{clipboard,parentId:root});
  assert.equal(activePage(state).nodes[state.selection.primaryId].component,null,'normal paste creates an independent copy');
  const destination=stateAtSite();const crossId=linked(destination,entry);
  assert.equal(getLibraryInstanceState(destination.document,crossId).libraryId,entry.id);
  const foreign=stateAtSite('other');
  unchanged(foreign,()=>linked(foreign,entry),/webhelyen/);
});

test('comparison reports new revision content/structure/style, explicit refresh preserves wrapper and is one undoable command',()=>{
  const original=source(),entry=libraryEntry(original.snapshot),state=stateAtSite(),instanceId=linked(state,entry);
  const oldChildren=below(activePage(state),instanceId).slice(1).map(node=>node.id);
  const next=mutate(original.snapshot,(s,root)=>{
    const title=Object.values(s.clipboard.nodes).find(node=>node.type==='heading');
    title.props.text='Új főcím';title.style.color='#ffffff';
    const extra=createNode('text',{parentId:root.id,props:{text:'Új tartalom'}});
    s.clipboard.nodes[extra.id]=extra;root.children.push(extra.id);
  });
  const latest=libraryEntry(next,2,entry.id);
  const comparison=compareLibraryInstance(state.document,instanceId,latest);
  assert.equal(comparison.revision,1);assert.equal(comparison.latestRevision,2);
  assert.equal(comparison.updateAvailable,true);assert.equal(comparison.canRefresh,true);
  assert.equal(comparison.structureChanged,true);assert.equal(comparison.contentChanged,true);assert.equal(comparison.styleChanged,true);
  assert.equal(comparison.latestNodeCount,comparison.currentNodeCount+1);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:instanceId,entry:latest}),/megerősítés/);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:instanceId,entry,confirm:true}),/újabb/);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:instanceId,entry:{...latest,id:crypto.randomUUID()},confirm:true}),/tartozó/);

  // Other actions may target the stable instance wrapper itself. Refresh
  // preserves that identity and the external action remains valid.
  command(state,'element.add',{type:'button',parentId:activePage(state).rootId,authored:true,props:{text:'Példányhoz'}});
  const externalId=state.selection.primaryId;
  command(state,'element.update',{nodeId:externalId,patch:{interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:instanceId}]}});
  command(state,'selection.set',{ids:[instanceId],primaryId:instanceId});
  const before=structuredClone(state.document),historyCount=state.history.past.length;
  const expectedSource=compareLibraryInstance(state.document,instanceId,latest).expectation;
  command(state,'block.refresh-library',{nodeId:instanceId,entry:latest,confirm:true,expectedSource});
  assert.equal(state.selection.primaryId,instanceId);
  assert.equal(state.history.past.length,historyCount+1);
  assert.equal(getLibraryInstanceState(state.document,instanceId).revision,2);
  assert.equal(getLibraryInstanceState(state.document,instanceId).locallyModified,false);
  assert.equal(activePage(state).nodes[externalId].interactions[0].targetId,instanceId);
  assert.ok(oldChildren.every(id=>!activePage(state).nodes[id]),'every old internal child ID was replaced');
  assert.ok(below(activePage(state),instanceId).some(node=>node.props.text==='Új főcím'));
  command(state,'history.undo');assert.deepEqual(state.document,before);
  assert.equal(getLibraryInstanceState(state.document,instanceId).revision,1);
  command(state,'history.redo');assert.equal(getLibraryInstanceState(state.document,instanceId).revision,2);
  const content=structuredClone(below(activePage(state),instanceId));
  command(state,'block.detach-library',{nodeId:instanceId});
  assert.equal(getLibraryInstanceState(state.document,instanceId).linked,false);
  content[0].component=null;
  assert.deepEqual(below(activePage(state),instanceId),content,'detach changes only the link metadata');
  command(state,'history.undo');assert.ok(getLibraryInstanceState(state.document,instanceId).linked);
});

test('refresh cannot discard local edits, replace externally referenced children, nested instances or locked sections',()=>{
  const entry=libraryEntry(source().snapshot),latest=libraryEntry(entry.snapshot,2,entry.id),state=stateAtSite();
  command(state,'element.add',{type:'container',parentId:activePage(state).rootId});
  const outer=state.selection.primaryId,instanceId=linked(state,entry,outer);
  unchanged(state,()=>linked(state,entry,instanceId),/Kapcsolt példány/);
  const title=below(activePage(state),instanceId).find(node=>node.type==='heading');
  command(state,'content.properties.set',{nodeId:title.id,patch:{text:'Helyi változtatás'}});
  assert.equal(getLibraryInstanceState(state.document,instanceId).locallyModified,true);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:instanceId,entry:latest,confirm:true}),/helyileg módosult/);
  command(state,'history.undo');assert.equal(getLibraryInstanceState(state.document,instanceId).locallyModified,false);
  command(state,'element.lock.set',{nodeId:outer,locked:true});
  assert.equal(getLibraryInstanceState(state.document,instanceId).canRefresh,false);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:instanceId,entry:latest,confirm:true}),/locked/);
  command(state,'history.undo');
  command(state,'element.add',{type:'button',parentId:activePage(state).rootId,authored:true,props:{text:'Főcímhez'}});
  const external=state.selection.primaryId;
  command(state,'element.update',{nodeId:external,patch:{interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:title.id}]}});
  assert.match(getLibraryInstanceState(state.document,instanceId).reason,/oldalinterakció/);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:instanceId,entry:latest,confirm:true}),/oldalinterakció/);

  const anchored=source();
  const panel=below(activePage(anchored.state),anchored.nodeId).find(n=>n.name==='Közösségi tér');
  command(anchored.state,'accessibility.set',{nodeId:panel.id,patch:{id:'community-panel'}});
  const anchorEntry=libraryEntry(captureEditorBlock(anchored.state.document,anchored.nodeId));
  const destination=stateAtSite(),anchorInstance=linked(destination,anchorEntry);
  const anchorState=getLibraryInstanceState(destination.document,anchorInstance);
  assert.equal(anchorState.locallyModified,false);
  assert.equal(anchorState.canRefresh,false);
  assert.match(anchorState.reason,/horgony/);
  unchanged(destination,()=>command(destination,'block.refresh-library',{nodeId:anchorInstance,entry:{...anchorEntry,revision:2},confirm:true}),/horgony/);
});


test('switch compares a different active component, pins its independent revision, preserves wrapper placement and one undo',()=>{
  const original=source(),entry=libraryEntry(original.snapshot,5),state=stateAtSite(),root=activePage(state).rootId;
  const targetSnapshot=mutate(original.snapshot,(s,root)=>{
    s.name='Alternatív hero';
    const title=Object.values(s.clipboard.nodes).find(node=>node.type==='heading');
    title.props.text='Alternatív főcím';title.style.color='#ffffff';
    const extra=createNode('text',{parentId:root.id,props:{text:'További elem'}});
    s.clipboard.nodes[extra.id]=extra;root.children.push(extra.id);
  });
  const target=libraryEntry(targetSnapshot,1),entryBefore=structuredClone(entry),targetBefore=structuredClone(target);
  command(state,'element.add',{type:'container',parentId:root});const parentId=state.selection.primaryId;
  const otherInstance=linked(state,entry,parentId),instanceId=linked(state,entry,parentId);
  command(state,'block.insert-library',{entry,parentId,mode:'copy'});const copyId=state.selection.primaryId;
  command(state,'element.add',{type:'button',parentId:root,authored:true,props:{text:'Példányhoz'}});const externalId=state.selection.primaryId;
  command(state,'element.update',{nodeId:externalId,patch:{interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:instanceId}]}});
  command(state,'selection.set',{ids:[instanceId],primaryId:instanceId});
  const before=structuredClone(state.document),otherBefore=structuredClone(below(activePage(state),otherInstance)),copyBefore=structuredClone(below(activePage(state),copyId)),orderBefore=[...activePage(state).nodes[parentId].children],historyBefore=state.history.past.length;
  const comparison=compareLibraryInstanceAlternative(state.document,instanceId,target);
  assert.equal(comparison.canSwitch,true);
  assert.equal(comparison.libraryId,entry.id);assert.equal(comparison.targetLibraryId,target.id);
  assert.equal(comparison.revision,5);assert.equal(comparison.latestRevision,1,'independent revision numbering is not chronological across components');
  for(const field of ['structureChanged','contentChanged','styleChanged'])assert.equal(comparison[field],true,field);
  assert.equal(comparison.latestNodeCount,comparison.currentNodeCount+1);
  const {sourceTree,targetSnapshot:targetBytes,lineage,...identifiers}=comparison.expectation;
  assert.deepEqual(identifiers,{siteId:site,pageId:activePage(state).id,pageRevision:activePage(state).revision,documentRevision:state.document.revision,nodeId:instanceId,libraryId:entry.id,revision:entry.revision,baseline:activePage(state).nodes[instanceId].component.baseline,parentId,index:1,targetLibraryId:target.id,targetRevision:target.revision});
  assert.deepEqual(lineage,[instanceId,parentId,root]);
  assert.equal(JSON.parse(sourceTree)[0].id,instanceId);
  assert.deepEqual(JSON.parse(targetBytes),target.snapshot);
  const payload={nodeId:instanceId,entry:target,confirm:true,expectedSource:comparison.expectation};
  unchanged(state,()=>command(state,'block.switch-library',{...payload,confirm:false}),/megerősítés/);
  unchanged(state,()=>command(state,'block.switch-library',{...payload,expectedSource:undefined}),/változott|megerősítés/);
  for(const key of Object.keys(comparison.expectation))unchanged(state,()=>command(state,'block.switch-library',{...payload,expectedSource:{...comparison.expectation,[key]:'másik'}}),/változott|megerősítés/);
  unchanged(state,()=>command(state,'block.switch-library',{...payload,entry:{...target,revision:2}}),/változott|megerősítés/);
  unchanged(state,()=>command(state,'block.switch-library',{...payload,entry:{...entry,revision:6}}),/eltérő/);
  unchanged(state,()=>command(state,'block.switch-library',{...payload,entry:{...target,archivedAt:'2026-12-05T00:00:00Z'}}),/archivált/);
  unchanged(state,()=>command(state,'block.switch-library',{...payload,entry:{...target,snapshot:{...target.snapshot,clipboard:{...target.snapshot.clipboard,siteId:'foreign'}}}}),/webhelyen/);
  assert.throws(()=>compareLibraryInstance(state.document,instanceId,target),/tartozó/,'normal revision refresh is not a switch');
  assert.throws(()=>compareLibraryInstanceAlternative(state.document,instanceId,{...entry,revision:6}),/eltérő/);
  command(state,'block.switch-library',payload);
  const page=activePage(state),switched=page.nodes[instanceId];
  assert.equal(state.selection.primaryId,instanceId);assert.equal(switched.id,instanceId);assert.equal(switched.parentId,parentId);
  assert.deepEqual(page.nodes[parentId].children,orderBefore);
  assert.deepEqual(below(page,otherInstance),otherBefore);assert.deepEqual(below(page,copyId),copyBefore);
  assert.equal(page.nodes[externalId].interactions[0].targetId,instanceId,'external references to the stable wrapper survive');
  assert.equal(switched.component.libraryId,target.id);assert.equal(switched.component.revision,1);
  assert.equal(getLibraryInstanceState(state.document,instanceId).locallyModified,false);
  assert.ok(below(page,instanceId).some(node=>node.props.text==='Alternatív főcím'));
  const oldDescendants=below(before.pages[page.id],instanceId).slice(1);
  assert.ok(oldDescendants.every(node=>!page.nodes[node.id]));
  assert.equal(state.history.past.length,historyBefore+1);assert.equal(page.status,'draft');
  assert.deepEqual(entry,entryBefore);assert.deepEqual(target,targetBefore);
  assert.doesNotThrow(()=>validatePageForPublication(page));
  const switchedDocument=structuredClone(state.document);
  command(state,'history.undo');assert.deepEqual(state.document,before);
  command(state,'history.redo');assert.deepEqual(state.document,switchedDocument);
  const persisted=createEditorState(JSON.parse(JSON.stringify(state.document)));
  assert.equal(getLibraryInstanceState(persisted.document,instanceId).libraryId,target.id);
  assert.equal(getLibraryInstanceState(persisted.document,instanceId).canRefresh,true);
  unchanged(state,()=>command(state,'block.switch-library',payload),/eltérő|változott/);
});

test('switch refuses dirty, locked, externally targeted or anchored pins without changing model/history',()=>{
  const entry=libraryEntry(source().snapshot),target=libraryEntry(entry.snapshot),state=stateAtSite();
  command(state,'element.add',{type:'container',parentId:activePage(state).rootId});const outer=state.selection.primaryId;
  const instanceId=linked(state,entry,outer),title=below(activePage(state),instanceId).find(node=>node.type==='heading');
  const expectedSource=compareLibraryInstanceAlternative(state.document,instanceId,target).expectation,payload={nodeId:instanceId,entry:target,confirm:true,expectedSource};
  command(state,'content.properties.set',{nodeId:title.id,patch:{text:'Helyi módosítás'}});
  assert.equal(compareLibraryInstanceAlternative(state.document,instanceId,target).canSwitch,false);
  unchanged(state,()=>command(state,'block.switch-library',payload),/helyileg módosult/);
  command(state,'history.undo');
  command(state,'element.lock.set',{nodeId:outer,locked:true});
  assert.equal(compareLibraryInstanceAlternative(state.document,instanceId,target).canSwitch,false);
  unchanged(state,()=>command(state,'block.switch-library',payload),/locked|zárolt/);
  command(state,'history.undo');
  command(state,'element.add',{type:'button',parentId:activePage(state).rootId,authored:true,props:{text:'Főcímhez'}});const external=state.selection.primaryId;
  command(state,'element.update',{nodeId:external,patch:{interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:title.id}]}});
  assert.match(compareLibraryInstanceAlternative(state.document,instanceId,target).reason,/oldalinterakció/);
  unchanged(state,()=>command(state,'block.switch-library',payload),/oldalinterakció/);
  const anchored=source();command(anchored.state,'accessibility.set',{nodeId:anchored.nodeId,patch:{id:'safe-anchor'}});
  const anchoredEntry=libraryEntry(captureEditorBlock(anchored.state.document,anchored.nodeId)),destination=stateAtSite(),anchoredInstance=linked(destination,anchoredEntry);
  const compared=compareLibraryInstanceAlternative(destination.document,anchoredInstance,target);
  assert.equal(compared.canSwitch,false);assert.match(compared.reason,/horgony/);
  unchanged(destination,()=>command(destination,'block.switch-library',{nodeId:anchoredInstance,entry:target,confirm:true,expectedSource:compared.expectation}),/horgony/);
});


test('clean legacy baselines do not bypass replacement safety for locks, wrapper anchors or nested links',()=>{
  const entry=libraryEntry(source().snapshot),target=libraryEntry(entry.snapshot);
  for(const feature of ['locked-child','wrapper-anchor','nested-link']){
    const state=stateAtSite(),instanceId=linked(state,entry),page=activePage(state),wrapper=page.nodes[instanceId];
    if(feature==='locked-child')page.nodes[wrapper.children[0]].locked=true;
    if(feature==='wrapper-anchor')wrapper.accessibility={...wrapper.accessibility,id:'wrapper-anchor'};
    if(feature==='nested-link'){
      const nestedId=linked(state,entry);const current=activePage(state),nested=current.nodes[nestedId];
      current.nodes[current.rootId].children=current.nodes[current.rootId].children.filter(id=>id!==nestedId);
      current.nodes[instanceId].children.push(nestedId);nested.parentId=instanceId;
      assert.equal(compareLibraryInstanceAlternative(state.document,nestedId,target).canSwitch,false,'a nested pin itself is not safely replaceable');
    }
    const livePage=activePage(state),pin=livePage.nodes[instanceId];
    // The fingerprint is not an authorization signature. An imported legacy
    // clean baseline cannot cause a protected layer/another pin to disappear.
    pin.component.baseline=libraryInstanceFingerprint(livePage,instanceId);
    const compare=compareLibraryInstanceAlternative(state.document,instanceId,target);
    assert.equal(compare.locallyModified,false,feature);assert.equal(compare.canSwitch,false,feature);
    unchanged(state,()=>command(state,'block.switch-library',{nodeId:instanceId,entry:target,confirm:true,expectedSource:compare.expectation}),/zárolt|horgony|kapcsolt példány/);
  }
});

test('compatible multi-selection refreshes mixed older pins atomically, retaining both wrappers, order, references and one undo',()=>{
 const original=source(),entry=libraryEntry(original.snapshot),latest=libraryEntry(mutate(original.snapshot,(s,root)=>{
  const heading=Object.values(s.clipboard.nodes).find(node=>node.type==='heading');heading.props.text='Csoportos új főcím';heading.style.color='#ffffff';
  const extra=createNode('text',{parentId:root.id,props:{text:'Új rész'}});s.clipboard.nodes[extra.id]=extra;root.children.push(extra.id);
 }),3,entry.id),state=stateAtSite(),root=activePage(state).rootId;
 command(state,'element.add',{type:'container',parentId:root});const parentA=state.selection.primaryId;
 const a=linked(state,entry,parentA),untouched=linked(state,entry,parentA);
 command(state,'element.add',{type:'container',parentId:root});const parentB=state.selection.primaryId;
 const b=linked(state,{...entry,revision:2},parentB);
 command(state,'block.insert-library',{entry,parentId:parentB,mode:'copy'});const copy=state.selection.primaryId;
 command(state,'element.add',{type:'button',parentId:root,authored:true,props:{text:'Két helyhez'}});const external=state.selection.primaryId;
 command(state,'element.update',{nodeId:external,patch:{interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:a}]}});
 const ids=[b,a];command(state,'selection.set',{ids,primaryId:b});
 const before=structuredClone(state.document),selection=structuredClone(state.selection),historyCount=state.history.past.length,oldChildren=ids.flatMap(id=>below(activePage(state),id).slice(1).map(node=>node.id));
 const compared=compareLibraryInstanceBatch(state.document,ids,latest);
 assert.equal(compared.canRefresh,true);assert.equal(compared.reason,'');assert.deepEqual(compared.items.map(item=>item.revision),[2,1]);
 for(const row of compared.items){assert.equal(row.structureChanged,true);assert.equal(row.contentChanged,true);assert.equal(row.styleChanged,true);assert.equal(row.latestNodeCount,row.currentNodeCount+1);}
 assert.equal(compared.projectedNodeCount,Object.keys(activePage(state).nodes).length+2);
 const expected=compared.expectation,payload={nodeIds:ids,entry:latest,expected,confirm:true};
 assert.doesNotThrow(()=>assertLibraryInstanceBatchExpectation(state.document,ids,latest,expected));
 unchanged(state,()=>command(state,'block.refresh-library-batch',{...payload,confirm:false}),/megerősítés/);
 unchanged(state,()=>command(state,'block.refresh-library-batch',{...payload,expected:null}),/változott/);
 unchanged(state,()=>command(state,'block.refresh-library-batch',{...payload,nodeIds:ids.toReversed()}),/változott|kijelölés/);
 unchanged(state,()=>command(state,'block.refresh-library-batch',{...payload,entry:{...latest,revision:4}}),/változott/);
 const changedTarget=libraryEntry(mutate(latest.snapshot,(_,r)=>r.name='Azonos revízió, eltérő bájt'),latest.revision,latest.id);
 unchanged(state,()=>command(state,'block.refresh-library-batch',{...payload,entry:changedTarget}),/változott/);
 command(state,'block.refresh-library-batch',payload);
 assert.equal(state.history.past.length,historyCount+1);assert.equal(state.document.revision,before.revision+1);assert.equal(activePage(state).revision,before.pages[before.activePageId].revision+1);
 assert.deepEqual(state.selection,selection);assert.equal(activePage(state).nodes[external].interactions[0].targetId,a);
 for(const id of ids){assert.equal(getLibraryInstanceState(state.document,id).revision,3);assert.equal(getLibraryInstanceState(state.document,id).locallyModified,false);assert.ok(below(activePage(state),id).some(n=>n.props.text==='Csoportos új főcím'));}
 assert.deepEqual(activePage(state).nodes[parentA].children,before.pages[before.activePageId].nodes[parentA].children);assert.deepEqual(activePage(state).nodes[parentB].children,before.pages[before.activePageId].nodes[parentB].children);
 assert.ok(oldChildren.every(id=>!activePage(state).nodes[id]));assert.deepEqual(below(activePage(state),untouched),below(before.pages[before.activePageId],untouched));assert.deepEqual(below(activePage(state),copy),below(before.pages[before.activePageId],copy));
 command(state,'history.undo');assert.deepEqual(state.document,before);assert.deepEqual(state.selection,selection);
 command(state,'history.redo');assert.equal(getLibraryInstanceState(state.document,a).revision,3);assert.equal(getLibraryInstanceState(state.document,b).revision,3);
});

test('batch fails closed for one incompatible source, local override, lock, dependency, stale selection and cross-site colliding IDs',()=>{
 const entry=libraryEntry(source().snapshot),latest=libraryEntry(entry.snapshot,3,entry.id),state=stateAtSite(),root=activePage(state).rootId;
 const a=linked(state,entry),b=linked(state,entry),already=linked(state,latest),other=linked(state,libraryEntry(entry.snapshot));
 command(state,'block.insert-library',{entry,parentId:root,mode:'copy'});const copy=state.selection.primaryId;
 command(state,'selection.set',{ids:[a,b],primaryId:a});const ids=[a,b],expected=compareLibraryInstanceBatch(state.document,ids,latest).expectation,payload={nodeIds:ids,entry:latest,confirm:true,expected};
 for(const bad of [already,other,copy]){const compare=compareLibraryInstanceBatch(state.document,[a,bad],latest);assert.equal(compare.canRefresh,false);assert.equal(compare.items[0].canRefresh,true);assert.equal(compare.items[1].canRefresh,false);assert.equal(compare.expectation,null);unchanged(state,()=>command(state,'block.refresh-library-batch',{...payload,nodeIds:[a,bad]}),/kijelöl|nem frissíthető/);}
 for(const selection of [[],[a],[a,a],new Array(COMPONENT_BATCH_REFRESH_LIMIT+1).fill(a)])assert.throws(()=>compareLibraryInstanceBatch(state.document,selection,latest),/2–20/);
 const foreign=stateAtSite('site-other'),foreignEntry={...entry,snapshot:{...entry.snapshot,clipboard:{...entry.snapshot.clipboard,siteId:'site-other'}}};
 const f1=linked(foreign,foreignEntry),f2=linked(foreign,foreignEntry);command(foreign,'selection.set',{ids:[f1,f2],primaryId:f1});
 unchanged(foreign,()=>command(foreign,'block.refresh-library-batch',{...payload,nodeIds:[f1,f2]}),/webhelyen/);
 const targetForeign={...latest,snapshot:{...latest.snapshot,clipboard:{...latest.snapshot.clipboard,siteId:'site-other'}}};unchanged(state,()=>command(state,'block.refresh-library-batch',{...payload,entry:targetForeign}),/webhelyen/);
 const title=below(activePage(state),b).find(node=>node.type==='heading');
 command(state,'content.properties.set',{nodeId:title.id,patch:{text:'A felhasználó helyi módosítása'}});
 const local=compareLibraryInstanceBatch(state.document,ids,latest);assert.equal(local.canRefresh,false);assert.match(local.items[1].reason,/helyileg módosult/);
 unchanged(state,()=>command(state,'block.refresh-library-batch',payload),/nem frissíthető/);command(state,'history.undo');
 command(state,'element.lock.set',{nodeId:b,locked:true});assert.equal(compareLibraryInstanceBatch(state.document,ids,latest).canRefresh,false);unchanged(state,()=>command(state,'block.refresh-library-batch',payload),/nem frissíthető/);command(state,'history.undo');
 command(state,'element.add',{type:'button',parentId:root,authored:true,props:{text:'Belső elemhez'}});const external=state.selection.primaryId;
 command(state,'element.update',{nodeId:external,patch:{interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:title.id}]}});
 assert.match(compareLibraryInstanceBatch(state.document,ids,latest).items[1].reason,/oldalinterakció/);unchanged(state,()=>command(state,'block.refresh-library-batch',payload),/kijelöl|nem frissíthető/);
 command(state,'history.undo');command(state,'history.undo');command(state,'selection.set',{ids,primaryId:a});
 assert.equal(compareLibraryInstanceBatch(state.document,ids,latest).canRefresh,true);
 command(state,'selection.set',{ids:[a,other],primaryId:a});unchanged(state,()=>command(state,'block.refresh-library-batch',payload),/kijelöl/);
});

test('batch preflight accounts aggregate page limits before any replacement',()=>{
 const original=stateAtSite();command(original,'element.add',{type:'section',parentId:activePage(original).rootId,name:'Kiindulás',authored:true});const rootId=original.selection.primaryId;
 const entry=libraryEntry(captureEditorBlock(original.document,rootId));const state=stateAtSite(),ids=[];
 for(let i=0;i<COMPONENT_BATCH_REFRESH_LIMIT;i++)ids.push(linked(state,entry));
 command(state,'selection.set',{ids,primaryId:ids[0]});
 for(let i=0;i<52;i++)command(original,'element.add',{type:'text',parentId:rootId,authored:true,props:{text:`Elem ${i}`}});
 const target=libraryEntry(captureEditorBlock(original.document,rootId),2,entry.id),compared=compareLibraryInstanceBatch(state.document,ids,target);
 assert.equal(compared.items.length,20);assert.ok(compared.items.every(item=>item.canRefresh));assert.equal(compared.canRefresh,false);assert.equal(compared.expectation,null);assert.match(compared.reason,/elemkorlát/);assert.ok(compared.projectedNodeCount>1000);
 unchanged(state,()=>command(state,'block.refresh-library-batch',{nodeIds:ids,entry:target,confirm:true,expected:null}),/elemkorlát/);
});


test('single refresh and alternative switch require the exact preview, reject same-revision byte changes and stale selection/placement, and isolate sites',()=>{
 const state=stateAtSite(),entry=libraryEntry(source().snapshot),latest=libraryEntry(entry.snapshot,2,entry.id),alternative=libraryEntry(entry.snapshot);
 const parentId=activePage(state).rootId,nodeId=linked(state,entry);
 for(const [type,target,compare] of [['block.refresh-library',latest,compareLibraryInstance],['block.switch-library',alternative,compareLibraryInstanceAlternative]]){
  const expectedSource=compare(state.document,nodeId,target).expectation;
  const payload={nodeId,entry:target,confirm:true,expectedSource};
  unchanged(state,()=>command(state,type,{...payload,expectedSource:null}),/változott/);
  const tampered=libraryEntry(mutate(target.snapshot,(_,root)=>root.style.backgroundColor='#aaaaaa'),target.revision,target.id);
  unchanged(state,()=>command(state,type,{...payload,entry:tampered}),/változott/);
  command(state,'selection.set',{ids:[parentId],primaryId:parentId});
  unchanged(state,()=>command(state,type,payload),/kijelölés/);
  command(state,'element.add',{type:'text',parentId,props:{text:'New unrelated element'}});
  command(state,'selection.set',{ids:[nodeId],primaryId:nodeId});
  unchanged(state,()=>command(state,type,payload),/változott/);
  const fresh=compare(state.document,nodeId,target).expectation;
  const before=structuredClone(state.document);
  command(state,type,{...payload,expectedSource:fresh});
  assert.equal(activePage(state).nodes[nodeId].component.revision,target.revision);
  command(state,'history.undo');assert.deepEqual(state.document,before);
 }
 const other=createEditorState(structuredClone(state.document));other.document.siteId='foreign-site';
 const foreignTarget={...latest,snapshot:{...latest.snapshot,clipboard:{...latest.snapshot.clipboard,siteId:'foreign-site'}}};
 unchanged(other,()=>command(other,'block.refresh-library',{nodeId,entry:foreignTarget,confirm:true,expectedSource:compareLibraryInstance(state.document,nodeId,latest).expectation}),/másik webhely/);
});

test('mapped pins perform a bounded historical three-way merge, retain local responsive overrides and advance the baseline not the local values',()=>{
  const entry=libraryEntry(source().snapshot),state=stateAtSite(),id=linked(state,entry),other=linked(state,entry);
  const localTitle=below(activePage(state),id).find(n=>n.type==='heading'),sourceTitle=Object.values(entry.snapshot.clipboard.nodes).find(n=>n.type==='heading');
  const pin=activePage(state).nodes[id].component;
  assert.equal(pin.version,2);assert.equal(pin.sourceMap[sourceTitle.id],localTitle.id);
  assert.deepEqual(Object.keys(pin).sort(),['baseline','kind','libraryId','revision','siteId','sourceMap','version']);
  command(state,'content.properties.set',{nodeId:localTitle.id,patch:{text:'Helyi főcím'}});
  command(state,'responsive.set',{nodeId:localTitle.id,device:'mobile',patch:{fontSize:'32px'}});
  command(state,'selection.set',{ids:[id],primaryId:id});
  const newer=mutate(entry.snapshot,s=>{
    s.clipboard.nodes[sourceTitle.id].style.color='#ffffff';
    s.clipboard.nodes[sourceTitle.id].responsive.tablet.fontSize='44px';
  });
  const latest=libraryEntry(newer,2,entry.id);
  const before=structuredClone(state.document),otherBefore=structuredClone(below(activePage(state),other)),priorHistory=state.history.past.length;
  assert.equal(getLibraryInstanceState(state.document,id).canMerge,true);
  assert.equal(compareLibraryInstance(state.document,id,latest).canRefresh,false,'historical base is required');
  const compared=compareLibraryInstance(state.document,id,latest,entry);
  assert.equal(compared.canRefresh,true,compared.reason);
  assert.equal(compared.mergeSummary.preserved,2);
  assert.equal(compared.mergeSummary.masterApplied,2);
  const action={nodeId:id,entry:latest,baseEntry:entry,expectedSource:compared.expectation,confirm:true};
  unchanged(state,()=>command(state,'block.refresh-library',{...action,confirm:false}),/megerősítés/);
  unchanged(state,()=>command(state,'block.refresh-library',{...action,expectedSource:{...compared.expectation,baseSnapshot:'altered'}}),/változott/);
  const fakeBase=libraryEntry(mutate(entry.snapshot,s=>{s.clipboard.nodes[sourceTitle.id].style.color='#112233'}),1,entry.id);
  unchanged(state,()=>command(state,'block.refresh-library',{...action,baseEntry:fakeBase}),/alapverzió/);
  command(state,'block.refresh-library',action);
  const result=activePage(state).nodes[localTitle.id];
  assert.equal(result.props.text,'Helyi főcím');assert.equal(result.style.color,'#ffffff');
  assert.equal(result.responsive.mobile.fontSize,'32px');assert.equal(result.responsive.tablet.fontSize,'44px');
  assert.ok(result.metadata.inspectorStyleContract.fields.includes('mobile:fontSize'));
  assert.equal(activePage(state).nodes[id].component.revision,2);
  assert.equal(getLibraryInstanceState(state.document,id).locallyModified,true,'preserved overrides remain local');
  assert.equal(state.history.past.length,priorHistory+1);assert.deepEqual(below(activePage(state),other),otherBefore);
  assert.equal(activePage(state).status,'draft');assert.equal(state.persistence.dirty,true);
  assert.doesNotThrow(()=>validatePageForPublication(activePage(state)));
  command(state,'history.undo');assert.deepEqual(state.document,before);command(state,'history.redo');
  const reloaded=createEditorState(JSON.parse(JSON.stringify(state.document)));
  command(reloaded,'selection.set',{ids:[id],primaryId:id});
  const v3=libraryEntry(mutate(latest.snapshot,s=>s.clipboard.nodes[sourceTitle.id].style.color='#eeeeee'),3,entry.id);
  const compare3=compareLibraryInstance(reloaded.document,id,v3,latest);assert.equal(compare3.canRefresh,true,compare3.reason);
  command(reloaded,'block.refresh-library',{nodeId:id,entry:v3,baseEntry:latest,expectedSource:compare3.expectation,confirm:true});
  assert.equal(activePage(reloaded).nodes[localTitle.id].props.text,'Helyi főcím');
  assert.equal(activePage(reloaded).nodes[localTitle.id].style.color,'#eeeeee');
  assert.equal(activePage(reloaded).nodes[id].component.revision,3);
});

test('three-way pin merge blocks conflicting fields, source/type loss, historical scope and legacy dirty references atomically',()=>{
  const entry=libraryEntry(source().snapshot),state=stateAtSite(),id=linked(state,entry);
  const title=below(activePage(state),id).find(n=>n.type==='heading'),sourceId=Object.values(entry.snapshot.clipboard.nodes).find(n=>n.type==='heading').id;
  command(state,'content.properties.set',{nodeId:title.id,patch:{text:'Helyi érték'}});
  command(state,'selection.set',{ids:[id],primaryId:id});
  const conflict=libraryEntry(mutate(entry.snapshot,s=>s.clipboard.nodes[sourceId].props.text='Mester érték'),2,entry.id);
  const c=compareLibraryInstance(state.document,id,conflict,entry);assert.equal(c.canRefresh,false);assert.equal(c.conflictCount,1);assert.match(c.conflicts[0],/props.text/);
  unchanged(state,()=>command(state,'block.refresh-library',{entry:conflict,baseEntry:entry,nodeId:id,confirm:true,expectedSource:c.expectation}),/ütközik/);
  const equal=libraryEntry(mutate(entry.snapshot,s=>s.clipboard.nodes[sourceId].props.text='Helyi érték'),2,entry.id);
  const e=compareLibraryInstance(state.document,id,equal,entry);assert.equal(e.canRefresh,true,e.reason);assert.equal(e.mergeSummary.agreed,1);
  const structural=libraryEntry(mutate(entry.snapshot,(s,root)=>{const extra=createNode('text',{parentId:root.id,props:{text:'Új'}});root.children.push(extra.id);s.clipboard.nodes[extra.id]=extra;}),2,entry.id);
  assert.equal(compareLibraryInstance(state.document,id,structural,entry).canRefresh,true,'independent master insertion is safe');
  const deletion=libraryEntry(mutate(entry.snapshot,s=>{const title=s.clipboard.nodes[sourceId];s.clipboard.nodes[title.parentId].children=s.clipboard.nodes[title.parentId].children.filter(child=>child!==sourceId);delete s.clipboard.nodes[sourceId];}),2,entry.id);
  const deleted=compareLibraryInstance(state.document,id,deletion,entry);assert.equal(deleted.canRefresh,false);assert.equal(deleted.conflictCount,1);assert.match(deleted.conflicts[0],/szerkezet.törölt/);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:id,entry:deletion,baseEntry:entry,expectedSource:deleted.expectation,confirm:true}),/ütközik/);
  const retyped=libraryEntry(mutate(entry.snapshot,s=>{const t=s.clipboard.nodes[sourceId];s.clipboard.nodes[sourceId]=createNode('text',{id:t.id,parentId:t.parentId,name:t.name,props:{text:'Típusváltás'}})}),2,entry.id);
  const typeChange=compareLibraryInstance(state.document,id,retyped,entry);assert.equal(typeChange.canRefresh,false);assert.match(typeChange.conflicts[0],/szerkezet.típus/);
  const foreign={...entry,snapshot:{...entry.snapshot,clipboard:{...entry.snapshot.clipboard,siteId:'foreign'}}};
  assert.equal(compareLibraryInstance(state.document,id,equal,foreign).canRefresh,false);
  const targetForeign={...equal,snapshot:{...equal.snapshot,clipboard:{...equal.snapshot.clipboard,siteId:'foreign'}}};
  assert.throws(()=>compareLibraryInstance(state.document,id,targetForeign,entry),/webhelyen/);
  const badBase={...entry,revision:99};assert.equal(compareLibraryInstance(state.document,id,equal,badBase).canRefresh,false);
  const mappedRef=activePage(state).nodes[id].component;
  const mapEntries=Object.entries(mappedRef.sourceMap),[a,b]=mapEntries;
  assert.ok(a&&b);[mappedRef.sourceMap[a[0]],mappedRef.sourceMap[b[0]]]=[b[1],a[1]];
  assert.equal(compareLibraryInstance(state.document,id,equal,entry).canRefresh,false,'tampered correspondence fails the historical projection');
  mappedRef.sourceMap=Object.fromEntries(mapEntries);
  command(state,'element.add',{type:'text',parentId:id,authored:true,props:{text:'Új helyi gyermek'}});
  assert.equal(getLibraryInstanceState(state.document,id).canMerge,false,'unmapped local structure cannot be merged');
  command(state,'history.undo');command(state,'selection.set',{ids:[id],primaryId:id});
  const ref=activePage(state).nodes[id].component;ref.version=1;delete ref.sourceMap;
  const legacy=getLibraryInstanceState(state.document,id);assert.equal(legacy.linked,true);assert.equal(legacy.canMerge,false);
  assert.equal(compareLibraryInstance(state.document,id,equal,entry).canRefresh,false);
});


// A reusable master with multiple sibling containers provides stable source IDs
// for independently reparented, retained, added, removed and reordered nodes.
function structuralFixture(){
 const master=stateAtSite();
 const add=(type,parentId,name,props={})=>{command(master,'element.add',{type,parentId,name,props,authored:true});return master.selection.primaryId;};
 const root=add('section',activePage(master).rootId,'Mester'),left=add('container',root,'Bal'),right=add('container',root,'Jobb');
 const title=add('heading',left,'Cím',{text:'Mester cím',level:2}),discard=add('text',left,'Törölhető',{text:'Régi tartalom'}),a=add('button',right,'A',{text:'A'}),b=add('text',right,'B',{text:'B'});
 activePage(master).nodes[a].interactions=[{schemaVersion:1,event:'click',action:'scroll-to',targetId:title}];
 const entry=libraryEntry(captureEditorBlock(master.document,root)),newSourceId='new-source-text';
 const next=libraryEntry(mutate(entry.snapshot,s=>{const nodes=s.clipboard.nodes;
  nodes[left].children=[newSourceId];nodes[right].children=[b,a,title];nodes[title].parentId=right;delete nodes[discard];
  nodes[newSourceId]=createNode('text',{id:newSourceId,parentId:left,name:'Új',props:{text:'Új tartalom'}});
  nodes[a].style.color='#ff0000';nodes[a].interactions[0].targetId=newSourceId;
 }),2,entry.id);
 return {entry,next,root,left,right,title,discard,a,b,newSourceId};
}

test('dirty mapped pin safely adopts structural master additions/removals/reparent/reorder while retaining node IDs and local fields, with exact CAS and undo',()=>{
 const {entry,next,left,right,title,discard,a,b,newSourceId}=structuralFixture(),state=stateAtSite(),id=linked(state,entry),other=linked(state,entry);
 const oldMap=structuredClone(activePage(state).nodes[id].component.sourceMap),page=activePage(state);
 const originalOther=structuredClone(below(page,other));
 command(state,'content.properties.set',{nodeId:oldMap[title],patch:{text:'Helyi főcím'}});
 command(state,'responsive.set',{nodeId:oldMap[b],device:'mobile',patch:{fontSize:'32px'}});
 command(state,'selection.set',{ids:[id],primaryId:id});
 const beforeCollision=compareLibraryInstance(state.document,id,next,entry);assert.equal(beforeCollision.canRefresh,true,beforeCollision.reason);
 assert.deepEqual(beforeCollision.structuralSummary,{added:1,removed:1,reparented:1,reorderedParents:1});
 assert.equal(beforeCollision.mergeSummary.preserved,2);assert.equal(beforeCollision.mergeSummary.masterApplied,1);
 assert.deepEqual(compareLibraryInstance(state.document,id,next,entry).expectation,beforeCollision.expectation,'comparison is deterministic, including new IDs');
 // Deliberately create a valid unrelated node with the reserved candidate ID,
 // without changing the compare revision: the exact structural map fence still
 // rejects the stale expectation and the new plan collision-probes safely.
 const livePage=activePage(state),collisionId=beforeCollision.expectation.mergedSourceMap[newSourceId],outside=createNode('text',{id:collisionId,parentId:livePage.rootId,props:{text:'Nem érintett'}});
 livePage.nodes[outside.id]=outside;livePage.nodes[livePage.rootId].children.push(outside.id);
 unchanged(state,()=>command(state,'block.refresh-library',{nodeId:id,entry:next,baseEntry:entry,expectedSource:beforeCollision.expectation,confirm:true}),/változott/);
 const comparison=compareLibraryInstance(state.document,id,next,entry),mapping=comparison.expectation.mergedSourceMap,newId=mapping[newSourceId];
 assert.notEqual(newId,collisionId);assert.equal(comparison.canRefresh,true,comparison.reason);
 assert.deepEqual(Object.fromEntries(Object.entries(mapping).filter(([sourceId])=>sourceId!==newSourceId)),Object.fromEntries(Object.entries(oldMap).filter(([sourceId])=>sourceId!==discard)));
 const action={nodeId:id,entry:next,baseEntry:entry,expectedSource:comparison.expectation,confirm:true};
 const before=structuredClone(state.document),past=state.history.past.length;
 command(state,'block.refresh-library',action);
 const afterPage=activePage(state),nodes=afterPage.nodes;
 assert.equal(nodes[oldMap[discard]],undefined);assert.equal(nodes[newId].props.text,'Új tartalom');assert.equal(nodes[newId].parentId,oldMap[left]);
 assert.deepEqual(nodes[oldMap[left]].children,[newId]);assert.deepEqual(nodes[oldMap[right]].children,[oldMap[b],oldMap[a],oldMap[title]]);
 assert.equal(nodes[oldMap[title]].parentId,oldMap[right]);assert.equal(nodes[oldMap[title]].props.text,'Helyi főcím');assert.equal(nodes[oldMap[b]].responsive.mobile.fontSize,'32px');assert.equal(nodes[oldMap[a]].style.color,'#ff0000');assert.equal(nodes[oldMap[a]].interactions[0].targetId,newId,'master internal references map to the newly allocated ID');
 assert.equal(nodes[collisionId].props.text,'Nem érintett');assert.deepEqual(below(afterPage,other),originalOther);
 assert.deepEqual(nodes[id].component.sourceMap,mapping);assert.equal(nodes[id].component.revision,2);assert.equal(getLibraryInstanceState(state.document,id).canMerge,true);
 assert.equal(state.history.past.length,past+1);assert.equal(state.persistence.dirty,true);assert.doesNotThrow(()=>validatePageForPublication(afterPage));
 const after=structuredClone(state.document);command(state,'history.undo');assert.deepEqual(state.document,before);command(state,'history.redo');assert.deepEqual(state.document,after);
 // Re-open the persisted pin; the next revision uses the newly recorded map
 // and preserves the same local override and new local ID.
 const reloaded=createEditorState(JSON.parse(JSON.stringify(state.document)));command(reloaded,'selection.set',{ids:[id],primaryId:id});
 const v3=libraryEntry(mutate(next.snapshot,s=>s.clipboard.nodes[newSourceId].props.text='Következő mester'),3,entry.id),c3=compareLibraryInstance(reloaded.document,id,v3,next);
 assert.equal(c3.canRefresh,true,c3.reason);command(reloaded,'block.refresh-library',{nodeId:id,entry:v3,baseEntry:next,expectedSource:c3.expectation,confirm:true});
 assert.equal(activePage(reloaded).nodes[newId].props.text,'Következő mester');assert.equal(activePage(reloaded).nodes[oldMap[title]].props.text,'Helyi főcím');
});

test('structural merge refuses local hierarchy conflicts, deleted overrides, foreign scope and unsafe incoming references atomically',()=>{
 const {entry,next,left,right,title,discard,a}=structuralFixture();
 const run=change=>{const state=stateAtSite(),nodeId=linked(state,entry),map=activePage(state).nodes[nodeId].component.sourceMap;command(state,'content.properties.set',{nodeId:map[title],patch:{text:'Helyi érték'}});change(state,map,nodeId);command(state,'selection.set',{ids:[nodeId],primaryId:nodeId});const c=compareLibraryInstance(state.document,nodeId,next,entry);assert.equal(c.canRefresh,false);unchanged(state,()=>command(state,'block.refresh-library',{nodeId,entry:next,baseEntry:entry,expectedSource:c.expectation,confirm:true}));return c;};
 assert.match(run((state,map)=>command(state,'content.properties.set',{nodeId:map[discard],patch:{text:'Helyi törlendő érték'}})).conflicts[0],/törölt/);
 assert.match(run((state,map)=>{activePage(state).nodes[map[left]].children.reverse()}).reason,/helyi szerkezete/);
 assert.match(run((state,map)=>{const nodes=activePage(state).nodes;nodes[map[left]].children=nodes[map[left]].children.filter(id=>id!==map[title]);nodes[map[right]].children.push(map[title]);nodes[map[title]].parentId=map[right];}).reason,/helyi szerkezete/);
 assert.match(run((state,map)=>{activePage(state).nodes[map[discard]].locked=true}).reason,/zárolt/);
 assert.match(run((state,map)=>{activePage(state).nodes[map[a]].interactions[0].targetId=map[discard]}).reason,/kapcsolatai változtak/);
 assert.match(run((state,map)=>{const page=activePage(state);const outside=createNode('button',{parentId:page.rootId,props:{text:'Ugrás'},interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:map[discard]}]});page.nodes[outside.id]=outside;page.nodes[page.rootId].children.push(outside.id)}).reason,/oldalinterakció/);
 assert.match(run(state=>{activePage(state).nodes[state.selection.primaryId].accessibility.anchorId='helyi-horgony'}).reason,/horgonyazonosító/);
 const unrelated=stateAtSite(),unrelatedPin=linked(unrelated,entry);const map=activePage(unrelated).nodes[unrelatedPin].component.sourceMap;command(unrelated,'content.properties.set',{nodeId:map[title],patch:{text:'Helyi érték'}});
 const independent=libraryEntry(source().snapshot,2,entry.id);const unrelatedResult=compareLibraryInstance(unrelated.document,unrelatedPin,independent,entry);assert.equal(unrelatedResult.canRefresh,false);assert.match(unrelatedResult.reason,/összes forrásazonosítója/);
 const foreign=stateAtSite('other-site'),foreignEntry={...entry,snapshot:{...entry.snapshot,clipboard:{...entry.snapshot.clipboard,siteId:'other-site'}}},foreignId=linked(foreign,foreignEntry);
 assert.throws(()=>compareLibraryInstance(foreign.document,foreignId,next,foreignEntry),/webhelyen/);
});

test('explicit field-conflict choices preserve local values or take the master atomically, retaining exact IDs and separate Save/Publish',()=>{
 const entry=libraryEntry(source().snapshot),state=stateAtSite(),id=linked(state,entry),other=linked(state,entry);
 const title=below(activePage(state),id).find(n=>n.type==='heading'),sourceId=Object.values(entry.snapshot.clipboard.nodes).find(n=>n.type==='heading').id;
 const localText='Helyi érték '+ '🚀'.repeat(100);
 command(state,'content.properties.set',{nodeId:title.id,patch:{text:localText}});
 command(state,'responsive.set',{nodeId:title.id,device:'mobile',patch:{fontSize:'32px'}});
 command(state,'responsive.set',{nodeId:title.id,device:'tablet',patch:{fontSize:'45px'}});
 command(state,'selection.set',{ids:[id],primaryId:id});
 const latest=libraryEntry(mutate(entry.snapshot,s=>{const target=s.clipboard.nodes[sourceId];target.props.text='Mester érték';target.responsive.mobile.fontSize='38px';}),2,entry.id);
 const original=structuredClone({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence});
 const preview=compareLibraryInstance(state.document,id,latest,entry);
 assert.equal(preview.canRefresh,false);assert.equal(preview.conflictCount,2);assert.equal(preview.conflictOptions.length,2);
 const text=preview.conflictOptions.find(item=>item.label.endsWith('.props.text')),font=preview.conflictOptions.find(item=>item.label.endsWith('.responsive.mobile.fontSize'));
 assert.ok(text&&font);assert.deepEqual(JSON.parse(text.id),[title.id,'props','text']);
 assert.deepEqual(JSON.parse(font.id),[title.id,'responsive','mobile','fontSize']);
 assert.ok(text.local.length<=180&&text.local.endsWith('…'));assert.equal(text.master,'"Mester érték"');
 assert.equal(font.local,'"32px"');assert.equal(font.master,'"38px"');
 assert.deepEqual({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence},original);
 const choose=[{id:text.id,choice:'local'},{id:font.id,choice:'master'}];
 for(const invalid of [[],[choose[0]],[choose[0],choose[0]], [...choose,{id:'unknown',choice:'local'}], [{id:'wrong',choice:'local'},choose[1]], [{...choose[0],choice:'guess'},choose[1]], [{...choose[0],extra:true},choose[1]]]){
  const rejected=compareLibraryInstance(state.document,id,latest,entry,invalid);assert.equal(rejected.canRefresh,false);
  unchanged(state,()=>command(state,'block.refresh-library',{nodeId:id,entry:latest,baseEntry:entry,confirm:true,expectedSource:{...preview.expectation,conflictResolutions:invalid}}),/választás/);
 }
 const resolution=compareLibraryInstance(state.document,id,latest,entry,choose);
 assert.equal(resolution.canRefresh,true,resolution.reason);assert.deepEqual(resolution.resolutionSummary,{local:1,master:1});
 assert.deepEqual(resolution.expectation,compareLibraryInstance(state.document,id,latest,entry,choose.toReversed()).expectation);
 assert.deepEqual(resolution.mergeSummary,{preserved:2,masterApplied:1,agreed:0});
 const action={nodeId:id,entry:latest,baseEntry:entry,expectedSource:resolution.expectation,confirm:true};
 unchanged(state,()=>command(state,'block.refresh-library',{...action,confirm:false}),/megerősítés/);
 const changedMaster=libraryEntry(mutate(latest.snapshot,s=>{s.clipboard.nodes[sourceId].props.text='Időközben változott mester';}),latest.revision,latest.id);
 unchanged(state,()=>command(state,'block.refresh-library',{...action,entry:changedMaster}),/változott/);
 let getterReads=0;const accessor={get id(){getterReads++;return text.id;},choice:'local'};
 assert.equal(compareLibraryInstance(state.document,id,latest,entry,[accessor,choose[1]]).canRefresh,false);assert.equal(getterReads,0);
 // New same-field local edit still creates the same conflict ID, but the
 // exact local tree CAS refuses the old decisions.
 command(state,'content.properties.set',{nodeId:title.id,patch:{text:'Új helyi érték'}});
 command(state,'selection.set',{ids:[id],primaryId:id});
 unchanged(state,()=>command(state,'block.refresh-library',action),/változott/);
 command(state,'history.undo');command(state,'selection.set',{ids:[id],primaryId:id});
 const actual=compareLibraryInstance(state.document,id,latest,entry,choose);
 const before=structuredClone(state.document),otherBefore=structuredClone(below(activePage(state),other)),priorHistory=state.history.past.length;
 command(state,'block.refresh-library',{...action,expectedSource:actual.expectation});
 const after=activePage(state).nodes[title.id];
 assert.equal(after.props.text,localText);assert.equal(after.responsive.mobile.fontSize,'38px');assert.equal(after.responsive.tablet.fontSize,'45px');
 assert.equal(after.metadata.inspectorStyleContract.fields.includes('mobile:fontSize'),false,'selected master value also takes its strict marker provenance');
 assert.equal(after.metadata.inspectorStyleContract.fields.includes('tablet:fontSize'),true);
 assert.equal(activePage(state).nodes[id].component.revision,2);
 assert.equal(getLibraryInstanceState(state.document,id).locallyModified,true);
 assert.deepEqual(below(activePage(state),other),otherBefore);assert.equal(state.history.past.length,priorHistory+1);
 assert.equal(activePage(state).status,'draft');assert.equal(state.persistence.dirty,true);assert.doesNotThrow(()=>validatePageForPublication(activePage(state)));
 command(state,'history.undo');assert.deepEqual(state.document,before);command(state,'history.redo');
 assert.equal(activePage(state).nodes[title.id].responsive.mobile.fontSize,'38px');
 const latest3=libraryEntry(mutate(latest.snapshot,s=>{s.clipboard.nodes[sourceId].props.text='Új mester érték';}),3,entry.id);
 const conflict3=compareLibraryInstance(state.document,id,latest3,latest);assert.equal(conflict3.canRefresh,false);
 assert.equal(conflict3.conflictOptions[0].base,'"Mester érték"','the new base is the actual master, not the retained override');
});

test('field decisions cannot resolve structural conflicts, nonconflicts, wrong site or more than twenty field conflicts',()=>{
 const {entry,next,title,discard}=structuralFixture(),state=stateAtSite(),id=linked(state,entry);
 const ref=activePage(state).nodes[id].component,localTitle=ref.sourceMap[title],localDiscard=ref.sourceMap[discard];
 command(state,'content.properties.set',{nodeId:localTitle,patch:{text:'Helyi cím'}});
 command(state,'selection.set',{ids:[id],primaryId:id});
 const conflict=libraryEntry(mutate(next.snapshot,s=>{s.clipboard.nodes[title].props.text='Mester cím v2'}),next.revision,entry.id);
 const preview=compareLibraryInstance(state.document,id,conflict,entry);assert.equal(preview.conflictOptions.length,1);
 const choices=[{id:preview.conflictOptions[0].id,choice:'master'}];
 command(state,'content.properties.set',{nodeId:localDiscard,patch:{text:'Helyileg módosított, törlendő gyermek'}});
 command(state,'selection.set',{ids:[id],primaryId:id});
 const structural=compareLibraryInstance(state.document,id,conflict,entry);
 assert.equal(structural.canRefresh,false);assert.equal(structural.conflictCount,2);assert.equal(structural.conflictOptions,undefined);
 unchanged(state,()=>command(state,'block.refresh-library',{nodeId:id,entry:conflict,baseEntry:entry,confirm:true,expectedSource:{...structural.expectation,conflictResolutions:choices}}),/választás/);
 assert.equal(compareLibraryInstance(state.document,id,next,entry,choices).canRefresh,false);
 const foreign={...entry,snapshot:{...entry.snapshot,clipboard:{...entry.snapshot.clipboard,siteId:'foreign'}}};
 assert.equal(compareLibraryInstance(state.document,id,conflict,foreign,choices).canRefresh,false);
 const clean=stateAtSite(),cleanId=linked(clean,entry);
 assert.equal(compareLibraryInstance(clean.document,cleanId,next,entry,choices).canRefresh,false);
 const master=stateAtSite();command(master,'element.add',{type:'section',parentId:activePage(master).rootId,name:'Sok mező'});const root=master.selection.primaryId;
 for(let i=0;i<21;i++)command(master,'element.add',{type:'text',name:'Mező '+i,parentId:root,authored:true,props:{text:'Alap '+i}});
 const large=libraryEntry(captureEditorBlock(master.document,root)),largeState=stateAtSite(),largeId=linked(largeState,large);
 const ids=activePage(largeState).nodes[largeId].component.sourceMap;
 const masterTexts=Object.values(large.snapshot.clipboard.nodes).filter(n=>n.type==='text');
 for(const n of masterTexts)command(largeState,'content.properties.set',{nodeId:ids[n.id],patch:{text:'Helyi '+n.name}});
 command(largeState,'selection.set',{ids:[largeId],primaryId:largeId});
 const changed=libraryEntry(mutate(large.snapshot,s=>{for(const n of masterTexts)s.clipboard.nodes[n.id].props.text='Mester '+n.name;}),2,large.id);
 const many=compareLibraryInstance(largeState.document,largeId,changed,large);
 assert.equal(many.canRefresh,false);assert.equal(many.conflictCount,21);assert.equal(many.conflicts.length,20);assert.equal(many.conflictOptions,undefined);
});

test('conflicting strict Inspector markers follow the explicitly selected value, not the other side',()=>{
 const entry=libraryEntry(source().snapshot),state=stateAtSite(),id=linked(state,entry);
 const title=below(activePage(state),id).find(n=>n.type==='heading'),sourceId=Object.values(entry.snapshot.clipboard.nodes).find(n=>n.type==='heading').id;
 // Simulate a valid retained legacy style not written by the strict Inspector.
 title.responsive.mobile.fontSize='xx-large';
 assert.equal(Boolean(title.metadata.inspectorStyleContract?.fields?.includes('mobile:fontSize')),false);
 const latest=libraryEntry(mutate(entry.snapshot,s=>{const target=s.clipboard.nodes[sourceId];target.responsive.mobile.fontSize='38px';
  target.metadata.inspectorStyleContract={version:1,fields:[...new Set([...(target.metadata.inspectorStyleContract?.fields??[]),'mobile:fontSize'])].sort()};
 }),2,entry.id);
 const preview=compareLibraryInstance(state.document,id,latest,entry);
 assert.equal(preview.canRefresh,false);assert.equal(preview.conflictOptions.length,1,preview.reason);const conflictId=preview.conflictOptions[0].id;
 const local=compareLibraryInstance(state.document,id,latest,entry,[{id:conflictId,choice:'local'}]);
 assert.equal(local.canRefresh,true,local.reason);
 const master=compareLibraryInstance(state.document,id,latest,entry,[{id:conflictId,choice:'master'}]);
 assert.equal(master.canRefresh,true,master.reason);
 command(state,'block.refresh-library',{nodeId:id,entry:latest,baseEntry:entry,confirm:true,expectedSource:master.expectation});
 assert.equal(activePage(state).nodes[title.id].responsive.mobile.fontSize,'38px');
 assert.ok(activePage(state).nodes[title.id].metadata.inspectorStyleContract.fields.includes('mobile:fontSize'));
 assert.equal(getLibraryInstanceState(state.document,id).locallyModified,false,'all-master resolution advances to the true master baseline');
});


test('portable component files reissue all structural and interaction IDs and materialize independently at a destination site',()=>{
  const {snapshot}=source('article-outline');
  const original=structuredClone(snapshot),canonical=validateLibrarySnapshot(snapshot,site);
  const manifest=createPortableComponentTransfer(snapshot,site),ids=Object.keys(canonical.clipboard.nodes),transferIds=Object.keys(manifest.snapshot.clipboard.nodes);
  assert.equal(manifest.transferScope,'portable');assert.equal(manifest.snapshot.clipboard.siteId,'*');assert.equal(manifest.snapshot.clipboard.pageId,'library-snapshot');
  assert.equal(JSON.stringify(manifest).includes(site),false);assert.equal(ids.some(id=>JSON.stringify(manifest).includes(id)),false);
  assert.deepEqual(validatePortableComponentTransfer(manifest),manifest);assert.deepEqual(snapshot,original);
  const one=materializePortableComponentTransfer(manifest,'site-target'),two=materializePortableComponentTransfer(manifest,'site-target');
  assert.equal(one.clipboard.siteId,'site-target');assert.equal(one.name,canonical.name);assert.equal(Object.keys(one.clipboard.nodes).length,ids.length);
  assert.ok(Object.keys(one.clipboard.nodes).every(id=>!ids.includes(id)&&!transferIds.includes(id)&&!Object.hasOwn(two.clipboard.nodes,id)));
  assert.ok(Object.values(canonical.clipboard.nodes).some(n=>n.interactions.length),'fixture contains a real internal action');
  for(const n of Object.values(one.clipboard.nodes))for(const action of n.interactions)assert.ok(Object.hasOwn(one.clipboard.nodes,action.targetId));
  assert.deepEqual(validateLibrarySnapshot(one,'site-target'),one);
  const anchorState=stateAtSite();command(anchorState,'element.add',{type:'container',parentId:activePage(anchorState).rootId});const anchorRoot=anchorState.selection.primaryId;
  command(anchorState,'element.add',{type:'heading',parentId:anchorRoot,authored:true,props:{text:'Target'}});const anchorNode=activePage(anchorState).nodes[anchorState.selection.primaryId];anchorNode.accessibility.id='inside';
  command(anchorState,'element.add',{type:'link',parentId:anchorRoot,authored:true,props:{text:'Jump',href:'#inside'}});
  const anchored=materializePortableComponentTransfer(createPortableComponentTransfer(captureEditorBlock(anchorState.document,anchorRoot),site),'site-target');
  assert.ok(Object.values(anchored.clipboard.nodes).some(n=>n.accessibility.id==='inside'));assert.ok(Object.values(anchored.clipboard.nodes).some(n=>n.props.href==='#inside'));
  const foreign=stateAtSite('site-target'),entry={id:crypto.randomUUID(),name:anchored.name,revision:1,archivedAt:null,snapshot:anchored};
  command(foreign,'block.insert-library',{entry,parentId:activePage(foreign).rootId,mode:'copy'});const copy1=below(activePage(foreign),foreign.selection.primaryId);
  command(foreign,'block.insert-library',{entry,parentId:activePage(foreign).rootId,mode:'copy'});const copy2=below(activePage(foreign),foreign.selection.primaryId);
  const a=copy1.find(n=>n.type==='heading').accessibility.id,b=copy2.find(n=>n.type==='heading').accessibility.id;assert.notEqual(a,b);assert.equal(copy1.find(n=>n.type==='link').props.href,'#'+a);assert.equal(copy2.find(n=>n.type==='link').props.href,'#'+b);
  assert.throws(()=>validateLibrarySnapshot(manifest.snapshot,'site-target'),/webhelyen/);
  assert.throws(()=>materializePortableComponentTransfer(manifest,'*'),/Célwebhely/);
  for(const change of [m=>m.siteId=site,m=>m.version=2,m=>m.snapshot.clipboard.siteId=site,m=>m.snapshot.clipboard.pageId='origin-page',m=>m.snapshot.clipboard.nodes[m.snapshot.clipboard.rootIds[0]].style.color='var(--site-primary)',m=>m.snapshot.clipboard.nodes[m.snapshot.clipboard.rootIds[0]].style.background='url(https://example.test/hero.png)',m=>m.snapshot.clipboard.nodes[m.snapshot.clipboard.rootIds[0]].style.background='https://example.test/hero.png']){
    const forged=structuredClone(manifest);change(forged);assert.throws(()=>validatePortableComponentTransfer(forged));
  }
  for(const [type,props] of [['image',{assetId:'11111111-2222-4333-8444-555555555555',alt:'Kép'}],['form',{formId:'22222222-3333-4444-8555-666666666666',formBindingVersion:1}],['link',{text:'Private route',href:'/members'}],['link',{text:'External',href:'https://example.com/'}],['richtext',{richText:{schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'External rich text link',marks:[],link:{href:'https://example.com/'}}]}]}}]]){
    const state=stateAtSite();command(state,'element.add',{type,parentId:activePage(state).rootId,authored:true,props});
    const value=captureEditorBlock(state.document,state.selection.primaryId);assert.doesNotThrow(()=>validateLibrarySnapshot(value,site));assert.throws(()=>createPortableComponentTransfer(value,site));
  }
});

test('multi-selection component snapshots reuse the existing persistent library and linked revision contract',()=>{
 const state=stateAtSite(),root=activePage(state).rootId;
 command(state,'element.add',{type:'text',parentId:root,props:{text:'Első'}});const first=state.selection.primaryId;
 command(state,'element.add',{type:'text',parentId:root,props:{text:'Második'}});const second=state.selection.primaryId;
 const snapshot=captureEditorSelection(state.document,[second,first],{name:'Páros'});
 const canonical=validateLibrarySnapshot(snapshot,site);
 const sourceRoot=canonical.clipboard.rootIds[0];
 assert.deepEqual(canonical.clipboard.nodes[sourceRoot].children,[first,second]);
 assert.equal(canonical.clipboard.nodes[sourceRoot].parentId,null);
 assert.throws(()=>validateLibrarySnapshot(snapshot,'foreign-site'),/webhelyen/);
 const entry=libraryEntry(snapshot),target=stateAtSite(),instanceId=linked(target,entry);
 assert.ok(below(activePage(target),instanceId).some(n=>n.props.text==='Első'));
 assert.ok(below(activePage(target),instanceId).some(n=>n.props.text==='Második'));
 assert.equal(getLibraryInstanceState(target.document,instanceId).linked,true);
 const next=captureEditorSelection(state.document,[first,second],{name:'Páros'});
 assert.equal(next.clipboard.rootIds[0],sourceRoot);
 assert.deepEqual(validateLibrarySnapshot(next,site),canonical);
});

test('batch component detach preserves every selected layer and can be undone atomically',()=>{
 const original=source(),entry=libraryEntry(original.snapshot),state=stateAtSite();
 const a=linked(state,entry),b=linked(state,entry);
 command(state,'selection.set',{ids:[a,b],primaryId:b});
 const before=structuredClone(state.document),selection=structuredClone(state.selection);
 unchanged(state,()=>command(state,'block.detach-library-batch',{nodeIds:[a,b]}),/megerősítés/);
 unchanged(state,()=>command(state,'block.detach-library-batch',{nodeIds:[a,a],confirm:true}),/kijelölés/);
 command(state,'block.detach-library-batch',{nodeIds:[a,b],confirm:true});
 assert.deepEqual(state.selection,selection);
 const expected=structuredClone(before.pages[before.activePageId].nodes);expected[a].component=null;expected[b].component=null;
 assert.deepEqual(activePage(state).nodes,expected);
 command(state,'history.undo');assert.deepEqual(state.document,before);assert.deepEqual(state.selection,selection);
 command(state,'history.redo');assert.equal(activePage(state).nodes[a].component,null);assert.equal(activePage(state).nodes[b].component,null);
 command(state,'history.undo');
 command(state,'element.lock.set',{nodeId:b,locked:true});
 unchanged(state,()=>command(state,'block.detach-library-batch',{nodeIds:[a,b],confirm:true}),/locked/);
});

test('managed layout recipes are reusable in the persistent library without admitting arbitrary metadata',()=>{
 const state=stateAtSite(),root=activePage(state).rootId;
 command(state,'element.add',{type:'container',parentId:root});const id=state.selection.primaryId;
 command(state,'layout.preset.apply',{nodeId:id,presetId:'cards'});
 const snapshot=captureEditorBlock(state.document,id),canonical=validateLibrarySnapshot(snapshot,site);
 const node=canonical.clipboard.nodes[canonical.clipboard.rootIds[0]];
 assert.equal(node.metadata.layoutVersion,1);assert.equal(node.metadata.layoutPresetId,'cards');
 assert.equal(node.responsive.mobile.gridTemplateColumns,'1fr');
 for(const change of [n=>{n.metadata.layoutVersion=2},n=>{delete n.metadata.layoutVersion},n=>{n.metadata.layoutPresetId='unknown'},n=>{n.type='text'}]){
  assert.throws(()=>validateLibrarySnapshot(mutate(snapshot,(_,n)=>change(n)),site),/elrendezési/);
 }
 const entry=libraryEntry(snapshot),target=stateAtSite(),instanceId=linked(target,entry);
 assert.ok(below(activePage(target),instanceId).some(n=>n.metadata.layoutPresetId==='cards'&&n.responsive.mobile.gridTemplateColumns==='1fr'));
});

test('declared text-slot variant switch preserves only exact mapped local text and target baseline in one undo/redo',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch,planLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const make=(heading,other)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'heading',parentId:root,authored:true,props:{text:heading,level:2}});
  command(s,'element.add',{type:'text',parentId:root,authored:true,props:{text:other}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Kicsi alap','Forrás másik'),target=make('Nagy alap','Cél új másik'),state=stateAtSite();
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='heading'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='heading');assert.notEqual(a.id,b.id);
 const pair={slotId:crypto.randomUUID(),name:'Fő cím',kind:'plain-text',source:{componentId:base.id,masterRevision:base.revision,nodeId:a.id,nodeType:'heading',field:'text'},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'heading',field:'text'}};
 const own=linked(state,base),other=linked(state,base),ref=activePage(state).nodes[own].component;
 const beforeOther=structuredClone(below(activePage(state),other));
 command(state,'element.content.set',{nodeId:ref.sourceMap[a.id],content:'Saját cím'});
 command(state,'selection.set',{ids:[own],primaryId:own});
 assert.equal(compareLibraryInstanceAlternative(state.document,own,target).canSwitch,false);
 const comparison=compareLibraryFamilyTextOverrideSwitch(state.document,own,target,base,[pair]);assert.equal(comparison.canSwitch,true);assert.equal(comparison.preservedTextSlots[0].value,'Saját cím');
 const before=structuredClone(state.document),count=state.history.past.length,payload={nodeId:own,entry:target,baseEntry:base,pairs:[pair],confirm:true,expectedSource:comparison.expectation};
 unchanged(state,()=>command(state,'block.switch-library-preserve-text',{...payload,confirm:false}),/megerősítés/);
 unchanged(state,()=>command(state,'block.switch-library-preserve-text',{...payload,pairs:[{...pair,target:{...pair.target,nodeId:'missing'}}]}),/kompatibilis|egyezik/);
 unchanged(state,()=>command(state,'block.switch-library-preserve-text',{...payload,expectedSource:{...comparison.expectation,targetRevision:9}}),/változott/);
 command(state,'block.switch-library-preserve-text',payload);
 assert.equal(state.history.past.length,count+1);const page=activePage(state),switched=page.nodes[own];
 assert.equal(switched.component.libraryId,target.id);assert.equal(page.nodes[switched.component.sourceMap[b.id]].props.text,'Saját cím');assert.equal(page.nodes[switched.component.sourceMap[b.id]].props.content,'Saját cím');
 assert.equal(below(page,own).find(n=>n.type==='text').props.text,'Cél új másik');assert.deepEqual(below(page,other),beforeOther);
 assert.equal(getLibraryInstanceState(state.document,own).locallyModified,true);
 assert.notEqual(libraryInstanceFingerprint(page,own),switched.component.baseline,'baseline describes the target before local override');
 assert.equal(target.snapshot.clipboard.nodes[b.id].props.text,'Nagy alap');
 const after=structuredClone(state.document);command(state,'history.undo');assert.deepEqual(state.document,before);command(state,'history.redo');assert.deepEqual(state.document,after);
 command(state,'history.undo');
 const localHeading=activePage(state).nodes[activePage(state).nodes[own].component.sourceMap[a.id]];
 command(state,'element.update',{nodeId:localHeading.id,patch:{props:{...localHeading.props,content:'Független tükörmező'}}});
 command(state,'selection.set',{ids:[own],primaryId:own});
 unchanged(state,()=>planLibraryFamilyTextOverrideSwitch(state.document,own,target,base,[pair]),/tükörmező/);
 command(state,'history.undo');
 const unbound=below(activePage(state),own).find(n=>n.type==='text');
 command(state,'content.properties.set',{nodeId:unbound.id,patch:{text:'Másik helyi változás'}});
 command(state,'selection.set',{ids:[own],primaryId:own});
 unchanged(state,()=>planLibraryFamilyTextOverrideSwitch(state.document,own,target,base,[pair]),/nem kijelölt|szerkezeti/);
});

test('declared text and href on the same authored link survive exact variant swap; unbound navigation or unsafe href fails atomically',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isSafeComponentFamilyHref}=await import('../core/component-family-slot-fields.js');
 const make=(text,href)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'link',parentId:root,authored:true,props:{text,href,target:'_self'}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Alap','/start'),target=make('Cél','https://example.org/target'),state=stateAtSite();
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='link'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='link');
 const bind=(entry,node,field)=>({componentId:entry.id,masterRevision:entry.revision,nodeId:node.id,nodeType:'link',field});
 const textPair={slotId:crypto.randomUUID(),name:'Címke',kind:'plain-text',source:bind(base,a,'text'),target:bind(target,b,'text')};
 const hrefPair={slotId:crypto.randomUUID(),name:'Cél URL',kind:'link-url',source:bind(base,a,'href'),target:bind(target,b,'href')};
 const own=linked(state,base),other=linked(state,base),ref=activePage(state).nodes[own].component,local=ref.sourceMap[a.id];
 const otherBefore=structuredClone(below(activePage(state),other));
 command(state,'element.content.set',{nodeId:local,content:'Saját címke'});
 command(state,'content.properties.set',{nodeId:local,patch:{href:'/p/egyedi?utm=one'}});
 command(state,'selection.set',{ids:[own],primaryId:own});
 const pairs=[textPair,hrefPair],comparison=compareLibraryFamilyTextOverrideSwitch(state.document,own,target,base,pairs);
 assert.equal(comparison.canSwitch,true);assert.deepEqual(comparison.preservedTextSlots.map(o=>[o.field??'text',o.value]),[['text','Saját címke'],['href','/p/egyedi?utm=one']]);
 assert.throws(()=>compareLibraryFamilyTextOverrideSwitch(state.document,own,target,base,[textPair]),/módosítás/);
 assert.throws(()=>compareLibraryFamilyTextOverrideSwitch(state.document,own,target,base,[hrefPair]),/módosítás/);
 assert.throws(()=>compareLibraryFamilyTextOverrideSwitch(state.document,own,target,base,[textPair,hrefPair,{...structuredClone(hrefPair),slotId:crypto.randomUUID()}]),/egyedi/);
 for(const href of ['#anchor','/path#fragment','?q=1','http://example.org','mailto:mail@example.org','tel:123','//example.org','https://u:p@example.org','javascript:alert(1)','https://example.org/a b','', '/\\evil'])assert.equal(isSafeComponentFamilyHref(href),false,href);
 for(const href of ['/','/p/site?x=1','https://example.org/path'])assert.equal(isSafeComponentFamilyHref(href),true,href);
 const initial=structuredClone(state.document),count=state.history.past.length;
 const payload={nodeId:own,entry:target,baseEntry:base,pairs,confirm:true,expectedSource:comparison.expectation};
 command(state,'block.switch-library-preserve-text',payload);
 assert.equal(state.history.past.length,count+1);let page=activePage(state),switched=page.nodes[own],newLink=page.nodes[switched.component.sourceMap[b.id]];
 assert.equal(newLink.props.href,'/p/egyedi?utm=one');assert.equal(newLink.props.text,'Saját címke');assert.equal(newLink.props.target,'_self');assert.equal(getLibraryInstanceState(state.document,own).locallyModified,true);assert.deepEqual(below(page,other),otherBefore);
 const after=structuredClone(state.document);command(state,'history.undo');assert.deepEqual(state.document,initial);command(state,'history.redo');assert.deepEqual(state.document,after);command(state,'history.undo');
 for(const patch of [{href:'#anchor'},{href:'http://example.org'},{target:'_blank'}]){command(state,'content.properties.set',{nodeId:local,patch});command(state,'selection.set',{ids:[own],primaryId:own});assert.throws(()=>compareLibraryFamilyTextOverrideSwitch(state.document,own,target,base,pairs),/ellenőrizhető|módosítás/);command(state,'history.undo');}
});

test('authored button href-only family slot preserves local destination without carrying target or legacy URL props',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const make=(href,target)=>{
  const s=stateAtSite();command(s,'element.add',{type:'button',parentId:activePage(s).rootId,authored:true,props:{text:'CTA',href,target}});
  return libraryEntry(captureEditorBlock(s.document,s.selection.primaryId));
 };
 const base=make('/p/base','_self'),destination=make('https://example.org/variant','_blank'),state=stateAtSite();
 const a=base.snapshot.clipboard.rootIds[0],b=destination.snapshot.clipboard.rootIds[0],own=linked(state,base);
 const source={componentId:base.id,masterRevision:base.revision,nodeId:a,nodeType:'button',field:'href'},target={componentId:destination.id,masterRevision:destination.revision,nodeId:b,nodeType:'button',field:'href'},pair={slotId:crypto.randomUUID(),name:'CTA cél',kind:'link-url',source,target};
 const local=activePage(state).nodes[own].component.sourceMap[a];
 command(state,'content.properties.set',{nodeId:local,patch:{href:'https://example.org/own'}});command(state,'selection.set',{ids:[own],primaryId:own});
 const compare=compareLibraryFamilyTextOverrideSwitch(state.document,own,destination,base,[pair]);assert.equal(compare.preservedTextSlots[0].value,'https://example.org/own');
 const payload={nodeId:own,entry:destination,baseEntry:base,pairs:[pair],confirm:true,expectedSource:compare.expectation};
 command(state,'block.switch-library-preserve-text',payload);
 const ref=activePage(state).nodes[own].component,button=activePage(state).nodes[ref.sourceMap[b]];assert.equal(button.props.href,'https://example.org/own');assert.equal(button.props.target,'_blank','target master policy retained, not source');assert.equal(button.props.text,'CTA');
 command(state,'history.undo');const props=activePage(state).nodes[local].props;
 command(state,'element.update',{nodeId:local,patch:{props:{...props,url:'https://example.org/legacy'}}});
 command(state,'selection.set',{ids:[own],primaryId:own});assert.throws(()=>compareLibraryFamilyTextOverrideSwitch(state.document,own,destination,base,[pair]),/ellenőrizhető/);
});

test('desktop text color slot transfers exact literal and canonical Inspector marker with text and href, not tablet or custom metadata',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const make=(label,href,color,tablet)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'link',parentId:root,authored:true,props:{text:label,href,target:'_self'}});const id=s.selection.primaryId;
  command(s,'responsive.set',{nodeId:id,device:'desktop',patch:{color}});
  command(s,'responsive.set',{nodeId:id,device:'tablet',patch:{color:tablet}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Forrás','/p/base','#112233','#002233'),target=make('Cél','https://example.com/target','#445566','#556677');
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='link'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='link');
 const pairs=[['plain-text','text'],['link-url','href'],['desktop-text-color','desktop-color']].map(([kind,field])=>({slotId:crypto.randomUUID(),name:field,kind,source:{componentId:base.id,masterRevision:base.revision,nodeId:a.id,nodeType:'link',field},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'link',field}}));
 const s=stateAtSite(),own=linked(s,base),local=activePage(s).nodes[own].component.sourceMap[a.id];
 command(s,'element.content.set',{nodeId:local,content:'Saját cím'});command(s,'content.properties.set',{nodeId:local,patch:{href:'/p/local'}});
 command(s,'responsive.set',{nodeId:local,device:'desktop',patch:{color:'#aabbcc'}});command(s,'selection.set',{ids:[own],primaryId:own});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,3);assert.equal(result.preservedTextSlots.find(x=>x.field==='desktop-color').value,'#aabbcc');
 const payload={nodeId:own,entry:target,baseEntry:base,pairs,expectedSource:result.expectation,confirm:true},before=structuredClone(s.document);
 command(s,'block.switch-library-preserve-text',payload);
 const ref=activePage(s).nodes[own].component,node=activePage(s).nodes[ref.sourceMap[b.id]];
 assert.equal(node.props.text,'Saját cím');assert.equal(node.props.href,'/p/local');assert.equal(node.responsive.desktop.color,'#aabbcc');assert.equal(node.responsive.tablet.color,'#556677');assert.deepEqual(node.metadata.inspectorStyleContract.fields,['desktop:color','tablet:color']);assert.equal(getLibraryInstanceState(s.document,own).locallyModified,true);
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);command(s,'history.undo');
 command(s,'responsive.set',{nodeId:local,device:'tablet',patch:{color:'#aabbcc'}});command(s,'selection.set',{ids:[own],primaryId:own});
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/nem kijelölt|szerkezeti/);command(s,'history.undo');
 command(s,'element.update',{nodeId:local,patch:{metadata:{...activePage(s).nodes[local].metadata,inspectorStyleContract:{version:1,fields:['tablet:color']}}}});command(s,'selection.set',{ids:[own],primaryId:own});
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/Inspector-jelölése/);command(s,'history.undo');
 command(s,'responsive.set',{nodeId:local,device:'desktop',patch:{color:'transparent'}});command(s,'selection.set',{ids:[own],primaryId:own});
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/helyi mezője/);
});

test('tablet and phone color slots preserve only their explicit scope and cumulative Inspector markers',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isComponentFamilySlotNode,componentFamilySlotField}=await import('../core/component-family-slot-fields.js');
 const make=(label,colors)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'link',parentId:root,authored:true,props:{text:label,href:'/p/test',target:'_self'}});const id=s.selection.primaryId;
  for(const [device,color] of Object.entries(colors))command(s,'responsive.set',{nodeId:id,device,patch:{color}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Forrás',{desktop:'#112233',tablet:'#334455',mobile:'#556677'}),target=make('Cél',{desktop:'#445566',tablet:'#778899',mobile:'#99aabb'});
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='link'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='link');
 assert.equal(componentFamilySlotField('tablet-text-color','link'),'tablet-color');assert.equal(componentFamilySlotField('mobile-text-color','link'),'mobile-color');assert.equal(componentFamilySlotField('custom-text-color','link'),null);
 assert.equal(isComponentFamilySlotNode('tablet-text-color',{...a,responsive:{desktop:{color:'#112233'}}}),false,'inherited color is never an explicit binding');
 const pair=(scope)=>({slotId:crypto.randomUUID(),name:scope,kind:scope+'-text-color',source:{componentId:base.id,masterRevision:base.revision,nodeId:a.id,nodeType:'link',field:scope+'-color'},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'link',field:scope+'-color'}});
 const pairs=[pair('tablet'),pair('mobile')],s=stateAtSite(),own=linked(s,base),local=activePage(s).nodes[own].component.sourceMap[a.id];
 command(s,'responsive.set',{nodeId:local,device:'tablet',patch:{color:'#abcdef'}});command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{color:'#fedcba'}});command(s,'selection.set',{ids:[own],primaryId:own});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs);
 assert.equal(result.canSwitch,true);assert.deepEqual(result.preservedTextSlots.map(o=>[o.field,o.value]),[['tablet-color','#abcdef'],['mobile-color','#fedcba']]);
 const before=structuredClone(s.document);
 command(s,'block.switch-library-preserve-text',{nodeId:own,entry:target,baseEntry:base,pairs,expectedSource:result.expectation,confirm:true});
 const ref=activePage(s).nodes[own].component,node=activePage(s).nodes[ref.sourceMap[b.id]];
 assert.equal(node.responsive.desktop.color,'#445566');assert.equal(node.responsive.tablet.color,'#abcdef');assert.equal(node.responsive.mobile.color,'#fedcba');
 assert.deepEqual(node.metadata.inspectorStyleContract.fields,['desktop:color','mobile:color','tablet:color']);
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);command(s,'history.undo');
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs.slice(0,1)),/nem kijelölt|szerkezeti/);
 const forged=structuredClone(pairs);forged[1].target.field='desktop-color';unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,forged),/mezőtípusa/);
 command(s,'responsive.set',{nodeId:local,device:'desktop',patch:{color:'#aabbcc'}});command(s,'selection.set',{ids:[own],primaryId:own});unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/nem kijelölt|szerkezeti/);command(s,'history.undo');
 // Missing authored scope and unrelated metadata are not merged.
 command(s,'element.update',{nodeId:local,patch:{metadata:{...activePage(s).nodes[local].metadata,inspectorStyleContract:{version:1,fields:['tablet:color']}}}});command(s,'selection.set',{ids:[own],primaryId:own});
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/Inspector-jelölése/);
});

test('font-size family slots preserve explicit px values in each device scope without transferring unrelated typography',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isSafeComponentFamilyFontSize,isComponentFamilySlotNode}=await import('../core/component-family-slot-fields.js');
 assert.deepEqual(['1px','24px','512px','0px','513px','1.5px','2rem','clamp(1rem, 2vw, 3rem)','24PX','024px'].map(isSafeComponentFamilyFontSize),[true,true,true,false,false,false,false,false,false,false]);
 const make=(label,sizes,color)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'link',parentId:root,authored:true,props:{text:label,href:'/p/test',target:'_self'}});const id=s.selection.primaryId;
  for(const [device,fontSize] of Object.entries(sizes))command(s,'responsive.set',{nodeId:id,device,patch:{fontSize}});
  command(s,'responsive.set',{nodeId:id,device:'tablet',patch:{color}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Forrás',{desktop:'32px',tablet:'24px',mobile:'18px'},'#123456'),target=make('Cél',{desktop:'48px',tablet:'30px',mobile:'16px'},'#abcdef');
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='link'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='link');
 assert.equal(isComponentFamilySlotNode('tablet-font-size',{...a,responsive:{desktop:{fontSize:'32px'}}}),false);
 const pair=(kind,field)=>({slotId:crypto.randomUUID(),name:field,kind,source:{componentId:base.id,masterRevision:base.revision,nodeId:a.id,nodeType:'link',field},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'link',field}});
 const pairs=[pair('desktop-font-size','desktop-font-size'),pair('tablet-font-size','tablet-font-size'),pair('mobile-font-size','mobile-font-size'),pair('tablet-text-color','tablet-color')],s=stateAtSite(),own=linked(s,base),local=activePage(s).nodes[own].component.sourceMap[a.id];
 for(const [device,fontSize] of Object.entries({desktop:'40px',tablet:'27px',mobile:'20px'}))command(s,'responsive.set',{nodeId:local,device,patch:{fontSize}});
 command(s,'responsive.set',{nodeId:local,device:'tablet',patch:{color:'#fedcba'}});command(s,'selection.set',{ids:[own],primaryId:own});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,4);
 const before=structuredClone(s.document);command(s,'block.switch-library-preserve-text',{nodeId:own,entry:target,baseEntry:base,pairs,expectedSource:result.expectation,confirm:true});
 const node=activePage(s).nodes[activePage(s).nodes[own].component.sourceMap[b.id]];
 assert.deepEqual(['desktop','tablet','mobile'].map(scope=>node.responsive[scope].fontSize),['40px','27px','20px']);
 assert.equal(node.responsive.tablet.color,'#fedcba');assert.equal(node.props.text,'Cél');
 assert.deepEqual(node.metadata.inspectorStyleContract.fields,['desktop:fontSize','mobile:fontSize','tablet:color','tablet:fontSize']);
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);command(s,'history.undo');
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs.slice(0,3)),/nem kijelölt|szerkezeti/);
 command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{fontSize:'2rem'}});command(s,'selection.set',{ids:[own],primaryId:own});unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/helyi mezője/);
});

test('background-color family slots preserve explicit HEX per scope without transferring unrelated styles',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isSafeComponentFamilyStyleValue,isComponentFamilySlotNode}=await import('../core/component-family-slot-fields.js');
 assert.deepEqual(['#112233','#abcdef','#000000','transparent','#abc','#ABCDEF','rgba(0,0,0,0.5)','var(--color)'].map(v=>isSafeComponentFamilyStyleValue('desktop-background-color',v)),[true,true,true,false,false,false,false,false]);
 const make=(label,sizes,color)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'link',parentId:root,authored:true,props:{text:label,href:'/p/test',target:'_self'}});const id=s.selection.primaryId;
  for(const [device,backgroundColor] of Object.entries(sizes))command(s,'responsive.set',{nodeId:id,device,patch:{backgroundColor}});
  command(s,'responsive.set',{nodeId:id,device:'tablet',patch:{color}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Forrás',{desktop:'#112233',tablet:'#223344',mobile:'#334455'},'#123456'),target=make('Cél',{desktop:'#556677',tablet:'#667788',mobile:'#778899'},'#abcdef');
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='link'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='link');
 assert.equal(isComponentFamilySlotNode('tablet-background-color',{...a,responsive:{desktop:{backgroundColor:'#112233'}}}),false);
 const pair=(kind,field)=>({slotId:crypto.randomUUID(),name:field,kind,source:{componentId:base.id,masterRevision:base.revision,nodeId:a.id,nodeType:'link',field},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'link',field}});
 const pairs=[pair('desktop-background-color','desktop-background-color'),pair('tablet-background-color','tablet-background-color'),pair('mobile-background-color','mobile-background-color'),pair('tablet-text-color','tablet-color')],s=stateAtSite(),own=linked(s,base),local=activePage(s).nodes[own].component.sourceMap[a.id];
 for(const [device,backgroundColor] of Object.entries({desktop:'#123abc',tablet:'#234bcd',mobile:'#345cde'}))command(s,'responsive.set',{nodeId:local,device,patch:{backgroundColor}});
 command(s,'responsive.set',{nodeId:local,device:'tablet',patch:{color:'#fedcba'}});command(s,'selection.set',{ids:[own],primaryId:own});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,4);
 const before=structuredClone(s.document);command(s,'block.switch-library-preserve-text',{nodeId:own,entry:target,baseEntry:base,pairs,expectedSource:result.expectation,confirm:true});
 const node=activePage(s).nodes[activePage(s).nodes[own].component.sourceMap[b.id]];
 assert.deepEqual(['desktop','tablet','mobile'].map(scope=>node.responsive[scope].backgroundColor),['#123abc','#234bcd','#345cde']);
 assert.equal(node.responsive.tablet.color,'#fedcba');assert.equal(node.props.text,'Cél');
 assert.deepEqual(node.metadata.inspectorStyleContract.fields,['desktop:backgroundColor','mobile:backgroundColor','tablet:backgroundColor','tablet:color']);
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);command(s,'history.undo');
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs.slice(0,3)),/nem kijelölt|szerkezeti/);
 command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{backgroundColor:'transparent'}});command(s,'selection.set',{ids:[own],primaryId:own});unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/helyi mezője/);
});

test('border-radius family slots preserve explicit zero or integer px per scope without transferring unrelated styles',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isSafeComponentFamilyBorderRadius,isSafeComponentFamilyStyleValue,isComponentFamilySlotNode}=await import('../core/component-family-slot-fields.js');
 assert.deepEqual(['0','1px','24px','999px','0px','1000px','-1px','1.5px','50%','2rem','024px'].map(isSafeComponentFamilyBorderRadius),[true,true,true,true,true,false,false,false,false,false,false]);assert.equal(isSafeComponentFamilyStyleValue('tablet-border-radius','0'),true);
 const make=(label,sizes,color)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'link',parentId:root,authored:true,props:{text:label,href:'/p/test',target:'_self'}});const id=s.selection.primaryId;
  for(const [device,borderRadius] of Object.entries(sizes))command(s,'responsive.set',{nodeId:id,device,patch:{borderRadius}});
  command(s,'responsive.set',{nodeId:id,device:'tablet',patch:{color}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Forrás',{desktop:'0',tablet:'8px',mobile:'12px'},'#123456'),target=make('Cél',{desktop:'16px',tablet:'24px',mobile:'32px'},'#abcdef');
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='link'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='link');
 assert.equal(isComponentFamilySlotNode('tablet-border-radius',{...a,responsive:{desktop:{borderRadius:'0'}}}),false);
 const pair=(kind,field)=>({slotId:crypto.randomUUID(),name:field,kind,source:{componentId:base.id,masterRevision:base.revision,nodeId:a.id,nodeType:'link',field},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'link',field}});
 const pairs=[pair('desktop-border-radius','desktop-border-radius'),pair('tablet-border-radius','tablet-border-radius'),pair('mobile-border-radius','mobile-border-radius'),pair('tablet-text-color','tablet-color')],s=stateAtSite(),own=linked(s,base),local=activePage(s).nodes[own].component.sourceMap[a.id];
 for(const [device,borderRadius] of Object.entries({desktop:'4px',tablet:'999px',mobile:'0px'}))command(s,'responsive.set',{nodeId:local,device,patch:{borderRadius}});
 command(s,'responsive.set',{nodeId:local,device:'tablet',patch:{color:'#fedcba'}});command(s,'selection.set',{ids:[own],primaryId:own});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,4);
 const before=structuredClone(s.document);command(s,'block.switch-library-preserve-text',{nodeId:own,entry:target,baseEntry:base,pairs,expectedSource:result.expectation,confirm:true});
 const node=activePage(s).nodes[activePage(s).nodes[own].component.sourceMap[b.id]];
 assert.deepEqual(['desktop','tablet','mobile'].map(scope=>node.responsive[scope].borderRadius),['4px','999px','0px']);
 assert.equal(node.responsive.tablet.color,'#fedcba');assert.equal(node.props.text,'Cél');
 assert.deepEqual(node.metadata.inspectorStyleContract.fields,['desktop:borderRadius','mobile:borderRadius','tablet:borderRadius','tablet:color']);
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);command(s,'history.undo');
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs.slice(0,3)),/nem kijelölt|szerkezeti/);
 command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{borderTopLeftRadius:'4px'}});command(s,'selection.set',{ids:[own],primaryId:own});unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/metaadat|nem kijelölt|szerkezeti/);command(s,'history.undo');
 command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{borderRadius:'50%'}});command(s,'selection.set',{ids:[own],primaryId:own});unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/helyi mezője/);
});

test('font-weight family slots preserve explicit finite 300–900 weights per scope without transferring unrelated styles',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isSafeComponentFamilyFontWeight,isSafeComponentFamilyStyleValue,isComponentFamilySlotNode}=await import('../core/component-family-slot-fields.js');
 assert.deepEqual(['300','400','500','600','700','800','900','200','1000','bold','400.0',400,' 400'].map(isSafeComponentFamilyFontWeight),[true,true,true,true,true,true,true,false,false,false,false,false,false]);assert.equal(isSafeComponentFamilyStyleValue('tablet-font-weight','300'),true);
 const make=(label,sizes,color)=>{
  const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId});const root=s.selection.primaryId;
  command(s,'element.add',{type:'link',parentId:root,authored:true,props:{text:label,href:'/p/test',target:'_self'}});const id=s.selection.primaryId;
  for(const [device,fontWeight] of Object.entries(sizes))command(s,'responsive.set',{nodeId:id,device,patch:{fontWeight}});
  command(s,'responsive.set',{nodeId:id,device:'tablet',patch:{color}});
  return libraryEntry(captureEditorBlock(s.document,root));
 };
 const base=make('Forrás',{desktop:'300',tablet:'400',mobile:'500'},'#123456'),target=make('Cél',{desktop:'600',tablet:'700',mobile:'800'},'#abcdef');
 const a=Object.values(base.snapshot.clipboard.nodes).find(n=>n.type==='link'),b=Object.values(target.snapshot.clipboard.nodes).find(n=>n.type==='link');
 assert.equal(isComponentFamilySlotNode('tablet-font-weight',{...a,responsive:{desktop:{fontWeight:'300'}}}),false);
 const pair=(kind,field)=>({slotId:crypto.randomUUID(),name:field,kind,source:{componentId:base.id,masterRevision:base.revision,nodeId:a.id,nodeType:'link',field},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'link',field}});
 const pairs=[pair('desktop-font-weight','desktop-font-weight'),pair('tablet-font-weight','tablet-font-weight'),pair('mobile-font-weight','mobile-font-weight'),pair('tablet-text-color','tablet-color')],s=stateAtSite(),own=linked(s,base),local=activePage(s).nodes[own].component.sourceMap[a.id];
 for(const [device,fontWeight] of Object.entries({desktop:'900',tablet:'600',mobile:'300'}))command(s,'responsive.set',{nodeId:local,device,patch:{fontWeight}});
 command(s,'responsive.set',{nodeId:local,device:'tablet',patch:{color:'#fedcba'}});command(s,'selection.set',{ids:[own],primaryId:own});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,4);
 const before=structuredClone(s.document);command(s,'block.switch-library-preserve-text',{nodeId:own,entry:target,baseEntry:base,pairs,expectedSource:result.expectation,confirm:true});
 const node=activePage(s).nodes[activePage(s).nodes[own].component.sourceMap[b.id]];
 assert.deepEqual(['desktop','tablet','mobile'].map(scope=>node.responsive[scope].fontWeight),['900','600','300']);
 assert.equal(node.responsive.tablet.color,'#fedcba');assert.equal(node.props.text,'Cél');
 assert.deepEqual(node.metadata.inspectorStyleContract.fields,['desktop:fontWeight','mobile:fontWeight','tablet:color','tablet:fontWeight']);
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);command(s,'history.undo');
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs.slice(0,3)),/nem kijelölt|szerkezeti/);
 command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{fontStyle:'italic'}});command(s,'selection.set',{ids:[own],primaryId:own});unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,own,target,base,pairs),/metaadat|nem kijelölt|szerkezeti/);command(s,'history.undo');
 unchanged(s,()=>command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{fontWeight:'bold'}}),/Érvénytelen választási lehetőség/);assert.equal(isComponentFamilySlotNode('mobile-font-weight',{...a,responsive:{mobile:{fontWeight:'bold'}}}),false);
});

test('authored structural surface slots preserve explicit backgrounds and radius on a container while target children remain target-authored',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isComponentFamilySlotNode,componentFamilySlotField}=await import('../core/component-family-slot-fields.js');
 const make=(label,bg,r)=>{const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId,name:label,authored:true});const root=s.selection.primaryId;
  command(s,'responsive.set',{nodeId:root,device:'desktop',patch:{backgroundColor:bg}});
  command(s,'responsive.set',{nodeId:root,device:'mobile',patch:{borderRadius:r}});
  command(s,'element.add',{type:'heading',parentId:root,authored:true,props:{text:label+' child'}});return libraryEntry(captureEditorBlock(s.document,root));};
 const source=make('Own A','#112233','8px'),target=make('Own B','#445566','16px'),a=source.snapshot.clipboard.nodes[source.snapshot.clipboard.rootIds[0]],b=target.snapshot.clipboard.nodes[target.snapshot.clipboard.rootIds[0]];
 for(const nodeType of ['section','container','row','columns','flex','grid','stack','group']){assert.equal(componentFamilySlotField('desktop-background-color',nodeType),'desktop-background-color');assert.equal(componentFamilySlotField('mobile-border-radius',nodeType),'mobile-border-radius');for(const denied of ['plain-text','link-url','desktop-font-weight','desktop-text-color','desktop-font-size'])assert.equal(componentFamilySlotField(denied,nodeType),null);}
 for(const type of ['root','custom','slot','component','image','card'])assert.equal(componentFamilySlotField('desktop-background-color',type),null);
 assert.equal(isComponentFamilySlotNode('desktop-background-color',a),true);assert.equal(isComponentFamilySlotNode('tablet-background-color',a),false);assert.equal(isComponentFamilySlotNode('desktop-background-color',{...a,metadata:{}}),false);assert.equal(isComponentFamilySlotNode('desktop-background-color',{...a,locked:true}),false);
 const pair=kind=>({slotId:crypto.randomUUID(),name:kind,kind,source:{componentId:source.id,masterRevision:source.revision,nodeId:a.id,nodeType:'container',field:kind},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'container',field:kind}});
 const pairs=[pair('desktop-background-color'),pair('mobile-border-radius')],s=stateAtSite(),wrapper=linked(s,source),local=activePage(s).nodes[wrapper].component.sourceMap[a.id];
 command(s,'responsive.set',{nodeId:local,device:'desktop',patch:{backgroundColor:'#abcdef'}});command(s,'responsive.set',{nodeId:local,device:'mobile',patch:{borderRadius:'24px'}});command(s,'selection.set',{ids:[wrapper],primaryId:wrapper});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,wrapper,target,source,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,2);
 const before=structuredClone(s.document);command(s,'block.switch-library-preserve-text',{nodeId:wrapper,entry:target,baseEntry:source,pairs,expectedSource:result.expectation,confirm:true});const node=activePage(s).nodes[activePage(s).nodes[wrapper].component.sourceMap[b.id]];
 assert.equal(node.responsive.desktop.backgroundColor,'#abcdef');assert.equal(node.responsive.mobile.borderRadius,'24px');assert.equal(activePage(s).nodes[node.children[0]].props.text,'Own B child');assert.deepEqual(node.metadata.inspectorStyleContract.fields,['desktop:backgroundColor','mobile:borderRadius']);
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);command(s,'history.undo');
 command(s,'responsive.set',{nodeId:local,device:'desktop',patch:{paddingTop:'12px'}});command(s,'selection.set',{ids:[wrapper],primaryId:wrapper});unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,wrapper,target,source,pairs),/metaadat|nem kijelölt|szerkezeti/);
});

test('sixteen declared exact family slots switch in one Undo while seventeen remains rejected',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {FAMILY_SLOT_KINDS,componentFamilySlotField}=await import('../core/component-family-slot-fields.js');
 const {FAMILY_SLOT_LIMITS}=await import('../core/component-family-slot-schema.js');assert.equal(FAMILY_SLOT_LIMITS.slots,16);
 const scopes=['desktop','tablet','mobile'];const values=(base,i)=>({color:'#'+(base+i).toString(16).padStart(6,'0'),backgroundColor:'#'+(base+i+50).toString(16).padStart(6,'0'),fontSize:(base%30+20+i)+'px',borderRadius:(base%20+2+i)+'px',fontWeight:String(300+((base+i)%7)*100)});
 const make=(label,base)=>{const s=stateAtSite();command(s,'element.add',{type:'link',parentId:activePage(s).rootId,name:label,authored:true,props:{text:label,href:'/p/test',target:'_self'}});const root=s.selection.primaryId;for(const [i,device] of scopes.entries())command(s,'responsive.set',{nodeId:root,device,patch:values(base,i)});return libraryEntry(captureEditorBlock(s.document,root));};
 const source=make('Source',31),target=make('Target',45),a=source.snapshot.clipboard.nodes[source.snapshot.clipboard.rootIds[0]],b=target.snapshot.clipboard.nodes[target.snapshot.clipboard.rootIds[0]];
 const pair=kind=>{const field=componentFamilySlotField(kind,'link');return {slotId:crypto.randomUUID(),name:kind,kind,source:{componentId:source.id,masterRevision:source.revision,nodeId:a.id,nodeType:'link',field},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'link',field}}};
 const pairs=FAMILY_SLOT_KINDS.filter(k=>k!=='link-url'&&!['-border-color','-border-width','-border-style'].some(t=>k.endsWith(t))).map(pair);assert.equal(pairs.length,16);
 const s=stateAtSite(),wrapper=linked(s,source),local=activePage(s).nodes[wrapper].component.sourceMap[a.id];command(s,'content.properties.set',{nodeId:local,patch:{text:'16 own slot text'}});for(const [i,device] of scopes.entries())command(s,'responsive.set',{nodeId:local,device,patch:values(60,i)});command(s,'selection.set',{ids:[wrapper],primaryId:wrapper});
 unchanged(s,()=>compareLibraryFamilyTextOverrideSwitch(s.document,wrapper,target,source,[...pairs,pair('link-url')]),/Nincs kompatibilis/);
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,wrapper,target,source,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,16);const before=structuredClone(s.document);
 command(s,'block.switch-library-preserve-text',{nodeId:wrapper,entry:target,baseEntry:source,pairs,expectedSource:result.expectation,confirm:true});const node=activePage(s).nodes[activePage(s).nodes[wrapper].component.sourceMap[b.id]];
 assert.equal(node.props.text,'16 own slot text');for(const [i,scope] of scopes.entries())for(const [key,value] of Object.entries(values(60,i)))assert.equal(node.responsive[scope][key],value);
 assert.equal(node.metadata.inspectorStyleContract.fields.length,15);const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);
});

test('border-color slots preserve explicit own HEX across all scopes and never carry border thickness or children',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');
 const {isComponentFamilySlotNode,componentFamilySlotField,isSafeComponentFamilyStyleValue}=await import('../core/component-family-slot-fields.js');
 const scopes=['desktop','tablet','mobile'];const colors=['#123456','#234567','#345678'],next=['#aabbcc','#bbccdd','#ccddee'];
 const make=(label,base,width)=>{const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId,name:label,authored:true});const root=s.selection.primaryId;for(const [i,device] of scopes.entries())command(s,'responsive.set',{nodeId:root,device,patch:{borderColor:base[i],borderWidth:width,borderStyle:'solid'}});command(s,'element.add',{type:'heading',parentId:root,authored:true,props:{text:label+' child'}});return libraryEntry(captureEditorBlock(s.document,root));};
 const source=make('Own Source',colors,'1px'),target=make('Own Target',next,'3px'),a=source.snapshot.clipboard.nodes[source.snapshot.clipboard.rootIds[0]],b=target.snapshot.clipboard.nodes[target.snapshot.clipboard.rootIds[0]];
 for(const scope of scopes){const k=scope+'-border-color';assert.equal(componentFamilySlotField(k,'container'),k);assert.equal(componentFamilySlotField(k,'link'),k);assert.equal(componentFamilySlotField(k,'image'),null);assert.equal(isComponentFamilySlotNode(k,a),true);assert.equal(isComponentFamilySlotNode(k,{...a,metadata:{}}),false);assert.equal(isComponentFamilySlotNode(k,{...a,locked:true}),false);assert.equal(isComponentFamilySlotNode(k,{...a,responsive:{}}),false);for(const v of ['#FFFFFF','#123','#12345678','transparent','currentColor','red','url(x)',' #112233',123])assert.equal(isSafeComponentFamilyStyleValue(k,v),false);assert.equal(isSafeComponentFamilyStyleValue(k,'#123abc'),true);}
 const pairs=scopes.map(scope=>{const kind=scope+'-border-color';return{slotId:crypto.randomUUID(),name:kind,kind,source:{componentId:source.id,masterRevision:source.revision,nodeId:a.id,nodeType:'container',field:kind},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'container',field:kind}}});
 const s=stateAtSite(),wrapper=linked(s,source),local=activePage(s).nodes[wrapper].component.sourceMap[a.id];const own=['#abcdef','#bcdefa','#cdefab'];for(const [i,device] of scopes.entries())command(s,'responsive.set',{nodeId:local,device,patch:{borderColor:own[i]}});command(s,'selection.set',{ids:[wrapper],primaryId:wrapper});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,wrapper,target,source,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,3);const before=structuredClone(s.document);
 command(s,'block.switch-library-preserve-text',{nodeId:wrapper,entry:target,baseEntry:source,pairs,expectedSource:result.expectation,confirm:true});const node=activePage(s).nodes[activePage(s).nodes[wrapper].component.sourceMap[b.id]];
 for(const [i,scope] of scopes.entries()){assert.equal(node.responsive[scope].borderColor,own[i]);assert.equal(node.responsive[scope].borderWidth,'3px');assert.equal(node.responsive[scope].borderStyle,'solid');}assert.equal(activePage(s).nodes[node.children[0]].props.text,'Own Target child');assert.deepEqual(node.metadata.inspectorStyleContract.fields,[...b.metadata.inspectorStyleContract.fields].sort());
 const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);
});

test('border-width and border-style slots preserve six finite explicit values with no color or side override transfer',async()=>{
 const {compareLibraryFamilyTextOverrideSwitch}=await import('../core/component-instances.js');const {isSafeComponentFamilyBorderWidth,isSafeComponentFamilyBorderStyle,isComponentFamilySlotNode,componentFamilySlotField}=await import('../core/component-family-slot-fields.js');
 assert.deepEqual(['0','0px','1px','128px','129px','-1px','01px','1.5px','2rem','calc(2px)',4].map(isSafeComponentFamilyBorderWidth),[true,true,true,true,false,false,false,false,false,false,false]);assert.deepEqual(['none','solid','dashed','dotted','double','hidden','groove','SOLID',' solid',1].map(isSafeComponentFamilyBorderStyle),[true,true,true,true,true,false,false,false,false,false]);
 const scopes=['desktop','tablet','mobile'];const make=(label,width,style,color)=>{const s=stateAtSite();command(s,'element.add',{type:'container',parentId:activePage(s).rootId,name:label,authored:true});const root=s.selection.primaryId;for(const device of scopes)command(s,'responsive.set',{nodeId:root,device,patch:{borderWidth:width,borderStyle:style,borderColor:color}});command(s,'element.add',{type:'heading',parentId:root,authored:true,props:{text:label+' child'}});return libraryEntry(captureEditorBlock(s.document,root));};
 const source=make('Own Source','1px','solid','#123456'),target=make('Own Target','4px','dotted','#abcdef'),a=source.snapshot.clipboard.nodes[source.snapshot.clipboard.rootIds[0]],b=target.snapshot.clipboard.nodes[target.snapshot.clipboard.rootIds[0]];
 const pairs=scopes.flatMap(scope=>['border-width','border-style'].map(suffix=>{const kind=scope+'-'+suffix;assert.equal(componentFamilySlotField(kind,'container'),kind);assert.equal(componentFamilySlotField(kind,'image'),null);assert.equal(isComponentFamilySlotNode(kind,a),true);assert.equal(isComponentFamilySlotNode(kind,{...a,responsive:{}}),false);return {slotId:crypto.randomUUID(),name:kind,kind,source:{componentId:source.id,masterRevision:source.revision,nodeId:a.id,nodeType:'container',field:kind},target:{componentId:target.id,masterRevision:target.revision,nodeId:b.id,nodeType:'container',field:kind}}}));
 const s=stateAtSite(),wrapper=linked(s,source),local=activePage(s).nodes[wrapper].component.sourceMap[a.id],widths=['0','8px','128px'],styles=['none','dashed','double'];for(const [i,device] of scopes.entries())command(s,'responsive.set',{nodeId:local,device,patch:{borderWidth:widths[i],borderStyle:styles[i]}});command(s,'selection.set',{ids:[wrapper],primaryId:wrapper});
 const result=compareLibraryFamilyTextOverrideSwitch(s.document,wrapper,target,source,pairs);assert.equal(result.canSwitch,true);assert.equal(result.preservedTextSlots.length,6);const before=structuredClone(s.document);command(s,'block.switch-library-preserve-text',{nodeId:wrapper,entry:target,baseEntry:source,pairs,expectedSource:result.expectation,confirm:true});const node=activePage(s).nodes[activePage(s).nodes[wrapper].component.sourceMap[b.id]];
 for(const [i,scope] of scopes.entries()){assert.equal(node.responsive[scope].borderWidth,widths[i]);assert.equal(node.responsive[scope].borderStyle,styles[i]);assert.equal(node.responsive[scope].borderColor,'#abcdef');}assert.equal(activePage(s).nodes[node.children[0]].props.text,'Own Target child');assert.deepEqual(node.metadata.inspectorStyleContract.fields,[...b.metadata.inspectorStyleContract.fields].sort());const after=structuredClone(s.document);command(s,'history.undo');assert.deepEqual(s.document,before);command(s,'history.redo');assert.deepEqual(s.document,after);
});
