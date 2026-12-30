import assert from 'node:assert/strict';
import test from 'node:test';

import { createDocument } from '../core/schema.js?v=20261202-editor-advanced-v1';
import { activePage, createEditorState } from '../core/state.js?v=20261205-studio-tools-v1';
import { execute, executeBatch } from '../core/commands.js?v=20261205-studio-tools-v1';
import { applyStyleSnapshot, captureStyleSnapshot, STYLE_SNAPSHOT_PROPERTIES } from '../core/style-snapshot.js?v=20261205-studio-tools-v1';
import {backgroundImageValue} from '../core/background-asset.js?v=20261205-studio-tools-v1';

test('appearance snapshots copy responsive visual styles without copying content or geometry', () => {
  const source = {
    id: 'source',
    props: { text: 'Forrás tartalom' },
    style: { color: '#112233', fontSize: '28px', width: '640px', position: 'absolute' },
    responsive: {
      desktop: { backgroundColor: '#fefefe', backgroundAssetId:'6b1c2e65-e46e-4764-b234-123456789abc', padding: '16px 20px', height: '240px' },
      tablet: { borderRadius: '12px', width: '75%' },
      mobile: { fontSize: '22px', opacity: '0.8', backgroundAssetId:'none', left: '20px' }
    }
  };
  const snapshot = captureStyleSnapshot(source);
  const target = {
    id: 'target',
    props: { text: 'Másik tartalom' },
    style: { color: '#ffffff', fontSize: '16px', width: '320px', position: 'relative' },
    responsive: {
      desktop: { backgroundColor: '#000000', backgroundAssetId:'0c2360d8-c100-4b4c-b8bb-4628e69f26ad', padding: '4px', height: '120px' },
      tablet: { borderRadius: '4px', width: '50%' },
      mobile: { fontSize: '14px', opacity: '1', left: '0' }
    }
  };

  const applied = applyStyleSnapshot(target, snapshot);
  assert.deepEqual(applied.style, {
    width: '320px', position: 'relative', color: '#112233', fontSize: '28px'
  });
  assert.deepEqual(applied.responsive, {
    desktop: { height: '120px', backgroundColor: '#fefefe', backgroundAssetId:'6b1c2e65-e46e-4764-b234-123456789abc', padding: '16px 20px' },
    tablet: { width: '50%', borderRadius: '12px' },
    mobile: { left: '0', fontSize: '22px', opacity: '0.8', backgroundAssetId:'none' }
  });
  assert.equal(target.props.text, 'Másik tartalom');
  assert.equal(snapshot.style.width, undefined);
  assert.equal(snapshot.responsive.mobile.left, undefined);
});

test('style snapshot command is one undoable edit and preserves the destination node', () => {
  const state = createEditorState(createDocument());
  const rootId = activePage(state).rootId;
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: rootId, props: { text: 'Forrás' } } });
  const sourceId = state.selection.primaryId;
  execute(state, { type: 'responsive.set', payload: { nodeId: sourceId, device: 'desktop', patch: { backgroundColor: '#123456', padding: '12px 20px' } } });
  execute(state, { type: 'responsive.set', payload: { nodeId: sourceId, device: 'mobile', patch: { fontSize: '22px' } } });
  execute(state, { type: 'element.add', payload: { type: 'text', parentId: rootId, props: { text: 'Cél' } } });
  const targetId = state.selection.primaryId;
  execute(state, { type: 'responsive.set', payload: { nodeId: targetId, device: 'desktop', patch: { backgroundColor: '#ffffff', width: '320px' } } });
  const page = activePage(state);
  const snapshot = captureStyleSnapshot(page.nodes[sourceId]);
  const beforePaste = structuredClone(page.nodes[targetId]);

  execute(state, { type: 'style.snapshot.apply', payload: { nodeId: targetId, snapshot } });
  assert.equal(page.nodes[targetId].props.text, 'Cél');
  assert.equal(page.nodes[targetId].responsive.desktop.backgroundColor, '#123456');
  assert.equal(page.nodes[targetId].responsive.desktop.width, '320px');
  assert.equal(page.nodes[targetId].responsive.desktop.padding, '12px 20px');
  assert.equal(page.nodes[targetId].responsive.mobile.fontSize, '22px');

  execute(state, { type: 'history.undo' });
  assert.deepEqual(activePage(state).nodes[targetId], beforePaste);
  execute(state, { type: 'history.redo' });
  assert.equal(activePage(state).nodes[targetId].responsive.desktop.backgroundColor, '#123456');

  const stableDocument = structuredClone(state.document);
  assert.throws(() => execute(state, {
    type: 'style.snapshot.apply', payload: { nodeId: targetId, snapshot: { version: 999 } }
  }), /stílusmásolat/i);
  assert.deepEqual(state.document, stableDocument, 'invalid clipboard data cannot partially change the document');
});

test('background rendering and style snapshots reject non-RFC media UUIDs',()=>{
  for(const backgroundAssetId of ['-'.repeat(36),'1'.repeat(36),'6b1c2e65-e46e-0764-b234-123456789abc','6b1c2e65-e46e-4764-0234-123456789abc']){
    assert.equal(backgroundImageValue({backgroundAssetId}), 'none');
    const snapshot=captureStyleSnapshot({id:'source',style:{backgroundAssetId},responsive:{desktop:{backgroundAssetId}}});
    assert.deepEqual(snapshot.style,{});
    assert.deepEqual(snapshot.responsive.desktop,{});
  }
});

test('legacy backgrounds reuse only fixed gradients and explicit Inspector values take precedence',()=>{
  const legacy='linear-gradient(135deg, #7047eb 0%, #17b8a6 100%)';
  const explicit='linear-gradient(135deg, #111827 0%, #475569 100%)';
  assert.equal(backgroundImageValue({background:legacy}),legacy);
  assert.equal(backgroundImageValue({background:legacy,backgroundImage:explicit}),explicit);
  assert.equal(backgroundImageValue({background:legacy,backgroundImage:'none'}),'none');
  assert.equal(backgroundImageValue({background:'linear-gradient(red,blue)'}),'none');
  assert.equal(backgroundImageValue({background:'url(https://example.invalid/x)'}),'none');
});

// EDT-021–024: the typed controls' parsing contract is shared with the
// command/validation path; snapshots retain the same canonical appearance.
import {getProperty,listPropertyGroups,registerProperty,listProperties,isAllowlistedDesignControlStyle} from '../core/property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {getInspectorValueContract,normalizeInspectorValue,parseInspectorShadow,formatInspectorShadow,inspectorColorChannels,inspectorColorWithAlpha} from '../core/property-values.js?v=20261205-studio-tools-v1';
import {validateInspectorStyleContract} from '../core/inspector-style-contract.js?v=20261205-studio-tools-v1';
import {normalizeResponsive,resolveResponsiveValue,hasResponsiveOverride,setResponsiveValue,resetResponsiveValue} from '../core/responsive.js?v=20261122-edt024-responsive-prototype-safety-v1';
import {describeResponsiveOrigin} from '../ui/responsive-origin.js';

test('custom shadow stacks use bounded component fields and survive style snapshots',()=>{
  const property=getProperty('shadow.box');
  assert.equal(getInspectorValueContract(property).singleLayer,false);
  assert.equal(getInspectorValueContract(property).maxLayers,4);
  assert.deepEqual(parseInspectorShadow('0 8px 24px #0005'),{x:0,y:8,blur:24,spread:0,color:'#0005',inset:false});
  const custom=formatInspectorShadow({x:'-7.5',y:'2',blur:'18',spread:'-3',color:'#12345678',inset:true});
  assert.equal(custom,'inset -7.5px 2px 18px -3px #12345678');
  assert.equal(normalizeInspectorValue(property,custom),custom);
  for(const unsafe of ['0 0 -1px #000','0 0 257px #000','513px 0 0 #000','0 0 1px 257px #000','0 0 1px red','0 0 1px #000, 0 0 3px #invalid','0 0 1px url(/private)','0 0 1px #000; color: red'])assert.throws(()=>normalizeInspectorValue(property,unsafe));
  assert.throws(()=>formatInspectorShadow({x:'',y:0,blur:0,spread:0,color:'#000',inset:false}));
  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:'text',parentId:activePage(state).rootId}});
  const nodeId=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId,device:'tablet',patch:{boxShadow:custom}}});
  const node=activePage(state).nodes[nodeId];
  assert.equal(validateInspectorStyleContract(node),true);
  assert.equal(captureStyleSnapshot(node).responsive.tablet.boxShadow,custom);
  assert.equal(resolveResponsiveValue(node.responsive,'boxShadow','mobile').value,custom);
  execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[nodeId].responsive.tablet.boxShadow,undefined);
  execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[nodeId].responsive.tablet.boxShadow,custom);
});

test('color channel parsing preserves short/long alpha and rejects JS coercions',()=>{
  assert.deepEqual(inspectorColorChannels('#abcd'),{rgb:'#aabbcc',alpha:221,transparent:false});
  assert.deepEqual(inspectorColorChannels('#11223344'),{rgb:'#112233',alpha:68,transparent:false});
  assert.deepEqual(inspectorColorChannels('transparent'),{rgb:'#000000',alpha:0,transparent:true});
  assert.equal(inspectorColorWithAlpha('#AABBCC',128),'#aabbcc80');
  assert.equal(inspectorColorWithAlpha('#AABBCC',255),'#aabbcc');
  assert.equal(inspectorColorChannels('rgb(1,2,3)'),null);
  assert.throws(()=>inspectorColorWithAlpha('#abcdef',-1));
  const opacity=getProperty('opacity.value');
  for(const invalid of ['0x0','0b1','0o1','Infinity',false,[],[1],{toString(){throw Error('must not coerce')}}])assert.throws(()=>normalizeInspectorValue(opacity,invalid));
  assert.equal(normalizeInspectorValue(opacity,'5e-1'),'0.5');
  for(const dimension of ['9'.repeat(400)+'px'])assert.throws(()=>normalizeInspectorValue(getProperty('size.width'),dimension));
  assert.throws(()=>normalizeInspectorValue(getProperty('spacing.padding'),'9'.repeat(400)+'px'));
  assert.ok(listPropertyGroups().every(Object.isFrozen));
  assert.throws(()=>registerProperty({id:'test.badKey',group:'size',label:'Bad',type:'number',key:'__proto__',command:'responsive.set',responsive:true}));
});

test('responsive malformed legacy values retain a reset path without masking usable parent values',()=>{
  const value={desktop:{width:'80%',opacity:0},tablet:{width:[]},mobile:{width:null,opacity:' '}};
  assert.deepEqual(resolveResponsiveValue(value,'width','mobile'),{value:'80%',source:'desktop',inherited:true});
  assert.deepEqual(resolveResponsiveValue(value,'opacity','mobile'),{value:0,source:'desktop',inherited:true});
  assert.equal(hasResponsiveOverride(value,'width','mobile'),true);
  assert.deepEqual(describeResponsiveOrigin(value,'width','mobile'),{kind:'invalid',source:'desktop',label:'Hibás saját érték · Örökölt: Asztali · Visszaállítható'});
  const reset=resetResponsiveValue(value,'width','mobile');
  assert.equal(hasResponsiveOverride(reset,'width','mobile'),false);
  assert.equal(value.mobile.width,null,'reset never changes input');
  assert.deepEqual(normalizeResponsive({desktop:['not a map'],tablet:'abc',mobile:JSON.parse('{"width":"30px","constructor":"bad","__proto__":{}}')}),{desktop:{},tablet:{},mobile:{width:'30px'}});
  assert.deepEqual(resolveResponsiveValue(Object.create({desktop:{width:'80%'}}),'width','desktop'),{value:undefined,source:null,inherited:false});
  assert.throws(()=>setResponsiveValue({},'width','mobile',{}));
  assert.throws(()=>setResponsiveValue({},'bad:key','mobile','12px'));
});

test('Inspector publication capacity tracks the registry rather than a fixed field count',()=>{
 // Simulate future registry growth without relying on the number of fields
 // applicable to a particular element in this release.
 for(let index=0;index<160;index++)registerProperty({id:'test.capacity.'+index,key:'testCapacity'+index,group:'size',label:'Capacity '+index,type:'number',responsive:true,command:'responsive.set',appliesTo:['text']});
 const properties=listProperties({nodeType:'text'}).filter(property=>property.responsive);
 const valid={};
 for(const property of properties){
  const key=property.key;
  const candidates=[...(property.options||[]),property.defaultValue,'0','1','1px','none','#112233','system-ui','0deg','https://example.com','10px','0.5'];
  for(const candidate of candidates){
   if(candidate===undefined)continue;
   try{const value=normalizeInspectorValue(property,candidate);if(isAllowlistedDesignControlStyle(key,value,'text')){valid[key]=value;break;}}catch{}
  }
 }
 const scopes=['style','desktop','tablet','mobile'];
 const node={id:'full-style-contract',type:'text',style:{...valid},responsive:{desktop:{...valid},tablet:{...valid},mobile:{...valid}},metadata:{inspectorStyleContract:{version:1,fields:scopes.flatMap(scope=>Object.keys(valid).map(key=>scope+':'+key))}}};
 assert.ok(node.metadata.inspectorStyleContract.fields.length>600);
 assert.equal(validateInspectorStyleContract(node),true);
 node.metadata.inspectorStyleContract.fields.push(node.metadata.inspectorStyleContract.fields[0]);
 assert.equal(validateInspectorStyleContract(node),false);
});

test('multi-element style paste keeps content, geometry and atomic history across all devices',()=>{
 const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
 const add=text=>{execute(state,{type:'element.add',payload:{type:'text',parentId:rootId,props:{text}}});return state.selection.primaryId};
 const source=add('Forrás'),first=add('Első cél'),second=add('Második cél');
 execute(state,{type:'responsive.set',payload:{nodeId:source,device:'mobile',patch:{color:'#123456'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:first,device:'mobile',patch:{width:'160px',color:'#ffffff'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:second,device:'desktop',patch:{width:'320px'}}});
 const snapshot=captureStyleSnapshot(activePage(state).nodes[source]);
 const actions=[first,second].map(nodeId=>({type:'style.snapshot.apply',payload:{nodeId,snapshot}}));
 const before=structuredClone(activePage(state).nodes);
 executeBatch(state,actions,{label:'Bulk appearance',atomic:true});
 const after=activePage(state).nodes;
 assert.equal(after[first].props.text,'Első cél');assert.equal(after[second].props.text,'Második cél');
 assert.equal(after[first].responsive.mobile.width,'160px');assert.equal(after[second].responsive.desktop.width,'320px');
 for(const id of [first,second])assert.equal(after[id].responsive.mobile.color,'#123456');
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes,before);
 execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[second].responsive.mobile.color,'#123456');
 execute(state,{type:'history.undo'});
 execute(state,{type:'element.lock.set',payload:{nodeId:second,locked:true}});
 const lockedBefore=structuredClone(state.document);
 assert.throws(()=>executeBatch(state,actions,{label:'Locked bulk appearance',atomic:true}));
 assert.deepEqual(state.document,lockedBefore);
});

import {captureInspectorPropertyGroup,planInspectorGroupPaste,inspectorGroupCopyOptions} from '../ui/inspector-property-group-copy.js';
test('typed Inspector group clipboard copies only known valid fields, excludes absent values and incompatible target fields',()=>{
 const source={fontSize:'32px',fontWeight:'700',backgroundColor:'#123456',textStrokeWidth:'invalid',color:'url(/private)',fontFamily:'not-a-font'};
 const props=listProperties({nodeType:'heading'});
 const options=inspectorGroupCopyOptions(listPropertyGroups(),props);
 assert.ok(options.some(item=>item.id==='typography'));assert.ok(!options.some(item=>item.id==='content'));
 const snap=captureInspectorPropertyGroup('typography',props,{readValue:p=>source[p.key],normalize:normalizeInspectorValue});
 assert.deepEqual(snap.entries.map(e=>[e.id,e.value]),[['typography.fontSize','32px'],['typography.fontWeight','700']]);
 assert.equal(snap.entries.some(e=>e.key==='backgroundColor'),false);
 const target=planInspectorGroupPaste(snap,listProperties({nodeType:'text'}),{normalize:normalizeInspectorValue});
 assert.deepEqual(target.patch,{fontSize:'32px',fontWeight:'700'});assert.equal(target.valid,true);assert.deepEqual(target.skipped,[]);
 const forged={group:'typography',entries:[...snap.entries,{id:'typography.color',key:'backgroundColor',value:'#ffffff'},{id:'typography.fontWeight',key:'fontWeight',value:'invalid'},{id:'__proto__',key:'__proto__',value:'bad'}]};
 const clean=planInspectorGroupPaste(forged,listProperties({nodeType:'heading'}),{normalize:normalizeInspectorValue});
 assert.deepEqual(clean.patch,target.patch);assert.equal(clean.skipped.length,3);
 const incompatible=planInspectorGroupPaste(snap,props,{normalize:normalizeInspectorValue,isRelevant:()=>false});
 assert.equal(incompatible.valid,false);assert.deepEqual(incompatible.patch,{});assert.equal(incompatible.skipped.length,2);
});
test('Inspector group clipboard uses the existing atomic responsive command without changing unrelated page data or scopes',()=>{
 const state=createEditorState(createDocument()),p=activePage(state);
 execute(state,{type:'element.add',payload:{type:'heading',parentId:p.rootId,props:{text:'Target'},style:{width:'300px',backgroundColor:'#000000'}}});
 const id=state.selection.primaryId;
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{fontSize:'24px',color:'#abcdef'}}});
 const before=structuredClone(activePage(state).nodes[id]),props=listProperties({nodeType:'heading'});
 const snap=captureInspectorPropertyGroup('typography',props,{readValue:p=>({fontSize:'31px',fontWeight:'700'})[p.key],normalize:normalizeInspectorValue});
 const {patch}=planInspectorGroupPaste(snap,props,{normalize:normalizeInspectorValue});
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'mobile',patch}});
 const after=activePage(state).nodes[id];
 assert.deepEqual(after.props,before.props);assert.deepEqual(after.style,before.style);
 assert.deepEqual(after.responsive.desktop,before.responsive.desktop);assert.deepEqual(after.responsive.tablet,before.responsive.tablet);
 assert.deepEqual(after.responsive.mobile,{fontSize:'31px',fontWeight:'700'});
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id],before);
 execute(state,{type:'history.redo'});assert.deepEqual(activePage(state).nodes[id],after);
});

import {isValidNamedPropertyGroupPresets,portablePropertyGroupSnapshot,createNamedPropertyGroupPreset,renameNamedPropertyGroupPreset,duplicateNamedPropertyGroupPreset,removeNamedPropertyGroupPreset,NAMED_PROPERTY_GROUP_PRESET_LIMITS} from '../core/named-property-group-presets.js';
test('personal property presets are portable, bounded and detach from resources or model IDs',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue};
 const snapshot={group:'typography',entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'},{id:'typography.fontFamily',key:'fontFamily',value:'media:11111111-1111-4111-8111-111111111111'},{id:'typography.color',key:'color',value:'var(--creator-colors-primary, #000000)'}]};
 const portable=portablePropertyGroupSnapshot(snapshot,contract);assert.equal(portable.entries.length,1);assert.equal(portable.skipped.length,2);
 let library=createNamedPropertyGroupPreset([],snapshot,'Címsor',()=> 'property-1',contract);
 assert.equal(isValidNamedPropertyGroupPresets(library,contract),true);assert.deepEqual(library[0].entries,portable.entries);
 assert.throws(()=>createNamedPropertyGroupPreset(library,snapshot,'CÍMSOR',()=> 'property-2',contract));
 const renamed=renameNamedPropertyGroupPreset(library,'property-1','Cím',contract);assert.equal(library[0].label,'Címsor');
 library=duplicateNamedPropertyGroupPreset(renamed,'property-1','Másolat',()=> 'property-2',contract);
 assert.notEqual(library[0].entries,library[1].entries);assert.equal(library.length,2);
 assert.equal(removeNamedPropertyGroupPreset(library,'property-1',contract).length,1);
 assert.equal(isValidNamedPropertyGroupPresets([{...library[0],sourceNodeId:'secret'}],contract),false);
 assert.equal(isValidNamedPropertyGroupPresets(Array.from({length:NAMED_PROPERTY_GROUP_PRESET_LIMITS.count+1},(_,i)=>({...library[0],id:'property-'+i,label:'N'+i})),contract),false);
});

import {exportNamedPropertyGroupPresetLibrary,importNamedPropertyGroupPresetLibrary,planNamedPropertyGroupPresetImport,replaceNamedPropertyGroupPreset,NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND,NAMED_PROPERTY_GROUP_PRESET_TRANSFER_MAX_BYTES} from '../core/named-property-group-presets.js';
test('property preset export/import is typed, bounded, additive and uses fresh IDs; replace retains preset identity',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue};
 const snapshot={group:'typography',entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'}]};
 const saved=createNamedPropertyGroupPreset([],snapshot,'Cím',()=> 'property-first',contract);
 const envelope=exportNamedPropertyGroupPresetLibrary(saved,contract);
 assert.equal(JSON.parse(envelope).kind,NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND);
 assert.deepEqual(importNamedPropertyGroupPresetLibrary(envelope,contract),saved);
 for(const text of ['{}','{',' '.repeat(NAMED_PROPERTY_GROUP_PRESET_TRANSFER_MAX_BYTES+1),JSON.stringify({kind:NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND,version:2,items:saved}),JSON.stringify({...JSON.parse(envelope),owner:'secret'}),JSON.stringify({kind:NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND,version:1,items:[{...saved[0],entries:[{id:'typography.fontFamily',key:'fontFamily',value:'media:11111111-1111-4111-8111-111111111111'}]}]})])assert.throws(()=>importNamedPropertyGroupPresetLibrary(text,contract));
 assert.throws(()=>planNamedPropertyGroupPresetImport(saved,saved,()=> 'property-new',contract),/létezik/);
 const external=[{...saved[0],id:'property-external',label:'Külső'}];
 const next=planNamedPropertyGroupPresetImport(saved,external,()=> 'property-fresh',contract);
 assert.deepEqual(next[0],saved[0]);assert.equal(next[1].id,'property-fresh');assert.equal(next[1].label,'Külső');assert.equal(external[0].id,'property-external');
 const changed=replaceNamedPropertyGroupPreset(next,'property-fresh',{group:'typography',entries:[{id:'typography.fontSize',key:'fontSize',value:'50px'}]},contract);
 assert.equal(changed[1].id,'property-fresh');assert.equal(changed[1].label,'Külső');assert.equal(changed[1].entries[0].value,'50px');assert.equal(next[1].entries[0].value,'32px');
 assert.throws(()=>replaceNamedPropertyGroupPreset(next,'property-fresh',{group:'size',entries:[{id:'size.width',key:'width',value:'500px'}]},contract));
});

import {inspectorGroupPatchPreview} from '../ui/inspector-property-group-copy.js';
test('property group diff explains inherited equal values, target overrides and missing authored values without guessing CSS',()=>{
 const rows=inspectorGroupPatchPreview({fontSize:'32px',color:'#123456',backgroundAssetId:'11111111-1111-4111-8111-111111111111',unknown:'bad'},listProperties({nodeType:'heading'}),p=>({
  fontSize:{value:'32px',own:false},color:{value:'#000000',own:true},backgroundAssetId:{value:undefined,own:false}
 })[p.key]);
 assert.equal(rows.length,3);assert.equal(rows[0].effect,'Azonos megjelenés, új saját érték');
 assert.deepEqual([rows[1].from,rows[1].to,rows[1].origin],['#000000','#123456','Saját érték']);
 assert.equal(rows[2].from,'Alapértelmezett');assert.equal(rows[2].to,'Médiatár-kép');
});

import {isPortableAppearanceProperty,portableStyleSnapshot,isValidNamedStylePresets,normalizeNamedStylePresets,editNamedStylePresets,planNamedStylePreset,NAMED_STYLE_PRESET_LIMITS} from '../core/named-style-presets.js';
test('personal named appearance presets are portable across groups, never include model/geometry/resource fields',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue};
 const appearance=[{id:'typography.fontSize',key:'fontSize',value:'22px'},{id:'background.color',key:'backgroundColor',value:'#123456'},{id:'border.width',key:'borderWidth',value:'2px'}];
 const forbidden=[{id:'size.width',key:'width',value:'400px'},{id:'spacing.padding',key:'padding',value:'4px'},{id:'typography.fontFamily',key:'fontFamily',value:'media:11111111-1111-4111-8111-111111111111'},{id:'background.image',key:'backgroundAssetId',value:'11111111-1111-4111-8111-111111111111'},{id:'typography.color',key:'color',value:'var(--creator-colors-primary, #000000)'}];
 const portable=portableStyleSnapshot([...appearance,...forbidden],contract);
 assert.deepEqual(portable.entries,appearance);assert.equal(portable.skipped.length,forbidden.length);
 assert.ok(listProperties({nodeType:'heading'}).filter(isPortableAppearanceProperty).every(p=>STYLE_SNAPSHOT_PROPERTIES.includes(p.key)));
 const result=editNamedStylePresets([],{action:'create',entries:appearance,label:'Saját',makeId:()=> 'style-test'},contract);
 assert.equal(result.selected,'style-test');assert.equal(isValidNamedStylePresets(result.items,contract),true);
 assert.equal(isValidNamedPropertyGroupPresets(result.items,contract),false);
 assert.deepEqual(normalizeNamedStylePresets([{...result.items[0],sourceNodeId:'secret'}],contract),[]);
 assert.throws(()=>editNamedStylePresets(result.items,{action:'create',entries:appearance,label:'SAJÁT',makeId:()=> 'style-duplicate'},contract));
 assert.equal(isValidNamedStylePresets(Array.from({length:NAMED_STYLE_PRESET_LIMITS.count+1},(_,i)=>({...result.items[0],id:'style-'+i,label:'N'+i})),contract),false);
 const clone=editNamedStylePresets(result.items,{action:'duplicate',id:'style-test',label:'Másolat',makeId:()=> 'style-copy'},contract);
 const renamed=editNamedStylePresets(clone.items,{action:'rename',id:'style-copy',label:'Új'},contract);
 const replaced=editNamedStylePresets(renamed.items,{action:'replace',id:'style-copy',entries:[appearance[1]]},contract);
 assert.equal(replaced.items[1].label,'Új');assert.equal(replaced.items[1].id,'style-copy');assert.deepEqual(replaced.items[0],result.items[0]);assert.deepEqual(replaced.items[1].entries,[appearance[1]]);
 assert.deepEqual(editNamedStylePresets(replaced.items,{action:'remove',id:'style-copy'},contract).items,result.items);
 const plan=planNamedStylePreset(result.items[0],listProperties({nodeType:'heading'}),{normalize:normalizeInspectorValue});
 assert.deepEqual(plan.patch,{fontSize:'22px',backgroundColor:'#123456',borderWidth:'2px'});
 const partial=planNamedStylePreset(result.items[0],listProperties({nodeType:'heading'}),{normalize:normalizeInspectorValue,isRelevant:p=>p.key==='fontSize'});
 assert.deepEqual(partial.patch,{fontSize:'22px'});assert.equal(partial.skipped.length,2);
 const forged=planNamedStylePreset({...result.items[0],entries:[...appearance,...forbidden]},listProperties({nodeType:'heading'}),{normalize:normalizeInspectorValue});assert.deepEqual(forged.patch,plan.patch);
});

import {exportNamedStylePresetLibrary,importNamedStylePresetLibrary,planNamedStylePresetImport,NAMED_STYLE_PRESET_TRANSFER_KIND,NAMED_STYLE_PRESET_TRANSFER_MAX_BYTES} from '../core/named-style-presets.js';
test('appearance preset transfer is independent, bounded and additive; rejects group files and private references',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue},entries=[{id:'typography.fontSize',key:'fontSize',value:'22px'},{id:'background.color',key:'backgroundColor',value:'#123456'}];
 const original=editNamedStylePresets([],{action:'create',entries,label:'Saját',makeId:()=> 'style-test'},contract).items;
 const envelope=exportNamedStylePresetLibrary(original,contract);assert.equal(JSON.parse(envelope).kind,NAMED_STYLE_PRESET_TRANSFER_KIND);assert.deepEqual(importNamedStylePresetLibrary(envelope,contract),original);
 for(const bad of ['{',' '.repeat(NAMED_STYLE_PRESET_TRANSFER_MAX_BYTES+1),JSON.stringify({...JSON.parse(envelope),version:2}),JSON.stringify({...JSON.parse(envelope),owner:'secret'}),JSON.stringify({...JSON.parse(envelope),kind:NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND}),JSON.stringify({...JSON.parse(envelope),items:[{...original[0],entries:[{id:'size.width',key:'width',value:'400px'}]}]})])assert.throws(()=>importNamedStylePresetLibrary(bad,contract));
 assert.throws(()=>planNamedStylePresetImport(original,original,()=> 'style-next',contract),/létezik/);
 const external=[{...original[0],id:'style-external',label:'Külső'}],next=planNamedStylePresetImport(original,external,()=> 'style-next',contract);
 assert.equal(next[1].id,'style-next');assert.deepEqual(next[0],original[0]);assert.equal(external[0].id,'style-external');assert.notEqual(next[1].entries,external[0].entries);
});

import {planNamedStylePresetAllScopes} from '../core/named-style-presets.js';
test('all-scope appearance apply uses explicit target registry ids and equal compatible keyset',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue},entries=[{id:'typography.fontSize',key:'fontSize',value:'22px'},{id:'background.color',key:'backgroundColor',value:'#123456'}];
 const preset=editNamedStylePresets([],{action:'create',entries,label:'Egységes',makeId:()=> 'style-test'},contract).items[0];
 const custom='bp_81000000-0000-4000-8000-000000000001',scopeIds=['desktop','tablet','mobile',custom],properties=listProperties({nodeType:'heading'});
 const plan=planNamedStylePresetAllScopes(preset,properties,{scopeIds,normalize:normalizeInspectorValue});assert.equal(plan.valid,true);assert.deepEqual(plan.targets.map(t=>t.device),scopeIds);assert.ok(plan.targets.every(t=>t.patch.fontSize==='22px'&&t.patch.backgroundColor==='#123456'));
 for(const ids of [[...scopeIds,custom],['desktop','tablet'],['desktop','tablet','mobile','forged']])assert.equal(planNamedStylePresetAllScopes(preset,properties,{scopeIds:ids,normalize:normalizeInspectorValue}).valid,false);
 assert.equal(planNamedStylePresetAllScopes(preset,properties,{scopeIds,normalize:normalizeInspectorValue,isRelevant:(p,id)=>id!==custom||p.key==='fontSize'}).valid,false);
});

import {createResponsiveAppearanceSnapshot,isValidNamedResponsiveStylePresets,editNamedResponsiveStylePresets,planNamedResponsiveStylePreset,exportNamedResponsiveStyleLibrary,importNamedResponsiveStyleLibrary,planNamedResponsiveStyleImport} from '../core/named-responsive-style-presets.js';
test('responsive named appearance stores distinct scope values without source custom IDs or site-specific references',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue},sourceCustom='bp_81000000-0000-4000-8000-000000000001',targetCustom='bp_81000000-0000-4000-8000-000000000002',entries=size=>[{id:'typography.fontSize',key:'fontSize',value:size+'px'},{id:'background.color',key:'backgroundColor',value:'#123456'}];
 const scopes=[{id:'desktop',maxWidth:null,entries:entries(32)},{id:'tablet',maxWidth:900,entries:entries(24)},{id:'mobile',maxWidth:700,entries:entries(18)},{id:sourceCustom,maxWidth:480,entries:[...entries(14),{id:'size.width',key:'width',value:'300px'}]}];
 const captured=createResponsiveAppearanceSnapshot(scopes,contract);assert.equal(captured.shared.length,1);assert.equal(captured.shared[0].key,'backgroundColor');assert.equal(captured.skipped,1);assert.ok(!JSON.stringify(captured).includes(sourceCustom));
 const own=editNamedResponsiveStylePresets([],{action:'create',label:'Saját responsive',scopes,makeId:()=> 'responsive-style-first'},contract).items;assert.equal(isValidNamedResponsiveStylePresets(own,contract),true);
 const targetScopes=scopes.map(s=>({id:s.id===sourceCustom?targetCustom:s.id,maxWidth:s.maxWidth})),properties=listProperties({nodeType:'heading'}),options={targetScopes,contract,normalize:normalizeInspectorValue};
 const plan=planNamedResponsiveStylePreset(own[0],properties,options);assert.equal(plan.valid,true);assert.deepEqual(plan.targets.map(t=>[t.device,t.patch.fontSize]),[['desktop','32px'],['tablet','24px'],['mobile','18px'],[targetCustom,'14px']]);assert.ok(plan.targets.every(t=>t.patch.backgroundColor==='#123456'&&t.patch.width===undefined));
 const mismatched=planNamedResponsiveStylePreset(own[0],properties,{...options,targetScopes:targetScopes.map(s=>s.id===targetCustom?{...s,maxWidth:479}:s)});assert.equal(mismatched.compatible,false);assert.equal(mismatched.valid,false);
 const file=exportNamedResponsiveStyleLibrary(own,contract);assert.ok(!file.includes(sourceCustom));assert.deepEqual(importNamedResponsiveStyleLibrary(file,contract),own);assert.throws(()=>planNamedResponsiveStyleImport(own,own,()=> 'responsive-style-new',contract));
 const imported=planNamedResponsiveStyleImport(own,[{...own[0],label:'Másik'}],()=> 'responsive-style-next',contract);assert.equal(imported[1].id,'responsive-style-next');assert.deepEqual(imported[0],own[0]);
 assert.equal(isValidNamedResponsiveStylePresets([{...own[0],scopes:own[0].scopes.map((s,i)=>i===3?{...s,id:sourceCustom}:s)}],contract),false);
});

test('responsive appearance rejects unsafe file shapes, duplicate shared values and wrong scope signatures',()=>{
 const contract={lookup:getProperty,normalize:normalizeInspectorValue},entry={id:'typography.fontSize',key:'fontSize',value:'22px'},custom='bp_81000000-0000-4000-8000-000000000003',other='bp_81000000-0000-4000-8000-000000000004';
 const scopes=[{id:custom,maxWidth:null,entries:[{...entry,value:'40px'}]},{id:'desktop',maxWidth:1440,entries:[entry]},{id:'tablet',maxWidth:900,entries:[{...entry,value:'20px'}]},{id:'mobile',maxWidth:700,entries:[{...entry,value:'16px'}]}];
 const own=editNamedResponsiveStylePresets([],{action:'create',label:'Széles',scopes,makeId:()=> 'responsive-style-wide'},contract).items;
 const options={targetScopes:scopes.map(s=>({id:s.id===custom?other:s.id,maxWidth:s.maxWidth})),contract,normalize:normalizeInspectorValue};
 const plan=planNamedResponsiveStylePreset(own[0],listProperties({nodeType:'heading'}),options);assert.equal(plan.valid,true);assert.equal(plan.targets[0].device,other);assert.equal(plan.targets[0].patch.fontSize,'40px');
 for(const bad of [{...own[0],shared:[entry],scopes:own[0].scopes},{...own[0],scopes:own[0].scopes.map((s,i)=>i===1?{...s,entries:[{id:'typography.fontFamily',key:'fontFamily',value:'media:11111111-1111-4111-8111-111111111111'}]}:s)},{...own[0],scopes:[...own[0].scopes].reverse()},{...own[0],owner:'secret'}])assert.equal(isValidNamedResponsiveStylePresets([bad],contract),false);
 const envelope=JSON.parse(exportNamedResponsiveStyleLibrary(own,contract));
 for(const text of ['{',' '.repeat(6501),JSON.stringify({...envelope,owner:'secret'}),JSON.stringify({...envelope,kind:'youfreely-named-style-presets'}),JSON.stringify({...envelope,version:2})])assert.throws(()=>importNamedResponsiveStyleLibrary(text,contract));
});

import {isValidNamedPresetShortcutIds,toggleNamedPresetFavorite,recordNamedPresetRecent,buildNamedPresetCatalog,MAX_NAMED_PRESET_RECENTS,MAX_NAMED_PRESET_FAVORITES} from '../core/named-preset-shortcuts.js';
test('unified named preset catalog filters only own libraries by accent-insensitive name, kind, favorites and recency',()=>{
 const lists={properties:[{id:'property-small',label:'Kis címsor',group:'typography',entries:[{}]}],styles:[{id:'style-blue',label:'Kék háttér',entries:[{},{}]}],responsive:[{id:'responsive-style-own',label:'Eltérő nézetek',scopes:[{},{},{}]}]};
 const favorites=toggleNamedPresetFavorite([], 'style-blue'),recents=recordNamedPresetRecent(recordNamedPresetRecent([],'style-blue'),'responsive-style-own');
 assert.deepEqual(toggleNamedPresetFavorite(favorites,'style-blue'),[]);
 assert.deepEqual(recents,['responsive-style-own','style-blue']);
 for(const invalid of [['node-secret'],['style-x','style-x'],[{}],Array.from({length:MAX_NAMED_PRESET_FAVORITES+1},(_,i)=>'style-'+i)])assert.equal(isValidNamedPresetShortcutIds(invalid,MAX_NAMED_PRESET_FAVORITES),false);
 assert.equal(recordNamedPresetRecent(Array.from({length:MAX_NAMED_PRESET_RECENTS},(_,i)=>'property-'+i),'style-new').length,MAX_NAMED_PRESET_RECENTS);
 const options={...lists,favorites,recents,groupLabel:()=> 'Tipográfia'};
 assert.equal(buildNamedPresetCatalog({...options,query:'kek hatter'}).rows[0].id,'style-blue');
 assert.equal(buildNamedPresetCatalog({...options,kind:'responsive'}).rows[0].id,'responsive-style-own');
 assert.deepEqual(buildNamedPresetCatalog({...options,favoriteOnly:true}).rows.map(x=>x.id),['style-blue']);
 assert.equal(buildNamedPresetCatalog({...options,sort:'recent'}).rows[0].id,'responsive-style-own');
 assert.equal(buildNamedPresetCatalog({...options,lists:undefined,favorites:['style-foreign'],favoriteOnly:true}).rows.length,0);
 assert.equal(buildNamedPresetCatalog(options).total,3);
});
