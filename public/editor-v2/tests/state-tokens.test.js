import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261205-studio-tools-v1';
import {execute} from '../core/commands.js?v=20261205-studio-tools-v1';
import {defaultTokens,normalizeTokens,tokenReference,parseTokenReference,compatibleTokens} from '../core/design-tokens.js';
import {normalizeInspectorValue} from '../core/property-values.js?v=20261205-studio-tools-v1';
import {getProperty} from '../core/property-registry.js?v=20261205-studio-tools-v1';
import {STATE_PROPERTY_IDS,listStateProperties,normalizeStatePatch,buildStateStyles,hasStateStyles} from '../core/state-styles.js?v=20261205-studio-tools-v1';
import {assertValidEditorDocument} from '../core/validation.js?v=20261205-studio-tools-v1';

test('token bindings are canonical, compatible with the target field and cannot introduce cycles or scripts',()=>{
  assert.equal(parseTokenReference(tokenReference('colors.primary')),'colors.primary');
  assert.equal(normalizeInspectorValue(getProperty('typography.color'),tokenReference('colors.primary')),tokenReference('colors.primary'));
  assert.throws(()=>normalizeInspectorValue(getProperty('size.width'),tokenReference('colors.primary')));
  assert.equal(compatibleTokens(getProperty('typography.fontFamily')).includes('typography.font'),true);
  for(const value of ['#abc','#abcd','#aabbcc','#aabbccdd']){const tokens=defaultTokens();tokens.colors.primary=value;assert.equal(normalizeTokens(tokens).colors.primary,value,`${value} is a supported CSS HEX color`)}
  for(const value of ['#abcde','#aabbccd','#gggg']){const tokens=defaultTokens();tokens.colors.primary=value;assert.throws(()=>normalizeTokens(tokens),`${value} is not a supported CSS HEX color`)}
  for(const value of ['url(https://external.test)','var(--creator-colors-text)','</style><script>bad</script>']){const tokens=defaultTokens();tokens.colors.primary=value;assert.throws(()=>normalizeTokens(tokens))}
  const tokens=defaultTokens();tokens.typography.font='bad;font-size:0';assert.throws(()=>normalizeTokens(tokens));
});

test('hover/focus styles inherit by device, remain independent of the base style and Undo is atomic',()=>{
  const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'button',authored:true,style:{color:'#112233'}}});const id=state.selection.primaryId;
  execute(state,{type:'states.set',payload:{nodeId:id,state:'hover',device:'desktop',patch:{color:'#aabbcc',scale:'1.1'}}});
  const node=activePage(state).nodes[id];assert.equal(node.style.color,'#112233');assert.match(buildStateStyles(activePage(state),'mobile'),/color:#aabbcc!important/);
  execute(state,{type:'states.set',payload:{nodeId:id,state:'hover',device:'mobile',patch:{color:'#ff6600'}}});assert.match(buildStateStyles(activePage(state),'mobile'),/color:#ff6600!important/);
  execute(state,{type:'history.undo'});assert.match(buildStateStyles(activePage(state),'mobile'),/color:#aabbcc!important/);
  assert.throws(()=>execute(state,{type:'states.set',payload:{nodeId:id,state:'hover',device:'desktop',patch:{backgroundImage:'url(javascript:bad())'}}}));
  assert.throws(()=>execute(state,{type:'states.set',payload:{nodeId:id,state:'fake',device:'desktop',patch:{color:'#aabbcc'}}}));
  execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});assert.throws(()=>execute(state,{type:'states.set',payload:{nodeId:id,state:'hover',device:'desktop',patch:{color:'#000000'}}}),/locked/);
});

test('keyboard focusability is derived from valid focus-visible styles at the active responsive breakpoint',()=>{
  const node={metadata:{stateVersion:1},states:{hover:{desktop:{color:'#aabbcc'}},'focus-visible':{desktop:{backgroundColor:'#112233'},mobile:{backgroundColor:'#445566'}}}};
  assert.equal(hasStateStyles(node,'hover','desktop'),true);
  assert.equal(hasStateStyles(node,'focus-visible','desktop'),true);
  assert.equal(hasStateStyles(node,'focus-visible','mobile'),true);
  assert.equal(hasStateStyles(node,'focus-visible','tablet'),true,'tablet inherits the desktop value');
  assert.equal(hasStateStyles(node,'fake','desktop'),false);
  assert.equal(hasStateStyles({...node,metadata:{}},'focus-visible','desktop'),false);
  assert.equal(hasStateStyles({...node,states:{'focus-visible':{desktop:{backgroundColor:'not-a-color'}}}},'focus-visible','desktop'),false);
  assert.equal(hasStateStyles({states:{focus:{outlineColor:'#09f'}}},'focus-visible','desktop'),true,'legacy focus outlines remain keyboard reachable');
  assert.equal(hasStateStyles({states:{focus:{outlineColor:'not-a-color'}}},'focus-visible','desktop'),false);
});

test('versioned saved interaction states reject invalid persisted CSS while legacy pages remain compatible',()=>{
  const invalid=[
    ['color','url(javascript:alert(1))'],['backgroundColor','url(javascript:alert(1))'],
    ['backgroundImage','url(javascript:alert(1))'],['borderColor','url(javascript:alert(1))'],
    ['boxShadow','url(javascript:alert(1))'],['opacity','2'],['textDecoration','blink'],
    ['fontWeight','1000'],['rotate','361deg'],['scale','0']
  ];
  for(const [key,value] of invalid){
    const state=createEditorState(createDocument());
    execute(state,{type:'element.add',payload:{type:'text',parentId:activePage(state).rootId,props:{text:'Validated interaction state'}}});
    const node=activePage(state).nodes[state.selection.primaryId];node.metadata.stateVersion=1;
    node.states={hover:{desktop:{[key]:value}}};
    assert.throws(()=>assertValidEditorDocument(state.document),`${key} rejects an invalid persisted value`);
    assert.equal(node.states.hover.desktop[key],value,`${key} validation does not mutate the rejected document`);
  }

  const legacy=createEditorState(createDocument());
  execute(legacy,{type:'element.add',payload:{type:'text',parentId:activePage(legacy).rootId,props:{text:'Legacy interaction state'}}});
  const legacyPage=activePage(legacy),legacyNode=legacyPage.nodes[legacy.selection.primaryId];
  legacyNode.states={hover:{desktop:{backgroundImage:'url(javascript:alert(1))'}}};
  assert.doesNotThrow(()=>assertValidEditorDocument(legacy.document),'unversioned legacy state data remains loadable');
  assert.equal(buildStateStyles(legacyPage,'desktop'),'','legacy state values do not enter versioned public CSS');
});


const newStateValues={
  fontStyle:'italic',textShadow:'0 2px 8px #0006',textDecorationThickness:'3px',textUnderlineOffset:'6px',
  borderRadius:'24px',borderTopLeftRadius:'4px',borderTopRightRadius:'8px',borderBottomRightRadius:'12px',borderBottomLeftRadius:'16px',
  filter:'saturate(1.5)',backdropFilter:'blur(12px) saturate(1.4)',mixBlendMode:'multiply',backgroundBlendMode:'soft-light',isolation:'isolate',
  transformOrigin:'0% 0%',translate:'0px -8px'
};
const cssKey=key=>key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase());

test('expanded state Inspector reuses 26 typed visual properties and honors applicability',()=>{
  assert.equal(STATE_PROPERTY_IDS.length,26);
  assert.equal(new Set(STATE_PROPERTY_IDS).size,26);
  const properties=listStateProperties({type:'button'}),rootProperties=listStateProperties({type:'root'});
  for(const [key,value] of Object.entries(newStateValues)){
    const property=properties.find(item=>item.key===key);assert.ok(property,key);
    assert.equal(property.responsive,true,key);assert.equal(normalizeInspectorValue(property,value),value,key);
  }
  for(const key of ['transformOrigin','translate','backdropFilter','mixBlendMode','backgroundBlendMode','isolation','textDecorationThickness','textUnderlineOffset']){
    assert.ok(!rootProperties.some(item=>item.key===key),`${key} not exposed on root`);
    assert.throws(()=>normalizeStatePatch({type:'root',states:{}},'hover','desktop',{[key]:newStateValues[key]}),/nem használható/);
  }
  for(const key of ['x','y','width','display','zIndex','backgroundAssetId','href','animationName','transition','outline'])assert.throws(()=>normalizeStatePatch({type:'button',states:{}},'hover','desktop',{[key]:'none'}),/nem használható/);
});

test('all expanded effects stay responsive state overrides with exact CSS order and atomic reset/undo',()=>{
  const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'button',style:{borderRadius:'4px',color:'#112233'}}});const id=state.selection.primaryId;
  execute(state,{type:'states.set',payload:{nodeId:id,state:'hover',device:'desktop',patch:{textDecoration:'underline',...newStateValues}}});
  execute(state,{type:'states.set',payload:{nodeId:id,state:'focus-visible',device:'tablet',patch:{filter:'grayscale(1)',borderRadius:'8px',translate:'none',color:'#123456'}}});
  const get=()=>activePage(state).nodes[id];assert.equal(get().style.borderRadius,'4px');assert.equal(get().style.color,'#112233');
  const css=buildStateStyles(activePage(state),'mobile');
  for(const [key,value] of Object.entries(newStateValues))assert.ok(css.includes(`${cssKey(key)}:${value}!important;`),key);
  assert.ok(css.indexOf('border-radius:24px')<css.indexOf('border-top-left-radius:4px'),'shorthand comes before all per-corner overrides');
  assert.ok(css.indexOf('text-decoration:underline')<css.indexOf('text-decoration-thickness:3px'),'decoration shorthand before thickness');
  assert.ok(css.lastIndexOf('filter:grayscale(1)')>css.lastIndexOf('filter:saturate(1.5)'),'focus wins when native hover and focus coincide');
  assert.match(css,/@media \(hover: hover\)/);assert.match(css,/@media \(prefers-reduced-motion: no-preference\)/);
  assert.equal(hasStateStyles(get(),'focus-visible','desktop'),false);assert.equal(hasStateStyles(get(),'focus-visible','mobile'),true);
  execute(state,{type:'states.set',payload:{nodeId:id,state:'hover',device:'tablet',patch:{translate:'0px 8px',filter:'contrast(1.2)'}}});
  assert.equal(get().states.hover.tablet.translate,'0px 8px');assert.match(buildStateStyles(activePage(state),'mobile'),/translate:0px 8px!important/);
  execute(state,{type:'states.set',payload:{nodeId:id,state:'hover',device:'tablet',patch:{translate:undefined,filter:undefined}}});
  assert.equal(get().states.hover.tablet.translate,undefined);assert.equal(get().states.hover.tablet.filter,undefined);assert.match(buildStateStyles(activePage(state),'mobile'),/translate:0px -8px!important/);
  execute(state,{type:'history.undo'});assert.equal(get().states.hover.tablet.translate,'0px 8px');assert.equal(get().states.hover.tablet.filter,'contrast(1.2)');
  execute(state,{type:'history.redo'});assert.equal(get().states.hover.tablet.translate,undefined);assert.equal(get().states.hover.desktop.filter,'saturate(1.5)');
  assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
});

test('state effects reject injected values and keep a valid wider visual override when malformed data renders defensively',()=>{
  const node={id:'safe-id',type:'text',metadata:{stateVersion:1},states:{hover:{desktop:newStateValues}}};
  const invalid=Object.fromEntries(Object.keys(newStateValues).map(key=>[key,'url(/private); color:red']));
  for(const [key,value] of Object.entries(invalid))assert.throws(()=>normalizeStatePatch(node,'hover','tablet',{[key]:value}),undefined,key);
  const malformed={...node,states:{hover:{desktop:newStateValues,tablet:invalid,mobile:{translate:{bad:'0px 100px'},borderRadius:'bad'}}}};
  const css=buildStateStyles({nodes:{'safe-id':malformed}},'mobile');
  for(const [key,value] of Object.entries(newStateValues))assert.ok(css.includes(`${cssKey(key)}:${value}!important;`),key);
  assert.equal(css.includes('/private'),false);
  assert.equal(buildStateStyles({nodes:{wrong:{...node,id:'a"]{}body{color:red'}}},'desktop'),'','id cannot escape selector');
  assert.equal(buildStateStyles({nodes:{wrong:{...node,type:'root',states:{hover:{desktop:{translate:'0px -8px'}}}}}},'desktop'),'','root has no forbidden state effect');
  const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'text'}});
  const persisted=activePage(state).nodes[state.selection.primaryId];persisted.metadata.stateVersion=1;persisted.states=malformed.states;
  assert.throws(()=>assertValidEditorDocument(state.document),'invalid authored state still blocks Save/Publish');
});

test('site motion policy uses an explicit typed choice and cannot become an unrelated CSS token',()=>{
 const tokens=defaultTokens();assert.equal(tokens.motion.policy,'system');tokens.motion.policy='static';
 assert.equal(normalizeTokens(tokens).motion.policy,'static');
 assert.ok(!compatibleTokens({key:'fontSize'}).includes('motion.policy'));
 for(const invalid of ['none','normal','url(x)','static;display:none',false,2]){const value=structuredClone(tokens);value.motion.policy=invalid;assert.throws(()=>normalizeTokens(value));}
});

test('author static motion suppresses only state transforms while keeping colors and focus styling',()=>{
 const state=createEditorState();execute(state,{type:'element.add',payload:{type:'button'}});const nodeId=state.selection.primaryId;
 execute(state,{type:'states.set',payload:{nodeId,state:'hover',device:'desktop',patch:{backgroundColor:'#123456',scale:'1.1'}}});
 const page=activePage(state);
 const normal=buildStateStyles(page,'desktop'),staticCss=buildStateStyles(page,'desktop',{authorStatic:true});
 assert.match(normal,/scale:1.1!important/);assert.match(staticCss,/background-color:#123456!important/);assert.doesNotMatch(staticCss,/scale:/);
});

test('site gentle preference scales typed native state motion, keeps color, and is a strict token choice',()=>{
 const tokens=defaultTokens();tokens.motion.policy='subtle';assert.equal(normalizeTokens(tokens).motion.policy,'subtle');
 const state=createEditorState();execute(state,{type:'element.add',payload:{type:'button'}});const nodeId=state.selection.primaryId;
 execute(state,{type:'states.set',payload:{nodeId,state:'hover',device:'desktop',patch:{backgroundColor:'#123456',scale:'1.1',rotate:'8deg',translate:'8px 0px'}}});
 const css=buildStateStyles(activePage(state),'desktop',{intensity:.5});
 assert.match(css,/scale:1.05!important/);assert.match(css,/rotate:4deg!important/);assert.match(css,/translate:4px 0px!important/);assert.match(css,/background-color:#123456!important/);
});
