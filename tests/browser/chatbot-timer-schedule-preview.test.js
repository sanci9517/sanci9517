import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const {previewChatbotTimerSchedule}=await import('../../src/core/chatbot-timers.ts');
const base=new URL('../../public/',import.meta.url),now=Date.parse('2026-03-28T12:00:00Z');
const asset='assets/admin-chatbot-timer-preview.js';
const id='chatbot-timer-schedule-',timer=(id,value,schedule,timezone='Europe/Budapest')=>({id,revision:1,enabled:true,timezone,schedule,livePolicy:'live-only',rotation:{mode:'sequential',items:[{id:'one',kind:'text',value}]}});
const weekly={kind:'weekly',weekdays:[0,1,2,3,4,5,6],minuteOfDay:150};
function seed(siteId,calendarCount){
 const timers=[timer('shared','Privát '+siteId+' <img src=x onerror=alert(1)>',{kind:'interval',anchorAt:now,intervalSeconds:60}),...Array.from({length:calendarCount},(_,i)=>timer('calendar-'+i,siteId+' naptár '+i,weekly))];
 const result=compileDraft({...structuredClone(emptyDraft),timers},syntheticIdentity(siteId),1);assert.ok(result.ok,JSON.stringify(result));return result.draft;
}
async function mount(browser,siteId,tenant,calendarCount,options={}){
 const page=await browser.newPage({viewport:{width:390,height:900}}),origin='https://'+siteId+'.test',errors=[],requests=[],draft=options.draft??seed(siteId,calendarCount);let pending=null,denied=false,forged=false;
 page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(stamp=>{Date.now=()=>stamp;},now);
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(options.theme&&u.pathname==='/api/auth/session')return route.fulfill({json:{ok:true,data:{authenticated:true,user:{id:'fixture-'+siteId,role:'admin'}}}});
  if(options.theme&&u.pathname==='/api/admin/ui-preferences')return route.fulfill({json:{ok:true,data:{ownerUserId:'fixture-'+siteId,theme:options.theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1}}});
  if(options.theme&&u.pathname.startsWith('/api/')&&!['/api/admin/chatbot/status','/api/admin/chatbot/simulate'].includes(u.pathname)){if(route.request().method()!=='GET')requests.push(action);return route.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
  if(u.pathname.startsWith('/api/')){
   requests.push(action);
   if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   assert.equal(action,'simulate');assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();
   assert.deepEqual(Object.keys(body),['revision','draft','text','badges','liveStatus','timerPreviewPage']);assert.equal(body.revision,1);assert.equal(body.text,'!timerschedulepreview');assert.deepEqual(body.badges,[]);
   const compiled=compileDraft(body.draft,syntheticIdentity(siteId),2);assert.ok(compiled.ok,JSON.stringify(compiled));const result=previewChatbotTimerSchedule(compiled.draft.timers,now,body.liveStatus,body.timerPreviewPage);assert.ok(result.ok);
   if(pending){pending.started();await pending.released;pending=null;}
   if(denied)return route.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});
   if(forged){result.timers[0].occurrences[0].peerIds=['another-tenant'];result.timers[0].occurrences[0].nearby=1;}
   return route.fulfill({status:200,json:{ok:true,data:{ok:true,simulationOnly:true,timerSchedulePreview:result}}});
  }
  const name=u.pathname==='/admin/chatbot'?(tenant?'admin-tenant-chatbot.html':'admin-chatbot.html'):u.pathname.slice(1);
  const js=tenant?['admin-chatbot-timer-authoring.js',asset,'assets/admin-tenant-chatbot.js']:[asset,'admin-chatbot-timer-authoring.js','admin-chatbot.js','admin-chatbot-flow.js','admin-chatbot-controls.js','admin-chatbot-enhancements.js'];
  if(!options.theme&&name.endsWith('.js')&&!js.includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);if(options.theme){await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme&&document.querySelector('#adminThemeToggle')?.disabled===false,options.theme);await page.waitForLoadState('networkidle');}await page.locator('#bot-timers-tab').click();
 const run=page.locator('#'+id+'run'),results=page.locator('#'+id+'results'),status=page.locator('#'+id+'status');await run.waitFor({state:'visible'});
 const preview=async()=>{await run.click();await page.waitForFunction(()=>!document.getElementById('chatbot-timer-schedule-run').disabled);};
 return {page,run,results,status,preview,requests,draft,errors,deny:()=>{denied=true;},forge:()=>{forged=true;},defer(){let started,release;const sent=new Promise(r=>started=r),released=new Promise(r=>release=r);pending={started,released};return {sent,release};}};
}
test('first-site and secondary tenant mount actual explicit preview panel; independent draft/page/sample and stale/denied/forged clearing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,2),b=await mount(browser,'site-private-b',true,11);
 assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);
 const firstRow=a.page.locator('#timer-list [data-timer-id="shared"]');
 await firstRow.evaluate(el=>{el.querySelector('summary').click();const field=el.querySelector('[aria-label="Időzóna (IANA)"]');field.value='America/New_York';field.dispatchEvent(new Event('change'));});
 assert.equal(await firstRow.evaluate(el=>el.open),true,'rapid open and change must preserve expanded first-site timer');
 assert.equal(JSON.parse(await a.page.locator('#draft').inputValue()).timers[0].timezone,'America/New_York');
 const titleInput=firstRow.getByLabel('Pontos élő adáscím (opcionális)');await titleInput.fill(' A exact title 🎮 ');await titleInput.dispatchEvent('change');assert.equal(JSON.parse(await a.page.locator('#draft').inputValue()).timers[0].titleEquals,' A exact title 🎮 ');
 await b.page.locator('#tenant-timer-list article').first().getByRole('button',{name:'Szerkesztés',exact:true}).click();await b.page.locator('#tenant-timer-title-equals').fill(' B exact title 🎮 ');await b.page.locator('#tenant-add-timer').click();assert.equal(JSON.parse(await b.page.locator('#draft').inputValue()).timers[0].titleEquals,' B exact title 🎮 ');
 await a.preview();await b.preview();assert.match(await a.results.textContent(),/Privát site-default/);assert.match(await b.results.textContent(),/Privát site-private-b/);
 assert.doesNotMatch(await a.results.textContent(),/site-private-b/);assert.doesNotMatch(await b.results.textContent(),/site-default/);assert.equal(await a.results.locator('img').count(),0);assert.equal(await b.results.locator('img').count(),0);
 assert.match(await a.results.textContent(),/Ütközési kockázat/);assert.match(await a.results.textContent(),/Nincs friss, ellenőrzött Twitch-adáscím a mintában/);assert.match(await b.results.textContent(),/B exact title 🎮/);assert.doesNotMatch(await b.results.textContent(),/A exact title/);assert.match(await a.results.textContent(),/Élő adás szükséges az adott mintában/);assert.match(await b.results.textContent(),/Részleges ütközésvizsgálat: 1\/2/);
 await b.page.locator('#'+id+'page').selectOption('1');assert.equal(await b.results.textContent(),'');await b.page.locator('#'+id+'live').selectOption('live');await b.preview();assert.match(await b.results.textContent(),/Részleges ütközésvizsgálat: 2\/2/);assert.doesNotMatch(await b.results.textContent(),/Élő adás szükséges az adott mintában/);assert.equal(await b.results.locator('ol > li').count(),8);
 for(const c of [a,b]){await c.page.setViewportSize({width:320,height:900});assert.ok(await c.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 const delayed=a.defer();await a.run.click();await delayed.sent;
 await a.page.evaluate(()=>{const n=document.getElementById('draft'),d=JSON.parse(n.value);d.timers[0].rotation.items[0].value='Új helyi szöveg';n.value=JSON.stringify(d);n.dispatchEvent(new Event('input',{bubbles:true}));});delayed.release();await a.page.waitForTimeout(100);
 assert.equal(await a.results.textContent(),'');assert.match(await a.status.textContent(),/piszkozat változott/);
 await a.preview();assert.match(await a.results.textContent(),/Új helyi szöveg/);a.forge();await a.preview();assert.equal(await a.results.textContent(),'');assert.match(await a.status.textContent(),/nem igazolható/);
 b.deny();await b.run.click();await b.page.waitForFunction(()=>document.getElementById('chatbot-timer-schedule-status').textContent.includes('jogosultsága'));assert.equal(await b.results.textContent(),'');assert.equal(await b.run.isDisabled(),true);
 await a.page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));assert.equal(await a.results.textContent(),'');assert.equal(await a.run.isDisabled(),true);
 assert.deepEqual(a.requests,['status','simulate','simulate','simulate','simulate']);assert.deepEqual(b.requests,['status','simulate','simulate','simulate']);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('secondary tenant advanced timer uses shared no-code fields, exact draft guards, and compiler preview without save or send',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const b=await mount(browser,'site-private-advanced',true,1),draftField=b.page.locator('#draft');
 const read=async()=>JSON.parse(await draftField.inputValue());const initial=await read();
 const card=b.page.locator('#tenant-timer-list [data-timer-id="calendar-0"]'),box=card.locator('details.timer-editor-row');
 // Deterministic rapid open+field change in the same task, before the queued
 // toggle event. Preserve actual details.open across the editor's rerender.
 await box.evaluate(el=>{el.querySelector('summary').click();const field=el.querySelector('[aria-label="Időzóna (IANA)"]');field.value='America/New_York';field.dispatchEvent(new Event('change'));});
 assert.equal(await box.evaluate(el=>el.open),true,'rapid open and change must preserve expanded timer');
 assert.equal((await read()).timers[1].timezone,'America/New_York');
 const change=async(label,value)=>{const f=box.getByLabel(label,{exact:true});await f.fill(value);await f.dispatchEvent('change');};
 await change('Időzóna (IANA)','America/New_York');await box.getByRole('button',{name:'Hétvége',exact:true}).click();
 assert.deepEqual((await read()).timers[1].schedule.weekdays,[0,6]);
 await box.getByLabel('Ütemezés').selectOption('once');await change('Helyi dátum','2026-03-29');await change('Helyi idő','03:30');
 await change('Pontos élő adáscím (opcionális)',' Exact stream title ');await change('Kategóriaazonosítók (opcionális, vesszővel)','123, 456');
 const before=(await draftField.inputValue());await box.getByLabel('Adásállapot').selectOption('offline-only');assert.equal(await draftField.inputValue(),before);
 await box.getByLabel('Forgatás').selectOption('weighted');await box.getByRole('button',{name:'Üzenet hozzáadása',exact:true}).click();await box.getByLabel('Súly',{exact:true}).last().fill('7');await box.getByLabel('Súly',{exact:true}).last().dispatchEvent('change');
 const next=await read(),timer=next.timers[1];assert.equal(timer.timezone,'America/New_York');assert.deepEqual(timer.schedule,{kind:'once',localDate:'2026-03-29',minuteOfDay:210});assert.equal(timer.titleEquals,' Exact stream title ');assert.deepEqual(timer.gameIds,['123','456']);assert.equal(timer.livePolicy,'live-only');assert.equal(timer.rotation.mode,'weighted');assert.equal(timer.rotation.items[1].weight,7);assert.deepEqual(next.timers[0],initial.timers[0]);assert.equal(timer.id,initial.timers[1].id);assert.deepEqual(b.requests,['status']);
 await b.preview();assert.match(await b.results.textContent(),/America\/New_York/);assert.deepEqual(b.requests,['status','simulate']);
 for(const width of [320,390,1280]){await b.page.setViewportSize({width,height:900});assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(b.errors,[]);
});

test('P1.2 full authenticated primary and secondary in both themes support mixed rotation, narrow mutation and current draft fencing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const tenant of [false,true])for(const theme of ['light','dark']){
  const siteId=(tenant?'peer':'primary')+'-'+theme,command={id:'welcome',trigger:'welcome',template:'Own '+siteId,enabled:true,pointsCost:0,replyMode:'chat',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false}},mixed={...timer('mix','Own '+siteId,weekly),enabled:false,rotation:{mode:'weighted',items:[{id:'one',kind:'text',value:'Own '+siteId,weight:3},{id:'two',kind:'command',value:'welcome',weight:5}]}};
  const compiled=compileDraft({...structuredClone(emptyDraft),commands:[command],timers:[mixed]},syntheticIdentity(siteId),1);assert.ok(compiled.ok,JSON.stringify(compiled));const f=await mount(browser,siteId,tenant,0,{theme,draft:compiled.draft}),page=f.page,draft=page.locator('#draft');
  const box=tenant?page.locator('#tenant-timer-list [data-timer-id="mix"] details.timer-editor-row'):page.locator('#timer-list [data-timer-id="mix"]');await box.locator(':scope > summary').click();
  const timezone=box.getByLabel('Időzóna (IANA)',{exact:true}),before=await draft.inputValue();await timezone.fill('Not/Real');await timezone.dispatchEvent('change');assert.equal(await draft.inputValue(),before);
  await timezone.fill('America/New_York');await timezone.dispatchEvent('change');let next=JSON.parse(await draft.inputValue());assert.deepEqual(next.timers[0].rotation,compiled.draft.timers[0].rotation);assert.deepEqual(next.commands,compiled.draft.commands);
  await box.getByLabel('Súly',{exact:true}).last().fill('9');await box.getByLabel('Súly',{exact:true}).last().dispatchEvent('change');next=JSON.parse(await draft.inputValue());assert.equal(next.timers[0].rotation.items[1].weight,9);assert.equal(next.timers[0].rotation.items[1].value,'welcome');assert.equal(next.timers[0].enabled,false);
  await timezone.focus();assert.ok(await timezone.evaluate(e=>document.activeElement===e));for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),siteId+' '+width);}
  if(process.env.P12_SCREENSHOT_DIR)await box.screenshot({path:process.env.P12_SCREENSHOT_DIR+'/'+siteId+'.png'});
  const stale=await timezone.elementHandle();await page.evaluate(()=>{const e=document.getElementById('draft'),d=JSON.parse(e.value);d.timers[0].priority=11;e.value=JSON.stringify(d,null,2);e.dispatchEvent(new Event('input',{bubbles:true}));});const changed=await draft.inputValue();await stale.evaluate(e=>{e.value='UTC';e.dispatchEvent(new Event('change',{bubbles:true}));});assert.equal(await draft.inputValue(),changed);
  await f.preview();assert.match(await f.results.textContent(),/America\/New_York/);if(tenant){const add=page.locator('#tenant-timer-advanced-new');assert.ok(await add.isEnabled());await add.click();const after=JSON.parse(await draft.inputValue());assert.equal(after.timers.length,2);assert.equal(after.timers[1].enabled,false);assert.equal(after.timers[1].schedule.kind,'interval');assert.equal(await page.locator('#tenant-timer-list [data-timer-id="'+after.timers[1].id+'"] details.timer-editor-row').getAttribute('open'),'');assert.equal(await f.results.textContent(),'');}assert.deepEqual(f.requests,['status','simulate']);assert.deepEqual(f.errors,[]);
 }
});
