import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,createPage,createNode} from '../core/schema.js';
import {authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS} from '../core/authored-breakpoint-registry.js';
import {reviewAuthoredBreakpointTransfer} from '../core/authored-breakpoint-transfer.js';
const custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001');
function fixture(id,{authored=false,bound=480,label='Small',siteId='site-one'}={}){
 const page=createPage({id,name:'Private title'}),node=createNode('heading',{id:'heading-one',parentId:page.rootId,props:{text:'DO NOT COPY'}});page.nodes[node.id]=node;page.nodes[page.rootId].children=[node.id];
 if(authored)page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label,maxWidth:bound}]};
 const document=createDocument(page);document.siteId=siteId;return {document,binding:{siteId,pageId:id,expectedDocumentRevision:document.revision,expectedPageRevision:document.pages[id].revision}};
}
const review=(a,b)=>reviewAuthoredBreakpointTransfer(a.document,a.binding,b.document,b.binding);
test('same-site exact registries match across page revision-bound review; rename alone is compatible, not representable by legacy geometry',()=>{
 const a=fixture('page-a',{authored:true}),b=fixture('page-b',{authored:true,label:'Renamed'}),before=JSON.stringify([a,b]),result=review(a,b);assert.equal(result.compatibleRegistry,true);assert.equal(result.representableByLegacyGeometry,false);assert.equal(result.requiresExplicitMapping,false);assert.equal(result.changes.renamed.length,1);assert.doesNotMatch(JSON.stringify(result),/Private title|DO NOT COPY/);assert.equal(JSON.stringify([a,b]),before);
 const legacyA=fixture('page-a'),legacyB=fixture('page-b');assert.equal(review(legacyA,legacyB).representableByLegacyGeometry,true);
});
test('bounds and missing custom scope are incompatible even without a direct override; stale or forged binding denied',()=>{
 const a=fixture('page-a',{authored:true}),b=fixture('page-b',{authored:true,bound:500});assert.equal(review(a,b).requiresExplicitMapping,true);assert.equal(review(a,fixture('page-b')).compatibleRegistry,false);
 assert.throws(()=>review(a,fixture('page-b',{siteId:'foreign'})),/Másik webhely/);b.binding.expectedDocumentRevision+=1;assert.throws(()=>review(a,b));
});
