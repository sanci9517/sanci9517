import test from 'node:test';
import assert from 'node:assert/strict';
import {listMediaReferenceSources,replacePageMediaReferences} from '../public/editor-v2/core/media-reference-replacement.js';
import {resolveMediaReferenceNavigation} from '../public/editor-v2/core/media-reference-navigation.js';
import {authoredNodeHtml} from '../public/editor-v2/core/authored-content.js';

const oldId='11111111-1111-4111-8111-111111111111';
const newId='22222222-2222-4222-8222-222222222222';
function documentWithIcon(type='icon'){
 const root={id:'root',type:'page',parentId:null,children:['icon-layer'],props:{},style:{}};
 const icon={id:'icon-layer',type,parentId:'root',children:[],name:'Egyéni ikon',props:{icon:'star',iconAssetId:oldId,label:'Kedvenc'},style:{}};
 return {siteId:'site-tina',activePageId:'home',revision:4,pages:{home:{id:'home',slug:'',rootId:'root',revision:8,nodes:{root, 'icon-layer':icon}}}};
}

test('custom SVG icon is a typed, navigable and replaceable page media reference',()=>{
 const document=documentWithIcon(),report=listMediaReferenceSources(document);
 assert.equal(report.complete,true);
 const source=report.sources.find(item=>item.id===oldId);
 assert.equal(source?.eligible,true);
 assert.deepEqual(source?.mimes,['image/png','image/jpeg','image/gif','image/webp','image/svg+xml']);
 assert.deepEqual(source?.references.map(item=>item.path),[['props','iconAssetId']]);
 const navigation=resolveMediaReferenceNavigation(document,{siteId:'site-tina',pageId:'home',revision:4,pageRevision:8,assetId:oldId,nodeId:'icon-layer',path:['props','iconAssetId']});
 assert.equal(navigation?.location,'Saját SVG ikon');
 const result=replacePageMediaReferences(document,{oldId,replacement:{id:newId,siteId:'site-tina',active:true,mimeType:'image/svg+xml'},expected:source.expected,confirm:true});
 assert.deepEqual(result,{count:1,nodes:1});
 assert.equal(document.pages.home.nodes['icon-layer'].props.iconAssetId,newId);
});

test('icon asset IDs on other element types are not treated as rendered icon references',()=>{
 const report=listMediaReferenceSources(documentWithIcon('text'));
 assert.equal(report.sources.find(item=>item.id===oldId)?.eligible,false);
});

test('authored icon HTML uses an escaped same-origin SVG image while retaining icon fallback elsewhere',()=>{
 const node={id:'icon-layer',type:'icon',metadata:{contentVersion:1},props:{icon:'star',iconAssetId:oldId,label:'Saját ikon'}};
 const markup=authoredNodeHtml(node,{preview:false});
 assert.match(markup,new RegExp(`<img class="visual-custom-icon" src="/media/${oldId}" alt="" aria-hidden="true"`));
 assert.doesNotMatch(markup,/<svg\b/i,'the uploaded SVG is never inserted inline');
 const fallback=authoredNodeHtml({...node,props:{icon:'star',label:'Beépített'}},{preview:false});
 assert.match(fallback,/<span aria-hidden="true">/);
});
