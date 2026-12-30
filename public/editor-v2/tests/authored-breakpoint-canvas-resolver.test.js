import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNode} from '../core/schema.js';
import {authoredBreakpointId,compileAuthoredBreakpointRegistry} from '../core/authored-breakpoint-registry.js';
import {resolveNodeStyle,applyNodeStyle,getNodeGeometry,textPresentationStyle} from '../core/canvas-engine.js';
import {tokenReference} from '../core/design-tokens.js';
const wide=authoredBreakpointId('60000000-0000-4000-8000-000000000001'),small=authoredBreakpointId('60000000-0000-4000-8000-000000000002');
const registry=compileAuthoredBreakpointRegistry({version:1,scopes:[{id:wide,label:'Wide',maxWidth:null},{id:'desktop',label:'Desktop',maxWidth:1600},{id:'tablet',label:'Tablet',maxWidth:900},{id:'mobile',label:'Mobile',maxWidth:700},{id:small,label:'Small',maxWidth:480}]});

test('shared Canvas/public authored style resolver and geometry use exact custom context and same typed CSS values',()=>{
 const n=createNode('heading',{style:{color:'#111111',width:'300px'},responsive:{desktop:{width:'280px',fontSize:'24px'},tablet:{width:'220px'},mobile:{fontSize:'18px'},[wide]:{width:'500px',color:'#abcdef'},[small]:{width:'120px',fontSize:'12px',color:tokenReference('colors.primary'),lineClamp:'2'}}});const before=JSON.stringify(n);
 const at=width=>resolveNodeStyle(n,registry.scopeForWidth(width),registry);assert.equal(at(1700).width,'500px');assert.equal(at(1600).width,'280px');assert.equal(at(800).width,'220px');assert.equal(at(600).width,'220px');assert.equal(at(480).width,'120px');assert.equal(at(480.001).width,'220px');assert.equal(at(600).color,'#111111','wide color never leaks to smaller branch');assert.equal(at(480).color,tokenReference('colors.primary'));assert.equal(at(480).fontSize,'12px');assert.equal(textPresentationStyle(n,at(480)).WebkitLineClamp,'2');
 const element={style:{setProperty(key,value){this[key]=value;}}};const applied=applyNodeStyle(element,n,small,{viewportWidth:480,viewportHeight:800,registry});assert.equal(applied.width,'120px');assert.equal(element.style.width,'120px');assert.equal(element.style.fontSize,'12px');assert.equal(element.style.color,tokenReference('colors.primary'));assert.equal(getNodeGeometry(n,small,registry).width,'120px');assert.equal(JSON.stringify(n),before);
 assert.throws(()=>resolveNodeStyle(n,'desktop'),/töréspont-regiszter/);assert.throws(()=>resolveNodeStyle(n,small,{ids:[small]}),/töréspont-regiszter/);assert.throws(()=>resolveNodeStyle(n,'foreign',registry),/töréspont-regiszter/);
 const malformed=structuredClone(n);malformed.responsive[small].fontSize='999999px';assert.throws(()=>resolveNodeStyle(malformed,small,registry),/töréspont-regiszter/);
});

test('empty custom scopes preserve exact legacy computed styles and native element defaults at every unchanged range',()=>{
 const legacy=compileAuthoredBreakpointRegistry();for(const type of ['root','heading','text','container','grid','image','schedule','button']){
  const n=createNode(type);n.responsive.desktop.width='300px';n.responsive.tablet.width='200px';n.responsive.mobile.width='100px';
  for(const scope of legacy.ids)assert.deepEqual(resolveNodeStyle(n,scope,legacy),resolveNodeStyle(n,scope),type+' '+scope);
  for(const width of [1700,1440,900,768,700,390]){const scope=registry.scopeForWidth(width),legacyScope=registry.legacyScopeForScope(scope);assert.deepEqual(resolveNodeStyle(n,scope,registry),resolveNodeStyle(n,legacyScope),type+' '+width);}
 }
});
