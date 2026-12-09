import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import {createNode,createPage} from '../public/editor-v2/core/schema.js';
import {planBulkLayerChange} from '../public/editor-v2/core/layer-selection.js';
import {getProperty,listProperties} from '../public/editor-v2/core/property-registry.js';
import {normalizeInspectorValue} from '../public/editor-v2/core/property-values.js';
const app=readFileSync(new URL('../public/editor-v2/app.js',import.meta.url),'utf8');
function fixture(locked=false){
 const batches=[];let renders=0;
 const element=()=>({children:[],dataset:{},attributes:{},append(...xs){this.children.push(...xs)},setAttribute(k,v){this.attributes[k]=v}});
 const model=createPage({id:'page'}),a=createNode('text',{id:'a',parentId:model.rootId,locked}),b=createNode('text',{id:'b',parentId:model.rootId,locked:false});
 model.nodes.a=a;model.nodes.b=b;model.nodes[model.rootId].children=['a','b'];
 const context={planBulkLayerChange,document:{createElement:element},state:{viewport:{device:'desktop'},selection:{ids:['a','b'],primaryId:'a'}},page:()=>model,resolveNodeStyle:()=>({}),copiedStyleSnapshot:null,editorSiteScope:()=> 'site',prepareSelectionChange:()=>true,flushLayerRename:()=>true,flushRichTextDraft:()=>true,queueLocalCrashSnapshot:()=>{},getProperty,listProperties,normalizeInspectorValue,validHexColor:()=>false,isNodeEffectivelyLocked:(_page,node)=>Boolean(node?.locked),executeBatch:(_s,commands)=>batches.push(commands),render:()=>renders++,setStatus:()=>{}};
 runInNewContext(app.match(/^const layerBulkActions=.*;$/m)[0]+';'+app.slice(app.indexOf('function renderMultiInspector('),app.indexOf('function renderExistingContentInspector('))+';this.make=renderMultiInspector',context);
 const panel=context.make([a,b]);
 const field=key=>{const row=panel.children.find(el=>el.dataset?.propertyId===key);return {row,input:row.children.find(el=>el.type==='number'),error:row.children.find(el=>el.className==='property-validation')}};
 return {field,batches,panel,get renders(){return renders}};
}
test('invalid shared numeric edits explain rejection and preserve all selected nodes',()=>{
 const f=fixture();for(const [key,value] of [['width',''],['width','2001'],['padding','-1'],['opacity','1.1'],['width','NaN']]){
  const {input,error}=f.field(key);input.value=value;input.oninput();input.onchange();
  assert.equal(input.attributes['aria-invalid'],'true');assert.match(error.textContent,/közötti számot/);assert.equal(input.attributes['aria-describedby'],error.id);
 }
 assert.equal(f.batches.length,0);assert.equal(f.renders,0);
});
test('repair clears validation and applies one atomic batch; locked fields stay disabled',()=>{
 const f=fixture(),{input,error}=f.field('opacity');input.value='2';input.oninput();input.value='0.5';input.oninput();
 assert.equal(error.textContent,'');assert.equal(input.attributes['aria-invalid'],'false');input.onchange();
 assert.equal(f.batches.length,1);assert.equal(f.renders,1);assert.deepEqual(JSON.parse(JSON.stringify(f.batches[0])),['a','b'].map(nodeId=>({type:'responsive.set',payload:{nodeId,device:'desktop',patch:{opacity:0.5}}})));
 assert.equal(fixture(true).field('width').input.disabled,true);
});

test('shared registered select controls submit allowed options only and respect locking',()=>{
 const f=fixture(),row=f.panel.children.find(el=>el.dataset?.propertyId==='textAlign');
 const select=row.children.find(el=>typeof el.onchange==='function');
 select.value='center';select.onchange();
 assert.deepEqual(JSON.parse(JSON.stringify(f.batches[0])),['a','b'].map(nodeId=>({type:'responsive.set',payload:{nodeId,device:'desktop',patch:{textAlign:'center'}}})));
 select.value='invalid';select.onchange();assert.equal(f.batches.length,1);
 const locked=fixture(true),lockedRow=locked.panel.children.find(el=>el.dataset?.propertyId==='textAlign');
 assert.equal(lockedRow.children.find(el=>typeof el.onchange==='function').disabled,true);
});

test('shared dimensions expose registry units and intrinsic values, and never write an unsupported unit',()=>{
 const f=fixture(),{row,input,error}=f.field('width');
 const unit=row.children.find(el=>el.dataset?.multiUnitFor==='width');
 assert.deepEqual(unit.children.map(el=>el.value),['px','%','vw','rem','auto','min-content','max-content','fit-content']);
 unit.value='%';unit.onchange();assert.equal(f.batches.length,0);
 input.value='75';input.onchange();
 assert.deepEqual(JSON.parse(JSON.stringify(f.batches[0])),['a','b'].map(nodeId=>({type:'responsive.set',payload:{nodeId,device:'desktop',patch:{width:'75%'}}})));
 unit.value='fit-content';unit.onchange();assert.equal(input.disabled,true);
 assert.equal(f.batches[1][0].payload.patch.width,'fit-content');
 unit.value='bogus';unit.onchange();assert.equal(f.batches.length,2);
 unit.value='rem';input.value='';unit.onchange();assert.equal(input.disabled,false);
 input.value='-2';input.onchange();assert.match(error.textContent,/közötti számot/);assert.equal(f.batches.length,2);
 const locked=fixture(true);assert.equal(locked.field('width').row.children.find(el=>el.dataset?.multiUnitFor==='width').disabled,true);
});
test('shared corner radii and signed letter spacing use the same validated batch route',()=>{
 const f=fixture();
 for(const key of ['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius','borderWidth']){
  const {input}=f.field(key);input.value='12';input.onchange();
  assert.equal(f.batches.at(-1)[0].payload.patch[key],'12px');
 }
 const {input}=f.field('letterSpacing');input.value='-1.5';input.onchange();
 assert.equal(f.batches.at(-1)[0].payload.patch.letterSpacing,'-1.5px');
 assert.equal(f.batches.length,6);
});
