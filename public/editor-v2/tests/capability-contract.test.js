import assert from 'node:assert/strict';
import test from 'node:test';
import {NODE_TYPES,createDocument} from '../core/schema.js?v=20261222-res013-font-registry-v2&accordion-children=v1';
import {getElementCapability,getElementInspectorContract} from '../core/capability-matrix.js?v=20261222-res013-font-registry-v2';
import {getProperty,listProperties,registerProperty} from '../core/property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {getInspectorValueContract,normalizeInspectorValue} from '../core/property-values.js?v=20261222-res013-font-registry-v2';
import {STYLE_MAP} from '../core/canvas-engine.js?v=20261222-res013-font-registry-v2';
import {CONTENT_FIELDS} from '../core/authored-content.js?v=20261216-safe-svg-v1';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';

test('every declared type exposes its actual registry fields without certifying readiness',()=>{
 const covered=new Set();
 for(const type of Object.values(NODE_TYPES)){
  const contract=getElementInspectorContract(type),capability=getElementCapability(type);
  assert.equal(contract.acceptance,'NOT_CERTIFIED');assert.equal(contract.status,capability.status);
  const expected=capability.status==='PLANNED'?[]:listProperties({nodeType:type});
  assert.deepEqual(contract.fields.map(f=>f.id),expected.map(p=>p.id),type);
  assert.deepEqual(contract.groups,[...new Set(expected.map(p=>p.group))]);
  for(const [index,field] of contract.fields.entries()){
   covered.add(field.id);assert.ok(field.command);assert.ok(field.control);const property=expected[index];assert.equal(field.command,property.command);assert.equal(field.control,property.type);
   assert.equal(field.scope,property.responsive?'viewport':'node');assert.equal(field.reset,property.responsive?'inherit':'type-specific');
   assert.equal(field.key,property.key??null);assert.deepEqual(field.valueContract,getInspectorValueContract(property));
   assert.deepEqual(field.layoutContext,property.layoutContext??null);
   assert.equal(field.initialValue.status,Object.hasOwn(property,'defaultValue')?'DECLARED':'NOT_DECLARED');
   if(property.responsive){assert.equal(field.initialValue.source.strategy,'resolved-style');assert.equal(field.initialValue.source.key,property.key);assert.deepEqual(field.initialValue.source.precedence,['responsive-cascade','node.style','authored-content-default']);}
   else if(property.id==='content.text')assert.deepEqual(field.initialValue.source,{strategy:'node-props',keys:['text','content'],fallback:'node.name'});
   else if(property.id==='content.href')assert.deepEqual(field.initialValue.source,{strategy:'node-props',keys:['href'],fallback:'empty'});
   else assert.deepEqual(field.initialValue.source,{strategy:'node-field',key:'name',fallback:'node.type'});
   assert.ok(Object.isFrozen(field.initialValue.source));
   assert.equal(field.resetContract.status,property.responsive?'SUPPORTED':'TYPE_SPECIFIC');
   assert.ok(Object.isFrozen(field));assert.ok(Object.isFrozen(field.valueContract));assert.ok(Object.isFrozen(field.resetContract));
  }
  assert.ok(Object.isFrozen(contract));assert.ok(Object.isFrozen(contract.fields));assert.ok(Object.isFrozen(contract.groups));
 }
 assert.deepEqual([...covered].sort(),listProperties().map(p=>p.id).sort());
});
test('root Inspector does not advertise overflow that the public page must keep visible',()=>{
 const overflow=getProperty('layout.overflow');
 assert.equal(overflow.appliesTo.includes(NODE_TYPES.ROOT),false);
 assert.equal(getElementInspectorContract(NODE_TYPES.ROOT).fields.some(field=>field.id==='layout.overflow'),false);
 assert.equal(getElementInspectorContract(NODE_TYPES.CONTAINER).fields.some(field=>field.id==='layout.overflow'),true,'ordinary layout nodes retain the responsive overflow control');
});
test('root Inspector hides flex/grid item fields because its published wrapper is normal flow',()=>{
 const itemFields=['flex.grow','flex.shrink','flex.basis','flex.alignSelf','flex.order','grid.column','grid.row','grid.justifySelf'];
 const rootFields=getElementInspectorContract(NODE_TYPES.ROOT).fields.map(field=>field.id);
 const containerFields=getElementInspectorContract(NODE_TYPES.CONTAINER).fields.map(field=>field.id);
 for(const id of itemFields){
  assert.equal(getProperty(id).appliesTo.includes(NODE_TYPES.ROOT),false,`${id}: root is not an applicable flex/grid item`);
  assert.equal(rootFields.includes(id),false,`${id}: root Inspector hides the ineffective control`);
  assert.equal(containerFields.includes(id),true,`${id}: non-root elements retain the context-sensitive item control`);
 }
});
test('Inspector value contracts expose the validator bounds and enumerations without inventing defaults',()=>{
 const byId=id=>getElementInspectorContract('text').fields.find(field=>field.id===id);
 assert.deepEqual(byId('typography.textAlign').valueContract,{kind:'enum',values:['left','center','right','justify'],tokens:[],required:true,trimmed:true});
 assert.deepEqual(byId('typography.fontSize').valueContract,{kind:'dimension',units:['px','rem','em','vw'],allowsZero:true,allowsAuto:false,negative:false,maxByUnit:{px:512,rem:32,em:32,vw:100},fluidFunctions:['clamp','min','max'],fluidUnits:['px','rem','em','vw'],tokens:['typography.bodySize','typography.headingSize'],required:true,trimmed:true});
 assert.deepEqual(byId('typography.lineHeight').valueContract,{kind:'number',min:0.5,max:5,step:0.1,tokens:['typography.lineHeight'],required:true,trimmed:true});
 assert.deepEqual(byId('background.color').valueContract,{kind:'color',formats:['hex','transparent'],hexDigitCounts:[3,4,6,8],tokens:['colors.primary','colors.text','colors.surface','colors.border'],required:true,trimmed:true});
 assert.deepEqual(byId('position.zIndex').valueContract,{kind:'number',min:-9999,max:9999,step:1,integer:true,tokens:[],required:true,trimmed:true});
 assert.deepEqual(byId('transform.scale').valueContract,{kind:'number',min:0.1,max:4,step:0.1,tokens:[],required:true,trimmed:true});
 assert.deepEqual(byId('flex.grow').valueContract,{kind:'number',min:0,max:100,step:'any',tokens:[],required:true,trimmed:true});
 assert.deepEqual(byId('flex.order').valueContract,{kind:'number',min:-100,max:100,step:1,integer:true,tokens:[],required:true,trimmed:true});
 assert.equal(byId('size.width').valueContract.negative,false,'ordinary dimensions are non-negative');
 assert.equal(byId('size.width').valueContract.allowsZero,true);
 assert.deepEqual({min:byId('transform.rotate').valueContract.min,max:byId('transform.rotate').valueContract.max},{min:-360,max:360});
 assert.equal(byId('position.x').valueContract.negative,true,'canvas offsets retain signed values');
 const spacingTokens=['spacing.small','spacing.medium','spacing.large'];
 assert.deepEqual(byId('spacing.margin').valueContract,{kind:'box',maxParts:4,units:['px','%','vh','vw','rem','em'],allowsAuto:true,negativeMargin:true,negativePadding:false,tokens:spacingTokens,required:true,trimmed:true});
 assert.deepEqual(byId('spacing.padding').valueContract,{kind:'box',maxParts:4,units:['px','%','vh','vw','rem','em'],allowsAuto:false,negativeMargin:false,negativePadding:false,tokens:spacingTokens,required:true,trimmed:true});
 assert.deepEqual(byId('content.text').valueContract,{kind:'text',multiline:true,tokens:[],required:false,trimmed:false});
 assert.deepEqual(byId('content.text').initialValue,{status:'NOT_DECLARED',source:{strategy:'node-props',keys:['text','content'],fallback:'node.name'}});
 assert.equal(Object.isFrozen(byId('typography.textAlign').valueContract.values),true);
 const nodeName=getElementInspectorContract('text').fields.find(field=>field.id==='advanced.nodeName');
 assert.equal(nodeName.command,'element.update');assert.equal(nodeName.key,'name');
});
test('Inspector value contracts match required, trimming, and literal content-text semantics',()=>{
 for(const property of listProperties()){
  const contract=getInspectorValueContract(property);
  const literalContent=property.id==='content.text';
  assert.equal(contract.required,!literalContent,property.id);
  assert.equal(contract.trimmed,!literalContent,property.id);
  if(literalContent){
   assert.equal(contract.multiline,true);
   assert.equal(normalizeInspectorValue(property,''),'');
   assert.equal(normalizeInspectorValue(property,'   '),'   ');
   assert.equal(normalizeInspectorValue(property,'  hello  '),'  hello  ');
  }else assert.throws(()=>normalizeInspectorValue(property,'   '),undefined,property.id);
 }
 assert.equal(normalizeInspectorValue(getProperty('typography.textAlign'),' center '),'center');
 assert.equal(normalizeInspectorValue(getProperty('typography.fontSize'),' 24px '),'24px');
 for(const val of ['999999px','513px','33rem','33em','101vw'])assert.throws(()=>normalizeInspectorValue(getProperty('typography.fontSize'),val),/tartományon kívül/);
 for(const val of ['512px','32rem','32em','100vw'])assert.equal(normalizeInspectorValue(getProperty('typography.fontSize'),val),val);
 assert.equal(normalizeInspectorValue(getProperty('advanced.nodeName'),' hello '),'hello');
});
test('INS-18 numeric field boundaries and unknown properties reject without changing the last valid document value',()=>{
 const numeric=listProperties().filter(property=>property.type==='number');
 assert.ok(numeric.length>0,'the registry has numeric Inspector fields to validate');
 for(const property of numeric){
  const {min,max,integer}=getInspectorValueContract(property);
  assert.ok(Number.isFinite(min)&&Number.isFinite(max)&&min<=max,`${property.id} publishes finite ordered bounds`);
  for(const boundary of [min,max])assert.equal(normalizeInspectorValue(property,String(boundary)),String(boundary),`${property.id} accepts its ${boundary===min?'minimum':'maximum'}`);
  const outside=integer?1:0.1;
  assert.throws(()=>normalizeInspectorValue(property,String(min-outside)),undefined,`${property.id} rejects below minimum`);
  assert.throws(()=>normalizeInspectorValue(property,String(max+outside)),undefined,`${property.id} rejects above maximum`);
  assert.throws(()=>normalizeInspectorValue(property,''),/üres/,`${property.id} explains that empty is not a value`);
 }
 assert.throws(()=>normalizeInspectorValue(null,'unknown'),/vezérlőt/, 'an unknown property fails closed with a readable message');

 const state=createEditorState(createDocument());
 execute(state,{type:'element.add',payload:{type:'text'}});
 const nodeId=state.selection.primaryId;
 execute(state,{type:'responsive.set',payload:{nodeId,device:'desktop',patch:{opacity:'0.75'}}});
 const before=structuredClone(activePage(state).nodes[nodeId]);
 assert.throws(()=>execute(state,{type:'responsive.set',payload:{nodeId,device:'desktop',patch:{opacity:'2'}}}),/tartományon kívül/);
 assert.deepEqual(activePage(state).nodes[nodeId],before,'a rejected out-of-range edit preserves the last accepted field and document');
});
test('unknown types are explicitly unavailable while known incomplete types stay planned',()=>{
 for(const type of [null,undefined,{},'constructor','toString','__proto__','unknown']){
  const capability=getElementCapability(type);
  assert.equal(capability.status,'UNAVAILABLE');assert.equal(capability.canvas,false);
  assert.equal(capability.inspector,'UNAVAILABLE');assert.equal(capability.public,'UNAVAILABLE');
  assert.equal(getElementInspectorContract(type).status,'UNAVAILABLE');
  assert.deepEqual(getElementInspectorContract(type).fields,[]);
 }
 assert.equal(getElementCapability('input').status,'PLANNED','a known but not implemented node stays planned');
 assert.equal(getElementCapability('form').status,'PARTIAL','the form container has a real Inspector, renderer, and first-party service slice');
 assert.deepEqual(CONTENT_FIELDS.form,[],'form definitions are not represented as arbitrary element props');
});
test('every responsive registry field has an explicit Inspector control and Canvas/public style route',()=>{
 const controlTypes=new Set(['asset','box','color','dimension','font','number','select','shadow','text','url']);
 const explicitRoutes={
  // Offsets are adapted to CSS left/top and static nodes become relative.
  x:'canvas-engine offset adapter',y:'canvas-engine offset adapter',
  // Background media is resolved to a safe CSS image by background-asset.js.
  backgroundAssetId:'background-image resolver',
  // Motion trigger is validated metadata which selects the progressive CSS scroll timeline.
  motionTrigger:'allowlisted motion metadata → editor-motion.css',
  whiteSpace:'plain text content surface adapter',textOverflow:'plain text content surface adapter',lineClamp:'plain text content surface adapter'
 };
 const properties=listProperties().filter(property=>property.responsive);
 assert.equal(properties.length,151);
 for(const key of ['overflowX','overflowY','scrollSnapType','scrollPadding','scrollSnapAlign','scrollSnapStop','scrollMargin','gridAutoFlow','marginBlock','marginInline','paddingBlock','paddingInline','wordBreak','hyphens','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','alignContent','justifyItems','justifySelf','gridAutoRows','gridAutoColumns','fontVariantNumeric','fontKerning','textDecorationStyle','textDecorationColor','backgroundOrigin','backgroundClip','borderTopStyle','borderRightStyle','borderBottomStyle','borderLeftStyle','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor'])assert.ok(properties.some(property=>property.key===key),key);
 assert.ok(properties.some(property=>property.id==='motion.delay'&&property.key==='animationDelay'),'bounded motion delay is registered as a responsive field');
 for(const key of ['marginInlineStart','marginInlineEnd','marginBlockStart','marginBlockEnd','paddingInlineStart','paddingInlineEnd','paddingBlockStart','paddingBlockEnd','direction','fontOpticalSizing','fontVariantCaps','fontVariantLigatures','textAlignLast','whiteSpace','textOverflow','lineClamp'])assert.ok(properties.some(property=>property.key===key),key);
 for(const property of properties){
  assert.ok(controlTypes.has(property.type),`${property.id} has a renderer control`);
  assert.ok(property.command,`${property.id} dispatches through an Editor command`);
  assert.ok(property.key,`${property.id} maps to a Page Model style key`);
  if(property.help!==undefined)assert.ok(property.help.length>=100,property.id+" custom guidance must explain the effect and use, not merely repeat its label");
  assert.ok(Object.hasOwn(STYLE_MAP,property.key)||explicitRoutes[property.key],`${property.id} has a Canvas/public renderer route`);
  if(property.type==='select')assert.ok(property.options?.length,`${property.id} declares selectable values`);
  if(property.type==='dimension')assert.ok(property.units?.length,`${property.id} declares supported units`);
 }
 assert.equal(Object.keys(explicitRoutes).length,7,'all non-standard adapters are listed explicitly');
});
test('type restrictions and new property registration flow through the single registry',()=>{
 assert.ok(getElementInspectorContract('text').fields.some(p=>p.id==='content.text'));
 assert.equal(getElementInspectorContract('richtext').fields.some(p=>p.id==='content.text'),false,'Rich Text uses its structured editor contract instead of a plain-text field');
 assert.equal(getElementInspectorContract('image').fields.some(p=>p.id==='content.text'),false);
 const id='test.contract.registered';
 registerProperty({id,group:'typography',label:'Test',type:'number',command:'responsive.set',responsive:true,key:'testContract',appliesTo:['text']});
 assert.equal(getElementInspectorContract('text').fields.find(p=>p.id===id).key,'testContract');
 assert.equal(getElementInspectorContract('image').fields.some(p=>p.id===id),false);
 assert.ok(getElementInspectorContract('form').fields.length>0,'global safe visual controls may style the form container');
 assert.equal(CONTENT_FIELDS.form.length,0,'form fields remain versioned in the separate Forms service rather than the generic property registry');
});
test('registered defaults and presets use the shared Inspector validator before becoming contract metadata',()=>{
 const numberDefault=registerProperty({id:'test.contract.default.number',group:'typography',label:'Default number',type:'number',command:'responsive.set',responsive:true,key:'testDefaultNumber',defaultValue:0.85,presets:[{label:'  Subtle  ',value:' 0.90 '}],appliesTo:['text']});
 assert.equal(numberDefault.defaultValue,'0.85','numeric defaults are stored in the same canonical string format as Inspector values');
 assert.deepEqual(numberDefault.presets,[{label:'Subtle',value:'0.9'}],'preset values and labels are normalized before registry insertion');
 const field=getElementInspectorContract('text').fields.find(item=>item.id===numberDefault.id);
 assert.deepEqual(field.initialValue,{status:'DECLARED',value:'0.85',source:{strategy:'resolved-style',key:'testDefaultNumber',precedence:['responsive-cascade','node.style','authored-content-default'],fallback:'css-initial-or-inherited'}});
 const invalidId='test.contract.default.invalid';
 assert.throws(()=>registerProperty({id:invalidId,group:'layout',label:'Invalid default',type:'select',command:'responsive.set',responsive:true,key:'testInvalidDefault',options:['visible','hidden'],defaultValue:'sideways',appliesTo:['text']}),/Érvénytelen választási lehetőség/);
 assert.equal(getProperty(invalidId),null,'invalid defaults never enter the shared registry');
 assert.equal(getElementInspectorContract('text').fields.some(item=>item.id===invalidId),false);
 const invalidPresetId='test.contract.preset.invalid';
 assert.throws(()=>registerProperty({id:invalidPresetId,group:'layout',label:'Invalid preset',type:'select',command:'responsive.set',responsive:true,key:'testInvalidPreset',options:['visible','hidden'],presets:[{label:'Unsupported',value:'sideways'}],appliesTo:['text']}),/Érvénytelen választási lehetőség/);
 assert.equal(getProperty(invalidPresetId),null,'invalid presets never enter the shared registry');
 assert.throws(()=>registerProperty({id:'test.contract.preset.out-of-range',group:'opacity',label:'Out of range preset',type:'number',command:'responsive.set',responsive:true,key:'opacity',presets:[{label:'Too much',value:'1.5'}],appliesTo:['text']}),/megengedett tartományon kívül/);
 assert.throws(()=>registerProperty({id:'test.contract.preset.duplicate-label',group:'typography',label:'Duplicate preset',type:'number',command:'responsive.set',responsive:true,key:'testDuplicatePreset',presets:[{label:'Same',value:'0.5'},{label:' Same ',value:'0.6'}],appliesTo:['text']}),/preset címkéi egyediek/);
 assert.throws(()=>registerProperty({id:'test.contract.default.object',group:'content',label:'Object default',type:'text',command:'element.content.set',responsive:false,key:'text',defaultValue:{unsafe:true},appliesTo:['text']}),/alapértéke szöveg/);
});
test('registered property identity and keys are canonicalized before uniqueness and registry insertion',()=>{
 const id='test.contract.identity.canonical';
 const property=registerProperty({id:`  ${id}  `,group:' typography ',label:'  Canonical label  ',type:'text',command:'element.update',responsive:false,key:'  canonicalName  ',appliesTo:['text']});
 assert.equal(property.id,id);
 assert.equal(property.group,'typography');
 assert.equal(property.label,'Canonical label');
 assert.equal(property.key,'canonicalName');
 assert.equal(getProperty(id),property,'lookup uses the stable, canonical ID');
 assert.equal(getProperty(` ${id} `),null,'the registry never stores a second whitespace alias');
 const before=listProperties().length;
 assert.throws(()=>registerProperty({id:` ${id} `,group:'typography',label:'Duplicate alias',type:'text',command:'element.update',responsive:false,key:'otherName',appliesTo:['text']}),/Property már létezik/);
 assert.equal(listProperties().length,before,'a duplicate canonical ID does not partially mutate the registry');
});
test('Grid-group metadata cannot expose a Grid control in a Flex-only context',()=>{
 const invalidItemId='test.contract.grid.flex-item-context';
 const invalidContainerId='test.contract.grid.flex-container-context';
 const before=listProperties().length;
 assert.throws(()=>registerProperty({id:invalidItemId,group:'grid',label:'Grid child',type:'select',command:'responsive.set',responsive:true,key:'gridColumn',options:['auto','1'],layoutContext:{kind:'item',parentModes:['flex']},appliesTo:['text']}),/Grid property csak Grid layout-contextben/);
 assert.throws(()=>registerProperty({id:invalidContainerId,group:'grid',label:'Grid container',type:'select',command:'responsive.set',responsive:true,key:'gridTemplateColumns',options:['1fr'],layoutContext:{kind:'container',modes:['flex']},appliesTo:['text']}),/Grid property csak Grid layout-contextben/);
 assert.equal(getProperty(invalidItemId),null);
 assert.equal(getProperty(invalidContainerId),null);
 assert.equal(listProperties().length,before,'invalid layout metadata is rejected before registry insertion');
 assert.deepEqual(getProperty('flex.gap').layoutContext,{kind:'container',modes:['flex','grid']},'shared spacing remains available in both layout systems');
 assert.deepEqual(getProperty('flex.alignSelf').layoutContext,{kind:'item',parentModes:['flex','grid']},'shared item alignment remains available in both layout systems');
});

test('literal Inspector text keeps Brand Kit-looking references as content',()=>{
 const reference='var(--creator-colors-primary, #7047eb)';
 const textProperty=getProperty('content.text');
 const nameProperty=getProperty('advanced.nodeName');
 assert.equal(normalizeInspectorValue(textProperty,reference),reference,'literal text must not be parsed as a design token');
 assert.equal(normalizeInspectorValue(textProperty,`  ${reference}\n`),`  ${reference}\n`,'content text preserves user whitespace');
 assert.equal(normalizeInspectorValue(nameProperty,`  ${reference}  `),reference,'node name remains ordinary trimmed text');
 assert.equal(normalizeInspectorValue(getProperty('background.color'),reference),reference,'actual style properties still accept compatible tokens');
 assert.throws(()=>normalizeInspectorValue(getProperty('size.width'),reference),/Ez a közös stílus nem használható/,'incompatible style tokens still fail');
});
