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
async function mount(browser,siteId,tenant,calendarCount){
 const page=await browser.newPage({viewport:{width:390,height:900}}),origin='https://'+siteId+'.test',errors=[],requests=[],draft=seed(siteId,calendarCount);let pending=null,denied=false,forged=false;
 page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(stamp=>{Date.now=()=>stamp;},now);
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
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
  const js=tenant?[asset,'assets/admin-tenant-chatbot.js']:[asset,'admin-chatbot.js','admin-chatbot-flow.js','admin-chatbot-controls.js','admin-chatbot-enhancements.js'];
  if(name.endsWith('.js')&&!js.includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#bot-timers-tab').click();
 const run=page.locator('#'+id+'run'),results=page.locator('#'+id+'results'),status=page.locator('#'+id+'status');await run.waitFor({state:'visible'});
 const preview=async()=>{await run.click();await page.waitForFunction(()=>!document.getElementById('chatbot-timer-schedule-run').disabled);};
 return {page,run,results,status,preview,requests,draft,errors,deny:()=>{denied=true;},forge:()=>{forged=true;},defer(){let started,release;const sent=new Promise(r=>started=r),released=new Promise(r=>release=r);pending={started,released};return {sent,release};}};
}
test('first-site and secondary tenant mount actual explicit preview panel; independent draft/page/sample and stale/denied/forged clearing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,2),b=await mount(browser,'site-private-b',true,11);
 assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);
 const firstRow=a.page.locator('#timer-list [data-timer-id="shared"]');await firstRow.locator(':scope > summary').click();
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
