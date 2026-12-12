import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const {previewChatbotModerationScenario}=await import('../../src/core/chatbot-moderation-preview.ts');
const base=new URL('../../public/',import.meta.url),now=Date.UTC(2026,11,8),asset='assets/admin-chatbot-moderation-preview.js';
const lab='chatbot-mod-lab-';
async function mount(browser,siteId,tenant,term){
 const page=await browser.newPage({viewport:{width:375,height:900}}),origin='https://'+siteId+'.test',errors=[],requests=[];let denied=false,forged=false,pending=null;
 const c=compileDraft({...structuredClone(emptyDraft),moderation:{mode:'dry-run',allowUserIds:['10123456'],rules:[{id:'same',kind:'phrase',enabled:true,exemptRoles:['subscriber'],action:{kind:'warn'},steps:[],terms:[term],exceptions:[],ignoreDiacritics:false}]}},syntheticIdentity(siteId),1);assert.ok(c.ok);const draft=c.draft;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){
   requests.push(action);
   if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   assert.equal(action,'simulate');assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();assert.equal(body.text,'!moderationpreview');assert.deepEqual(body.badges,[]);assert.equal(body.revision,1);
   const p=compileDraft(body.draft,syntheticIdentity(siteId),2);assert.ok(p.ok);const result=previewChatbotModerationScenario(p.moderation,body.moderationPreview,now);assert.ok(result.ok);
   if(pending){pending.started();await pending.released;pending=null;}
   if(denied)return route.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});
   if(forged)result.ruleChecks[0].ruleId='foreign-rule';
   return route.fulfill({status:200,json:{ok:true,data:{ok:true,simulationOnly:true,moderationScenarioPreview:result}}});
  }
  const name=u.pathname==='/admin/chatbot'?(tenant?'admin-tenant-chatbot.html':'admin-chatbot.html'):u.pathname.slice(1);
  const scripts=tenant?[asset,'assets/admin-tenant-chatbot.js']:[asset,'admin-chatbot.js','admin-chatbot-flow.js','admin-chatbot-controls.js','admin-chatbot-enhancements.js'];
  if(name.endsWith('.js')&&!scripts.includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#bot-moderation-tab').click();
 if(!tenant)await page.locator('#moderation-lab-tools > summary').click();
 const get=id=>page.locator('#'+lab+id),run=get('run');await run.waitFor({state:'visible'});await get('text').fill('secret alpha');
 const preview=async()=>{await run.click();await page.waitForFunction(()=>!document.getElementById('chatbot-mod-lab-run').disabled);};
 return {page,get,run,preview,requests,errors,deny:()=>{denied=true;},forge:()=>{forged=true;},defer(){let started,release;const sent=new Promise(r=>started=r),released=new Promise(r=>release=r);pending={started,released};return {sent,release};}};
}
test('real mobile moderation lab both workspaces: expected vs actual, protected role, no provider effects and stale/forged/denied clearing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'secret alpha'),b=await mount(browser,'site-private-b',true,'secret beta');
 assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);
 await a.preview();await b.preview();assert.match(await a.get('results').textContent(),/Lehetséges téves szankció/);assert.match(await b.get('results').textContent(),/A várakozás szerint/);assert.doesNotMatch(await a.get('results').textContent(),/secret|10123456/);
 await a.get('role').selectOption('subscriber');assert.equal(await a.get('results').textContent(),'');await a.preview();assert.match(await a.get('results').textContent(),/Szerepkör-kivétel/);
 const late=a.defer();await a.run.click();await late.sent;await a.get('text').fill('changed sample');late.release();await a.page.waitForTimeout(100);assert.equal(await a.get('results').textContent(),'');
 a.forge();await a.preview();assert.equal(await a.get('results').textContent(),'');assert.match(await a.get('status').textContent(),/nem igazolható/);
 b.deny();await b.run.click();await b.page.waitForFunction(()=>document.getElementById('chatbot-mod-lab-status').textContent.includes('jogosultsága'));assert.equal(await b.get('results').textContent(),'');assert.equal(await b.run.isDisabled(),true);
 for(const x of [a,b]){await x.page.setViewportSize({width:320,height:900});assert.ok(await x.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(x.errors,[]);}
 assert.deepEqual(a.requests,['status','simulate','simulate','simulate','simulate']);assert.deepEqual(b.requests,['status','simulate','simulate']);
});
