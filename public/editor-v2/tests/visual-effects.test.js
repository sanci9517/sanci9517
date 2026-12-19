import test from 'node:test';
import assert from 'node:assert/strict';
import {parseInspectorGradient,formatInspectorGradient} from '../core/background-gradient.js';
import {parseInspectorShadows,formatInspectorShadows,normalizeInspectorValue,getInspectorValueContract} from '../core/property-values.js';
import {getProperty} from '../core/property-registry.js';
import {backgroundImageValue,legacyBackgroundGradient} from '../core/background-asset.js';
import {createDocument} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
import {captureStyleSnapshot} from '../core/style-snapshot.js';
import {validateInspectorStyleContract} from '../core/inspector-style-contract.js';
import {normalizeStatePatch,buildStateStyles} from '../core/state-styles.js';
import {isLayoutPropertyRelevant} from '../core/layout-presets.js';

const gradient='linear-gradient(90.5deg, #12345678 0%, #abc 37.5%, #fedcba 100%)';
const stack='0 4px 12px 0 #0005, inset 0 1px 3px 0 #abc8, -8px 0 0 -2px #123456';
test('typed gradients retain preset and custom stops and never permit resource or CSS injection',()=>{
 const prop=getProperty('background.gradient');
 assert.equal(getInspectorValueContract(prop).maxStops,4);
 assert.equal(normalizeInspectorValue(prop,gradient),gradient);
 assert.equal(formatInspectorGradient(parseInspectorGradient(gradient)),gradient);
 for(const preset of prop.options)assert.equal(normalizeInspectorValue(prop,preset),preset);
 for(const bad of [
   'linear-gradient(361deg, #000 0%, #fff 100%)','linear-gradient(90deg, #000 80%, #fff 10%)',
   'linear-gradient(90deg, #000 0%, #fff 101%)','linear-gradient(90deg, red 0%, #fff 100%)',
   'linear-gradient(90deg, #000 0%, #111 25%, #222 50%, #333 75%, #444 100%)',
   'linear-gradient(90deg, #000 0%, url(/secret) 100%)','linear-gradient(90deg, #000 0%, #fff 100%);color:red',
   'linear-gradient(90deg, #000 0%, var(--evil) 100%)','linear-gradient(NaNdeg, #000 0%, #fff 100%)',
   'linear-gradient(1e2deg, #000 0%, #fff 100%)'
 ]){
  assert.equal(parseInspectorGradient(bad),null,bad);
  assert.throws(()=>normalizeInspectorValue(prop,bad),undefined,bad);
  assert.equal(backgroundImageValue({backgroundImage:bad}),'none');
 }
 assert.equal(backgroundImageValue({backgroundImage:gradient}),gradient);
 assert.equal(backgroundImageValue({backgroundImage:'none',background:gradient}),'none');
 assert.equal(legacyBackgroundGradient(gradient),'','legacy shorthand promotion stays allowlisted');
 assert.throws(()=>formatInspectorGradient({angle:'',stops:parseInspectorGradient(gradient).stops}));
});
test('bounded shadow stack parsing, ordering and strict input',()=>{
 const prop=getProperty('shadow.box');
 const layers=parseInspectorShadows(stack);
 assert.equal(layers.length,3);assert.equal(layers[1].inset,true);assert.equal(layers[2].x,-8);
 assert.equal(formatInspectorShadows(layers),stack);assert.equal(normalizeInspectorValue(prop,stack),stack);
 assert.equal(formatInspectorShadows(layers.toReversed()),stack.split(', ').toReversed().join(', '));
 assert.deepEqual(parseInspectorShadows('none'),[]);assert.equal(formatInspectorShadows([]),'none');
 for(const bad of [stack+', 0 0 0 #000, 0 0 0 #fff','none, 0 0 0 #fff','0 0 2px #000,','0 0 2px #000, url(/private)','0 0 2px #000; color:red','0 0 -2px #000','0 0 2px #000, 513px 0 2px #000']){
  assert.equal(parseInspectorShadows(bad),null,bad);assert.throws(()=>normalizeInspectorValue(prop,bad));
 }
});
test('gradient and shadow stacks use responsive command/history/style snapshots and safe state CSS',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root}});
 const id=state.selection.primaryId;
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'tablet',patch:{backgroundImage:gradient,boxShadow:stack}}});
 let node=activePage(state).nodes[id];
 assert.equal(validateInspectorStyleContract(node),true);
 assert.equal(captureStyleSnapshot(node).responsive.tablet.backgroundImage,gradient);
 assert.equal(captureStyleSnapshot(node).responsive.tablet.boxShadow,stack);
 node={...node,metadata:{...node.metadata,stateVersion:1},states:normalizeStatePatch(node,'hover','tablet',{backgroundImage:gradient,boxShadow:stack})};
 const css=buildStateStyles({nodes:{[id]:node}},'tablet');
 assert.ok(css.includes('background-image:'+gradient+'!important;'));assert.ok(css.includes('box-shadow:'+stack+'!important;'));
 execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[id].responsive.tablet.backgroundImage,undefined);
 execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[id].responsive.tablet.backgroundImage,gradient);
 assert.equal(activePage(state).nodes[id].responsive.tablet.boxShadow,stack);
});

import {ADVANCED_VISUAL_PROPERTY_IDS,ADVANCED_VISUAL_STYLE_KEYS,isAllowlistedAdvancedVisualStyle,listProperties} from '../core/property-registry.js';
import {applyNodeStyle,resolveNodeStyle,STYLE_MAP} from '../core/canvas-engine.js';
import {applyStyleSnapshot,STYLE_SNAPSHOT_PROPERTIES} from '../core/style-snapshot.js';

const brandEffects={
 transformOrigin:'0% 0%',translate:'0px -8px',backdropFilter:'blur(12px) saturate(1.4)',mixBlendMode:'multiply',
 backgroundBlendMode:'soft-light',isolation:'isolate',textDecorationThickness:'3px',textUnderlineOffset:'6px'
};
test('new native visual effects expose finite localized responsive controls and reject arbitrary CSS',()=>{
 assert.deepEqual(ADVANCED_VISUAL_STYLE_KEYS,Object.keys(brandEffects));
 assert.equal(ADVANCED_VISUAL_PROPERTY_IDS.length,8);
 assert.equal(listProperties({nodeType:'root'}).filter(p=>ADVANCED_VISUAL_STYLE_KEYS.includes(p.key)).length,0);
 for(const id of ADVANCED_VISUAL_PROPERTY_IDS){
   const p=getProperty(id);
   assert.equal(p.type,'select');assert.equal(p.command,'responsive.set');assert.equal(p.responsive,true);
   assert.equal(STYLE_MAP[p.key],p.key);
   assert.ok(p.options.includes(p.defaultValue));
   for(const option of p.options){
     assert.equal(normalizeInspectorValue(p,option),option);
     assert.equal(isAllowlistedAdvancedVisualStyle(p.key,option,'text'),true);
     assert.equal(isAllowlistedAdvancedVisualStyle(p.key,option,'root'),false);
   }
   for(const value of ['url(/private)','none; color: red','calc(20px * 20)','var(--custom)',{},123]){
     assert.throws(()=>normalizeInspectorValue(p,value),undefined,p.key);
     assert.equal(isAllowlistedAdvancedVisualStyle(p.key,value,'text'),false);
   }
 }
 for(const ratio of ['21 / 9','9 / 16','3 / 2','2 / 3','4 / 5'])assert.equal(normalizeInspectorValue(getProperty('size.aspectRatio'),ratio),ratio);
 for(const preset of ['brightness(.75)','saturate(.6)','saturate(1.5)','hue-rotate(25deg)','hue-rotate(180deg)','contrast(1.2) saturate(1.3)'])assert.equal(normalizeInspectorValue(getProperty('filter.effect'),preset),preset);
});
test('advanced brand design styles share rendering, inheritance, reset and atomic history',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root,authored:true}});
 const id=state.selection.primaryId,node=()=>activePage(state).nodes[id];
 const update=(device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId:id,device,patch}});
 update('desktop',brandEffects);
 update('tablet',{backdropFilter:'blur(4px)',textUnderlineOffset:'4px'});
 update('mobile',{translate:'16px 0px',isolation:'auto'});
 const subset=values=>Object.fromEntries(ADVANCED_VISUAL_STYLE_KEYS.map(key=>[key,values[key]]));
 assert.deepEqual(subset(resolveNodeStyle(node(),'desktop')),brandEffects);
 const tablet={...brandEffects,backdropFilter:'blur(4px)',textUnderlineOffset:'4px'};
 const mobile={...tablet,translate:'16px 0px',isolation:'auto'};
 const canvas={style:{}};applyNodeStyle(canvas,node(),'mobile');
 assert.deepEqual(subset(canvas.style),mobile);
 assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),mobile);
 assert.equal(validateInspectorStyleContract(node()),true);
 execute(state,{type:'history.undo'});assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),tablet);
 execute(state,{type:'history.redo'});assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),mobile);
 update('mobile',{translate:undefined,isolation:null});assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),tablet);
 assert.equal(validateInspectorStyleContract(node()),true);
 assert.equal(node().metadata.inspectorStyleContract.fields.includes('mobile:translate'),false);
 const before=structuredClone(state.document);
 assert.throws(()=>update('mobile',{translate:'none',backdropFilter:'url(/private)'}));
 assert.deepEqual(state.document,before,'an invalid field rejects the complete style write');
 const legacy=structuredClone(node());
 legacy.responsive.mobile={backdropFilter:'url(/private)',textUnderlineOffset:'-9999px'};
 assert.deepEqual(subset(resolveNodeStyle(legacy,'mobile')),tablet,'invalid imported overrides cannot mask valid wider breakpoints');
 legacy.responsive.mobile=Object.create({translate:'16px 0px'});
 assert.equal(resolveNodeStyle(legacy,'mobile').translate,brandEffects.translate,'inherited prototype values cannot become authored styles');
 const rootStyle=resolveNodeStyle({type:'root',style:brandEffects});
 for(const key of ADVANCED_VISUAL_STYLE_KEYS)assert.equal(rootStyle[key],undefined);
 for(const key of ADVANCED_VISUAL_STYLE_KEYS)assert.equal(resolveNodeStyle({type:'text',style:{[key]:'url(/private)'}})[key],undefined);
});
test('appearance snapshots retain safe advanced effects, reset stale contract markers and preserve visual geometry',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 const add=()=>{execute(state,{type:'element.add',payload:{type:'text',parentId:root,authored:true}});return state.selection.primaryId;};
 const source=add(),target=add();
 const update=(nodeId,device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId,device,patch}});
 const targetNode=()=>activePage(state).nodes[target];
 update(source,'desktop',{...brandEffects,filter:'saturate(1.5)'});update(source,'tablet',{textDecorationThickness:'4px'});
 update(target,'desktop',{translate:'-8px 0px',transformOrigin:'50% 50%',backdropFilter:'blur(4px)',width:'320px'});
 update(target,'mobile',{mixBlendMode:'overlay'});
 const snapshot=captureStyleSnapshot(activePage(state).nodes[source]);
 for(const [key,value] of Object.entries(brandEffects))assert.equal(snapshot.responsive.desktop[key],STYLE_SNAPSHOT_PROPERTIES.includes(key)?value:undefined);
 assert.equal(snapshot.responsive.desktop.filter,'saturate(1.5)');
 const before=structuredClone(targetNode());
 execute(state,{type:'style.snapshot.apply',payload:{nodeId:target,snapshot}});
 const copied=targetNode();
 assert.equal(copied.responsive.desktop.width,'320px');
 assert.equal(copied.responsive.desktop.translate,'-8px 0px');assert.equal(copied.responsive.desktop.transformOrigin,'50% 50%');
 assert.equal(copied.responsive.desktop.backdropFilter,brandEffects.backdropFilter);
 assert.equal(copied.responsive.desktop.filter,'saturate(1.5)');
 assert.equal(copied.responsive.mobile.mixBlendMode,undefined);
 assert.equal(copied.metadata.inspectorStyleContract.fields.includes('mobile:mixBlendMode'),false);
 assert.equal(copied.metadata.inspectorStyleContract.fields.includes('tablet:textDecorationThickness'),true);
 assert.equal(validateInspectorStyleContract(copied),true);
 execute(state,{type:'history.undo'});assert.deepEqual(targetNode(),before);
 execute(state,{type:'history.redo'});assert.deepEqual(targetNode(),copied);
 const invalid={type:'text',id:'legacy',style:{backdropFilter:'url(/private)',filter:'url(/private)',mixBlendMode:'bogus'}};
 assert.deepEqual(captureStyleSnapshot(invalid).style,{});
 assert.deepEqual(applyStyleSnapshot({type:'text',style:{}},{...snapshot,style:invalid.style}).style,{});
 const rootSnapshot=applyStyleSnapshot({type:'root',style:{}},snapshot);
 for(const key of ADVANCED_VISUAL_STYLE_KEYS)assert.equal(rootSnapshot.responsive.desktop[key],undefined);
});

test('all registered visual and layout style fields can be tracked across the four authored scopes',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 const contexts=[];
 for(const mode of ['flex','grid']){
  execute(state,{type:'element.add',payload:{type:'section',parentId:root,authored:true,style:{display:mode}}});
  const parentId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:'section',parentId,authored:true,style:{display:mode}}});
  contexts.push({mode,parentId,nodeId:state.selection.primaryId});
 }
 const allProperties=listProperties({nodeType:'section'}).filter(property=>property.responsive);
 const authored=[];
 for(const {mode,parentId,nodeId} of contexts){
  const node=activePage(state).nodes[nodeId],parent=activePage(state).nodes[parentId];
  const properties=allProperties.filter(property=>!property.layoutContext||isLayoutPropertyRelevant(property,node,parent,'desktop'));
  const patch=Object.fromEntries(properties.map(property=>{
    let value;
    for(const candidate of [property.defaultValue,...property.options||[],'#123456','none','0','1','1px','1deg','normal','1rem','Georgia']){
      try{if(candidate!==undefined){value=normalizeInspectorValue(property,candidate);if(value!==undefined&&value!==null&&value!=='')break;}}catch{}
    }
    assert.ok(value,property.id);return [property.key,value];
  }));
  patch.display=mode;
  execute(state,{type:'style.set',payload:{nodeId,patch}});
  for(const device of ['desktop','tablet','mobile'])execute(state,{type:'responsive.set',payload:{nodeId,device,patch}});
  const updated=activePage(state).nodes[nodeId];
  assert.equal(updated.metadata.inspectorStyleContract.fields.length,properties.length*4,`${mode} fields are tracked at all four scopes`);
  assert.equal(validateInspectorStyleContract(updated),true,`${mode} contextual values satisfy the authored-style contract`);
  authored.push(...properties.map(property=>property.id));
 }
 assert.equal(new Set(authored).size,allProperties.length,'the Flex and Grid fixtures cover the full shared registry');
 assert.ok(contexts.reduce((count,context)=>count+activePage(state).nodes[context.nodeId].metadata.inspectorStyleContract.fields.length,0)>280,'new fields exceed the previous fixed marker cap');
 const node=activePage(state).nodes[contexts[0].nodeId],duplicate=structuredClone(node);
 duplicate.metadata.inspectorStyleContract.fields.push(duplicate.metadata.inspectorStyleContract.fields[0]);
 assert.equal(validateInspectorStyleContract(duplicate),false);
});

test('professional flow, scroll snap, logical spacing and typography controls are typed across viewport scopes',async()=>{
 const {STRICT_DESIGN_STYLE_KEYS,isAllowlistedDesignControlStyle}=await import('../core/property-registry.js');
 const {validateDraftStructure,validatePublishDocument}=await import('../../../src/core/editor-validation.ts');
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'section',parentId:root,authored:true}});
 const container=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:container,authored:true,props:{text:'Longer article content'}}});
 const child=state.selection.primaryId;
 const page=()=>activePage(state),node=id=>page().nodes[id],write=(nodeId,device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId,device,patch}});
 const layout={display:'grid',gridAutoFlow:'column',overflowX:'auto',overflowY:'hidden',scrollSnapType:'x proximity',scrollPadding:'24px',paddingInline:'32px',paddingBlock:'16px'};
 const appearance={scrollSnapAlign:'center',scrollSnapStop:'always',scrollMargin:'8px',marginInline:'auto',marginBlock:'12px',wordBreak:'break-all',hyphens:'manual',borderStyle:'solid',borderWidth:'1px',borderTopWidth:'4px',borderRightWidth:'3px',borderBottomWidth:'8px',borderLeftWidth:'0'};
 assert.equal(STRICT_DESIGN_STYLE_KEYS.length,72);
 write(container,'desktop',layout);write(child,'desktop',appearance);
 write(container,'tablet',{gridAutoFlow:'row',scrollSnapType:'y proximity',paddingInline:'16px'});
 write(child,'mobile',{wordBreak:'normal',hyphens:'auto',scrollSnapAlign:'start',borderTopWidth:'2px'});
 const canvas={style:{}},childCanvas={style:{}};
 applyNodeStyle(canvas,node(container),'mobile');applyNodeStyle(childCanvas,node(child),'mobile');
 for(const [key,value] of Object.entries({...layout,gridAutoFlow:'row',scrollSnapType:'y proximity',paddingInline:'16px'}))assert.equal(canvas.style[key],value,key);
 for(const [key,value] of Object.entries({...appearance,wordBreak:'normal',hyphens:'auto',scrollSnapAlign:'start',borderTopWidth:'2px'}))assert.equal(childCanvas.style[key],value,key);
 assert.ok(Object.keys(canvas.style).indexOf('padding')<Object.keys(canvas.style).indexOf('paddingInline')||!Object.hasOwn(canvas.style,'padding'));
 assert.ok(Object.keys(childCanvas.style).indexOf('borderWidth')<Object.keys(childCanvas.style).indexOf('borderTopWidth'));
 const snapshot=captureStyleSnapshot(node(child));
 assert.equal(snapshot.responsive.desktop.wordBreak,'break-all');assert.equal(snapshot.responsive.desktop.borderTopWidth,'4px');
 assert.equal(snapshot.responsive.desktop.scrollSnapAlign,undefined,'appearance copying cannot change scroll navigation');
 assert.equal(captureStyleSnapshot({id:'invalid',type:'text',style:{hyphens:'url(/private)',borderTopWidth:'999999px'}}).style.hyphens,undefined);
 assert.ok(!listProperties({nodeType:'root'}).some(p=>STRICT_DESIGN_STYLE_KEYS.includes(p.key)));
 assert.ok(!listProperties({nodeType:'text'}).some(p=>p.key==='scrollSnapType'||p.key==='gridAutoFlow'));
 assert.equal(isAllowlistedDesignControlStyle('gridAutoFlow','row','text'),false);
 const before=structuredClone(state.document);
 assert.throws(()=>write(root,'desktop',{overflowX:'scroll'}),'root keeps normal document scrolling');
 assert.throws(()=>write(child,'mobile',{scrollSnapType:'x mandatory'}),'only a real layout container can define snap type');
 assert.deepEqual(state.document,before);
 assert.throws(()=>write(child,'mobile',{wordBreak:'url(/private)',hyphens:'manual'}));assert.deepEqual(state.document,before);
 write(child,'mobile',{wordBreak:undefined,hyphens:undefined});
 assert.equal(resolveNodeStyle(node(child),'mobile').wordBreak,'break-all');
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.equal(resolveNodeStyle(node(child),'mobile').wordBreak,'break-all');
 execute(state,{type:'style.set',payload:{nodeId:child,patch:{wordBreak:'keep-all'}}});
 assert.equal(node(child).style.wordBreak,'keep-all');
 execute(state,{type:'style.set',payload:{nodeId:child,patch:{wordBreak:undefined}}});
 assert.equal(Object.hasOwn(node(child).style,'wordBreak'),false);
 assert.equal(validateDraftStructure(state.document,page().id),null);
 assert.equal(validatePublishDocument(state.document,page().id),null);
 const forged=structuredClone(state.document);const invalid=forged.pages[page().id].nodes[child];
 delete invalid.metadata.inspectorStyleContract;invalid.responsive.mobile.wordBreak='url(/private)';
 assert.equal(resolveNodeStyle(invalid,'mobile').wordBreak,'break-all','invalid imported overrides cannot mask safe wider values');
 assert.equal(validateDraftStructure(forged,page().id),'INVALID_INSPECTOR_STYLE');
 assert.equal(validatePublishDocument(forged,page().id),'INVALID_INSPECTOR_STYLE');
 invalid.responsive.mobile.wordBreak='keep-all';invalid.style.scrollSnapType='x mandatory';
 assert.equal(validateDraftStructure(forged,page().id),'INVALID_INSPECTOR_STYLE','container-only controls cannot be forged onto content');
});

test('grid alignment, implicit tracks, edge decoration and numeric typography use typed responsive commands and strict imported style admission',async()=>{
 const {STRICT_DESIGN_STYLE_KEYS,isAllowlistedDesignControlStyle}=await import('../core/property-registry.js');
 const {validateDraftStructure,validatePublishDocument}=await import('../../../src/core/editor-validation.ts');
 const state=createEditorState(createDocument()),page=()=>activePage(state),root=page().rootId;
 const add=(type,parentId)=>{execute(state,{type:'element.add',payload:{type,parentId}});return state.selection.primaryId};
 const container=add('grid',root),child=add('heading',container),sibling=add('heading',container);
 const node=id=>page().nodes[id],write=(id,device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId:id,device,patch}});
 const layout={alignContent:'center',justifyItems:'stretch',gridAutoRows:'minmax(80px, auto)',gridAutoColumns:'240px'};
 const appearance={backgroundOrigin:'content-box',backgroundClip:'padding-box',fontVariantNumeric:'lining-nums tabular-nums',fontKerning:'none',textDecoration:'underline',textDecorationStyle:'wavy',textDecorationColor:'#12345678',borderStyle:'solid',borderColor:'#112233',borderTopStyle:'dashed',borderRightStyle:'double',borderBottomStyle:'dotted',borderLeftStyle:'solid',borderTopColor:'#abcdef',borderRightColor:'#aabbccdd',borderBottomColor:'transparent',borderLeftColor:'#aef'};
 write(container,'desktop',layout);write(child,'desktop',{...appearance,justifySelf:'end'});
 write(container,'tablet',{justifyItems:'center',gridAutoColumns:'160px'});
 write(child,'mobile',{borderTopColor:'#fedcba',textDecorationStyle:'double'});
 const c={style:{}},n={style:{}};applyNodeStyle(c,node(container),'mobile');applyNodeStyle(n,node(child),'mobile');
 for(const [key,value] of Object.entries({...layout,justifyItems:'center',gridAutoColumns:'160px'}))assert.equal(c.style[key],value,key);
 for(const [key,value] of Object.entries({...appearance,borderTopColor:'#fedcba',textDecorationStyle:'double',justifySelf:'end'}))assert.equal(n.style[key],value,key);
 for(const [general,edge] of [['borderStyle','borderTopStyle'],['borderColor','borderTopColor'],['textDecoration','textDecorationStyle']])assert.ok(Object.keys(n.style).indexOf(general)<Object.keys(n.style).indexOf(edge),general);
 assert.equal(getProperty('grid.justifySelf').layoutContext.parentModes[0],'grid');
 assert.equal(isAllowlistedDesignControlStyle('gridAutoRows','80px','text'),false);
 assert.equal(isAllowlistedDesignControlStyle('borderTopColor','#12','heading'),false);
 const before=structuredClone(state.document);
 for(const patch of [{borderTopColor:'url(/private)'},{borderLeftStyle:'groove'},{fontKerning:'auto;display:none'},{backgroundClip:'text'},{textDecorationColor:'var(--creator-colors-primary,#777)'}]){
  assert.throws(()=>write(child,'mobile',patch));
  assert.deepEqual(state.document,before);
 }
 assert.throws(()=>write(child,'mobile',{justifySelf:'center',gridAutoRows:'80px'}));
 assert.throws(()=>write(root,'mobile',{borderTopColor:'#fff'}));
 assert.deepEqual(state.document,before);
 const snap=captureStyleSnapshot(node(child));
 assert.equal(snap.responsive.desktop.borderTopColor,'#abcdef');assert.equal(snap.responsive.desktop.justifySelf,undefined);
 const pasted=applyStyleSnapshot(node(sibling),snap);assert.equal(pasted.style.borderTopColor,undefined);assert.equal(pasted.responsive.desktop.borderTopColor,'#abcdef');assert.equal(pasted.responsive.mobile.borderTopColor,'#fedcba');assert.equal(pasted.responsive.desktop.justifySelf,undefined);
 assert.equal(validateInspectorStyleContract(node(child)),true);
 assert.equal(validateDraftStructure(state.document,page().id),null);
 assert.equal(validatePublishDocument(state.document,page().id),null);
 write(child,'mobile',{borderTopColor:undefined,textDecorationStyle:null});assert.equal(resolveNodeStyle(node(child),'mobile').borderTopColor,'#abcdef');
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.equal(resolveNodeStyle(node(child),'mobile').textDecorationStyle,'wavy');
 const forged=structuredClone(state.document),invalid=forged.pages[page().id].nodes[child];
 delete invalid.metadata.inspectorStyleContract;invalid.responsive.mobile.borderTopColor='red;position:fixed';
 assert.equal(resolveNodeStyle(invalid,'mobile').borderTopColor,'#abcdef');
 assert.equal(validateDraftStructure(forged,page().id),'INVALID_INSPECTOR_STYLE');
 assert.equal(validatePublishDocument(forged,page().id),'INVALID_INSPECTOR_STYLE');
 invalid.responsive.mobile.borderTopColor='#123';invalid.style.gridAutoRows='80px';
 assert.equal(validateDraftStructure(forged,page().id),'INVALID_INSPECTOR_STYLE');
 assert.equal(STRICT_DESIGN_STYLE_KEYS.length,72);
});

test('logical side spacing and plain-text truncation are responsive, lossless, typed and isolated from rich text/containers',async()=>{
 const {textPresentationStyle}=await import('../core/canvas-engine.js');
 const {validateDraftStructure,validatePublishDocument}=await import('../../../src/core/editor-validation.ts');
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'section',parentId:root,authored:true}});
 const section=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:section,authored:true,props:{text:'Teljes hosszú tartalom, sosem változik.'}}});
 const id=state.selection.primaryId,page=()=>activePage(state),node=()=>page().nodes[id];
 const write=(nodeId,device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId,device,patch}});
 const full=node().props.text;
 write(id,'desktop',{direction:'rtl',marginInline:'8px',marginInlineStart:'20px',marginBlockEnd:'16px',paddingBlock:'12px',paddingBlockEnd:'24px',fontOpticalSizing:'none',fontVariantCaps:'small-caps',fontVariantLigatures:'none',textAlignLast:'center',whiteSpace:'pre-wrap',lineClamp:'3'});
 write(id,'tablet',{lineClamp:'2',paddingBlockEnd:'8px'});
 write(id,'mobile',{lineClamp:'1',textOverflow:'clip',marginInlineStart:'4px'});
 const mobile=resolveNodeStyle(node(),'mobile'),tablet=resolveNodeStyle(node(),'tablet');
 assert.deepEqual(textPresentationStyle(node(),mobile),{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'clip'});
 assert.deepEqual(textPresentationStyle(node(),tablet),{whiteSpace:'normal',overflow:'hidden',display:'-webkit-box',WebkitBoxOrient:'vertical',WebkitLineClamp:'2'});
 write(id,'desktop',{whiteSpace:'normal',lineClamp:'none',textOverflow:undefined});
 assert.deepEqual(textPresentationStyle(node(),resolveNodeStyle(node(),'desktop')),{whiteSpace:'normal'},'normal wrapping has no truncation styles');
 write(id,'desktop',{textOverflow:'clip'});
 assert.deepEqual(textPresentationStyle(node(),resolveNodeStyle(node(),'desktop')),{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'clip'});
 write(id,'desktop',{textOverflow:'ellipsis'});
 assert.deepEqual(textPresentationStyle(node(),resolveNodeStyle(node(),'desktop')),{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'});
 write(id,'desktop',{lineClamp:'2'});
 assert.deepEqual(textPresentationStyle(node(),resolveNodeStyle(node(),'desktop')),{whiteSpace:'normal',overflow:'hidden',display:'-webkit-box',WebkitBoxOrient:'vertical',WebkitLineClamp:'2'},'multi-line clamp takes priority over an ellipsis setting');
 write(id,'desktop',{lineClamp:'none',textOverflow:undefined,whiteSpace:'normal'});
 assert.equal(node().props.text,full);
 const c={style:{}};applyNodeStyle(c,node(),'mobile');
 assert.equal(c.style.marginInlineStart,'4px');assert.equal(c.style.paddingBlockEnd,'8px');
 assert.equal(c.style.direction,'rtl');assert.equal(c.style.fontVariantCaps,'small-caps');assert.equal(c.style.fontVariantLigatures,'none');
 assert.equal(c.style.lineClamp,undefined);assert.equal(c.style.textOverflow,undefined);
 assert.ok(Object.keys(c.style).indexOf('marginInline')<Object.keys(c.style).indexOf('marginInlineStart'));
 assert.ok(Object.keys(c.style).indexOf('paddingBlock')<Object.keys(c.style).indexOf('paddingBlockEnd'));
 const snap=captureStyleSnapshot(node());
 assert.equal(snap.responsive.mobile.lineClamp,'1');assert.equal(snap.responsive.desktop.marginInlineStart,'20px');
 assert.equal(validateDraftStructure(state.document,page().id),null);
 assert.equal(validatePublishDocument(state.document,page().id),null);
 const before=structuredClone(state.document);
 for(const patch of [{lineClamp:'999'},{whiteSpace:'nowrap;display:none'},{textOverflow:'url(/private)'},{marginInlineStart:'calc(1px + 1%)'},{fontVariantCaps:'bad'}]){assert.throws(()=>write(id,'mobile',patch));assert.deepEqual(state.document,before);}
 assert.throws(()=>write(section,'desktop',{lineClamp:'2'}));
 const forged=structuredClone(state.document),invalid=forged.pages[page().id].nodes[id];delete invalid.metadata.inspectorStyleContract;invalid.responsive.mobile.lineClamp='999';
 assert.equal(resolveNodeStyle(invalid,'mobile').lineClamp,'2');assert.equal(validateDraftStructure(forged,page().id),'INVALID_INSPECTOR_STYLE');
 assert.deepEqual(textPresentationStyle({type:'richtext'},{lineClamp:'2'}),{});
 write(id,'mobile',{lineClamp:'none',textOverflow:undefined,whiteSpace:'break-spaces'});assert.deepEqual(textPresentationStyle(node(),resolveNodeStyle(node(),'mobile')),{whiteSpace:'break-spaces'});
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.equal(node().props.text,full);
});

test('logical sizing and writing mode use strict responsive fields, preserve physical fallback, and reject forged styles',async()=>{
 const {validateDraftStructure,validatePublishDocument}=await import('../../../src/core/editor-validation.ts');
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'section',parentId:root,authored:true}});
 const id=state.selection.primaryId,read=()=>activePage(state).nodes[id];
 const write=(nodeId,device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId,device,patch}});
 write(id,'desktop',{width:'240px',height:'100px',inlineSize:'220px',blockSize:'120px',minInlineSize:'0',maxInlineSize:'none',minBlockSize:'80px',maxBlockSize:'240px',writingMode:'horizontal-tb'});
 write(id,'tablet',{writingMode:'vertical-rl',inlineSize:'150px'});
 write(id,'mobile',{blockSize:'clamp(80px, 30vw, 160px)'});
 const resolved=resolveNodeStyle(read(),'mobile');
 assert.equal(resolved.width,'240px');assert.equal(resolved.inlineSize,'150px');assert.equal(resolved.writingMode,'vertical-rl');
 const canvas={style:{}};applyNodeStyle(canvas,read(),'mobile');
 assert.equal(canvas.style.blockSize,'clamp(80px, 30vw, 160px)');
 assert.ok(Object.keys(canvas.style).indexOf('height')<Object.keys(canvas.style).indexOf('blockSize'));
 assert.equal(canvas.style.minBlockSize,'80px');assert.equal(canvas.style.maxInlineSize,'none');
 assert.equal(validateDraftStructure(state.document,activePage(state).id),null);
 assert.equal(validatePublishDocument(state.document,activePage(state).id),null);
 const before=structuredClone(state.document);
 for(const patch of [{inlineSize:'22'},{inlineSize:'-1px'},{maxBlockSize:'url(x)'},{writingMode:'initial'},{minInlineSize:'auto'},{blockSize:'calc(1px + 1%)'},{blockSize:'20px;position:fixed'}]){
   assert.throws(()=>write(id,'mobile',patch));assert.deepEqual(state.document,before);
 }
 assert.throws(()=>write(root,'mobile',{inlineSize:'10px'}));
 const invalid=structuredClone(state.document),invalidNode=invalid.pages[activePage(state).id].nodes[id];
 delete invalidNode.metadata.inspectorStyleContract;invalidNode.responsive.mobile.inlineSize='22';
 assert.equal(resolveNodeStyle(invalidNode,'mobile').inlineSize,'150px');
 assert.equal(validateDraftStructure(invalid,activePage(state).id),'INVALID_INSPECTOR_STYLE');
 const snapshot=captureStyleSnapshot(read());
 for(const key of ['inlineSize','blockSize','minInlineSize','maxInlineSize','minBlockSize','maxBlockSize','writingMode']){
   assert.equal(snapshot.responsive.desktop[key],undefined,'appearance clipboard never changes layout axes');
 }
 execute(state,{type:'history.undo'});assert.equal(resolveNodeStyle(read(),'mobile').blockSize,'120px');
 execute(state,{type:'history.redo'});assert.equal(resolveNodeStyle(read(),'mobile').blockSize,resolved.blockSize);
});

test('logical scroll offsets and text outlines share validated responsive, save/publish and renderer style contracts',async()=>{
 const {resolveNodeStyle,applyNodeStyle,STYLE_MAP}=await import('../core/canvas-engine.js');
 const {listProperties}=await import('../core/property-registry.js');
 const {validateDraftStructure,validatePublishDocument}=await import('../../../src/core/editor-validation.ts');
 const state=createEditorState(createDocument()),page=()=>activePage(state),root=page().rootId;
 execute(state,{type:'element.add',payload:{type:'section',parentId:root,authored:true}});const section=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'heading',parentId:section,authored:true,props:{text:'Outlined title'}}});const heading=state.selection.primaryId;
 const write=(nodeId,device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId,device,patch}});
 const padding={scrollPaddingInlineStart:'8px',scrollPaddingInlineEnd:'12px',scrollPaddingBlockStart:'24px',scrollPaddingBlockEnd:'32px'};
 const margin={scrollMarginInlineStart:'4px',scrollMarginInlineEnd:'8px',scrollMarginBlockStart:'16px',scrollMarginBlockEnd:'48px'};
 const stroke={webkitTextStrokeWidth:'2px',webkitTextStrokeColor:'#ef4444',paintOrder:'stroke fill',textOrientation:'upright'};
 write(section,'desktop',{overflowY:'auto',scrollPadding:'4px',...padding});
 write(heading,'desktop',{scrollMargin:'0',...margin,...stroke});
 write(section,'tablet',{scrollPaddingBlockStart:'64px'});write(heading,'tablet',{webkitTextStrokeWidth:'1px'});
 write(heading,'mobile',{webkitTextStrokeColor:'#ffffff',textOrientation:'sideways'});
 const node=id=>page().nodes[id],canvas={style:{}},title={style:{}};
 applyNodeStyle(canvas,node(section),'mobile');applyNodeStyle(title,node(heading),'mobile');
 assert.equal(canvas.style.scrollPadding,'4px');assert.equal(canvas.style.scrollPaddingBlockStart,'64px');
 assert.ok(Object.keys(canvas.style).indexOf('scrollPadding')<Object.keys(canvas.style).indexOf('scrollPaddingBlockStart'));
 assert.equal(title.style.WebkitTextStrokeWidth,'1px');assert.equal(title.style.WebkitTextStrokeColor,'#ffffff');assert.equal(title.style.paintOrder,'stroke fill');assert.equal(title.style.textOrientation,'sideways');
 assert.equal(title.style.scrollMarginBlockEnd,'48px');
 for(const key of [...Object.keys(padding),...Object.keys(margin),...Object.keys(stroke)])assert.ok(STYLE_MAP[key],key+' shares public style map');
 const css={};applyNodeStyle({style:{setProperty:(name,value)=>css[name]=value}},node(heading),'mobile');
 assert.deepEqual(css,{'-webkit-text-stroke-width':'1px','-webkit-text-stroke-color':'#ffffff'});
 const snapshot=captureStyleSnapshot(node(heading));assert.equal(snapshot.responsive.desktop.webkitTextStrokeWidth,'2px');assert.equal(snapshot.responsive.mobile.webkitTextStrokeColor,'#ffffff');
 assert.equal(snapshot.responsive.desktop.scrollMarginBlockEnd,undefined,'appearance clipboard excludes scroll navigation');
 assert.ok(!listProperties({nodeType:'image'}).some(p=>p.key==='webkitTextStrokeWidth'));
 assert.ok(!listProperties({nodeType:'heading'}).some(p=>p.key==='scrollPaddingBlockStart'));
 const before=structuredClone(state.document);
 for(const [id,patch] of [[heading,{webkitTextStrokeWidth:'10px'}],[heading,{webkitTextStrokeColor:'url(/private)'}],[heading,{canvasStroke:'bad',paintOrder:'fill markers'}],[heading,{scrollPaddingInlineStart:'8px'}],[section,{scrollPaddingBlockStart:'-1px'}],[section,{webkitTextStrokeWidth:'1px'}]]){
   assert.throws(()=>write(id,'mobile',patch));assert.deepEqual(state.document,before);
 }
 assert.equal(validateDraftStructure(state.document,page().id),null);
 assert.equal(validatePublishDocument(state.document,page().id),null);
 const reloaded=JSON.parse(JSON.stringify(state.document));assert.equal(validateDraftStructure(reloaded,page().id),null);
 const forged=reloaded.pages[page().id].nodes[heading];delete forged.metadata.inspectorStyleContract;forged.responsive.mobile.webkitTextStrokeWidth='999px';
 assert.equal(resolveNodeStyle(forged,'mobile').webkitTextStrokeWidth,'1px');
 assert.equal(validatePublishDocument(reloaded,page().id),'INVALID_INSPECTOR_STYLE');
 write(heading,'mobile',{webkitTextStrokeColor:undefined,textOrientation:undefined});assert.equal(resolveNodeStyle(node(heading),'mobile').webkitTextStrokeColor,'#ef4444');
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'history.redo'});assert.equal(resolveNodeStyle(node(heading),'mobile').textOrientation,'upright');
});
