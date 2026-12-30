import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,createPage,createNode} from '../core/schema.js';
import {authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS} from '../core/authored-breakpoint-registry.js';
import {inspectAuthoredBreakpointPage,planAuthoredBreakpointChange,MAX_BREAKPOINT_REVIEW_REFERENCES} from '../core/authored-breakpoint-page-review.js';
import {defaultMotionKeyframes} from '../core/motion-keyframes.js';
const custom=authoredBreakpointId('20000000-0000-4000-8000-000000000001');
const registry=()=>({version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(scope=>({...scope})),{id:custom,label:'Kisebb telefon',maxWidth:480}]});
const binding={pageId:'page-one',siteId:'site-one',expectedDocumentRevision:7,expectedPageRevision:3};
function fixture({authored=true}={}){
 const page=createPage({id:binding.pageId,name:'Private title',slug:'one'});page.revision=binding.expectedPageRevision;
 const n1=createNode('heading',{id:'heading-one',parentId:page.rootId,props:{text:'DO NOT COPY authored private text'}}),n2=createNode('heading',{id:'heading-two',parentId:page.rootId}),n3=createNode('heading',{id:'heading-three',parentId:n2.id});
 page.nodes[n1.id]=n1;page.nodes[n2.id]=n2;page.nodes[n3.id]=n3;page.nodes[page.rootId].children=[n1.id,n2.id];n2.children=[n3.id];
 n1.responsive.desktop.color='#123456';n1.states.hover={color:'#112233'};n1.visibility.mobile=false;
 if(authored){page.settings.authoredBreakpoints=registry();n1.responsive[custom]={color:'#abcdef',fontSize:'12px'};n1.visibility[custom]=false;n1.states.hover[custom]={color:'#334455'};n1.metadata.stateVersion=1;n1.metadata.inspectorStyleContract={version:1,fields:['desktop:color',custom+':color']};n1.metadata.motionKeyframes={version:1,[custom]:null};n2.metadata.motionKeyframes={version:1,[custom]:defaultMotionKeyframes()};n3.metadata.motionKeyframes={version:1,[custom]:defaultMotionKeyframes()};page.metadata.motionChains={version:1,[custom]:[n2.id,n3.id]};}
 const document=createDocument(page);document.siteId=binding.siteId;document.revision=binding.expectedDocumentRevision;return {document,page:document.pages[binding.pageId]};
}

test('exact revision/tenant-bound current page scope inventory distinguishes typed own values, explicit motion stop and chain members',()=>{
 const {document}=fixture(),before=JSON.stringify(document),result=inspectAuthoredBreakpointPage(document,binding);assert.equal(result.siteId,binding.siteId);assert.equal(result.documentRevision,7);assert.equal(result.pageRevision,3);
 const refs=result.references.filter(item=>item.scopeId===custom);assert.equal(refs.length,10);assert.equal(refs.filter(item=>item.kind==='responsive').length,2);assert.equal(refs.filter(item=>item.kind==='visibility').length,1);assert.equal(refs.filter(item=>item.kind==='state').length,1);assert.equal(refs.filter(item=>item.kind==='motion').length,3);assert.equal(refs.filter(item=>item.kind==='chain').length,2);assert.equal(refs.filter(item=>item.kind==='inspector-contract').length,1);
 assert.ok(refs.some(item=>item.nodeId==='heading-one'&&item.path==='metadata.motionKeyframes.'+custom),'explicit null stops inherited motion and is a reference');assert.ok(refs.some(item=>item.nodeId==='heading-three'&&item.kind==='motion'),'nested children are reviewed');assert.ok(!result.references.some(item=>item.path==='states.hover.color'),'direct legacy state is not a scoped reference');assert.doesNotMatch(JSON.stringify(result),/DO NOT COPY|Private title|#abcdef|#334455|"duration"/);assert.equal(JSON.stringify(document),before);
 const legacy=fixture({authored:false});const base=inspectAuthoredBreakpointPage(legacy.document,binding);assert.equal(base.registry,DEFAULT_AUTHORED_BREAKPOINTS);assert.ok(base.references.every(item=>['desktop','tablet','mobile'].includes(item.scopeId)));
});

test('explicit removal impact and width/label changes are advisory only, no silent overwrite, mapping, or geometry claim',()=>{
 const {document}=fixture(),before=JSON.stringify(document),removed=planAuthoredBreakpointChange(document,{...binding,nextRegistry:DEFAULT_AUTHORED_BREAKPOINTS});assert.deepEqual(removed.changes.removed,[custom]);assert.equal(removed.affectedReferences.length,10);assert.equal(removed.requiresExplicitReferenceMigration,true);assert.equal(removed.requiresGeometryPreview,true);assert.equal(JSON.stringify(document),before);
 const rename=registry();rename.scopes[3].label='Kis mobil';const label=planAuthoredBreakpointChange(document,{...binding,nextRegistry:rename});assert.equal(label.changes.compatibleForTransfer,true);assert.equal(label.requiresGeometryPreview,false);assert.equal(label.requiresExplicitReferenceMigration,false);assert.equal(label.affectedReferences.length,0);
 const bound=registry();bound.scopes[3].maxWidth=500;const width=planAuthoredBreakpointChange(document,{...binding,nextRegistry:bound});assert.equal(width.requiresGeometryPreview,true);assert.equal(width.requiresExplicitReferenceMigration,false);assert.equal(width.affectedReferences.length,0);assert.deepEqual(width.changes.changedBounds,[{id:custom,before:480,after:500}]);
 const legacy=fixture({authored:false});const added=planAuthoredBreakpointChange(legacy.document,{...binding,nextRegistry:registry()});assert.deepEqual(added.changes.added,[custom]);assert.equal(added.requiresGeometryPreview,true);assert.equal(added.requiresExplicitReferenceMigration,false);assert.equal(JSON.stringify(document),before);
});

test('stale or foreign revision/site/page and malformed references fail closed before any partial dependency report',()=>{
 const {document}=fixture();for(const replacement of [{siteId:'foreign'},{pageId:'foreign'},{expectedPageRevision:2},{expectedDocumentRevision:8},{}]){const args=Object.keys(replacement).length?{...binding,...replacement}:replacement;assert.throws(()=>inspectAuthoredBreakpointPage(document,args),/töréspont-hivatkozások/);}
 const corrupt=mutate=>{const f=fixture();mutate(f.page,f.document);return f.document;};
 for(const malformed of [
  corrupt(p=>delete p.settings.authoredBreakpoints),corrupt(p=>p.settings.authoredBreakpoints=null),corrupt(p=>p.settings.authoredBreakpoints=undefined),corrupt(p=>p.nodes['heading-one'].responsive.foreign={color:'x'}),corrupt(p=>p.nodes['heading-one'].responsive[custom].color={raw:'x'}),corrupt(p=>p.nodes['heading-one'].visibility.foreign=false),corrupt(p=>p.nodes['heading-one'].visibility[custom]='false'),corrupt(p=>p.nodes['heading-one'].states.hover.foreign={color:'x'}),corrupt(p=>p.nodes['heading-one'].states.foreign={desktop:{color:'x'}}),corrupt(p=>p.nodes['heading-one'].metadata.inspectorStyleContract.fields.push('foreign:color')),corrupt(p=>p.nodes['heading-one'].metadata.inspectorStyleContract.fields.push(custom+':missing')),corrupt(p=>p.nodes['heading-one'].metadata.motionKeyframes.foreign=null),corrupt(p=>p.nodes['heading-two'].metadata.motionKeyframes[custom]={duration:10}),corrupt(p=>p.metadata.motionChains[custom]=['heading-two','missing']),corrupt(p=>p.metadata.motionChains[custom]=['heading-two','heading-two']),corrupt(p=>p.metadata.motionChains.foreign=['heading-two','heading-three']),corrupt(p=>p.nodes['heading-two'].children=[]),corrupt(p=>p.nodes['heading-three'].children.push('heading-two')),corrupt(p=>p.nodes['heading-two'].children.push('heading-three')),corrupt(p=>Object.defineProperty(p.nodes['heading-one'].responsive,custom,{get(){throw Error('must never read getter')},enumerable:true})),corrupt((p,d)=>d.pages.foreign={...p,id:'foreign'}),corrupt(p=>{p.nodes[p.rootId].metadata.motionKeyframes={version:1,[custom]:null};})
 ])assert.throws(()=>inspectAuthoredBreakpointPage(malformed,binding));
 assert.throws(()=>planAuthoredBreakpointChange(document,{...binding,nextRegistry:undefined}),/töréspont-hivatkozások/);assert.throws(()=>planAuthoredBreakpointChange(document,{...binding,nextRegistry:null}));
});

test('bounded reference inventory never reports partial impact above the explicit cap',()=>{
 const {document,page}=fixture();page.nodes['heading-one'].responsive[custom]=Object.fromEntries(Array.from({length:MAX_BREAKPOINT_REVIEW_REFERENCES+1},(_,i)=>['field'+i,'1px']));
 assert.throws(()=>inspectAuthoredBreakpointPage(document,binding),/töréspont-hivatkozások/);assert.throws(()=>planAuthoredBreakpointChange(document,{...binding,nextRegistry:DEFAULT_AUTHORED_BREAKPOINTS}),/töréspont-hivatkozások/);
});
