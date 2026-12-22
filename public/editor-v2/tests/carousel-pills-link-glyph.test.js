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
 assert.deepEqual(Object.keys(values).filter(id=>id!=='none'&&!id.endsWith('-official')).map(id=>id+'.svg').sort(),assets.sort());
 for(const type of ['link','button']){
  const node=make(type,{text:'Shop <b>',href:'/shop/',target:'_self'});
  assert.equal(authoredNodeHtml(node),'Shop &lt;b&gt;');
  assert.equal(authoredNodeHtml({...node,props:{...node.props,glyph:'none'}}),'Shop &lt;b&gt;');
  for(const glyph of Object.keys(values).filter(id=>id!=='none'&&!id.endsWith('-official'))){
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
  for(const [glyph,text,href,filename] of [
   ['youtube-official','YouTube','https://www.youtube.com/@sanci','youtube-red-22.svg'],
   ['twitch-official','Twitch','https://www.twitch.tv/sanci9517','twitch-glitch-white.svg'],
   ['discord-official','Discord','https://discord.gg/example','discord-blurple.svg']
  ]){
   const linked=make(type,{text,href,glyph});
   validateElementContent(linked);
   const html=authoredNodeHtml(linked);
   assert.match(html,/creator-link-glyph-official/);
   assert.ok(html.includes('/assets/platform-marks/'+filename));
   assert.equal(authoredNodeHtml(linked,{editor:true}),html);
   assert.equal(authoredNodeHtml({...linked,props:{...linked.props,href:'/shop/'}}),text);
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

test('authored gallery columns use bounded per-device choices and preserve the previous defaults',()=>{
 const gallery=make('gallery',{items:carousel.props.items});
 const html=(props={},device='desktop',editor=false)=>authoredNodeHtml({...gallery,props:{...gallery.props,...props}},{device,editor});
 for(const [device,count] of [['desktop',3],['tablet',2],['mobile',1]]){
  assert.match(html({},device),new RegExp('grid-template-columns:repeat\\('+count+','));
  assert.equal(html({},device),html({},device,true),'public and canvas resolve exactly the same columns');
 }
 const props=normalizeElementContent(gallery,{columns:'4',columnsTablet:'3',columnsMobile:'2'});
 for(const [device,count] of [['desktop',4],['tablet',3],['mobile',2]])assert.match(html(props,device),new RegExp('repeat\\('+count+',minmax'));
 assert.doesNotMatch(html({columnsMobile:'40'},'mobile'),/repeat\(40/);
 assert.match(html({columnsTablet:{toString(){throw Error('must not coerce malformed props')}}},'tablet'),/repeat\(2,/);
 for(const patch of [{columnsTablet:'5'},{columnsMobile:'3'},{columnsMobile:'2; color:red'},{columnsTablet:{}}])assert.throws(()=>normalizeElementContent(gallery,patch));
});

test('both authored picture families use typed opt-in lightbox choices; old defaults remain identical',()=>{
 for(const type of ['gallery','carousel']){
  const node=make(type,{items:carousel.props.items,slidePicker:true,pickerStyle:'thumbnails',wrapNavigation:false});
  assert.equal(contentProperties(node).lightboxMode,'arrows');
  assert.equal(contentProperties(node).lightboxWrap,true);
  assert.equal(authoredNodeHtml(node),authoredNodeHtml({...node,props:{...node.props,lightboxMode:'arrows',lightboxWrap:true}}));
  assert.doesNotMatch(authoredNodeHtml(node),/data-lightbox-mode|data-lightbox-no-wrap/);
  const props=normalizeElementContent(node,{lightboxMode:'thumbnails',lightboxWrap:false});
  validateElementContent({...node,props});
  const html=authoredNodeHtml({...node,props});
  assert.match(html,/data-lightbox-mode="thumbnails" data-lightbox-no-wrap="1"/);
  assert.match(html,/aria-haspopup="dialog"/);
  assert.equal(html,authoredNodeHtml({...node,props},{editor:true}));
  const disabled=authoredNodeHtml({...node,props:{...props,lightboxMode:'disabled'}});
  assert.doesNotMatch(disabled,/data-lightbox-(src|mode|no-wrap)|creator-image-zoom|aria-haspopup="dialog"/);
  assert.match(disabled,/alt="Hoodie front"/);
  assert.match(disabled,/<figcaption>Elölnézet/);
  if(type==='carousel')assert.match(disabled,/data-carousel-pill-index="1"/,'turning off modal zoom cannot disable slide selection');
  for(const patch of [{lightboxMode:'anything'},{lightboxMode:'<svg>'},{lightboxMode:{}},{lightboxWrap:'false'}])assert.throws(()=>normalizeElementContent(node,patch));
 }
});

test('gallery and lightbox authoring is undoable, round-trips and validates without mutating locked or invalid nodes',()=>{
 const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'gallery',parentId:activePage(state).rootId,authored:true}});
 const id=state.selection.primaryId,read=()=>activePage(state).nodes[id];
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{items:carousel.props.items}}});
 const before=structuredClone(read().props);
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{columnsTablet:'4',columnsMobile:'2',lightboxMode:'thumbnails',lightboxWrap:false}}});
 const after=structuredClone(read().props);
 assert.equal(after.columnsTablet,'4');assert.equal(after.columnsMobile,'2');assert.equal(after.lightboxMode,'thumbnails');assert.equal(after.lightboxWrap,false);
 assert.equal(JSON.parse(JSON.stringify(state.document)).pages[state.document.activePageId].nodes[id].props.lightboxWrap,false);
 validateElementContent(read());
 execute(state,{type:'history.undo'});assert.deepEqual(read().props,before);
 execute(state,{type:'history.redo'});assert.deepEqual(read().props,after);
 assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{columnsMobile:'20',lightboxMode:'disabled'}}}));
 assert.deepEqual(read().props,after);
 execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});
 assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{lightboxMode:'disabled'}}}),/locked/);
 assert.equal(read().props.lightboxMode,'thumbnails');
});

function lightboxHarness({wrap=false,mode='thumbnails',single=false,editor=false}={}){
 const doc={defaultView:null,activeElement:null};
 const makeElement=(tag,selectors=[])=>{
  const handlers=new Map();
  const element={tagName:tag.toUpperCase(),selectors,dataset:{},attrs:{},children:[],parentElement:null,disabled:false,
   matches:s=>selectors.includes(s),
   closest(s){return this.matches(s)?this:this.parentElement?.closest?.(s)??null},
   contains(el){return this===el||this.children.some(child=>child.contains(el))},
   append(...children){for(const child of children){child.remove?.();child.parentElement=this;this.children.push(child)}},
   remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null},
   setAttribute(key,value){this.attrs[key]=String(value)},getAttribute(key){return this.attrs[key]??null},removeAttribute(key){delete this.attrs[key]},
   querySelectorAll:()=>[],
   focus(){doc.activeElement=this},
   addEventListener(type,listener){if(!handlers.has(type))handlers.set(type,[]);handlers.get(type).push(listener)},
   dispatch(type,options={}){const event={target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true},stopPropagation(){},...options};for(const handler of handlers.get(type)||[])handler(event);if(type==='click')this.onclick?.(event);return event},
   getBoundingClientRect:()=>({left:0,right:88}),scrollBy(){},
   showModal(){this.open=true},close(){this.open=false;this.dispatch('close')},
   get isConnected(){return doc.body?.contains(this)===true}
  };
  return element;
 };
 doc.createElement=tag=>makeElement(tag);
 doc.body=makeElement('body');doc.documentElement=doc.body;
 const root=makeElement('section',editor?['.node-content']:[]);root.ownerDocument=doc;doc.body.append(root);
 const makeGallery=(name,sources)=>{
  const gallery=makeElement('div',['.creator-gallery,.creator-carousel','.creator-gallery']);
  gallery.dataset.lightboxMode=mode;if(!wrap)gallery.dataset.lightboxNoWrap='1';
  const buttons=sources.map((src,i)=>{
   const figure=makeElement('figure',['figure']);const button=makeElement('button',['.creator-image-zoom[data-lightbox-src]','.creator-image-zoom','[data-lightbox-src]']);
   button.dataset.lightboxSrc=src;button.dataset.lightboxAlt=name+' '+i;button.dataset.lightboxCaption='<b>'+name+' '+i+'</b>';
   figure.append(button);gallery.append(figure);return button;
  });
  gallery.querySelectorAll=selector=>selector===':scope > figure > .creator-image-zoom[data-lightbox-src]'?buttons:[];
  root.append(gallery);return {gallery,buttons};
 };
 const a=makeGallery('Első',single?['/first.webp']:['/first.webp','/second.webp','/api/admin/media?id=private','/third.webp']);
 const b=makeGallery('Második',['/foreign.webp','/foreign2.webp']);
 initContentInteractions(root);
 const open=(target)=>{target.focus();root.dispatch('click',{target});return doc.body.children.find(el=>el.tagName==='DIALOG')};
 const read=dialog=>({dialog,img:dialog.children.find(el=>el.tagName==='IMG'),caption:dialog.children.find(el=>el.className==='creator-lightbox-caption'),
  nav:dialog.children.find(el=>el.className==='creator-lightbox-nav'),thumbs:dialog.children.find(el=>el.className==='creator-lightbox-thumbnails')?.children??[]});
 return {doc,root,a,b,open,read};
}

test('lightbox native thumbnail controller stays gallery-scoped, bounded and accessible without private public sources',()=>{
 const h=lightboxHarness(),d=h.open(h.a.buttons[0]),r=h.read(d),[prev,count,next]=r.nav.children;
 assert.equal(r.thumbs.length,3,'invalid private source omitted; other galleries never leak into this dialog');
 assert.deepEqual(r.thumbs.map(button=>button.children[0].src),['/first.webp','/second.webp','/third.webp']);
 assert.equal(r.img.src,'/first.webp');assert.equal(r.caption.textContent,'<b>Első 0</b>','caption remains literal text');
 assert.equal(count.textContent,'1 / 3');assert.equal(prev.getAttribute('aria-disabled'),'true');assert.equal(next.getAttribute('aria-disabled'),'false');
 prev.dispatch('click');assert.equal(count.textContent,'1 / 3','bounded backward click cannot wrap');
 r.thumbs[2].dispatch('click');assert.equal(r.img.src,'/third.webp');assert.equal(next.getAttribute('aria-disabled'),'true');
 assert.deepEqual(r.thumbs.map(button=>button.getAttribute('aria-current')),['false','false','true']);
 assert.deepEqual(r.thumbs.map(button=>button.tabIndex),[-1,-1,0]);
 d.dispatch('keydown',{target:r.thumbs[2],key:'ArrowRight'});assert.equal(count.textContent,'3 / 3');
 assert.equal(d.dispatch('keydown',{target:r.thumbs[2],key:'Home'}).defaultPrevented,true);
 assert.equal(h.doc.activeElement,r.thumbs[0]);assert.equal(count.textContent,'1 / 3');
 assert.equal(d.dispatch('keydown',{target:r.thumbs[0],key:'ArrowRight',ctrlKey:true}).defaultPrevented,false);
 assert.equal(count.textContent,'1 / 3');
 d.dispatch('keydown',{target:r.thumbs[0],key:'ArrowRight'});assert.equal(h.doc.activeElement,r.thumbs[1]);assert.equal(count.textContent,'2 / 3');
 d.close();assert.equal(h.doc.activeElement,h.a.buttons[0]);assert.equal(d.isConnected,false);
 const second=h.read(h.open(h.b.buttons[1]));assert.equal(second.img.src,'/foreign2.webp');assert.equal(second.thumbs.length,2);
 // A detached source may not continue to operate in the old dialog.
 h.b.gallery.remove();second.nav.children[0].dispatch('click');assert.equal(second.dialog.isConnected,false);
});

test('legacy modal wrapping and single-image keyboard behavior are unchanged; editor can preview its private source',()=>{
 const h=lightboxHarness({mode:'arrows',wrap:true}),r=h.read(h.open(h.a.buttons[0]));
 assert.equal(r.thumbs.length,0);r.nav.children[0].dispatch('click');assert.equal(r.img.src,'/third.webp');
 r.dialog.close();
 const single=lightboxHarness({single:true}),one=single.read(single.open(single.a.buttons[0]));
 assert.equal(one.nav.hidden,true);assert.equal(one.thumbs.length,0);
 assert.equal(one.dialog.dispatch('keydown',{key:'ArrowRight'}).defaultPrevented,false);
 one.dialog.close();
 const editor=lightboxHarness({editor:true}),own=editor.read(editor.open(editor.a.buttons[2]));
 assert.equal(own.img.src,'/api/admin/media?id=private');assert.equal(own.thumbs.length,4);
 own.dialog.close();
});

function canvasDisclosure(titles,{defaults=null,open=[],exclusive=true,openFirst=true}={}){
 const details=titles.map((title,index)=>({open:open.includes(index),hasAttribute:key=>key==='name'&&exclusive,
  querySelector(selector){return selector==='summary'?{textContent:title}:selector===':scope > div'?{textContent:'Body: '+title}:null}}));
 const group={getAttribute:key=>key==='data-disclosure-defaults'?defaults:null};
 const host={contains:()=>false,querySelector:selector=>selector==='.creator-accordion'?group:null,querySelectorAll:selector=>selector==='.creator-accordion > details'?details:[]};
 const node={dataset:{nodeId:'disclosure-node',contentType:'accordion',detailsBehavior:`${exclusive?'exclusive':'multiple'}:${openFirst?'open':'closed'}`},querySelector:selector=>selector===':scope > .creator-content-host'?host:null};
 return {root:{querySelectorAll:selector=>selector==='.node[data-node-id]'?[node]:[]},details};
}

test('canvas disclosure reconciliation preserves transient interaction until authored per-row defaults actually change',()=>{
 const previous=globalThis.document;globalThis.document={activeElement:null};
 try{
  const old=canvasDisclosure(['One','Two','Three'],{defaults:'010',open:[0]});
  const snapshot=captureCanvasInteractionState(old.root);
  assert.equal(snapshot[0].detailsDefaults,'010');
  const unchanged=canvasDisclosure(['One','Two','Three'],{defaults:'010',open:[1],openFirst:false});
  restoreCanvasInteractionState(unchanged.root,snapshot);
  assert.deepEqual(unchanged.details.map(el=>el.open),[true,false,false],'ignored fallback option change does not wipe custom preview state');
  const changed=canvasDisclosure(['One','Two','Three'],{defaults:'001',open:[2]});
  restoreCanvasInteractionState(changed.root,snapshot);
  assert.deepEqual(changed.details.map(el=>el.open),[false,false,true],'changing custom defaults replaces transient visitor state');
  const reordered=canvasDisclosure(['One','Three','Two'],{defaults:'010',open:[1]});
  restoreCanvasInteractionState(reordered.root,snapshot);
  assert.deepEqual(reordered.details.map(el=>el.open),[false,true,false],'same bitset selecting a different reordered row uses the new authorial starting state');
  const fallback=canvasDisclosure(['One','Two','Three'],{defaults:null,open:[0]});
  restoreCanvasInteractionState(fallback.root,snapshot);
  assert.deepEqual(fallback.details.map(el=>el.open),[true,false,false],'switching mode uses native first-open fallback');
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
