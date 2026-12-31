import assert from 'node:assert/strict';
import test from 'node:test';
import { createDocument, NODE_TYPES } from '../core/schema.js?v=20261202-editor-advanced-v1';
import { describeResponsiveOrigin } from '../ui/responsive-origin.js';
import {responsiveGroupResetActions} from '../ui/responsive-group-reset.js';
import {compileAuthoredBreakpointRegistry,authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS} from '../core/authored-breakpoint-registry.js';
import { createEditorState, activePage } from '../core/state.js?v=20261205-studio-tools-v1';
import { execute, executeCoalesced, executeBatch } from '../core/commands.js?v=20261205-studio-tools-v1';
import { resolveNodeStyle } from '../core/canvas-engine.js?v=20261205-studio-tools-v1';
import { getProperty, listProperties } from '../core/property-registry.js?v=20261205-studio-tools-v1';
import { STYLE_MAP } from '../core/canvas-engine.js?v=20261205-studio-tools-v1';
import { validateInspectorStyleContract } from '../core/inspector-style-contract.js?v=20261205-studio-tools-v1';
import { normalizeInspectorValue, getInspectorValueContract, INSPECTOR_FONTS, INSPECTOR_SHADOWS } from '../core/property-values.js?v=20261205-studio-tools-v1';
import { updateRichTextInlineLink, updateRichTextInlineMark, readRichTextLinkTarget, readRichTextLinkHref, validatedLinkHref } from '../core/richtext-links.js?v=20261202-editor-advanced-v1';
import { normalizeRichText } from '../core/schema.js?v=20261202-editor-advanced-v1';
import { spliceRichTextInlineRuns } from '../core/richtext-paste.js?v=20261222-res013-font-registry-v2';
import { setBlockType,transformRichTextBlockTypes,normalizeRichTextCssColor } from '../core/richtext-engine.js?v=20261202-editor-advanced-v1';
import { ELEMENT_CAPABILITIES, getElementCapability } from '../core/capability-matrix.js?v=20261205-studio-tools-v1';
import { TYPOGRAPHY_PRESETS, typographyPresetPatch } from '../core/typography-presets.js';
import { readRichTextSelectionFormatting, clearRichTextInlineFormatting } from '../core/richtext-links.js?v=20261202-editor-advanced-v1';

test('live typing reaches the model immediately and a burst undoes as one edit',()=>{
  const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'text',props:{text:'Start'}}});
  const nodeId=state.selection.primaryId;
  for(const content of ['Start a','Start ab','Start abc']){
    executeCoalesced(state,{type:'element.content.set',payload:{nodeId,content}},'session-a');
    assert.equal(activePage(state).nodes[nodeId].props.text,content);
  }
  assert.equal(state.history.past.length,2);
  execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[nodeId].props.text,'Start');
  execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[nodeId].props.text,'Start abc');
  execute(state,{type:'style.set',payload:{nodeId,patch:{color:'#123456'}}});
  executeCoalesced(state,{type:'element.content.set',payload:{nodeId,content:'Next'}},'session-a');
  assert.equal(state.history.past.length,4,'a style command separates typing bursts');
  state.history.limit=1;state.history.past=state.history.past.slice(-1);
  executeCoalesced(state,{type:'element.content.set',payload:{nodeId,content:'Next b'}},'session-a');
  assert.equal(state.history.past.length,1,'history truncation must not remove the only undo entry');
});

test('selection formatting reflects mixed values and clearing overrides preserves links',()=>{
  const model=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[
    {type:'text',text:'Hello',marks:['bold'],styles:{fontSize:'24px',fontFamily:'Georgia'},link:{href:'/p/home'}},
    {type:'text',text:' world',marks:[],styles:{fontSize:'16px'}}
  ]}]});
  const range={segments:[{blockIndex:0,from:0,to:11}]};
  const format=readRichTextSelectionFormatting(model,range);
  assert.equal(format.marks.bold,'mixed');assert.ok(format.mixed.includes('fontSize'));assert.ok(format.mixed.includes('fontFamily'));
  const reset=clearRichTextInlineFormatting(model,range);
  assert.equal(reset.blocks[0].children[0].link.href,'/p/home');
  assert.equal(reset.blocks[0].children.map(run=>run.text).join(''),'Hello world');
  assert.ok(reset.blocks[0].children.every(run=>!run.marks.length&&!run.styles));
  assert.equal(model.blocks[0].children[0].styles.fontSize,'24px','source content remains immutable');
});

test('creator typography roles use valid shared properties at every breakpoint',()=>{
  for(const preset of TYPOGRAPHY_PRESETS)for(const device of ['desktop','tablet','mobile']){
    const patch=typographyPresetPatch(preset.id,device);
    for(const [key,value] of Object.entries(patch)){
      const property=listProperties().find(item=>item.key===key);
      assert.ok(property,`${preset.id}: ${key}`);assert.equal(STYLE_MAP[key],key);
      assert.equal(normalizeInspectorValue(property,value),value);
    }
  }
  assert.equal(typographyPresetPatch('hero','mobile').fontSize,'40px');
  assert.throws(()=>typographyPresetPatch('unknown','desktop'));
});

test('typed Inspector controls validate display values before the command path', () => {
  const width = getProperty('size.width');
  assert.equal(normalizeInspectorValue(width,'50%'),'50%');
  assert.equal(normalizeInspectorValue(width,'auto'),'auto');
  assert.throws(()=>normalizeInspectorValue(width,'calc(1px + url(javascript:x))'));
  assert.throws(()=>normalizeInspectorValue(width,'2em'));
  assert.throws(()=>normalizeInspectorValue(width,'-20px'));
  assert.equal(normalizeInspectorValue(getProperty('spacing.padding'),'8px 16px 8px 16px'),'8px 16px 8px 16px');
  assert.throws(()=>normalizeInspectorValue(getProperty('spacing.padding'),'8px 8px 8px 8px 8px'));
  assert.throws(()=>normalizeInspectorValue(getProperty('spacing.padding'),'-8px'));
  assert.equal(normalizeInspectorValue(getProperty('opacity.value'),'0.5'),'0.5');
  assert.throws(()=>normalizeInspectorValue(getProperty('opacity.value'),'7'));
  assert.throws(()=>normalizeInspectorValue(getProperty('opacity.value'),'not-a-number'));
  assert.equal(normalizeInspectorValue(getProperty('position.zIndex'),'-12'),'-12');
  assert.throws(()=>normalizeInspectorValue(getProperty('position.zIndex'),'1.5'));
  assert.equal(normalizeInspectorValue(getProperty('background.color'),'#abc123'),'#abc123');
  assert.throws(()=>normalizeInspectorValue(getProperty('background.color'),'red;url(http://bad)'));
  assert.equal(normalizeInspectorValue(getProperty('typography.fontFamily'),'Georgia'),'Georgia');
  assert.throws(()=>normalizeInspectorValue(getProperty('typography.fontFamily'),'UnapprovedFont'));
  assert.equal(normalizeInspectorValue(getProperty('shadow.box'),'none'),'none');
  assert.throws(()=>normalizeInspectorValue(getProperty('background.image'),'javascript:1'));
  assert.equal(normalizeInspectorValue(getProperty('background.image'),'6b1c2e65-e46e-4764-b234-123456789abc'),'6b1c2e65-e46e-4764-b234-123456789abc');
  assert.equal(normalizeInspectorValue(getProperty('content.href'),'/p/home'),'/p/home');
  assert.equal(normalizeInspectorValue(getProperty('content.href'),'mailto:team@example.org'),'mailto:team@example.org');
  assert.equal(getInspectorValueContract(getProperty('content.href')).maxLength,2048);
  assert.equal(normalizeInspectorValue(getProperty('content.href'),'/'+ 'a'.repeat(2047)).length,2048);
  assert.throws(()=>normalizeInspectorValue(getProperty('content.href'),'/'+ 'a'.repeat(2048)),/hivatkozás/);
  assert.throws(()=>normalizeInspectorValue(getProperty('content.href'),'javascript:alert(1)'));
  assert.equal(normalizeInspectorValue(getProperty('size.maxWidth'),'80vw'),'80vw');
  assert.throws(()=>normalizeInspectorValue(getProperty('size.minHeight'),'-1px'));
  assert.equal(normalizeInspectorValue(getProperty('radius.topLeft'),'12px'),'12px');
  assert.throws(()=>normalizeInspectorValue(getProperty('radius.topLeft'),'12px;display:none'));
  assert.equal(normalizeInspectorValue(getProperty('flex.basis'),'auto'),'auto');
  assert.equal(normalizeInspectorValue(getProperty('grid.column'),'1 / -1'),'1 / -1');
  assert.throws(()=>normalizeInspectorValue(getProperty('grid.column'),'999 / -1'));
});

test('responsive item order has a bounded integer contract and shared render route',()=>{
  const property=getProperty('flex.order');
  assert.equal(property.defaultValue,'0');
  assert.deepEqual(property.layoutContext,{kind:'item',parentModes:['flex','grid']});
  assert.equal(STYLE_MAP.order,'order');
  for(const value of ['-100','-1','0','1','100']) assert.equal(normalizeInspectorValue(property,value),value);
  for(const value of ['-101','101','0.5','NaN','1;display:none','url(javascript:x)']) assert.throws(()=>normalizeInspectorValue(property,value));
  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:'container',style:{display:'flex'}}});
  const parentId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:'text',parentId}});
  const nodeId=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId,device:'tablet',patch:{order:'-1'}}});
  const node=activePage(state).nodes[nodeId];
  assert.equal(validateInspectorStyleContract(node),true,'server publication uses the same typed order contract');
  const invalid=structuredClone(node);invalid.responsive.tablet.order='1.5';
  assert.equal(validateInspectorStyleContract(invalid),false,'a forged fractional order cannot pass the publication contract');
});

test('font and shadow controls, contracts, and value validation share one allowed-value source',()=>{
  const font=getProperty('typography.fontFamily');
  const shadow=getProperty('shadow.box');
  assert.deepEqual(getInspectorValueContract(font).values,INSPECTOR_FONTS);
  assert.deepEqual(getInspectorValueContract(shadow).values,INSPECTOR_SHADOWS);
  for(const value of INSPECTOR_FONTS)assert.equal(normalizeInspectorValue(font,value),value);
  for(const value of INSPECTOR_SHADOWS)assert.equal(normalizeInspectorValue(shadow,value),value);
  assert.throws(()=>normalizeInspectorValue(font,'UnapprovedFont'));
  assert.throws(()=>normalizeInspectorValue(shadow,'0 0 0 999px red'));
});

test('asset Inspector values require canonical UUID groups, version, and variant',()=>{
  const asset=getProperty('background.image');
  const valid='6b1c2e65-e46e-4764-b234-123456789abc';
  assert.equal(normalizeInspectorValue(asset,valid),valid);
  assert.equal(normalizeInspectorValue(asset,'none'),'none');
  assert.throws(()=>normalizeInspectorValue(asset,'-'.repeat(36)),/Érvénytelen Médiatár-azonosító/);
  assert.throws(()=>normalizeInspectorValue(asset,'1'.repeat(36)),/Érvénytelen Médiatár-azonosító/);
  assert.throws(()=>normalizeInspectorValue(asset,'6b1c2e65-e46e4764-b234-123456789abc'),/Érvénytelen Médiatár-azonosító/);
  assert.throws(()=>normalizeInspectorValue(asset,'6b1c2e65-e46e-0764-b234-123456789abc'),/Érvénytelen Médiatár-azonosító/);
  assert.throws(()=>normalizeInspectorValue(asset,'6b1c2e65-e46e-4764-0234-123456789abc'),/Érvénytelen Médiatár-azonosító/);
});

test('color Inspector accepts only standard CSS hexadecimal lengths and transparent',()=>{
  const color=getProperty('background.color');
  for(const value of ['#abc','#abcd','#aabbcc','#aabbccdd','transparent','#ABCD']){
    assert.equal(normalizeInspectorValue(color,value),value,`${value} is a supported color`);
  }
  for(const value of ['#12345','#1234567','#123456789','#12','#ggg','red',' #12345 ']){
    assert.throws(()=>normalizeInspectorValue(color,value),/HEX színt/,`${value} is not a supported color`);
  }
});

test('box spacing accepts CSS lengths and margin auto but rejects invalid padding and units',()=>{
  const margin=getProperty('spacing.margin'),padding=getProperty('spacing.padding');
  assert.equal(normalizeInspectorValue(margin,'0 auto'),'0 auto');
  assert.equal(normalizeInspectorValue(margin,' -4px   5vw  2rem  auto '),'-4px 5vw 2rem auto');
  assert.equal(normalizeInspectorValue(padding,'1em 2vh 3vw 4%'),'1em 2vh 3vw 4%');
  for(const value of ['auto','8px auto','0 auto 0 0','-2px','1fr','2ch','calc(2px + 1px)']){
    assert.throws(()=>normalizeInspectorValue(padding,value),undefined,`padding: ${value}`);
  }
  for(const value of ['1fr','2ch','calc(2px + 1px)']){
    assert.throws(()=>normalizeInspectorValue(margin,value),undefined,`margin: ${value}`);
  }
});

test('every registry style preset is accepted by its canonical property validator',()=>{
  const withPresets=listProperties().filter(property=>property.presets?.length);
  assert.ok(withPresets.length>=20,'the common visual groups expose useful presets');
  for(const property of withPresets){
    for(const preset of property.presets){
      assert.equal(normalizeInspectorValue(property,preset.value),preset.value,`${property.id}: ${preset.label}`);
    }
  }
});

test('expanded typography fields use the canonical CSS renderer allowlist',()=>{
  const fields={
    'typography.fontStyle':['normal','italic'],
    'typography.textTransform':['none','uppercase','lowercase','capitalize'],
    'typography.textDecoration':['none','underline','line-through','overline']
  };
  for(const [id,values] of Object.entries(fields)){
    const property=getProperty(id);
    assert.ok(property,`${id} is registered`);
    assert.equal(STYLE_MAP[property.key],property.key,`${id} is rendered on the canvas and public page`);
    for(const value of values)assert.equal(normalizeInspectorValue(property,value),value);
  }
});

test('typed changes use Page Model commands, responsive overrides and undo', () => {
  const state = createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT}});
  const nodeId = state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{
    nodeId,device:'desktop',patch:{
      width:normalizeInspectorValue(getProperty('size.width'),'300px'),
      backgroundColor:normalizeInspectorValue(getProperty('background.color'),'#123456')
    }
  }});
  execute(state,{type:'responsive.set',payload:{
    nodeId,device:'mobile',patch:{width:normalizeInspectorValue(getProperty('size.width'),'100%')}
  }});
  const node = activePage(state).nodes[nodeId];
  assert.equal(resolveNodeStyle(node,'mobile').width,'100%');
  assert.equal(resolveNodeStyle(node,'tablet').width,'300px');
  assert.equal(resolveNodeStyle(node,'desktop').backgroundColor,'#123456');
  execute(state,{type:'history.undo'});
  assert.notEqual(resolveNodeStyle(activePage(state).nodes[nodeId],'mobile').width,'100%');
});

test('Flex and Grid Inspector properties resolve from the same responsive Page Model on canvas', () => {
  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.GRID}});
  const nodeId=state.selection.primaryId;
  const columns=getProperty('grid.columns');
  execute(state,{type:'responsive.set',payload:{nodeId,device:'desktop',patch:{
    display:normalizeInspectorValue(getProperty('layout.display'),'grid'),
    gridTemplateColumns:normalizeInspectorValue(columns,'repeat(2, minmax(0, 1fr))')
  }}});
  execute(state,{type:'responsive.set',payload:{nodeId,device:'mobile',patch:{
    gridTemplateColumns:normalizeInspectorValue(columns,'1fr')
  }}});
  const node=activePage(state).nodes[nodeId];
  assert.equal(resolveNodeStyle(node,'desktop').gridTemplateColumns,'repeat(2, minmax(0, 1fr))');
  assert.equal(resolveNodeStyle(node,'tablet').gridTemplateColumns,'repeat(2, minmax(0, 1fr))');
  assert.equal(resolveNodeStyle(node,'mobile').gridTemplateColumns,'1fr');
  execute(state,{type:'history.undo'});
  assert.equal(resolveNodeStyle(activePage(state).nodes[nodeId],'mobile').gridTemplateColumns,'repeat(2, minmax(0, 1fr))');
});

test('every palette node type has an explicit honest capability classification', () => {
  assert.deepEqual(Object.keys(ELEMENT_CAPABILITIES).sort(),Object.values(NODE_TYPES).sort());
  for(const type of Object.values(NODE_TYPES)){
    const capability=getElementCapability(type);
    assert.ok(['PARTIAL','PLANNED'].includes(capability.status));
    assert.ok(['PARTIAL','PLANNED'].includes(capability.inspector));
    assert.ok(['PARTIAL','PLANNED'].includes(capability.public));
  }
  assert.equal(getElementCapability(NODE_TYPES.RICHTEXT).status,'PARTIAL');
  assert.equal(getElementCapability(NODE_TYPES.FORM).public,'PARTIAL');
  assert.equal(getElementCapability(NODE_TYPES.TABLE).public,'PARTIAL');
});

const documentModel = {
  schemaVersion:1,type:'richtext-document',
  blocks:[{type:'paragraph',children:[
    {type:'text',text:'Hello ',marks:[]},
    {type:'text',text:'world',marks:[]},
    {type:'text',text:' again',marks:[]}
  ]}]
};

test('Rich Text creates, updates and removes safe structured links without rewriting neighboring runs', () => {
  const link=updateRichTextInlineLink(documentModel,{blockIndex:0,from:6,to:11},'/p/home');
  assert.deepEqual(link.blocks[0].children.map(x=>x.text),['Hello ','world',' again']);
  assert.equal(link.blocks[0].children[1].link.href,'/p/home');
  assert.equal(documentModel.blocks[0].children[1].link,undefined);
  const replacement=updateRichTextInlineLink(link,{blockIndex:0,from:6,to:11},'https://example.org/');
  assert.equal(replacement.blocks[0].children[1].link.target,'_blank');
  assert.equal(replacement.blocks[0].children[1].link.rel,'noopener noreferrer');
  const unlinked=updateRichTextInlineLink(replacement,{blockIndex:0,from:6,to:11},null);
  assert.equal(unlinked.blocks[0].children[0].text,'Hello world again');
  assert.equal(unlinked.blocks[0].children[0].link,undefined);
});

test('Rich Text link targets use safe automatic defaults, preserve explicit choice, and reject unsafe target tokens',()=>{
  const internal=updateRichTextInlineLink(documentModel,{blockIndex:0,from:6,to:11},'/p/home');
  assert.equal(internal.blocks[0].children[1].link.target,undefined,'internal links default to the current tab');
  assert.equal(readRichTextLinkTarget(internal,{blockIndex:0,from:6,to:11}),'auto');
  const external=updateRichTextInlineLink(documentModel,{blockIndex:0,from:6,to:11},'HTTP://example.org/');
  assert.deepEqual(external.blocks[0].children[1].link,{href:'HTTP://example.org/',target:'_blank',rel:'noopener noreferrer'},'external links default to a protected new tab regardless of URL scheme case');
  const sameTab=updateRichTextInlineLink(documentModel,{blockIndex:0,from:6,to:11},'https://example.org/','_self');
  assert.deepEqual(sameTab.blocks[0].children[1].link,{href:'https://example.org/',target:'_self'});
  assert.equal(readRichTextLinkTarget(sameTab,{blockIndex:0,from:6,to:11}),'_self');
  const newTab=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'world',marks:[],link:{href:'/p/home',target:'_blank',rel:'opener'}}]}]});
  assert.deepEqual(newTab.blocks[0].children[0].link,{href:'/p/home',target:'_blank',rel:'noopener noreferrer'},'normalization forces the safe rel token even for a same-origin link');
  assert.throws(()=>updateRichTextInlineLink(documentModel,{blockIndex:0,from:6,to:11},'/p/home','_parent'));
  assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'world',marks:[],link:{href:'/p/home',target:'_top'}}]}]}));
});

test('mixed Rich Text link targets stay explicit and are preserved when the selected URL changes',()=>{
  const mixed={schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[
    {type:'text',text:'same ',marks:[],link:{href:'/p/old',target:'_self'}},
    {type:'text',text:'new',marks:[],link:{href:'https://old.example/',target:'_blank',rel:'noopener noreferrer'}}
  ]}]};
  const range={blockIndex:0,from:0,to:8};
  assert.equal(readRichTextLinkTarget(mixed,range),'mixed');
  const changed=updateRichTextInlineLink(mixed,range,'https://next.example/','preserve');
  const links=changed.blocks[0].children.map(run=>run.link);
  assert.deepEqual(links,[
    {href:'https://next.example/',target:'_self'},
    {href:'https://next.example/',target:'_blank',rel:'noopener noreferrer'}
  ]);
  assert.equal(readRichTextLinkTarget(changed,range),'mixed');
  assert.equal(mixed.blocks[0].children[0].link.href,'/p/old','editing returns a new model without mutating the existing draft');
  assert.throws(()=>updateRichTextInlineLink(mixed,range,'/p/new','unknown'));
});

test('multi-block link edits preserve block structure, targets, and links outside the selection',()=>{
  const model=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[
    {type:'paragraph',children:[
      {type:'text',text:'Keep ',marks:[],link:{href:'/p/keep'}},
      {type:'text',text:'Alpha',marks:['bold'],link:{href:'/p/old',target:'_self'}},
      {type:'text',text:'!',marks:[]}
    ]},
    {type:'heading',level:2,children:[
      {type:'text',text:'Beta',marks:['italic'],link:{href:'https://old.example/',target:'_blank',rel:'noopener noreferrer'}},
      {type:'text',text:' end',marks:[]}
    ]}
  ]});
  const range={segments:[{blockIndex:0,from:5,to:10},{blockIndex:1,from:0,to:4}]};
  assert.equal(readRichTextLinkHref(model,range),'mixed');
  assert.equal(readRichTextLinkTarget(model,range),'mixed');
  const changed=updateRichTextInlineLink(model,range,'https://next.example/','preserve');
  assert.equal(changed.blocks[0].children[0].link.href,'/p/keep');
  assert.deepEqual(changed.blocks[0].children[1].link,{href:'https://next.example/',target:'_self'});
  assert.deepEqual(changed.blocks[1].children[0].link,{href:'https://next.example/',target:'_blank',rel:'noopener noreferrer'});
  assert.deepEqual(changed.blocks.map(block=>block.type),['paragraph','heading']);
  assert.deepEqual(changed.blocks[0].children[1].marks,['bold']);
  assert.deepEqual(changed.blocks[1].children[0].marks,['italic']);
  assert.equal(model.blocks[0].children[1].link.href,'/p/old','the original document remains immutable');
  const removed=updateRichTextInlineLink(changed,range,null);
  assert.equal(removed.blocks[0].children[1].link,undefined);
  assert.equal(removed.blocks[1].children[0].link,undefined);
  assert.equal(removed.blocks[0].children[0].link.href,'/p/keep','unselected links remain intact');
  assert.deepEqual(normalizeRichText(removed),removed);
});

test('Rich Text Inspector reads a shared, mixed or absent selected link URL',()=>{
  const model=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[
    {type:'text',text:'plain ',marks:[]},
    {type:'text',text:'first',marks:[],link:{href:'/p/first'}},
    {type:'text',text:' and ',marks:[]},
    {type:'text',text:'second',marks:[],link:{href:'/p/second'}}
  ]}]});
  assert.equal(readRichTextLinkHref(model,{blockIndex:0,from:6,to:11}),'/p/first');
  assert.equal(readRichTextLinkHref(model,{blockIndex:0,from:6,to:21}),'mixed','a selected link plus plain text or a different destination must not claim one URL');
  assert.equal(readRichTextLinkHref(model,{blockIndex:0,from:0,to:5}),'','plain text has no selected href');
});

test('Rich Text link edits save through the real command, keep Undo/Redo, never publish', () => {
  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT}});
  const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:documentModel}});
  const before=JSON.stringify(activePage(state).nodes[nodeId].props.richText);
  const linked=updateRichTextInlineLink(documentModel,{blockIndex:0,from:6,to:11},'/p/home');
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:linked}});
  assert.equal(activePage(state).nodes[nodeId].props.richText.blocks[0].children[1].link.href,'/p/home');
  execute(state,{type:'history.undo'});
  assert.equal(JSON.stringify(activePage(state).nodes[nodeId].props.richText),before);
  execute(state,{type:'history.redo'});
  assert.equal(activePage(state).nodes[nodeId].props.richText.blocks[0].children[1].link.href,'/p/home');
  assert.notEqual(activePage(state).status,'published');
});

test('unsafe schemes and invalid/empty selections are rejected without changing the document', () => {
  for (const href of ['javascript:alert(1)','data:text/html,foo','//phishing.test','https://u:p@example.org','https://bad\\path','']) {
    assert.throws(()=>validatedLinkHref(href),{name:'Error'});
  }
  for (const href of ['#','#rossz horgony','#bad%2Fanchor','#bad%ZZ','#'+('a'.repeat(81)),'/p/cel#rossz horgony']) {
    assert.throws(()=>validatedLinkHref(href),/horgonyazonosító/,`malformed same-page anchor is rejected: ${href}`);
  }
  assert.equal(validatedLinkHref('/p/about'),'/p/about');
  assert.equal(validatedLinkHref('#bemutatkozas'),'#bemutatkozas');
  assert.equal(validatedLinkHref('#legacy%2Dtarget'),'#legacy%2Dtarget','percent-encoded canonical anchor IDs remain supported');
  assert.equal(validatedLinkHref('/p/cel#legacy%2Dtarget'),'/p/cel#legacy%2Dtarget');
  assert.equal(validatedLinkHref('mailto:hello@example.org'),'mailto:hello@example.org');
  assert.throws(()=>updateRichTextInlineLink(documentModel,{blockIndex:0,from:5,to:5},'/p/home'));
  assert.throws(()=>updateRichTextInlineLink(documentModel,{blockIndex:0,from:0,to:500},'/p/home'));
  assert.throws(()=>updateRichTextInlineLink(documentModel,{blockIndex:99,from:0,to:2},'/p/home'));
});

test('inline marks, link and block transforms preserve content through commands and undo', () => {
  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT}});
  const nodeId=state.selection.primaryId;
  const bold=updateRichTextInlineMark(documentModel,{blockIndex:0,from:6,to:11},'bold');
  const linked=updateRichTextInlineLink(bold,{blockIndex:0,from:6,to:11},'/p/home');
  const list=setBlockType(linked,0,17,'bulleted-list');
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:list}});
  const persisted=activePage(state).nodes[nodeId].props.richText;
  assert.equal(persisted.blocks[0].type,'bulleted-list');
  assert.deepEqual(persisted.blocks[0].items[0][1].marks,['bold']);
  assert.equal(persisted.blocks[0].items[0][1].link.href,'/p/home');
  assert.deepEqual(normalizeRichText(persisted),persisted);
  execute(state,{type:'history.undo'});
  assert.equal(activePage(state).nodes[nodeId].props.richText.blocks[0].type,'paragraph');
  execute(state,{type:'history.redo'});
  assert.deepEqual(activePage(state).nodes[nodeId].props.richText,persisted);
  const unbold=updateRichTextInlineMark(bold,{blockIndex:0,from:6,to:11},'bold');
  assert.equal(unbold.blocks[0].children.every(run=>run.marks.length===0),true);
  assert.throws(()=>updateRichTextInlineMark(documentModel,{blockIndex:0,from:0,to:2},'script'));
});


test('group breakpoint reset is atomic and preserves other groups, devices and one-step Undo',()=>{
  const state=createEditorState(createDocument());
  const rootId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:'text',parentId:rootId}});
  const id=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{margin:'4px',padding:'8px',color:'#112233'}}});
  execute(state,{type:'responsive.set',payload:{nodeId:id,device:'mobile',patch:{margin:'12px',padding:'16px',color:'#abcdef'}}});
  const original=structuredClone(state.document);
  const node=activePage(state).nodes[id];
  const actions=responsiveGroupResetActions(node,[getProperty('spacing.margin'),getProperty('spacing.padding'),getProperty('spacing.margin'),getProperty('typography.color')].slice(0,3),'mobile');
  assert.equal(actions.length,2,'duplicate props must not produce duplicate mutations');
  assert.equal(responsiveGroupResetActions(node,[getProperty('spacing.margin')],'tablet').length,0,'no tablet overrides to reset');
  const beforeCount=state.history.past.length;
  executeBatch(state,actions,{label:'Térközök visszaállítása',atomic:true});
  assert.equal(state.history.past.length,beforeCount+1,'all sides undo as one operation');
  const values=activePage(state).nodes[id].responsive;
  assert.equal(values.mobile?.margin,undefined);
  assert.equal(values.mobile?.padding,undefined);
  assert.equal(values.mobile?.color,'#abcdef','unrelated typography remains unchanged');
  assert.equal(values.desktop?.margin,'4px','desktop values remain unchanged');
  execute(state,{type:'history.undo'});
  assert.deepEqual(state.document,original,'one Undo restores all original values');
  execute(state,{type:'history.redo'});
  assert.equal(activePage(state).nodes[id].responsive.mobile?.padding,undefined);
});


test('responsive property origin is canonical, device-scoped and describes base fallback',()=>{
  const values={desktop:{fontSize:'32px'},tablet:{fontSize:'25px'},mobile:{}};
  assert.deepEqual(describeResponsiveOrigin(values,'fontSize','desktop'),{kind:'own',source:'desktop',label:'Saját érték · Asztali'});
  assert.deepEqual(describeResponsiveOrigin(values,'fontSize','tablet'),{kind:'own',source:'tablet',label:'Saját érték · Tablet'});
  assert.deepEqual(describeResponsiveOrigin(values,'fontSize','mobile'),{kind:'inherited',source:'tablet',label:'Örökölt · Tablet'});
  assert.deepEqual(describeResponsiveOrigin({desktop:{fontSize:'32px'}},'fontSize','mobile'),{kind:'inherited',source:'desktop',label:'Örökölt · Asztali'});
  assert.deepEqual(describeResponsiveOrigin({},'fontSize','mobile',{hasBaseStyle:true}),{kind:'base',source:null,label:'Alapstílus'});
  assert.deepEqual(describeResponsiveOrigin({},'fontSize','mobile'),{kind:'base',source:null,label:'Alapértelmezett'});
  assert.throws(()=>describeResponsiveOrigin({},'fontSize','unsupported'),/Ismeretlen/);
});


test('authored scope Inspector origins and group reset plans use exact registry identity and label',()=>{
 const custom=authoredBreakpointId('81000000-0000-4000-8000-000000000022');
 const registry=compileAuthoredBreakpointRegistry({version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item,...item.id==='tablet'?{maxWidth:880}:{}})),{id:custom,label:'Kis nézet',maxWidth:480}]});
 const responsive={desktop:{width:'280px'},tablet:{width:'220px'},mobile:{fontSize:'18px'},[custom]:{width:'120px'}};
 assert.equal(registry.scopeForWidth(881),'desktop');assert.equal(registry.scopeForWidth(880),'tablet');assert.equal(registry.scopeForWidth(480),custom);
 assert.deepEqual(describeResponsiveOrigin(responsive,'width',custom,{registry}),{kind:'own',source:custom,label:'Saját érték · Kis nézet'});
 assert.deepEqual(describeResponsiveOrigin(responsive,'fontSize',custom,{registry}),{kind:'inherited',source:'mobile',label:'Örökölt · Telefon'});
 assert.deepEqual(describeResponsiveOrigin(responsive,'width','desktop',{registry}),{kind:'own',source:'desktop',label:'Saját érték · Asztali'});
 const node={id:'sample',responsive},props=[getProperty('size.width'),getProperty('typography.fontSize')];
 const actions=responsiveGroupResetActions(node,props,custom,{registry});assert.equal(actions.length,1);assert.equal(actions[0].payload.device,custom);assert.deepEqual(actions[0].payload.patch,{width:undefined});
 assert.deepEqual(responsiveGroupResetActions(node,props,'mobile',{registry})[0].payload.patch,{fontSize:undefined});
 assert.deepEqual(responsiveGroupResetActions(node,props,'unknown',{registry}),[]);assert.throws(()=>describeResponsiveOrigin(responsive,'width','unknown',{registry}),/Ismeretlen/);
});

test('geometry breakpoint reset preserves parent view and is one Undo operation',()=>{
  const state=createEditorState(createDocument());
  const rootId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId}});
  const id=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{x:'16px',y:'8px',width:'480px'}}});
  execute(state,{type:'responsive.set',payload:{nodeId:id,device:'mobile',patch:{x:'64px',y:'40px',width:'200px',height:'120px'}}});
  const node=activePage(state).nodes[id];
  const before=structuredClone(state.document),historyBefore=state.history.past.length;
  const geometry=['position.x','position.y','size.width','size.height','position.position'].map(getProperty);
  const actions=responsiveGroupResetActions(node,geometry,'mobile');
  assert.deepEqual(actions.map(item=>Object.keys(item.payload.patch)[0]),['x','y','width','height']);
  executeBatch(state,actions,{label:'Geometria visszaállítása',atomic:true});
  assert.equal(state.history.past.length,historyBefore+1);
  const after=activePage(state).nodes[id].responsive;
  assert.equal(after.mobile.x,undefined);assert.equal(after.mobile.width,undefined);
  assert.equal(after.desktop.width,'480px');assert.equal(after.desktop.x,'16px');
  execute(state,{type:'history.undo'});
  assert.deepEqual(state.document,before);
  execute(state,{type:'history.redo'});
  assert.equal(activePage(state).nodes[id].responsive.mobile.height,undefined);
});

test('safe Rich Text links inside lists and table cells preserve nested structure and Undo/Redo', () => {
  const initial=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[
    {type:'bulleted-list',items:[
      [{type:'text',text:'Alpha',marks:['bold']}],
      [{type:'text',text:'Beta',marks:['italic']}]
    ]},
    {type:'table',rows:[{cells:[
      {header:true,align:'center',children:[{type:'text',text:'Gamma',marks:[]}]},
      {header:false,align:'right',children:[{type:'text',text:'Delta',marks:['underline']}]}
    ]}]}
  ]});
  const linkedList=updateRichTextInlineLink(initial,{blockIndex:0,from:3,to:7},'/p/list');
  assert.deepEqual(linkedList.blocks[0].items[0].map(run=>run.text),['Alp','ha']);
  assert.equal(linkedList.blocks[0].items[0][1].link.href,'/p/list');
  assert.equal(linkedList.blocks[0].items[1][0].link.href,'/p/list');
  assert.equal(linkedList.blocks[0].items[1].map(run=>run.text).join(''),'Beta');
  const linkedTable=updateRichTextInlineLink(linkedList,{blockIndex:1,from:2,to:7},'https://example.org/test');
  assert.equal(linkedTable.blocks[1].rows[0].cells[0].children[1].link.href,'https://example.org/test');
  assert.equal(linkedTable.blocks[1].rows[0].cells[1].children[0].link.rel,'noopener noreferrer');
  assert.equal(linkedTable.blocks[1].rows[0].cells[0].header,true);
  assert.equal(linkedTable.blocks[1].rows[0].cells[0].align,'center');
  assert.equal(linkedTable.blocks[1].rows[0].cells[1].align,'right');
  assert.deepEqual(linkedTable.blocks[1].rows[0].cells[1].children[0].marks,['underline']);
  assert.deepEqual(normalizeRichText(linkedTable),linkedTable);
  assert.equal(initial.blocks[0].items[0][0].link,undefined,'original is immutable');
  const unlinked=updateRichTextInlineLink(linkedTable,{blockIndex:0,from:3,to:7},null);
  assert.equal(unlinked.blocks[0].items.every(item=>item.every(run=>!run.link)),true);
  assert.equal(unlinked.blocks[1].rows[0].cells[0].children.some(run=>run.link?.href==='https://example.org/test'),true);
  assert.throws(()=>updateRichTextInlineLink(initial,{blockIndex:0,from:1,to:400},'/p/no'),/kijelölés/i);
  assert.throws(()=>updateRichTextInlineLink(initial,{blockIndex:1,from:0,to:1},'javascript:alert(1)'),/link|protokoll|https/i);

  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT}});
  const id=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId:id,document:initial}});
  execute(state,{type:'richtext.content.set',payload:{nodeId:id,document:linkedTable}});
  assert.deepEqual(activePage(state).nodes[id].props.richText,linkedTable);
  execute(state,{type:'history.undo'});
  assert.deepEqual(activePage(state).nodes[id].props.richText,initial);
  execute(state,{type:'history.redo'});
  assert.deepEqual(activePage(state).nodes[id].props.richText,linkedTable);
  assert.notEqual(state.status,'published');
});

test('partial LI selection converts only targeted item, preserving neighbors and links',()=>{
  const model=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[
    {type:'bulleted-list',items:[
      [{type:'text',text:'Alpha',marks:[]}],
      [{type:'text',text:'Beta',marks:['bold'],link:{href:'/p/beta'}}],
      [{type:'text',text:'Gamma',marks:['italic']}]
    ]},
    {type:'paragraph',children:[{type:'text',text:'Outro',marks:[]}]},
    {type:'table',rows:[{cells:[{header:true,children:[{type:'text',text:'Protected',marks:[]}]}]}]}
  ]});
  const partial=transformRichTextBlockTypes(model,[0],'heading',3,[{blockIndex:0,from:5,to:9}]);
  assert.deepEqual(partial.blocks.map(b=>b.type),['bulleted-list','heading','bulleted-list','paragraph','table']);
  assert.deepEqual(partial.blocks[0].items.map(item=>item.map(r=>r.text).join('')),['Alpha']);
  assert.equal(partial.blocks[1].children[0].text,'Beta');
  assert.equal(partial.blocks[1].children[0].link.href,'/p/beta');
  assert.deepEqual(partial.blocks[1].children[0].marks,['bold']);
  assert.deepEqual(partial.blocks[2].items.map(item=>item.map(r=>r.text).join('')),['Gamma']);
  assert.deepEqual(partial.blocks[4],model.blocks[2]);
  assert.deepEqual(normalizeRichText(partial),partial);
  const caret=transformRichTextBlockTypes(model,[0],'quote',1,[{blockIndex:0,itemIndex:2}]);
  assert.deepEqual(caret.blocks.map(b=>b.type),['bulleted-list','quote','paragraph','table']);
  assert.deepEqual(caret.blocks[0].items.map(item=>item.map(r=>r.text).join('')),['Alpha','Beta']);
  assert.deepEqual(caret.blocks[1].children,[{type:'text',text:'Gamma',marks:['italic']}]);

  const spanning=transformRichTextBlockTypes(model,[0,1],'numbered-list',1,[
    {blockIndex:0,from:2,to:7},{blockIndex:1,from:0,to:5}
  ]);
  assert.deepEqual(spanning.blocks.map(b=>b.type),['numbered-list','bulleted-list','numbered-list','table']);
  assert.deepEqual(spanning.blocks[0].items.map(item=>item.map(r=>r.text).join('')),['Alpha','Beta']);
  assert.deepEqual(spanning.blocks[1].items.map(item=>item.map(r=>r.text).join('')),['Gamma']);
  assert.deepEqual(spanning.blocks[2].items.map(item=>item.map(r=>r.text).join('')),['Outro'],'an untouched LI breaks list merging');
  assert.deepEqual(transformRichTextBlockTypes(model,[0],'bulleted-list',1,[{blockIndex:0,itemIndex:1}]),model,'choosing the same list type does not split it');
  assert.deepEqual(model.blocks[0].items.map(item=>item.map(r=>r.text).join('')),['Alpha','Beta','Gamma'],'source remains immutable');

  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT}});
  const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:model}});
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:partial}});
  execute(state,{type:'history.undo'});
  assert.deepEqual(activePage(state).nodes[nodeId].props.richText,model);
  execute(state,{type:'history.redo'});
  assert.deepEqual(activePage(state).nodes[nodeId].props.richText,partial);
});

test('block transformations preserve list item boundaries, marks, safe links and one-step Undo',()=>{
  const initial=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[
    {type:'paragraph',children:[{type:'text',text:'Intro',marks:['italic']}]},
    {type:'bulleted-list',items:[
      [{type:'text',text:'Alpha',marks:['bold'],link:{href:'/p/alpha'}}],
      [{type:'text',text:'Beta',marks:[],styles:{color:'#123456'}}]
    ]},
    {type:'paragraph',children:[{type:'text',text:'Finish',marks:[]}]}
  ]});
  const heading=transformRichTextBlockTypes(initial,[1],'heading',2);
  assert.deepEqual(heading.blocks.map(block=>block.type),['paragraph','heading','heading','paragraph']);
  assert.deepEqual(heading.blocks.slice(1,3).map(block=>block.children.map(run=>run.text).join('')),['Alpha','Beta']);
  assert.equal(heading.blocks[1].level,2);
  assert.equal(heading.blocks[1].children[0].link.href,'/p/alpha');
  assert.deepEqual(heading.blocks[1].children[0].marks,['bold']);
  assert.equal(heading.blocks[2].children[0].styles.color,'#123456');
  assert.equal(initial.blocks[1].items.length,2,'source must not be mutated');
  assert.deepEqual(normalizeRichText(heading),heading);

  const list=transformRichTextBlockTypes(heading,[0,1,2],'numbered-list');
  assert.deepEqual(list.blocks.map(block=>block.type),['numbered-list','paragraph']);
  assert.deepEqual(list.blocks[0].items.map(item=>item.map(run=>run.text).join('')),['Intro','Alpha','Beta']);
  assert.equal(list.blocks[0].items[1][0].link.href,'/p/alpha');
  assert.deepEqual(normalizeRichText(list),list);
  const numbered=transformRichTextBlockTypes(initial,[1],'numbered-list');
  assert.equal(numbered.blocks[1].items.length,2,'switching list markers preserves item count');

  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT}});
  const id=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId:id,document:initial}});
  execute(state,{type:'richtext.content.set',payload:{nodeId:id,document:heading}});
  assert.deepEqual(activePage(state).nodes[id].props.richText,heading);
  execute(state,{type:'history.undo'});
  assert.deepEqual(activePage(state).nodes[id].props.richText,initial);
  execute(state,{type:'history.redo'});
  assert.deepEqual(activePage(state).nodes[id].props.richText,heading);
  assert.notEqual(state.status,'published');

  const table=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[
    {type:'paragraph',children:[{type:'text',text:'Safe',marks:[]}]},
    {type:'table',rows:[{cells:[{children:[{type:'text',text:'Cell',marks:[]}]}]}]}
  ]});
  assert.throws(()=>transformRichTextBlockTypes(table,[0,1],'heading',2),/Táblázat/,'reject the whole selection, not only the table');
  assert.throws(()=>transformRichTextBlockTypes(table,[-1],'paragraph'),/válassz/i);
  assert.throws(()=>transformRichTextBlockTypes(table,[0],'heading',7),/1–6/);
  assert.deepEqual(transformRichTextBlockTypes(table,[0],'heading',1).blocks[1],table.blocks[1]);
});

test('canonical paste splices exact inline ranges without inheriting links, marks or styles, with one Undo/Redo command',()=>{
  const text=(text,marks=[],extra={})=>({type:'text',text,marks,...extra});
  const oldLink={href:'/p/old',title:'old'}, newLink={href:'/p/new',target:'_self'};
  const source=[text('Prefix '),text('ABCD',['bold'],{styles:{color:'#12345680'},link:oldLink}),text(' EF',['italic'])];
  const incoming=[text('plain'),text('NEW',['underline'],{link:newLink}),text(' unsafe',[],{link:{href:'javascript:alert(1)'}})];
  const original=structuredClone(source),unchangedIncoming=structuredClone(incoming);
  const inserted=spliceRichTextInlineRuns(source,8,10,incoming);
  assert.deepEqual(inserted.runs,[text('Prefix '),text('A',['bold'],{styles:{color:'#12345680'},link:oldLink}),
    text('plain'),text('NEW',['underline'],{link:newLink}),text(' unsafe'),
    text('D',['bold'],{styles:{color:'#12345680'},link:oldLink}),text(' EF',['italic'])]);
  assert.equal(inserted.caretChildIndex,5,'native caret is after the inserted run, outside its formatting wrapper');
  assert.deepEqual(source,original);assert.deepEqual(incoming,unchangedIncoming);
  for(const [from,to] of [[-1,2],[5,4],[0,100],[0.5,2],[null,0]])assert.throws(()=>spliceRichTextInlineRuns(source,from,to,incoming),/Érvénytelen/);
  assert.throws(()=>spliceRichTextInlineRuns(source,1,2,[text('')]),/nincs beilleszthető szöveg/);
  assert.throws(()=>spliceRichTextInlineRuns(source,1,2,[{type:'text',text:'bad',marks:['unknown']}]),/Invalid Rich Text mark/);
  const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT}});
  const nodeId=state.selection.primaryId;
  const doc=children=>({schemaVersion:1,type:'richtext-document',blocks:[{type:'heading',level:3,align:'right',children}]});
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:doc(source)}});
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:doc(inserted.runs)}});
  assert.deepEqual(activePage(state).nodes[nodeId].props.richText,doc(inserted.runs));
  execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[nodeId].props.richText,doc(source));
  execute(state,{type:'history.redo'});assert.deepEqual(activePage(state).nodes[nodeId].props.richText,doc(inserted.runs));
});

test('inline paste counts canonical hard breaks and UTF-16 offsets; safe RGBA keeps transparency',()=>{
  const text=(text,marks=[])=>({type:'text',text,marks});
  const source=[text('A😀\nB',['italic']),text('C')];
  const inserted=spliceRichTextInlineRuns(source,1,4,[text('New\nLine')]);
  assert.deepEqual(inserted,{runs:[text('A',['italic']),text('New\nLine'),text('B',['italic']),text('C')],caretChildIndex:2});
  assert.deepEqual(spliceRichTextInlineRuns([text('')],0,0,[text('opened')]),{runs:[text('opened')],caretChildIndex:1});
  assert.equal(normalizeRichTextCssColor('rgba(18, 52, 86, 0.5)'),'#12345680');
  assert.equal(normalizeRichTextCssColor('rgba(0, 0, 0, 0)'),'#00000000');
  assert.equal(normalizeRichTextCssColor('rgba(255, 0, 0, 1.0)'),'#ff0000');
  assert.equal(normalizeRichTextCssColor('#ABCD'),'#abcd');
  assert.equal(normalizeRichTextCssColor('rgba(255, 0, 0, 1.1)'),null);
  assert.equal(normalizeRichTextCssColor('rgb(256,0,0)'),null);
  assert.equal(normalizeRichTextCssColor('url(javascript:alert(1))'),null);
});
