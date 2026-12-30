import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deviceForViewportWidth,normalizePreviewWidth,previewDimensions} from '../core/viewport-width.js';
import {resolveResponsiveValue} from '../core/responsive.js';
import {isVisibleOnDevice} from '../core/visibility.js';
import {AUTHORED_BREAKPOINT_VERSION,MAX_AUTHORED_BREAKPOINTS,DEFAULT_AUTHORED_BREAKPOINTS,parseAuthoredBreakpointRegistry,authoredBreakpointId,compileAuthoredBreakpointRegistry,compareAuthoredBreakpointRegistries} from '../core/authored-breakpoint-registry.js';
const wide=authoredBreakpointId('10000000-0000-4000-8000-000000000001'),medium=authoredBreakpointId('10000000-0000-4000-8000-000000000002'),small=authoredBreakpointId('10000000-0000-4000-8000-000000000003');
const config=()=>({version:1,scopes:[{id:wide,label:'Ultraszéles',maxWidth:null},{id:'desktop',label:'Asztali',maxWidth:1600},{id:medium,label:'Keskeny laptop',maxWidth:1150},{id:'tablet',label:'Tablet',maxWidth:900},{id:'mobile',label:'Telefon',maxWidth:700},{id:small,label:'Kisebb telefon',maxWidth:480}]});

test('absence is immutable legacy default, exact integer and fractional boundaries preserve old scope and no page data changes',()=>{
 const legacy=compileAuthoredBreakpointRegistry(),raw=parseAuthoredBreakpointRegistry();assert.equal(raw,DEFAULT_AUTHORED_BREAKPOINTS);assert.ok(Object.isFrozen(raw)&&Object.isFrozen(raw.scopes)&&raw.scopes.every(Object.isFrozen));assert.deepEqual(legacy.ids,['desktop','tablet','mobile']);
 for(const width of [0,240,320,390,699,699.999,700,700.001,701,768,899,899.999,900,900.001,901,1440,1920,2560,4096])assert.equal(legacy.scopeForWidth(width),deviceForViewportWidth(width),String(width));
 for(const value of [undefined,null,Infinity,-Infinity,NaN,'700',{},[],true,-1])assert.equal(legacy.scopeForWidth(value),null);
 const source={desktop:{color:'#111111',gap:12},tablet:{color:'',gap:'8px'},mobile:{color:'#333333',gap:null}};
 for(const id of legacy.ids)for(const property of ['color','gap','width','constructor'])assert.deepEqual(legacy.resolveResponsiveValue(source,property,id),resolveResponsiveValue(source,property,id));
 for(const visibility of [false,null,{}, {desktop:false,tablet:true,mobile:false}])for(const id of legacy.ids)assert.equal(legacy.resolveVisibility(visibility,id).visible,isVisibleOnDevice({visibility},id));
 assert.equal(normalizePreviewWidth(701.5),null);assert.deepEqual(previewDimensions(820,1200),{width:820,height:1200,device:'tablet'},'legacy account preview presets remain separate');
});

test('six stable scopes include optional wider-than-desktop authored range and deterministic inclusive breakpoints',()=>{
 const raw=config(),original=JSON.stringify(raw),registry=compileAuthoredBreakpointRegistry(raw);assert.equal(registry.registry.version,AUTHORED_BREAKPOINT_VERSION);assert.equal(registry.ids.length,MAX_AUTHORED_BREAKPOINTS);assert.equal(JSON.stringify(raw),original);
 for(const [w,id] of [[0,small],[240,small],[479.999,small],[480,small],[480.001,'mobile'],[699.999,'mobile'],[700,'mobile'],[700.001,'tablet'],[899.999,'tablet'],[900,'tablet'],[900.001,medium],[1149.999,medium],[1150,medium],[1150.001,'desktop'],[1599.999,'desktop'],[1600,'desktop'],[1600.001,wide],[2048,wide],[2560,wide],[9999,wide]])assert.equal(registry.scopeForWidth(w),id,String(w));
 assert.deepEqual(registry.cascadeForScope(wide),[wide,'desktop']);assert.deepEqual(registry.cascadeForScope('desktop'),['desktop']);assert.deepEqual(registry.cascadeForScope(medium),[medium,'desktop']);assert.deepEqual(registry.cascadeForScope(small),[small,'mobile','tablet',medium,'desktop']);assert.deepEqual(registry.cascadeForScope('foreign'),[]);assert.ok(Object.isFrozen(registry.cascadeForScope(small)));
 raw.scopes[0].label='Mutated';assert.equal(registry.registry.scopes[0].label,'Ultraszéles','compiled registry is a revision-bound snapshot, not mutable input');
 const wider={desktop:{color:'#123456',fontSize:'24px'},[wide]:{color:'#abcdef',fontSize:'36px'},[medium]:{fontSize:'20px'},tablet:{fontSize:'18px'},mobile:{color:'#ff0000'},[small]:{fontSize:''}};
 assert.deepEqual(registry.resolveResponsiveValue(wider,'color',wide),{value:'#abcdef',source:wide,inherited:false});assert.deepEqual(registry.resolveResponsiveValue(wider,'color',medium),{value:'#123456',source:'desktop',inherited:true});assert.deepEqual(registry.resolveResponsiveValue(wider,'fontSize',small),{value:'18px',source:'tablet',inherited:true});assert.deepEqual(registry.resolveResponsiveValue(wider,'color',small),{value:'#ff0000',source:'mobile',inherited:true});
 assert.deepEqual(registry.resolveResponsiveValue(wider,'color','foreign'),{value:undefined,source:null,inherited:false});
});

test('legacy visibility independent; absent custom visibility inherits corresponding legacy range, never reveals hidden ancestors by default',()=>{
 const c=compileAuthoredBreakpointRegistry(config()),visibility={desktop:false,tablet:true,mobile:false};
 assert.equal(c.legacyScopeForScope(wide),'desktop');assert.equal(c.legacyScopeForScope(medium),'desktop');assert.equal(c.legacyScopeForScope(small),'mobile');assert.equal(c.legacyScopeForScope('foreign'),null);
 assert.deepEqual(c.resolveVisibility(visibility,wide),{visible:false,source:'desktop',inherited:true});assert.deepEqual(c.resolveVisibility(visibility,'tablet'),{visible:true,source:'tablet',inherited:false});assert.deepEqual(c.resolveVisibility(visibility,small),{visible:false,source:'mobile',inherited:true});assert.deepEqual(c.resolveVisibility({...visibility,[small]:true},small),{visible:true,source:small,inherited:false});
 assert.deepEqual(c.resolveVisibility(false,wide),{visible:false,source:'legacy-node',inherited:false});assert.deepEqual(c.resolveVisibility({},'foreign'),{visible:false,source:null,inherited:false});
 const intermediate={version:1,scopes:[{id:'desktop',label:'Asztali',maxWidth:null},{id:'tablet',label:'Tablet',maxWidth:900},{id:medium,label:'Keskeny tablet',maxWidth:740},{id:'mobile',label:'Telefon',maxWidth:700}]};const c2=compileAuthoredBreakpointRegistry(intermediate);assert.equal(c2.scopeForWidth(730),medium);assert.equal(c2.legacyScopeForScope(medium),'tablet');assert.equal(c2.resolveVisibility({tablet:false,mobile:true},medium).visible,false);
});

test('strict registry rejects malformed, sparse, inherited, unsafe and incompatible persisted keys without repair',()=>{
 const invalid=[null,[],{},true,{version:2,scopes:config().scopes},{...config(),other:1},{...config(),scopes:[]},{...config(),scopes:config().scopes.slice(0,3)},{...config(),scopes:[...config().scopes,{id:authoredBreakpointId('10000000-0000-4000-8000-000000000004'),label:'Extra',maxWidth:300}]},Object.create(config())];
 const mutate=fn=>{const value=config();fn(value);invalid.push(value);};
 mutate(v=>v.scopes[0].maxWidth=2560);mutate(v=>v.scopes[1].maxWidth=null);mutate(v=>v.scopes[1].maxWidth=Infinity);mutate(v=>v.scopes[2].maxWidth=1150.5);mutate(v=>v.scopes[3].maxWidth='900');mutate(v=>v.scopes[5].maxWidth=239);mutate(v=>v.scopes[1].maxWidth=2561);mutate(v=>v.scopes[2].maxWidth=1600);mutate(v=>v.scopes[3].maxWidth=1601);mutate(v=>v.scopes[5].maxWidth=700);
 mutate(v=>v.scopes[2].id='desktop');mutate(v=>v.scopes[2].id='constructor');mutate(v=>v.scopes[2].id='__proto__');mutate(v=>v.scopes[2].id='bp_x');mutate(v=>v.scopes[2].id=wide);mutate(v=>v.scopes[0].id='mobile');mutate(v=>v.scopes[3].id='desktop');
 mutate(v=>v.scopes[2].label='Asztali');mutate(v=>v.scopes[2].label='ASZTALI');mutate(v=>v.scopes[2].label=' Tablet');mutate(v=>v.scopes[2].label='');mutate(v=>v.scopes[2].label='x'.repeat(49));mutate(v=>v.scopes[2].label='A\u0301');mutate(v=>v.scopes[2].label='Bad\u202e');mutate(v=>v.scopes[2].extra=true);mutate(v=>delete v.scopes[3]);mutate(v=>v.scopes.extra='unexpected');mutate(v=>v.scopes[2]=Object.create(v.scopes[2]));mutate(v=>Object.defineProperty(v.scopes[2],'label',{get(){throw Error('must not read getter')},enumerable:true}));
 for(const value of invalid)assert.throws(()=>parseAuthoredBreakpointRegistry(value),/töréspont-regiszter/);
 for(const id of ['','not-uuid','10000000-0000-3000-8000-000000000001','10000000-0000-4000-0000-000000000001','10000000-0000-4000-8000-00000000000A',null,{}])assert.equal(authoredBreakpointId(id),null);
});

test('strict map admission and defensive resolution isolate own known scope/property keys, preserve old invalid-value fallback',()=>{
 const c=compileAuthoredBreakpointRegistry(config());assert.equal(c.isValidResponsiveMap({desktop:{color:'#123',gap:0},[small]:{fontSize:'12px'}}),true);assert.equal(c.isValidResponsiveMap({}),true);assert.equal(c.isValidVisibilityMap({desktop:false,[small]:true}),true);assert.equal(c.isValidVisibilityMap(false),true);
 for(const bad of [{alien:{color:'x'}},{desktop:{fontSize:null}},{desktop:{gap:Infinity}},{desktop:{gap:''}},{desktop:{color:{x:1}}},{desktop:{constructor:'x'}},{desktop:{'bad-key':'x'}},Object.create({desktop:{color:'x'}}),{desktop:Object.create({color:'x'})},JSON.parse('{"desktop":{"__proto__":"x"}}'),null,[],{desktop:{[Symbol('x')]:1}}, {desktop:Object.defineProperty({},'color',{get(){throw Error('must never read getter')},enumerable:true})}])assert.equal(c.isValidResponsiveMap(bad),false);
 for(const bad of [{alien:false},{desktop:'false'},{desktop:0},{desktop:null},{desktop:[]},Object.create({desktop:false}),JSON.parse('{"__proto__":false}'),null,[],true])assert.equal(c.isValidVisibilityMap(bad),false);
 const accessor=Object.defineProperty({desktop:{color:'#abcdef'}},small,{get(){throw Error('must never read getter')},enumerable:true});assert.deepEqual(c.resolveResponsiveValue(accessor,'color',small),{value:'#abcdef',source:'desktop',inherited:true});
 const vis=Object.defineProperty({mobile:false},small,{get(){throw Error('must never read getter')},enumerable:true});assert.deepEqual(c.resolveVisibility(vis,small),{visible:false,source:'mobile',inherited:true});
});

test('rename preserves stable ID/transfer compatibility; bound change/add/remove are explicit incompatible preflight, no automatic remapping',()=>{
 const before=config(),next=structuredClone(before);next.scopes[2].label='Új laptopnév';const renamed=compareAuthoredBreakpointRegistries(before,next);assert.deepEqual(renamed,{added:[],removed:[],changedBounds:[],renamed:[{id:medium,before:'Keskeny laptop',after:'Új laptopnév'}],compatibleForTransfer:true});
 const width=structuredClone(next);width.scopes[2].maxWidth=1200;assert.deepEqual(compareAuthoredBreakpointRegistries(next,width).changedBounds,[{id:medium,before:1150,after:1200}]);assert.equal(compareAuthoredBreakpointRegistries(next,width).compatibleForTransfer,false);
 const removed=structuredClone(before);removed.scopes.pop();assert.deepEqual(compareAuthoredBreakpointRegistries(before,removed).removed,[small]);assert.equal(compareAuthoredBreakpointRegistries(before,removed).compatibleForTransfer,false);assert.deepEqual(compareAuthoredBreakpointRegistries(removed,before).added,[small]);
 assert.equal(compareAuthoredBreakpointRegistries(undefined,DEFAULT_AUTHORED_BREAKPOINTS).compatibleForTransfer,true);assert.equal(compareAuthoredBreakpointRegistries(undefined,before).compatibleForTransfer,false);
 assert.equal(before.scopes[2].label,'Keskeny laptop');assert.equal(before.scopes[2].maxWidth,1150);assert.equal(before.scopes.length,6);
});
