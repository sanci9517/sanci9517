import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authoredBreakpointId,compileAuthoredBreakpointRegistry} from '../core/authored-breakpoint-registry.js';
import {normalizeStatePatch,validateStateStyles,hasStateStyles,buildStateStyles} from '../core/state-styles.js';
import {tokenReference} from '../core/design-tokens.js';
const wide=authoredBreakpointId('40000000-0000-4000-8000-000000000001'),narrow=authoredBreakpointId('40000000-0000-4000-8000-000000000002');
const registry=compileAuthoredBreakpointRegistry({version:1,scopes:[{id:wide,label:'Wide',maxWidth:null},{id:'desktop',label:'Desktop',maxWidth:1600},{id:'tablet',label:'Tablet',maxWidth:900},{id:'mobile',label:'Mobile',maxWidth:700},{id:narrow,label:'Narrow',maxWidth:480}]});
const node=()=>({id:'heading-one',type:'heading',states:{hover:{desktop:{color:'#123456',scale:'1.2'},tablet:{color:'#234567'}}},metadata:{stateVersion:1}});

test('canonical state styles use typed custom branch values, no wider-opposite leak, exact token and reduced motion semantics',()=>{
 const n=node(),before=JSON.stringify(n),page={nodes:{[n.id]:n}};const updated=normalizeStatePatch(n,'hover',wide,{color:'#abcdef',scale:'1.5'},registry);assert.equal(JSON.stringify(n),before);n.states=updated;validateStateStyles(n,registry);assert.throws(()=>validateStateStyles(n),'legacy validator does not admit custom scoped state');
 assert.match(buildStateStyles(page,wide,{registry}),/color:#abcdef!important/);assert.match(buildStateStyles(page,narrow,{registry}),/color:#234567!important/);assert.doesNotMatch(buildStateStyles(page,narrow,{registry}),/#abcdef/);assert.ok(hasStateStyles(n,'hover',narrow,registry));assert.equal(hasStateStyles(n,'hover',narrow),false);
 n.states=normalizeStatePatch(n,'hover',narrow,{color:tokenReference('colors.primary'),scale:'1.1'},registry);assert.match(buildStateStyles(page,narrow,{registry}),/var\(--creator-colors-primary, #7047eb\)/);const staticCss=buildStateStyles(page,narrow,{registry,authorStatic:true});assert.match(staticCss,/var\(--creator-colors-primary/);assert.doesNotMatch(staticCss,/scale:/);
 n.states=normalizeStatePatch(n,'hover',narrow,{color:undefined},registry);assert.match(buildStateStyles(page,narrow,{registry}),/#234567/);assert.equal(n.states.hover[wide].color,'#abcdef');
});

test('custom state admission rejects forged registry, wrong native target, untyped CSS, missing marker and unknown scoped payload without destructive repair',()=>{
 const n=node(),page={nodes:{[n.id]:n}},fake={ids:[wide,'desktop']};assert.equal(buildStateStyles(page,wide,{registry:fake}),'');assert.throws(()=>normalizeStatePatch(n,'hover',wide,{color:'#abc'},fake));assert.throws(()=>normalizeStatePatch(n,'checked',narrow,{color:'#abc'},registry));assert.throws(()=>normalizeStatePatch(n,'hover',narrow,{color:'url(javascript:alert(1))'},registry));assert.throws(()=>normalizeStatePatch(n,'hover',narrow,{width:'20px'},registry));
 n.states.hover.foreign={color:'#000000'};const before=JSON.stringify(n);assert.throws(()=>normalizeStatePatch(n,'hover',narrow,{color:'#abc'},registry));assert.throws(()=>validateStateStyles(n,registry));assert.equal(buildStateStyles(page,narrow,{registry}),'');assert.equal(JSON.stringify(n),before);delete n.states.hover.foreign;
 n.states=normalizeStatePatch(n,'hover',narrow,{color:'#abc'},registry);delete n.metadata.stateVersion;assert.throws(()=>validateStateStyles(n,registry));assert.equal(buildStateStyles(page,narrow,{registry}),'');n.metadata.stateVersion=1;
 n.states.focus={[narrow]:{outlineColor:'#fff'}};assert.throws(()=>validateStateStyles(n,registry));assert.equal(buildStateStyles(page,narrow,{registry}),'');
});
