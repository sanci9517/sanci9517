import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-tts-draft.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
const defaults={sources:[],roles:['owner','moderator'],locale:'hu-HU',voiceName:'',rate:100,pitch:100,volume:35,maxChars:100,globalCooldownSeconds:15,userCooldownSeconds:60,queueMax:5,minPoints:0,minLevel:0,blockedTerms:[]};
test('TTS profile draft mobile exact preview, filter, explicit save and isolated tenant without speech',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant){const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],ctx=tenant.repeat(64);let draft=null;await page.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{speak(){throw Error('no speech in draft')}}});});
 await page.route('https://'+tenant+'.test/**',async route=>{const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">unchanged</textarea></main><style>'+css+'</style>'});if(u.pathname!=='/api/admin/community/tts-draft')return route.fulfill({status:404});calls.push(r.method());if(r.method()==='GET')return route.fulfill({json:{code:'ok',context:ctx,draft,defaults}});const a=r.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,ctx);assert.equal(a.expectedVersion,draft?.version??0);assert.equal(Object.hasOwn(a.profile,'active'),false);draft={version:a.expectedVersion+1,profile:a.profile,updatedAtMs:Date.now(),bindingCurrent:true};return route.fulfill({json:{code:'ok',context:ctx,draft}});});
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-tts-draft]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.getByText('Privát TTS-piszkozat betöltve.').waitFor();return {page,p,calls,draft:()=>draft};}
 const a=await fixture('a'),b=await fixture('b');assert.equal(await a.p.locator('[data-source]:checked').count(),0);await a.p.locator('[data-source="chat"]').check();await a.p.locator('[data-locale]').selectOption('de-DE');await a.p.locator('[data-num="volume"]').fill('20');await a.p.locator('[data-blocked]').fill('tiltott szó');await a.p.locator('[data-sample]').fill('TILTOTT SZÓ');await a.p.locator('[data-test]').click();await a.p.getByText('A szöveg a helyi szűrőn fennakadt.').waitFor();assert.deepEqual(a.calls,['GET']);await a.p.locator('[data-sample]').fill('Szia!');await a.p.locator('[data-test]').click();await a.p.getByText('A helyi szűrő átengedte; később is kézi jóváhagyás kell. Nem szólal meg.').waitFor();
 await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);await a.p.locator('[data-cancel]').click();await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('A privát piszkozat mentve, nem aktív.').waitFor();assert.equal(a.draft().profile.locale,'de-DE');assert.equal(a.draft().profile.volume,20);assert.equal(b.draft(),null);
 await a.p.locator('[data-preview]').click();await a.page.evaluate(()=>document.dispatchEvent(new Event('chatbot-workspace-invalidated')));assert.equal(await a.p.locator('[data-proof]').isVisible(),false);assert.deepEqual(a.calls,['GET','POST']);for(const x of [a,b]){assert.equal(await x.page.locator('#draft').inputValue(),'unchanged');assert.ok(await x.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await x.p.locator('audio,video').count(),0);}
});
test('Local fixed voice sample requires click, excludes remote voice and stops on changes or invalidation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[];
 await page.addInitScript(()=>{
   const local={name:'Local Hungarian',lang:'hu-HU',localService:true},remote={name:'Remote Hungarian',lang:'hu-HU',localService:false};
   window.voiceLog={spoken:[],cancels:0};window.voices=[remote,local];window.lastVoice=null;
   Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text;}}});
   Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,pending:false,paused:false,getVoices(){return window.voices;},speak(u){window.lastVoice=u;window.voiceLog.spoken.push({text:u.text,name:u.voice.name,volume:u.volume,rate:u.rate,pitch:u.pitch});},cancel(){window.voiceLog.cancels++;window.lastVoice?.onerror?.();}}});
 });
 await page.route('https://a.test/**',async route=>{
  const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><div id="commands"></div></main>'});
  calls.push([r.method(),u.pathname]);assert.equal(r.method(),'GET');assert.equal(u.pathname,'/api/admin/community/tts-draft');return route.fulfill({json:{code:'ok',context:'a'.repeat(64),draft:null,defaults}});
 });
 await page.goto('https://a.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-tts-draft]');await p.locator('summary').click();await p.locator('[data-load]').click();await p.getByText('Privát TTS-piszkozat betöltve.').waitFor();
 const click=()=>p.locator('[data-voice-test]').click(),log=()=>page.evaluate(()=>window.voiceLog);
 assert.deepEqual(await log(),{spoken:[],cancels:0});await p.locator('[data-voice-test]').evaluate(el=>el.click());assert.equal((await log()).spoken.length,0);await p.locator('[data-sample]').fill('Private user text');await p.locator('[data-num="volume"]').fill('20');await p.locator('[data-num="rate"]').fill('120');await p.locator('[data-num="pitch"]').fill('90');
 await click();assert.deepEqual(await log(),{spoken:[{text:'Szia! Ez a helyi felolvasás próbája.',name:'Local Hungarian',volume:.2,rate:1.2,pitch:.9}],cancels:0});
 assert.equal(await p.locator('[data-voice-test]').isDisabled(),true);await p.locator('[data-voice-stop]').click();assert.equal((await log()).cancels,1);
 await p.locator('[data-voice]').fill('Remote Hungarian');await click();await p.getByText('Nincs megfelelő helyi hang; távoli hangot nem használunk.').waitFor();assert.equal((await log()).spoken.length,1);
 await p.locator('[data-voice]').fill('');await p.locator('[data-num="volume"]').fill('0');await click();assert.equal((await log()).spoken.length,1);
 await p.locator('[data-num="volume"]').fill('20');await click();await p.locator('[data-num="pitch"]').fill('100');assert.equal((await log()).cancels,2);
 await click();await page.evaluate(()=>document.dispatchEvent(new Event('chatbot-workspace-invalidated')));assert.equal((await log()).cancels,3);assert.equal(await p.locator('[data-voice-test]').isDisabled(),true);
 assert.deepEqual(calls,[['GET','/api/admin/community/tts-draft']]);assert.equal(await p.locator('audio,video').count(),0);
});
