import assert from 'node:assert/strict';
import test from 'node:test';
import {createDocument,createNode,createPage} from '../core/schema.js';
import {defaultCardContent} from '../core/card-content.js';
import {listMediaReferenceSources} from '../core/media-reference-replacement.js';
import {describeMediaReferenceNavigation,resolveMediaReferenceNavigation} from '../core/media-reference-navigation.js';

const ID='00000000-0000-4000-8000-000000000101',OTHER='00000000-0000-4000-8000-000000000202';
const url=id=>'/media/'+id;
function fixture(){const document=createDocument(createPage({id:'colliding-page'}),{modern:true});document.siteId='site-a';const page=document.pages[document.activePageId];return {document,page,root:page.nodes[page.rootId]};}
function add(page,type,overrides={},parentId=page.rootId){const node=createNode(type,{...overrides,parentId});page.nodes[node.id]=node;page.nodes[parentId].children.push(node.id);return node;}
function targets(document,id=ID){const report=listMediaReferenceSources(document),source=report.sources.find(item=>item.id===id);return [...(source?.references||[]),...(source?.blockers||[])].map(entry=>({entry,target:describeMediaReferenceNavigation(document,report,id,entry)}));}
function targetFor(document,nodeId,path,id=ID){return targets(document,id).find(({entry})=>entry.nodeId===nodeId&&JSON.stringify(entry.path)===JSON.stringify(path))?.target;}

test('current draft usage shows full unique layer ancestry with sibling ordinals and exact property',()=>{
 const {document,page,root}=fixture();const boxA=add(page,'container',{name:'Képek'}),boxB=add(page,'container',{name:'Képek'});
 const a=add(page,'image',{name:'Portré',props:{assetId:ID,alt:'First'},metadata:{contentVersion:1}},boxA.id);
 const b=add(page,'image',{name:'Portré',props:{assetId:ID,alt:'Second'},metadata:{contentVersion:1}},boxB.id);
 const before=structuredClone(document),left=targetFor(document,a.id,['props','assetId']),right=targetFor(document,b.id,['props','assetId']);
 assert.deepEqual(left.layerPath.map(part=>part.id),[root.id,boxA.id,a.id]);assert.deepEqual(right.layerPath.map(part=>part.id),[root.id,boxB.id,b.id]);
 assert.match(left.layerLabel,/Képek \[1\] › Portré \[1\]$/);assert.match(right.layerLabel,/Képek \[2\] › Portré \[1\]$/);assert.notEqual(left.layerLabel,right.layerLabel);
 assert.deepEqual(left.route,{tab:'content',device:null,fieldKind:'inspectorKey',key:'props.assetId',label:'Médiafájl',exact:true});
 assert.equal(left.storedPath,'props.assetId');assert.deepEqual(resolveMediaReferenceNavigation(document,right.request),right);
 assert.deepEqual(document,before,'usage navigation never changes Page Model data');
});

test('video, audio, card and every authored/structured row have precise Inspector route metadata',()=>{
 const {document,page}=fixture();
 const video=add(page,'video',{props:{assetId:OTHER,posterAssetId:ID,poster:url(ID)}});
 const audio=add(page,'audio',{props:{src:url(ID)}});
 const card=add(page,'card',{props:{cardContent:{...defaultCardContent(),imageAssetId:ID,imageAlt:'Card'}},metadata:{cardContentVersion:1}});
 const gallery=add(page,'gallery',{props:{items:[{assetId:OTHER,alt:'First'},{assetId:ID,alt:'Second',src:url(ID)}]},metadata:{contentVersion:1}});
 const legacy=add(page,'carousel',{props:{contentModel:{version:1,items:[{label:'First',src:url(OTHER)},{label:'Second',src:url(ID)}]}},metadata:{structuredContentVersion:1}});
 assert.equal(targetFor(document,video.id,['props','posterAssetId']).route.key,'props.posterAssetId');
 assert.equal(targetFor(document,video.id,['props','poster']).route.key,'props.poster');
 assert.equal(targetFor(document,audio.id,['props','src']).route.key,'props.src');
 assert.equal(targetFor(document,card.id,['props','cardContent','imageAssetId']).route.key,'props.cardContent.imageAssetId');
 const row=targetFor(document,gallery.id,['props','items',1,'assetId']);assert.deepEqual(row.route,{tab:'content',device:null,fieldKind:'inspectorKey',key:'props.items[].assetId',label:'2. elem · Médiafájl',exact:true,rowKind:'authored',rowIndex:1});
 assert.equal(targetFor(document,gallery.id,['props','items',1,'src']).route.key,'props.items[].src');
 const structured=targetFor(document,legacy.id,['props','contentModel','items',1,'src']);assert.equal(structured.route.rowKind,'structured');assert.equal(structured.route.rowIndex,1);assert.equal(structured.route.key,'props.contentModel.items[].src');
});

test('breakpoint background references map to their exact viewport; base style is explicitly related only',()=>{
 const {document,page,root}=fixture();root.style.backgroundAssetId=ID;
 const node=add(page,'image',{style:{backgroundAssetId:ID},responsive:{desktop:{backgroundAssetId:ID},tablet:{backgroundAssetId:ID},mobile:{backgroundAssetId:ID}}});
 const base=targetFor(document,root.id,['style','backgroundAssetId']);assert.equal(base.route.baseStyle,true);assert.equal(base.route.exact,false);assert.equal(base.route.device,'desktop');assert.match(base.location,/alap stílus/);
 for(const device of ['desktop','tablet','mobile']){
  const target=targetFor(document,node.id,['responsive',device,'backgroundAssetId']);assert.equal(target.route.tab,'design');assert.equal(target.route.fieldKind,'propertyId');assert.equal(target.route.key,'background.image');assert.equal(target.route.device,device);assert.equal(target.route.exact,true);assert.match(target.location,/felülírás/);
 }
});

test('blocked stored fields remain inspectable, while dynamic and unknown paths are explicitly layer-only and never disclose URL values',()=>{
 const {document,page}=fixture();const locked=add(page,'image',{locked:true,props:{assetId:ID,alt:'Locked'}});
 const secret='https://foreign.test/secret?credential=abc&image='+url(ID);
 const foreign=add(page,'image',{props:{src:secret}});
 const dynamic=add(page,'image',{props:{assetId:OTHER},dataBindings:{source:{assetId:ID}}});
 const unknown=add(page,'text',{props:{imageAssetId:ID}});
 const current=targets(document);assert.ok(current.every(({entry})=>entry.reason));
 assert.equal(targetFor(document,locked.id,['props','assetId']).route.key,'props.assetId','locked field is read-only inspectable');
 const foreignTarget=targetFor(document,foreign.id,['props','src']);assert.equal(foreignTarget.route.key,'props.src');assert.doesNotMatch(JSON.stringify(foreignTarget),/foreign\.test|credential|secret/,'usage descriptor never contains the source value');
 assert.equal(targetFor(document,dynamic.id,['dataBindings','source','assetId']).route,null);
 assert.equal(targetFor(document,unknown.id,['props','imageAssetId']).route,null);
});

test('scope token rejects colliding logical media/page/node IDs in another tenant, another page, stale revisions and forged paths',()=>{
 const {document,page}=fixture();const node=add(page,'image',{id:'colliding-node',props:{assetId:ID,alt:'A'}}),target=targetFor(document,node.id,['props','assetId']);
 const tenantB=structuredClone(document);tenantB.siteId='site-b';tenantB.pages[page.id].nodes[node.id].props.alt='Foreign private draft';
 assert.equal(resolveMediaReferenceNavigation(tenantB,target.request),null);assert.ok(targetFor(tenantB,node.id,['props','assetId']));
 const newPage=createPage({id:'other-page'});add(newPage,'image',{id:node.id,props:{assetId:ID}});document.pages[newPage.id]=newPage;
 for(const forged of [{...target.request,siteId:'site-b'},{...target.request,pageId:newPage.id},{...target.request,nodeId:'foreign'},{...target.request,path:['props','alt']},{...target.request,path:['__proto__','assetId']},{...target.request,assetId:OTHER},{...target.request,revision:99},{...target.request,pageRevision:99}])assert.equal(resolveMediaReferenceNavigation(document,forged),null);
 document.activePageId=newPage.id;assert.equal(resolveMediaReferenceNavigation(document,target.request),null);document.activePageId=page.id;
 document.revision++;assert.equal(resolveMediaReferenceNavigation(document,target.request),null);document.revision--;
 node.props.assetId=OTHER;assert.equal(resolveMediaReferenceNavigation(document,target.request),null,'even a raw edit without revision cannot navigate a removed ID');
});

test('bounded or ambiguous hierarchy cannot produce a navigable target',()=>{
 const {document,page,root}=fixture(),node=add(page,'image',{props:{assetId:ID}});
 const target=targetFor(document,node.id,['props','assetId']);root.children.push(node.id);assert.equal(resolveMediaReferenceNavigation(document,target.request),null,'duplicate parent edge is ambiguous');root.children.pop();
 for(let i=0;i<200;i++)add(page,'image',{props:{assetId:ID}});assert.equal(listMediaReferenceSources(document).complete,false);assert.equal(resolveMediaReferenceNavigation(document,target.request),null,'incomplete report cannot silently target an arbitrary partial result');
});

test('individual TikTok poster has an exact native Inspector media picker route',()=>{
 const {document,page}=fixture(),node=add(page,'iframe',{metadata:{contentVersion:1},props:{embedProvider:'tiktok',source:'7718889650709957910',title:'Clip',playerRatio:'portrait',posterAssetId:ID}});
 const target=targetFor(document,node.id,['props','posterAssetId']);
 assert.deepEqual(target.route,{tab:'content',device:null,fieldKind:'inspectorKey',key:'props.posterAssetId',label:'TikTok-borítókép',exact:true});
});

test('authored Lottie reference jumps to the exact typed media picker',()=>{
 const {document,page}=fixture();const node=add(page,'lottie',{metadata:{contentVersion:1},props:{assetId:ID,ariaLabel:'Animáció',playMode:'manual'}});
 const target=targetFor(document,node.id,['props','assetId']);
 assert.equal(target.route.tab,'content');assert.equal(target.route.key,'props.assetId');assert.equal(target.route.label,'Lottie animáció');assert.equal(target.route.exact,true);
});
