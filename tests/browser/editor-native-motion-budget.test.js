import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
const selected=process.env.MOTION_TEST_BROWSER||'chromium',engines={chromium,firefox,webkit};
assert.ok(Object.hasOwn(engines,selected),'unsupported motion test engine');
const publicDir=resolve(import.meta.dirname,'../../public');
test('native published motion shares a bounded document lease across independent roots, clicks and scroll',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}section>div{height:20px}#gap{height:1100px}#target{height:120px}#tail{height:900px}</style><section id="one"></section><section id="two"></section><section id="decorations"><div class="visual-editor-node" data-node-id="word">Word</div><div class="visual-editor-node" data-node-id="outline"></div></section><div id="gap"></div><section id="three"><div id="target" class="visual-editor-node" data-node-id="target">scroll target</div></section><div id="tail"></div><script type="module" src="/boot.js"></script>';
 const bootstrap=`
 import {mountPublishedMotionKeyframes,defaultMotionKeyframes,defaultClickMotionKeyframes,MOTION_RUNTIME_BUDGET} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 import {mountPublishedTextReveal} from '/editor-v2/core/text-reveal.js?v=20261222-res013-font-registry-v2&yts=L';
 import {mountPublishedSvgDraw} from '/editor-v2/core/svg-line-draw.js?v=20261222-res013-font-registry-v2&yts=L';
 import {renderOutlineIcon} from '/editor-v2/core/outline-icon.js?v=20261222-res013-font-registry-v2&yts=L';
 const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();return result};
 const releases=[],normal=defaultMotionKeyframes(),metadata=timeline=>({motionKeyframes:{version:1,desktop:timeline}});
 for(const id of ['one','two']){
  const root=document.getElementById(id),nodes={};for(let i=0;i<6;i++){const key=id+i,el=document.createElement('div');el.className='visual-editor-node';el.dataset.nodeId=key;el.textContent=key;root.appendChild(el);nodes[key]={type:'heading',metadata:metadata(normal)}}
  if(id==='two'){const el=document.createElement('button');el.className='visual-editor-node';el.dataset.nodeId='click';el.id='click';el.textContent='Click';el.addEventListener('click',()=>window.semanticClicks++);root.appendChild(el);nodes.click={type:'button',metadata:metadata(defaultClickMotionKeyframes())}}
  releases.push(mountPublishedMotionKeyframes(root,{nodes},'mobile'));
 }
 const scroll={...normal,trigger:'scroll-progress',scrollRange:{start:90,end:20}};
 releases.push(mountPublishedMotionKeyframes(document.getElementById('three'),{nodes:{target:{type:'heading',metadata:metadata(scroll)}}},'mobile'));
 const decor=document.getElementById('decorations');decor.querySelector('[data-node-id=outline]').innerHTML=renderOutlineIcon('star','2');
 const revealPage={nodes:{word:{type:'heading',props:{text:'Word'}},outline:{type:'icon',props:{icon:'star',iconVariant:'outline'}}}};
 const opts={resolveStyle:node=>({animationName:node.type==='heading'?'sanci-entry-word-reveal':'sanci-entry-svg-draw',animationDuration:'500ms'}),resolveTimeline:()=>null};
 window.mountDecor=()=>{const a=mountPublishedTextReveal(decor,revealPage,'mobile',opts),b=mountPublishedSvgDraw(decor,revealPage,'mobile',opts);window.unmountDecor=()=>{a();b()}};
 window.mountDecor();
 window.semanticClicks=0;window.release=i=>releases[i]();window.count=()=>document.getAnimations().length;window.limit=MOTION_RUNTIME_BUDGET.mobile;window.ready=true;
 `;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);
 if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:720,height:600},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 assert.equal(await page.evaluate(()=>window.limit),8);assert.equal(await page.evaluate(()=>window.count()),8);
 assert.equal(await page.locator('[data-node-id=word] [data-creator-text-reveal]').count(),0);
 assert.equal(await page.locator('[data-node-id=outline] path').evaluate(el=>el.getAnimations().length),0);
 assert.equal(await page.locator('[data-node-id="two5"]').evaluate(el=>({motion:el.getAnimations().length,opacity:getComputedStyle(el).opacity,text:el.textContent})).then(x=>JSON.stringify(x)),JSON.stringify({motion:0,opacity:'1',text:'two5'}));
 await page.locator('#click').click();assert.equal(await page.evaluate(()=>window.semanticClicks),1);assert.equal(await page.evaluate(()=>window.count()),8);assert.equal(await page.locator('#click').evaluate(el=>el.getAnimations().length),0);
 await page.evaluate(()=>{const el=document.getElementById('target');window.scrollTo(0,el.getBoundingClientRect().top+scrollY-300)});
 await page.waitForTimeout(100);assert.equal(await page.locator('#target').evaluate(el=>el.getAnimations().length),0);assert.equal(await page.evaluate(()=>window.count()),8);
 await page.evaluate(()=>window.release(0));
 await page.evaluate(()=>window.dispatchEvent(new Event('scroll')));
 await page.waitForFunction(()=>document.getElementById('target').getAnimations().length===1);assert.equal(await page.evaluate(()=>window.count()),3);
 await page.locator('#click').click();assert.equal(await page.evaluate(()=>window.semanticClicks),2);assert.equal(await page.locator('#click').evaluate(el=>el.getAnimations().length),1);assert.ok(await page.evaluate(()=>window.count())<=8);
 await page.evaluate(()=>{window.unmountDecor();window.mountDecor()});
 assert.equal(await page.locator('[data-node-id=word] [data-creator-text-reveal]').count(),1);
 assert.equal(await page.locator('[data-node-id=outline] path').evaluate(el=>el.getAnimations().length),1);
 assert.ok(await page.evaluate(()=>window.count())<=8);
 assert.ok(await page.evaluate(()=>window.count())>=2);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>window.count()===0);
 await page.evaluate(()=>{window.release(1);window.release(2);window.unmountDecor()});assert.deepEqual(errors,[]);
});

test('causal native chain requires admitted natural completion and never queues a saturated, hidden, detached or malformed successor',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>section>div{height:25px}#gap{height:1200px}</style><section id="fill"></section><div id="gap"></div><section id="chain"></section><script type="module" src="/boot.js"></script>';
 const bootstrap=`
 import {mountPublishedMotionKeyframes,defaultMotionKeyframes} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const fill=document.getElementById('fill'),chain=document.getElementById('chain'),native=Element.prototype.animate;
 window.log=[];Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();window.log.push(this.dataset.nodeId);return result};
 const node=(id,trigger='on-load')=>({id,type:'heading',metadata:{motionKeyframes:{version:1,desktop:{...defaultMotionKeyframes(),trigger}}}});
 function elements(root,ids){root.replaceChildren();for(const id of ids){const el=document.createElement('div');el.className='visual-editor-node';el.dataset.nodeId=id;el.textContent=id;root.append(el)}}
 let unfill=()=>{},unchain=()=>{};
 window.fill=()=>{unfill();let ids=Array.from({length:8},(_,i)=>'fill'+i);elements(fill,ids);unfill=mountPublishedMotionKeyframes(fill,{nodes:Object.fromEntries(ids.map(id=>[id,node(id)]))},'mobile');};
 window.clearFill=()=>unfill();
 window.mount=(mode='load')=>{unchain();window.log=[];elements(chain,['a','b','c']);const nodes=Object.fromEntries(['a','b','c'].map(id=>[id,node(id,mode==='view'&&id==='a'?'in-view':'on-load')]));if(mode==='hidden')chain.lastElementChild.hidden=true;if(mode==='css-hidden')chain.lastElementChild.style.visibility='hidden';let ids=mode==='invalid'?['a','missing']:['a','b','c'];unchain=mountPublishedMotionKeyframes(chain,{nodes,metadata:{motionChains:{version:1,mobile:ids}}},'mobile');};
 window.finish=id=>chain.querySelector('[data-node-id="'+id+'"]').getAnimations()[0].finish();
 window.cancel=id=>chain.querySelector('[data-node-id="'+id+'"]').getAnimations()[0].cancel();
 window.detachFinish=id=>{const el=chain.querySelector('[data-node-id="'+id+'"]'),animation=el.getAnimations()[0];el.remove();animation.finish();};
 window.ready=true;`;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:720,height:600},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 await page.evaluate(()=>{window.fill();window.mount();});assert.deepEqual(await page.evaluate(()=>window.log),[]);await page.evaluate(()=>window.clearFill());await page.waitForTimeout(100);assert.deepEqual(await page.evaluate(()=>window.log),[]);
 await page.evaluate(()=>window.mount('view'));assert.deepEqual(await page.evaluate(()=>window.log),[]);await page.locator('[data-node-id="a"]').scrollIntoViewIfNeeded();await page.waitForFunction(()=>window.log.length===1);await page.evaluate(()=>window.finish('a'));await page.waitForFunction(()=>window.log.length===2);await page.evaluate(()=>window.cancel('b'));await page.waitForTimeout(50);assert.deepEqual(await page.evaluate(()=>window.log),['a','b']);
 await page.evaluate(()=>window.mount('hidden'));await page.evaluate(()=>window.finish('a'));await page.waitForFunction(()=>window.log.length===2);await page.evaluate(()=>window.finish('b'));await page.waitForTimeout(50);assert.deepEqual(await page.evaluate(()=>window.log),['a','b']);
 await page.evaluate(()=>window.mount('css-hidden'));await page.evaluate(()=>window.finish('a'));await page.waitForFunction(()=>window.log.length===2);await page.evaluate(()=>window.finish('b'));await page.waitForTimeout(50);assert.deepEqual(await page.evaluate(()=>window.log),['a','b']);
 await page.evaluate(()=>{window.mount();window.detachFinish('a')});await page.waitForTimeout(50);assert.deepEqual(await page.evaluate(()=>window.log),['a']);
 await page.evaluate(()=>window.mount('invalid'));assert.deepEqual(await page.evaluate(()=>window.log),[]);assert.equal(await page.locator('#chain').innerText(),'a\nb\nc');
 assert.deepEqual(errors,[]);
});

test('native perspective tilt uses bounded WAAPI, preserves layout and falls back on size, focus and reduced motion',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}.visual-editor-node{width:300px;height:80px}#fixed{position:fixed;top:0;left:310px}#wide{width:1700px}#baseline{transform:rotateY(2deg)}#focus{height:80px}</style><section id="root"><div class="visual-editor-node" data-node-id="small">Readable</div><div class="visual-editor-node" data-node-id="wide" id="wide">Wide</div><div class="visual-editor-node" data-node-id="fixed" id="fixed">Fixed</div><div class="visual-editor-node" data-node-id="baseline" id="baseline">Baseline</div><div class="visual-editor-node" data-node-id="focus" id="focus" tabindex="0">Focusable</div></section><script type="module" src="/boot.js"></script>';
 const bootstrap=`import {mountPublishedMotionKeyframes,getMotionTimelinePreset} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();return result};
 const timeline=getMotionTimelinePreset('depth-tilt');const ids=['small','wide','fixed','baseline','focus'];const nodes=Object.fromEntries(ids.map(id=>[id,{id,type:'heading',metadata:{motionKeyframes:{version:1,desktop:timeline}}}]));window.before=Object.fromEntries(ids.map(id=>{const el=document.querySelector('[data-node-id='+id+']');return [id,[el.offsetWidth,el.offsetHeight,el.offsetTop]]}));window.cleanup=mountPublishedMotionKeyframes(document.getElementById('root'),{nodes},'desktop');window.ready=true;`;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'self';script-src 'self';style-src 'unsafe-inline'"}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:720,height:600},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 const small=page.locator('[data-node-id=small]');assert.equal(await small.evaluate(el=>el.getAnimations().length),1);
 for(const id of ['wide','fixed','baseline'])assert.equal(await page.locator('#'+id).evaluate(el=>el.getAnimations().length),0,id+' stays static');
 const actual=await small.evaluate(el=>{const animation=el.getAnimations()[0];animation.currentTime=animation.effect.getTiming().duration*.45;return {keyframes:animation.effect.getKeyframes().map(k=>k.transform),style:getComputedStyle(el).transform,layout:[el.offsetWidth,el.offsetHeight,el.offsetTop],before:window.before.small}});
 assert.ok(actual.keyframes.some(k=>k.includes('perspective(1400px)')&&k.includes('rotateY(10deg)')));assert.match(actual.style,/matrix3d/);assert.deepEqual(actual.layout,actual.before);assert.equal(await small.innerText(),'Readable');
 await page.locator('#focus').focus();await page.waitForFunction(()=>document.getElementById('focus').getAnimations().length===0);await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.getAnimations().length===0);assert.equal(await small.evaluate(el=>getComputedStyle(el).transform),'none');
 await page.evaluate(()=>window.cleanup());assert.deepEqual(errors,[]);
});

test('native hover feedback uses trusted fine mouse entry only and cancels without replay on leave, focus, resize and reduced motion',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}section{display:flex;gap:40px;padding:40px}.visual-editor-node{width:180px;height:90px}#fill{position:absolute;top:800px}#fill>div{height:20px}</style><section id="root"><div class="visual-editor-node" data-node-id="tilt" id="tilt">Readable <span>child</span></div><button class="visual-editor-node" data-node-id="button" id="button">Button</button><div class="visual-editor-node" data-node-id="hidden" style="visibility:hidden">Hidden</div></section><section id="fill"></section><script type="module" src="/boot.js"></script>';
 const bootstrap=`import {mountPublishedMotionKeyframes,defaultHoverMotionKeyframes,defaultMotionKeyframes} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const native=Element.prototype.animate;window.log=[];Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();window.log.push({id:this.dataset.nodeId,frames:result.effect.getKeyframes()});return result};
 const root=document.getElementById('root'),fill=document.getElementById('fill');const node=(id,type,tl)=>({id,type,metadata:{motionKeyframes:{version:1,desktop:tl}}});
 let cleanup=()=>{},clear=()=>{};window.mount=()=>{cleanup();window.log=[];cleanup=mountPublishedMotionKeyframes(root,{nodes:{tilt:node('tilt','heading',defaultHoverMotionKeyframes(true)),button:node('button','button',defaultHoverMotionKeyframes()),hidden:node('hidden','heading',defaultHoverMotionKeyframes())}},'mobile')};window.unmount=()=>cleanup();
 window.fill=()=>{clear();const nodes={};fill.replaceChildren();for(let i=0;i<8;i++){const id='fill'+i,el=document.createElement('div');el.className='visual-editor-node';el.dataset.nodeId=id;el.textContent=id;fill.append(el);nodes[id]=node(id,'heading',defaultMotionKeyframes())}clear=mountPublishedMotionKeyframes(fill,{nodes},'mobile');};window.clearFill=()=>clear();window.mount();window.ready=true;`;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:720,height:600},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 const tilt=page.locator('#tilt'),button=page.locator('#button');const count=el=>el.evaluate(n=>n.getAnimations().length);const outside=()=>page.mouse.move(10,10);const enter=()=>page.mouse.move(120,80);
 assert.equal(await page.evaluate(()=>matchMedia('(hover: hover) and (pointer: fine)').matches),true);assert.equal(await count(tilt),0);assert.equal(await tilt.getAttribute('tabindex'),null);
 await tilt.evaluate(el=>el.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse',buttons:0,bubbles:false})));assert.equal(await count(tilt),0);
 await page.evaluate(()=>window.fill());await enter();assert.equal(await count(tilt),0);await page.evaluate(()=>window.clearFill());assert.equal(await count(tilt),0,'saturated entry is never queued');await outside();await enter();await page.waitForFunction(()=>document.querySelector('#tilt').getAnimations().length===1);
 assert.ok((await page.evaluate(()=>window.log.filter(x=>x.id==='tilt')[0].frames)).some(k=>k.transform?.includes('rotateY(6deg)')));assert.equal(await tilt.innerText(),'Readable child');
 await outside();assert.equal(await count(tilt),0);await enter();assert.equal(await count(tilt),0,'cooldown after cancellation');await outside();await page.waitForTimeout(1550);await enter();await page.waitForFunction(()=>document.querySelector('#tilt').getAnimations().length===1);await page.setViewportSize({width:740,height:600});await page.waitForFunction(()=>document.querySelector('#tilt').getAnimations().length===0);
 await outside();await button.focus();await button.hover();assert.equal(await count(button),0,'focused native control remains still');await outside();await button.evaluate(el=>el.blur());await button.hover();await page.waitForFunction(()=>document.querySelector('#button').getAnimations().length===1);await button.focus();assert.equal(await count(button),0);
 await outside();await page.evaluate(()=>window.mount());await enter();await page.waitForFunction(()=>document.querySelector('#tilt').getAnimations().length===1);await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('#tilt').getAnimations().length===0);await outside();await enter();assert.equal(await count(tilt),0);await page.emulateMedia({reducedMotion:'no-preference'});assert.equal(await count(tilt),0,'preference recovery does not replay');await outside();await page.evaluate(()=>window.mount());
 for(let i=0;i<4;i++){await enter();await page.waitForFunction(()=>document.querySelector('#tilt').getAnimations().length===1);await outside();assert.equal(await count(tilt),0);await page.waitForTimeout(1550);}
 await enter();assert.equal(await count(tilt),0,'finite start budget');await outside();await page.evaluate(()=>window.mount());await enter();await page.waitForFunction(()=>document.querySelector('#tilt').getAnimations().length===1);await page.evaluate(()=>window.unmount());assert.equal(await count(tilt),0);await outside();await enter();assert.equal(await count(tilt),0);
 if(selected==='chromium'){const touch=await browser.newPage({viewport:{width:390,height:600},hasTouch:true,isMobile:true});await touch.goto('http://127.0.0.1:'+server.address().port);await touch.waitForFunction(()=>window.ready);assert.equal(await touch.evaluate(()=>matchMedia('(hover: hover) and (pointer: fine)').matches),false);await touch.tap('#tilt');assert.equal(await touch.locator('#tilt').evaluate(el=>el.getAnimations().length),0);await touch.close();}
 assert.deepEqual(errors,[]);
});

test('native decorative filter shares a small paint budget, retains authored geometry and cancels to static across roots',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}.visual-editor-node{display:block;width:90px;height:60px;background:#a00;margin:4px}#wide{width:600px}#area{width:410px;height:410px}#fixed{position:fixed;left:200px;top:10px}#baseline{filter:grayscale(.4)}</style><section id="one"></section><section id="two"></section><section id="manual"></section><script type="module" src="/boot.js"></script>';
 const bootstrap=`
 import {mountPublishedMotionKeyframes,playMotionKeyframes,getMotionTimelinePreset,MOTION_FILTER_BUDGET} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const blur=getMotionTimelinePreset('blur-reveal'),glow=getMotionTimelinePreset('glow-pulse'),native=Element.prototype.animate;
 Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();return result};
 const id=s=>document.getElementById(s),roots={one:id('one'),two:id('two'),manual:id('manual')},releases={};
 function add(root,name){const el=document.createElement('div');el.className='visual-editor-node';el.dataset.nodeId=el.id=name;el.setAttribute('role','img');el.setAttribute('aria-label',name);root.append(el);}
 for(const key of ['wide','area','fixed','baseline','focus','first'])add(roots.one,key);
 for(const key of ['second','blocked'])add(roots.two,key);
 for(const key of ['manual-a','manual-b'])add(roots.manual,key);
 id('focus').tabIndex=0;
 const build=(root,type='icon')=>({nodes:Object.fromEntries([...root.children].map(el=>[el.id,{id:el.id,type,metadata:{motionKeyframes:{version:1,desktop:el.id==='second'||el.id==='blocked'?glow:blur}}}]))});
 window.mount=(key,device='desktop')=>{releases[key]?.();releases[key]=mountPublishedMotionKeyframes(roots[key],build(roots[key]),device)};
 window.unmount=key=>releases[key]?.();window.manual=(key,device)=>playMotionKeyframes(id(key),glow,device);
 window.geometry=()=>Object.fromEntries([...document.querySelectorAll('.visual-editor-node')].map(e=>[e.id,[e.offsetWidth,e.offsetHeight,e.offsetTop]]));
 window.num=key=>id(key).getAnimations().length;window.filter=(key,time)=>{const el=id(key),a=el.getAnimations()[0];if(a)a.currentTime=time;return getComputedStyle(el).filter};
 window.before=window.geometry();id('focus').focus();window.mount('one');window.mount('two');window.ready=true;
 `;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:950,height:900},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 assert.deepEqual(await page.evaluate(()=>['wide','area','fixed','baseline','focus','first','second','blocked'].map(window.num)),[0,0,0,0,0,1,1,0]);
 assert.match(await page.evaluate(()=>window.filter('first',0)),/^blur\(3px\)$/);assert.match(await page.evaluate(()=>window.filter('second',300)),/drop-shadow/);assert.notEqual(await page.evaluate(()=>window.filter('second',300)),'none');
 assert.equal(await page.evaluate(()=>window.manual('manual-a','desktop')===null),true);assert.deepEqual(await page.evaluate(()=>window.geometry()),await page.evaluate(()=>window.before));
 await page.evaluate(()=>document.getElementById('first').getAnimations()[0].finish());await page.waitForFunction(()=>window.num('first')===0);
 assert.equal(await page.evaluate(()=>window.filter('first',0)),'none');assert.equal(await page.evaluate(()=>window.num('blocked')),0,'not queued after capacity returns');
 assert.equal(await page.evaluate(()=>{window.m=window.manual('manual-a','desktop');return !!window.m}),true);
 assert.equal(await page.evaluate(()=>{window.m.cancel();window.m=window.manual('manual-a','desktop');return !!window.m}),true,'immediate explicit restart releases cancelled lease');
 await page.evaluate(()=>{window.m.cancel();window.unmount('one');window.unmount('two');document.activeElement.blur();window.mount('two','mobile')});
 assert.deepEqual(await page.evaluate(()=>['second','blocked'].map(window.num)),[1,0]);assert.equal(await page.evaluate(()=>window.manual('manual-b','mobile')===null),true);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>window.num('second')===0);assert.equal(await page.evaluate(()=>window.manual('manual-b','mobile')===null),true);
 await page.emulateMedia({reducedMotion:'no-preference'});assert.equal(await page.evaluate(()=>window.num('second')),0);await page.evaluate(()=>window.mount('two','desktop'));assert.deepEqual(await page.evaluate(()=>['second','blocked'].map(window.num)),[1,1]);
 await page.evaluate(()=>{window.unmount('two');window.m=window.manual('manual-a','desktop');document.getElementById('manual-a').style.width='600px'});await page.waitForFunction(()=>window.num('manual-a')===0);
 await page.evaluate(()=>{document.getElementById('manual-a').style.width='90px';window.m=window.manual('manual-a','desktop')});assert.equal(await page.evaluate(()=>window.num('manual-a')),1);await page.setViewportSize({width:945,height:900});await page.waitForFunction(()=>window.num('manual-a')===0);
 assert.equal(await page.evaluate(()=>window.filter('second',0)),'none');assert.deepEqual(await page.evaluate(()=>window.geometry()),await page.evaluate(()=>window.before));assert.deepEqual(errors,[]);
});

test('native gradient drift moves one authored gradient, restores it, and shares the filter paint budget',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}.visual-editor-node{display:block;width:120px;height:40px;margin:4px;background:linear-gradient(90deg,red 0%,blue 100%);background-position:50% 100%}#mixed{background-image:linear-gradient(red,blue),linear-gradient(blue,red)}#sized{background-size:50% 100%}#wide{width:600px}#solid{background:#a00}#fixedbg{background-attachment:fixed}#icon{background:#a00}</style><section id="one"></section><section id="two"></section><script type="module" src="/boot.js"></script>';
 const bootstrap=`
 import {mountPublishedMotionKeyframes,playMotionKeyframes,getMotionTimelinePreset} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();return result};
 const id=s=>document.getElementById(s),roots={one:id('one'),two:id('two')},releases={};
 const x=getMotionTimelinePreset('gradient-drift'),y=structuredClone(x);y.decoration.axis='y';const blur=getMotionTimelinePreset('blur-reveal');
 const build=(root,keys)=>({nodes:Object.fromEntries(keys.map(key=>{const el=document.createElement('div');el.className='visual-editor-node';el.dataset.nodeId=el.id=key;root.append(el);const icon=key==='icon',legacy=key==='legacy';if(!icon)el.setAttribute('aria-hidden','true');return [key,{id:key,type:icon?'icon':'spacer',children:[],metadata:{...(!icon&&!legacy?{spacerVersion:1}:{}),motionKeyframes:{version:1,desktop:icon?blur:key==='vertical'?y:x}}}]}))});
 const pages={one:build(roots.one,['solid','mixed','sized','wide','fixedbg','legacy','first','icon']),two:build(roots.two,['vertical'])};
 window.mount=(key,device='desktop')=>{releases[key]?.();releases[key]=mountPublishedMotionKeyframes(roots[key],pages[key],device)};window.unmount=key=>releases[key]?.();
 window.manual=(key,device)=>playMotionKeyframes(id(key),key==='vertical'?y:x,device);window.num=key=>id(key).getAnimations().length;
 window.read=(key,time)=>{const el=id(key),a=el.getAnimations()[0];if(a&&time!==null)a.currentTime=time;const s=getComputedStyle(el);return [s.backgroundImage,s.backgroundSize,s.backgroundPosition,el.offsetWidth,el.offsetHeight,el.offsetTop]};
 window.before=window.read('first',null);window.mount('one');window.mount('two');window.ready=true;
 `;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:950,height:900},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[],requests=[];page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>requests.push(r.url()));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 assert.deepEqual(await page.evaluate(()=>['solid','mixed','sized','wide','fixedbg','legacy','first','icon','vertical'].map(window.num)),[0,0,0,0,0,0,1,1,0]);
 const before=await page.evaluate(()=>window.before),during=await page.evaluate(()=>window.read('first',350));assert.equal(during[0],before[0]);assert.equal(during[1],'130% 100%');assert.equal(during[2],'100% 100%');assert.deepEqual(during.slice(3),before.slice(3));
 assert.equal(await page.evaluate(()=>window.manual('vertical','desktop')===null),true);
 await page.evaluate(()=>document.getElementById('first').getAnimations()[0].finish());await page.waitForFunction(()=>window.num('first')===0);assert.deepEqual(await page.evaluate(()=>window.read('first',null)),before);assert.equal(await page.evaluate(()=>window.num('vertical')),0);
 await page.evaluate(()=>window.unmount('one'));await page.evaluate(()=>window.mount('two','mobile'));assert.equal(await page.evaluate(()=>window.num('vertical')),1);assert.deepEqual((await page.evaluate(()=>window.read('vertical',350))).slice(1,3),['100% 130%','50% 0%']);assert.equal(await page.evaluate(()=>window.manual('first','mobile')===null),true);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>window.num('vertical')===0);assert.equal(await page.evaluate(()=>window.manual('first','mobile')===null),true);await page.emulateMedia({reducedMotion:'no-preference'});assert.equal(await page.evaluate(()=>window.num('vertical')),0);
 await page.evaluate(()=>{window.g=window.manual('first','desktop');document.getElementById('first').style.width='600px'});await page.waitForFunction(()=>window.num('first')===0);await page.evaluate(()=>document.getElementById('first').style.width='120px');assert.deepEqual(await page.evaluate(()=>window.read('first',null)),before);assert.ok(requests.every(url=>url.startsWith('http://127.0.0.1:'+server.address().port+'/')));assert.deepEqual(errors,[]);
});

test('native color pulse blends an opaque authored background and shares the bounded paint slots',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}.visual-editor-node{display:block;width:120px;height:40px;margin:4px;background:rgb(0,0,100)}#transparent{background:rgba(0,0,100,.5)}#image{background:linear-gradient(red,blue)}#wide{width:600px}#opacity{opacity:.5}#filtered{filter:grayscale(.4)}#gradient{background:linear-gradient(red,blue)}#icon{background:#a00}</style><section id="one"></section><section id="two"></section><script type="module" src="/boot.js"></script>';
 const bootstrap=`
 import {mountPublishedMotionKeyframes,playMotionKeyframes,getMotionTimelinePreset} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();return result};
 const id=s=>document.getElementById(s),roots={one:id('one'),two:id('two')},releases={};
 const color=getMotionTimelinePreset('color-pulse');color.decoration.color='#c86400';const gradient=getMotionTimelinePreset('gradient-drift'),blur=getMotionTimelinePreset('blur-reveal');
 const build=(root,keys)=>({nodes:Object.fromEntries(keys.map(key=>{const el=document.createElement('div');el.className='visual-editor-node';el.dataset.nodeId=el.id=key;root.append(el);const icon=key==='icon',legacy=key==='legacy';if(!icon)el.setAttribute('aria-hidden','true');return [key,{id:key,type:icon?'icon':'spacer',children:[],metadata:{...(!icon&&!legacy?{spacerVersion:1}:{}),motionKeyframes:{version:1,desktop:icon?blur:key==='gradient'?gradient:color}}}]}))});
 const pages={one:build(roots.one,['transparent','image','wide','opacity','filtered','legacy','first','gradient']),two:build(roots.two,['icon','second'])};
 window.mount=(key,device='desktop')=>{releases[key]?.();releases[key]=mountPublishedMotionKeyframes(roots[key],pages[key],device)};window.unmount=key=>releases[key]?.();
 window.manual=(key,device)=>playMotionKeyframes(id(key),color,device);window.num=key=>id(key).getAnimations().length;
 window.read=(key,time)=>{const el=id(key),a=el.getAnimations()[0];if(a&&time!==null)a.currentTime=time;const s=getComputedStyle(el);return [s.backgroundColor,s.backgroundImage,el.offsetWidth,el.offsetHeight,el.offsetTop]};
 window.before=window.read('first',null);window.mount('one');window.mount('two');window.ready=true;
 `;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:950,height:900},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 assert.deepEqual(await page.evaluate(()=>['transparent','image','wide','opacity','filtered','legacy','first','gradient','icon','second'].map(window.num)),[0,0,0,0,0,0,1,1,0,0]);
 const before=await page.evaluate(()=>window.before),during=await page.evaluate(()=>window.read('first',350));assert.equal(during[0],'rgb(60, 30, 70)');assert.deepEqual(during.slice(1),before.slice(1));assert.equal(await page.evaluate(()=>window.manual('second','desktop')===null),true);
 await page.evaluate(()=>document.getElementById('first').getAnimations()[0].finish());await page.waitForFunction(()=>window.num('first')===0);assert.deepEqual(await page.evaluate(()=>window.read('first',null)),before);assert.equal(await page.evaluate(()=>window.num('second')),0);
 await page.evaluate(()=>window.unmount('one'));await page.evaluate(()=>window.mount('two','mobile'));assert.deepEqual(await page.evaluate(()=>['icon','second'].map(window.num)),[1,0]);assert.equal(await page.evaluate(()=>window.manual('first','mobile')===null),true);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>window.num('icon')===0);assert.equal(await page.evaluate(()=>window.manual('first','mobile')===null),true);await page.emulateMedia({reducedMotion:'no-preference'});assert.equal(await page.evaluate(()=>window.num('icon')),0);
 await page.evaluate(()=>{window.c=window.manual('first','desktop');document.getElementById('first').style.width='600px'});await page.waitForFunction(()=>window.num('first')===0);await page.evaluate(()=>document.getElementById('first').style.width='120px');assert.deepEqual(await page.evaluate(()=>window.read('first',null)),before);assert.deepEqual(errors,[]);
});

test('native animation pivot moves real geometry around a typed corner and restores the authored origin',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}.visual-editor-node{display:block;width:200px;height:80px;margin:12px;transform-origin:75% 25%}#wide{width:1700px}#fixed{position:fixed;left:300px}#transform{transform:rotate(3deg)}#individual{rotate:3deg}</style><section id="root"></section><script type="module" src="/boot.js"></script>';
 const bootstrap=`
 import {mountPublishedMotionKeyframes,playMotionKeyframes,getMotionTimelinePreset} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);result.pause();return result};
 const root=document.getElementById('root'),id=s=>document.getElementById(s),timeline=getMotionTimelinePreset('corner-pivot');
 const read=(key,time)=>{const el=id(key),a=el.getAnimations()[0];if(a&&time!==null)a.currentTime=time;const css=getComputedStyle(el),b=el.getBoundingClientRect();return {origin:css.transformOrigin,transform:css.transform,box:[b.left,b.top,b.width,b.height],layout:[el.offsetWidth,el.offsetHeight,el.offsetTop]};};
 const keys=['corner','opposite','wide','fixed','transform','individual','focus','wrong'];const nodes=Object.fromEntries(keys.map(key=>{const el=document.createElement('div');el.className='visual-editor-node';el.dataset.nodeId=el.id=key;el.textContent=key;if(key==='focus')el.tabIndex=0;root.append(el);return [key,{id:key,type:key==='wrong'?'button':'heading',metadata:{motionKeyframes:{version:1,desktop:key==='opposite'?{...timeline,origin:{x:100,y:100}}:timeline}}}]}));
 window.before=Object.fromEntries(keys.map(key=>[key,read(key,null)]));window.read=read;window.n=key=>id(key).getAnimations().length;window.manual=key=>playMotionKeyframes(id(key),timeline,'desktop');window.cleanup=mountPublishedMotionKeyframes(root,{nodes},'desktop');window.ready=true;
 `;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'self';script-src 'self';style-src 'unsafe-inline'"}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:950,height:900},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 assert.deepEqual(await page.evaluate(()=>['corner','opposite','wide','fixed','transform','individual','focus','wrong'].map(window.n)),[1,1,0,0,0,0,1,0]);
 const before=await page.evaluate(()=>window.before),peak=await page.evaluate(()=>[window.read('corner',350),window.read('opposite',350)]);
 assert.equal(peak[0].origin,'0px 0px');assert.equal(peak[1].origin,'200px 80px');
 assert.match(peak[0].transform,/matrix\(/);assert.deepEqual(peak[0].layout,before.corner.layout);assert.deepEqual(peak[1].layout,before.opposite.layout);
 assert.ok(Math.abs(peak[0].box[0]-before.corner.box[0])>5);assert.ok(Math.abs(peak[0].box[0]-before.corner.box[0]-(peak[1].box[0]-before.opposite.box[0]))>5);
 await page.evaluate(()=>document.getElementById('corner').getAnimations()[0].finish());await page.waitForFunction(()=>window.n('corner')===0);assert.deepEqual(await page.evaluate(()=>window.read('corner',null)),before.corner);
 await page.locator('#focus').focus();await page.waitForFunction(()=>window.n('focus')===0);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>window.n('opposite')===0);assert.deepEqual(await page.evaluate(()=>window.read('opposite',null)),before.opposite);assert.equal(await page.evaluate(()=>window.manual('corner')===null),true);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.evaluate(()=>{window.manual('corner');document.getElementById('corner').style.width='1700px'});await page.waitForFunction(()=>window.n('corner')===0);await page.evaluate(()=>{document.getElementById('corner').style.width='200px';window.cleanup()});assert.deepEqual(await page.evaluate(()=>window.read('corner',null)),before.corner);assert.deepEqual(errors,[]);
});

test('native horizontal progress follows a real local scrollbar, never document scrolling, and clears on focus, end and invalid contexts',async t=>{
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0}.rail{position:relative;display:flex;flex-flow:row nowrap;overflow-x:auto;width:400px;height:80px;margin:12px}.lead,.tail{flex:none;width:500px}.visual-editor-node{flex:none;width:120px;height:60px}#rtl{direction:rtl}#fixed{position:fixed;left:480px;top:0}#transformed{transform:translateX(1px)}#nooverflow{overflow-x:hidden}.bottom{height:1500px}</style><main id="root"></main><div class="bottom"></div><script type="module" src="/boot.js"></script>';
 const bootstrap=`
 import {mountPublishedMotionKeyframes,getMotionTimelinePreset} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
 const root=document.getElementById('root'),id=s=>document.getElementById(s),timeline=getMotionTimelinePreset('horizontal-drift');
 const keys=['valid','rtl','fixed','transformed','nooverflow','wrong'];const nodes=Object.fromEntries(keys.map(key=>{const rail=document.createElement('section');rail.className='rail';rail.id=key;rail.tabIndex=0;const lead=document.createElement('div'),target=document.createElement('div'),tail=document.createElement('div');lead.className='lead';tail.className='tail';target.className='visual-editor-node';target.dataset.nodeId=target.id=key+'-target';target.textContent=key;target.tabIndex=0;rail.append(lead,target,tail);root.append(rail);return [target.id,{id:target.id,type:key==='wrong'?'button':'heading',metadata:{motionKeyframes:{version:1,desktop:timeline,mobile:null}}}]}));
 window.n=key=>id(key+'-target').getAnimations().length;
 window.read=key=>{const el=id(key+'-target'),a=el.getAnimations()[0];return {time:a?.currentTime??null,opacity:getComputedStyle(el).opacity,layout:[el.offsetLeft,el.offsetWidth,el.offsetHeight],scroll:[id(key).scrollLeft,window.scrollY]};};
 window.scrollRail=(key,x)=>{id(key).scrollLeft=x};
 window.cleanup=mountPublishedMotionKeyframes(root,{nodes},'desktop');window.ready=true;
 `;
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')return res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'self';script-src 'self';style-src 'unsafe-inline'"}).end(fixture);if(path==='/boot.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bootstrap);if(!path.startsWith('/editor-v2/core/'))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(resolve(publicDir,'.'+path)))}catch{return res.writeHead(404).end()}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:950,height:900},reducedMotion:'no-preference'});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 const baseline=await page.evaluate(()=>window.read('valid'));assert.equal(baseline.time,null);
 await page.evaluate(()=>{for(const key of ['rtl','fixed','transformed','nooverflow','wrong'])window.scrollRail(key,key==='rtl'?-280:280);window.scrollRail('valid',280)});
 await page.waitForFunction(()=>window.n('valid')===1);const middle=await page.evaluate(()=>window.read('valid'));assert.ok(Math.abs(middle.time-450)<1);assert.deepEqual(middle.layout,baseline.layout);assert.deepEqual(middle.scroll,[280,0]);assert.deepEqual(await page.evaluate(()=>['rtl','fixed','transformed','nooverflow','wrong'].map(window.n)),[0,0,0,0,0]);
 await page.evaluate(()=>window.scrollRail('valid',420));await page.waitForFunction(()=>window.n('valid')===0);assert.equal((await page.evaluate(()=>window.read('valid'))).opacity,baseline.opacity);
 await page.evaluate(()=>window.scrollRail('valid',280));await page.waitForFunction(()=>window.n('valid')===1);await page.evaluate(()=>document.getElementById('valid-target').focus({preventScroll:true}));await page.waitForFunction(()=>window.n('valid')===0);
 await page.evaluate(()=>document.getElementById('valid-target').blur());await page.waitForFunction(()=>window.n('valid')===1);await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>window.n('valid')===0);await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>window.n('valid')===1);
 await page.evaluate(()=>window.scrollTo(0,1000));await page.waitForFunction(()=>window.n('valid')===0);await page.evaluate(()=>window.scrollTo(0,0));await page.waitForFunction(()=>window.n('valid')===1);
 await page.evaluate(()=>{document.getElementById('valid').style.width='300px'});await page.waitForFunction(()=>{const t=window.read('valid').time;return typeof t==='number'&&Math.abs(t-214.2857)<2});assert.equal(await page.evaluate(()=>window.scrollY),0);
 await page.evaluate(()=>window.cleanup());assert.equal(await page.evaluate(()=>window.n('valid')),0);assert.deepEqual(errors,[]);
});
