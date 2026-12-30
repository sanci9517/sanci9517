import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261205-studio-tools-v1';
import {execute} from '../core/commands.js?v=20261205-studio-tools-v1';
import {LAYOUT_TYPES,LAYOUT_PRESETS,isManagedLayout,isLayoutPropertyRelevant,explicitGridColumnCount,gridPlacementExceedsColumns} from '../core/layout-presets.js?v=20261205-studio-tools-v1';
import {resolveNodeStyle} from '../core/canvas-engine.js?v=20261205-studio-tools-v1';
import {getProperty,listProperties} from '../core/property-registry.js?v=20261205-studio-tools-v1';
import {normalizeInspectorValue} from '../core/property-values.js?v=20261205-studio-tools-v1';
import {validateInspectorStyleContract} from '../core/inspector-style-contract.js';

function fixture(){
  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:'container',parentId:activePage(state).rootId,props:{text:'Megőrzendő'},style:{width:'320px',color:'#123456'}}});
  const id=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:'text',parentId:id,props:{text:'Gyermek'}}});
  return {state,id,childId:state.selection.primaryId};
}

test('responsive layout recipes preserve content, geometry, descendants and history boundaries',()=>{
  const {state,id,childId}=fixture();
  const before=structuredClone(activePage(state).nodes);
  const count=state.history.past.length;
  execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'cards'}});
  let node=activePage(state).nodes[id];
  assert.equal(state.history.past.length,count+1);
  assert.deepEqual(node.style,before[id].style);assert.deepEqual(node.props,before[id].props);
  assert.deepEqual(node.children,[childId]);assert.deepEqual(activePage(state).nodes[childId],before[childId]);
  assert.equal(resolveNodeStyle(node,'desktop').gridTemplateColumns,'repeat(3, minmax(0, 1fr))');
  assert.equal(resolveNodeStyle(node,'tablet').gridTemplateColumns,'repeat(2, minmax(0, 1fr))');
  assert.equal(resolveNodeStyle(node,'mobile').gridTemplateColumns,'1fr');
  assert.equal(isManagedLayout(node),true);
  execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes,before);
  execute(state,{type:'history.redo'});assert.equal(isManagedLayout(activePage(state).nodes[id]),true);
  for(const preset of LAYOUT_PRESETS){
    execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:preset.id}});
    node=activePage(state).nodes[id];
    for(const device of ['desktop','tablet','mobile'])for(const [key,value] of Object.entries(node.responsive[device])){
      const property=listProperties().find(item=>item.key===key);assert.ok(property,key);
      assert.equal(normalizeInspectorValue(property,value),value,`${preset.id}/${device}/${key}`);
    }
  }
});

test('automatic child placement is scoped to one device, atomic with locks and undoable',()=>{
  const {state,id,childId}=fixture();
  execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'split'}});
  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'desktop',patch:{gridColumn:'2',width:'120px',order:'1'}}});
  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'mobile',patch:{gridColumn:'2',width:'80px',x:'8px',order:'-1'}}});
  const before=structuredClone(activePage(state).nodes[childId]);
  execute(state,{type:'layout.children.auto',payload:{nodeId:id,device:'mobile'}});
  const node=activePage(state).nodes[childId];assert.equal(node.responsive.mobile.gridColumn,'auto');assert.equal(node.responsive.mobile.order,'0','automatic placement restores the natural visual order for this breakpoint');
  assert.equal(node.responsive.mobile.width,'80px');assert.equal(node.responsive.mobile.x,'8px');assert.deepEqual(node.responsive.desktop,before.responsive.desktop);assert.deepEqual(node.props,before.props);
  execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[childId],before);
  execute(state,{type:'element.add',payload:{type:'text',parentId:id}});const lockedId=state.selection.primaryId;
  execute(state,{type:'element.lock.set',payload:{nodeId:lockedId,locked:true}});
  const document=structuredClone(state.document),history=state.history.past.length;
  assert.throws(()=>execute(state,{type:'layout.children.auto',payload:{nodeId:id,device:'mobile'}}),/locked/);
  assert.deepEqual(state.document,document);assert.equal(state.history.past.length,history);
  assert.throws(()=>execute(state,{type:'layout.preset.apply',payload:{nodeId:lockedId,presetId:'stack'}}),/locked/);
  assert.throws(()=>execute(state,{type:'layout.preset.apply',payload:{nodeId:childId,presetId:'stack'}}),/tároló/);
  assert.throws(()=>execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'invalid'}}),/Ismeretlen/);
  assert.deepEqual(state.document,document);
});

test('Inspector layout fields follow declared container types, actual parent display, and breakpoint',()=>{
  const node={type:'text',style:{},responsive:{}};
  const parent={type:'container',responsive:{desktop:{display:'grid'},mobile:{display:'flex'}}};
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.column'),node,parent,'desktop'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.grow'),node,parent,'desktop'),false);
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.column'),node,parent,'mobile'),false);
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.grow'),node,parent,'mobile'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.columns'),parent,null,'desktop'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.direction'),parent,null,'mobile'),true);
  for(const property of listProperties().filter(item=>['flex','grid'].includes(item.group)))assert.ok(property.layoutContext,`${property.id} declares its visibility context`);
  assert.deepEqual(getProperty('flex.grow').layoutContext,{kind:'item',parentModes:['flex']});
  assert.deepEqual(getProperty('flex.alignSelf').layoutContext,{kind:'item',parentModes:['flex','grid']});
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.order'),node,parent,'desktop'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.order'),node,parent,'mobile'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.order'),node,{type:'container',style:{display:'block'}},'mobile'),false);
  assert.deepEqual(getProperty('grid.columns').layoutContext,{kind:'container',modes:['grid']});
  assert.deepEqual(getProperty('flex.gap').layoutContext,{kind:'container',modes:['flex','grid']});
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.alignContent'),parent,null,'desktop'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('flex.alignContent'),parent,null,'mobile'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.justifySelf'),node,parent,'desktop'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.justifySelf'),node,parent,'mobile'),false);
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.autoRows'),parent,null,'desktop'),true);
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.autoRows'),parent,null,'mobile'),false);
  assert.equal(isLayoutPropertyRelevant(getProperty('grid.rowGap'),parent,null,'mobile'),true);

  for(const id of ['flex.direction','flex.justify','flex.align','flex.wrap','flex.gap','grid.columns','grid.rows','grid.rowGap','grid.columnGap'])
    assert.deepEqual(getProperty(id).appliesTo,LAYOUT_TYPES,`${id} shares the canonical layout-container type list`);
  assert.ok(listProperties({group:'grid',nodeType:'container'}).some(property=>property.id==='grid.columns'),'generic layout containers expose Grid fields when their current mode is Grid');
  assert.equal(listProperties({group:'flex',nodeType:'text'}).some(property=>property.id==='flex.direction'),false,'text is not a layout-container type, even when an extension changes display to flex');
  assert.equal(isManagedLayout(parent),false,'legacy documents are not silently opted in');
  assert.equal(explicitGridColumnCount('repeat(3, minmax(0, 1fr))'),3);
  assert.equal(explicitGridColumnCount('minmax(0, 2fr) minmax(0, 1fr)'),2);
  assert.equal(explicitGridColumnCount('1fr'),1);
  assert.equal(explicitGridColumnCount('repeat(auto-fit, minmax(100px, 1fr))'),null);
});

test('responsive commands reject new Flex/Grid values outside the active parent context and preserve dormant overrides',()=>{
  const {state,id,childId}=fixture();
  assert.throws(()=>execute(state,{type:'style.set',payload:{nodeId:childId,patch:{flexGrow:'2'}}}),/egyik nézeten sem alkalmazható/);
  execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'actions'}});
  execute(state,{type:'style.set',payload:{nodeId:childId,patch:{flexGrow:'2'}}});
  execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'split'}});
  execute(state,{type:'style.set',payload:{nodeId:childId,patch:{flexGrow:undefined}}});
  const before=structuredClone(state.document),history=state.history.past.length;
  assert.throws(()=>execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'desktop',patch:{flexGrow:'2'}}}),/ezen a nézeten nem alkalmazható/);
  assert.deepEqual(state.document,before,'an inapplicable write is atomic');
  assert.equal(state.history.past.length,history);

  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'desktop',patch:{gridColumn:'2'}}});
  execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'actions'}});
  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'mobile',patch:{flexGrow:'2'}}});
  execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'split'}});
  const child=activePage(state).nodes[childId];
  assert.equal(child.responsive.mobile.flexGrow,'2','changing a parent layout leaves an earlier override intact');
  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'mobile',patch:{order:'-1'}}});
  assert.equal(activePage(state).nodes[childId].responsive.mobile.flexGrow,'2','valid writes do not discard dormant values');
  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'mobile',patch:{flexGrow:undefined}}});
  assert.equal(activePage(state).nodes[childId].responsive.mobile.flexGrow,undefined,'an inapplicable value can still be explicitly reset');
  assert.equal(validateInspectorStyleContract(activePage(state).nodes[childId]),true);
});


test('expanded grid options and recipes use bounded validated track counts, responsive spans, and adaptive widths',()=>{
  const {state,id,childId}=fixture();
  const expected={
    'split-compact':[2,1,1], 'sidebar-left':[2,1,1], 'four-cards':[4,2,1],
    'sponsors-grid':[6,3,2], 'fluid-cards':[null,null,1], 'modular-grid':[12,8,4]
  };
  for(const [preset,counts] of Object.entries(expected)){
    execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:preset}});
    const node=activePage(state).nodes[id];
    assert.deepEqual(['desktop','tablet','mobile'].map(device=>explicitGridColumnCount(resolveNodeStyle(node,device).gridTemplateColumns)),counts);
  }
  for(const field of ['grid.columns','grid.rows','grid.column','grid.row']){
    const property=getProperty(field);
    for(const choice of property.options)assert.equal(normalizeInspectorValue(property,choice),choice);
    for(const preset of property.presets)assert.ok(property.options.includes(preset.value));
  }
  const column=getProperty('grid.column'),row=getProperty('grid.row');
  for(const field of [column,row]){
    assert.equal(normalizeInspectorValue(field,'auto / span 12'),'auto / span 12');
    assert.equal(normalizeInspectorValue(field,'12'),'12');
    assert.throws(()=>normalizeInspectorValue(field,'auto / span 13'),/Érvénytelen/);
    assert.throws(()=>normalizeInspectorValue(field,'1; position:fixed'),/Érvénytelen/);
  }
  assert.throws(()=>normalizeInspectorValue(getProperty('grid.columns'),'repeat(5000, 1fr)'),/Érvénytelen/);
  for(const [device,span] of [['desktop',6],['tablet',4],['mobile',4]]){
    const gridColumn=normalizeInspectorValue(column,`auto / span ${span}`);
    execute(state,{type:'responsive.set',payload:{nodeId:childId,device,patch:{gridColumn}}});
  }
  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'desktop',patch:{gridRow:'auto / span 2'}}});
  const child=activePage(state).nodes[childId];
  assert.equal(validateInspectorStyleContract(child),true);
  assert.equal(resolveNodeStyle(child,'desktop').gridColumn,'auto / span 6');
  assert.equal(resolveNodeStyle(child,'mobile').gridColumn,'auto / span 4');
  assert.equal(resolveNodeStyle(child,'tablet').gridRow,'auto / span 2');
  const before=structuredClone(state.document);
  execute(state,{type:'layout.children.auto',payload:{nodeId:id,device:'mobile'}});
  assert.equal(resolveNodeStyle(activePage(state).nodes[childId],'mobile').gridColumn,'auto');
  assert.equal(resolveNodeStyle(activePage(state).nodes[childId],'desktop').gridColumn,'auto / span 6');
  execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
});

test('grid track count handles mixed repeats and named lines; inherited spans trigger overflow guidance',()=>{
  assert.equal(explicitGridColumnCount('[left] repeat(2, 1fr minmax(0, 1fr)) [middle] repeat(3, 10px) [end]'),7);
  assert.equal(explicitGridColumnCount('minmax(0, 1fr) repeat(3, 1fr)'),4);
  assert.equal(explicitGridColumnCount('[one] 1fr [two] auto [three]'),2);
  for(const value of ['repeat(auto-fit, minmax(160px, 1fr))','repeat(auto-fill, 1fr)','subgrid','var(--tracks)','none','repeat(0, 1fr)','repeat(200000, 1fr)','minmax(0, 1fr','1fr; color: red'])assert.equal(explicitGridColumnCount(value),null,value);
  assert.equal(explicitGridColumnCount({toString(){throw Error('must not coerce stored content')}}),null);
  for(const placement of ['3','auto / span 3','span 3','2 / span 2','1 / 4','span 2 / 2','-4'])assert.equal(gridPlacementExceedsColumns(placement,2),true,placement);
  for(const placement of ['auto','2','auto / span 2','1 / -1','1 / 3','1 / span 2','span 2 / 3'])assert.equal(gridPlacementExceedsColumns(placement,2),false,placement);
  assert.equal(gridPlacementExceedsColumns(3,2),true,'legacy numeric placement still warns');
  assert.equal(gridPlacementExceedsColumns(2,2),false);
  assert.equal(gridPlacementExceedsColumns({toString(){throw Error('must not coerce stored content')}},2),false);
  assert.equal(gridPlacementExceedsColumns('auto / span 12',null),false,'unknown adaptive column count does not produce false warnings');
});

test('layout recipe replacement reconciles stale authored style markers and preserves unrelated fields',()=>{
  const {state,id,childId}=fixture();
  execute(state,{type:'style.set',payload:{nodeId:id,patch:{display:'grid',columnGap:'8px',borderRadius:'4px'}}});
  execute(state,{type:'responsive.set',payload:{nodeId:id,device:'tablet',patch:{display:'grid',rowGap:'20px',columnGap:'10px',gridAutoFlow:'column dense',width:'300px'}}});
  execute(state,{type:'responsive.set',payload:{nodeId:id,device:'mobile',patch:{display:'grid',gridTemplateColumns:'repeat(2, minmax(0, 1fr))',color:'#114488'}}});
  const before=structuredClone(state.document),previous=activePage(state).nodes[id];
  assert.equal(validateInspectorStyleContract(previous),true);
  assert.ok(previous.metadata.inspectorStyleContract.fields.includes('tablet:rowGap'));
  execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'modular-grid'}});
  let node=activePage(state).nodes[id];
  assert.equal(validateInspectorStyleContract(node),true,'server style contract must not reject preset application after gap edits');
  assert.equal(node.responsive.tablet.rowGap,undefined);
  assert.equal(node.responsive.tablet.columnGap,undefined);
  assert.equal(node.responsive.tablet.width,'300px');
  assert.equal(node.responsive.mobile.color,'#114488');
  assert.equal(node.style.borderRadius,'4px');
  assert.deepEqual(node.metadata.inspectorStyleContract.fields,['mobile:color','mobile:display','mobile:gridTemplateColumns','style:borderRadius','tablet:display','tablet:width']);
  assert.deepEqual(activePage(state).nodes[childId],before.pages[before.activePageId].nodes[childId]);
  const after=structuredClone(state.document);
  execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
  execute(state,{type:'history.redo'});assert.deepEqual(state.document,after);
  assert.equal(validateInspectorStyleContract(activePage(state).nodes[id]),true);
});

test('layout recipes reset newly authored implicit tracks/alignment while leaving appearance untouched; child reset is device-specific',()=>{
 const {state,id,childId}=fixture();
 execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'split'}});
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'tablet',patch:{gridAutoRows:'80px',gridAutoColumns:'240px',alignContent:'center',justifyItems:'end',borderTopColor:'#123456'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'tablet',patch:{justifySelf:'center'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'mobile',patch:{justifySelf:'end'}}});
 const before=structuredClone(state.document);
 execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'split'}});
 const container=activePage(state).nodes[id];
 for(const key of ['gridAutoRows','gridAutoColumns','alignContent','justifyItems'])assert.equal(container.responsive.tablet[key],undefined);
 assert.equal(container.responsive.tablet.borderTopColor,'#123456');
 assert.equal(validateInspectorStyleContract(container),true);
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 execute(state,{type:'layout.children.auto',payload:{nodeId:id,device:'mobile'}});
 assert.equal(activePage(state).nodes[childId].responsive.mobile.justifySelf,'auto');
 assert.equal(activePage(state).nodes[childId].responsive.tablet.justifySelf,'center');
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
});

 test('new Flex and Grid nodes use their own display without changing existing block or explicit overrides',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 for(const type of ['flex','grid']){
  execute(state,{type:'element.add',payload:{type,parentId:root}});const id=state.selection.primaryId,node=activePage(state).nodes[id];
  assert.equal(node.style.display,type);for(const device of ['desktop','tablet','mobile']){
   assert.equal(resolveNodeStyle(node,device).display,type);
   assert.equal(isLayoutPropertyRelevant(getProperty(type==='flex'?'flex.direction':'grid.columns'),node,null,device),true);
  }
  const saved=JSON.parse(JSON.stringify(state.document));assert.equal(resolveNodeStyle(activePage(createEditorState(saved)).nodes[id],'tablet').display,type);
  execute(state,{type:'element.add',payload:{type,parentId:root,style:{display:'block'}}});assert.equal(activePage(state).nodes[state.selection.primaryId].style.display,'block');
 }
 execute(state,{type:'element.add',payload:{type:'container',parentId:root}});assert.equal(resolveNodeStyle(activePage(state).nodes[state.selection.primaryId],'desktop').display??'block','block');
 });

import {captureNamedLayoutSnapshot,editNamedLayoutPresets,isValidNamedLayoutPresets,planNamedLayoutPreset,namedLayoutValuePatch,exportNamedLayoutLibrary,importNamedLayoutLibrary,planNamedLayoutImport} from '../core/named-layout-presets.js';
import {compileAuthoredBreakpointRegistry,DEFAULT_AUTHORED_BREAKPOINTS} from '../core/authored-breakpoint-registry.js';
test('personal responsive layout recipe replaces only canonical layout, preserves geometry, children and atomic Undo',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue};
 const e=(id,key,value)=>({id,key,value});
 const scopes=[
  {id:'desktop',maxWidth:null,entries:[e('layout.display','display','grid'),e('grid.columns','gridTemplateColumns','repeat(3, minmax(0, 1fr))'),e('flex.gap','gap','24px')]},
  {id:'tablet',maxWidth:900,entries:[e('layout.display','display','grid'),e('grid.columns','gridTemplateColumns','repeat(2, minmax(0, 1fr))'),e('flex.gap','gap','16px')]},
  {id:'mobile',maxWidth:700,entries:[e('layout.display','display','flex'),e('flex.direction','flexDirection','column'),e('flex.gap','gap','8px')]}
 ];
 const capture=captureNamedLayoutSnapshot(scopes,contract);assert.equal(capture.scopes.length,3);assert.ok(!JSON.stringify(capture).includes('"id":"desktop"'));
 const items=editNamedLayoutPresets([],{action:'create',label:'Saját elrendezés',scopes,makeId:()=> 'layout-custom'},contract).items;assert.equal(isValidNamedLayoutPresets(items,contract),true);
 assert.equal(isValidNamedLayoutPresets([{...items[0],sourceNodeId:'secret'}],contract),false);
 for(const entry of [e('size.width','width','200px'),e('spacing.padding','padding','20px'),e('grid.column','gridColumn','2'),e('flex.direction','flexDirection','row'),e('layout.display','display','none'),e('flex.gap','gap','var(--creator-space-md, 8px)')]){
  const forged=structuredClone(scopes);forged[0].entries.push(entry);assert.throws(()=>captureNamedLayoutSnapshot(forged,contract));
 }
 const file=exportNamedLayoutLibrary(items,contract);assert.deepEqual(importNamedLayoutLibrary(file,contract),items);
 assert.throws(()=>planNamedLayoutImport(items,items,()=> 'layout-import',contract));
 const importPlan=planNamedLayoutImport(items,[{...items[0],label:'Importált'}],()=> 'layout-import',contract);assert.equal(importPlan[1].id,'layout-import');
 const {state,id,childId}=fixture();
 execute(state,{type:'layout.preset.apply',payload:{nodeId:id,presetId:'actions'}});
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{width:'360px',padding:'12px',gap:'30px',color:'#abcdef'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'desktop',patch:{flexGrow:'1',width:'100px'}}});
 const before=structuredClone(activePage(state).nodes),history=state.history.past.length;
 const plan=planNamedLayoutPreset(items[0],DEFAULT_AUTHORED_BREAKPOINTS.scopes,contract);assert.equal(plan.valid,true);
 const payload={signature:plan.signature,targets:plan.targets};
 execute(state,{type:'layout.named-preset.apply',payload:{nodeId:id,layout:payload}});
 const node=activePage(state).nodes[id];assert.equal(state.history.past.length,history+1);assert.equal(node.responsive.desktop.display,'grid');assert.equal(node.responsive.desktop.gridTemplateColumns,'repeat(3, minmax(0, 1fr))');assert.equal(node.responsive.tablet.gap,'16px');assert.equal(node.responsive.mobile.display,'flex');assert.equal(node.responsive.mobile.flexDirection,'column');
 assert.equal(node.responsive.desktop.width,'360px');assert.equal(node.responsive.desktop.padding,'12px');assert.equal(node.responsive.desktop.color,'#abcdef');assert.deepEqual(node.props,before[id].props);assert.deepEqual(node.children,before[id].children);assert.deepEqual(activePage(state).nodes[childId],before[childId]);assert.equal(node.metadata.layoutVersion,1);assert.equal(node.metadata.layoutPresetId,undefined);assert.equal(validateInspectorStyleContract(node),true);
 assert.ok(!JSON.stringify(node).includes('layout-custom'));
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes,before);
 const unchanged=structuredClone(state.document),count=state.history.past.length;
 const forged=structuredClone(payload);forged.targets[0].entries.push(e('flex.grow','flexGrow','2'));
 assert.throws(()=>execute(state,{type:'layout.named-preset.apply',payload:{nodeId:id,layout:forged}}));assert.deepEqual(state.document,unchanged);assert.equal(state.history.past.length,count);
 execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});assert.throws(()=>execute(state,{type:'layout.named-preset.apply',payload:{nodeId:id,layout:payload}}),/locked/);
});

test('named layout maps different custom IDs only for identical target kind/width signature',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue};
 const sourceId='bp_81000000-0000-4000-8000-000000000001',targetId='bp_81000000-0000-4000-8000-000000000002';
 const source=[...DEFAULT_AUTHORED_BREAKPOINTS.scopes,{id:sourceId,label:'Kis',maxWidth:480}].map(s=>({...s,entries:[{id:'layout.display',key:'display',value:'flex'},{id:'flex.direction',key:'flexDirection',value:s.id===sourceId?'column':'row'}]}));
 const item=editNamedLayoutPresets([],{action:'create',label:'Egyedi',scopes:source,makeId:()=> 'layout-own'},contract).items[0];assert.ok(!JSON.stringify(item).includes(sourceId));assert.ok(!JSON.stringify(item).includes('Kis'));
 const registry=compileAuthoredBreakpointRegistry({version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes,{id:targetId,label:'Más',maxWidth:480}]});
 const plan=planNamedLayoutPreset(item,registry.registry.scopes,contract);assert.equal(plan.valid,true);assert.equal(plan.targets.at(-1).device,targetId);
 const node={type:'container',style:{width:'400px',display:'block',backgroundColor:'#123456'},responsive:{desktop:{gap:'24px'},tablet:{},mobile:{},[targetId]:{width:'200px'}},metadata:{layoutPresetId:'cards'}};
 const patched=namedLayoutValuePatch(node,registry,{signature:plan.signature,targets:plan.targets},contract);assert.equal(patched.responsive[targetId].flexDirection,'column');assert.equal(patched.responsive[targetId].width,'200px');assert.equal(patched.style.width,'400px');assert.equal(patched.metadata.layoutPresetId,undefined);
 const wrong=registry.registry.scopes.map(s=>s.id===targetId?{...s,maxWidth:479}:s);assert.equal(planNamedLayoutPreset(item,wrong,contract).valid,false);
 const forged=structuredClone(plan.targets);forged.at(-1).device=sourceId;assert.throws(()=>namedLayoutValuePatch(node,registry,{signature:plan.signature,targets:forged},contract));
});

test('named all-scope layout batch applies every target atomically, rejects locked and non-container targets without partial writes',async()=>{
 const {executeBatch}=await import('../core/commands.js?v=20261205-studio-tools-v1');
 const {state,id,childId}=fixture(),contract={lookup:getProperty,normalize:normalizeInspectorValue};
 execute(state,{type:'element.add',payload:{type:'container',parentId:activePage(state).rootId,style:{width:'280px',padding:'8px'}}});const other=state.selection.primaryId;
 const scopes=DEFAULT_AUTHORED_BREAKPOINTS.scopes.map((s,i)=>({...s,entries:[{id:'layout.display',key:'display',value:'flex'},{id:'flex.direction',key:'flexDirection',value:i?'column':'row'},{id:'flex.gap',key:'gap',value:i?'8px':'24px'}]}));
 const preset=editNamedLayoutPresets([],{action:'create',label:'Saját sor',scopes,makeId:()=> 'layout-batch'},contract).items[0],plan=planNamedLayoutPreset(preset,scopes,contract);
 const action=nodeId=>({type:'layout.named-preset.apply',payload:{nodeId,layout:{signature:plan.signature,targets:plan.targets}}});
 const before=structuredClone(state.document),count=state.history.past.length;
 executeBatch(state,[action(id),action(other)],{atomic:true,label:'Two layouts'});assert.equal(state.history.past.length,count+1);
 for(const target of [id,other]){assert.equal(activePage(state).nodes[target].responsive.desktop.gap,'24px');assert.equal(activePage(state).nodes[target].responsive.mobile.flexDirection,'column')}
 assert.equal(activePage(state).nodes[other].style.width,'280px');assert.deepEqual(activePage(state).nodes[childId],before.pages[before.activePageId].nodes[childId]);execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
 assert.throws(()=>executeBatch(state,[action(id),action(childId)],{atomic:true}));assert.deepEqual(state.document,before);assert.equal(state.history.past.length,count);
 execute(state,{type:'element.lock.set',payload:{nodeId:other,locked:true}});const locked=structuredClone(state.document),lockedCount=state.history.past.length;
 assert.throws(()=>executeBatch(state,[action(id),action(other)],{atomic:true}),/locked/);assert.deepEqual(state.document,locked);assert.equal(state.history.past.length,lockedCount);
});
