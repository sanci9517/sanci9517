import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import {createNode,createPage} from '../public/editor-v2/core/schema.js';
import {planBulkLayerChange} from '../public/editor-v2/core/layer-selection.js';
import {getProperty,listProperties} from '../public/editor-v2/core/property-registry.js';
import {normalizeInspectorValue} from '../public/editor-v2/core/property-values.js';
import {planInspectorGroupPaste} from '../public/editor-v2/ui/inspector-property-group-copy.js';
import {isLayoutPropertyRelevant,layoutMode,LAYOUT_TYPES,LAYOUT_PRESETS} from '../public/editor-v2/core/layout-presets.js';
import {resolveNodeStyle} from '../public/editor-v2/core/canvas-engine.js';
import {TYPOGRAPHY_PRESETS,typographyPresetPatch} from '../public/editor-v2/core/typography-presets.js';
import {CONTAINER_RESPONSIVE_TYPES,CONTAINER_RESPONSIVE_MODES,CONTAINER_RESPONSIVE_THRESHOLDS,DEFAULT_CONTAINER_RESPONSIVE,normalizeContainerResponsive} from '../public/editor-v2/core/container-responsive.js';
const containerUi=readFileSync(new URL('../public/editor-v2/ui/container-responsive.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/export function /g,'function ');
const app=readFileSync(new URL('../public/editor-v2/app.js',import.meta.url),'utf8');
function fixture(locked=false,{type='text',parentDisplay=null,childLocked=false,approve=true,display=null,overrides=null,containerRules=null,groupClip=null}={}){
 const batches=[];let renders=0;
 const element=()=>({children:[],dataset:{},attributes:{},append(...xs){this.children.push(...xs)},setAttribute(k,v){this.attributes[k]=v}});
 const model=createPage({id:'page'}),a=createNode(type,{id:'a',parentId:model.rootId,locked}),b=createNode(type,{id:'b',parentId:model.rootId,locked:false});
 model.nodes.a=a;model.nodes.b=b;model.nodes[model.rootId].children=['a','b'];
 if(parentDisplay)model.nodes[model.rootId].style={...model.nodes[model.rootId].style,display:parentDisplay};
 if(display){for(const node of [a,b]){node.style={...node.style,display};const child=createNode('text',{id:node.id+'-child',parentId:node.id,locked:childLocked&&node.id==='b'});model.nodes[child.id]=child;node.children=[child.id]}}
 if(overrides){a.responsive=structuredClone(overrides[0]);b.responsive=structuredClone(overrides[1]);}
 if(containerRules){a.metadata.containerResponsive=containerRules[0];b.metadata.containerResponsive=containerRules[1];}
 let site='site',activePage=model;
 const propertyInput=(property,label,current,onChange,options)=>{const control=element();control.className='typed-inspector-field';control.property=property;control.current=current;control.options=options;control.setAttribute('aria-label',label);control.apply=value=>onChange(normalizeInspectorValue(property,value));return control};
 const context={CONTAINER_RESPONSIVE_TYPES,CONTAINER_RESPONSIVE_MODES,CONTAINER_RESPONSIVE_THRESHOLDS,DEFAULT_CONTAINER_RESPONSIVE,normalizeContainerResponsive,canPasteContainerRule:()=>false,copiedContainerPatch:()=>({}),command:(type,payload)=>batches.push([{type,payload}]),propertyInput,planBulkLayerChange,document:{createElement:element},state:{viewport:{device:'desktop'},selection:{ids:['a','b'],primaryId:'a'}},page:()=>activePage,TYPOGRAPHY_PRESETS,typographyPresetPatch,resolveNodeStyle:(node,device)=>display||parentDisplay?resolveNodeStyle(node,device):{},LAYOUT_TYPES,LAYOUT_PRESETS,layoutMode,getChildren:(page,id)=>(page.nodes[id].children||[]).map(child=>page.nodes[child]),confirm:()=>approve,showError:error=>{throw error},copiedStyleSnapshot:null,inspectorGroupClipboard:groupClip,mountNamedPropertyPresetMultiApply:()=>null,mountNamedStylePresetMultiApply:()=>null,mountNamedAllScopeMultiApply:()=>null,containerRuleClipboardScope:()=>({owner:'owner',site}),canvasAuthorScope:()=>({device:'desktop'}),inspectorResponsiveViewLabel:()=> 'Asztali',inspectorGroupPastePlan:node=>node.locked?{valid:false,patch:{},skipped:[]}:planInspectorGroupPaste(groupClip?.snapshot,listProperties({nodeType:node.type}),{normalize:normalizeInspectorValue}),requestAnimationFrame:()=>{},editorSiteScope:()=>site,prepareSelectionChange:()=>true,flushLayerRename:()=>true,flushRichTextDraft:()=>true,queueLocalCrashSnapshot:()=>{},getProperty,listProperties,normalizeInspectorValue,isLayoutPropertyRelevant,validHexColor:()=>false,isNodeEffectivelyLocked:(_page,node)=>Boolean(node?.locked),executeBatch:(_s,commands)=>batches.push(commands),render:()=>renders++,setStatus:()=>{}};
 runInNewContext(containerUi+';'+app.match(/^const layerBulkActions=.*;$/m)[0]+';'+app.slice(app.indexOf('function renderMultiInspector('),app.indexOf('function renderExistingContentInspector('))+';this.make=renderMultiInspector',context);
 const panel=context.make([a,b]);
 const field=key=>{const row=panel.children.find(el=>el.dataset?.propertyId===key);return {row,input:row.children.find(el=>el.type==='number'),error:row.children.find(el=>el.className==='property-validation')}};
 return {field,batches,panel,model,context,setSite:value=>{site=value},setPage:value=>{activePage=value},get renders(){return renders}};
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

test('advanced shared sizes and box spacing require explicit validated application',()=>{
 const f=fixture();
 const get=key=>{const row=f.field(key).row,detail=row.children.find(el=>el.className==='multi-advanced-value');return {field:detail.children[0],button:detail.children[1],error:detail.children[2]}};
 const w=get('width');w.field.value='clamp(16px, 3vw, 48px)';w.field.oninput();
 assert.equal(w.button.disabled,false);assert.equal(f.batches.length,0);
 assert.match(w.error.textContent,/még nincs alkalmazva/);
 w.button.onclick({preventDefault(){}});
 assert.equal(w.error.textContent,'');assert.equal(f.batches[0].length,2);assert.equal(f.batches[0][0].payload.patch.width,normalizeInspectorValue(getProperty('size.width'),w.field.value));
 w.field.value='url(javascript:bad)';w.field.oninput();assert.equal(w.button.disabled,true);assert.ok(w.error.textContent);
 w.button.onclick({preventDefault(){}});assert.equal(f.batches.length,1);
 w.field.onkeydown({key:'Escape',preventDefault(){}});
 const p=get('padding');p.field.value='8px 16px 12px 0';p.field.oninput();p.button.onclick({preventDefault(){}});
 assert.equal(f.batches[1][1].payload.patch.padding,'8px 16px 12px 0');
 p.field.value='-2px';p.field.oninput();assert.equal(p.button.disabled,true);
 p.field.onkeydown({key:'Escape',preventDefault(){}});
 const m=get('margin');m.field.value='auto -8px';m.field.oninput();m.field.onkeydown({key:'Enter',preventDefault(){}});
 assert.equal(f.batches[2][0].payload.patch.margin,'auto -8px');
 m.field.value='bad';m.field.oninput();m.field.onkeydown({key:'Escape',preventDefault(){}});assert.equal(m.error.textContent,'');assert.equal(m.button.disabled,true);
 const locked=fixture(true);assert.equal(locked.field('width').row.children.find(el=>el.className==='multi-advanced-value').children[0].disabled,true);
});

test('non-layout shared selections do not expose container spacing and have accessible grouped controls',()=>{
 const f=fixture();
 for(const key of ['gap','rowGap','columnGap','flexDirection','alignItems','justifyContent'])assert.equal(f.panel.children.some(el=>el.dataset?.propertyId===key),false);
 const row=f.field('width').row;assert.equal(row.attributes.role,'group');assert.equal(row.attributes['aria-label'],'Szélesség');
 const color=f.panel.children.find(el=>el.dataset?.propertyId==='backgroundColor').children.find(el=>el.dataset?.multiNativeControl==='backgroundColor');
 assert.equal(color.attributes['aria-label'],'Háttérszín');
});

test('pending advanced fields block other shared writes until explicitly applied or discarded',()=>{
 const f=fixture(),detail=f.field('width').row.children.find(el=>el.className==='multi-advanced-value');
 const [advanced,button,error]=detail.children;
 advanced.value='50%';advanced.oninput();assert.equal(button.disabled,false);
 const {input}=f.field('opacity');input.value='0.5';input.onchange();assert.equal(f.batches.length,0);
 advanced.onkeydown({key:'Escape',preventDefault(){}});assert.equal(error.textContent,'');
 input.onchange();assert.equal(f.batches.length,1);
});

test('shared effects reuse native typed controls and batch one normalized value across all selected nodes',()=>{
 const f=fixture(),get=key=>f.panel.children.find(el=>el.dataset?.propertyId===key)?.children.find(el=>el.dataset?.multiNativeControl===key);
 for(const [key,value] of [
  ['backgroundColor','#11223380'],['color','transparent'],['borderColor','#aabbcc'],
  ['backgroundAssetId','00000000-0000-4000-8000-000000000123'],
  ['backgroundImage','linear-gradient(135deg, #112233 0%, #aabbcc 100%)'],
  ['boxShadow','0 2px 8px #0003, 0 8px 24px #0005']
 ]){
  const control=get(key);assert.ok(control,key);assert.equal(control.property.responsive,true);
  assert.equal(control.options.key,key);assert.equal(control.apply(value),true);
  assert.equal(f.batches.at(-1).length,2);
  for(const action of f.batches.at(-1)){assert.equal(action.type,'responsive.set');assert.equal(action.payload.device,'desktop');assert.equal(action.payload.patch[key],normalizeInspectorValue(control.property,value))}
 }
 assert.throws(()=>get('backgroundAssetId').apply('https://foreign.example/image.png'));
 assert.equal(f.batches.length,6);
 for(const key of ['backgroundSize','backgroundPosition','backgroundRepeat','backgroundOrigin','backgroundClip','backgroundBlendMode','textShadow','filter','backdropFilter','mixBlendMode','isolation']){
  const row=f.panel.children.find(el=>el.dataset?.propertyId===key);assert.ok(row,key);
  const control=row.children.find(el=>typeof el.onchange==='function');assert.ok(control,key);
  const value=control.children.find(el=>el.value)?.value;control.value=value;control.onchange();
  assert.equal(f.batches.at(-1)[0].payload.patch[key],value);
 }
 const locked=fixture(true);const control=locked.panel.children.find(el=>el.dataset?.propertyId==='boxShadow').children.find(el=>el.dataset?.multiNativeControl==='boxShadow');
 assert.equal(control.property.disabled,true);assert.equal(control.apply('none'),false);assert.equal(locked.batches.length,0);
});

test('shared typography, logical dimensions and transforms use the native validator and one atomic batch',()=>{
 const f=fixture(),get=key=>f.panel.children.find(el=>el.dataset?.propertyId===key);
 for(const [key,value] of [['fontFamily','Inter'],['lineHeight','1.5'],['wordSpacing','-1px'],['textIndent','2em'],['textDecorationColor','#11223380'],['webkitTextStrokeColor','#aabbcc'],['inlineSize','fit-content'],['maxBlockSize','none'],['minInlineSize','40%'],['rotate','-30deg'],['scale','1.2']]){
  const control=get(key)?.children.find(el=>el.dataset?.multiNativeControl===key);assert.ok(control,key);
  assert.equal(control.apply(value),true);
  assert.equal(f.batches.at(-1).length,2);
  assert.equal(f.batches.at(-1)[0].payload.patch[key],normalizeInspectorValue(control.property,value));
 }
 const before=f.batches.length;
 assert.throws(()=>get('rotate').children.find(el=>el.dataset?.multiNativeControl==='rotate').apply('361deg'));
 assert.throws(()=>get('lineHeight').children.find(el=>el.dataset?.multiNativeControl==='lineHeight').apply('0.1'));
 assert.equal(f.batches.length,before);
 for(const key of ['direction','writingMode','lineClamp','whiteSpace','fontVariantNumeric','marginInlineStart','paddingBlockEnd','aspectRatio','transformOrigin','translate','overflowX','overflowY']){
  const row=get(key);assert.ok(row,key);
  const control=row.children.find(el=>typeof el.onchange==='function');
  const value=control.children.find(el=>el.value)?.value;control.value=value;control.onchange();
  assert.equal(f.batches.at(-1)[1].payload.patch[key],value);
 }
});

test('shared layout controls respect each selected item and parent layout context',()=>{
 const get=(f,key)=>f.panel.children.find(el=>el.dataset?.propertyId===key);
 const text=fixture();
 for(const key of ['flexGrow','flexShrink','flexBasis','order','gridColumn','gridRow','display'])assert.equal(get(text,key),undefined,key);
 const flex=fixture(false,{parentDisplay:'flex'});
 for(const key of ['flexGrow','flexShrink','flexBasis','order','alignSelf'])assert.ok(get(flex,key),key);
 assert.equal(get(flex,'gridColumn'),undefined);
 const grow=get(flex,'flexGrow').children.find(el=>el.dataset?.multiNativeControl==='flexGrow');
 assert.equal(grow.apply('2'),true);assert.equal(flex.batches[0].length,2);assert.equal(flex.batches[0][1].payload.patch.flexGrow,'2');
 const grid=fixture(false,{parentDisplay:'grid'});
 for(const key of ['gridColumn','gridRow','justifySelf','order','alignSelf'])assert.ok(get(grid,key),key);
 assert.equal(get(grid,'flexGrow'),undefined);
 const column=get(grid,'gridColumn').children.find(el=>typeof el.onchange==='function');column.value='auto / span 2';column.onchange();assert.equal(grid.batches[0][0].payload.patch.gridColumn,'auto / span 2');
 const position=get(text,'position').children.find(el=>typeof el.onchange==='function');position.value='sticky';position.onchange();assert.equal(text.batches[0][1].payload.patch.position,'sticky');
 const x=get(text,'x').children.find(el=>el.dataset?.multiNativeControl==='x');assert.equal(x.apply('-20px'),true);
 assert.equal(text.batches[1][0].payload.patch.x,'-20px');
});
test('shared container layout presets and child placement have atomic batch routes and locked-child protection',()=>{
 const f=fixture(false,{type:'container',display:'grid'}),recipes=f.panel.children.find(el=>el.className==='multi-layout-recipes');
 assert.equal(recipes.children.length,LAYOUT_PRESETS.length);
 recipes.children.find(el=>el.dataset?.multiLayoutPreset==='cards').onclick();
 assert.deepEqual(JSON.parse(JSON.stringify(f.batches[0])),['a','b'].map(nodeId=>({type:'layout.preset.apply',payload:{nodeId,presetId:'cards'}})));
 const automatic=f.panel.children.find(el=>el.dataset?.inspectorCommand==='layout.children.auto');
 assert.equal(automatic.disabled,false);automatic.onclick();
 assert.deepEqual(JSON.parse(JSON.stringify(f.batches[1])),['a','b'].map(nodeId=>({type:'layout.children.auto',payload:{nodeId,device:'desktop'}})));
 const locked=fixture(false,{type:'container',display:'grid',childLocked:true});
 assert.equal(locked.panel.children.find(el=>el.dataset?.inspectorCommand==='layout.children.auto').disabled,true);
 const cancel=fixture(false,{type:'container',display:'grid',approve:false});
 cancel.panel.children.find(el=>el.className==='multi-layout-recipes').children[0].onclick();assert.equal(cancel.batches.length,0);
});

test('shared borders, motion and typography presets apply through canonical responsive commands',()=>{
 const f=fixture(),get=key=>f.panel.children.find(el=>el.dataset?.propertyId===key);
 for(const side of ['Top','Right','Bottom','Left']){
  for(const [suffix,value] of [['Width','2px'],['Style','dashed']]){
   const select=get('border'+side+suffix).children.find(el=>typeof el.onchange==='function');
   select.value=value;select.onchange();assert.equal(f.batches.at(-1)[1].payload.patch['border'+side+suffix],value);
  }
  const key='border'+side+'Color',control=get(key).children.find(el=>el.dataset?.multiNativeControl===key);
  assert.equal(control.apply('#ff004080'),true);assert.equal(f.batches.at(-1)[1].payload.patch[key],'#ff004080');
 }
 for(const key of ['transition','animationName','animationDuration','animationDelay','animationTimingFunction','motionTrigger']){
  const control=get(key).children.find(el=>typeof el.onchange==='function');
  const value=control.children.find(el=>el.value)?.value;control.value=value;control.onchange();assert.equal(f.batches.at(-1)[0].payload.patch[key],value);
 }
 const recipes=f.panel.children.find(el=>el.className?.includes('multi-typography-recipes'));
 assert.equal(recipes.children.length,TYPOGRAPHY_PRESETS.length);
 recipes.children.find(el=>el.dataset.multiTypographyPreset==='hero').onclick();
 assert.deepEqual(JSON.parse(JSON.stringify(f.batches.at(-1))),['a','b'].map(nodeId=>({type:'responsive.set',payload:{nodeId,device:'desktop',patch:typographyPresetPatch('hero','desktop')}})));
});
test('shared reset restores only visible registered keys from the active view and respects locking and cancellation',()=>{
 const overrides=[{desktop:{width:'80px',fontSize:'20px',unknown:'preserve'},tablet:{width:'90px'},mobile:{width:'100px'}},{desktop:{fontSize:'32px',backgroundColor:'#112233'},tablet:{fontSize:'18px'},mobile:{}}];
 const f=fixture(false,{overrides}),reset=f.panel.children.find(el=>el.className==='multi-group-resets');
 reset.children.find(el=>el.dataset.multiResetGroup==='typography').onclick();
 assert.equal(f.batches[0].length,2);for(const action of f.batches[0]){assert.equal(action.payload.device,'desktop');assert.deepEqual(Object.keys(action.payload.patch),['fontSize']);assert.equal(action.payload.patch.fontSize,undefined)}
 reset.children.find(el=>el.dataset.multiResetGroup==='all').onclick();
 assert.equal(f.batches[1].length,2);assert.deepEqual(Object.keys(f.batches[1][0].payload.patch).sort(),['fontSize','width']);assert.deepEqual(Object.keys(f.batches[1][1].payload.patch).sort(),['backgroundColor','fontSize']);
 const locked=fixture(true,{overrides});assert.ok(locked.panel.children.find(el=>el.className==='multi-group-resets').children.every(el=>el.disabled));
 const cancel=fixture(false,{overrides,approve:false});cancel.panel.children.find(el=>el.className==='multi-group-resets').children.find(el=>el.dataset.multiResetGroup==='all').onclick();assert.equal(cancel.batches.length,0);
});
test('a stale shared media or style callback cannot write after site, selection, page, or viewport changes',()=>{
 for(const stale of [f=>f.setSite('another-site'),f=>{f.context.state.viewport.device='mobile'},f=>{f.context.state.selection.ids=['a']},f=>f.setPage({...f.model,id:'other-page'}),f=>{f.panel.isConnected=false}]){
  const f=fixture(),control=f.panel.children.find(el=>el.dataset?.propertyId==='backgroundAssetId').children.find(el=>el.dataset?.multiNativeControl==='backgroundAssetId');
  stale(f);assert.equal(control.apply('00000000-0000-4000-8000-000000000123'),false);assert.equal(f.batches.length,0);
 }
});
test('all eligible registered responsive fields are represented once for shared text and container selections',()=>{
 for(const [type,display,parentDisplay] of [['text',null,'block'],['text',null,'flex'],['text',null,'grid'],['container','flex','block'],['container','grid','block']]){
  const f=fixture(false,{type,display,parentDisplay}),node=f.model.nodes.a,parent=f.model.nodes[node.parentId];
  const keys=f.panel.children.filter(el=>el.className?.includes('multi-inspector-field')).map(el=>el.dataset.propertyKey);
  assert.equal(new Set(keys).size,keys.length,'no duplicate shared property keys');
  for(const property of listProperties({nodeType:type})){
   if(!property.responsive||property.command!=='responsive.set'||property.id==='layout.display'&&!LAYOUT_TYPES.includes(type)||property.layoutContext&&!isLayoutPropertyRelevant(property,node,parent,'desktop'))continue;
   assert.ok(keys.includes(property.key),type+' '+property.id);
  }
 }
});

 test('shared container rule fixture exercises the real mixed selector and one typed field patch',()=>{
 const base={version:1,measure:false,threshold:480,mode:'stack'},f=fixture(false,{type:'container',containerRules:[base,{...base,mode:'grid2'}]});
 const section=f.panel.children.find(el=>el.className==='inspector-group container-responsive-inspector');assert.ok(section);
 const inputs=section.children.flatMap(row=>row.children||[]);const mode=inputs.find(el=>el.attributes?.['aria-label']==='Közös elrendezés keskeny konténerben');const threshold=inputs.find(el=>el.attributes?.['aria-label']==='Közös konténer-szélességhatár');
 assert.equal(mode.value,'');assert.equal(threshold.value,'480');threshold.value='640';threshold.onchange();assert.deepEqual(JSON.parse(JSON.stringify(f.batches[0])),[{type:'container.responsive.batch',payload:{nodeIds:['a','b'],patch:{threshold:640}}}]);
 });

test('group paste uses one atomic batch for compatible multi-selection and fences locked or changed context',()=>{
 const clip={owner:'owner',site:'site',label:'Tipográfia',snapshot:{group:'typography',entries:[{id:'typography.fontSize',key:'fontSize',value:'31px'}]}};
 const f=fixture(false,{groupClip:clip}),section=f.panel.children.find(el=>el.id==='inspectorGroupMultiPaste'),button=section.children.find(el=>el.id==='inspectorGroupPasteMultiple');
 assert.equal(button.disabled,false);button.onclick();
 assert.deepEqual(JSON.parse(JSON.stringify(f.batches[0])),['a','b'].map(nodeId=>({type:'responsive.set',payload:{nodeId,device:'desktop',patch:{fontSize:'31px'}}})));
 assert.equal(f.renders,1);f.setSite('different');button.onclick();assert.equal(f.batches.length,1);
 const locked=fixture(true,{groupClip:clip}).panel.children.find(el=>el.id==='inspectorGroupMultiPaste').children.find(el=>el.id==='inspectorGroupPasteMultiple');
 assert.equal(locked.disabled,true);
});
