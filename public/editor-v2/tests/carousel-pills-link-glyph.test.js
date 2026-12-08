import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {CONTENT_FIELDS,normalizeElementContent,validateElementContent,contentProperties,authoredNodeHtml,initContentInteractions} from '../core/authored-content.js';

const make=(type,props={})=>({id:'native-'+type,type,metadata:{contentVersion:1},props});
const carousel=make('carousel',{ariaLabel:'Pulcsinézetek',items:[
 {src:'/front.webp',alt:'Hoodie front',caption:'Elölnézet · látványterv',pickerLabel:'Elöl'},
 {src:'/back.webp',alt:'Hoodie back',caption:'Hátulnézet · látványterv',pickerLabel:'Hátul'},
 {src:'/mark.webp',alt:'Logo closeup',caption:'A logó részlete',pickerLabel:'Logó'}
]});
const activeProps=normalizeElementContent(carousel,{slidePicker:true,pickerStyle:'pills'});

test('native carousel pill appearance is opt-in and does not change legacy dropdown markup',()=>{
 const original=authoredNodeHtml({...carousel,props:{...carousel.props,slidePicker:true}});
 const explicit=authoredNodeHtml({...carousel,props:{...carousel.props,slidePicker:true,pickerStyle:'select'}});
 assert.equal(original,explicit);
 assert.match(original,/<select data-carousel-index/);
 assert.doesNotMatch(original,/creator-carousel-pills/);
 assert.equal(contentProperties(carousel).pickerStyle,'select');
 assert.throws(()=>normalizeElementContent(carousel,{pickerStyle:'<svg onload=alert(1)>'}),/Érvénytelen választás/);
 assert.throws(()=>normalizeElementContent(carousel,{items:[{...carousel.props.items[0],pickerLabel:'x'.repeat(121)}]}),/Túl hosszú/);
 const authored={...carousel,props:activeProps};
 validateElementContent(authored);
 const publicHtml=authoredNodeHtml(authored),editorHtml=authoredNodeHtml(authored,{editor:true});
 assert.equal(publicHtml,editorHtml,'same markup for safe site-local sources');
 assert.doesNotMatch(publicHtml,/<select data-carousel-index|role="tablist"/);
 assert.match(publicHtml,/^<div class="creator-carousel-pills" role="group" data-carousel-pills aria-label="Pulcsinézetek – kép kiválasztása">/);
 assert.match(publicHtml,/<button type="button" data-carousel-pill-index="0" aria-controls="creator-safe-native-carousel-carousel" aria-current="true">Elöl<\/button>/);
 assert.match(publicHtml,/<button type="button" data-carousel-pill-index="1" aria-controls="creator-safe-native-carousel-carousel" aria-current="false">Hátul<\/button>/);
 assert.match(publicHtml,/<button type="button" data-carousel-pill-index="2" aria-controls="creator-safe-native-carousel-carousel" aria-current="false">Logó<\/button>/);
 assert.match(publicHtml,/<figcaption>Hátulnézet · látványterv<\/figcaption>/);
 assert.match(publicHtml,/<img[^>]*alt="Logo closeup"/);
 assert.match(publicHtml,/<\/div><div class="creator-carousel" id="creator-safe-native-carousel-carousel"/);
 assert.equal([...publicHtml.matchAll(/aria-current="true"/g)].length,1);
 assert.doesNotMatch(authoredNodeHtml({...authored,props:{...activeProps,slidePicker:false}}),/data-carousel-pill-index|data-carousel-index/);
 assert.doesNotMatch(authoredNodeHtml({...authored,props:{...activeProps,items:activeProps.items.slice(0,1)}}),/data-carousel-pill-index|data-carousel-index/);
 assert.doesNotMatch(authoredNodeHtml({...authored,props:{...activeProps,pickerStyle:{toString(){throw Error('unsafe coercion')}}}}),/data-carousel-pill-index/);
});

test('label fallbacks, duplicate labels and escaping preserve native names without markup injection',()=>{
 const items=[
  {src:'/a.webp',caption:'Azonos <img src=x onerror=alert(1)>',alt:'A'},
  {src:'/b.webp',pickerLabel:'Azonos <img src=x onerror=alert(1)>',alt:'B'},
  {src:'/c.webp',alt:'Képleírás'},
  {src:'/missing.webp'}
 ];
 const html=authoredNodeHtml({...carousel,props:{...activeProps,items,ariaLabel:'Név"><script>alert(1)</script>'}});
 assert.doesNotMatch(html,/<script>|<img src=x/);
 assert.match(html,/aria-label="Név&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt; – kép kiválasztása"/);
 assert.match(html,/aria-label="1\. Azonos &lt;img src=x onerror=alert\(1\)&gt;">Azonos &lt;img src=x onerror=alert\(1\)&gt;/);
 assert.match(html,/aria-label="2\. Azonos &lt;img src=x onerror=alert\(1\)&gt;">/);
 assert.match(html,/data-carousel-pill-index="2"[^>]*>Képleírás<\/button>/);
 assert.match(html,/data-carousel-pill-index="3"[^>]*>4\. kép<\/button>/);
});

// Deterministic DOM geometry harness for the shared event delegation. This
// covers real handler logic without pretending to be a browser/layout test.
function carouselHarness({wrap=false,initial=0}={}){
 const listeners=new Map(),members=new Set(),width=300,gap=16;
 let focused=null,scrollCalls=0;
 const root={dataset:{},ownerDocument:{defaultView:null},querySelectorAll:()=>[],closest:()=>null,matches:()=>false,contains:el=>members.has(el),
  addEventListener(type,listener){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(listener)}};
 const tag=(matches=[],attrs={})=>{
  const element={dataset:{},attrs:{...attrs},disabled:false,
   matches:s=>matches.includes(s),closest(s){return this.matches(s)?this:null},
   setAttribute(key,value){this.attrs[key]=String(value)},getAttribute(key){return this.attrs[key]??null}};
  members.add(element);return element;
 };
 const group=tag(['.creator-carousel-pills[data-carousel-pills]']);
 const track=tag(['.creator-carousel[role="region"]','.creator-carousel']);
 const controls=tag(),status={textContent:'1 / 3'},prev=tag(['[data-carousel-step]'],{'aria-disabled':'true'}),next=tag(['[data-carousel-step]']);
 track.id='track-id';track.dataset.carouselWrap=wrap?'1':'0';track.offsetWidth=width;track.scrollLeft=initial*(width+gap);
 const figureRects=[0,1,2].map(n=>({getBoundingClientRect:()=>({left:n*(width+gap)-track.scrollLeft,right:n*(width+gap)-track.scrollLeft+width,width})}));
 track.getBoundingClientRect=()=>({left:0,right:width,width});
 track.querySelectorAll=selector=>selector===':scope > figure'?figureRects:[];
 track.previousElementSibling=group;track.nextElementSibling=controls;group.nextElementSibling=track;controls.previousElementSibling=track;
 controls.querySelector=selector=>({
  '[data-carousel-status]':status,'[data-carousel-step="-1"]':prev,'[data-carousel-step="1"]':next
 })[selector]??null;
 prev.dataset.carouselStep='-1';next.dataset.carouselStep='1';prev.parentElement=controls;next.parentElement=controls;
 const buttons=figureRects.map((_,n)=>{
  const pill=tag(['button[data-carousel-pill-index]'],{'aria-controls':track.id,'aria-current':String(n===initial)});
  pill.dataset.carouselPillIndex=String(n);
  pill.closest=selector=>group.matches(selector)?group:pill.matches(selector)?pill:null;
  pill.focus=()=>{focused=pill};return pill;
 });
 group.querySelectorAll=selector=>selector===':scope > button[data-carousel-pill-index]'?buttons:[];
 const dispatch=(type,target,more={})=>{
  const event={target,defaultPrevented:false,preventDefault(){this.defaultPrevented=true},...more};
  for(const listener of listeners.get(type)||[])listener(event);
  return event;
 };
 track.scrollTo=({left})=>{scrollCalls++;track.scrollLeft=left;dispatch('scroll',track)};
 initContentInteractions(root);
 return {track,buttons,status,prev,next,dispatch,get focused(){return focused},get scrollCalls(){return scrollCalls}};
}

test('click, keyboard, viewport scroll and existing step controls share one active pill and status',()=>{
 const h=carouselHarness(),selected=()=>h.buttons.map(x=>x.getAttribute('aria-current'));
 h.dispatch('click',h.buttons[2]);
 assert.equal(h.track.scrollLeft,632);
 assert.equal(h.status.textContent,'3 / 3');
 assert.deepEqual(selected(),['false','false','true']);
 assert.equal(h.next.getAttribute('aria-disabled'),'true');
 assert.equal(h.dispatch('keydown',h.buttons[2],{key:'ArrowRight'}).defaultPrevented,false,'bounded inactive move not consumed');
 const event=h.dispatch('keydown',h.buttons[2],{key:'Home'});
 assert.equal(event.defaultPrevented,true);
 assert.equal(h.focused,h.buttons[0]);
 assert.equal(h.status.textContent,'1 / 3');
 assert.equal(h.prev.getAttribute('aria-disabled'),'true');
 h.dispatch('keydown',h.buttons[0],{key:'ArrowRight'});
 assert.equal(h.focused,h.buttons[1]);assert.deepEqual(selected(),['false','true','false']);
 h.dispatch('click',h.next);
 assert.equal(h.status.textContent,'3 / 3');assert.deepEqual(selected(),['false','false','true']);
 h.track.scrollLeft=0;h.dispatch('scroll',h.track);
 assert.deepEqual(selected(),['true','false','false']);
 const calls=h.scrollCalls;
 h.buttons[2].setAttribute('aria-controls','other-carousel');
 h.dispatch('click',h.buttons[2]);assert.equal(h.scrollCalls,calls,'invalid cross-gallery control cannot scroll');
 const wrapping=carouselHarness({wrap:true,initial:0});
 wrapping.dispatch('keydown',wrapping.buttons[0],{key:'ArrowLeft'});
 assert.equal(wrapping.focused,wrapping.buttons[2]);assert.equal(wrapping.status.textContent,'3 / 3');
 assert.equal(wrapping.buttons.filter(x=>x.getAttribute('aria-current')==='true').length,1);
});

test('link and button glyph fields use only static decorative first-party SVG assets; defaults unchanged',()=>{
 const values=CONTENT_FIELDS.link.find(f=>f.key==='glyph').options;
 assert.deepEqual(CONTENT_FIELDS.button.find(f=>f.key==='glyph').options,values);
 const assets=readdirSync(new URL('../../assets/sanci-v3/glyphs/',import.meta.url));
 assert.deepEqual(Object.keys(values).filter(id=>id!=='none').map(id=>id+'.svg').sort(),assets.sort());
 for(const type of ['link','button']){
  const node=make(type,{text:'Shop <b>',href:'/shop/',target:'_self'});
  assert.equal(authoredNodeHtml(node),'Shop &lt;b&gt;');
  assert.equal(authoredNodeHtml({...node,props:{...node.props,glyph:'none'}}),'Shop &lt;b&gt;');
  for(const glyph of Object.keys(values).filter(id=>id!=='none')){
   const props=normalizeElementContent(node,{glyph});
   validateElementContent({...node,props});
   const expected='<img class="creator-link-glyph" src="/assets/sanci-v3/glyphs/'+glyph+'.svg" alt="" aria-hidden="true" loading="eager" decoding="async">Shop &lt;b&gt;';
   assert.equal(authoredNodeHtml({...node,props}),expected);
   assert.equal(authoredNodeHtml({...node,props},{editor:true}),expected);
  }
  for(const glyph of ['https://evil.example/x.svg','../logo','"><script>alert(1)</script>','__proto__','constructor']){
   assert.throws(()=>normalizeElementContent(node,{glyph}),/Érvénytelen választás/);
   assert.equal(authoredNodeHtml({...node,props:{...node.props,glyph}}),'Shop &lt;b&gt;');
  }
  const malformed={toString(){throw Error('unsafe glyph object')}};
  assert.equal(authoredNodeHtml({...node,props:{...node.props,glyph:malformed}}),'Shop &lt;b&gt;');
 }
 assert.ok(CONTENT_FIELDS.link.find(f=>f.key==='linkStretched'&&f.type==='boolean'));
 assert.equal(contentProperties(make('link')).linkStretched,false);
 assert.equal(CONTENT_FIELDS.button.some(f=>f.key==='linkStretched'),false);
 assert.throws(()=>normalizeElementContent(make('link'),{linkStretched:'true'}),/Logikai/);
 assert.throws(()=>normalizeElementContent(make('button'),{linkStretched:true}),/Ismeretlen tartalommező/);
 const css=readFileSync(new URL('../element-content.css',import.meta.url),'utf8');
 assert.match(css,/\.creator-link-glyph\{[^}]*width:1em;[^}]*height:1em/);
 assert.match(css,/\.creator-carousel-pills\[data-carousel-pills\]\{[^}]*flex-wrap:wrap/);
 assert.match(css,/\[data-carousel-pill-index\]\[aria-current=true\]/);
 assert.match(css,/\.creator-node\[data-stretched-link\]:focus-visible::after/);
 assert.match(css,/\.creator-node\[data-stretched-link\]\{position:static!important\}/,'the native anchor remains the full-card overlay pseudo-element containing block');
 assert.match(css,/\.creator-node\[data-stretched-link\]::after\{content:'';position:absolute;inset:0;z-index:2;pointer-events:auto\}/);
});

import {captureCanvasInteractionState,restoreCanvasInteractionState} from '../core/canvas-interaction-state.js';

function canvasCarousel(labels,{active=0,wrap=false}={}){
 const width=300,gap=16;
 const track={id:'canvas-track',offsetWidth:width,scrollLeft:active*(width+gap),dataset:{carouselWrap:wrap?'1':'0'},
  getBoundingClientRect:()=>({left:0,right:width,width}),
  // Deliberately do not dispatch a scroll event; breakpoint/Inspector
  // reconciliation itself is responsible for current pill affordances.
  scrollTo({left}){this.scrollLeft=left}};
 const flags=initial=>({attrs:{...initial},setAttribute(key,value){this.attrs[key]=String(value)},getAttribute(key){return this.attrs[key]??null}});
 const buttons=labels.map((label,index)=>({...flags({'aria-controls':track.id,'aria-current':String(index===active)}),
  textContent:label,dataset:{carouselPillIndex:String(index)},focus(){document.activeElement=this}}));
 const group={matches:selector=>selector==='.creator-carousel-pills[data-carousel-pills]',querySelectorAll:selector=>selector===':scope > button[data-carousel-pill-index]'?buttons:[]};
 const status={textContent:active+1+' / '+labels.length};
 const prev=flags({'aria-disabled':String(active===0)}),next=flags({'aria-disabled':String(active===labels.length-1)});
 const controls={querySelector:s=>({
  '[data-carousel-status]':status,'[data-carousel-step="-1"]':prev,'[data-carousel-step="1"]':next
 })[s]??null};
 const figures=labels.map((label,index)=>({
  getBoundingClientRect:()=>({left:index*(width+gap)-track.scrollLeft,right:(index+1)*width+index*gap-track.scrollLeft,width}),
  querySelector(selector){return selector==='figcaption'?{textContent:'Caption '+label}:selector==='img'?{getAttribute:key=>key==='alt'?'Alt '+label:null}:null}
 }));
 track.querySelectorAll=selector=>selector===':scope > figure'?figures:[];
 track.nextElementSibling=controls;track.previousElementSibling=group;
 const host={contains:el=>buttons.includes(el)||el===track,
  querySelector:selector=>selector==='.creator-carousel'?track:null,
  querySelectorAll:selector=>selector==='.creator-carousel-pills [data-carousel-pill-index]'?buttons:selector==='.creator-carousel[role="region"]'?[track]:[]};
 const node={dataset:{nodeId:'same-node',contentType:'carousel'},querySelector:selector=>selector===':scope > .creator-content-host'?host:null};
 const root={querySelectorAll:selector=>selector==='.node[data-node-id]'?[node]:[]};
 return {root,track,buttons,status,prev,next};
}

test('canvas reconciliation restores active and focused pill identities after reordering without stealing Inspector focus',()=>{
 const previousDocument=globalThis.document,previousComputed=globalThis.getComputedStyle;
 const body={},inspector={};
 try{
  const old=canvasCarousel(['Elöl','Hátul','Logó'],{active:2});
  globalThis.document={body,activeElement:old.buttons[1]};
  globalThis.getComputedStyle=()=>({direction:'ltr'});
  const captured=captureCanvasInteractionState(old.root);
  assert.equal(captured[0].carouselIndex,2);
  assert.deepEqual(captured[0].focus,{type:'carouselPill',index:1});
  // Active "Logó" moved to index 0, focus "Hátul" moved to index 2.
  const reordered=canvasCarousel(['Logó','Elöl','Hátul']);
  document.activeElement=body;
  restoreCanvasInteractionState(reordered.root,captured);
  assert.equal(reordered.track.scrollLeft,0);
  assert.equal(reordered.status.textContent,'1 / 3');
  assert.deepEqual(reordered.buttons.map(button=>button.getAttribute('aria-current')),['true','false','false']);
  assert.equal(reordered.prev.getAttribute('aria-disabled'),'true');
  assert.equal(document.activeElement,reordered.buttons[2]);
  const again=canvasCarousel(['Elöl','Logó','Hátul']);
  document.activeElement=inspector;
  restoreCanvasInteractionState(again.root,captured);
  assert.equal(again.track.scrollLeft,316);
  assert.equal(again.status.textContent,'2 / 3');
  assert.deepEqual(again.buttons.map(button=>button.getAttribute('aria-current')),['false','true','false']);
  assert.equal(again.prev.getAttribute('aria-disabled'),'false');
  assert.equal(again.next.getAttribute('aria-disabled'),'false');
  assert.equal(document.activeElement,inspector);
 }finally{
  if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  if(previousComputed===undefined)delete globalThis.getComputedStyle;else globalThis.getComputedStyle=previousComputed;
 }
});

import {createDocument} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
test('thumbnail-style carousel picker is a bounded, opt-in native button presentation',()=>{
 const state=createEditorState(createDocument());
 execute(state,{type:'element.add',payload:{type:'carousel',authored:true,props:carousel.props}});
 const id=state.selection.primaryId,read=()=>activePage(state).nodes[id],original=structuredClone(read());
 assert.equal(contentProperties(read()).pickerStyle,'select');
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{slidePicker:true,pickerStyle:'thumbnails'}}});
 assert.equal(read().props.pickerStyle,'thumbnails');validateElementContent(read());
 const markup=authoredNodeHtml(read());
 assert.match(markup,/^<div class="creator-carousel-pills" role="group" data-carousel-pills data-carousel-picker-style="thumbnails" aria-label="Pulcsinézetek – kép kiválasztása">/);
 assert.equal(authoredNodeHtml(read(),{editor:true}),markup,'external sources retain the same accessible markup in the Editor');
 assert.doesNotMatch(markup,/<select data-carousel-index|role="tablist"/);
 assert.equal((markup.match(/data-carousel-pill-index=/g)||[]).length,3);
 assert.equal((markup.match(/aria-current="true"/g)||[]).length,1);
 assert.match(markup,/<button[^>]*data-carousel-pill-index="0"[^>]*aria-current="true"><span class="creator-carousel-thumbnail-media" aria-hidden="true"><img src="\/front.webp" alt="" loading="lazy" decoding="async" draggable="false"><\/span><span class="creator-carousel-thumbnail-label">Elöl<\/span><\/button>/);
 assert.doesNotMatch(markup.split('<div class="creator-carousel"')[0],/data-lightbox-src/,'thumbnail selection is not a separate image lightbox trigger');
 assert.doesNotMatch(authoredNodeHtml({...read(),props:{...read().props,slidePicker:false}}),/data-carousel-picker-style|data-carousel-pill-index/);
 assert.doesNotMatch(authoredNodeHtml({...read(),props:{...read().props,items:read().props.items.slice(0,1)}}),/data-carousel-picker-style|data-carousel-pill-index/);
 execute(state,{type:'history.undo'});assert.deepEqual(read(),original);
 execute(state,{type:'history.redo'});assert.equal(read().props.pickerStyle,'thumbnails');
 for(const bad of ['thumbs','<img onerror=alert(1)>','constructor',{}])assert.throws(()=>normalizeElementContent(read(),{pickerStyle:bad}));
 execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{pickerStyle:'pills'}}}),/locked/);
});

test('thumbnail source uses only the existing safe slide reference, with bounded escaped names and missing-media fallback',()=>{
 const assetId='0ddeb209-7992-4c79-b1d3-959124b0ea74';
 const items=[
  {assetId,src:'https://example.test/never-used.png',pickerLabel:'Azonos <img src=x>'},
  {src:'/second.jpg',caption:'Azonos <img src=x>'},
  {src:'/api/admin/media?id='+assetId,alt:'Privát'},
  {src:'javascript:alert(1)',alt:'Hibás'},
  {src:'/'+'a'.repeat(2048),caption:'Hosszú forrás'},
  {src:{toString(){throw Error('must never coerce unsafe input')}}},
 ];
 const node={...carousel,props:{...carousel.props,slidePicker:true,pickerStyle:'thumbnails',items}};
 const picker=options=>authoredNodeHtml(node,options).split('<div class="creator-carousel"')[0];
 const publicHtml=picker(),editorHtml=picker({editor:true});
 assert.match(publicHtml,new RegExp('src="/media/'+assetId+'"'));
 assert.match(editorHtml,new RegExp('src="/api/admin/media\\?id='+assetId+'"'));
 assert.doesNotMatch(publicHtml,/\/api\/admin\/|never-used|javascript:|<img src=x|a{2048}/);
 assert.doesNotMatch(editorHtml,/never-used|javascript:|<img src=x|a{2048}/);
 assert.match(publicHtml,/aria-label="1\. Azonos &lt;img src=x&gt;"/);
 assert.match(publicHtml,/aria-label="2\. Azonos &lt;img src=x&gt;"/);
 assert.match(publicHtml,/<span class="creator-carousel-thumbnail-empty">3<\/span>/,'a private route cannot become a published thumbnail');
 assert.match(publicHtml,/<span class="creator-carousel-thumbnail-empty">4<\/span>/);
 assert.match(publicHtml,/<span class="creator-carousel-thumbnail-empty">5<\/span>/);
 assert.match(publicHtml,/<span class="creator-carousel-thumbnail-label">6\. kép<\/span>/);
 const max={...node,props:{...node.props,items:Array.from({length:41},()=>({src:'/asset.webp',pickerLabel:'x'.repeat(140)}))}};
 const bounded=authoredNodeHtml(max).split('<div class="creator-carousel"')[0];
 assert.equal((bounded.match(/data-carousel-pill-index=/g)||[]).length,40);
 assert.doesNotMatch(bounded,/x{121}/);
 const css=readFileSync(new URL('../element-content.css',import.meta.url),'utf8');
 assert.match(css,/\[data-carousel-picker-style=thumbnails\][^\{]*\{[^}]*align-items:stretch/);
 assert.match(css,/\.creator-carousel-thumbnail-label\{[^}]*overflow-wrap:anywhere/);
 assert.match(css,/\[data-carousel-picker-style=thumbnails\]>button\[aria-current=true\]\{[^}]*text-decoration:underline/);
});

test('a click on the thumbnail image is resolved to the shared button, not a second media action',()=>{
 const h=carouselHarness(),image={closest(selector){return h.buttons[1].closest(selector)}};
 h.dispatch('click',image);
 assert.equal(h.status.textContent,'2 / 3');
 assert.deepEqual(h.buttons.map(button=>button.getAttribute('aria-current')),['false','true','false']);
 assert.equal(h.scrollCalls,1);
 h.dispatch('keydown',h.buttons[1],{key:'End'});
 assert.equal(h.status.textContent,'3 / 3');
 assert.equal(h.focused,h.buttons[2]);
});
