import test from 'node:test';
import assert from 'node:assert/strict';
import {listEditorBlocks,listEditorBlockCategories,instantiateEditorBlock,captureEditorBlock,captureEditorSelection} from '../core/editor-blocks.js?v=20261205-studio-tools-v1';
import {isDetachedReusableBlock} from '../core/design-system/block-catalog.js?v=20261205-brand-authoring-v1';
import {createNode,createDocument,createPage,canContain} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261205-studio-tools-v1';
import {execute} from '../core/commands.js?v=20261205-studio-tools-v1';
import {hasPublicNodeCapability} from '../core/capability-matrix.js?v=20261205-studio-tools-v1';
import {assertValidEditorDocument} from '../core/validation.js?v=20261205-studio-tools-v1';
import {authoredNodeHtml,validatePageForPublication} from '../core/authored-content.js?v=20261205-studio-tools-v1';
import {resolveNodeStyle} from '../core/canvas-engine.js?v=20261205-studio-tools-v1';
import {pageInteractionAttributes} from '../core/page-interactions.js?v=20261203-editor-pro-authoring-v1';
import {resolveResponsiveValue} from '../core/responsive.js?v=20261122-edt024-responsive-prototype-safety-v1';

const BRAND_BLOCKS=['service-overview','offer-comparison','portfolio-case','process-roadmap','sponsor-logo-grid','metric-highlights','product-spotlight','event-agenda','article-outline','contact-directory'];
const action=(state,type,payload)=>execute(state,{type,payload});
const stateAtSite=(siteId='site-blocks')=>{
  const document=createDocument(createPage(),{modern:true});
  document.siteId=siteId;
  return createEditorState(document);
};
const inserted=(state,templateId,parentId,index)=>{
  action(state,'block.insert',{templateId,parentId,index});
  return activePage(state).nodes[state.selection.primaryId];
};
const nodesBelow=(page,rootId)=>{
  const visit=id=>[page.nodes[id],...page.nodes[id].children.flatMap(visit)];
  return visit(rootId);
};
const assertUnchanged=(state,callback,message)=>{
  const before=structuredClone({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence});
  assert.throws(callback,message);
  assert.deepEqual({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence},before);
};

test('detached block catalog lists twenty-three immutable safe patterns with new IDs each time',()=>{
  const listed=listEditorBlocks();
  assert.deepEqual(listed.map(item=>item.id),[
    'creator-hero','schedule-board','content-grid','creator-about','community-callout','partner-intro','creator-faq','creator-footer',
    'creator-media-kit','highlight-editorial','community-guide','stream-news','collaboration-cta',...BRAND_BLOCKS
  ]);
  assert.ok(listed.every(item=>item.version===1&&item.schemaVersion===1&&item.preview.every(line=>typeof line==='string')));
  listed[0].preview[0]='mutated';
  assert.equal(listEditorBlocks()[0].preview[0],'Játék. Élmény. Közösség.');
  for(const entry of listEditorBlocks()){
    const first=instantiateEditorBlock(entry.id),second=instantiateEditorBlock(entry.id);
    const root=first.nodes[first.rootId];
    assert.equal(root.parentId,null);
    assert.ok(isDetachedReusableBlock(root),entry.id);
    assert.equal(root.metadata.blockTemplateId,entry.id);
    assert.ok(Object.keys(first.nodes).every(id=>!Object.hasOwn(second.nodes,id)),entry.id);
    for(const node of Object.values(first.nodes)){
      assert.ok(hasPublicNodeCapability(node),node.type);
      assert.equal(node.component,null,'the copy is never linked to a master record');
      assert.ok(!node.props?.href||node.props.href==='/',node.props?.href);
      assert.equal(node.props?.assetId,undefined,'template invents no media asset');
      assert.equal(node.props?.src,undefined,'template invents no remote media');
      assert.equal(node.type==='schedule'||node.metadata.contentVersion===1,true);
      for(const childId of node.children){
        const child=first.nodes[childId];
        assert.equal(child.parentId,node.id);
        assert.equal(canContain(node,child.type),true);
      }
    }
  }
  assert.throws(()=>instantiateEditorBlock('unknown'),/Ismeretlen/);
  assert.throws(()=>instantiateEditorBlock('__proto__'),/Ismeretlen/);
});

test('block categories cover every previous and new section with stable Hungarian labels and independent copies',()=>{
  const expected=[['creator','Alkotói és stream',7],['business','Üzlet és márka',7],['content','Tartalom és bemutatás',6],['contact','Kapcsolat és navigáció',3]];
  const categories=listEditorBlockCategories(),blocks=listEditorBlocks();
  assert.deepEqual(categories,expected.map(([id,label])=>({id,label})));
  for(const [id,label,count] of expected){
    const matching=blocks.filter(block=>block.category===id);
    assert.equal(matching.length,count);
    assert.ok(matching.every(block=>block.categoryLabel===label));
  }
  assert.ok(blocks.every(block=>categories.some(category=>category.id===block.category&&category.label===block.categoryLabel)));
  categories[0].label='mutated';blocks[0].category='mutated';
  assert.equal(listEditorBlockCategories()[0].label,'Alkotói és stream');
  assert.equal(listEditorBlocks()[0].category,'creator');
});

test('each insertion is one canonical history operation: all catalog patterns compose into a publication-valid draft',()=>{
  const state=stateAtSite();
  const original=structuredClone(state.document);
  const hero=inserted(state,'creator-hero');
  const grid=nodesBelow(activePage(state),hero.id).find(node=>node.name==='Nyitóblokk elrendezése');
  assert.equal(resolveResponsiveValue(grid.responsive,'gridTemplateColumns','mobile').value,'minmax(0, 1fr)');
  const cta=nodesBelow(activePage(state),hero.id).find(node=>node.type==='button');
  assert.equal(cta.interactions[0].action,'scroll-to');
  assert.equal(activePage(state).nodes[cta.interactions[0].targetId].name,'Közösségi tér');
  assert.equal(state.history.past.length,1);
  assert.equal(state.history.past[0].action.type,'block.insert');
  assert.equal(state.document.revision,1);
  assert.equal(state.persistence.dirty,true);
  assert.equal(activePage(state).status,'draft');
  assert.deepEqual(state.selection.ids,[hero.id]);
  action(state,'history.undo');
  assert.deepEqual(state.document,original);
  assert.equal(state.selection.primaryId,null);
  action(state,'history.redo');
  assert.equal(state.selection.primaryId,hero.id);
  for(const template of listEditorBlocks().slice(1))inserted(state,template.id);
  const schedule=Object.values(activePage(state).nodes).find(node=>node.type==='schedule');
  assert.equal(schedule.props.schedule.mode,'upcoming');
  assert.equal(schedule.props.schedule.limit,6);
  assert.deepEqual(schedule.dataBindings.schedule,{source:'schedule_items',version:1});
  assert.equal(state.history.past.length,listEditorBlocks().length);
  assert.equal(state.document.revision,listEditorBlocks().length);
  assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
  assert.doesNotThrow(()=>validatePageForPublication(activePage(state)));
  assert.equal(activePage(state).status,'draft','insertion does not change publication status');
});


test('new general site blocks use native editable nodes, explicit responsive layouts and no fabricated assets, statistics or prices',()=>{
  const expectedGrids={
    'service-overview':['repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))','minmax(0, 1fr)'],
    'portfolio-case':['minmax(0, 2fr) minmax(0, 3fr)','minmax(0, 2fr) minmax(0, 3fr)','minmax(0, 1fr)'],
    'process-roadmap':['repeat(3, minmax(0, 1fr))','minmax(0, 1fr)','minmax(0, 1fr)'],
    'sponsor-logo-grid':['repeat(6, minmax(0, 1fr))','repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))'],
    'metric-highlights':['repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))','minmax(0, 1fr)'],
    'product-spotlight':['repeat(2, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))','minmax(0, 1fr)'],
    'article-outline':['minmax(0, 1fr) minmax(0, 3fr)','minmax(0, 1fr)','minmax(0, 1fr)'],
    'contact-directory':['repeat(2, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))','minmax(0, 1fr)']
  };
  const state=stateAtSite();
  const roots=new Map();
  for(const id of BRAND_BLOCKS){
    const root=inserted(state,id);roots.set(id,root.id);
    const nodes=nodesBelow(activePage(state),root.id),grid=nodes.find(node=>node.style.display==='grid');
    assert.equal(nodes.filter(node=>node.type==='heading'&&Number(node.props.level)===2).length,1,id+' has one section title');
    assert.ok(nodes.every(node=>hasPublicNodeCapability(node)&&node.component===null));
    assert.doesNotMatch(JSON.stringify(nodes),/https?:\/\/|javascript:|data:|url\(|@[^ ]+\.[a-z]+/i,id+' uses no external destination or executable markup');
    if(grid){
      assert.deepEqual(['desktop','tablet','mobile'].map(device=>resolveNodeStyle(grid,device).gridTemplateColumns),expectedGrids[id]);
    } else assert.equal(expectedGrids[id],undefined);
    for(const node of nodes){
      for(const device of ['desktop','tablet','mobile']){
        assert.equal(authoredNodeHtml(node,{device,editor:true}),authoredNodeHtml(node,{device,editor:false}),'shared authored output for '+node.name);
      }
      for(const interaction of node.interactions??[])assert.ok(nodes.some(n=>n.id===interaction.targetId),'all actions stay inside the section');
    }
  }
  const current=activePage(state);
  const sponsor=nodesBelow(current,roots.get('sponsor-logo-grid')).find(node=>node.name==='Logóhelyek');
  assert.equal(sponsor.children.length,6);
  for(const id of sponsor.children){
    assert.equal(current.nodes[id].type,'section');
    assert.ok(canContain(current.nodes[id],'image'),'each logo has an actual media insertion container');
    assert.equal(current.nodes[id].children.length,1);
  }
  const metricValues=nodesBelow(current,roots.get('metric-highlights')).filter(node=>node.props.text==='—');
  assert.equal(metricValues.length,3,'metric values are explicitly not provided');
  const product=nodesBelow(current,roots.get('product-spotlight'));
  assert.ok(product.some(node=>node.type==='text'&&node.props.text==='Ár és elérhetőség: nincs megadva.'));
  assert.ok(product.some(node=>node.type==='section'&&node.name==='Termékvizuál helye'&&canContain(node,'image')));
  assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
  assert.doesNotThrow(()=>validatePageForPublication(current));
  assert.ok(new TextEncoder().encode(JSON.stringify(state.document)).length<180000,'the whole new batch fits the server page budget');
  assert.equal(current.status,'draft');
});

test('native editable offer/event tables and article jump targets survive round-trip, content edit, undo and redo',()=>{
  const state=stateAtSite();
  for(const id of ['offer-comparison','event-agenda']){
    const root=inserted(state,id),table=nodesBelow(activePage(state),root.id).find(node=>node.type==='table');
    assert.equal(table.props.header,true);assert.equal(table.props.rowHeader,true);assert.equal(table.props.sortable,false);
    const html=authoredNodeHtml(table,{device:'mobile'});
    assert.match(html,/role="region"[^>]+tabindex="0"/);
    assert.match(html,/<caption>[^<]+<\/caption>/);
    assert.match(html,/<th scope="col"/);assert.match(html,/<th scope="row"/);
    const newRows=structuredClone(table.props.rows);newRows[1][1]='Saját adat & részlet';
    const original=table.props.rows[1][1];
    action(state,'content.properties.set',{nodeId:table.id,patch:{rows:newRows}});
    assert.match(authoredNodeHtml(activePage(state).nodes[table.id]),/Saját adat &amp; részlet/);
    action(state,'history.undo');assert.equal(activePage(state).nodes[table.id].props.rows[1][1],original);
    action(state,'history.redo');assert.equal(activePage(state).nodes[table.id].props.rows[1][1],'Saját adat & részlet');
  }
  const first=inserted(state,'article-outline'),second=inserted(state,'article-outline');
  const page=activePage(state),one=nodesBelow(page,first.id),two=nodesBelow(page,second.id);
  assert.ok(one.every(node=>!two.some(other=>other.id===node.id)));
  for(const nodes of [one,two]){
    const buttons=nodes.filter(node=>node.type==='button');assert.equal(buttons.length,3);
    for(const button of buttons){
      const target=nodes.find(node=>node.id===button.interactions[0].targetId);
      assert.equal(target.type,'heading');assert.equal(target.props.text,button.props.text);
      const attrs=pageInteractionAttributes(button,page.nodes);
      assert.ok(Object.values(attrs).some(value=>String(value).includes(target.id)),target.name+' is a real action target');
    }
  }
  const restored=createEditorState(JSON.parse(JSON.stringify(state.document)));
  assert.deepEqual(restored.document,state.document);
  assert.doesNotThrow(()=>validatePageForPublication(activePage(restored)));
  assert.equal(activePage(restored).status,'draft');
});

test('section snapshots are detached, same-site, independent copies with all internal targets remapped',()=>{
  const state=stateAtSite();
  const source=inserted(state,'creator-hero');
  const sourceNodes=nodesBelow(activePage(state),source.id);
  const caption=sourceNodes.find(node=>node.name==='Játék. Élmény. Közösség.');
  const panel=sourceNodes.find(node=>node.name==='Közösségi tér');
  action(state,'accessibility.set',{nodeId:panel.id,patch:{id:'community-panel'}});
  action(state,'element.add',{type:'link',parentId:source.id,authored:true,props:{text:'Panel',href:'#community-panel'}});
  const oldLink=activePage(state).nodes[state.selection.primaryId];
  const snapshot=captureEditorBlock(state.document,source.id,{siteId:state.document.siteId});
  assert.equal(snapshot.name,source.name);
  const snapshotBytes=JSON.stringify(snapshot);
  const oldRevision=state.document.revision;
  action(state,'content.properties.set',{nodeId:caption.id,patch:{text:'Módosított forrás'}});
  const samePage=activePage(state);
  action(state,'block.insert-custom',{snapshot,siteId:state.document.siteId,parentId:samePage.rootId,index:0});
  const copy=activePage(state).nodes[state.selection.primaryId],copyNodes=nodesBelow(activePage(state),copy.id);
  assert.equal(copy.type,'custom');
  assert.ok(isDetachedReusableBlock(copy));
  assert.equal(activePage(state).nodes[samePage.rootId].children[0],copy.id);
  assert.equal(copyNodes.length,sourceNodes.length+2,'every captured element plus wrapper is present');
  assert.ok(copyNodes.every(node=>!Object.hasOwn(snapshot.clipboard.nodes,node.id)));
  const copiedCaption=copyNodes.find(node=>node.name===caption.name);
  assert.equal(copiedCaption.props.text,'Játék. Élmény. Közösség.');
  assert.equal(activePage(state).nodes[caption.id].props.text,'Módosított forrás');
  const copiedPanel=copyNodes.find(node=>node.name===panel.name),copiedLink=copyNodes.find(node=>node.type==='link');
  assert.notEqual(copiedPanel.accessibility.id,'community-panel');
  assert.equal(copiedLink.props.href,'#'+copiedPanel.accessibility.id);
  assert.equal(activePage(state).nodes[oldLink.id].props.href,'#community-panel');
  const copiedButton=copyNodes.find(node=>node.type==='button');
  assert.equal(copiedButton.interactions[0].targetId,copiedPanel.id);
  assert.equal(state.document.revision,oldRevision+2,'capture did not modify the source');
  assert.equal(JSON.stringify(snapshot),snapshotBytes,'insertion never consumes or mutates a snapshot');
  const copiedId=copy.id;
  action(state,'history.undo');
  assert.equal(activePage(state).nodes[copiedId],undefined);
  action(state,'history.redo');
  assert.equal(state.selection.primaryId,copiedId);
  assert.doesNotThrow(()=>validatePageForPublication(activePage(state)));

  const destination=stateAtSite(state.document.siteId);
  action(destination,'block.insert-custom',{snapshot,siteId:destination.document.siteId});
  const destinationRoot=activePage(destination).nodes[destination.selection.primaryId];
  const destinationNodes=nodesBelow(activePage(destination),destinationRoot.id);
  assert.equal(destinationRoot.type,'custom');
  assert.ok(destinationNodes.every(node=>!samePage.nodes[node.id]));
  assert.equal(destinationNodes.find(node=>node.type==='button').interactions[0].targetId,
    destinationNodes.find(node=>node.name===panel.name).id);
  assert.equal(destinationNodes.find(node=>node.type==='link').props.href,
    '#'+destinationNodes.find(node=>node.name===panel.name).accessibility.id);
  assert.doesNotThrow(()=>assertValidEditorDocument(destination.document));
  assert.doesNotThrow(()=>validatePageForPublication(activePage(destination)));
});

test('invalid targets, unscoped or foreign sites, forged legacy markers, and corrupt snapshots fail atomically',()=>{
  const state=stateAtSite(),root=activePage(state).rootId;
  assertUnchanged(state,()=>action(state,'element.add',{type:'component',parentId:root,authored:true}),/kész blokk/);
  assertUnchanged(state,()=>action(state,'element.add',{type:'custom',parentId:root,authored:true}),/kész blokk/);
  assert.equal(hasPublicNodeCapability(createNode('component')),false);
  assert.equal(hasPublicNodeCapability(createNode('custom',{metadata:{contentVersion:1},children:['child']})),false);
  assert.equal(hasPublicNodeCapability(createNode('component',{metadata:{contentVersion:1,detachedBlockVersion:1,blockKind:'template',blockTemplateId:'unknown'},children:['child']})),false);
  const source=inserted(state,'creator-hero');
  const snapshot=captureEditorBlock(state.document,source.id);
  const text=nodesBelow(activePage(state),source.id).find(node=>node.type==='text');
  assertUnchanged(state,()=>inserted(state,'creator-faq',text.id),/nem fogadja/);
  assertUnchanged(state,()=>action(state,'block.insert-custom',{snapshot,parentId:text.id}),/nem fogadja/);
  action(state,'element.lock.set',{nodeId:source.id,locked:true});
  assertUnchanged(state,()=>inserted(state,'creator-faq',source.id),/locked/);
  assertUnchanged(state,()=>action(state,'block.insert-custom',{snapshot,parentId:source.id}),/locked/);
  assert.throws(()=>captureEditorBlock(state.document,source.id),/zárolt/);
  assert.throws(()=>captureEditorBlock(state.document,text.id),/zárolt/);
  action(state,'element.lock.set',{nodeId:source.id,locked:false});
  assert.throws(()=>captureEditorBlock(state.document,root),/Jelölj ki/);
  assert.throws(()=>captureEditorBlock(state.document,source.id,{siteId:'another-site'}),/webhely-azonosító/);

  const other=stateAtSite('another-site');
  assertUnchanged(other,()=>action(other,'block.insert-custom',{snapshot}),/webhelyen/);
  assertUnchanged(other,()=>action(other,'block.insert-custom',{snapshot,siteId:state.document.siteId}),/webhely-azonosító/);
  const noSite=stateAtSite(null);
  assertUnchanged(noSite,()=>action(noSite,'block.insert-custom',{snapshot}),/webhely-azonosító/);

  const corrupt=structuredClone(snapshot),oldRoot=corrupt.clipboard.rootIds[0];
  corrupt.clipboard.nodes[oldRoot].children.push(oldRoot);
  assertUnchanged(state,()=>action(state,'block.insert-custom',{snapshot:corrupt}),/sérült/);
  const orphaned=structuredClone(snapshot),orphan=createNode('text');
  orphaned.clipboard.nodes[orphan.id]=orphan;
  assertUnchanged(state,()=>action(state,'block.insert-custom',{snapshot:orphaned}),/árva/);
  const tooBig=structuredClone(snapshot);
  for(let i=0;i<200;i++){const node=createNode('text');tooBig.clipboard.nodes[node.id]=node;}
  assertUnchanged(state,()=>action(state,'block.insert-custom',{snapshot:tooBig}),/200/);
  const external=structuredClone(snapshot),button=Object.values(external.clipboard.nodes).find(node=>node.type==='button');
  button.interactions[0].targetId='other-page-node';
  assertUnchanged(state,()=>action(state,'block.insert-custom',{snapshot:external}),/blokkon belül/);
  // A standalone CTA whose target sits outside the selection is not a reusable block.
  assert.throws(()=>captureEditorBlock(state.document,button.id),/blokkon belül/);
});

test('capture admission bounds the selection before making a reusable clone',()=>{
  function fixture({count,textLength=1,locked=false}){
    const document=createDocument(createPage());
    document.siteId='bounded-site';
    const page=document.pages[document.activePageId],root=page.nodes[page.rootId];
    const section=createNode('section',{name:'Kijelölés',parentId:root.id});
    page.nodes[section.id]=section;root.children.push(section.id);
    for(let i=0;i<count;i++){
      const child=createNode('text',{parentId:section.id,props:{text:'s'.repeat(textLength)},locked:locked&&i===0});
      page.nodes[child.id]=child;section.children.push(child.id);
    }
    assert.doesNotThrow(()=>assertValidEditorDocument(document));
    return {document,section};
  }
  const many=fixture({count:200}); // wrapper itself is the 201st element
  assert.throws(()=>captureEditorBlock(many.document,many.section.id),/200/);
  const bytes=fixture({count:35,textLength:19_000});
  assert.throws(()=>captureEditorBlock(bytes.document,bytes.section.id),/túl nagy/);
  const locked=fixture({count:1,locked:true});
  assert.throws(()=>captureEditorBlock(locked.document,locked.section.id),/zárolt/);
});

test('multi-selection capture is detached, ordered, deduplicated and inserted in one history step',()=>{
 const state=stateAtSite(),root=activePage(state).rootId;
 action(state,'element.add',{type:'container',parentId:root});const a=state.selection.primaryId;
 action(state,'element.add',{type:'text',parentId:a,props:{text:'A'}});const child=state.selection.primaryId;
 action(state,'element.add',{type:'text',parentId:root,props:{text:'B'}});const b=state.selection.primaryId;
 const before=structuredClone(state.document),snapshot=captureEditorSelection(state.document,[b,child,a],{name:'Közös blokk'});
 assert.deepEqual(state.document,before);assert.equal(snapshot.name,'Közös blokk');
 const c=snapshot.clipboard,wrapper=c.nodes[c.rootIds[0]];
 assert.equal(wrapper.type,'container');assert.deepEqual(wrapper.children,[a,b]);
 assert.equal(c.nodes[a].parentId,wrapper.id);assert.equal(c.nodes[b].parentId,wrapper.id);assert.equal(c.nodes[child].parentId,a);
 assert.deepEqual(captureEditorSelection(state.document,[a,b],{name:'Közös blokk'}),snapshot);
 assert.deepEqual(captureEditorSelection(state.document,[a,child]),captureEditorBlock(state.document,a));
 action(state,'block.insert-custom',{snapshot,parentId:root,siteId:state.document.siteId});
 const copy=nodesBelow(activePage(state),state.selection.primaryId);
 assert.ok(copy.some(node=>node.props.text==='A'));assert.ok(copy.some(node=>node.props.text==='B'));
 assert.ok(copy.every(node=>!Object.hasOwn(c.nodes,node.id)));
 action(state,'history.undo');assert.deepEqual(state.document,before);
 action(state,'history.redo');assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
});
test('multi-selection capture rejects locked, root, cross-site, oversized and external-interaction selections',()=>{
 const state=stateAtSite(),root=activePage(state).rootId;
 const section=inserted(state,'creator-hero'),button=nodesBelow(activePage(state),section.id).find(node=>node.interactions?.length),target=button.interactions[0].targetId;
 action(state,'element.add',{type:'text',parentId:root,props:{text:'Extra'}});const text=state.selection.primaryId;
 assert.throws(()=>captureEditorSelection(state.document,[button.id,text]),/blokkon belül/);
 const together=captureEditorSelection(state.document,[button.id,target]);
 assert.equal(together.clipboard.nodes[button.id].interactions[0].targetId,target);
 assert.throws(()=>captureEditorSelection(state.document,[root,text]),/Jelölj ki/);
 assert.throws(()=>captureEditorSelection(state.document,[text],{siteId:'another-site'}),/webhely-azonosító/);
 action(state,'element.lock.set',{nodeId:text,locked:true});
 assert.throws(()=>captureEditorSelection(state.document,[section.id,text]),/zárolt/);
 const large=stateAtSite(),page=activePage(large),ids=[];
 for(let i=0;i<200;i++){const node=createNode('text',{parentId:page.rootId,props:{text:'x'}});page.nodes[node.id]=node;page.nodes[page.rootId].children.push(node.id);ids.push(node.id)}
 assert.throws(()=>captureEditorSelection(large.document,ids),/200/);
});
