import assert from 'node:assert/strict';
import test from 'node:test';
import {safeMediaUrl,safePublishedMediaUrl,validateElementContent,renderElementContent} from '../core/element-content.js';
import {legacyImageSource,legacyPlayableSource,legacyPlaybackSettings} from '../core/legacy-media-source.js';
import {cardImageSrc,defaultCardContent,normalizeCardContent} from '../core/card-content.js';
import {authoredNodeHtml,contentAttributes,getPublicationContentGuidance,validateElementContent as validateAuthored} from '../core/authored-content.js';
import {effectiveAnchorId,normalizeAccessibility} from '../core/accessibility.js';
import {createNode,createDocument} from '../core/schema.js';
import {validatePublishDocument} from '../../../src/core/editor-validation.ts';

const assetId='00000000-0000-4000-8000-000000000123';
const privateSources=[
 'https://media.example.test/api/admin/media?id=private',
 'http://media.example.test/API/admin/media?id=private',
 'https://media.example.test/%252fapi%252fadmin%252fmedia?id=private',
 'https://media.example.test/public/%252e%252e/%2561pi/%61dmin/media?id=private',
 '/%252fapi%252fadmin%252fmedia?id=private',
 '/prefix%2f..%2fapi%2fadmin%2fmedia?id=private',
 '/%255capi%255cadmin%255cmedia?id=private',
 '/api//admin/media?id=private',
 '/api/ad%09min/media?id=private',
 'https://media.example.test/api/admin%3fhidden',
 '/api/admin%23hidden'
];
const allowedSources=[
 '/media/'+assetId,'/public/admin-media.webp','/public/file%20name.webp',
 '/public/D%C3%B6nci%20k%C3%A9p.webp','/public/100%25.webp',
 '/images/hero%23title.png','https://cdn.example.test/photos/Élő%20adás.png',
 'https://cdn.example.test/photos/file%20name.png?next=/api/admin/media',
 'https://cdn.example.test/api/administrator/logo.png'
];
const documentWith=(type,props={},metadata={},accessibility={})=>{
 const doc=createDocument(),page=doc.pages[doc.activePageId],node=createNode(type,{parentId:page.rootId,props,metadata,accessibility});
 page.nodes[page.rootId].children.push(node.id);page.nodes[node.id]=node;return {doc,page,node};
};

test('absolute and multiply encoded private routes are blocked across legacy, structured, authored and card media without changing draft URL text',()=>{
 for(const source of privateSources){
  assert.equal(safeMediaUrl(source),source,'authenticated draft previews retain '+source);
  assert.equal(safePublishedMediaUrl(source),'',source);
  for(const resolve of [legacyImageSource,legacyPlayableSource]){
   assert.equal(resolve({src:source}),'');
   assert.equal(resolve({src:source},{editor:true}),source);
  }
  assert.equal(legacyPlaybackSettings({poster:source},{video:true}).poster,'');
  assert.equal(legacyPlaybackSettings({poster:source},{video:true,editor:true}).poster,source);
  const card={...defaultCardContent(),imageSrc:source,imageAlt:'Privát borító'};
  assert.equal(cardImageSrc(card),'');
  assert.throws(()=>normalizeCardContent(card),/biztonságos URL/);
  for(const type of ['gallery','carousel']){
   const content={version:1,items:[{src:source,alt:'Privát',caption:'',label:'Dia',content:'Tartalom'}]};
   assert.equal(validateElementContent(type,content),type==='gallery'?'INVALID_GALLERY_IMAGE':'INVALID_CAROUSEL_IMAGE');
   assert.doesNotMatch(renderElementContent(type,content,'source-test'),/<img[^>]*src=/);
  }
  // Authored media already disallows HTTP, so only verify draft rendering for
  // supported source syntax; the public renderer must still refuse HTTP.
  const authored={id:'a',type:'image',metadata:{contentVersion:1},props:{src:source,alt:'Privát'}};
  if(!source.startsWith('http:')){
   assert.match(authoredNodeHtml(authored,{editor:true}),/<img[^>]*src=/);
   assert.equal(getPublicationContentGuidance(authored).fieldKey,'src');
  }
  assert.doesNotMatch(authoredNodeHtml(authored),/<img[^>]*src=/);
  assert.throws(()=>validateAuthored(authored));
 }
});

test('encoded public filenames and literal percent are preserved unchanged across shared media guards',()=>{
 for(const source of allowedSources){
  assert.equal(safePublishedMediaUrl(source),source);
  assert.equal(legacyImageSource({src:source}),source);
  assert.equal(legacyPlayableSource({src:source}),source);
  const card={...defaultCardContent(),imageSrc:source,imageAlt:'Nyilvános'};
  assert.equal(cardImageSrc(normalizeCardContent(card)),source);
  const node={id:'a',type:'image',metadata:{contentVersion:1},props:{src:source,alt:'Nyilvános'}};
  assert.equal(getPublicationContentGuidance(node),null);
  assert.doesNotThrow(()=>validateAuthored(node));
 }
 for(const source of ['javascript:alert(1)','//media.example.test/image.png','https://u:pw@example.test/a.png','/image\\unsafe.png'])assert.equal(safePublishedMediaUrl(source),'');
 assert.equal(cardImageSrc({...defaultCardContent(),imageSrc:'http://cdn.example.com/image.png',imageAlt:'HTTP'}),'','Card HTTPS-only external media policy remains intact');
});

test('backend Publish rejects private media-v1 source and poster, but canonical public asset IDs and unversioned snapshots remain compatible',()=>{
 for(const type of ['image','video','audio']){
  const result=documentWith(type,{src:privateSources[0],alt:'Kép',poster:type==='video'?'':undefined},{editorContentVersion:1});
  assert.equal(validatePublishDocument(result.doc,result.page.id),'INVALID_MEDIA_SOURCE',type);
  result.node.props.assetId=assetId;
  assert.equal(validatePublishDocument(result.doc,result.page.id),null,'valid asset reference wins over legacy source');
  delete result.node.props.assetId;result.node.metadata={};
  assert.equal(validatePublishDocument(result.doc,result.page.id),null,'unversioned legacy page remains publishable; renderer omits private source');
  result.node.metadata={editorContentVersion:1};result.node.props.src=allowedSources[5];
  assert.equal(validatePublishDocument(result.doc,result.page.id),null,'safe URL remains publishable');
 }
 const {doc,page,node}=documentWith('video',{src:'/video.webm',poster:privateSources[2]},{editorContentVersion:1});
 assert.equal(validatePublishDocument(doc,page.id),'INVALID_MEDIA_SOURCE');
 node.props.posterAssetId=assetId;assert.equal(validatePublishDocument(doc,page.id),null);
 delete node.props.posterAssetId;node.props.poster='/cover%20photo.png';assert.equal(validatePublishDocument(doc,page.id),null);
});

test('anchor uniqueness checks effective legacy aliases and backend Publish while allowing explicit repair without mutation',()=>{
 const {doc,page,node:first}=documentWith('text',{text:'Régi'},{},{id:'hidden-canonical',anchorId:'legacy-anchor'});
 const second=createNode('text',{parentId:page.rootId,props:{text:'Új'},accessibility:{}});
 page.nodes[page.rootId].children.push(second.id);page.nodes[second.id]=second;
 assert.equal(effectiveAnchorId(first),'legacy-anchor');assert.equal(contentAttributes(first).id,'legacy-anchor');
 const before=structuredClone(doc);
 assert.throws(()=>normalizeAccessibility(second,{id:'legacy-anchor'},page.nodes),/foglalt/);
 assert.deepEqual(doc,before,'rejected edit does not mutate any persisted alias');
 second.accessibility={id:'legacy-anchor'};
 assert.equal(validatePublishDocument(doc,page.id),'DUPLICATE_ELEMENT_ANCHOR','unmarked imported canonical/legacy collision rejected');
 second.metadata={a11yVersion:1};
 assert.equal(validatePublishDocument(doc,page.id),'INVALID_EDITOR_ACCESSIBILITY','explicit canonical collision rejected');
 second.accessibility=normalizeAccessibility(second,{id:'new-anchor'},page.nodes);
 assert.equal(validatePublishDocument(doc,page.id),null,'explicit rename resolves the collision');
 assert.equal(contentAttributes(second).id,'new-anchor');
 assert.equal(first.accessibility.anchorId,'legacy-anchor');
});

test('duplicate and paste remap effective legacy anchors, dormant canonical aliases and local links atomically',async()=>{
 const {createEditorState,activePage}=await import('../core/state.js');
 const {execute}=await import('../core/commands.js');
 const {createNodeClipboard}=await import('../core/node-clipboard.js');
 const {plainTextToRichText}=await import('../core/richtext-engine.js');
 const {doc,page,node:section}=documentWith('section');
 const add=(parent,type,props={},accessibility={})=>{
  const node=createNode(type,{parentId:parent.id,props,accessibility});parent.children.push(node.id);page.nodes[node.id]=node;return node;
 };
 // A canonical existing anchor must be considered when allocating a legacy
 // readable copy suffix, and an external effective anchor must not be stolen
 // by a copied node's dormant canonical alias.
 add(page.nodes[page.rootId],'text',{text:'Reserved'},{id:'profile-copy'});
 add(page.nodes[page.rootId],'text',{text:'External'},{id:'external-target'});
 const source=add(section,'text',{text:'Régi'},{anchorId:'profile',id:'profile-canonical',ariaLabel:'Legacy label'});
 const ambiguous=add(section,'text',{text:'Alias'},{anchorId:'alias-target',id:'external-target'});
 const action=add(section,'link',{href:'#profile',url:'#profile-canonical',text:'Link'});
 const navigation=add(section,'navbar',{items:[{href:'#profile',url:'#profile-canonical'},{href:'#external-target'}]});
 const card=add(section,'card',{cardContent:{...defaultCardContent(),actionHref:'#profile',actionLabel:'Megnyitás'}});
 const rich=plainTextToRichText('Internal');rich.blocks[0].children[0].link={href:'#profile'};
 const richNode=add(section,'richtext',{richText:rich});
 doc.siteId='accessibility-clipboard-test-site';
 const initial=structuredClone(doc),state=createEditorState(doc),rootId=activePage(state).rootId;
 const clipboard=createNodeClipboard(activePage(state),[section.id],{siteId:state.document.siteId});
 for(const mutation of [
  {type:'element.duplicate',payload:{nodeId:section.id}},
  {type:'element.paste',payload:{clipboard,parentId:rootId}}
 ]){
  execute(state,mutation);
  const copied=activePage(state).nodes[state.selection.primaryId];
  const [target,second,link,nav,copiedCard,copiedRich]=copied.children.map(id=>activePage(state).nodes[id]);
  const anchor=effectiveAnchorId(target),secondAnchor=effectiveAnchorId(second);
  assert.match(anchor,/^profile-copy-[2-9][0-9]*$/,'legacy suffix avoids occupied canonical anchor');
  assert.notEqual(secondAnchor,'alias-target');
  assert.equal(target.accessibility.id,anchor,'dormant canonical copy cannot create a competing identifier');
  assert.equal(target.accessibility.ariaLabel,'Legacy label');
  assert.equal(link.props.href,'#'+anchor);assert.equal(link.props.url,'#'+anchor);
  assert.equal(nav.props.items[0].href,'#'+anchor);assert.equal(nav.props.items[0].url,'#'+anchor);
  assert.equal(nav.props.items[1].href,'#external-target','dormant copied alias cannot steal an effective external link');
  assert.equal(copiedCard.props.cardContent.actionHref,'#'+anchor);
  assert.equal(copiedRich.props.richText.blocks[0].children[0].link.href,'#'+anchor);
  for(const node of [source,ambiguous,action,navigation,card,richNode])assert.deepEqual(activePage(state).nodes[node.id],initial.pages[page.id].nodes[node.id]);
  assert.equal(validatePublishDocument(state.document,page.id),null);
  execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[copied.id],undefined);
 }
 assert.deepEqual(clipboard.nodes[source.id].accessibility,source.accessibility,'clipboard remains immutable');
});
