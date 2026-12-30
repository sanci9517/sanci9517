import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNode,createPage} from '../core/schema.js';
import {authoredBreakpointId,compileAuthoredBreakpointRegistry} from '../core/authored-breakpoint-registry.js';
import {validateDesignControlStyles,validateInspectorStyleContract,trackInspectorStylePatch} from '../core/inspector-style-contract.js';
import {isVisibleOnDevice,normalizeVisibility,getNodeVisibilityState,collectVisibleDescendants} from '../core/visibility.js';
import {tokenReference} from '../core/design-tokens.js';
const custom=authoredBreakpointId('50000000-0000-4000-8000-000000000001');
const registry=compileAuthoredBreakpointRegistry({version:1,scopes:[{id:'desktop',label:'Desktop',maxWidth:null},{id:'tablet',label:'Tablet',maxWidth:900},{id:'mobile',label:'Mobile',maxWidth:700},{id:custom,label:'Small',maxWidth:480}]});

test('new custom responsive fields require the canonical typed Inspector contract even without tracking markers',()=>{
 const n=createNode('heading',{responsive:{desktop:{legacyStyle:'untouched',color:'#abcdef'},tablet:{},mobile:{},[custom]:{color:tokenReference('colors.primary'),fontSize:'24px'}}});
 assert.equal(validateDesignControlStyles(n,registry),true);assert.equal(validateInspectorStyleContract(n,registry),true);assert.equal(validateInspectorStyleContract(n),false,'legacy consumer cannot admit reserved authored scope');
 trackInspectorStylePatch(n,custom,{color:n.responsive[custom].color,fontSize:'24px'},registry);assert.deepEqual(n.metadata.inspectorStyleContract.fields,[custom+':color',custom+':fontSize']);assert.equal(validateInspectorStyleContract(n,registry),true);
 for(const [key,value] of [['legacyStyle','x'],['fontSize','999999px'],['color','javascript:alert(1)'],['fontSize',tokenReference('colors.primary')],['gap',{}],['backgroundAssetId','not-an-id']]){const bad=structuredClone(n);bad.responsive[custom][key]=value;assert.equal(validateInspectorStyleContract(bad,registry),false,key);}
 const malformed=structuredClone(n);malformed.metadata.inspectorStyleContract.fields.push('foreign:color');assert.equal(validateInspectorStyleContract(malformed,registry),false);assert.throws(()=>trackInspectorStylePatch(n,'foreign',{color:'#123456'},registry));
 delete n.responsive[custom].fontSize;trackInspectorStylePatch(n,custom,{fontSize:undefined},registry);assert.deepEqual(n.metadata.inspectorStyleContract.fields,[custom+':color']);assert.equal(validateInspectorStyleContract(n,registry),true);assert.equal(n.responsive.desktop.legacyStyle,'untouched');
});

test('custom visibility defaults are not materialized, hidden ancestor prevents descendants and missing registry fails closed',()=>{
 const page=createPage({id:'page'}),parent=createNode('container',{id:'parent',parentId:page.rootId}),child=createNode('image',{id:'child',parentId:parent.id});page.nodes[parent.id]=parent;page.nodes[child.id]=child;page.nodes[page.rootId].children=[parent.id];parent.children=[child.id];parent.visibility.mobile=false;
 assert.equal(isVisibleOnDevice(parent,custom,registry),false);assert.deepEqual(getNodeVisibilityState(page,child.id,custom,registry),{ownVisible:true,effectiveVisible:false,hiddenByAncestorId:parent.id});assert.deepEqual(collectVisibleDescendants(page,custom,registry),[],'hidden ancestor excludes its image or data subtree');
 const value=normalizeVisibility(parent.visibility,registry);assert.equal(Object.hasOwn(value,custom),false);value.mobile=true;parent.visibility=value;assert.equal(isVisibleOnDevice(parent,custom,registry),true);parent.visibility[custom]=false;assert.equal(normalizeVisibility(parent.visibility,registry)[custom],false);assert.equal(isVisibleOnDevice(parent,'mobile',registry),true);assert.equal(isVisibleOnDevice(parent,custom),false);assert.equal(isVisibleOnDevice(parent,'desktop'),false);assert.throws(()=>normalizeVisibility(parent.visibility));
 parent.visibility[custom]=true;assert.equal(collectVisibleDescendants(page,custom,registry).length,2);const fake={ids:[custom]};assert.equal(isVisibleOnDevice(parent,custom,fake),false);assert.throws(()=>normalizeVisibility(parent.visibility,fake));
 child.parentId='foreign-missing';assert.equal(getNodeVisibilityState(page,child.id,custom,registry).effectiveVisible,false);assert.equal(collectVisibleDescendants(page,custom,registry).some(node=>node.id===child.id),false);child.parentId=child.id;assert.equal(getNodeVisibilityState(page,child.id,custom,registry).effectiveVisible,false);
});
