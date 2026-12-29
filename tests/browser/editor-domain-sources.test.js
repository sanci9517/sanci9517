import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js';
import {execute} from '../../public/editor-v2/core/commands.js';

test('schedule Canvas reads the true public source only on request, preserves draft, and shares public presentation',async t=>{
 const model=createEditorState(createDocument()),pageId=model.document.activePageId,rootId=activePage(model).rootId;
 model.document.siteId='fixture-site-schedule';
 execute(model,{type:'element.add',payload:{type:'schedule',parentId:rootId}});const scheduleId=model.selection.primaryId;
 execute(model,{type:'element.add',payload:{type:'text',parentId:scheduleId,props:{text:'QA nested layer'}}});const childId=model.selection.primaryId;
 execute(model,{type:'schedule.config.set',payload:{nodeId:scheduleId,patch:{showTime:true,showNotes:true,showStatus:true,showArtwork:true}}});
 execute(model,{type:'element.add',payload:{type:'schedule',parentId:rootId}});const secondId=model.selection.primaryId;
 execute(model,{type:'schedule.config.set',payload:{nodeId:secondId,patch:{showTitle:false,showArtwork:false,emptyText:'Más üres szöveg'}}});
 for(const [state,color] of [['loading','#112233'],['ready','#225588'],['empty','#775533'],['unavailable','#883322']])execute(model,{type:'states.set',payload:{nodeId:scheduleId,state,device:'desktop',patch:{backgroundColor:color}}});
 const document=structuredClone(model.document),reads=[],writes=[],errors=[],external=[];
 const asset='6b1c2e65-e46e-4764-b234-123456789abc',publicDir=resolve(import.meta.dirname,'../../public');
 let mode='ready',ownerRevision=1;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'schedule-fixture',title:'Schedule fixture',content:document,revision:1,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method!=='GET'){writes.push(req.method);return json({ok:false,error:{message:'Unexpected draft write'}},500);}
   return json({ok:true,data:{page:{id:pageId,document,publishedRevisionId:'published'},revisions:[{id:'revision-1',version:1}]}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'schedule-fixture',title:'Schedule fixture',content:document.pages[pageId]}});
  if(url.pathname==='/api/public/schedule'){
   reads.push({query:[...url.searchParams.entries()],cookie:req.headers.cookie});
   await new Promise(done=>setTimeout(done,150));
   if(mode==='error')return json({ok:false,error:{message:'private provider token should not appear'}},503);
   if(mode==='empty')return json({ok:true,data:[]});
   return json({ok:true,data:[{id:'owner-item',title:`Valódi adás #${ownerRevision}`,platform:'Twitch',startsAt:'2030-12-03T08:30:00Z',endsAt:'2030-12-03T10:00:00Z',status:'scheduled',notes:'Forrásból jövő jegyzet',url:'https://www.twitch.tv/sanci9517',imageAssetId:asset,access_token:'SECRET-token'}]});
  }
  if(url.pathname==='/media/'+asset){res.writeHead(200,{'content-type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');}
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:false,user:null}});
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Schedule fixture'}});
  const file=resolve(publicDir,'.'+(url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname));
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const base=`http://127.0.0.1:${server.address().port}`,context=await browser.newContext({viewport:{width:1366,height:900},timezoneId:'America/New_York'});
 await context.addCookies([{name:'private-cookie',value:'secret',url:base}]);
 await context.route('**/*',route=>{if(new URL(route.request().url()).origin===base)return route.continue();external.push(route.request().url());return route.fulfill({status:200,body:''});});
 const editor=await context.newPage();editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push('editor: '+error.message));
 await editor.goto(base+'/editor-v2/index.html');
 const preview=id=>editor.locator(`.node[data-node-id="${id}"] .schedule-preview`),first=preview(scheduleId),second=preview(secondId);
 await first.waitFor();assert.equal(reads.length,0);assert.equal(await first.getAttribute('data-schedule-preview-state'),'sample');assert.match(await first.textContent(),/nem valós adások/);assert.equal(await first.locator('.schedule-preview-card').count(),2);
 const mount=editor.locator(`.node[data-node-id="${scheduleId}"]`),bg=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);assert.equal(await first.getAttribute('data-creator-schedule-state'),null);
 const button=first.locator('.schedule-preview-source-refresh');await button.focus();await button.press('Enter');
 await first.locator('.schedule-preview-title').filter({hasText:'Valódi adás #1'}).waitFor();
 assert.equal(await first.getAttribute('data-schedule-preview-state'),'ready');assert.equal(await first.getAttribute('data-creator-schedule-state'),'ready');assert.equal(await bg(mount),'rgb(34, 85, 136)');assert.equal(reads.length,1);assert.equal(reads[0].cookie,undefined);assert.equal(await first.locator('a[href]').count(),0);
 assert.match(await first.locator('time').textContent(),/09:30/);assert.equal(await first.locator('.schedule-preview-artwork').getAttribute('src'),'/media/'+asset);
 assert.equal(await second.getAttribute('data-schedule-preview-state'),'sample');assert.doesNotMatch(await first.textContent(),/SECRET-token/);
 // The renderer intentionally tears down and recreates canvas DOM on selection
 // and responsive preview changes. An opted-in source remains scoped to its
 // slot and no new GET/POST is issued just because the canvas redraws.
 await editor.locator('.rail-btn[data-tab="layers"]').click();
 await editor.locator(`.layer-row[data-node-id="${scheduleId}"]`).click();
 await first.locator('.schedule-preview-title').filter({hasText:'Valódi adás #1'}).waitFor();assert.equal(reads.length,1);
 await editor.clock.install();await editor.clock.fastForward(61_000);
 await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
 await first.locator('.schedule-preview-title').filter({hasText:'Valódi adás #1'}).waitFor();assert.equal(reads.length,1);assert.equal(await first.getAttribute('data-schedule-preview-state'),'stale');assert.equal(await first.getAttribute('data-creator-schedule-state'),null);assert.match(await first.textContent(),/Korábban lekért adat/);
 await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
 // Owner updates are read explicitly; failures never regress to fake samples.
 ownerRevision=2;await button.click();await first.locator('.schedule-preview-title').filter({hasText:'Valódi adás #2'}).waitFor();
 mode='error';await button.click();await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${id}"] .schedule-preview`)?.dataset.schedulePreviewState==='error',scheduleId);
 assert.equal(await first.getAttribute('data-creator-schedule-state'),'unavailable');assert.equal(await bg(mount),'rgb(136, 51, 34)');assert.equal(await first.locator('.schedule-preview-card').count(),0);assert.doesNotMatch(await first.textContent(),/private provider token/);assert.match(await first.textContent(),/Nem jelenítünk meg helyette mintaadatot/);
 mode='empty';await button.click();await first.locator('.schedule-preview-empty').waitFor();assert.equal(await first.getAttribute('data-schedule-preview-state'),'empty');assert.equal(await bg(mount),'rgb(119, 85, 51)');
 mode='ready';await button.click();await first.locator('.schedule-preview-title').filter({hasText:'Valódi adás #2'}).waitFor();assert.deepEqual(writes,[]);
 const beforePublic=reads.length,viewer=await context.newPage();viewer.setDefaultTimeout(15000);viewer.on('pageerror',error=>errors.push('public: '+error.message));await viewer.goto(base+'/p/schedule-fixture');
 const publicFirst=viewer.locator(`.visual-schedule[data-node-id="${scheduleId}"]`),publicSecond=viewer.locator(`.visual-schedule[data-node-id="${secondId}"]`);
 await publicFirst.locator('.visual-schedule-title').filter({hasText:'Valódi adás #2'}).waitFor();assert.equal(reads.length,beforePublic+1,'two distinct display settings reuse one identical owner query');
 assert.equal(await publicFirst.locator('time').textContent(),await first.locator('time').textContent());assert.equal(await publicFirst.locator('.visual-schedule-artwork').getAttribute('src'),'/media/'+asset);
 assert.equal(await publicFirst.locator('[data-node-id="'+childId+'"]').count(),1,'schedule must render its nested layer');
 assert.equal(await publicFirst.getAttribute('data-creator-schedule-state'),'ready');assert.equal(await bg(publicFirst),'rgb(34, 85, 136)');
 assert.equal(await publicSecond.locator('.visual-schedule-title,.visual-schedule-artwork').count(),0);assert.equal(await publicFirst.locator('a').getAttribute('href'),'https://www.twitch.tv/sanci9517');
 mode='empty';await viewer.reload();await publicFirst.locator('.visual-schedule-empty').waitFor();assert.equal(await publicFirst.getAttribute('data-creator-schedule-state'),'empty');assert.equal(await bg(publicFirst),'rgb(119, 85, 51)');
 mode='error';await viewer.reload();await publicFirst.locator('.visual-schedule-error').waitFor();assert.equal(await publicFirst.getAttribute('data-creator-schedule-state'),'unavailable');assert.equal(await bg(publicFirst),'rgb(136, 51, 34)');
 mode='ready';
 await editor.locator('.node[data-node-id="'+scheduleId+'"]').evaluate(el=>el.click());
 if(await editor.locator("#rightDock").evaluate(el=>el.classList.contains("closed")))await editor.locator("#openInspector").click();
 await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
 const group=editor.locator(".schedule-inspector .inspector-group-title");if(await group.getAttribute("aria-expanded")==="false")await group.click();
 const inspector=editor.locator('.schedule-inspector [data-inspector-key="mode"] select');
 const beforeMode=reads.length;
 await inspector.selectOption('week');
 const dayLayout=editor.getByLabel('Napok megjelenítése a naptárban');
 assert.equal(await dayLayout.inputValue(),'auto');
 await dayLayout.selectOption('day');
 assert.equal(await first.locator('[data-schedule-pick-day]').count(),7);
 assert.equal(await first.locator('[data-schedule-pick-day]:enabled').count(),0);
 await dayLayout.selectOption('grid');
 assert.equal(await first.locator('[data-schedule-pick-day]').count(),0);
 assert.equal(await first.locator('.sanci-week-day').count(),7);
 assert.equal(reads.length,beforeMode);
 assert.deepEqual(writes,[]);
 assert.equal(reads.at(-1).cookie,undefined);assert.deepEqual(errors,[]);assert.ok(!external.some(url=>url.includes('twitch.tv')));
});

test('W15: authored upcoming schedule foreground and painted surfaces agree in Canvas and visitor at responsive widths',async t=>{
 const model=createEditorState(createDocument()),pageId=model.document.activePageId,root=activePage(model).nodes[activePage(model).rootId];
 execute(model,{type:'element.add',payload:{type:'schedule',parentId:root.id}});const id=model.selection.primaryId,node=activePage(model).nodes[id];
 const document=model.document,publicDir=resolve(import.meta.dirname,'../../public');let empty=false;const writes=[],errors=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data));};
  if(req.method!=='GET')writes.push(req.method);
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'w15-fixture',title:'W15',content:document,revision:1,isPublished:true}]});
  if(url.pathname==='/api/admin/editor')return json({ok:true,data:{page:{id:pageId,document,revision:1},revisions:[]}});
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'w15-fixture',title:'W15',content:document.pages[pageId]}});
  if(url.pathname==='/api/public/schedule')return json({ok:true,data:empty?[]:[{id:'sample-stream',title:'QA adás',platform:'Twitch',startsAt:'2030-12-03T08:30:00Z',status:'scheduled'}]});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'W15'}});
  const file=resolve(publicDir,'.'+(url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname));
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(done=>server.close(done))});
 const base='http://127.0.0.1:'+server.address().port,context=await browser.newContext({viewport:{width:1440,height:900}});
 await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.fulfill({status:200,body:''}));
 const editor=await context.newPage(),visitor=await context.newPage();for(const p of [editor,visitor])p.on('pageerror',e=>errors.push(e.message));
 const inspect=el=>{const style=getComputedStyle(el),colors=[];for(let p=el;p&&colors.length<20;p=p.parentElement){const s=getComputedStyle(p);if(s.backgroundImage.startsWith('linear-gradient')){const match=s.backgroundImage.match(/rgba?\([^)]+\)/);if(match){colors.push(match[0]);break}}colors.push(s.backgroundColor);if(s.backgroundColor.startsWith('rgb('))break}return {color:style.color,colors}};
 const effective=sample=>{let base=[255,255,255];for(const raw of sample.colors.slice().reverse()){const [r,g,b,a=1]=raw.match(/[\d.]+/g).map(Number);base=[r,g,b].map((v,i)=>v*a+base[i]*(1-a))}return base};
 const contrast=sample=>{const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(sample.color.match(/[\d.]+/g).map(Number)),b=lum(effective(sample));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 for(const variant of [{parent:'#ffd700',bg:'#0a0a0e',expected:'rgb(255, 215, 0)'},{parent:'#ffd700',expected:'rgb(255, 215, 0)'},{parent:'#ffd700',bg:'#0a0a0e',own:'#00ffcc',expected:'rgb(0, 255, 204)'},{parent:'#172033',bg:'#f8f9fb',expected:'rgb(23, 32, 51)'},{default:true}]){
  root.responsive.desktop=variant.default?{}:{backgroundColor:'#221218',color:variant.parent};root.metadata={editorRootVersion:1,...(variant.default?{}:{rootStyleVersion:1})};
  node.responsive.desktop=variant.default?{}:{...(variant.bg?{backgroundColor:variant.bg}:{}),...(variant.own?{color:variant.own}:{})};
  empty=false;await editor.goto(base+'/editor-v2/index.html');await visitor.goto(base+'/p/w15-fixture');
  const canvas=editor.locator(`.node[data-node-id="${id}"] .schedule-preview`),publicNode=visitor.locator(`.visual-schedule[data-node-id="${id}"]`);
  for(const [device,width] of [['desktop',1440],['tablet',800],['mobile',390]]){
   await editor.locator(`.canvas-device-btn[data-device="${device}"]`).click();await visitor.setViewportSize({width,height:900});
   // Measure a fresh direct visitor render at each breakpoint; the existing
   // schedule-visibility/fallback tests separately cover live resize races.
   await visitor.goto(base+'/p/w15-fixture');
   await publicNode.locator('.visual-schedule-title').waitFor();
   await visitor.waitForFunction(({id,width})=>innerWidth===width&&[...document.querySelectorAll('.visual-schedule')].some(el=>el.dataset.nodeId===id&&el.querySelector('.visual-schedule-title')&&getComputedStyle(el.querySelector('.visual-schedule-title')).color),{id,width});
   for(const [locator,label] of [[canvas.locator('.schedule-preview-title').first(),'Canvas title'],[canvas.locator('.schedule-preview-header strong'),'Canvas header'],[publicNode.locator('.visual-schedule-title'),'visitor title'],[publicNode.locator('.visual-schedule-header strong'),'visitor header']]){
    const sample=await locator.evaluate(inspect);if(variant.expected)assert.equal(sample.color,variant.expected,label+' '+device);assert.ok(contrast(sample)>=4.5,label+' '+device+' '+JSON.stringify(sample));
   }
  }
  if(!variant.bg)assert.notEqual(await publicNode.locator('.visual-schedule-card').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','unconfigured public card retains its branded/default painted surface');
  empty=true;await visitor.reload();const sample=await publicNode.locator('.visual-schedule-empty').evaluate(inspect);if(variant.expected)assert.equal(sample.color,variant.expected);assert.ok(contrast(sample)>=4.5);
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
});
