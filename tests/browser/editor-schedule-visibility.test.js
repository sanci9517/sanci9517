import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage,createNode} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';
import {normalizeScheduleConfig} from '../../public/editor-v2/core/schedule-schema.js';

test('hidden or hidden-parent schedules never fetch or break the public mobile page; wider breakpoints still fetch',async t=>{
  const model=createEditorState(createDocument());
  const rootId=activePage(model).rootId,pageId=model.document.activePageId;
  execute(model,{type:'element.add',payload:{type:'text',parentId:rootId,props:{text:'Minden nézetben látható'}}});
  const textId=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'schedule',parentId:rootId}});
  const visibleScheduleId=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'schedule',parentId:rootId}});
  const directHiddenId=model.selection.primaryId;
  execute(model,{type:'schedule.config.set',payload:{nodeId:directHiddenId,patch:{mode:'next'}}});
  execute(model,{type:'element.visibility.set',payload:{nodeId:directHiddenId,device:'mobile',visible:false}});
  execute(model,{type:'element.add',payload:{type:'container',parentId:rootId}});
  const parentId=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'schedule',parentId}});
  const nestedHiddenId=model.selection.primaryId;
  execute(model,{type:'schedule.config.set',payload:{nodeId:nestedHiddenId,patch:{mode:'all'}}});
  execute(model,{type:'element.visibility.set',payload:{nodeId:parentId,device:'mobile',visible:false}});
  const published=structuredClone(model.document),requests=[],errorModes=new Set(['next','all']);
  let feedRevision=1;
  const publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,title:'Működő oldal',description:'',slug:'test',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/schedule'){
      const mode=url.searchParams.get('mode');
      requests.push(mode);
      if(errorModes.has(mode))return json({ok:false,error:{message:'A rejtett adásrend forrása nem érhető el'}},503);
      return json({ok:true,data:[{id:mode,title:'Stream '+mode+' #'+feedRevision,platform:'Twitch',startsAt:'2030-10-21T16:00:00Z',status:'scheduled'}]});
    }
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
    const filepath=resolve(publicDir,'.'+(url.pathname==='/p/test'?'/visual-page.html':url.pathname));
    if(!filepath.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(filepath)]||'application/octet-stream');res.end(await readFile(filepath))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const url='http://127.0.0.1:'+server.address().port+'/p/test',errors=[];
  const open=async width=>{
    const page=await browser.newPage({viewport:{width,height:850}});
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    await page.locator(`[data-node-id="${textId}"]`).waitFor();
    assert.equal(await page.locator('#page-title').textContent(),'Működő oldal');
    return page;
  };
  // Both hidden schedules deliberately return HTTP 503. A mobile page still
  // loads its actual visible data without requesting either hidden source.
  const mobile=await open(390);
  assert.deepEqual(requests,['upcoming'],'mobile must not call any hidden schedule endpoint');
  assert.equal(await mobile.locator(`[data-node-id="${visibleScheduleId}"]`).count(),1);
  assert.equal(await mobile.locator(`[data-node-id="${directHiddenId}"]`).count(),0);
  assert.equal(await mobile.locator(`[data-node-id="${parentId}"]`).count(),0);
  assert.equal(await mobile.locator(`[data-node-id="${nestedHiddenId}"]`).count(),0);
  assert.match(await mobile.locator('.visual-schedule-title').textContent(),/Stream upcoming/);
  await mobile.close();

  // An embedded Preview must obey the same device and data-fetch contract.
  requests.length=0;
  const preview=await browser.newPage({viewport:{width:1200,height:850}});
  await preview.goto(url+'?preview=1&device=mobile');
  const inner=preview.locator('iframe.preview-viewport').contentFrame();
  await inner.locator(`[data-node-id="${textId}"]`).waitFor();
  assert.deepEqual(requests,['upcoming'],'mobile preview fetches only visible schedule');
  assert.equal(await inner.locator(`[data-node-id="${directHiddenId}"]`).count(),0);
  await preview.close();

  // A *visible* failing data-driven block is a local error, never a page 404.
  // Healthy schedule and unrelated content must survive the two 503 responses.
  requests.length=0;
  const degraded=await open(768);
  assert.deepEqual(requests,['upcoming','next','all'],'tablet requests all three visible sources');
  assert.equal(await degraded.locator('.visual-schedule-error[role="status"]').count(),2,'failed schedules have accessible local fallbacks');
  assert.equal(await degraded.locator('.visual-schedule-title').count(),1,'healthy sibling schedule still renders');
  assert.equal(await degraded.locator(`[data-node-id="${directHiddenId}"] .visual-schedule-error`).count(),1);
  assert.equal(await degraded.locator(`[data-node-id="${nestedHiddenId}"] .visual-schedule-error`).count(),1);
  assert.match(await degraded.locator(`[data-node-id="${textId}"]`).textContent(),/Minden nézetben látható/);
  assert.equal(await degraded.locator('.content-error').count(),0,'a schedule 503 is never displayed as a missing page');
  assert.equal(await degraded.locator('#page-title').textContent(),'Működő oldal');

  // Failed queries must be retried after recovery, not cached as empty data.
  errorModes.clear();requests.length=0;
  await degraded.reload();
  await degraded.locator('.visual-schedule-title').last().waitFor();
  assert.deepEqual(requests,['upcoming','next','all'],'the recovered page retries all schedule configurations');
  assert.equal(await degraded.locator('.visual-schedule-error').count(),0);
  assert.equal(await degraded.locator('.visual-schedule-title').count(),3);
  await degraded.close();

  // Wider devices must not lose data or visibility after a mobile hide.
  requests.length=0;
  for(const width of [768,1440]){
    const page=await open(width);
    assert.equal(await page.locator(`[data-node-id="${directHiddenId}"]`).count(),1);
    assert.equal(await page.locator(`[data-node-id="${parentId}"]`).count(),1);
    assert.equal(await page.locator(`[data-node-id="${nestedHiddenId}"]`).count(),1);
    assert.deepEqual(requests.slice(-3).sort(),['all','next','upcoming'],width+' loads all visible schedules');
    await page.close();
  }
  // The browser tab stays open. Changes to the public schedule must be
  // visible after a breakpoint-triggered Page Model reload, not stuck in a
  // process-global cache from its initial view. No whole-page reload occurs.
  requests.length=0;
  const responsive=await open(768);
  assert.equal(await responsive.locator(`[data-node-id="${visibleScheduleId}"] .visual-schedule-title`).textContent(),'Stream upcoming #1');
  assert.deepEqual(requests,['upcoming','next','all']);
  feedRevision=2;
  await responsive.setViewportSize({width:390,height:850});
  await responsive.locator(`[data-node-id="${visibleScheduleId}"] .visual-schedule-title`).filter({hasText:'Stream upcoming #2'}).waitFor();
  assert.deepEqual(requests,['upcoming','next','all','upcoming'],'mobile responsive reload refetches the latest visible schedule only');
  assert.equal(await responsive.locator(`[data-node-id="${directHiddenId}"]`).count(),0,'mobile hide survives a fresh schedule reload');
  feedRevision=3;
  await responsive.setViewportSize({width:768,height:850});
  await responsive.locator(`[data-node-id="${directHiddenId}"] .visual-schedule-title`).filter({hasText:'Stream next #3'}).waitFor();
  assert.deepEqual(requests.slice(-3),['upcoming','next','all'],'tablet refetches all visible streams for the new feed revision');
  assert.equal(await responsive.locator(`[data-node-id="${nestedHiddenId}"] .visual-schedule-title`).textContent(),'Stream all #3');
  assert.equal(await responsive.locator('.visual-schedule-error').count(),0,'healthy refresh never shows stale errors');
  await responsive.close();
  assert.deepEqual(errors,[]);
});

const publicDir=resolve(import.meta.dirname,'../../public');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};
const week='2026-03-23',next='2026-03-30';
const cfg=normalizeScheduleConfig({mode:'week',limit:50,statuses:['scheduled','completed','cancelled'],weekView:'list',allowWeekViewToggle:true,showCalendarExport:true,showNotes:true,showStatus:true,showEndTime:true});
const event={id:'fixture-event',title:'Következő adás',startsAt:'2026-03-29T03:30',endsAt:'2026-03-29T04:30',status:'scheduled',platform:'Twitch',notes:'Forrásból jövő jegyzet',url:'https://www.twitch.tv/sanci9517'};

test('weekly editor settings control public initial view, no-read toggle, accessible navigation and actual local ICS files',async t=>{
 const page=createPage({id:'schedule-parity',name:'Schedule fixture',slug:'schedule-parity'}),root=page.nodes[page.rootId];
 const calendar=createNode('schedule',{parentId:root.id,props:{schedule:cfg}});page.nodes[calendar.id]=calendar;root.children.push(calendar.id);
 calendar.metadata={...calendar.metadata,stateVersion:1};calendar.states={loading:{desktop:{backgroundColor:'#112233'}},ready:{desktop:{backgroundColor:'#225588'}},empty:{desktop:{backgroundColor:'#775533'}},unavailable:{desktop:{backgroundColor:'#883322'}}};
 const doc=createDocument(page,{modern:true});doc.siteId='fixture-site';
 const reads=[],pageReads=[],writes=[],errors=[];let unavailable=false,nextTitle='Következő heti adás';
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1'),json=(data,status=200)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data));
  if(url.pathname.startsWith('/api/')){
   if(req.method!=='GET'){writes.push(req.method);return json({ok:false},405)}
   if(url.pathname==='/api/public/pages'){pageReads.push(url.search);return json({ok:true,data:{id:page.id,slug:page.slug,title:page.name,content:doc.pages[page.id]}})}
   if(url.pathname==='/api/public/schedule'){
    const selected=url.searchParams.get('weekStart');reads.push({selected,cookie:req.headers.cookie});if(selected===next)await new Promise(resolve=>setTimeout(resolve,300));
    if(unavailable&&selected===next)return json({ok:false},503);
    const rows=selected===week?[event,{...event,id:'cancelled',title:'Elmaradt adás',status:'cancelled'},{...event,id:'completed',title:'Lezajlott adás',status:'completed',startsAt:'2026-03-25T18:00',endsAt:null}]:selected===next?[{...event,id:'next-event',title:nextTitle,startsAt:'2026-03-31T18:30',endsAt:null}]:[];
    return json({ok:true,data:rows});
   }
   return json({ok:true,data:{items:[],tokens:{},siteName:'Fixture'}});
  }
  const name=url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+name);
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{const source=await readFile(file);res.writeHead(200,{'Content-Type':MIME[extname(file)]||'application/octet-stream'}).end(name==='/visual-page.html'?source.toString().replace('__SANCI_SHELL__','0'):source)}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;t.after(async()=>{await browser?.close();await new Promise(done=>{server.close(done);server.closeAllConnections()})});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port,context=await browser.newContext({viewport:{width:1366,height:900},timezoneId:'America/New_York',acceptDownloads:true});
 await context.addCookies([{name:'private-cookie',value:'secret',url:base}]);
 await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const visitor=await context.newPage();visitor.on('pageerror',error=>errors.push(error.message));visitor.setDefaultTimeout(15000);await visitor.clock.setFixedTime(new Date('2026-03-26T12:00:00Z'));
 await visitor.goto(base+'/p/schedule-parity');
 const board=visitor.locator(`[data-schedule-week-node="${calendar.id}"]`),calendarView=board.locator('.sanci-week-calendar');await calendarView.waitFor();
 assert.equal(await calendarView.getAttribute('data-schedule-display-view'),'list');assert.equal(await board.getByRole('button',{name:'Lista'}).getAttribute('aria-pressed'),'true');assert.equal(await board.locator('.sanci-week-list').count(),1);assert.equal(reads.length,1);assert.equal(reads[0].cookie,undefined);
 const eventCard=board.locator('.sanci-week-event').filter({hasText:'Következő adás'});assert.match(await eventCard.locator('.sanci-week-event-time').textContent(),/03:30 – 04:30/);assert.equal(await board.locator('[data-schedule-event-export]').count(),1);
 await board.getByRole('button',{name:'Naptár',exact:true}).click();assert.equal(await calendarView.getAttribute('data-schedule-display-view'),'week');assert.equal(await board.locator('.sanci-week-day').count(),7);assert.equal(reads.length,1);assert.equal(pageReads.length,1);assert.equal(await board.getByRole('button',{name:'Naptár',exact:true}).evaluate(el=>el===document.activeElement),true);
 await board.getByRole('button',{name:'Lista',exact:true}).click();
 const download=async(button)=>{const [file]=await Promise.all([visitor.waitForEvent('download'),button.click()]);const content=await readFile(await file.path(),'utf8');return{filename:file.suggestedFilename(),content}};
 const one=await download(board.locator('[data-schedule-event-export]'));assert.match(one.filename,/\.ics$/);assert.match(one.content,/DTSTART:20260329T013000Z\r\n/);assert.match(one.content,/DTEND:20260329T023000Z\r\n/);assert.match(one.content,/SUMMARY:Következő adás\r\n/);assert.doesNotMatch(one.content,/Elmaradt|Lezajlott/);
 const weekly=await download(board.locator('[data-schedule-week-export]'));assert.equal(weekly.filename,'sanci-adasrend-2026-03-23.ics');assert.equal(weekly.content.split('\r\n').filter(line=>line==='BEGIN:VEVENT').length,1);assert.equal(reads.length,1);assert.equal(pageReads.length,1);assert.deepEqual(writes,[]);
 unavailable=true;await board.getByRole('button',{name:'Következő hét'}).click();await board.locator('xpath=self::*[@data-creator-schedule-state="loading"]').waitFor();assert.equal(await board.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(17, 34, 51)');await board.locator('[data-schedule-week-state="unavailable"]').waitFor();assert.equal(await board.getAttribute('data-creator-schedule-state'),'unavailable');assert.equal(await board.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(136, 51, 34)');assert.equal(await board.locator('[data-schedule-event-export],[data-schedule-week-export]').count(),0);assert.equal(await board.locator('.visual-schedule-error').count(),1);assert.equal(await calendarView.getAttribute('data-schedule-display-view'),'list');
 unavailable=false;await board.getByRole('button',{name:'Aktuális hét'}).click();await board.locator('[data-schedule-week-state="populated"]').waitFor();await board.getByRole('button',{name:'Következő hét'}).click();await board.getByText('Következő heti adás',{exact:true}).waitFor();assert.equal(await calendarView.getAttribute('data-schedule-display-view'),'list');assert.equal(pageReads.length,1);
 await board.getByRole('button',{name:'Naptár',exact:true}).click();assert.equal(await calendarView.getAttribute('data-schedule-display-view'),'week');
 nextTitle='Frissített következő heti adás';await visitor.setViewportSize({width:390,height:850});await board.getByText(nextTitle,{exact:true}).waitFor();
 assert.equal(await calendarView.getAttribute('data-schedule-display-view'),'week');assert.equal(await calendarView.getAttribute('data-schedule-week-start'),next);assert.equal(await board.getByRole('button',{name:'Naptár',exact:true}).getAttribute('aria-pressed'),'true');assert.ok(await visitor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.equal(await board.locator('[data-schedule-pick-day]').count(),0,'unconfigured calendar still shows the grid');
 doc.pages[page.id].nodes[calendar.id].props.schedule.weekDayLayout='day';
 await visitor.reload();
 await board.getByRole('button',{name:'Naptár',exact:true}).click();
 await board.locator('[data-schedule-pick-day="2026-03-29"]').waitFor();
 const beforePick=reads.length;
 assert.equal(await board.locator('[data-schedule-pick-day]').count(),7);
 const emptyDay=board.locator('[data-schedule-pick-day="2026-03-28"]');
 await emptyDay.click();assert.equal(await board.getAttribute('data-creator-schedule-state'),'ready','selected empty day is not an empty source week');
 assert.equal(await emptyDay.getAttribute('aria-pressed'),'true');
 assert.equal(await board.locator('.sanci-week-day').count(),1);
 assert.match(await board.locator('.sanci-week-picked').textContent(),/Erre a napra nincs meghirdetett adás/);
 await emptyDay.press('ArrowRight');
 const sunday=board.locator('[data-schedule-pick-day="2026-03-29"]');
 assert.equal(await sunday.getAttribute('aria-pressed'),'true');
 assert.equal(await sunday.evaluate(el=>el===document.activeElement),true);
 await board.locator('.sanci-week-picked').getByText('Következő adás',{exact:true}).waitFor();
 assert.equal(reads.length,beforePick,'selection stays within the retrieved week');
 assert.ok(await visitor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await board.getByRole('button',{name:'Lista',exact:true}).click();
 assert.equal(await board.locator('[data-schedule-pick-day]').count(),0);
 await board.getByRole('button',{name:'Naptár',exact:true}).click();
 assert.equal(await sunday.getAttribute('aria-pressed'),'true');
 await board.getByRole('button',{name:'Következő hét'}).click();await board.locator('.sanci-week-event-title').filter({hasText:nextTitle}).waitFor();await board.getByRole('button',{name:'Következő hét'}).click();await board.locator('xpath=self::*[@data-creator-schedule-state="empty"]').waitFor();assert.equal(await board.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(119, 85, 51)');
 assert.deepEqual(errors,[]);assert.ok(reads.every(read=>!read.cookie));assert.deepEqual(writes,[]);
});
