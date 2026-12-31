import {ICON_CHOICES,iconById,isSupportedIcon} from '../core/icon-options.js';
import {createElementContent,normalizeElementContent,validateElementContent,renderElementContent,safeMediaUrl,safePublishedMediaUrl,safeContentDomId} from '../core/element-content.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SourceTextModule } from 'node:vm';
import test from 'node:test';

import { createDocument, createPage, createNode, NODE_TYPES, normalizeRichText } from '../core/schema.js?v=20261202-editor-advanced-v1';
import { assertValidEditorDocument,findReachableNodeIds,validateEditorDocument,validateHierarchy } from '../core/validation.js?v=20261205-studio-tools-v1';
import { createEditorState, activePage } from '../core/state.js?v=20261205-studio-tools-v1';
import { beginTransaction, commitTransaction, execute, executeBatch, rollbackTransaction } from '../core/commands.js?v=20261205-studio-tools-v1';
import { createNodeClipboard, isNodeClipboardForPage } from '../core/node-clipboard.js?v=20261217-clipboard-tenant-fence-v1';
import { getProperty, listProperties, listPropertyGroups, registerProperty } from '../core/property-registry.js?v=20261205-studio-tools-v1';
import { hasResponsiveOverride, resolveResponsiveValue, setResponsiveValue } from '../core/responsive.js';
import {collectVisibleDescendants} from '../core/visibility.js';
import {normalizeVisibility,isVisibleOnDevice,getNodeVisibilityState} from '../core/visibility.js';
import { plainTextToRichText } from '../core/richtext-engine.js?v=20261202-editor-advanced-v1';
import { importRichTextClipboard, createRichTextPasteMode } from '../core/richtext-import.js?v=20261202-editor-advanced-v1';
import { createDefaultScheduleConfig, normalizeScheduleConfig, validateScheduleConfig } from '../core/schedule-schema.js';
import { getSchedulePreviewItems } from '../core/schedule-preview.js';
import { computeCanvasMinHeight } from '../core/canvas-extent.js';
import { measureCanvasWorkspace } from '../core/canvas-workspace.js';
import { needsRelativeOffsetPosition,legacyBackgroundColor,applyNodeStyle } from '../core/canvas-engine.js?v=20261205-studio-tools-v1';
import {legacyBackgroundGradient,legacyBackgroundCompound} from '../core/background-asset.js?v=20261205-studio-tools-v1';
import {tokenReference} from '../core/design-tokens.js';
import { validatePublishDocument } from '../../../src/core/editor-validation.ts';
import { MAX_PAGE_NODE_COUNT, MAX_PAGE_CHILD_REFERENCE_COUNT, hasExcessPageChildReferences } from '../core/hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';
import {buildHierarchyDeletionPreview,formatHierarchyDeletionPreview} from '../core/hierarchy-deletion-preview.js?v=20261220-edt011-deletion-fail-closed-v1';
import {collectPageAnchorReferences} from '../core/page-anchor-references.js?v=20261220-edt011-anchor-deletion-v1';
import {collectNavigationRouteAnchorUsages,collectPageReferenceUsages,collectPageRouteAnchorUsages,collectPageSlugUsages,collectPublishedPageSlugUsages} from '../core/page-reference-usages.js?v=20261231-stable-route-catalog-v4';

test('EDT-011 header and footer route references are bounded, origin-scoped and query-redacted',()=>{
 const tree={schemaVersion:1,items:[
  {id:'group',type:'external',label:'Közösségi oldalak',url:'https://outside.example/community',children:[
   {id:'target',type:'external',label:'Céloldal',url:'https://creator.example/p/cel?private=1#section',children:[]},
   {id:'foreign',type:'external',label:'Másik cél',url:'https://other.example/p/cel#section',children:[]}
  ]}
 ]};
 const inventory=collectNavigationRouteAnchorUsages(tree,'cel','section','footer',['https://creator.example']);
 assert.equal(inventory.complete,true);assert.equal(inventory.references.length,1);
 assert.equal(inventory.references[0].sourcePageName,'Lábléc piszkozat-navigáció');assert.equal(inventory.references[0].sourceName,'Céloldal');
 assert.equal(inventory.references[0].displayHref,'https://creator.example/p/cel#section');assert.doesNotMatch(inventory.references[0].displayHref,/private/);
 const published=collectNavigationRouteAnchorUsages(tree,'cel','section','navigation',['https://creator.example'],'published');
 assert.equal(published.complete,true);assert.equal(published.references[0].sourcePageName,'Fejléc közzétett-navigáció');assert.equal(published.references[0].sourceId,'navigation:published:target');
 assert.equal(collectNavigationRouteAnchorUsages(tree,'cel','section','navigation',['https://creator.example'],'invalid').complete,false,'unknown navigation version fails closed');
 assert.equal(collectNavigationRouteAnchorUsages({...tree,items:[...tree.items,tree.items[0]]},'cel','section').complete,false,'duplicate global navigation ids fail closed');
 assert.equal(collectNavigationRouteAnchorUsages({schemaVersion:1,items:[{id:'bad',type:'external',label:'Hibás',url:'javascript:alert(1)',children:[]}]},'cel','section').complete,false,'unsafe navigation data cannot produce a partial inventory');
});

test('EDT-011 Creator tenant public routes map to only the supplied page catalog and redact queries',()=>{
 const tree={schemaVersion:1,items:[
  {id:'home',type:'external',label:'Kezdőlap horgonya',url:'https://creator.example/tina?manual=probe#hero',children:[]},
  {id:'article',type:'external',label:'Másik oldal horgonya',url:'https://creator.example/tina/naplo?manual=probe#hero',children:[]},
  {id:'foreign-tenant',type:'external',label:'Másik webhely',url:'https://creator.example/another/naplo?manual=probe#hero',children:[]}
 ]};
 const paths=new Map([['/tina','kezdolap'],['/tina/naplo','naplo']]);
 const inventory=collectNavigationRouteAnchorUsages(tree,'kezdolap','hero','navigation',['https://creator.example'],'draft',paths);
 assert.equal(inventory.complete,true);assert.equal(inventory.references.length,1);
 assert.equal(inventory.references[0].sourceName,'Kezdőlap horgonya');
 assert.equal(inventory.references[0].displayHref,'https://creator.example/tina#hero');
 assert.doesNotMatch(inventory.references[0].displayHref,/manual=probe/);
 const article=collectNavigationRouteAnchorUsages(tree,'naplo','hero','footer',['https://creator.example'],'draft',paths);
 assert.deepEqual(article.references.map(reference=>reference.sourceName),['Másik oldal horgonya']);
});

test('EDT-011 page slug dependency preview inventories tenant-local route links and fails closed on incomplete catalogs',()=>{
  const first=createPage({id:'target-page',name:'Céloldal',slug:'cel'}),second=createPage({id:'source-page',name:'Forrásoldal',slug:'forras'});
  const root=second.nodes[second.rootId],relative=createNode(NODE_TYPES.LINK,{parentId:root.id,name:'Belső link',props:{href:'/p/cel?utm=private#resz'}}),absolute=createNode(NODE_TYPES.BUTTON,{parentId:root.id,name:'Domain link',props:{href:'https://creator.example/p/cel#resz'}}),foreign=createNode(NODE_TYPES.LINK,{parentId:root.id,name:'Külső link',props:{href:'https://foreign.example/p/cel'}});
  for(const node of [relative,absolute,foreign]){second.nodes[node.id]=node;root.children.push(node.id)}
  const catalog=[{id:first.id,slug:first.slug,page:first},{id:second.id,slug:second.slug,page:second}],before=JSON.stringify(catalog);
  const result=collectPageSlugUsages(catalog,first.id,'cel',['https://creator.example']);
  assert.equal(result.complete,true);
  assert.deepEqual(result.references.map(({sourcePageId,sourceId,href,displayHref})=>({sourcePageId,sourceId,href,displayHref})),[
    {sourcePageId:second.id,sourceId:relative.id,href:'/p/cel?utm=private#resz',displayHref:'/p/cel#resz'},
    {sourcePageId:second.id,sourceId:absolute.id,href:'https://creator.example/p/cel#resz',displayHref:'https://creator.example/p/cel#resz'}
  ]);
  assert.equal(JSON.stringify(catalog),before,'preview is read-only');
  assert.equal(collectPageSlugUsages(catalog,'missing-page','cel').complete,false,'missing target page fails closed');
  assert.equal(collectPageSlugUsages([...catalog,{id:'duplicate',slug:'cel',page:{...first,id:'duplicate'}}],first.id,'cel').complete,false,'ambiguous routes fail closed');
  assert.equal(collectPageSlugUsages([{id:first.id,slug:'other',page:first}],first.id,'other').complete,false,'catalog slug must match the validated Page Model');
  assert.equal(collectPageSlugUsages([...catalog,{id:'broken',slug:'broken',page:{id:'broken',nodes:null}}],first.id,'cel').complete,false,'partial catalogs are never shown as complete');
  relative.props.href=17;
  assert.equal(collectPageSlugUsages(catalog,first.id,'cel').complete,false,'malformed typed link data fails closed');
});

test('EDT-011 published slug dependency preview is tenant and publication snapshot scoped',()=>{
  const source=createDocument(),target=createDocument(),sourceId=source.activePageId,targetId=target.activePageId;
  source.siteId='creator-one';source.pages[sourceId].slug='publikalt-forras';source.pages[sourceId].name='Publikált forrás';
  target.siteId='creator-one';target.pages[targetId].slug='cel';target.pages[targetId].name='Céloldal';
  const root=source.pages[sourceId].nodes[source.pages[sourceId].rootId];
  const link=createNode(NODE_TYPES.LINK,{parentId:root.id,name:'Kártya gomb',props:{text:'Tovább',href:'https://creator.example/p/cel?token=redact#resz'}});
  source.pages[sourceId].nodes[link.id]=link;root.children.push(link.id);
  const snapshots=[{id:sourceId,slug:'publikalt-forras',title:'Publikált forrás',document:source},
    {id:targetId,slug:'cel',title:'Céloldal',document:target}];
  const before=JSON.stringify(snapshots);
  const result=collectPublishedPageSlugUsages(snapshots,'cel','creator-one',['https://creator.example']);
  assert.equal(result.complete,true);assert.equal(result.references.length,1);
  assert.deepEqual(result.references.map(({sourcePageId,sourcePageName,sourceName,displayHref})=>({sourcePageId,sourcePageName,sourceName,displayHref})),[
    {sourcePageId:sourceId,sourcePageName:'Publikált forrás',sourceName:'Kártya gomb',displayHref:'https://creator.example/p/cel#resz'}
  ]);
  assert.equal(JSON.stringify(snapshots),before,'inventory never mutates the immutable snapshots');
  assert.equal(collectPublishedPageSlugUsages(snapshots,'cel','other',['https://creator.example']).complete,false,'cross-tenant snapshots fail closed');
  assert.equal(collectPublishedPageSlugUsages([{...snapshots[0],slug:'mismatched'}],'cel','creator-one').complete,false,'published catalog identity must match snapshot');
  assert.equal(collectPublishedPageSlugUsages([], 'cel','creator-one').complete,true,'an empty published catalog is complete');
});

test('selected layer reference inventory lists Page Actions and same-page anchors without changing the model',()=>{
  const document=createDocument(),page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  const target=createNode(NODE_TYPES.TABS,{parentId:root.id,name:'Cél fülek',accessibility:{id:'usage-anchor'}});
  const action=createNode(NODE_TYPES.BUTTON,{parentId:root.id,name:'Ugrás gomb'});
  action.interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:target.id,itemIndex:0}];
  const link=createNode(NODE_TYPES.LINK,{parentId:root.id,name:'Fejezet link',props:{text:'Tovább',href:'#usage-anchor'}});
  for(const node of [target,action,link]){page.nodes[node.id]=node;root.children.push(node.id)}
  const before=JSON.stringify(page),inventory=collectPageReferenceUsages(page,target.id);
  assert.equal(inventory.complete,true);
  assert.equal(inventory.targetName,'Cél fülek');
  assert.deepEqual(inventory.references.map(({kind,sourceId,sourceName,targetId,anchorId,action:label})=>({kind,sourceId,sourceName,targetId,anchorId,label})),[
    {kind:'anchor',sourceId:link.id,sourceName:'Fejezet link',targetId:target.id,anchorId:'usage-anchor',label:undefined},
    {kind:'page-action',sourceId:action.id,sourceName:'Ugrás gomb',targetId:target.id,anchorId:undefined,label:'Fül kiválasztása'}
  ]);
  assert.equal(JSON.stringify(page),before,'reference inspection does not mutate the Page Model');
  action.interactions={targetId:target.id};
  assert.equal(collectPageReferenceUsages(page,target.id).complete,false,'malformed interaction data cannot produce a partial usage list');
  action.interactions=Array.from({length:50001},()=>({targetId:target.id}));
  const oversized=collectPageReferenceUsages(page,target.id);
  assert.equal(oversized.complete,false,'bounded traversal rejects an oversized Page Action inventory');
  assert.match(oversized.reason,/korlát/);
});

test('selected layer reference inventory finds cross-page route anchors and fails closed on incomplete catalogs',()=>{
  const document=createDocument(),targetPage=document.pages[document.activePageId],targetRoot=targetPage.nodes[targetPage.rootId];
  const target=createNode(NODE_TYPES.TABS,{parentId:targetRoot.id,name:'Cél fülek',accessibility:{id:'shared-anchor'}});
  targetPage.nodes[target.id]=target;targetRoot.children.push(target.id);
  const sourcePage=createPage({id:'source-page',name:'Forrásoldal',slug:'forras'}),sourceRoot=sourcePage.nodes[sourcePage.rootId];
  const link=createNode(NODE_TYPES.LINK,{parentId:sourceRoot.id,name:'Másik oldalra mutató link',props:{text:'Tovább',href:'/p/cel?from=editor#shared-anchor'}});
  const absoluteLink=createNode(NODE_TYPES.LINK,{parentId:sourceRoot.id,name:'Ellenőrzött saját domain link',props:{text:'Ugrás',href:'https://creator.example/p/cel?from=creator#shared-anchor'}});
  const social=createNode(NODE_TYPES.SOCIAL,{parentId:sourceRoot.id,name:'Weboldal közösségi hivatkozása',props:{socialLinks:{version:1,variant:'pills',layout:'wrap',showIcons:true,items:[{id:'home',platform:'website',label:'Céloldal',href:'/p/cel?from=social#shared-anchor',newWindow:false}]}}});
  for(const source of [link,absoluteLink,social]){sourcePage.nodes[source.id]=source;sourceRoot.children.push(source.id)}
  targetPage.slug='cel';document.pages[sourcePage.id]=sourcePage;
  const catalog=[{id:targetPage.id,slug:'cel',title:'Céloldal',page:targetPage},{id:sourcePage.id,slug:'forras',title:'Forrásoldal',page:sourcePage}];
  const before=JSON.stringify(document),inventory=collectPageReferenceUsages(targetPage,target.id,catalog,['https://editor.example','https://creator.example']);
  assert.equal(inventory.complete,true);
  assert.deepEqual(inventory.references.filter(reference=>reference.kind==='page-link').map(({sourcePageId,sourcePageName,sourceId,anchorId,href})=>({sourcePageId,sourcePageName,sourceId,anchorId,href})).sort((a,b)=>a.href.localeCompare(b.href)),[
    {sourcePageId:sourcePage.id,sourcePageName:'Forrásoldal',sourceId:link.id,anchorId:'shared-anchor',href:'/p/cel?from=editor#shared-anchor'},
    {sourcePageId:sourcePage.id,sourcePageName:'Forrásoldal',sourceId:social.id,anchorId:'shared-anchor',href:'/p/cel?from=social#shared-anchor'},
    {sourcePageId:sourcePage.id,sourcePageName:'Forrásoldal',sourceId:absoluteLink.id,anchorId:'shared-anchor',href:'https://creator.example/p/cel?from=creator#shared-anchor'}
  ].sort((a,b)=>a.href.localeCompare(b.href)));
  assert.deepEqual(inventory.references.filter(reference=>reference.kind==='page-link').map(reference=>reference.displayHref).sort(),['/p/cel#shared-anchor','/p/cel#shared-anchor','https://creator.example/p/cel#shared-anchor'].sort(),'verified alias and social website route appear while query values are omitted from the UI-facing reference URL');
  assert.equal(JSON.stringify(document),before,'cross-page inventory is read only');
  assert.equal(collectPageReferenceUsages(targetPage,target.id,catalog.slice(1)).complete,false,'missing target page fails closed');
  const duplicateRoute={...catalog[1],id:'duplicate-page',page:{...sourcePage,id:'duplicate-page'},slug:'cel'};
  assert.equal(collectPageReferenceUsages(targetPage,target.id,[...catalog,duplicateRoute]).complete,false,'duplicate target route fails closed');
  assert.equal(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor',undefined,'https://editor.example').references.length,2,'an alias is ignored until it is in the trusted site-origin set; relative links remain visible');
  absoluteLink.props.href='https://other.example/p/cel#shared-anchor';
  assert.equal(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor',undefined,'https://editor.example').references.length,2,'foreign hosts are ignored rather than treated as this Editor origin');
  absoluteLink.props.href='https://name@editor.example/p/cel#shared-anchor';
  assert.equal(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor',undefined,'https://editor.example').references.length,2,'credential-bearing URLs are not normalized as site routes');
  absoluteLink.props.href='https://editor.example:8443/p/cel#shared-anchor';
  assert.equal(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor',undefined,'https://editor.example').references.length,2,'a different port is a different origin');
  link.props.href='/p/cel#%E0%A4%A';
  assert.equal(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor').complete,true,'unsupported malformed fragments are ignored safely');
  link.props.href=17;
  assert.equal(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor').complete,false,'malformed typed link data cannot produce a partial inventory');
  link.props.href='/p/cel#shared-anchor';
  social.props.socialLinks.items[0].href=17;
  assert.equal(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor').complete,false,'malformed social destination data cannot produce a partial inventory');
  social.props.socialLinks.items[0]={id:'other',platform:'twitch',label:'Twitch',href:'/p/cel#shared-anchor',newWindow:true};
  assert.deepEqual(collectPageRouteAnchorUsages(sourcePage,'cel','shared-anchor').references.map(reference=>reference.sourceId),[link.id],'a route rejected by its own social platform contract is not counted as a live link');
});

test('page child-reference budget accepts its exact aggregate boundary and rejects overflow before traversal',()=>{
  const document=createDocument(),page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  const child=createNode(NODE_TYPES.SECTION,{parentId:root.id});
  page.nodes[child.id]=child;
  root.children=Array(MAX_PAGE_CHILD_REFERENCE_COUNT).fill(child.id);
  assert.equal(hasExcessPageChildReferences(page.nodes),false,'the aggregate tree-edge budget accepts its exact boundary');
  root.children.push(child.id);
  const before=JSON.stringify(document);
  assert.equal(hasExcessPageChildReferences(page.nodes),true);
  assert.deepEqual(validateHierarchy(page),[`maximum page child reference count exceeded (${MAX_PAGE_CHILD_REFERENCE_COUNT})`]);
  assert.match(validateEditorDocument(document).join('; '),/maximum page child reference count exceeded \(999\)/);
  assert.throws(()=>assertValidEditorDocument(document),/maximum page child reference count exceeded \(999\)/);
  assert.equal(JSON.stringify(document),before,'rejecting malformed persisted edges does not rewrite them');
});

test('layer deletion preview lists page-action dependants and fails closed on incomplete hierarchy',()=>{
  const document=createDocument(),page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  const source=createNode(NODE_TYPES.BUTTON,{parentId:root.id,name:'Forrás gomb'});
  const group=createNode(NODE_TYPES.GROUP,{parentId:root.id,name:'Eltávolítandó csoport'});
  const target=createNode(NODE_TYPES.TABS,{parentId:group.id,name:'Cél fülek'});
  const nested=createNode(NODE_TYPES.HEADING,{parentId:group.id,name:'Belső címsor'});
  source.interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:target.id,itemIndex:0}];
  page.nodes[source.id]=source;page.nodes[group.id]=group;page.nodes[target.id]=target;page.nodes[nested.id]=nested;
  root.children.push(source.id,group.id);group.children.push(target.id,nested.id);
  const before=JSON.stringify(page);
  const preview=buildHierarchyDeletionPreview(page,[group.id]);
  assert.equal(preview.complete,true);
  assert.deepEqual(new Set(preview.nodeIds),new Set([group.id,target.id,nested.id]));
  assert.deepEqual(preview.references,[{sourceId:source.id,sourceName:'Forrás gomb',targetId:target.id,targetName:'Cél fülek',actionLabel:'Fül kiválasztása',event:'click'}]);
  const message=formatHierarchyDeletionPreview(preview);
  assert.match(message,/3 réteg kerül törlésre/);
  assert.match(message,/Forrás gomb → Cél fülek: Fül kiválasztása/);
  assert.match(message,/külön Publish után változik/);
  assert.equal(JSON.stringify(page),before,'the preview is read-only');
  const broken=structuredClone(page);broken.nodes[group.id].children.push('missing-node');
  const incomplete=buildHierarchyDeletionPreview(broken,[group.id]);
  assert.equal(incomplete.complete,false);
  assert.match(formatHierarchyDeletionPreview(incomplete),/hiányzik/);
});

test('layer deletion preview fails closed on malformed or unbounded page-action inventories',()=>{
  const document=createDocument(),page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  const target=createNode(NODE_TYPES.TABS,{parentId:root.id,name:'Törlendő cél'});
  const source=createNode(NODE_TYPES.BUTTON,{parentId:root.id,name:'Forrás'});
  page.nodes[target.id]=target;page.nodes[source.id]=source;root.children.push(target.id,source.id);
  for(const interactions of [{targetId:target.id},[null],[{action:'scroll-to'}]]){
    source.interactions=interactions;
    const preview=buildHierarchyDeletionPreview(page,[target.id]);
    assert.equal(preview.complete,false,'malformed interaction data must not produce a partial dependency preview');
    assert.deepEqual(preview.references,[],'no incomplete references are presented as complete');
  }
  source.interactions=Array.from({length:50001},()=>({targetId:'unrelated-target'}));
  const oversized=buildHierarchyDeletionPreview(page,[target.id]);
  assert.equal(oversized.complete,false,'the bounded scan rejects a model with too many unrelated Page Actions');
  assert.match(oversized.reason,/vizsgálati korlát/);
  assert.deepEqual(oversized.references,[]);
});

test('layer deletion preview finds typed same-page anchor links and rejects ambiguous surviving targets',()=>{
  const document=createDocument(),page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  const target=createNode(NODE_TYPES.TEXT,{parentId:root.id,name:'Anchor target',accessibility:{id:'feature-start'}});
  const direct=createNode(NODE_TYPES.LINK,{parentId:root.id,name:'Direct link',props:{text:'Ugrás',href:'#feature%2Dstart'}});
  const repeated=createNode(NODE_TYPES.TABS,{parentId:root.id,name:'CTA link',props:{items:[{title:'Kapcsolat',href:'#feature-start',ctaLabel:'Részletek'}]}});
  const rich=createNode(NODE_TYPES.TEXT,{parentId:root.id,name:'Rich text',props:{richText:{type:'paragraph',children:[{type:'text',text:'Részletek',link:{href:'#feature-start'}}]}}});
  const card=createNode(NODE_TYPES.CARD,{parentId:root.id,name:'Card CTA',props:{cardContent:{actionLabel:'Megnyitás',actionHref:'#feature-start'}}});
  const url=createNode(NODE_TYPES.EMBED,{parentId:root.id,name:'Typed URL',props:{url:'#feature-start'}});
  const literal=createNode(NODE_TYPES.TEXT,{parentId:root.id,name:'Literal text',props:{text:'A #feature-start csak szöveg.'}});
  for(const node of [target,direct,repeated,rich,card,url,literal]){page.nodes[node.id]=node;root.children.push(node.id)}
  const preview=buildHierarchyDeletionPreview(page,[target.id]);
  assert.equal(preview.complete,true);
  assert.deepEqual(preview.anchorReferences.map(({sourceId,targetId,anchorId,kind})=>({sourceId,targetId,anchorId,kind})),[
    {sourceId:direct.id,targetId:target.id,anchorId:'feature-start',kind:'field'},
    {sourceId:repeated.id,targetId:target.id,anchorId:'feature-start',kind:'field'},
    {sourceId:rich.id,targetId:target.id,anchorId:'feature-start',kind:'richtext'},
    {sourceId:card.id,targetId:target.id,anchorId:'feature-start',kind:'field'},
    {sourceId:url.id,targetId:target.id,anchorId:'feature-start',kind:'field'}
  ]);
  assert.match(formatHierarchyDeletionPreview(preview),/5 azonos oldali horgonyhivatkozás célja törlődik/);
  assert.match(formatHierarchyDeletionPreview(preview),/Direct link → Anchor target \(#feature-start\)/);
  assert.equal(collectPageAnchorReferences(page,new Set([target.id])).references.length,5);
  const duplicate=createNode(NODE_TYPES.TEXT,{parentId:root.id,name:'Duplicate anchor',accessibility:{id:'feature-start'}});
  page.nodes[duplicate.id]=duplicate;root.children.push(duplicate.id);
  const ambiguous=buildHierarchyDeletionPreview(page,[target.id]);
  assert.equal(ambiguous.complete,false,'a surviving duplicate anchor makes dependent href resolution ambiguous');
  assert.match(ambiguous.reason,/duplikált cél/);
});

test('anchor reference inspection fails closed on cyclic rich text and oversized link inventories',()=>{
  const document=createDocument(),page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  const target=createNode(NODE_TYPES.TEXT,{parentId:root.id,name:'Anchor target',accessibility:{id:'bounded-target'}});
  const rich=createNode(NODE_TYPES.RICHTEXT,{parentId:root.id,name:'Malformed Rich Text',props:{}});
  rich.props.richText={type:'paragraph'};rich.props.richText.self=rich.props.richText;
  page.nodes[target.id]=target;page.nodes[rich.id]=rich;root.children.push(target.id,rich.id);
  const cyclic=buildHierarchyDeletionPreview(page,[target.id]);
  assert.equal(cyclic.complete,false);
  assert.match(cyclic.reason,/nem vizsgálhatók teljesen/);
  rich.props.richText={type:'paragraph'};
  rich.props.items=Array.from({length:5001},(_,index)=>({title:`Tétel ${index}`,href:'#bounded-target'}));
  const oversized=buildHierarchyDeletionPreview(page,[target.id]);
  assert.equal(oversized.complete,false);
  assert.match(oversized.reason,/előnézet korlát/);
});

test('element deletion atomically detaches anchor links, preserves rich text and restores them through history',()=>{
  const state=createEditorState(),page=activePage(state),root=page.nodes[page.rootId],current=()=>activePage(state);
  const target=createNode(NODE_TYPES.TEXT,{parentId:root.id,name:'Anchor target',accessibility:{id:'delete-anchor'}});
  const direct=createNode(NODE_TYPES.LINK,{parentId:root.id,name:'Direct link',props:{text:'Ugrás',href:'#delete-anchor'}});
  const repeated=createNode(NODE_TYPES.TABS,{parentId:root.id,name:'Item link',props:{items:[{title:'Kapcsolat',ctaLabel:'Megnyitás',href:'#delete-anchor'}]}});
  const card=createNode(NODE_TYPES.CARD,{parentId:root.id,name:'Card CTA',props:{cardContent:{actionLabel:'Megnyitás',actionHref:'#delete-anchor'}}});
  const url=createNode(NODE_TYPES.EMBED,{parentId:root.id,name:'Typed URL',props:{url:'#delete-anchor'}});
  const rich=createNode(NODE_TYPES.TEXT,{parentId:root.id,name:'Rich text',props:{richText:{type:'paragraph',children:[{type:'text',text:'Ugrás',link:{href:'#delete-anchor'}}]}}});
  for(const node of [target,direct,repeated,card,url,rich]){page.nodes[node.id]=node;root.children.push(node.id)}
  execute(state,{type:'element.delete',payload:{nodeId:target.id}});
  assert.equal(current().nodes[target.id],undefined);
  assert.equal(current().nodes[direct.id].type,NODE_TYPES.TEXT,'a required link node becomes plain text when its only link target is removed');
  assert.equal(current().nodes[direct.id].props.href,'');
  assert.equal(current().nodes[repeated.id].props.items[0].href,'');
  assert.equal(current().nodes[repeated.id].props.items[0].ctaLabel,'','paired CTA labels are removed together with their missing target');
  assert.equal(current().nodes[card.id].props.cardContent.actionHref,'');
  assert.equal(current().nodes[card.id].props.cardContent.actionLabel,'');
  assert.equal(current().nodes[url.id].props.url,'');
  assert.equal(current().nodes[rich.id].props.richText.children[0].text,'Ugrás');
  assert.equal(current().nodes[rich.id].props.richText.children[0].link,undefined,'rich text keeps its text and formatting, removing only the broken link');
  execute(state,{type:'history.undo'});
  assert.equal(current().nodes[direct.id].type,NODE_TYPES.LINK);
  assert.equal(current().nodes[direct.id].props.href,'#delete-anchor');
  assert.equal(current().nodes[repeated.id].props.items[0].href,'#delete-anchor');
  assert.equal(current().nodes[repeated.id].props.items[0].ctaLabel,'Megnyitás');
  assert.equal(current().nodes[card.id].props.cardContent.actionHref,'#delete-anchor');
  assert.equal(current().nodes[card.id].props.cardContent.actionLabel,'Megnyitás');
  assert.equal(current().nodes[url.id].props.url,'#delete-anchor');
  assert.equal(current().nodes[rich.id].props.richText.children[0].link.href,'#delete-anchor');
  execute(state,{type:'history.redo'});
  assert.equal(current().nodes[direct.id].type,NODE_TYPES.TEXT);
  assert.equal(current().nodes[direct.id].props.href,'');
});

test('anchor cleanup rejects locked surviving references without partially deleting the target',()=>{
  const state=createEditorState(),page=activePage(state),root=page.nodes[page.rootId];
  const target=createNode(NODE_TYPES.TEXT,{parentId:root.id,accessibility:{id:'locked-anchor'}});
  const source=createNode(NODE_TYPES.LINK,{parentId:root.id,locked:true,props:{text:'Ugrás',href:'#locked-anchor'}});
  for(const node of [target,source]){page.nodes[node.id]=node;root.children.push(node.id)}
  const before=JSON.stringify(state.document);
  assert.throws(()=>execute(state,{type:'element.delete',payload:{nodeId:target.id}}),/locked node/);
  assert.equal(JSON.stringify(state.document),before,'locked dependency failure leaves target and every reference unchanged');
});

test('ungroup resolves links to the removed group anchor within the same undoable command',()=>{
  const state=createEditorState(),page=activePage(state),root=page.nodes[page.rootId];
  const group=createNode(NODE_TYPES.GROUP,{parentId:root.id,name:'Csoport',accessibility:{id:'group-anchor'}});
  const child=createNode(NODE_TYPES.TEXT,{parentId:group.id,props:{text:'Tartalom'}});
  const link=createNode(NODE_TYPES.LINK,{parentId:root.id,props:{text:'Ugrás',href:'#group-anchor'}});
  page.nodes[group.id]=group;page.nodes[child.id]=child;page.nodes[link.id]=link;
  root.children.push(group.id,link.id);group.children.push(child.id);
  execute(state,{type:'hierarchy.ungroup',payload:{nodeId:group.id}});
  assert.equal(activePage(state).nodes[group.id],undefined);
  assert.equal(activePage(state).nodes[child.id].parentId,root.id);
  assert.equal(activePage(state).nodes[link.id].type,NODE_TYPES.TEXT);
  execute(state,{type:'history.undo'});
  assert.equal(activePage(state).nodes[group.id].accessibility.id,'group-anchor');
  assert.equal(activePage(state).nodes[link.id].props.href,'#group-anchor');
});

test('page node-count limit accepts its exact boundary and rejects overflow before tree/content traversal',()=>{
  const document=createDocument();
  const page=document.pages[document.activePageId];
  const root=page.nodes[page.rootId];
  for(let index=1;index<MAX_PAGE_NODE_COUNT;index++){
    const node=createNode(NODE_TYPES.SECTION,{parentId:root.id});
    page.nodes[node.id]=node;
    root.children.push(node.id);
  }
  assert.equal(Object.keys(page.nodes).length,MAX_PAGE_NODE_COUNT);
  assert.deepEqual(validateHierarchy(page),[],'the maximum supported node count remains valid');
  assert.deepEqual(validateEditorDocument(document),[],'the Editor validates a complete document at the boundary');
  assert.equal(validatePublishDocument(document,document.activePageId),null,'Publish accepts a valid boundary-sized page');

  const overflow=structuredClone(document);
  const overflowPage=overflow.pages[overflow.activePageId];
  overflowPage.nodes['overflow-orphan']={id:'overflow-orphan'};
  overflowPage.nodes[overflowPage.rootId].children=Array.from({length:100_000},()=> 'overflow-orphan');
  const before=JSON.stringify(overflow);
  assert.deepEqual(validateHierarchy(overflowPage),[`maximum page node count exceeded (${MAX_PAGE_NODE_COUNT})`]);
  assert.match(validateEditorDocument(overflow).join('; '),/maximum page node count exceeded \(1000\)/);
  assert.throws(()=>assertValidEditorDocument(overflow),/maximum page node count exceeded \(1000\)/);
  assert.equal(validatePublishDocument(overflow,overflow.activePageId),'EDITOR_NODE_LIMIT_EXCEEDED');
  assert.equal(JSON.stringify(overflow),before,'rejection does not mutate the persisted page model');
});

test('Excel TSV clipboard import decodes quoted tabs, newlines, doubled quotes, and trailing CRLF',()=>{
  const document=importRichTextClipboard({text:'Név\tMegjegyzés\r\n"Bevétel\tQ4"\t"Első sor\r\nMásodik sor"\r\n"Azt mondta ""igen"""\t2026\r\n'});
  assert.equal(document.blocks.length,1);
  assert.equal(document.blocks[0].type,'table');
  assert.deepEqual(document.blocks[0].rows.map(row=>row.cells.map(cell=>cell.children.map(run=>run.text).join(''))),[
    ['Név','Megjegyzés'],
    ['Bevétel\tQ4','Első sor\nMásodik sor'],
    ['Azt mondta "igen"','2026']
  ]);
  assert.throws(()=>importRichTextClipboard({text:'"Lezáratlan\tcell'}),/nincs lezárva/,
    'malformed TSV quoting is rejected instead of being silently corrupted');
  const blankFinalRow=importRichTextClipboard({text:'A\tB\r\n\r\n'}).blocks[0].rows;
  assert.equal(blankFinalRow.length,2,'one terminal CRLF is not an extra row, but an additional blank record is preserved');
  assert.throws(()=>importRichTextClipboard({text:Array.from({length:101},()=> 'A\tB').join('\n')}),/100 sort/);
  assert.throws(()=>importRichTextClipboard({text:Array.from({length:25},(_,i)=>`C${i}`).join('\t')}),/24 oszlop/);
});

test('canvas minimum height follows content below the default page extent', () => {
  assert.equal(computeCanvasMinHeight([], 1), 844);
  assert.equal(computeCanvasMinHeight([500], 1), 844);
  assert.equal(computeCanvasMinHeight([1200], 1), 1280);
  assert.equal(computeCanvasMinHeight([2400], 2), 1280);
  assert.equal(computeCanvasMinHeight([Number.NaN, 1200], 1, 900, 64), 1264);
});

test('canvas workspace expands in every direction without changing artboard coordinates', () => {
  assert.deepEqual(measureCanvasWorkspace([{left:-120,right:420,top:-40,bottom:1100}],300,800,1),{left:120,top:40,right:120,bottom:300});
  assert.deepEqual(measureCanvasWorkspace([{left:-120,right:420,top:-40,bottom:1100}],300,800,.5),{left:240,top:80,right:540,bottom:1400});
  assert.deepEqual(measureCanvasWorkspace([{left:10,right:290,top:10,bottom:790}],300,800,1),{left:0,top:0,right:0,bottom:0});
});

test('responsive drag offsets promote only static nodes to relative positioning', () => {
  assert.equal(needsRelativeOffsetPosition({}), false);
  assert.equal(needsRelativeOffsetPosition({ x: '24px' }), true);
  assert.equal(needsRelativeOffsetPosition({ y: '-12px', position: 'static' }), true);
  assert.equal(needsRelativeOffsetPosition({ x: '24px', position: 'absolute' }), false);
  assert.equal(needsRelativeOffsetPosition({ x: '24px', position: 'sticky' }), false);
});

test('legacy background fallback accepts only resource-free literal colors',()=>{
 for(const value of ['#f00','#abcd','#123456','#12345678','red','transparent','rgb(1 2 3 / 50%)','hsl(120, 50%, 30%)'])assert.equal(legacyBackgroundColor(value),value);
 for(const value of ['url(https://example.invalid/x)','u\\72l(https://example.invalid/x)','image-set(url(https://example.invalid/x) 1x)','var(--background)','env(safe-area-inset-top)','attr(data-color)','inherit','initial','unset','revert','revert-layer','linear-gradient(red,blue)','red; background:url(x)','red\\00','rgb(var(--x), 0, 0)'])assert.equal(legacyBackgroundColor(value),'',value);
 const legacyRoot={type:'root',style:{background:'red'},responsive:{},metadata:{}};
 const rootElement={style:{}};applyNodeStyle(rootElement,legacyRoot);assert.equal(rootElement.style.background,undefined,'legacy root appearance is not enabled implicitly');
 const enabledRoot={...legacyRoot,metadata:{rootStyleVersion:1}},enabledElement={style:{}};applyNodeStyle(enabledElement,enabledRoot);assert.equal(enabledElement.style.background,'red');
});

test('legacy background gradients promote only fixed tokens and respect Inspector none',()=>{
 const gradient='linear-gradient(135deg, #7047eb 0%, #17b8a6 100%)';
 assert.equal(legacyBackgroundGradient(gradient),gradient);
 for(const value of ['none','linear-gradient(red,blue)','linear-gradient(90deg,red,blue)','url(https://example.invalid/x)','var(--gradient)'])assert.equal(legacyBackgroundGradient(value),'',value);
 const legacy={id:'gradient',type:'divider',style:{background:gradient},responsive:{}};
 const canvas={style:{}};applyNodeStyle(canvas,legacy);assert.equal(canvas.style.backgroundImage,gradient);
 const overridden={...legacy,style:{...legacy.style,backgroundImage:'none'}},overriddenCanvas={style:{}};applyNodeStyle(overriddenCanvas,overridden);assert.equal(overriddenCanvas.style.backgroundImage,'none');
 const disabledRoot={...legacy,type:'root'},disabledRootCanvas={style:{}};applyNodeStyle(disabledRootCanvas,disabledRoot);assert.equal(disabledRootCanvas.style.backgroundImage,'none','versionless root still requires opt-in for legacy styles');
});

test('legacy compound backgrounds promote only fixed gradients with a safe final color layer',()=>{
 const gradient='linear-gradient(135deg, #7047eb 0%, #17b8a6 100%)';
 const compound=`${gradient}, #123456`;
 assert.deepEqual(legacyBackgroundCompound(compound),{image:gradient,color:'#123456'});
 assert.deepEqual(legacyBackgroundCompound(`${gradient}, ${gradient}, ${tokenReference('colors.surface')}`),{image:`${gradient}, ${gradient}`,color:tokenReference('colors.surface')});
 for(const value of [
  `${gradient}, url(https://example.invalid/x)`,
  `${gradient}, u\\72l(https://example.invalid/x)`,
  `${gradient}, var(--custom-color)`,
  `${gradient}, #123456; background:url(x)`,
  `#123456, ${gradient}`,
  `${gradient}, linear-gradient(red,blue)`,
  `${gradient}, ${tokenReference('colors.primary')}, #fff`,
  `${gradient}, #fff,`,
  `${gradient}, "#fff"`
 ])assert.equal(legacyBackgroundCompound(value),null,value);

 const node={id:'compound-background',type:'divider',style:{background:compound},responsive:{}};
 const canvas={style:{}};applyNodeStyle(canvas,node);
 assert.equal(canvas.style.backgroundImage,gradient);
 assert.equal(canvas.style.backgroundColor,'#123456');
 const override={...node,responsive:{desktop:{backgroundColor:'#abcdef',backgroundImage:'none'}}},overrideCanvas={style:{}};
 applyNodeStyle(overrideCanvas,override);
 assert.equal(overrideCanvas.style.backgroundImage,'none','explicit Inspector none suppresses gradient layers');
 assert.equal(overrideCanvas.style.backgroundColor,'#abcdef','responsive Inspector color overrides the legacy final color');
});

test('legacy background accepts only exact color references from the Brand Kit token registry',()=>{
 for(const id of ['colors.primary','colors.text','colors.surface','colors.border'])assert.equal(legacyBackgroundColor(tokenReference(id)),tokenReference(id));
 for(const id of ['typography.font','spacing.medium','radii.card','shadows.card'])assert.equal(legacyBackgroundColor(tokenReference(id)),'',id);
 for(const value of ['var(--custom-color)','var(--creator-colors-primary)','var(--creator-colors-primary, url(https://example.invalid/x))','var(--creator-colors-primary, #7047eb);background:url(x)'])assert.equal(legacyBackgroundColor(value),'',value);
 const token=tokenReference('colors.primary'),node={id:'token-background',type:'divider',style:{background:token},responsive:{}};
 const element={style:{}};applyNodeStyle(element,node);assert.equal(element.style.background,token);
});

test('Canvas leaves an unauthored font family inherited like the public renderer',()=>{
 const element={style:{}};
 applyNodeStyle(element,{id:'inherited-font',type:'text',style:{fontSize:'16px'},responsive:{}});
 assert.equal(element.style.fontFamily,undefined,'an empty family does not add an Editor-only system fallback');
 const explicit={style:{}};
 applyNodeStyle(explicit,{id:'explicit-font',type:'text',style:{fontFamily:'Georgia'},responsive:{}});
 assert.equal(explicit.style.fontFamily,'Georgia, "Times New Roman", serif','an explicit family still uses its canonical stack');
});

test('Rich Text schema normalizes Office-friendly tables, safe inline styles and extended semantic marks',()=>{
  const document=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[
    {type:'paragraph',align:'center',children:[{type:'text',text:'Marked',marks:['bold','strikethrough','superscript'],styles:{color:'#AbC',backgroundColor:'#ffee99'}}]},
    {type:'table',rows:[{cells:[{header:true,children:[{type:'text',text:'Revenue',marks:[]}]},{header:true,children:[{type:'text',text:'Year',marks:[]}]}]},{cells:[{header:false,children:[{type:'text',text:'100',marks:[]}]},{header:false,children:[{type:'text',text:'2026',marks:[]}]}]}]}
  ]});
  assert.equal(document.blocks[0].align,'center');
  assert.deepEqual(document.blocks[0].children[0].marks,['bold','strikethrough','superscript']);
  assert.equal(document.blocks[0].children[0].styles.color,'#abc');
  assert.equal(document.blocks[1].rows[1].cells[0].children[0].text,'100');
  const office=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'Office',marks:['bold'],styles:{fontFamily:'Calibri',fontSize:'24px',color:'#abc'}}]}]});
  assert.deepEqual(office.blocks[0].children[0].styles,{color:'#abc',fontSize:'24px',fontFamily:'Calibri'});
  assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'bad font',marks:[],styles:{fontFamily:'url(javascript:alert(1))'}}]}]}));
  assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'too big',marks:[],styles:{fontSize:'120px'}}]}]}));
  assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'bad',marks:[],styles:{color:'red;background:url(javascript:1)'}}]}]}));
  assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'table',rows:[{cells:Array.from({length:25},()=>({children:[]}))}]}]}));
});

test('Editor browser module parses before it is shipped', () => {
  const appPath = fileURLToPath(new URL('../app.js?v=20261205-studio-tools-v1', import.meta.url));
  new SourceTextModule(readFileSync(appPath, 'utf8'), { identifier: appPath });
});

test('Schedule config uses canonical defaults and normalizes valid input', () => {
  const defaults = createDefaultScheduleConfig();
  assert.deepEqual(defaults, {
    version: 1,
    mode: 'upcoming',
    limit: 10,
    statuses: ['scheduled', 'live'],
    platforms: [],
    order: 'asc',
    weekView:'week',
    allowWeekViewToggle:false,
    showCalendarExport:false,
    showTitle: true,
    showPlatform: true,
    showTime: true,
    showEndTime: false,
    showStatus: false,
    showNotes: false,
    showArtwork: true,
    showLink: true,
    emptyText: 'Nincs tervezett stream.'
  });

  const normalized = normalizeScheduleConfig({
    mode: 'all',
    limit: 25,
    statuses: [' live ', 'scheduled', 'live'],
    platforms: [' Twitch ', 'YouTube'],
    order: 'desc',
    showTitle: false,
    showPlatform: true,
    showTime: false,
    showEndTime: true,
    showStatus: true,
    showNotes: false,
    showLink: false,
    emptyText: '  Nincs következő stream.  '
  });

  assert.deepEqual(normalized, {
    version: 1,
    mode: 'all',
    limit: 25,
    statuses: ['live', 'scheduled'],
    platforms: ['Twitch', 'YouTube'],
    order: 'desc',
    weekView:'week',
    allowWeekViewToggle:false,
    showCalendarExport:false,
    showTitle: false,
    showPlatform: true,
    showTime: false,
    showEndTime: true,
    showStatus: true,
    showNotes: false,
    showArtwork: true,
    showLink: false,
    emptyText: 'Nincs következő stream.'
  });
});

test('Schedule config rejects unsupported or unsafe values', () => {
  assert.throws(() => normalizeScheduleConfig({ mode: 'random' }));
  assert.throws(() => normalizeScheduleConfig({ limit: 0 }));
  assert.throws(() => normalizeScheduleConfig({ limit: 51 }));
  // Cancelled broadcasts are intentionally queryable, but not part of defaults.
  assert.deepEqual(normalizeScheduleConfig({ statuses: ['cancelled'] }).statuses, ['cancelled']);
  assert.throws(() => normalizeScheduleConfig({ statuses: ['unknown'] }));
  assert.throws(() => normalizeScheduleConfig({ statuses: [] }));
  assert.throws(() => normalizeScheduleConfig({ platforms: ['   '] }));
  assert.throws(() => normalizeScheduleConfig({ showTitle: 'true' }));
  assert.throws(() => normalizeScheduleConfig({ emptyText: '   ' }));
  assert.equal(validateScheduleConfig({ mode: 'all', limit: 5 }).length, 0);
  assert.equal(validateScheduleConfig({ mode: 'invalid' }).length, 1);
});

test('Schedule nodes receive canonical defaults and validate through the Page Model', () => {
  const created = createNode(NODE_TYPES.SCHEDULE);
  assert.deepEqual(created.props.schedule, createDefaultScheduleConfig());

  const document = createDocument();
  const page = document.pages[document.activePageId];
  const schedule = {
    id: 'schedule_test',
    type: NODE_TYPES.SCHEDULE,
    name: 'Menetrend',
    parentId: page.rootId,
    children: [],
    props: { schedule: createDefaultScheduleConfig() },
    style: {},
    responsive: { desktop: {}, tablet: {}, mobile: {} },
    states: {},
    visibility: { desktop: true, tablet: true, mobile: true },
    locked: false,
    component: null,
    dataBindings: {},
    interactions: [],
    accessibility: {},
    metadata: {}
  };
  page.nodes[schedule.id] = schedule;
  page.nodes[page.rootId].children.push(schedule.id);
  assertValidEditorDocument(document);

  const invalid = structuredClone(document);
  invalid.pages[invalid.activePageId].nodes[schedule.id].props.schedule.limit = 0;
  assert.throws(() => assertValidEditorDocument(invalid));
});

test('new document is structurally valid', () => {
  const document = createDocument();
  assertValidEditorDocument(document);
  assert.equal(document.pages[document.activePageId].nodes[document.pages[document.activePageId].rootId].children.length, 0);
});

test('hierarchy validation reports malformed child data without iterating or coercing it', () => {
  const document=createDocument();
  const page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  root.children={toString:null};
  assert.doesNotThrow(()=>validateHierarchy(page));
  assert.match(validateHierarchy(page).join('; '),/invalid children collection/);
  assert.deepEqual([...findReachableNodeIds(page)],[root.id]);
  assert.throws(()=>assertValidEditorDocument(document),/invalid children collection/);

  root.children=[{toString:null},'missing-child'];
  assert.doesNotThrow(()=>validateHierarchy(page));
  assert.match(validateHierarchy(page).join('; '),/invalid child id/);
  assert.deepEqual([...findReachableNodeIds(page)],[root.id]);
  assert.throws(()=>assertValidEditorDocument(document),/invalid child id/);
});

test('hierarchy validation bounds very deep persisted trees without overflowing the call stack', () => {
  const boundaryDocument=createDocument();
  const boundaryPage=boundaryDocument.pages[boundaryDocument.activePageId];
  let boundaryParent=boundaryPage.nodes[boundaryPage.rootId];
  for(let index=0;index<128;index++){
    const child=createNode(NODE_TYPES.SECTION,{parentId:boundaryParent.id});
    boundaryParent.children.push(child.id);
    boundaryPage.nodes[child.id]=child;
    boundaryParent=child;
  }
  assert.deepEqual(validateHierarchy(boundaryPage),[],'depth 128 remains within the documented limit');
  assert.doesNotThrow(()=>assertValidEditorDocument(boundaryDocument),'the Editor accepts a tree at the maximum supported depth');
  assert.equal(validatePublishDocument(boundaryDocument,boundaryDocument.activePageId),null,
    'server Publish accepts a valid tree at the maximum supported depth');

  const boundaryChild=createNode(NODE_TYPES.SECTION,{parentId:boundaryParent.id});
  boundaryParent.children.push(boundaryChild.id);
  boundaryPage.nodes[boundaryChild.id]=boundaryChild;
  assert.match(validateHierarchy(boundaryPage).join('; '),/maximum hierarchy depth exceeded \(128\)/,
    'depth 129 is rejected by the Editor validator');
  assert.equal(validatePublishDocument(boundaryDocument,boundaryDocument.activePageId),'INVALID_HIERARCHY',
    'server Publish rejects depth 129 with the established hierarchy contract');

  const document=createDocument();
  const page=document.pages[document.activePageId];
  let parent=page.nodes[page.rootId];
  const depth=12000;
  for(let index=0;index<depth;index++){
    const child=createNode(NODE_TYPES.SECTION,{parentId:parent.id});
    parent.children.push(child.id);
    page.nodes[child.id]=child;
    parent=child;
  }
  const before=JSON.stringify(page);

  let errors;
  assert.doesNotThrow(()=>{errors=validateHierarchy(page);},'deep persisted input returns bounded diagnostics instead of RangeError');
  assert.deepEqual(errors,[`maximum page node count exceeded (${MAX_PAGE_NODE_COUNT})`],
    'a deep tree beyond the node budget is rejected at the cheaper admission guard');
  assert.equal(findReachableNodeIds(page).size,depth+1,'reachable-node lookup also stays iterative for deep input');
  assert.equal(JSON.stringify(page),before,'validation and reachability never rewrite persisted input');
  assert.throws(()=>assertValidEditorDocument(document),/maximum page node count exceeded \(1000\)/,
    'oversized persisted input is rejected before recursive Editor consumers render it');
  assert.equal(validatePublishDocument(document,document.activePageId),'EDITOR_NODE_LIMIT_EXCEEDED',
    'the server Publish validator rejects the oversized tree before traversing it');
});

test('hierarchy validation rejects duplicate sibling references without changing the Page Model', () => {
  const document=createDocument();
  const page=document.pages[document.activePageId],root=page.nodes[page.rootId];
  const child=createNode(NODE_TYPES.SECTION,{parentId:root.id});
  page.nodes[child.id]=child;
  root.children=[child.id,child.id];
  const persisted=JSON.stringify(document);

  assert.match(validateHierarchy(page).join('; '),/duplicate child id/);
  assert.throws(()=>assertValidEditorDocument(document),/duplicate child id/);
  assert.equal(JSON.stringify(document),persisted,'validation does not repair or rewrite imported data');
});

test('hierarchy validation fails closed for null or primitive persisted node records', () => {
  for(const corrupt of ['orphan-record','root-record']){
    const document=createDocument();
    const page=document.pages[document.activePageId];
    const nodeId=corrupt==='root-record'?page.rootId:'corrupt-orphan';
    page.nodes[nodeId]=null;
    const persisted=JSON.stringify(document);

    assert.doesNotThrow(()=>validateHierarchy(page));
    assert.match(validateHierarchy(page).join('; '),/invalid node record/);
    assert.throws(()=>assertValidEditorDocument(document),/invalid node record/);
    assert.equal(JSON.stringify(document),persisted,'validation never repairs or rewrites corrupted saved data');
  }

  const document=createDocument();
  const page=document.pages[document.activePageId];
  page.nodes['primitive-orphan']=false;
  assert.doesNotThrow(()=>validateHierarchy(page));
  assert.match(validateHierarchy(page).join('; '),/invalid node record: primitive-orphan/);
  assert.throws(()=>assertValidEditorDocument(document),/invalid node record: primitive-orphan/);
});

test('document validation reports malformed persisted page records without throwing or rewriting them',()=>{
  for(const malformed of [null,false]){
    const document=createDocument();
    const pageId=document.activePageId;
    document.pages[pageId]=malformed;
    const persisted=JSON.stringify(document);

    assert.doesNotThrow(()=>validateEditorDocument(document));
    assert.throws(()=>assertValidEditorDocument(document),/Invalid editor document:.*page must be an object/);
    assert.equal(JSON.stringify(document),persisted,'validation leaves a corrupt saved page unchanged for explicit recovery');
  }
});

test('property registry exposes extensible inspector groups and properties', () => {
  assert.ok(listPropertyGroups().some((group) => group.id === 'typography'));
  assert.ok(listPropertyGroups().some((group) => group.id === 'responsive'));
  assert.equal(getProperty('size.width').responsive, true);
  assert.equal(getProperty('size.width').key, 'width');
  assert.equal(getProperty('size.width').command, 'responsive.set');
  assert.equal(getProperty('background.color').key, 'backgroundColor');
  assert.equal(getProperty('radius.all').key, 'borderRadius');
  assert.equal(getProperty('content.text').command, 'element.content.set');
  assert.equal(getProperty('content.text').key, 'text');
  assert.equal(getProperty('content.href').command, 'content.properties.set');
  assert.equal(getProperty('content.href').key, 'href');
  assert.ok(listProperties({ group: 'size' }).some((property) => property.id === 'size.width'));
});

test('property registry freezes nested metadata and validates newly registered controls',()=>{
  const display=getProperty('layout.display');
  assert.ok(Object.isFrozen(display));
  assert.ok(Object.isFrozen(display.options));
  assert.throws(()=>display.options.push('script'),TypeError);
  const shadow=getProperty('shadow.box');
  assert.ok(Object.isFrozen(shadow.optionLabels));
  assert.throws(()=>{shadow.optionLabels.none='Modified';},TypeError);
  const flexChild=getProperty('flex.grow');
  assert.ok(Object.isFrozen(flexChild.layoutContext));assert.ok(Object.isFrozen(flexChild.layoutContext.parentModes));

  const options=['one','two'];
  const optionLabels={one:'Első',two:'Második'};
  const property=registerProperty({id:'test.registry.immutable',group:'typography',label:'Teszt',type:'select',options,optionLabels,command:'responsive.set',responsive:true,key:'registryImmutable'});
  options.push('three');optionLabels.one='Külső módosítás';
  assert.deepEqual(property.options,['one','two'],'registration copies caller-owned option arrays');
  assert.deepEqual(property.optionLabels,{one:'Első',two:'Második'},'registration copies caller-owned label maps');
  assert.ok(Object.isFrozen(property.options));
  assert.ok(Object.isFrozen(property.optionLabels));
  assert.throws(()=>registerProperty({id:'test.registry.invalid-command',group:'typography',label:'Teszt',type:'text',command:'arbitrary.execute'}),/command/);
  assert.throws(()=>registerProperty({id:'test.registry.invalid-responsive',group:'typography',label:'Teszt',type:'number',command:'responsive.set',responsive:true}),/key/);
  assert.throws(()=>registerProperty({id:'test.registry.invalid-select',group:'typography',label:'Teszt',type:'select',command:'element.update',key:'value',responsive:false,options:[]}),/options/);
  assert.throws(()=>registerProperty({id:'test.registry.command-scope',group:'typography',label:'Teszt',type:'number',command:'responsive.set',key:'wrong',responsive:false}),/flagnek és commandnak/);
  assert.throws(()=>registerProperty({id:'test.registry.duplicate-options',group:'typography',label:'Teszt',type:'select',command:'element.update',key:'value',responsive:false,options:['one','one']}),/egyedi/);
  assert.throws(()=>registerProperty({id:'test.registry.foreign-label',group:'typography',label:'Teszt',type:'select',command:'element.update',key:'value',responsive:false,options:['one'],optionLabels:{other:'Más'}}),/optionLabels/);
  assert.throws(()=>registerProperty({id:'test.registry.invalid-dimension',group:'typography',label:'Teszt',type:'dimension',command:'element.update',key:'value',responsive:false,units:['px','px']}),/egyedi/);
  assert.throws(()=>registerProperty({id:'test.registry.invalid-applies-to',group:'typography',label:'Teszt',type:'text',command:'element.update',key:'name',responsive:false,appliesTo:['text','text']}),/appliesTo/);
  assert.throws(()=>registerProperty({id:'test.registry.unknown-node-type',group:'typography',label:'Teszt',type:'text',command:'element.update',key:'name',responsive:false,appliesTo:['imaginary']}),/ismert/);
  assert.throws(()=>registerProperty({id:'test.registry.missing-layout-context',group:'flex',label:'Teszt',type:'number',command:'responsive.set',responsive:true,key:'flexGrow'}),/layoutContext/);
  assert.throws(()=>registerProperty({id:'test.registry.invalid-layout-context',group:'grid',label:'Teszt',type:'number',command:'responsive.set',responsive:true,key:'gridColumn',layoutContext:{kind:'item',parentModes:['block']}}),/layoutContext/);
});

test('all static Inspector descriptors satisfy the same key, scope and value-metadata contract',()=>{
  const commands=new Set(['content.properties.set','element.content.set','element.update','responsive.set']);
  for(const property of listProperties()){
    assert.equal(typeof property.key,'string',`${property.id} key`);
    assert.ok(property.key.trim(),`${property.id} non-empty key`);
    assert.equal(typeof property.responsive,'boolean',`${property.id} explicit responsive scope`);
    assert.ok(commands.has(property.command),`${property.id} known command`);
    assert.equal(property.responsive,property.command==='responsive.set',`${property.id} command matches scope`);
    if(property.type==='select'){
      assert.ok(property.options?.length,`${property.id} options`);
      assert.equal(new Set(property.options).size,property.options.length,`${property.id} unique options`);
      for(const [option,label] of Object.entries(property.optionLabels||{})){
        assert.ok(property.options.includes(option),`${property.id} label references a known option`);
        assert.equal(typeof label,'string',`${property.id} option label type`);
      }
    }
    if(property.type==='dimension'){
      assert.ok(property.units?.length,`${property.id} units`);
      assert.equal(new Set(property.units).size,property.units.length,`${property.id} unique units`);
    }
    if(property.appliesTo){
      assert.equal(new Set(property.appliesTo).size,property.appliesTo.length,`${property.id} unique type filters`);
      for(const nodeType of property.appliesTo)assert.ok(Object.values(NODE_TYPES).includes(nodeType),`${property.id} appliesTo registered node type`);
    }
  }
});

test('visibility switches normalize legacy Page Models, preserve independent devices and allow ancestor discovery', () => {
  const state=createEditorState(),page=activePage(state);
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:page.rootId}});
  const parentId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId}});
  const childId=state.selection.primaryId;
  assert.deepEqual(getNodeVisibilityState(activePage(state),childId,'mobile'),{ownVisible:true,effectiveVisible:true,hiddenByAncestorId:null});
  execute(state,{type:'element.update',payload:{nodeId:parentId,patch:{visibility:false}}});
  assert.equal(isVisibleOnDevice(activePage(state).nodes[parentId],'mobile'),false);
  assert.deepEqual(normalizeVisibility(false),{desktop:false,tablet:false,mobile:false});
  assert.deepEqual(getNodeVisibilityState(activePage(state),childId,'mobile'),{ownVisible:true,effectiveVisible:false,hiddenByAncestorId:parentId});
  execute(state,{type:'element.visibility.set',payload:{nodeId:parentId,device:'mobile',visible:true}});
  assert.deepEqual(activePage(state).nodes[parentId].visibility,{desktop:false,tablet:false,mobile:true});
  assert.equal(getNodeVisibilityState(activePage(state),childId,'mobile').effectiveVisible,true);
  assert.equal(getNodeVisibilityState(activePage(state),childId,'desktop').effectiveVisible,false);
  execute(state,{type:'history.undo'});
  assert.equal(activePage(state).nodes[parentId].visibility,false,'undo restores the exact legacy snapshot');
  execute(state,{type:'history.redo'});
  assert.equal(getNodeVisibilityState(activePage(state),childId,'mobile').effectiveVisible,true);
  execute(state,{type:'element.visibility.set',payload:{nodeId:childId,device:'mobile',visible:false}});
  assert.equal(getNodeVisibilityState(activePage(state),childId,'mobile').ownVisible,false);
  assert.equal(getNodeVisibilityState(activePage(state),childId,'mobile').effectiveVisible,false);
  assert.throws(()=>execute(state,{type:'element.visibility.set',payload:{nodeId:page.rootId,device:'desktop',visible:false}}),/Root visibility/);
  assert.throws(()=>execute(state,{type:'element.visibility.set',payload:{nodeId:parentId,device:'watch',visible:false}}),/Invalid responsive device/);
  assert.equal(activePage(state).nodes[parentId].visibility.mobile,true,'invalid actions never corrupt visibility');
  assert.equal(isVisibleOnDevice(null,'desktop'),false);
});

test('visible descendant walk never preloads hidden schedules or orphan nodes', () => {
  const state=createEditorState(createDocument());
  const root=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:'schedule',parentId:root}});
  const visibleId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:'container',parentId:root}});
  const parentId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:'schedule',parentId}});
  const childId=state.selection.primaryId;
  execute(state,{type:'element.visibility.set',payload:{nodeId:parentId,device:'mobile',visible:false}});
  const page=activePage(state);
  assert.deepEqual(collectVisibleDescendants(page,'mobile').map(n=>n.id),[visibleId]);
  assert.deepEqual(collectVisibleDescendants(page,'tablet').map(n=>n.id),[visibleId,parentId,childId]);
  assert.deepEqual(collectVisibleDescendants(page,'desktop').map(n=>n.id),[visibleId,parentId,childId]);
  execute(state,{type:'element.visibility.set',payload:{nodeId:visibleId,device:'mobile',visible:false}});
  assert.deepEqual(collectVisibleDescendants(activePage(state),'mobile'),[]);
  execute(state,{type:'history.undo'});
  assert.deepEqual(collectVisibleDescendants(activePage(state),'mobile').map(n=>n.id),[visibleId]);
});

test('responsive values inherit from wider viewports and can be overridden/reset', () => {
  let responsive = setResponsiveValue({}, 'width', 'desktop', '1200px');
  responsive = setResponsiveValue(responsive, 'width', 'tablet', '90%');
  assert.deepEqual(resolveResponsiveValue(responsive, 'width', 'desktop'), { value: '1200px', source: 'desktop', inherited: false });
  assert.deepEqual(resolveResponsiveValue(responsive, 'width', 'tablet'), { value: '90%', source: 'tablet', inherited: false });
  assert.deepEqual(resolveResponsiveValue(responsive, 'width', 'mobile'), { value: '90%', source: 'tablet', inherited: true });
  assert.equal(hasResponsiveOverride(responsive, 'width', 'mobile'), false);
  responsive = setResponsiveValue(responsive, 'width', 'mobile', '100%');
  assert.deepEqual(resolveResponsiveValue(responsive, 'width', 'mobile'), { value: '100%', source: 'mobile', inherited: false });
  responsive = setResponsiveValue(responsive, 'width', 'mobile', undefined);
  assert.deepEqual(resolveResponsiveValue(responsive, 'width', 'mobile'), { value: '90%', source: 'tablet', inherited: true });
});

test('responsive values ignore prototype properties and reject prototype mutation keys', () => {
  assert.deepEqual(resolveResponsiveValue({}, 'toString'), { value: undefined, source: null, inherited: false });
  assert.deepEqual(resolveResponsiveValue({desktop:{toString:'unexpected'}}, 'toString'), { value: undefined, source: null, inherited: false });
  assert.deepEqual(resolveResponsiveValue({desktop:{width:'50%'}}, 'width', 'phone'), { value: undefined, source: null, inherited: false });
  assert.equal(hasResponsiveOverride({desktop:{toString:'unexpected'}},'toString','desktop'),false);
  assert.equal(hasResponsiveOverride({desktop:{width:'50%'}},'width','phone'),false);
  assert.throws(()=>setResponsiveValue({},'__proto__','desktop',{width:'999px'}),/Érvénytelen responsive tulajdonság/);
  assert.throws(()=>setResponsiveValue({},'constructor','desktop','unexpected'),/Érvénytelen responsive tulajdonság/);

  const state=createEditorState();
  execute(state,{type:'element.add',payload:{type:'text',parentId:activePage(state).rootId}});
  const nodeId=state.selection.primaryId;
  const maliciousPatch=JSON.parse('{"__proto__":{"width":"999px"}}');
  assert.throws(()=>execute(state,{type:'responsive.set',payload:{nodeId,device:'desktop',patch:maliciousPatch}}),/Invalid responsive property key/);
  const savedNode=activePage(state).nodes[nodeId];
  assert.equal(Object.getPrototypeOf(savedNode.responsive.desktop),Object.prototype);
  assert.equal(Object.hasOwn(savedNode.responsive.desktop,'__proto__'),false);
  assert.equal(savedNode.responsive.desktop.width,undefined);
});

test('element add creates a real parent-child relationship', () => {
  const state = createEditorState();
  const page = activePage(state);
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const section = page.nodes[state.selection.primaryId];
  assert.equal(section.parentId, page.rootId);
  assert.deepEqual(page.nodes[page.rootId].children, [section.id]);
  assert.equal(state.document.revision, 1);
  assert.equal(state.persistence.dirty, true);
  assertValidEditorDocument(state.document);
});

test('Rich Text creates canonical structured content and accepts valid updates', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.RICHTEXT } });
  const id = state.selection.primaryId;
  const node = activePage(state).nodes[id];

  assert.equal(node.type, NODE_TYPES.RICHTEXT);
  assert.equal(node.props.richText.type, 'richtext-document');
  assert.equal(node.props.richText.schemaVersion, 1);
  assert.equal(node.props.richText.blocks[0].type, 'paragraph');

  const richText = {
    schemaVersion: 1,
    type: 'richtext-document',
    blocks: [
      {
        type: 'heading',
        level: 2,
        children: [{ type: 'text', text: 'Sanci9517', marks: [] }]
      },
      {
        type: 'paragraph',
        children: [{
          type: 'text',
          text: 'Twitch',
          marks: [],
          link: { href: 'https://www.twitch.tv/sanci9517', target: '_blank' }
        }]
      },
      {
        type: 'bulleted-list',
        items: [{ children: [{ type: 'text', text: 'Fortnite', marks: [] }] }]
      },
      {
        type: 'quote',
        children: [{ type: 'text', text: 'Stream', marks: [] }]
      },
      {
        type: 'code',
        children: [{ type: 'text', text: 'const sanci = true;', marks: [] }]
      }
    ]
  };

  execute(state, { type: 'richtext.content.set', payload: { nodeId: id, document: richText } });

  const updated = activePage(state).nodes[id].props.richText;
  assert.equal(updated.blocks[0].level, 2);
  assert.equal(updated.blocks[0].children[0].marks.length, 0);
  assert.equal(updated.blocks[1].children[0].link.href, 'https://www.twitch.tv/sanci9517');
  assert.equal(updated.blocks[2].items[0][0].text, 'Fortnite');
  assert.equal(updated.blocks[3].children[0].marks.length, 0);
  assert.equal(updated.blocks[4].children[0].marks.length, 0);
  assert.equal(state.persistence.dirty, true);
  assert.equal(state.document.revision, 2);
  assertValidEditorDocument(state.document);
});

test('invalid Rich Text is rejected and the document rolls back exactly', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.RICHTEXT } });
  const id = state.selection.primaryId;
  const before = structuredClone(state.document);
  const historyBefore = state.history.past.length;

  assert.throws(() => execute(state, {
    type: 'richtext.content.set',
    payload: {
      nodeId: id,
      document: {
        schemaVersion: 1,
        type: 'richtext-document',
        blocks: [{
          type: 'paragraph',
          children: [{ type: 'text', text: 'Hiba', marks: ['unknown-mark'] }]
        }]
      }
    }
  }));

  assert.deepEqual(state.document, before);
  assert.equal(state.history.past.length, historyBefore);
  assertValidEditorDocument(state.document);
});


test('Rich Text stores plain text without inline marks', () => {
  const document = plainTextToRichText('Sanci9517');
  assert.deepEqual(document.blocks[0].children, [{ type: 'text', text: 'Sanci9517', marks: [] }]);
  assert.equal(document.blocks[0].children[0].marks.length, 0);
});

test('Rich Text Undo and Redo restore the exact structured document', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.RICHTEXT } });
  const id = state.selection.primaryId;
  const richText = {
    schemaVersion: 1,
    type: 'richtext-document',
    blocks: [{
      type: 'paragraph',
      children: [{ type: 'text', text: 'Első változat', marks: [] }]
    }]
  };

  execute(state, { type: 'richtext.content.set', payload: { nodeId: id, document: richText } });
  const afterSet = structuredClone(state.document);

  execute(state, { type: 'history.undo' });
  const undone = activePage(state).nodes[id];
  assert.deepEqual(undone.props.richText, {
    schemaVersion: 1,
    type: 'richtext-document',
    blocks: [{ type: 'paragraph', children: [{ type: 'text', text: '', marks: [] }] }]
  });

  execute(state, { type: 'history.redo' });
  assert.deepEqual(state.document, afterSet);
  assertValidEditorDocument(state.document);
});

test('content, style and responsive commands mutate only through the command engine', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT } });
  const id = state.selection.primaryId;

  execute(state, { type: 'element.content.set', payload: { nodeId: id, content: 'Sanci' } });
  execute(state, { type: 'style.set', payload: { nodeId: id, patch: { color: '#fff', fontSize: '24px' } } });
  execute(state, { type: 'responsive.set', payload: { nodeId: id, device: 'mobile', patch: { fontSize: '18px' } } });

  const node = activePage(state).nodes[id];
  assert.equal(node.props.content, 'Sanci');
  assert.equal(node.style.color, '#fff');
  assert.equal(node.responsive.mobile.fontSize, '18px');
  assert.equal(hasResponsiveOverride(node.responsive, 'fontSize', 'mobile'), true);

  execute(state, { type: 'responsive.set', payload: { nodeId: id, device: 'mobile', patch: { fontSize: undefined } } });
  assert.equal(Object.hasOwn(node.responsive.mobile, 'fontSize'), false);
  assert.equal(hasResponsiveOverride(node.responsive, 'fontSize', 'mobile'), false);
  assert.equal(node.style.fontSize, '24px');
  assertValidEditorDocument(state.document);
});

test('reparent moves the node and preserves hierarchy invariants', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const first = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.CONTAINER, parentId: activePage(state).rootId } });
  const second = state.selection.primaryId;
  execute(state, { type: 'hierarchy.reparent', payload: { nodeId: second, parentId: first } });
  const page = activePage(state);
  assert.equal(page.nodes[second].parentId, first);
  assert.deepEqual(page.nodes[first].children, [second]);
  assert.deepEqual(page.nodes[page.rootId].children, [first]);
  assertValidEditorDocument(state.document);
});

test('reorder changes sibling order without changing parent', () => {
  const state = createEditorState();
  const rootId = activePage(state).rootId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION, parentId: rootId } });
  const first = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION, parentId: rootId } });
  const second = state.selection.primaryId;
  execute(state, { type: 'hierarchy.reorder', payload: { nodeId: first, index: 1 } });
  assert.deepEqual(activePage(state).nodes[activePage(state).rootId].children, [second, first]);
  assert.equal(activePage(state).nodes[first].parentId, activePage(state).rootId);
  assertValidEditorDocument(state.document);
});

test('duplicate copies an entire subtree with new ids', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const section = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: section } });
  const text = state.selection.primaryId;
  execute(state, { type: 'element.duplicate', payload: { nodeId: section } });

  const page = activePage(state);
  const duplicate = page.nodes[state.selection.primaryId];
  assert.notEqual(duplicate.id, section);
  assert.equal(duplicate.parentId, page.rootId);
  assert.equal(duplicate.children.length, 1);
  assert.notEqual(duplicate.children[0], text);
  assert.equal(page.nodes[duplicate.children[0]].parentId, duplicate.id);
  assertValidEditorDocument(state.document);
});

test('node clipboard snapshots selected subtree roots once and preserves copied values',()=>{
 const state=createEditorState();state.document.siteId='site-one';const page=activePage(state);
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION}});const section=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:section,props:{text:'Original'},style:{color:'#fff'}}});const text=state.selection.primaryId;
 execute(state,{type:'selection.set',payload:{ids:[section,text],primaryId:text}});
 const clipboard=createNodeClipboard(page,state.selection.ids,{siteId:state.document.siteId});
 assert.deepEqual(clipboard.rootIds,[section],'a selected descendant is not copied twice');
 assert.equal(Object.keys(clipboard.nodes).length,2);
 execute(state,{type:'element.content.set',payload:{nodeId:text,content:'Changed after copy'}});
 assert.equal(clipboard.nodes[text].props.text,'Original','clipboard is an immutable snapshot, not a live node reference');
 assert.equal(isNodeClipboardForPage(clipboard,page.id,state.document.siteId),true);
 assert.equal(isNodeClipboardForPage(clipboard,page.id),false,'a same-page ID cannot replace a missing tenant scope');
 assert.equal(isNodeClipboardForPage(clipboard,page.id,'site-two'),false,'a colliding page ID in another tenant cannot receive the clipboard');
 assert.throws(()=>createNodeClipboard(page,[page.rootId]),/másolható elemet/);
});

test('node clipboard paste remaps nested IDs and anchors and is one undoable same-page operation',()=>{
 const state=createEditorState();state.document.siteId='site-one';const page=activePage(state),root=page.rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:root}});const section=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:section,props:{text:'Cím'}}});const heading=state.selection.primaryId;
 execute(state,{type:'accessibility.set',payload:{nodeId:heading,patch:{id:'copy-target'}}});
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.LINK,parentId:section,props:{href:'#copy-target',text:'Ugrás'}}});const link=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:link,patch:{props:{href:'#copy-target',text:'Ugrás',mediaAssetId:'asset-123'}}}});
 const clipboard=createNodeClipboard(page,[section],{siteId:state.document.siteId});
 execute(state,{type:'element.paste',payload:{clipboard,parentId:root}});
 const pastedRoot=state.selection.primaryId,pasted=page.nodes[pastedRoot],pastedHeading=page.nodes[pasted.children[0]],pastedLink=page.nodes[pasted.children[1]];
 assert.notEqual(pastedRoot,section);assert.notEqual(pastedHeading.id,heading);assert.notEqual(pastedLink.id,link);
 assert.notEqual(pastedHeading.accessibility.id,'copy-target');
 assert.equal(pastedLink.props.href,`#${pastedHeading.accessibility.id}`,'internal anchor links follow the copied node ID');
 assert.equal(pastedLink.props.mediaAssetId,'asset-123','same-page asset references are preserved');
 assert.equal(state.history.past.at(-1).action.type,'element.paste');
 execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[pastedRoot],undefined);
 execute(state,{type:'history.redo'});assert.ok(activePage(state).nodes[pastedRoot]);
 assertValidEditorDocument(state.document);
});

test('duplicate and clipboard paste remap page-action targets inside copied trees only',()=>{
 const state=createEditorState();state.document.siteId='site-one';const root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:root}});const section=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TABS,parentId:section}});const tabs=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:tabs,patch:{props:{...activePage(state).nodes[tabs].props,items:[{title:'Célfül'}]}}}});
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.BUTTON,parentId:section}});const internalButton=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:internalButton,patch:{metadata:{...activePage(state).nodes[internalButton].metadata,contentVersion:1},props:{...activePage(state).nodes[internalButton].props,href:''},interactions:[{schemaVersion:1,event:'click',action:'select-tab',targetId:tabs,itemIndex:0}]}}});
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.BUTTON,parentId:section}});const externalButton=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TABS,parentId:root}});const externalTabs=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:externalTabs,patch:{props:{...activePage(state).nodes[externalTabs].props,items:[{title:'Külső'}]}}}});
 execute(state,{type:'element.update',payload:{nodeId:externalButton,patch:{metadata:{...activePage(state).nodes[externalButton].metadata,contentVersion:1},props:{...activePage(state).nodes[externalButton].props,href:''},interactions:[{schemaVersion:1,event:'click',action:'select-tab',targetId:externalTabs,itemIndex:0}]}}});
 assertValidEditorDocument(state.document);

 execute(state,{type:'element.duplicate',payload:{nodeId:section}});
 const duplicate=activePage(state).nodes[state.selection.primaryId];
 const duplicateTabs=activePage(state).nodes[duplicate.children[0]];
 const duplicateInternalButton=activePage(state).nodes[duplicate.children[1]];
 const duplicateExternalButton=activePage(state).nodes[duplicate.children[2]];
 assert.equal(duplicateInternalButton.interactions[0].targetId,duplicateTabs.id,'duplicated page actions follow the duplicated target');
 assert.equal(duplicateExternalButton.interactions[0].targetId,externalTabs,'targets outside the duplicated subtree remain on the original same-page element');

 const sourcePage=activePage(state),clipboard=createNodeClipboard(sourcePage,[section],{siteId:state.document.siteId});
 execute(state,{type:'element.paste',payload:{clipboard,parentId:root}});
 const pasted=activePage(state).nodes[state.selection.primaryId];
 const pastedTabs=activePage(state).nodes[pasted.children[0]];
 const pastedInternalButton=activePage(state).nodes[pasted.children[1]];
 const pastedExternalButton=activePage(state).nodes[pasted.children[2]];
 assert.equal(pastedInternalButton.interactions[0].targetId,pastedTabs.id,'pasted page actions follow the pasted target');
 assert.equal(pastedExternalButton.interactions[0].targetId,externalTabs,'targets outside the pasted subtree remain on the original same-page element');
 assertValidEditorDocument(state.document);
});

test('node clipboard pastes multiple selected roots in canvas order as one history step',()=>{
 const state=createEditorState();state.document.siteId='site-one';const page=activePage(state),root=page.rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:root,props:{text:'Első'}}});const first=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:root,props:{text:'Második'}}});const second=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:root,props:{text:'Harmadik'}}});const third=state.selection.primaryId;
 execute(state,{type:'selection.set',payload:{ids:[third,first],primaryId:first}});
 const clipboard=createNodeClipboard(page,state.selection.ids,{siteId:state.document.siteId});
 assert.deepEqual(clipboard.rootIds,[first,third],'paste order follows the page tree instead of modifier-click order');
 const beforeCount=page.nodes[root].children.length;
 execute(state,{type:'element.paste',payload:{clipboard,parentId:root,index:1}});
 const pastedIds=[...state.selection.ids];
 assert.equal(pastedIds.length,2);
 assert.deepEqual(page.nodes[root].children.slice(1,3),pastedIds);
 assert.deepEqual(pastedIds.map(id=>page.nodes[id].props.text),['Első','Harmadik']);
 assert.equal(page.nodes[root].children.length,beforeCount+2);
 assert.equal(state.history.past.at(-1).action.type,'element.paste','multi-paste creates a single undo entry');
 execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[activePage(state).rootId].children.length,beforeCount);
 execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[activePage(state).rootId].children.length,beforeCount+2);
 assert.notEqual(second,pastedIds[0]);
});

test('node clipboard rejects cross-page paste and locked destinations without mutating the document',()=>{
 const state=createEditorState();state.document.siteId='site-one';const page=activePage(state),root=page.rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:root}});const section=state.selection.primaryId;
 const clipboard=createNodeClipboard(page,[section],{siteId:state.document.siteId});
 const before=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'element.paste',payload:{clipboard:{...clipboard,pageId:'another-page',siteId:'site-two'},parentId:root}}),/ugyanazon webhely/);
 assert.deepEqual(state.document,before);
 execute(state,{type:'element.lock.set',payload:{nodeId:root,locked:true}});
 const lockedBefore=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'element.paste',payload:{clipboard,parentId:root}}),/zárolt/);
 assert.deepEqual(state.document,lockedBefore);
});

test('node clipboard permits a same-site cross-page subtree paste and fails closed across site scopes',()=>{
 const source=createEditorState();source.document.siteId='site-one';
 execute(source,{type:'element.add',payload:{type:NODE_TYPES.SECTION}});const section=source.selection.primaryId;
 execute(source,{type:'element.add',payload:{type:NODE_TYPES.IMAGE,parentId:section}});const image=source.selection.primaryId;
 execute(source,{type:'element.update',payload:{nodeId:image,patch:{props:{...activePage(source).nodes[image].props,mediaAssetId:'asset-123'}}}});
 const sourcePage=activePage(source),clipboard=createNodeClipboard(sourcePage,[section],{siteId:source.document.siteId});
 const destinationDocument=createDocument(createPage({id:'destination-page',name:'Céloldal',slug:'celoldal'}));destinationDocument.siteId='site-one';
 const destination=createEditorState(destinationDocument),destinationPage=activePage(destination),root=destinationPage.rootId;
 assert.equal(isNodeClipboardForPage(clipboard,destinationPage.id,destination.document.siteId),true);
 assert.equal(isNodeClipboardForPage(clipboard,destinationPage.id,'site-two'),false);
 assert.equal(isNodeClipboardForPage(clipboard,destinationPage.id,null),false);
 assert.equal(isNodeClipboardForPage(clipboard,sourcePage.id,'site-two'),false,'a colliding page ID cannot cross tenant scope');
 const foreignDocument=createDocument(createPage({id:'foreign-destination',name:'Idegen oldal',slug:'idegen'}));foreignDocument.siteId='site-two';
 const foreign=createEditorState(foreignDocument),foreignBefore=structuredClone(foreign.document);
 assert.throws(()=>execute(foreign,{type:'element.paste',payload:{clipboard,parentId:activePage(foreign).rootId}}),/ugyanazon webhely/);
 assert.deepEqual(foreign.document,foreignBefore,'cross-site rejection is atomic');
 execute(destination,{type:'element.paste',payload:{clipboard,parentId:root}});
 const pastedPage=activePage(destination),pasted=pastedPage.nodes[destination.selection.primaryId],pastedImage=pastedPage.nodes[pasted.children[0]];
 assert.notEqual(pasted.id,section);assert.notEqual(pastedImage.id,image);
 assert.equal(pastedImage.props.mediaAssetId,'asset-123','same-site asset references remain intact');
 assert.equal(destination.history.past.at(-1).action.type,'element.paste');
 execute(destination,{type:'history.undo'});assert.equal(activePage(destination).nodes[pasted.id],undefined);
 execute(destination,{type:'history.redo'});assert.ok(activePage(destination).nodes[pasted.id]);
});

test('node clipboard rejects broken child links and unreachable payload nodes atomically',()=>{
 const state=createEditorState();state.document.siteId='site-one';const page=activePage(state),root=page.rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:root}});const section=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:section}});const child=state.selection.primaryId;
 const clipboard=createNodeClipboard(page,[section],{siteId:state.document.siteId}),before=structuredClone(state.document),historyBefore=state.history.past.length;
 const brokenLink=structuredClone(clipboard);brokenLink.nodes[child].children.push('missing-node');
 assert.throws(()=>execute(state,{type:'element.paste',payload:{clipboard:brokenLink,parentId:root}}),/szülő-gyermek kapcsolata sérült/);
 assert.deepEqual(state.document,before);assert.equal(state.history.past.length,historyBefore);
 const orphaned=structuredClone(clipboard),orphan=createNode(NODE_TYPES.TEXT,{parentId:section});orphaned.nodes[orphan.id]=orphan;
 assert.throws(()=>execute(state,{type:'element.paste',payload:{clipboard:orphaned,parentId:root}}),/árva elemet/);
 assert.deepEqual(state.document,before);assert.equal(state.history.past.length,historyBefore);
});

test('invalid reparent rolls back the mutation', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const first = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT } });
  const text = state.selection.primaryId;
  const before = structuredClone(state.document);
  assert.throws(() => execute(state, {
    type: 'hierarchy.reparent',
    payload: { nodeId: first, parentId: text }
  }));
  assert.deepEqual(state.document, before);
  assertValidEditorDocument(state.document);
});

test('locked elements reject mutation but can be explicitly unlocked', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT } });
  const id = state.selection.primaryId;
  execute(state, { type: 'element.lock.set', payload: { nodeId: id, locked: true } });
  assert.throws(() => execute(state, { type: 'element.content.set', payload: { nodeId: id, content: 'blocked' } }));
  execute(state, { type: 'element.lock.set', payload: { nodeId: id, locked: false } });
  execute(state, { type: 'element.content.set', payload: { nodeId: id, content: 'allowed' } });
  assert.equal(activePage(state).nodes[id].props.content, 'allowed');
});

test('group creates one deterministic GROUP from same-parent selection', () => {
  const state = createEditorState();
  const rootId = activePage(state).rootId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION, parentId: rootId } });
  const first = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: rootId } });
  const second = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.BUTTON, parentId: rootId } });
  const third = state.selection.primaryId;

  execute(state, { type: 'selection.set', payload: { ids: [third, first, second], primaryId: second } });
  const historyBefore = state.history.past.length;
  execute(state, { type: 'hierarchy.group' });

  const page = activePage(state);
  const group = page.nodes[state.selection.primaryId];
  assert.equal(group.type, NODE_TYPES.GROUP);
  assert.equal(group.parentId, rootId);
  assert.deepEqual(page.nodes[rootId].children, [group.id]);
  assert.deepEqual(group.children, [first, second, third]);
  assert.deepEqual(group.children.map((id) => page.nodes[id].parentId), [group.id, group.id, group.id]);
  assert.equal(state.history.past.length, historyBefore + 1);
  assertValidEditorDocument(state.document);
});

test('group rejects mixed parents, root, locked nodes and rolls back exactly', () => {
  const state = createEditorState();
  const rootId = activePage(state).rootId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION, parentId: rootId } });
  const first = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: rootId } });
  const second = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.CONTAINER, parentId: first } });
  const nested = state.selection.primaryId;

  execute(state, { type: 'selection.set', payload: { ids: [first, nested] } });
  const beforeMixed = structuredClone(state.document);
  assert.throws(() => execute(state, { type: 'hierarchy.group' }));
  assert.deepEqual(state.document, beforeMixed);

  execute(state, { type: 'selection.set', payload: { ids: [rootId, second] } });
  const beforeRoot = structuredClone(state.document);
  assert.throws(() => execute(state, { type: 'hierarchy.group' }));
  assert.deepEqual(state.document, beforeRoot);

  execute(state, { type: 'element.lock.set', payload: { nodeId: second, locked: true } });
  execute(state, { type: 'selection.set', payload: { ids: [first, second] } });
  const beforeLocked = structuredClone(state.document);
  assert.throws(() => execute(state, { type: 'hierarchy.group' }));
  assert.deepEqual(state.document, beforeLocked);
  assertValidEditorDocument(state.document);
});

test('ungroup restores children at the group position and preserves order', () => {
  const state = createEditorState();
  const rootId = activePage(state).rootId;
  for (const type of [NODE_TYPES.SECTION, NODE_TYPES.TEXT, NODE_TYPES.BUTTON]) {
    execute(state, { type: 'element.add', payload: { type, parentId: rootId } });
  }
  const original = [...activePage(state).nodes[rootId].children];
  execute(state, { type: 'selection.set', payload: { ids: [original[0], original[1], original[2]] } });
  execute(state, { type: 'hierarchy.group' });
  const groupId = state.selection.primaryId;

  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.IMAGE, parentId: rootId } });
  const trailing = state.selection.primaryId;
  const beforeUngroup = [...activePage(state).nodes[rootId].children];

  execute(state, { type: 'hierarchy.ungroup', payload: { nodeId: groupId } });
  const page = activePage(state);
  assert.equal(page.nodes[groupId], undefined);
  assert.deepEqual(page.nodes[rootId].children, [original[0], original[1], original[2], trailing]);
  assert.deepEqual(state.selection.ids, original);
  assert.equal(state.selection.primaryId, original[2]);
  assert.equal(beforeUngroup[0], groupId);
  assertValidEditorDocument(state.document);
});

test('ungroup rejects non-group, locked group and locked child with exact rollback', () => {
  const state = createEditorState();
  const rootId = activePage(state).rootId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION, parentId: rootId } });
  const first = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: rootId } });
  const second = state.selection.primaryId;

  execute(state, { type: 'selection.set', payload: { ids: [first, second] } });
  execute(state, { type: 'hierarchy.group' });
  const groupId = state.selection.primaryId;

  assert.throws(() => execute(state, { type: 'hierarchy.ungroup', payload: { nodeId: first } }));
  assert.equal(activePage(state).nodes[groupId].type, NODE_TYPES.GROUP);

  execute(state, { type: 'element.lock.set', payload: { nodeId: groupId, locked: true } });
  const beforeLockedGroup = structuredClone(state.document);
  assert.throws(() => execute(state, { type: 'hierarchy.ungroup', payload: { nodeId: groupId } }));
  assert.deepEqual(state.document, beforeLockedGroup);

  execute(state, { type: 'element.lock.set', payload: { nodeId: groupId, locked: false } });
  execute(state, { type: 'element.lock.set', payload: { nodeId: first, locked: true } });
  const beforeLockedChild = structuredClone(state.document);
  assert.throws(() => execute(state, { type: 'hierarchy.ungroup', payload: { nodeId: groupId } }));
  assert.deepEqual(state.document, beforeLockedChild);
  assertValidEditorDocument(state.document);
});

test('group and ungroup each use one history entry and undo/redo restore exact documents', () => {
  const state = createEditorState();
  const rootId = activePage(state).rootId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: rootId } });
  const first = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: rootId } });
  const second = state.selection.primaryId;
  execute(state, { type: 'selection.set', payload: { ids: [first, second] } });

  const beforeGroup = structuredClone(state.document);
  const historyBeforeGroup = state.history.past.length;
  execute(state, { type: 'hierarchy.group' });
  const afterGroup = structuredClone(state.document);
  assert.equal(state.history.past.length, historyBeforeGroup + 1);

  execute(state, { type: 'history.undo' });
  assert.deepEqual(state.document, beforeGroup);
  execute(state, { type: 'history.redo' });
  assert.deepEqual(state.document, afterGroup);

  const groupId = state.selection.primaryId;
  const beforeUngroup = structuredClone(state.document);
  const historyBeforeUngroup = state.history.past.length;
  execute(state, { type: 'hierarchy.ungroup', payload: { nodeId: groupId } });
  const afterUngroup = structuredClone(state.document);
  assert.equal(state.history.past.length, historyBeforeUngroup + 1);

  execute(state, { type: 'history.undo' });
  assert.deepEqual(state.document, beforeUngroup);
  execute(state, { type: 'history.redo' });
  assert.deepEqual(state.document, afterUngroup);
  assertValidEditorDocument(state.document);
});

test('bulk layer rename uses one atomic history entry and preserves literal replacement text',()=>{
 const state=createEditorState(),rootId=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name:'Hero copy one'}});const first=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name:'Hero copy two'}});const second=state.selection.primaryId;
 execute(state,{type:'selection.set',payload:{ids:[first,second],primaryId:second}});
 const before=structuredClone(state.document),historyBefore=state.history.past.length;
 execute(state,{type:'hierarchy.rename',payload:{search:'copy',replace:'$& & [final]',nodeIds:[first,second]}});
 assert.equal(activePage(state).nodes[first].name,'Hero $& & [final] one');
 assert.equal(activePage(state).nodes[second].name,'Hero $& & [final] two');
 assert.deepEqual(state.selection.ids,[first,second]);assert.equal(state.history.past.length,historyBefore+1,'one multi-layer rename creates exactly one Undo entry');
 const after=structuredClone(state.document);
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.deepEqual(state.document,after);
 assertValidEditorDocument(state.document);
});

test('bulk layer rename rejects locked, root, unmatched, and invalid results without partial edits',()=>{
 const state=createEditorState(),rootId=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name:'Hero'}});const first=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name:'Hero beta'}});const second=state.selection.primaryId;
 execute(state,{type:'element.lock.set',payload:{nodeId:second,locked:true}});
 execute(state,{type:'selection.set',payload:{ids:[first,second]}});
 let before=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'hierarchy.rename',payload:{search:'Hero',replace:'Creator'}}),/locked/i);
 assert.deepEqual(state.document,before,'a locked selection rejects the whole batch');
 execute(state,{type:'selection.set',payload:{ids:[rootId,first]}});before=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'hierarchy.rename',payload:{search:'Hero',replace:'Creator'}}),/Root cannot be renamed/);
 assert.deepEqual(state.document,before,'root cannot be renamed and no peer is changed');
 execute(state,{type:'element.lock.set',payload:{nodeId:second,locked:false}});execute(state,{type:'selection.set',payload:{ids:[first,second]}});before=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'hierarchy.rename',payload:{search:'missing',replace:'Creator'}}),/not found/);
 assert.deepEqual(state.document,before,'an unmatched search creates no history or document change');
 assert.throws(()=>execute(state,{type:'hierarchy.rename',payload:{search:'Hero',replace:''}}),/empty or overlong/);
 assert.deepEqual(state.document,before,'an empty result rejects all changes');
 assert.throws(()=>execute(state,{type:'hierarchy.rename',payload:{search:'Hero',replace:'x'.repeat(160)}}),/overlong/);
 assert.deepEqual(state.document,before,'an overlong result rejects all changes');
});

test('undo and redo restore exact document snapshots', () => {
  const state = createEditorState();
  const initial = structuredClone(state.document);
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  assert.notDeepEqual(state.document, initial);
  execute(state, { type: 'history.undo' });
  assert.deepEqual(state.document, initial);
  execute(state, { type: 'history.redo' });
  assert.equal(Object.keys(activePage(state).nodes).length, 2);
  assertValidEditorDocument(state.document);
});

test('batch commands are grouped into one undo entry', () => {
  const state = createEditorState();
  const rootId = activePage(state).rootId;
  executeBatch(state, [
    { type: 'element.add', payload: { type: NODE_TYPES.SECTION, parentId: rootId } },
    { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: rootId } }
  ], { label: 'Create section and text' });
  assert.equal(state.history.past.length, 1);
  assert.equal(activePage(state).nodes[activePage(state).rootId].children.length, 2);
  execute(state, { type: 'history.undo' });
  assert.equal(Object.keys(activePage(state).nodes).length, 1);
  execute(state, { type: 'history.redo' });
  assert.equal(Object.keys(activePage(state).nodes).length, 3);
  assertValidEditorDocument(state.document);
});

test('manual transaction can be committed or rolled back', () => {
  const state = createEditorState();
  beginTransaction(state, 'manual');
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  commitTransaction(state);
  assert.equal(state.history.past.length, 1);

  const before = structuredClone(state.document);
  beginTransaction(state, 'rollback');
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT } });
  rollbackTransaction(state);
  assert.deepEqual(state.document, before);  assertValidEditorDocument(state.document);
});

test('unknown command fails without corrupting the document', () => {
  const state = createEditorState();
  const before = structuredClone(state.document);
  assert.throws(() => execute(state, { type: 'does.not.exist' }));
  assert.deepEqual(state.document, before);
  assert.equal(state.runtime.activeCommand, null);
  assertValidEditorDocument(state.document);
});


test('publish validator blocks invalid Page Model and accepts valid document', () => {
  const valid = createDocument();
  const pageId = valid.activePageId;
  assert.equal(validatePublishDocument(valid, pageId), null);

  const missingRoot = structuredClone(valid);
  const page = missingRoot.pages[pageId];
  delete page.nodes[page.rootId];
  assert.equal(validatePublishDocument(missingRoot, pageId), 'INVALID_PAGE_ROOT');

  const invalidParent = structuredClone(valid);
  const root = invalidParent.pages[pageId].nodes[invalidParent.pages[pageId].rootId];
  const childId = 'invalid-child';
  root.children = [childId];
  invalidParent.pages[pageId].nodes[childId] = {
    id: childId,
    type: NODE_TYPES.TEXT,
    name: 'Invalid child',
    parentId: 'missing-parent',
    children: [],
    props: {},
    style: {},
    responsive: { desktop: {}, tablet: {}, mobile: {} },
    states: {}
  };
  assert.equal(validatePublishDocument(invalidParent, pageId), 'INVALID_NODE_PARENT');

  const cycle = structuredClone(valid);
  const cycleA = 'cycle-a';
  const cycleB = 'cycle-b';
  const cycleRoot = cycle.pages[pageId].nodes[cycle.pages[pageId].rootId];
  cycleRoot.children = [];
  cycle.pages[pageId].nodes[cycleA] = {
    id: cycleA,
    type: NODE_TYPES.TEXT,
    name: 'Cycle A',
    parentId: cycleB,
    children: [cycleB],
    props: {},
    style: {},
    responsive: { desktop: {}, tablet: {}, mobile: {} },
    states: {}
  };
  cycle.pages[pageId].nodes[cycleB] = {
    id: cycleB,
    type: NODE_TYPES.TEXT,
    name: 'Cycle B',
    parentId: cycleA,
    children: [cycleA],
    props: {},
    style: {},
    responsive: { desktop: {}, tablet: {}, mobile: {} },
    states: {}
  };
  assert.equal(validatePublishDocument(cycle, pageId), 'INVALID_HIERARCHY');
});

test('malformed authored CTA URLs fail publication and render as non-clickable buttons', async () => {
  const document = createDocument(undefined, {modern:true});
  const pageId = document.activePageId, page = document.pages[pageId];
  const cta = createNode(NODE_TYPES.BUTTON, {
    name:'Biztonságos CTA', parentId:page.rootId, metadata:{contentVersion:1},
    props:{text:'Céloldal',href:'/p/valid-target'}
  });
  page.nodes[cta.id]=cta;page.nodes[page.rootId].children.push(cta.id);
  assert.equal(validatePublishDocument(document,pageId),null,'a valid authored CTA is publishable');

  const {contentTag,contentAttributes}=await import('../core/authored-content.js?v=20261216-safe-svg-v1');
  cta.props.href={toString:null};
  assert.equal(validatePublishDocument(document,pageId),'INCOMPLETE_EDITOR_CONTENT',
    'a malformed persisted URL cannot satisfy required authored CTA content');
  assert.equal(contentTag(cta),'button','malformed legacy CTA data renders as a button rather than an anchor');
  assert.equal(Object.hasOwn(contentAttributes(cta),'href'),false,'malformed legacy CTA data cannot create a clickable URL');
});

test('persisted authored CTA errors can be loaded and repaired without weakening command validation', () => {
  const document=createDocument(undefined,{modern:true}),pageId=document.activePageId,page=document.pages[pageId];
  const cta=createNode(NODE_TYPES.BUTTON,{name:'Javítandó CTA',parentId:page.rootId,metadata:{contentVersion:1},props:{text:'Céloldal',href:{toString:null}}});
  page.nodes[cta.id]=cta;page.nodes[page.rootId].children.push(cta.id);
  assert.throws(()=>createEditorState(document),/Szöveges érték szükséges\./,'strict state creation still rejects malformed authored content');
  const state=createEditorState(document,{allowInvalidAuthoredContent:true});
  assert.deepEqual(state.document.pages[pageId].nodes[cta.id].props.href,{toString:null},'loading keeps the original value intact for recovery');
  assert.throws(()=>execute(state,{type:'element.update',payload:{nodeId:cta.id,patch:{name:'Másik név'}}}),/Szöveges érték szükséges\./,'unrelated mutations remain blocked until the invalid content is repaired');
  execute(state,{type:'content.properties.set',payload:{nodeId:cta.id,patch:{href:'/p/fixed-target'}}});
  assert.equal(state.document.pages[pageId].nodes[cta.id].props.href,'/p/fixed-target','the invalid field can be repaired through its normal command');
  assert.doesNotThrow(()=>assertValidEditorDocument(state.document),'the repaired document returns to strict validity');
});

test('Schedule preview renderer uses canonical config without mutating domain data', () => {
  const defaults = createDefaultScheduleConfig();
  const upcoming = getSchedulePreviewItems(defaults);
  assert.equal(upcoming.length, 2);
  assert.equal(upcoming[0].platform, 'Twitch');

  const next = getSchedulePreviewItems({ ...defaults, mode: 'next', limit: 50 });
  assert.equal(next.length, 1);
  assert.equal(next[0].id, 'preview-1');

  const youtube = getSchedulePreviewItems({ ...defaults, platforms: ['YouTube'] });
  assert.equal(youtube.length, 1);
  assert.equal(youtube[0].platform, 'YouTube');

  const completedOnly = getSchedulePreviewItems({ ...defaults, statuses: ['completed'] });
  assert.equal(completedOnly.length, 0);
});
 
test('schedule nodes receive the canonical domain binding', () => {
  const node = createNode(NODE_TYPES.SCHEDULE);
  assert.deepEqual(node.dataBindings, {
    schedule: { source: 'schedule_items', version: 1 }
  });
});

test('schedule read config normalizes canonical query constraints', async () => {
  const { normalizeScheduleReadConfig } = await import('../../../src/core/schedule-read.ts');
  assert.deepEqual(normalizeScheduleReadConfig({ mode: 'next', limit: 50, statuses: ['live', 'live'], platforms: [' Twitch '], order: 'desc' }), {
    siteId: 'site-default',
    mode: 'next',
    limit: 1,
    statuses: ['live'],
    platforms: ['Twitch'],
    order: 'desc',
    weekStart: undefined
  });
  assert.equal(normalizeScheduleReadConfig({ mode: 'week', weekStart: '2026-11-09' }).weekStart, '2026-11-09');
  assert.throws(() => normalizeScheduleReadConfig({ mode: 'week', weekStart: '2026-11-10' }));
  assert.throws(() => normalizeScheduleReadConfig({ mode: 'next', weekStart: '2026-11-09' }));
  assert.throws(() => normalizeScheduleReadConfig({ limit: 51 }));
  assert.deepEqual(normalizeScheduleReadConfig({ statuses: ['cancelled'] }).statuses, ['cancelled']);
  assert.throws(() => normalizeScheduleReadConfig({ statuses: ['unknown'] }));
  assert.throws(() => normalizeScheduleReadConfig({ platforms: [''] }));
});


test('undo and redo restore selection with the corresponding Page Model snapshot', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const sectionId = state.selection.primaryId;

  execute(state, { type: 'history.undo' });
  assert.equal(activePage(state).nodes[sectionId], undefined);
  assert.deepEqual(state.selection, { ids: [], primaryId: null });

  execute(state, { type: 'history.redo' });
  assert.ok(activePage(state).nodes[sectionId]);
  assert.deepEqual(state.selection, { ids: [sectionId], primaryId: sectionId });

  execute(state, { type: 'element.delete', payload: { nodeId: sectionId } });
  assert.deepEqual(state.selection, { ids: [], primaryId: null });
  execute(state, { type: 'history.undo' });
  assert.ok(activePage(state).nodes[sectionId]);
  assert.deepEqual(state.selection, { ids: [sectionId], primaryId: sectionId });
  execute(state, { type: 'history.redo' });
  assert.equal(activePage(state).nodes[sectionId], undefined);
  assert.deepEqual(state.selection, { ids: [], primaryId: null });
});

test('transaction rollback restores selection as well as the document', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const sectionId = state.selection.primaryId;
  const before = structuredClone(state.document);
  beginTransaction(state, 'selection rollback');
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: sectionId } });
  assert.notEqual(state.selection.primaryId, sectionId);
  rollbackTransaction(state);
  assert.deepEqual(state.document, before);
  assert.deepEqual(state.selection, { ids: [sectionId], primaryId: sectionId });
  assertValidEditorDocument(state.document);
});


test('failed atomic batch restores selection, redo history, and persistence state', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const sectionId = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: sectionId } });
  execute(state, { type: 'history.undo' });

  const documentBefore = structuredClone(state.document);
  const selectionBefore = structuredClone(state.selection);
  const pastBefore = structuredClone(state.history.past);
  const futureBefore = structuredClone(state.history.future);
  const persistenceBefore = structuredClone(state.persistence);

  assert.throws(() => executeBatch(state, [
    { type: 'element.add', payload: { type: NODE_TYPES.BUTTON, parentId: sectionId } },
    { type: 'hierarchy.reparent', payload: { nodeId: sectionId, parentId: 'missing-parent' } }
  ], { label: 'must rollback atomically' }));

  assert.deepEqual(state.document, documentBefore);
  assert.deepEqual(state.selection, selectionBefore);
  assert.deepEqual(state.history.past, pastBefore);
  assert.deepEqual(state.history.future, futureBefore);
  assert.deepEqual(state.persistence, persistenceBefore);
  assertValidEditorDocument(state.document);
});


test('non-atomic batch records its successful prefix as one undoable history entry', () => {
  const state = createEditorState();
  execute(state, { type: 'element.add', payload: { type: NODE_TYPES.SECTION } });
  const sectionId = state.selection.primaryId;
  const historyBefore = state.history.past.length;

  assert.throws(() => executeBatch(state, [
    { type: 'element.add', payload: { type: NODE_TYPES.TEXT, parentId: sectionId } },
    { type: 'hierarchy.reparent', payload: { nodeId: sectionId, parentId: 'missing-parent' } }
  ], { label: 'keep successful prefix', atomic: false }));

  const page = activePage(state);
  assert.equal(page.nodes[sectionId].children.length, 1);
  const textId = page.nodes[sectionId].children[0];
  assert.equal(page.nodes[textId].type, NODE_TYPES.TEXT);
  assert.equal(state.history.past.length, historyBefore + 1);
  assert.equal(state.history.past.at(-1).action.type, 'transaction');
  assert.equal(state.persistence.dirty, true);
  execute(state, { type: 'history.undo' });
  assert.deepEqual(activePage(state).nodes[sectionId].children, []);
  assert.deepEqual(state.selection, { ids: [sectionId], primaryId: sectionId });
  execute(state, { type: 'history.redo' });
  assert.deepEqual(activePage(state).nodes[sectionId].children, [textId]);
  assert.deepEqual(state.selection, { ids: [textId], primaryId: textId });
  assertValidEditorDocument(state.document);
});


test('Editor save conflict exposes recoverable local-draft export and explicit reload', () => {
  const app = readFileSync(new URL('../app.js?v=20261205-studio-tools-v1', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(app, /error\.status=response\.status;error\.code=data\?\.error\?\.code/);
  assert.match(app, /const kind=failedWriteKind\(error\);\s*if\(kind==='conflict'\)/);
  assert.match(app, /function exportConflictDraft\(\)[\s\S]*?URL\.createObjectURL/);
  assert.match(app, /function reloadLatestAfterConflict\(\)[\s\S]*?await loadPage\(recovery\.pageId,\{discardConfirmed:true\}\)/);
  assert.match(app, /async function loadPage\(id,\{discardConfirmed=false\}=\{\}\)[\s\S]*?state\?\.persistence\?\.dirty\|\|persistenceBlocked\(\)\)&&!discardConfirmed/);
  assert.match(html, /id="revisionConflict"[^>]*role="alert"[^>]*hidden/);
  assert.match(html, /id="exportConflictDraft"/);
  assert.match(html, /id="reloadConflictPage"/);
});

test('boot diagnostics defer to the initialized diagnostics owner and safely normalize preboot rejection reasons', () => {
  const boot = readFileSync(new URL('../boot.js', import.meta.url), 'utf8');
  assert.match(boot, /function safeReason\(reason\)/);
  assert.match(boot, /if \(window\.__sanciEditorDiagnostics\) return;/);
  assert.match(boot, /fail\(`Nem kezelt Promise hiba: \$\{safeReason\(event\.reason\)\}`\)/);
  assert.doesNotMatch(boot, /String\(event\.reason\)/);
  assert.match(boot, /Bearer \[redacted\]/);
});


test('Editor save/reload uses server revision and fails closed on incomplete save responses', () => {
  const app = readFileSync(new URL('../app.js?v=20261205-studio-tools-v1', import.meta.url), 'utf8');
  const loadPage = app.slice(app.indexOf('async function loadPage('), app.indexOf('async function rollbackToRevision('));
  const save = app.slice(app.indexOf('async function save('), app.indexOf('async function unpublishPage('));

  assert.match(loadPage, /const latestRevision=editorSnapshotVersion\(snapshot\)/);
  assert.match(loadPage, /const nextState=createEditorState\(document,\{allowInvalidAuthoredContent:true,allowInvalidPageInteractions:true,registry,enableAuthoredBreakpoints:snapshot\.authoredBreakpointsReady===true\}\);\s*nextState\.document\.revision=latestRevision;nextState\.document\.pages\[id\]\.revision=latestRevision/);
  assert.doesNotMatch(loadPage, /document\.revision=latestRevision;document\.pages\[id\]\.revision=latestRevision/);
  assert.doesNotMatch(loadPage, /revisions\[0\]\?\.version\|\|meta\.revision/);
  assert.match(save, /const submittedDocument=structuredClone\(stateAtStart\.document\)/);
  assert.match(save, /JSON\.stringify\(stateAtStart\.document\)===submittedJson/);
  assert.match(save, /verifySaveResponse\(result,pageId,expectedVersion,publish\)/);
  assert.match(save, /stateAtStart\.persistence\.dirty=true/);
  assert.match(save, /további helyi módosítások még nincsenek mentve/);
});


test('Editor save and rollback require revision preconditions on the server', () => {
  const route = readFileSync(new URL('../../../src/routes/admin/editor.ts', import.meta.url), 'utf8');
  const save = route.slice(route.indexOf("if(request.method==='POST')"), route.indexOf("if(request.method==='PUT')"));
  const rollback = route.slice(route.indexOf("if(request.method==='PUT')"));
  assert.match(save, /EXPECTED_VERSION_REQUIRED/);
  assert.match(rollback, /EXPECTED_VERSION_REQUIRED/);
  assert.match(save, /REVISION_CONFLICT/);
  assert.match(rollback, /REVISION_CONFLICT/);
  assert.match(save, /pageId&&pageId!==id/);
  assert.match(rollback, /pageId&&pageId!==id/);
});

test('Editor UI submits revision preconditions and prevents overlapping local saves', () => {
  const app = readFileSync(new URL('../app.js?v=20261205-studio-tools-v1', import.meta.url), 'utf8');
  const save = app.slice(app.indexOf('async function save('), app.indexOf('async function unpublishPage('));
  const rollback = app.slice(app.indexOf('async function rollbackToRevision('), app.indexOf('async function createNew('));
  assert.match(save, /state\.persistence\.saving/);
  assert.match(save, /expectedVersion/);
  assert.match(rollback, /expectedVersion:latest/);
});

test('Editor save and rollback use database-level conditional revision inserts', () => {
  const route = readFileSync(new URL('../../../src/routes/admin/editor.ts', import.meta.url), 'utf8');
  const save = route.slice(route.indexOf("if(request.method==='POST')"), route.indexOf("if(request.method==='PUT')"));
  const rollback = route.slice(route.indexOf("if(request.method==='PUT')"));
  for (const block of [save, rollback]) {
    assert.match(block, /INSERT INTO editor_revisions[^\x60]*SELECT \?,\?,\?,\?,\?,\? WHERE \(SELECT COALESCE\(MAX\(version\),0\) FROM editor_revisions WHERE page_id=\?\)=\?/);
    assert.match(block, /results\[0\]\?\.meta\?\.changes/);
    assert.match(block, /EXISTS \(SELECT 1 FROM editor_revisions WHERE id=\?\)/);
  }
});

test('Editor publish update requires the successful save revision', () => {
  const route = readFileSync(new URL('../../../src/routes/admin/editor.ts', import.meta.url), 'utf8');
  const save = route.slice(route.indexOf("if(request.method==='POST')"), route.indexOf("if(request.method==='PUT')"));
  assert.match(save, /UPDATE pages SET published_content_json=[^\x60]*EXISTS \(SELECT 1 FROM editor_revisions WHERE id=\?\)/);
  assert.match(save, /bind\(publishedJson,revId,id,siteId,revId\)/);
});

test('Editor audit entries are conditional on a successfully inserted revision', () => {
  const route = readFileSync(new URL('../../../src/routes/admin/editor.ts', import.meta.url), 'utf8');
  const save = route.slice(route.indexOf("if(request.method==='POST')"), route.indexOf("if(request.method==='PUT')"));
  const rollback = route.slice(route.indexOf("if(request.method==='PUT')"));
  for (const block of [save, rollback]) {
    assert.match(block, /INSERT INTO audit_log[^\x27]*SELECT \?,\?,\?,\?,\?,\? WHERE EXISTS \(SELECT 1 FROM editor_revisions WHERE id=\?\)/);
  }
  assert.match(save, /'page.publish'/);
  assert.match(rollback, /'page.rollback'/);
});

test('Editor failed save retains dirty state and does not mark changes saved', () => {
  const app = readFileSync(new URL('../app.js?v=20261205-studio-tools-v1', import.meta.url), 'utf8');
  const save = app.slice(app.indexOf('async function save('), app.indexOf('async function unpublishPage('));
  const failure = save.slice(save.lastIndexOf('}catch(e){'));
  assert.match(failure, /stateAtStart\.persistence\.saving=false;stateAtStart\.persistence\.error=/);
  const recovery = failure.indexOf("e?.code==='UNSUPPORTED_EDITOR_NODE_TYPE'");
  const dirtyWrite = failure.indexOf('stateAtStart.persistence.dirty=true;');
  assert.ok(recovery >= 0 && dirtyWrite > recovery,
    'only the exact unsupported Publish rejection preserves the already-clean saved draft');
  assert.match(failure.slice(dirtyWrite), /stateAtStart\.persistence\.dirty=true/,
    'other Save and Publish errors must continue to preserve local dirty edits');
  assert.doesNotMatch(failure, /markSaved\(/);
});

test('Editor preserves edits made while a save request is in flight', () => {
  const app = readFileSync(new URL('../app.js?v=20261205-studio-tools-v1', import.meta.url), 'utf8');
  const save = app.slice(app.indexOf('async function save('), app.indexOf('async function unpublishPage('));
  assert.match(save, /const submittedDocument=structuredClone\(stateAtStart\.document\)/);
  assert.match(save, /const submittedJson=JSON\.stringify\(submittedDocument\)/);
  assert.match(save, /const expectedVersion=stateAtStart\.persistence\.lastSavedRevision/);
  assert.match(save, /const unchanged=state===stateAtStart&&renameReady&&!pendingEditorInput\(\)&&JSON\.stringify\(stateAtStart\.document\)===submittedJson/);
  assert.match(save, /if\(unchanged\)\{markSaved\(stateAtStart,version\)\}else\{stateAtStart\.persistence\.saving=false;stateAtStart\.persistence\.dirty=true/);
  assert.match(save, /meta\.revision=version/);
  assert.match(save, /további helyi módosítások még nincsenek mentve/);
});

test('Authored video uses site-scoped poster assets without exposing video upload or changing legacy poster', async () => {
 const {authoredNodeHtml,normalizeContentField,CONTENT_FIELDS}=await import('../core/authored-content.js?v=20261216-safe-svg-v1');
 const state=createEditorState(),root=activePage(state).rootId,id='6b1c2e65-e46e-4764-b234-123456789abc';
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.VIDEO,parentId:root}});
 const videoId=state.selection.primaryId,pageId=state.document.activePageId;
 execute(state,{type:'content.properties.set',payload:{nodeId:videoId,patch:{src:'https://cdn.example.com/clip.mp4',poster:'/images/legacy.jpg',controls:true}}});
 let video=activePage(state).nodes[videoId];
 assert.match(authoredNodeHtml(video),/poster="\/images\/legacy.jpg"/);
 const poster=CONTENT_FIELDS.video.find(f=>f.key==='posterAssetId');
 assert.equal(poster.type,'asset');
 assert.throws(()=>normalizeContentField(poster,'../../wrong'));
 const before=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:videoId,patch:{posterAssetId:'javascript:alert(1)'}}}));
 assert.deepEqual(state.document,before);
 execute(state,{type:'content.properties.set',payload:{nodeId:videoId,patch:{posterAssetId:id}}});
 video=activePage(state).nodes[videoId];
 assert.match(authoredNodeHtml(video,{editor:true}),new RegExp('poster="/api/admin/media\\?id='+id+'"'));
 assert.match(authoredNodeHtml(video),new RegExp('poster="/media/'+id+'"'));
 assert.equal(video.props.poster,'/images/legacy.jpg','legacy URL retained as fallback');
 assert.equal(validatePublishDocument(state.document,pageId),null);
 execute(state,{type:'history.undo'});
 assert.match(authoredNodeHtml(activePage(state).nodes[videoId]),/poster="\/images\/legacy.jpg"/);
 execute(state,{type:'history.redo'});
 assert.match(authoredNodeHtml(activePage(state).nodes[videoId]),new RegExp('poster="/media/'+id+'"'));
 const invalid=structuredClone(state.document);
 invalid.pages[pageId].nodes[videoId].props.posterAssetId='invalid';
 assert.equal(validatePublishDocument(invalid,pageId),'INCOMPLETE_EDITOR_CONTENT');
});

test('new media remains editable as draft and publish requires a safe source and accessible image', () => {
  const state=createEditorState();
  const root=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.IMAGE,parentId:root}});
  const imageId=state.selection.primaryId;
  const publish=()=>validatePublishDocument(state.document,state.document.activePageId);
  assert.equal(publish(),'INVALID_MEDIA_SOURCE');
  execute(state,{type:'element.update',payload:{nodeId:imageId,patch:{props:{src:'/uploads/banner.png'}}}});
  assert.equal(publish(),'IMAGE_ALT_REQUIRED');
  execute(state,{type:'element.update',payload:{nodeId:imageId,patch:{props:{src:'/uploads/banner.png',alt:'Borítókép'}}}});
  assert.equal(publish(),null);
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.VIDEO,parentId:root,props:{src:'javascript:alert(1)'}}});
  const videoId=state.selection.primaryId;
  assert.equal(publish(),'INVALID_MEDIA_SOURCE');
  execute(state,{type:'element.update',payload:{nodeId:videoId,patch:{props:{src:'https://cdn.example.com/intro.mp4'}}}});
  assert.equal(publish(),null);
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.AUDIO,parentId:root,props:{src:'/media/theme.mp3'}}});
  assert.equal(publish(),null);
  assertValidEditorDocument(state.document);
  execute(state,{type:'element.update',payload:{nodeId:imageId,patch:{accessibility:{decorative:true},props:{src:'/uploads/decor.png'}}}});
  assert.equal(publish(),null);
  // Previously saved pages without the new contract are not silently migrated.
  const legacy=structuredClone(state.document);
  const img=legacy.pages[legacy.activePageId].nodes[imageId];
  delete img.metadata.editorContentVersion;
  img.props={};
  assert.equal(validatePublishDocument(legacy,legacy.activePageId),null);
  const publicRenderer=readFileSync(new URL('../../assets/page-renderer.js?v=20261205-studio-tools-v1',import.meta.url),'utf8');
  assert.match(publicRenderer,/visual-video/);
  assert.match(publicRenderer,/visual-audio/);
});

test('structured elements share a versioned content contract, publish guard and undo',()=>{
 for(const type of ['list','table','tabs','accordion','gallery','carousel']){
  const state=createEditorState(),root=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type,parentId:root}});
  const id=state.selection.primaryId,n=activePage(state).nodes[id];
  assert.equal(n.metadata.structuredContentVersion,1);
  assert.deepEqual(n.props.contentModel,createElementContent(type));
  assertValidEditorDocument(state.document);
  const err=validatePublishDocument(state.document,state.document.activePageId);
  assert.equal(err,type==='gallery'?'INVALID_GALLERY_IMAGE':null,type);
  const html=renderElementContent(type,n.props.contentModel,id);
  assert.ok(html.length>20);
  if(type==='gallery'){
   const model={version:1,items:[{src:'/media/safe.png',alt:'Magyar felirat',caption:'Képaláírás'}]};
   execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{...n.props,contentModel:model}}}});
   assert.equal(validatePublishDocument(state.document,state.document.activePageId),null);
   const bad={version:1,items:[{src:'javascript:alert(1)',alt:'Teszt',caption:''}]};
   assert.equal(validateElementContent('gallery',bad),'INVALID_GALLERY_IMAGE');
  }
  execute(state,{type:'history.undo'});
  assertValidEditorDocument(state.document);
 }
});
test('structured gallery/carousel refuse private Editor preview URL on Publish and render',()=>{
 const id='00000000-0000-4000-8000-000000000123';
 const blocked=['/api/admin/media?id='+id,'/api/%61dmin/media?id='+id,
  '/%61pi/admin/media?id='+id,'/public/../api/admin/media?id='+id,'/api/admin','/api/admin/'];
 for(const source of blocked){
  assert.equal(safeMediaUrl(source),source,'authenticated Canvas preview stays readable');
  assert.equal(safePublishedMediaUrl(source),'');
  const g={version:1,items:[{src:source,alt:'Privát',caption:''}]};
  const c={version:1,items:[{src:source,alt:'Privát',label:'Cím',content:'Tartalom'}]};
  assert.equal(validateElementContent('gallery',g),'INVALID_GALLERY_IMAGE');
  assert.equal(validateElementContent('carousel',c),'INVALID_CAROUSEL_IMAGE');
  assert.doesNotMatch(renderElementContent('gallery',g,'g'),/<img[^>]*src=/);
  assert.doesNotMatch(renderElementContent('carousel',c,'c'),/<img[^>]*src=/);
 }
 for(const source of ['/image.png','/media/'+id,'https://cdn.example.test/image.png']){
  assert.equal(safePublishedMediaUrl(source),source);
  const g={version:1,items:[{src:source,alt:'Nyilvános',caption:''}]};
  assert.equal(validateElementContent('gallery',g),null);
  assert.match(renderElementContent('gallery',g,'g2'),/<img src=/);
 }
 const tabs=renderElementContent('tabs',{version:1,items:[{label:'Első',content:'Szöveg'},{label:'Második',content:'Szöveg'}]},'tabs');
 assert.equal((tabs.match(/role="tabpanel"[^>]*tabindex="0"/g)||[]).length,2);
});
test('structured tabs keep accessible control IDs unique when node IDs normalize to the same text',()=>{
 const model={version:1,items:[{label:'Első',content:'Első tartalom'},{label:'Második',content:'Második tartalom'}]};
 const first=renderElementContent('tabs',model,'node/a');
 const second=renderElementContent('tabs',model,'node?a');
 const longFirst=renderElementContent('tabs',model,`node/${'x'.repeat(5000)}a`);
 const longSecond=renderElementContent('tabs',model,`node/${'x'.repeat(5000)}b`);
 const safeBoundary=renderElementContent('tabs',model,'a'.repeat(88));
 const overSafeBoundary=renderElementContent('tabs',model,'a'.repeat(89));
 const firstTab=first.match(/role="tab" id="([^"]+)" aria-controls="([^"]+)"/);
 const secondTab=second.match(/role="tab" id="([^"]+)" aria-controls="([^"]+)"/);
 const longFirstId=longFirst.match(/role="tab" id="([^"]+)"/);
 const longSecondId=longSecond.match(/role="tab" id="([^"]+)"/);
 const boundaryId=safeBoundary.match(/role="tab" id="([^"]+)"/);
 const overBoundaryId=overSafeBoundary.match(/role="tab" id="([^"]+)"/);
 assert.ok(firstTab&&secondTab,'both renderings expose a tab and its controlled panel');
 assert.notEqual(firstTab[1],secondTab[1],'distinct Page Model node IDs must not collapse to one tab ID');
 assert.notEqual(firstTab[2],secondTab[2],'distinct Page Model node IDs must not collapse to one panel ID');
 assert.ok(longFirstId&&longSecondId,'long identifiers still render valid tab controls');
 assert.notEqual(longFirstId[1],longSecondId[1],'the encoded suffix includes characters beyond the readable prefix');
 assert.ok(longFirstId[1].length<=100&&longSecondId[1].length<=100,'encoded DOM identifiers remain bounded for oversized Page Model IDs');
 assert.ok(boundaryId&&overBoundaryId,'IDs on both sides of the safe readable limit still render');
 assert.notEqual(boundaryId[1],overBoundaryId[1],'encoding near the readable limit remains collision resistant');
 assert.ok(boundaryId[1].length<=100&&overBoundaryId[1].length<=100,'IDs at and above the readable limit remain bounded');
 assert.match(first,new RegExp(`id="${firstTab[2]}" aria-labelledby="${firstTab[1]}"`),
  'each tab controls its own panel and the panel points back to that tab');
 assert.match(second,new RegExp(`id="${secondTab[2]}" aria-labelledby="${secondTab[1]}"`),
  'the second tab set keeps its own complete ARIA relationship');
 const fortyItems={version:1,items:Array.from({length:40},(_,index)=>({label:`Fül ${index+1}`,content:`Tartalom ${index+1}`}))};
 for(const nodeId of ['a'.repeat(87),'a'.repeat(88)]){
  const html=renderElementContent('tabs',fortyItems,nodeId);
  const tabs=[...html.matchAll(/<button[^>]*role="tab" id="([^"]+)" aria-controls="([^"]+)"/g)];
  const panels=[...html.matchAll(/<div role="tabpanel" id="([^"]+)" aria-labelledby="([^"]+)"/g)];
  assert.equal(tabs.length,40,'all supported tabs render for boundary identifiers');
  assert.equal(panels.length,40,'all tab panels render for boundary identifiers');
  assert.equal(new Set(tabs.map(([,id])=>id)).size,40,'every tab id remains unique');
  assert.equal(new Set(panels.map(([,id])=>id)).size,40,'every panel id remains unique');
  for(let index=0;index<40;index++){
   assert.ok(tabs[index][1].length<=100,`tab ${index+1} id stays within the documented DOM ID cap`);
   assert.ok(panels[index][1].length<=100,`panel ${index+1} id stays within the documented DOM ID cap`);
   assert.equal(tabs[index][2],panels[index][1],'tab controls its matching panel');
   assert.equal(panels[index][2],tabs[index][1],'panel labels its matching tab');
  }
 }
});

test('shared content DOM ids keep ordinary and normalization-colliding identifiers distinct and bounded',()=>{
 assert.equal(safeContentDomId('node_1'),'safe-node_1');
 const encoded=[safeContentDomId('a/b'),safeContentDomId('a?b'),safeContentDomId(`node/${'x'.repeat(5000)}a`)];
 assert.equal(new Set(encoded).size,encoded.length);
 assert.ok(encoded.every(id=>id.length<=80));
 assert.ok(encoded.every(id=>/^[a-zA-Z0-9_-]+$/.test(id)));
});
test('structured models sanitize content and strictly validate dimensions',()=>{
 assert.equal(safeMediaUrl('javascript:alert(1)'),'');
 assert.equal(safeMediaUrl('//attacker.example/image.png'),'');
 assert.equal(safeMediaUrl('/image.png'),'/image.png');
 assert.equal(safeMediaUrl('https://cdn.example.com/photo.jpg'),'https://cdn.example.com/photo.jpg');
 assert.throws(()=>normalizeElementContent('table',{version:1,rows:[['a','b'],['c']]}));
 assert.equal(validateElementContent('tabs',{version:1,items:[{label:'',content:'content'}]}),'INCOMPLETE_INTERACTIVE_CONTENT');
 assert.equal(validateElementContent('gallery',{version:1,items:[{src:'/photo.jpg',alt:'',caption:''}]}),'GALLERY_ALT_REQUIRED');
 const malicious={version:1,items:[{label:'<script>alert(1)</script>',content:'<img src=x onerror=alert(1)>'}]};
 const html=renderElementContent('tabs',malicious,'abc');
 assert.ok(html.includes('&lt;script&gt;'));
 assert.ok(!html.includes('<script>'));
 assert.ok(html.includes('role="tab"'));
 assert.ok(html.includes('role="tabpanel"'));
 const details=renderElementContent('accordion',{version:1,items:[{label:'FAQ',content:'Details'}]},'faq');
 assert.ok(details.includes('<details'));
 assert.ok(details.includes('<summary'));
 const table=renderElementContent('table',{version:1,rows:[['Header'],['Data']]},'table');
 assert.ok(table.includes('<th scope="col">Header</th>'));
});

test('heading levels and safe external link targets reach the public renderer without script injection',()=>{
 const source=readFileSync(new URL('../../assets/page-renderer.js?v=20261205-studio-tools-v1',import.meta.url),'utf8');
 assert.match(source,/const level=Number.isInteger\(p.level\)/);
 assert.match(source,/target="\_blank" rel="noopener noreferrer"/);
 assert.match(source,/safeRichUrl\(p.url\|\|p.href\)/);
 const state=createEditorState(),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:root}});
 const id=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{text:'Kezdőlap',level:1}}}});
 assert.equal(activePage(state).nodes[id].props.level,1);
 assertValidEditorDocument(state.document);
});

test('copying an anchor regenerates a distinct element URL fragment',()=>{
 const state=createEditorState(),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:root}});
 const id=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{accessibility:{anchorId:'profile',ariaLabel:'Profil szakasz'}}}});
 execute(state,{type:'element.duplicate',payload:{nodeId:id}});
 const clone=activePage(state).nodes[state.selection.primaryId];
 assert.equal(clone.accessibility.anchorId,'profile-copy');
 assert.equal(clone.accessibility.ariaLabel,'Profil szakasz');
 assert.equal(validatePublishDocument(state.document,state.document.activePageId),null);
 const broken=structuredClone(state.document);
 broken.pages[broken.activePageId].nodes[clone.id].accessibility.anchorId='profile';
 assert.equal(validatePublishDocument(broken,broken.activePageId),'DUPLICATE_ELEMENT_ANCHOR');
 const renderer=readFileSync(new URL('../../assets/page-renderer.js?v=20261205-studio-tools-v1',import.meta.url),'utf8');
 assert.match(renderer,/aria-label/);
 // Legacy fragment attributes now resolve through the same canonical helper
 // as the Canvas and authored public nodes, rather than duplicate injections.
 assert.match(renderer,/contentAttributes\(node\)/);
 assert.doesNotMatch(renderer,/accessibility\?\.anchorId/);
});

test('carousel content validates optional media and accessible slide labels',()=>{
 const model=createElementContent('carousel');
 assert.equal(validateElementContent('carousel',model),null);
 model.items[0].src='/slides/screen.png';
 assert.equal(validateElementContent('carousel',model),'CAROUSEL_ALT_REQUIRED');
 model.items[0].alt='A stream képernyőképe';
 assert.equal(validateElementContent('carousel',model),null);
 const html=renderElementContent('carousel',model,'carousel-demo');
 assert.match(html,/aria-roledescription="carousel"/);
 assert.match(html,/aria-roledescription="dia"/);
 assert.match(html,/visual-carousel-next/);
});

test('hover/focus appearance writes into canonical node states and is undoable',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.BUTTON}});
 const id=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{states:{hover:{backgroundColor:'#123456',color:'#ffffff'},focus:{outlineColor:'#00ff00'}}}}});
 assert.equal(activePage(state).nodes[id].states.hover.backgroundColor,'#123456');
 assert.equal(validatePublishDocument(state.document,state.document.activePageId),null);
 execute(state,{type:'history.undo'});
 assert.equal(activePage(state).nodes[id].states.hover,undefined);
 const pub=readFileSync(new URL('../../assets/page-renderer.js?v=20261205-studio-tools-v1',import.meta.url),'utf8');
 assert.match(pub,/visual-hover-bg/);
 assert.match(pub,/visual-focus-outline/);
});

test('atomic multi-selection appearance can be reverted with one undo and rejects locked nodes',()=>{
 const state=createEditorState(),root=activePage(state).rootId;
 for(let i=0;i<2;i++)execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:root}});
 const ids=[...activePage(state).nodes[root].children];
 const actions=ids.map(nodeId=>({type:'responsive.set',payload:{nodeId,device:'desktop',patch:{backgroundColor:'#112233',fontSize:'18px'}}}));
 executeBatch(state,actions,{label:'Közös megjelenés'});
 assert.deepEqual(ids.map(id=>activePage(state).nodes[id].responsive.desktop.backgroundColor),['#112233','#112233']);
 execute(state,{type:'history.undo'});
 assert.deepEqual(ids.map(id=>activePage(state).nodes[id].responsive.desktop.backgroundColor),[undefined,undefined]);
 execute(state,{type:'element.lock.set',payload:{nodeId:ids[1],locked:true}});
 const snapshot=structuredClone(state.document);
 assert.throws(()=>executeBatch(state,actions,{label:'Közös megjelenés'}));
 assert.deepEqual(state.document,snapshot);
});

test('badge, quote and icon use real defaults, safe publish validation and undo',()=>{
 const state=createEditorState(),root=activePage(state).rootId;
 for(const type of ['badge','quote','icon']){
  execute(state,{type:'element.add',payload:{type,parentId:root}});
  const n=activePage(state).nodes[state.selection.primaryId];
  assert.equal(n.metadata.basicContentVersion,1);
  assert.equal(validatePublishDocument(state.document,state.document.activePageId),null);
 }
 const nodes=Object.values(activePage(state).nodes);
 const quote=nodes.find(n=>n.type==='quote'),badge=nodes.find(n=>n.type==='badge'),icon=nodes.find(n=>n.type==='icon');
 assert.ok(quote.props.text.trim()&&badge.props.text.trim());
 assert.equal(iconById(icon.props.icon).glyph,'★');
 assert.equal(ICON_CHOICES.length,24,'the searchable categorized catalog has the 24 reviewed built-in choices');
 execute(state,{type:'element.update',payload:{nodeId:icon.id,patch:{props:{icon:'<script>'}}}});
 assert.equal(validatePublishDocument(state.document,state.document.activePageId),'INVALID_ICON_TYPE');
 execute(state,{type:'history.undo'});
 assert.equal(isSupportedIcon(activePage(state).nodes[icon.id].props.icon),true);
 execute(state,{type:'element.update',payload:{nodeId:quote.id,patch:{props:{text:''}}}});
 assert.equal(validatePublishDocument(state.document,state.document.activePageId),'EMPTY_BASIC_CONTENT');
 const source=readFileSync(new URL('../../assets/page-renderer.js?v=20261205-studio-tools-v1',import.meta.url),'utf8');
 assert.match(source,/visual-badge/);
 assert.match(source,/visual-quote/);
 assert.match(source,/iconById/);
});

test('root appearance opts in only after an explicit edit and supports Undo/Redo without affecting child styles', () => {
  const state=createEditorState(),pageId=state.document.activePageId;
  const page=activePage(state),rootId=page.rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,props:{text:'Tartalom'}}});
  const child=state.selection.primaryId;
  assert.equal(page.nodes[rootId].metadata.rootStyleVersion,undefined,'unchanged pages retain legacy canvas');
  execute(state,{type:'responsive.set',payload:{nodeId:rootId,device:'desktop',patch:{backgroundColor:'#112233',padding:'24px',color:'#ffffff'}}});
  assert.equal(page.nodes[rootId].metadata.rootStyleVersion,1);
  assert.equal(page.nodes[rootId].responsive.desktop.padding,'24px');
  assert.equal(page.nodes[child].responsive.desktop.backgroundColor,undefined,'root edit does not alter child');
  execute(state,{type:'responsive.set',payload:{nodeId:rootId,device:'mobile',patch:{backgroundColor:'#abcdef'}}});
  assert.equal(page.nodes[rootId].responsive.mobile.backgroundColor,'#abcdef');
  execute(state,{type:'history.undo'});
  assert.equal(activePage(state).nodes[rootId].responsive.mobile.backgroundColor,undefined);
  execute(state,{type:'history.redo'});
  assert.equal(activePage(state).nodes[rootId].responsive.mobile.backgroundColor,'#abcdef');
  assert.equal(validatePublishDocument(state.document,pageId),null);
  const old=createDocument();
  old.pages[old.activePageId].nodes[old.pages[old.activePageId].rootId].style.backgroundColor='#f00';
  assert.equal(old.pages[old.activePageId].nodes[old.pages[old.activePageId].rootId].metadata.rootStyleVersion,undefined);
});

test('new divider and spacer keep their canonical visual contract without changing legacy pages', () => {
 const state=createEditorState(),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.DIVIDER,parentId:root}});
 const dividerId=state.selection.primaryId,divider=activePage(state).nodes[dividerId];
 assert.equal(divider.metadata.decorativeVersion,1);
 assert.deepEqual(divider.props.decoration,{version:1,thickness:2,color:'#94a3b8',lineStyle:'solid'});
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SPACER,parentId:root}});
 const spacerId=state.selection.primaryId,spacer=activePage(state).nodes[spacerId];
 assert.equal(spacer.metadata.spacerVersion,1);
 assert.equal(spacer.style.height,'64px');
 execute(state,{type:'responsive.set',payload:{nodeId:spacerId,device:'mobile',patch:{height:'40px'}}});
 assert.equal(spacer.responsive.mobile.height,'40px');
 execute(state,{type:'history.undo'});
 assert.equal(activePage(state).nodes[spacerId].responsive.mobile.height,undefined);
 execute(state,{type:'history.redo'});
 assert.equal(activePage(state).nodes[spacerId].responsive.mobile.height,'40px');
 const pageId=state.document.activePageId;
 assert.equal(validatePublishDocument(state.document,pageId),null);
 const invalid=structuredClone(state.document);
 invalid.pages[pageId].nodes[dividerId].props.decoration={version:1,thickness:500,color:'#abc',lineStyle:'solid'};
 assert.equal(validatePublishDocument(invalid,pageId),'INVALID_DIVIDER_CONFIG');
 const legacy=structuredClone(state.document);
 delete legacy.pages[pageId].nodes[dividerId].metadata.decorativeVersion;
 legacy.pages[pageId].nodes[dividerId].props.decoration={version:1,thickness:500,color:'bogus',lineStyle:'none'};
 assert.equal(validatePublishDocument(legacy,pageId),null,'old content is unchanged until opt-in');
 assertValidEditorDocument(state.document);
});

test('Card content model preserves nested elements and rejects unsafe links on Publish', () => {
 const state=createEditorState(),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.CARD,parentId:root}});
 const cardId=state.selection.primaryId,card=activePage(state).nodes[cardId];
 assert.equal(card.metadata.cardContentVersion,1);
 assert.equal(card.props.cardContent.title,'Új kártya');
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:cardId,props:{text:'Egyedi belső tartalom'}}});
 const childId=state.selection.primaryId;
 assert.ok(activePage(state).nodes[cardId].children.includes(childId),'Card remains a real container');
 const pageId=state.document.activePageId;
 assert.equal(validatePublishDocument(state.document,pageId),null);
 execute(state,{type:'element.update',payload:{nodeId:cardId,patch:{props:{cardContent:{
  version:1,title:'Kreatív kártya',description:'Bemutatkozó kártya',variant:'glass',
  imageSrc:'/images/hero.jpg',imageAlt:'Fénykép',actionLabel:'Részletek',actionHref:'/p/about',newWindow:false
 }}}}});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 const invalid=structuredClone(state.document);
 invalid.pages[pageId].nodes[cardId].props.cardContent.actionHref='javascript:alert(1)';
 assert.equal(validatePublishDocument(invalid,pageId),'INVALID_CARD_CONTENT');
 invalid.pages[pageId].nodes[cardId].props.cardContent.actionHref='/p/about';
 invalid.pages[pageId].nodes[cardId].props.cardContent.imageAlt='';
 assert.equal(validatePublishDocument(invalid,pageId),'INVALID_CARD_CONTENT');
 const legacy=structuredClone(state.document);
 const oldCard=legacy.pages[pageId].nodes[cardId];
 delete oldCard.metadata.cardContentVersion;
 oldCard.props.cardContent={bad:'old'};
 assert.equal(validatePublishDocument(legacy,pageId),null,'old card appearance is not migrated automatically');
 assertValidEditorDocument(state.document);
});

test('Card shared Media IDs preserve legacy URLs and reject malformed unpublished IDs', async () => {
 const {normalizeCardContent,defaultCardContent,cardImageSrc,cardActionValidationError}=await import('../core/card-content.js');
 const id='11111111-2222-4333-8444-555555555555';
 const original={...defaultCardContent(),imageSrc:'/images/legacy.jpg',imageAlt:'Kártya fénykép'};
 assert.equal(normalizeCardContent(original).imageAssetId,'','legacy URL cards need no migration');
 assert.equal(cardImageSrc(original),'/images/legacy.jpg');
 const privatePreview={...original,imageSrc:'/api/admin/media?id='+id};
 assert.equal(cardImageSrc(privatePreview),'','a private editor preview is not a public Card image URL');
 assert.throws(()=>normalizeCardContent(privatePreview),'the Card editor must reject private media preview URLs');
 assert.equal(cardImageSrc({...original,imageSrc:'/api/admin/media/../media?id='+id}),'','normalized private API paths remain private');
 for(const encoded of ['/api/%61dmin/media?id='+id,'/%61pi/admin/media?id='+id,'/api/admin%2fmedia?id='+id]){
  assert.equal(cardImageSrc({...original,imageSrc:encoded}),'','encoded private API paths are not public Card images');
  assert.throws(()=>normalizeCardContent({...original,imageSrc:encoded}),'the editor rejects encoded private media paths');
 }
 assert.equal(cardImageSrc({...original,imageSrc:'/media/'+id}),'/media/'+id,'the public media route remains available');
 const insecure={...original,imageSrc:'http://images.example.test/cover.jpg'};
 assert.equal(cardImageSrc(insecure),'','Card images follow the editor HTTPS-or-local media contract');
 assert.throws(()=>normalizeCardContent(insecure),'an insecure Card image cannot enter an authored document');
 assert.equal(cardImageSrc({...original,imageSrc:'https://images.example.test/cover.jpg'}),'https://images.example.test/cover.jpg');
 assert.equal(normalizeCardContent({...original,actionLabel:'Open',actionHref:'http://example.test/page'}).actionHref,'http://example.test/page','the Card action URL retains its independent link policy');
 assert.throws(()=>normalizeCardContent({...original,actionLabel:'Open',actionHref:{toString:null}}),/Érvénytelen kártyagomb-tartalom/,'malformed persisted Card CTA objects are rejected without coercion');
 assert.match(cardActionValidationError({...original,actionLabel:'Open',actionHref:''}),/együtt add meg/,'the Inspector can expose recovery for an incomplete CTA pair');
 assert.match(cardActionValidationError({...original,actionLabel:'Open',actionHref:'javascript:alert(1)'}),/Érvénytelen kártyagomb-hivatkozás/,'unsafe persisted CTA URLs expose the same explicit recovery');
 assert.match(cardActionValidationError({...original,actionLabel:'Open',actionHref:'/p/about',newWindow:'false'}),/Érvénytelen újablak-beállítás/,'malformed CTA target flags expose the same explicit recovery');
 assert.equal(cardActionValidationError({...original,actionLabel:'Open',actionHref:'/p/about',newWindow:false}),'','a valid authored CTA does not show recovery');
 const selected={...original,imageAssetId:id};
 assert.equal(cardImageSrc(selected,{editor:true}),'/api/admin/media?id='+id);
 assert.equal(cardImageSrc(selected),'/media/'+id);
 assert.equal(normalizeCardContent(selected).imageAssetId,id);
 const malformed={...original,imageAssetId:'00000000-0000-0000-0000-000000000000'};
 assert.equal(cardImageSrc(malformed),'/images/legacy.jpg','an invalid imported ID cannot hide the visible URL fallback');
 assert.throws(()=>normalizeCardContent(malformed),'the editor must reject the same malformed ID');
 assert.throws(()=>normalizeCardContent({...selected,imageAssetId:'javascript:alert(1)'}));
 assert.throws(()=>normalizeCardContent({...selected,imageAlt:''}));
 const state=createEditorState(),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.CARD,parentId:root}});
 const cardId=state.selection.primaryId,pageId=state.document.activePageId;
 execute(state,{type:'element.update',payload:{nodeId:cardId,patch:{props:{cardContent:selected}}}});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 execute(state,{type:'history.undo'});
 assert.equal(activePage(state).nodes[cardId].props.cardContent.imageAssetId,'');
 execute(state,{type:'history.redo'});
 assert.equal(activePage(state).nodes[cardId].props.cardContent.imageAssetId,id);
 const invalid=structuredClone(state.document);invalid.pages[pageId].nodes[cardId].props.cardContent.imageAssetId='not-a-uuid';
 assert.equal(validatePublishDocument(invalid,pageId),'INVALID_CARD_CONTENT');
});

test('Countdown deadline is stable, editable and blocked at Publish if incomplete',async()=>{
 const {remainingText,remainingParts,normalizeCountdownContent,defaultCountdownContent,renderCountdownContent}=await import('../core/countdown-content.js');
 const state=createEditorState(),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.COUNTDOWN,parentId:root}});
 const id=state.selection.primaryId,pageId=state.document.activePageId;
 const node=activePage(state).nodes[id];
 assert.equal(node.metadata.countdownVersion,1);
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_COUNTDOWN_CONTENT');
 assert.equal(remainingParts('',0),null);
 const target='2026-12-25T20:00:00.000Z';
 assert.deepEqual(remainingParts(target,Date.parse('2026-12-24T18:29:30Z')),{expired:false,days:1,hours:1,minutes:30,seconds:30});
 assert.match(remainingText(target,Date.parse('2026-12-24T18:29:30Z')),/1 nap · 01 óra · 30 perc · 30 mp/);
 assert.equal(remainingText(target,Date.parse(target)+1,true,'Vége'),'Vége');
 const valid={...defaultCountdownContent(),targetISO:target,title:'Élő adás',finishText:'Már élőben!'};
 assert.deepEqual(normalizeCountdownContent(valid),valid);
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{countdown:valid}}}});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 execute(state,{type:'history.undo'});
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_COUNTDOWN_CONTENT');
 execute(state,{type:'history.redo'});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 assert.throws(()=>normalizeCountdownContent({...valid,targetISO:'2026-12-25T20:00:00'}));
 assert.throws(()=>normalizeCountdownContent({...valid,targetISO:'javascript:alert(1)'}));
 const broken=structuredClone(state.document);
 broken.pages[pageId].nodes[id].props.countdown.targetISO='bad date';
 assert.equal(validatePublishDocument(broken,pageId),'INVALID_COUNTDOWN_CONTENT');
 const malformed=structuredClone(state.document);
 malformed.pages[pageId].nodes[id].props.countdown={...valid,title:{toString:null},finishText:{toString:null}};
 assert.equal(validatePublishDocument(malformed,pageId),'INVALID_COUNTDOWN_CONTENT','malformed authored text remains blocked from Publish');
 assert.doesNotThrow(()=>renderCountdownContent(malformed.pages[pageId].nodes[id].props.countdown),'the public renderer must remain available for a previously published malformed Countdown');
 const safeHtml=renderCountdownContent(malformed.pages[pageId].nodes[id].props.countdown);
 assert.match(safeHtml,/<strong class="visual-countdown-heading">Visszaszámláló<\/strong>/);
 assert.match(safeHtml,/data-countdown-finish="Az esemény elkezdődött\."/);
 const legacy=structuredClone(state.document);
 delete legacy.pages[pageId].nodes[id].metadata.countdownVersion;
 legacy.pages[pageId].nodes[id].props.countdown={bad:'old'};
 assert.equal(validatePublishDocument(legacy,pageId),null);
 assertValidEditorDocument(state.document);
});

test('Social Links: typed platforms, safe URLs, empty draft, accessible output, Undo/Redo and legacy isolation',async()=>{
 const {defaultSocialLinks,defaultSocialEntry,normalizeSocialLinks,socialLinkUrl,renderSocialLinksHtml}=await import('../core/social-links.js');
 assert.equal(socialLinkUrl('https://twitch.tv/example','twitch'),'https://twitch.tv/example');
 assert.equal(socialLinkUrl('/p/about','website'),'/p/about');
 assert.equal(socialLinkUrl('#contact','website'),'#contact');
 assert.equal(socialLinkUrl('mailto:hello@example.com','email'),'mailto:hello@example.com');
 for(const malicious of ['javascript:alert(1)','data:text/html,hello','http://unsafe.example','//evil.example','https://user:secret@example.com','https://site.example/\nscript','https://site.example\\@evil.com']){
  assert.equal(socialLinkUrl(malicious,'website'),'','Unsafe social link accepted: '+malicious);
 }
 assert.equal(socialLinkUrl('/internal','twitch'),'','platform-specific links require HTTPS');
 const state=createEditorState(),root=activePage(state).rootId,pageId=state.document.activePageId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.SOCIAL,parentId:root}});
 const id=state.selection.primaryId,node=activePage(state).nodes[id];
 assert.equal(node.metadata.socialLinksVersion,1);
 assert.deepEqual(node.props.socialLinks,defaultSocialLinks());
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_SOCIAL_LINKS','incomplete draft cannot be published');
 const entries=[
  {...defaultSocialEntry('twitch','link1'),label:'Nézd a <streamet>',href:'https://twitch.tv/example'},
  {...defaultSocialEntry('website','link2'),label:'Részletek',href:'/p/about',newWindow:false},
  {...defaultSocialEntry('email','link3'),label:'Írj nekem',href:'mailto:hello@example.com',newWindow:false}
 ];
 const valid={version:1,variant:'cards',layout:'grid',showIcons:true,items:entries};
 assert.deepEqual(normalizeSocialLinks(valid),valid);
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{...node.props,socialLinks:valid}}}});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 const markup=renderSocialLinksHtml(valid);
 assert.match(markup,/visual-social-cards/);
 assert.match(markup,/visual-social-grid/);
 assert.match(markup,/aria-label="Közösségi elérhetőségek"/);
 assert.ok(!markup.includes('<streamet>'),'HTML injection in link label');
 assert.match(markup,/&lt;streamet&gt;/);
 assert.match(markup,/rel="noopener noreferrer"/);
 assert.match(markup,/href="mailto:hello@example.com"/);
 assert.equal((markup.match(/<li class="visual-social-item">/g)||[]).length,3);
 const draft={...valid,items:[{...entries[0],href:'javascript:alert(1)'}]};
 const invalidOutput=renderSocialLinksHtml(draft);
 assert.ok(!invalidOutput.includes('href="javascript:'));
 assert.match(invalidOutput,/aria-disabled="true"/);
 const fail=structuredClone(state.document);
 fail.pages[pageId].nodes[id].props.socialLinks=draft;
 assert.equal(validatePublishDocument(fail,pageId),'INVALID_SOCIAL_LINKS');
 fail.pages[pageId].nodes[id].props.socialLinks={...valid,items:[entries[0],{...entries[0]}]};
 assert.equal(validatePublishDocument(fail,pageId),'INVALID_SOCIAL_LINKS','duplicate entry id is blocked');
 execute(state,{type:'history.undo'});
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_SOCIAL_LINKS');
 execute(state,{type:'history.redo'});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 const legacy=structuredClone(state.document);
 delete legacy.pages[pageId].nodes[id].metadata.socialLinksVersion;
 legacy.pages[pageId].nodes[id].props.socialLinks={version:9};
 assert.equal(validatePublishDocument(legacy,pageId),null,'older published Social widgets are not migrated');
 assertValidEditorDocument(state.document);
});

test('Creator Embed: allowlisted platform URLs, privacy URL, Twitch parent, XSS and Publish contract',async()=>{
 const {parseEmbedSource,normalizeEmbedContent,defaultEmbedContent,buildEmbedUrl,renderEmbedHtml}=await import('../core/creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1');
 const testId='M7lc1UVf-VE';
 for(const source of [testId,'https://youtu.be/'+testId,'https://www.youtube.com/watch?v='+testId,
  'https://www.youtube.com/shorts/'+testId,'https://www.youtube.com/embed/'+testId]){
  assert.deepEqual(parseEmbedSource('youtube',source),{provider:'youtube',id:testId,hash:''});
 }
 for(const bad of ['javascript:alert(1)','http://youtube.com/watch?v='+testId,'https://youtube.com.evil.example/watch?v='+testId,
  'https://user:pass@youtube.com/watch?v='+testId,'https://youtu.be/invalid','https://vimeo.com/123']){
  assert.throws(()=>parseEmbedSource('youtube',bad),'untrusted video source accepted: '+bad);
 }
 assert.deepEqual(parseEmbedSource('twitch-live','https://www.twitch.tv/sanci9517'),{provider:'twitch-live',id:'sanci9517',hash:''});
 assert.deepEqual(parseEmbedSource('twitch-vod','https://www.twitch.tv/videos/12345'),{provider:'twitch-vod',id:'12345',hash:''});
 assert.deepEqual(parseEmbedSource('vimeo','https://player.vimeo.com/video/12345?h=abcdef1234'),{provider:'vimeo',id:'12345',hash:'abcdef1234'});
 assert.deepEqual(parseEmbedSource('tiktok','https://m.tiktok.com/@creator/video/123456789012345678901234?lang=en'),{provider:'tiktok',id:'123456789012345678901234',hash:''});
 assert.deepEqual(parseEmbedSource('tiktok','1234567890123456789'),{provider:'tiktok',id:'1234567890123456789',hash:''});
 assert.throws(()=>parseEmbedSource('tiktok','https://www.tiktok.com:4443/@creator/video/12345'));
 assert.throws(()=>parseEmbedSource('tiktok','https://www.tiktok.com.evil.example/@creator/video/12345'));
 assert.equal(buildEmbedUrl({provider:'youtube',source:testId}),'https://www.youtube-nocookie.com/embed/'+testId+'?rel=0');
 assert.equal(buildEmbedUrl({provider:'twitch-live',source:'sanci9517'},'creator.example.com'),'https://player.twitch.tv/?channel=sanci9517&parent=creator.example.com&autoplay=false');
 assert.equal(buildEmbedUrl({provider:'twitch-vod',source:'12345'},'creator.example.com'),'https://player.twitch.tv/?video=v12345&parent=creator.example.com&autoplay=false');
 assert.equal(buildEmbedUrl({provider:'twitch-live',source:'sanci9517'},''),'','Twitch requires a verified hostname');
 assert.equal(buildEmbedUrl({provider:'vimeo',source:'https://player.vimeo.com/video/12345?h=abcdef1234'}),
  'https://player.vimeo.com/video/12345?h=abcdef1234&dnt=1');
 assert.equal(buildEmbedUrl({provider:'tiktok',source:'https://www.tiktok.com/@creator/video/12345?tracking=ignored'}),
  'https://www.tiktok.com/player/v1/12345?autoplay=0');
 const state=createEditorState(),root=activePage(state).rootId,pageId=state.document.activePageId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.EMBED,parentId:root}});
 const id=state.selection.primaryId,node=activePage(state).nodes[id];
 assert.equal(node.metadata.embedContentVersion,1);
 assert.deepEqual(node.props.embedContent,defaultEmbedContent());
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_EMBED_CONTENT');
 const valid={...defaultEmbedContent(),source:'https://youtu.be/'+testId,title:'Egyedi <script>alert(1)</script>',ratio:'classic',clickToLoad:true};
 assert.deepEqual(normalizeEmbedContent(valid),valid);
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{embedContent:valid}}}});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 const html=renderEmbedHtml(valid);
 assert.ok(!html.includes('<iframe'),'third-party content loads only after consent');
 assert.ok(!html.includes('<script>'));
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/data-embed-click="true"/);
 const tracking=renderEmbedHtml({...valid,source:'https://www.youtube.com/watch?v='+testId+'&tracking_secret=do-not-publish'});
 assert.ok(tracking.includes(`data-embed-source="${testId}"`));
 assert.doesNotMatch(tracking,/tracking_secret|do-not-publish|youtube\.com\/watch/,'public embed markup contains only the validated video ID');
 const vimeo=renderEmbedHtml({...valid,provider:'vimeo',source:'https://player.vimeo.com/video/12345?h=abcdef1234&tracking_secret=do-not-publish'});
 assert.match(vimeo,/data-embed-source="https:\/\/player\.vimeo\.com\/video\/12345\?h=abcdef1234"/);
 assert.doesNotMatch(vimeo,/tracking_secret|do-not-publish/,'Vimeo keeps only the playback hash');
 assert.ok(!renderEmbedHtml({...valid,source:'javascript:alert(1)'}).includes('data-embed-source='));
 execute(state,{type:'history.undo'});
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_EMBED_CONTENT');
 execute(state,{type:'history.redo'});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 const unsafe=structuredClone(state.document);
 unsafe.pages[pageId].nodes[id].props.embedContent.source='https://evil.example/malware';
 assert.equal(validatePublishDocument(unsafe,pageId),'INVALID_EMBED_CONTENT');
 const legacy=structuredClone(state.document);
 delete legacy.pages[pageId].nodes[id].metadata.embedContentVersion;
 legacy.pages[pageId].nodes[id].props.embedContent={version:9};
 assert.equal(validatePublishDocument(legacy,pageId),null,'legacy Embed nodes retain their previous behavior');
 assertValidEditorDocument(state.document);
});

test('Code snippet model keeps source inert and copyable, validates size and preserves Undo/legacy',async()=>{
 const {defaultCodeSnippet,normalizeCodeSnippet,renderCodeSnippet}=await import('../core/code-snippet.js');
 const state=createEditorState(),root=activePage(state).rootId,pageId=state.document.activePageId;
 execute(state,{type:'element.add',payload:{type:NODE_TYPES.CODE,parentId:root}});
 const id=state.selection.primaryId,node=activePage(state).nodes[id];
 assert.equal(node.metadata.codeSnippetVersion,1);
 assert.deepEqual(node.props.codeSnippet,defaultCodeSnippet());
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_CODE_SNIPPET');
 const code='console.log("<script>alert(1)</script>");\nconst message = "Hello!";';
 const cfg={version:1,title:'Példa <img src=x onerror=alert(1)>',language:'javascript',code,theme:'light',showLineNumbers:true,wrapLines:true};
 assert.deepEqual(normalizeCodeSnippet(cfg),cfg);
 const html=renderCodeSnippet(cfg);
 assert.ok(!html.includes('<script>'),'source must not become executable HTML');
 assert.ok(!html.includes('<img '),'title must be escaped');
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/&lt;img/);
 assert.match(html,/visual-code-numbered/);
 assert.match(html,/visual-code-wrap/);
 assert.match(html,/data-line="2"/);
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{codeSnippet:cfg}}}});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 execute(state,{type:'history.undo'});
 assert.equal(validatePublishDocument(state.document,pageId),'INVALID_CODE_SNIPPET');
 execute(state,{type:'history.redo'});
 assert.equal(validatePublishDocument(state.document,pageId),null);
 assert.throws(()=>normalizeCodeSnippet({...cfg,language:'execute-javascript'}));
 assert.throws(()=>normalizeCodeSnippet({...cfg,code:' '.repeat(12)}));
 assert.throws(()=>normalizeCodeSnippet({...cfg,code:'x\n'.repeat(501)}));
 assert.throws(()=>normalizeCodeSnippet({...cfg,code:'x'.repeat(40001)}));
 const unsafe=structuredClone(state.document);
 unsafe.pages[pageId].nodes[id].props.codeSnippet.code='';
 assert.equal(validatePublishDocument(unsafe,pageId),'INVALID_CODE_SNIPPET');
 const legacy=structuredClone(state.document);
 delete legacy.pages[pageId].nodes[id].metadata.codeSnippetVersion;
 legacy.pages[pageId].nodes[id].props.codeSnippet={version:99};
 assert.equal(validatePublishDocument(legacy,pageId),null,'legacy Code does not get an implicit schema migration');
 assertValidEditorDocument(state.document);
});

test('Countdown rejects impossible authored calendar dates before UTC normalization',async()=>{
 const {normalizeCountdownContent,defaultCountdownContent}=await import('../core/countdown-content.js');
 const base=defaultCountdownContent();
 for(const targetISO of ['2030-02-29T12:00:00Z','2030-02-30T12:00:00Z','2030-02-31T12:00:00+02:00','2030-04-31T12:00:00Z','2100-02-29T12:00:00Z','2030-12-31T24:00:00Z','2030-01-00T12:00:00Z','2030-13-01T12:00:00Z','2030-01-01T12:60:00Z','2030-01-01T12:00:60Z','2030-01-01T12:00:00+24:00','2030-01-01T12:00:00+01:60']){
  assert.throws(()=>normalizeCountdownContent({...base,targetISO}),/Érvénytelen eseményidőpont/,targetISO);
 }
});
test('Countdown preserves valid leap days, sub-second precision and offset boundary semantics',async()=>{
 const {normalizeCountdownContent,defaultCountdownContent}=await import('../core/countdown-content.js');
 for(const [targetISO,expected] of [
  ['2000-02-29T12:00:00Z','2000-02-29T12:00:00.000Z'],
  ['2032-02-29T00:30:42.123+01:00','2032-02-28T23:30:42.123Z'],
  ['2030-01-01T00:30:00+02:00','2029-12-31T22:30:00.000Z'],
  ['2030-12-31T23:30:00-02:30','2031-01-01T02:00:00.000Z'],
  ['1999-12-31T23:30:00-01:00','2000-01-01T00:30:00.000Z'],
  ['2101-01-01T00:30:00+01:00','2100-12-31T23:30:00.000Z'],
  ['2030-12-31T20:30:00.007Z','2030-12-31T20:30:00.007Z']]){
  const input=Object.freeze({...defaultCountdownContent(),targetISO});
  assert.equal(normalizeCountdownContent(input).targetISO,expected);
  assert.equal(input.targetISO,targetISO,'normalization cannot mutate the original draft');
 }
});

test('Explicit plain-text paste ignores HTML, preserves literal tabs/newlines and never auto-imports a table',()=>{
 const text='Name\tValue\r\n"Quote"\t<script>literal</script>\r\n';
 const doc=importRichTextClipboard({html:'<table><tr><td>unsafe</td></tr></table><script>alert(1)</script>',text,plainText:true});
 assert.deepEqual(doc.blocks.map(block=>block.type),['paragraph','paragraph','paragraph']);
 assert.deepEqual(doc.blocks.map(block=>block.children),[
  [{type:'text',text:'Name\tValue',marks:[]}],
  [{type:'text',text:'"Quote"\t<script>literal</script>',marks:[]}],
  [{type:'text',text:'',marks:[]}]
 ]);
 assert.doesNotThrow(()=>normalizeRichText(doc));
 assert.equal(importRichTextClipboard({text:'A\tB'}).blocks[0].type,'table','ordinary safe TSV import remains unchanged');
 assert.throws(()=>importRichTextClipboard({html:'<p>HTML only</p>',text:'',plainText:true}),/nincs beilleszthető egyszerű szöveg/);
 assert.throws(()=>importRichTextClipboard({text:'x'.repeat(250001),plainText:true}),/250 kB/);
 assert.throws(()=>importRichTextClipboard({text:'x\n'.repeat(5000),plainText:true}),/5000/);
 assert.deepEqual(importRichTextClipboard({html:'x'.repeat(250001),text:'Safe text',plainText:true}).blocks[0].children,[{type:'text',text:'Safe text',marks:[]}],
  'ignored HTML is not parsed or used despite its length');
});

test('Plain paste choice is one-shot, surface-local, keyboard-bounded and never consumes ordinary paste intent',()=>{
 let time=100;
 const mode=createRichTextPasteMode({now:()=>time}),other=createRichTextPasteMode({now:()=>time});
 const ctrlShift={key:'V',ctrlKey:true,shiftKey:true};
 assert.equal(mode.handleKeydown(ctrlShift),true);
 assert.equal(other.consume(),false);
 assert.equal(mode.consume(),true);assert.equal(mode.consume(),false);
 assert.equal(mode.handleKeydown({key:'v',metaKey:true,shiftKey:true}),true);
 mode.handleKeydown({key:'Shift'});assert.equal(mode.consume(),true);
 mode.handleKeydown(ctrlShift);time+=2001;assert.equal(mode.consume(),false);
 mode.handleKeydown(ctrlShift);mode.handleKeydown({key:'v',ctrlKey:true});assert.equal(mode.consume(),false);
 mode.handleKeydown(ctrlShift);mode.clearShortcut();assert.equal(mode.consume(),false);
 assert.equal(mode.handleKeydown({...ctrlShift,altKey:true}),false);
 assert.equal(mode.handleKeydown({...ctrlShift,isComposing:true}),false);
 assert.equal(mode.consume(),false);
 mode.setNextPlain(true);mode.clearShortcut();time+=10000;
 assert.equal(mode.consume(),true,'explicit touch choice survives moving focus to the edit surface');
 assert.equal(mode.consume(),false);
 mode.setNextPlain(true);mode.setNextPlain(false);assert.equal(mode.consume(),false);
});

test('stable route catalog uses one exact own Editor context and complete list without writes',async()=>{
 const {readStablePageRouteCatalog,PageRouteCatalogError}=await import('../core/page-reference-usages.js');
 const make=(id,slug,site='site-a')=>{const doc=createDocument(createPage({id,name:slug,slug}));doc.siteId=site;return doc};
 const own=make('own-a','one'),other=make('own-b','two'),editor={},scope={ownerUserId:'owner-a',siteId:'site-a',pageId:'own-a'};
 const rows=[{id:'own-a',slug:'one',title:'One',revision:1,lifecycleToken:'a',listLifecycleToken:'x'},{id:'own-b',slug:'two',title:'Two',revision:2,lifecycleToken:'b',listLifecycleToken:'x'}];let active=own,catalog=rows,contextScope=scope,activeEditor=editor,activeVersion=1,otherVersion=2,refresh=async()=>{},fetchOther=async()=>other,calls=[];
 const run=()=>readStablePageRouteCatalog({getContext:()=>({editor:activeEditor,pageId:active.activePageId,document:active,scope:contextScope,savedRevision:activeVersion}),refreshCatalog:()=>refresh(),getCatalog:()=>catalog,fetchDocument:async id=>{calls.push(id);return {document:await fetchOther(id),version:otherVersion}}});
 const expected=JSON.stringify([own,other,rows]);const ok=await run();assert.deepEqual(ok.map(x=>[x.id,x.slug]),[['own-a','one'],['own-b','two']]);assert.deepEqual(calls,['own-b']);assert.equal(JSON.stringify([own,other,rows]),expected);
 const rejects=async(code)=>assert.rejects(run(),error=>error instanceof PageRouteCatalogError&&error.code===code&&!error.message.includes('own-b'));
 refresh=async()=>{activeEditor={}};await rejects('CONTEXT_CHANGED');activeEditor=editor;refresh=async()=>{};
 fetchOther=async()=>{contextScope={...scope,ownerUserId:'owner-b'};return other};await rejects('CONTEXT_CHANGED');contextScope=scope;
 fetchOther=async()=>{active=structuredClone(own);active.pages['own-a'].name='new local edit';return other};await rejects('CONTEXT_CHANGED');active=own;
 fetchOther=async()=>{catalog=[...rows,{id:'own-c',slug:'three',title:'Three'}];return other};await rejects('CONTEXT_CHANGED');catalog=rows;
 fetchOther=async()=>make('own-b','two','site-b');await rejects('PAGE_UNAVAILABLE');fetchOther=async()=>make('own-b','changed');await rejects('PAGE_UNAVAILABLE');fetchOther=async()=>make('wrong','two');await rejects('PAGE_UNAVAILABLE');fetchOther=async()=>{throw Error('private fixture detail')};await rejects('PAGE_UNAVAILABLE');
 fetchOther=async()=>other;catalog=[...rows,rows[0]];await rejects('LIST_UNAVAILABLE');catalog=[rows[1]];await rejects('LIST_UNAVAILABLE');catalog=rows;
 refresh=async()=>{throw Error('private fixture detail')};await rejects('LIST_UNAVAILABLE');refresh=async()=>{};
 otherVersion=3;await rejects('CONTEXT_CHANGED');otherVersion=2;activeVersion=2;await rejects('CONTEXT_CHANGED');activeVersion=1;
 let refreshes=0;refresh=async()=>{if(++refreshes===2)catalog=rows.map((r,i)=>i===1?{...r,revision:3,lifecycleToken:'new'}:r)};await rejects('CONTEXT_CHANGED');catalog=rows;assert.equal(refreshes,2);refresh=async()=>{};
 assert.equal((await run()).length,2);
});

test('route catalog feedback only displays fixed verified categories, never arbitrary error messages',async()=>{
 const {PageRouteCatalogError,pageRouteCatalogFeedback}=await import('../core/page-reference-usages.js');
 const value=pageRouteCatalogFeedback(new PageRouteCatalogError('PAGE_UNAVAILABLE','untrusted source page id or token'));assert.match(value,/Egy saját oldal dokumentuma nem ellenőrizhető/);assert.doesNotMatch(value,/untrusted|token/);assert.equal(pageRouteCatalogFeedback(new Error('PAGE_UNAVAILABLE: secret')),'');assert.equal(pageRouteCatalogFeedback(new PageRouteCatalogError('UNKNOWN','secret')),'');assert.match(pageRouteCatalogFeedback(new PageRouteCatalogError('CONTEXT_CHANGED','secret')),/közben megváltozott/);
});
