import assert from 'node:assert/strict';
import test from 'node:test';
import {createDocument,createNode,createPage} from '../core/schema.js';
import {createEditorState,markSaved} from '../core/state.js';
import {execute} from '../core/commands.js';
import {defaultCardContent} from '../core/card-content.js';
import {listMediaReferenceSources,scanMediaReferenceReplacement,replacePageMediaReferences} from '../core/media-reference-replacement.js';

const OLD='00000000-0000-4000-8000-000000000101',NEW='00000000-0000-4000-8000-000000000202',OTHER='00000000-0000-4000-8000-000000000303';
const route=id=>'/media/'+id;
function fixture(){const document=createDocument(undefined,{modern:true});document.siteId='site-a';const page=document.pages[document.activePageId];return {document,page,root:page.nodes[page.rootId]};}
function add(page,type,overrides={},parentId=page.rootId){const node=createNode(type,{...overrides,parentId});page.nodes[node.id]=node;page.nodes[parentId].children.push(node.id);return node;}
function applyPayload(document,oldId=OLD,replacement={}){return {oldId,replacement:{id:NEW,siteId:document.siteId,mimeType:'image/png',active:true,...replacement},expected:scanMediaReferenceReplacement(document,oldId).expected,confirm:true};}
function deny(document,payload,pattern){const before=structuredClone(document);assert.throws(()=>replacePageMediaReferences(document,payload),pattern);assert.deepEqual(document,before,'rejection has no partial mutation');}

test('current-page image, repeater, card, legacy source and every breakpoint references change only their exact leaves',()=>{
 const {document,page,root}=fixture();
 root.style.backgroundAssetId=OLD;
 const image=add(page,'image',{props:{assetId:OLD.toUpperCase(),src:route(OLD),alt:'Existing alt',focalX:34,description:OLD},metadata:{contentVersion:1,notes:'kept'},style:{backgroundAssetId:OLD},responsive:{desktop:{backgroundAssetId:OLD},tablet:{backgroundAssetId:'none'},mobile:{backgroundAssetId:OTHER}}});
 const gallery=add(page,'gallery',{props:{items:[{assetId:OLD,alt:'Gallery alt',caption:'caption',src:''},{assetId:OTHER,alt:'Other'}]},metadata:{contentVersion:1}});
 const legacy=add(page,'gallery',{props:{contentModel:{version:1,items:[{src:route(OLD),alt:'Old structured photo',caption:'preserve'}]}},metadata:{structuredContentVersion:1}});
 const card=add(page,'card',{props:{cardContent:{...defaultCardContent(),imageAssetId:OLD,imageAlt:'Card alt'}},metadata:{cardContentVersion:1}});
 const video=add(page,'video',{props:{assetId:OTHER,posterAssetId:OLD,poster:route(OLD),muted:true,controls:false}});
 const foreign=createPage({id:'another-page'});add(foreign,'image',{props:{assetId:OLD,alt:'Other page'}});document.pages[foreign.id]=foreign;
 const before=structuredClone(document),plan=scanMediaReferenceReplacement(document,OLD);
 assert.equal(plan.eligible,true);assert.equal(plan.family,'image');assert.equal(plan.references.length,10);assert.equal(plan.blockers.length,0);
 const payload=applyPayload(document),result=replacePageMediaReferences(document,payload);
 assert.deepEqual(result,{count:10,nodes:6});
 const expected=before,p=expected.pages[page.id];p.nodes[root.id].style.backgroundAssetId=NEW;
 Object.assign(p.nodes[image.id].props,{assetId:NEW,src:route(NEW)});p.nodes[image.id].style.backgroundAssetId=NEW;p.nodes[image.id].responsive.desktop.backgroundAssetId=NEW;
 p.nodes[gallery.id].props.items[0].assetId=NEW;p.nodes[legacy.id].props.contentModel.items[0].src=route(NEW);p.nodes[card.id].props.cardContent.imageAssetId=NEW;
 Object.assign(p.nodes[video.id].props,{posterAssetId:NEW,poster:route(NEW)});
 assert.deepEqual(document,expected,'every other property and second page remain byte-for-byte unchanged');
 assert.equal(scanMediaReferenceReplacement(document,OLD).eligible,false);
});

test('playable asset references use exact compatible MIME families and do not rewrite posters or external sources',()=>{
 const {document,page}=fixture();
 const audio=add(page,'audio',{props:{assetId:OLD,src:route(OLD),loop:true,controls:false}});
 const video=add(page,'video',{props:{assetId:OTHER,posterAssetId:NEW,poster:'https://example.test/cover.png',src:'https://example.test/video.webm'}});
 const plan=scanMediaReferenceReplacement(document,OLD);assert.equal(plan.family,'audio');assert.equal(plan.references.length,2);
 deny(document,applyPayload(document),/megfelelő típusú/);
 replacePageMediaReferences(document,applyPayload(document,OLD,{mimeType:'audio/ogg'}));
 assert.deepEqual(document.pages[page.id].nodes[audio.id].props,{assetId:NEW,src:route(NEW),loop:true,controls:false});
 assert.equal(video.props.posterAssetId,NEW);assert.equal(video.props.src,'https://example.test/video.webm');
 assert.equal(scanMediaReferenceReplacement(document,OTHER).family,'video');
 replacePageMediaReferences(document,applyPayload(document,OTHER,{id:OLD,mimeType:'video/webm'}));
 assert.equal(document.pages[page.id].nodes[video.id].props.assetId,OLD);assert.equal(document.pages[page.id].nodes[video.id].props.poster,'https://example.test/cover.png');
});

test('mixed roles and ambiguous, foreign or dynamic reference paths block the entire replacement',()=>{
 for(const extra of [
  {type:'video',props:{assetId:OLD}},
  {type:'text',props:{assetId:OLD}},
  {type:'image',props:{src:'https://foreign.test'+route(OLD)}},
  {type:'image',props:{src:route(OLD)+'?version=1'}},
  {type:'image',props:{src:'/api/admin/media?id='+OLD}},
  {type:'image',props:{src:'/%6dedia/'+OLD}},
  {type:'image',props:{assetId:'{{'+OLD+'}}'}},
  {type:'image',props:{assetId:OTHER,src:route(OLD)}},
  {type:'image',props:{assetId:OLD},dataBindings:{source:{value:'runtime'}}},
  {type:'image',props:{assetId:OTHER},metadata:{fallback:{assetId:OLD}}},
  {type:'image',props:{assetId:OTHER},dataBindings:{source:{dynamicId:OLD}}}
 ]){
  const {document,page}=fixture();add(page,'image',{props:{assetId:OLD,alt:'Keep'}});const {type,...overrides}=extra;add(page,type,overrides);
  assert.equal(scanMediaReferenceReplacement(document,OLD).eligible,false,JSON.stringify(extra));
  deny(document,applyPayload(document),/módosítható|médiatípus|hivatkozás/);
 }
});

test('locked node or ancestor, non-modern root and pinned component refs are not silently changed',()=>{
 for(const variant of ['locked-node','locked-parent','legacy-root','linked-component']){
  const {document,page,root}=fixture();add(page,'image',{props:{assetId:OLD,alt:'Mutable'}});
  if(variant==='legacy-root'){root.metadata={};root.style.backgroundAssetId=OLD;}
  else if(variant==='locked-node')add(page,'image',{locked:true,props:{assetId:OLD,alt:'Locked'}});
  else {const parent=add(page,'container',variant==='locked-parent'?{locked:true}:{component:{siteId:'site-a',libraryId:'linked'}});add(page,'image',{props:{assetId:OLD}},parent.id);}
  const plan=scanMediaReferenceReplacement(document,OLD);assert.equal(plan.eligible,false);assert.equal(plan.blockers.length,1);
  deny(document,applyPayload(document),/módosítható/);
 }
});

test('scope, confirmation, stale revision, stale reference signature and forged replacement metadata fail before any mutation',()=>{
 const {document,page}=fixture(),node=add(page,'image',{props:{assetId:OLD,alt:'Original'}});const good=applyPayload(document);
 for(const payload of [{...good,confirm:false},{...good,replacement:{...good.replacement,siteId:'site-b'}},{...good,replacement:{...good.replacement,id:OLD}},{...good,replacement:{...good.replacement,active:false}},{...good,expected:{...good.expected,pageId:'foreign'}},{...good,expected:{...good.expected,signature:'forged'}}])deny(document,payload,/megerősítés|megfelelő típusú|időközben/);
 document.revision++;deny(document,good,/időközben/);document.revision--;
 node.props.src=route(OLD);deny(document,good,/időközben/);
 document.siteId='site-b';deny(document,good,/időközben/);
 document.siteId=null;assert.equal(listMediaReferenceSources(document).complete,false);deny(document,good,/webhely/);
});

test('incomplete scan refuses to replace more than the bounded number of references',()=>{
 const {document,page}=fixture();for(let i=0;i<201;i++)add(page,'image',{props:{assetId:OLD,alt:'Photo'}});
 const report=listMediaReferenceSources(document);assert.equal(report.complete,false);assert.equal(report.sources.find(s=>s.id===OLD).eligible,false);
 deny(document,applyPayload(document),/korlát/);
});

test('copy-on-write never mutates a second page sharing a legacy nested object',()=>{
 const {document,page}=fixture(),props={assetId:OLD,alt:'Shared object'};
 const first=add(page,'image',{props});const other=createPage({id:'other'}),second=add(other,'image',{props});document.pages[other.id]=other;
 assert.equal(first.props,second.props);
 replacePageMediaReferences(document,applyPayload(document));
 assert.equal(document.pages[page.id].nodes[first.id].props.assetId,NEW);
 assert.equal(document.pages[other.id].nodes[second.id].props.assetId,OLD);
 assert.equal(props.assetId,OLD);
});

test('canonical command commits one history entry, exact single-step Undo/Redo, and no server save or publish',()=>{
 const {document,page}=fixture();const first=add(page,'image',{props:{assetId:OLD,src:'',alt:'First'},metadata:{contentVersion:1}}),second=add(page,'image',{props:{assetId:OLD,src:'',alt:'Second'},metadata:{contentVersion:1}});
 const state=createEditorState(document);markSaved(state,1);
 execute(state,{type:'selection.set',payload:{ids:[first.id],primaryId:first.id}});
 const before=structuredClone(state.document),selection=structuredClone(state.selection),history=state.history.past.length,saved=state.persistence.lastSavedRevision;
 const payload=applyPayload(state.document);execute(state,{type:'media.references.replace',payload});
 assert.equal(state.history.past.length,history+1);assert.equal(state.persistence.dirty,true);assert.equal(state.persistence.lastSavedRevision,saved);assert.equal(state.document.pages[page.id].status,'draft');
 assert.equal(state.document.pages[page.id].nodes[first.id].props.assetId,NEW);assert.equal(state.document.pages[page.id].nodes[second.id].props.assetId,NEW);assert.deepEqual(state.selection,selection);
 const after=structuredClone(state.document);execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);assert.equal(state.persistence.dirty,false);execute(state,{type:'history.redo'});assert.deepEqual(state.document,after);
 const noHistory=state.history.past.length;assert.throws(()=>execute(state,{type:'media.references.replace',payload}));assert.deepEqual(state.document,after);assert.equal(state.history.past.length,noHistory);
});

test('individual authored TikTok cover can be replaced without changing source; profile cover is blocked',()=>{
 const {document,page}=fixture(),node=add(page,'iframe',{metadata:{contentVersion:1},props:{embedProvider:'tiktok',source:'7718889650709957910',title:'Clip',playerRatio:'portrait',posterAssetId:OLD}});
 const plan=scanMediaReferenceReplacement(document,OLD);assert.equal(plan.eligible,true);assert.equal(plan.family,'image');assert.equal(plan.references.length,1);
 replacePageMediaReferences(document,applyPayload(document));
 assert.equal(document.pages[page.id].nodes[node.id].props.posterAssetId,NEW);assert.equal(document.pages[page.id].nodes[node.id].props.source,'7718889650709957910');
 const {document:profileDoc,page:profilePage}=fixture();add(profilePage,'iframe',{metadata:{contentVersion:1},props:{embedProvider:'tiktok-profile',source:'https://www.tiktok.com/@sanci9517',posterAssetId:OLD}});
 assert.equal(scanMediaReferenceReplacement(profileDoc,OLD).eligible,false);
});

test('authored Lottie asset replacement is animation-only, same-site and leaves accessible content intact',()=>{
 const {document,page}=fixture(),node=add(page,'lottie',{metadata:{contentVersion:1},props:{assetId:OLD,ariaLabel:'Saját animáció',playMode:'inView',frameRatio:'portrait'}});
 const plan=scanMediaReferenceReplacement(document,OLD);assert.equal(plan.eligible,true);assert.equal(plan.family,'animation');assert.deepEqual(plan.mimes,['application/json']);
 deny(document,applyPayload(document,OLD,{mimeType:'image/png'}),/megfelelő típusú/);
 deny(document,applyPayload(document,OLD,{mimeType:'application/json',siteId:'site-b'}),/megfelelő típusú/);
 assert.deepEqual(replacePageMediaReferences(document,applyPayload(document,OLD,{mimeType:'application/json'})),{count:1,nodes:1});
 assert.deepEqual(document.pages[page.id].nodes[node.id].props,{assetId:NEW,ariaLabel:'Saját animáció',playMode:'inView',frameRatio:'portrait'});
});
