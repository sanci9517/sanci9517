import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,createPage,createNode} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261202-persistent-components-v1';
import {execute} from '../core/commands.js?v=20261202-persistent-components-v1';
import {captureEditorBlock,listEditorBlocks} from '../core/editor-blocks.js?v=20261202-persistent-components-v1';
import {validateLibrarySnapshot,validateLibraryEntry,getLibraryInstanceState,compareLibraryInstance,isLinkedComponentInstance,LIBRARY_SNAPSHOT_MAX_BYTES} from '../core/component-instances.js';
import {hasPublicNodeCapability} from '../core/capability-matrix.js?v=20261202-persistent-components-v1';
import {validatePageForPublication} from '../core/authored-content.js?v=20261203-integrations-tiktok-player-v1';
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
  const before=structuredClone(state.document),historyCount=state.history.past.length;
  command(state,'block.refresh-library',{nodeId:instanceId,entry:latest,confirm:true});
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
