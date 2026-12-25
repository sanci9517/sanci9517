import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_FORM_APPEARANCE,FORM_APPEARANCE_PRESETS,normalizeFormAppearance,formAppearanceAttributes,formAppearancePreviewMarkup} from '../core/form-appearance.js';
import {authoredNodeHtml,validateElementContent} from '../core/authored-content.js';

test('optional versioned Form appearance is isolated, normalized and responsive; missing config is backward compatible',()=>{
 assert.equal(normalizeFormAppearance(undefined),null);assert.equal(normalizeFormAppearance(null),null);
 assert.equal(formAppearanceAttributes(undefined), '');assert.equal(formAppearanceAttributes(null), '');
 assert.deepEqual(normalizeFormAppearance({version:1}),DEFAULT_FORM_APPEARANCE);
 const normalized=normalizeFormAppearance({version:1,columns:{desktop:3,mobile:2},panelColor:'#ABCDEF',fieldGap:20,submitAlign:'stretch'});
 assert.deepEqual(normalized.columns,{desktop:3,tablet:1,mobile:2});assert.equal(normalized.panelColor,'#abcdef');
 assert.notEqual(normalized.columns,DEFAULT_FORM_APPEARANCE.columns);
 assert.equal(normalized.fieldGap,20);assert.equal(normalized.submitAlign,'stretch');
 for(const [device,n] of [['desktop',3],['tablet',1],['mobile',2]]){
  const attrs=formAppearanceAttributes(normalized,{device});
  assert.match(attrs,new RegExp(`data-form-columns="${n}"`));assert.match(attrs,new RegExp(`--sanci-form-columns:${n};`));
  assert.match(attrs,/--sanci-form-gap:20px;/);assert.match(attrs,/--sanci-form-submit-align:stretch/);
 }
 for(const preset of Object.values(FORM_APPEARANCE_PRESETS))assert.deepEqual(normalizeFormAppearance(preset),preset);
});

test('Form appearance rejects unknown unsafe options, invalid versions, CSS injection, nonfinite/range values, and never accepts form semantics',()=>{
 for(const config of [{},{version:2},{version:'1'},[],true,{version:1,extra:true},{version:1,columns:[]},{version:1,columns:{mobile:3}},{version:1,columns:{desktop:0}},{version:1,columns:{watch:1}},{version:1,fieldGap:NaN},{version:1,fieldGap:49},{version:1,fieldPadding:'12'},{version:1,borderWidth:0},{version:1,radius:41},{version:1,panelPadding:-1},{version:1,panelWidth:100000},{version:1,panelColor:'#aaa'},{version:1,borderColor:'red'},{version:1,inputColor:'#fff" onfocus="alert(1)'},{version:1,submitVariant:'none'},{version:1,labelPosition:'absolute'},{version:1,submitAlign:'hidden'},{version:1,fields:[]},{version:1,consent:{required:false}},{version:1,formId:'other'},{version:1,css:'body{display:none}'},JSON.parse('{"version":1,"__proto__":{"columns":3}}')]){
  assert.throws(()=>normalizeFormAppearance(config),/Érvénytelen űrlapmegjelenés/);
  assert.equal(formAppearanceAttributes(config),'');
 }
 const attrs=formAppearanceAttributes({version:1,panelColor:'#ffffff',inputColor:'#ffffff',borderColor:'#ffffff',accentColor:'#ffffff',submitVariant:'outline'});
 assert.match(attrs,/--sanci-form-panel-text:#000000;/);assert.match(attrs,/--sanci-form-input-text:#000000;/);assert.match(attrs,/--sanci-form-control-border:#000000;/);assert.match(attrs,/--sanci-form-button-text:#000000;/);
});

test('actual definition visual preview is inert, escapes labels/defaults/options/submit caption and mirrors initial condition state',()=>{
 const definition={schemaVersion:12,name:'Név<script>alert(1)</script>',fields:[
  {id:'name',type:'text',label:'Név',defaultValue:'" onfocus="x'},
  {id:'message',type:'textarea',label:'Üzenet',defaultValue:'</textarea><img src=x>'},
  {id:'kind',type:'select',label:'Téma',options:['A','<B>'],defaultValue:'A'},
  {id:'conditional',type:'text',label:'Láthatatlan',condition:{fieldId:'kind',equals:'<B>'}},
  {id:'visible',type:'email',label:'Látható',condition:{fieldId:'kind',equals:'A'}},
  {id:'radio',type:'radio',label:'Mód',options:['Egy','Kettő'],defaultValue:'Kettő'},
  {id:'checkboxgroup',type:'checkbox_group',label:'Módok',options:['Egy','Más'],defaultValue:['Más']},
  {id:'checkbox',type:'checkbox',label:'Jelölés',defaultValue:true},
  {id:'range',type:'slider',label:'Erősség',min:0,max:10,step:2,defaultValue:4},
  {id:'file',type:'file',label:'Fájl',defaultValue:'not-in-file-control'},
  {id:'date',type:'datetime',label:'Időpont',defaultValue:'2026-12-01T14:00'},
 ],consent:{text:'Elfogadom <>&',privacyUrl:'https://example.test/privacy'},submitLabel:'<Küldd el>'};
 const html=formAppearancePreviewMarkup(definition);
 assert.match(html,/Űrlappiszkozat/);assert.match(html,/<section inert aria-hidden="true"/);assert.match(html,/&lt;script&gt;/);
 assert.doesNotMatch(html,/<script|<img|<form\b|\sname=|\s(action|href|onfocus)="|Láthatatlan|not-in-file-control/);
 assert.match(html,/Látható/);assert.match(html,/<button type="button" disabled tabindex="-1">&lt;Küldd el&gt;/);
 assert.match(html,/type="file" disabled/);assert.match(html,/type="range" disabled tabindex="-1" min="0" max="10" step="2" value="4"/);
 assert.match(html,/&lt;\/textarea&gt;&lt;img src=x&gt;/);
 for(const input of html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g))assert.match(input[0],/ disabled /);
 assert.match(formAppearancePreviewMarkup(),/Minta-mezők.*nem a hozzárendelt űrlap/);
});

test('shared authored Form accepts visual props without modifying form binding; malformed appearance cannot render CSS',()=>{
 const pageId='11111111-1111-4111-8111-111111111111',formId='22222222-2222-4222-8222-222222222222';
 const node={id:'form',type:'form',name:'Kapcsolat',metadata:{contentVersion:1},props:{formId,formBindingVersion:1,ariaLabel:'Kapcsolat'}};
 validateElementContent(node);
 const legacy=authoredNodeHtml(node,{pageId});assert.doesNotMatch(legacy,/data-form-appearance|--sanci-form-/);
 const custom={...node,props:{...node.props,formAppearance:FORM_APPEARANCE_PRESETS.light}};
 validateElementContent(custom);
 const published=authoredNodeHtml(custom,{pageId,device:'tablet'});assert.match(published,/data-form-appearance="1"/);assert.match(published,/data-form-columns="1"/);assert.match(published,new RegExp(`data-public-form-id="${formId}"`));
 const invalid={...node,props:{...node.props,formAppearance:{version:1,panelColor:'red" onclick="alert(1)'}}};
 assert.throws(()=>validateElementContent(invalid),/Érvénytelen űrlapmegjelenés/);assert.doesNotMatch(authoredNodeHtml(invalid,{pageId}),/onclick|data-form-appearance/);
});

test('canvas visual preview uses the same default ALL/ANY visibility and safely omits hidden controls',()=>{
 const definition={schemaVersion:13,name:'Teszt',consent:{text:'Elfogadom'},fields:[
  {id:'all',type:'text',label:'Mind teljesül',conditionGroup:{mode:'all',rules:[{fieldId:'flag',equals:true},{fieldId:'topic',equals:'B'}]}},
  {id:'any',type:'text',label:'Egy teljesül',conditionGroup:{mode:'any',rules:[{fieldId:'flag',equals:true},{fieldId:'topic',equals:'B'}]}},
  {id:'flag',type:'checkbox',label:'Jelölés',defaultValue:false},
  {id:'topic',type:'select',label:'Téma',options:['A','B'],defaultValue:'B'}
 ]};
 const markup=formAppearancePreviewMarkup(definition);assert.doesNotMatch(markup,/Mind teljesül/);assert.match(markup,/Egy teljesül/);
 const invalid=structuredClone(definition);invalid.fields[1].conditionGroup.rules[1].equals='ismeretlen';assert.doesNotMatch(formAppearancePreviewMarkup(invalid),/Egy teljesül/);
 definition.fields[2].defaultValue=true;assert.match(formAppearancePreviewMarkup(definition),/Mind teljesül/);
});

test('v14 visual preview respects explicit negative choice predicates without treating an absent single-choice value as a match',()=>{
 const definition={schemaVersion:14,name:'Teszt',consent:{text:'Elfogadom'},fields:[
   {id:'topic',type:'radio',label:'Téma',options:['A','B']},
   {id:'choices',type:'checkbox_group',label:'Témák',options:['C','D']},
   {id:'neg',type:'text',label:'Eltérő téma',condition:{fieldId:'topic',equals:'A',operator:'not_equals'}},
   {id:'multi',type:'text',label:'Kizárt választás',condition:{fieldId:'choices',equals:'D',operator:'not_equals'}}
 ]};
 const initial=formAppearancePreviewMarkup(definition);assert.doesNotMatch(initial,/Eltérő téma/);assert.match(initial,/Kizárt választás/);
 definition.fields[0].defaultValue='B';definition.fields[1].defaultValue=['D'];
 const next=formAppearancePreviewMarkup(definition);assert.match(next,/Eltérő téma/);assert.doesNotMatch(next,/Kizárt választás/);
 definition.fields[0].defaultValue='unknown';definition.fields[1].defaultValue=['unknown'];
 const malformed=formAppearancePreviewMarkup(definition);assert.doesNotMatch(malformed,/Eltérő téma|Kizárt választás/);
 definition.fields[0].defaultValue='B';definition.fields[1].defaultValue=[];definition.schemaVersion=13;
 assert.doesNotMatch(formAppearancePreviewMarkup(definition),/Eltérő téma|Kizárt választás/);
});


test('explicit checked sample is inert and never changes the form draft or default consent',()=>{
 const definition={name:'Sample',fields:[{id:'choice',type:'radio',label:'Choice',options:['A','B'],defaultValue:'B'}],consent:{text:'Consent'}};const before=structuredClone(definition);
 const baseline=formAppearancePreviewMarkup(definition),sample=formAppearancePreviewMarkup(definition,{checkedPreview:true});
 assert.match(baseline,/creator-form-consent"><input type="checkbox" disabled tabindex="-1"><span>Consent/);
 assert.match(sample,/creator-form-consent"><input type="checkbox" disabled tabindex="-1" checked><span>Consent/);assert.match(sample,/csak vizuális minta, nem valódi elfogadás/);
 assert.match(sample,/<section inert aria-hidden="true"/);assert.doesNotMatch(sample,/<form\b|<input[^>]+name=/);assert.deepEqual(definition,before);assert.equal(formAppearancePreviewMarkup(definition),baseline);
});
