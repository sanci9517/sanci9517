import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL('../../public/',import.meta.url);
const draft=template=>({prefix:'!',commands:[{id:'colliding-logical-id',trigger:'hello',template,enabled:true}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false},viewerRewards:{enabled:false}});
test('tenant chatbot browser uses only same-origin managed APIs, gates OAuth and activates only saved revisions',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 let requests=[],errors=[];const a={host:'https://tenant-a.test',draft:draft('Alice private'),revision:1,oauth:true,activationVersion:0},b={host:'https://tenant-b.test',draft:draft('Bob private'),revision:1,oauth:false,activationVersion:0};
 async function open(state){
  const page=await browser.newPage({viewport:{width:375,height:900}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url()),path=url.pathname,method=route.request().method();
   assert.equal(url.origin,state.host,'all network requests use the current tenant origin');
   if(path.startsWith('/api/')){
    const action=path.split('/').at(-1);requests.push({origin:url.origin,action,method,body:method==='POST'?route.request().postDataJSON():null});
    if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{draftRevision:state.revision,draft:state.draft,broadcaster:null,managedBot:{code:'tenant_disconnected'},tenantOAuthRedirectConfigured:state.oauth,tenantOAuthRedirect:state.host+'/api/integrations/twitch/callback',tenantOAuthScopeExpansionSupported:true,channelBotScopeRecorded:false,moderatorScopeRecorded:false}}});
    if(action==='managed-registration')return route.fulfill({status:200,json:{code:'not_registered',phase:'none',active:false}});
    if(action==='managed-command-runtime')return route.fulfill({status:200,json:{status:'paused',code:'ready',eligibilityCode:'ready',active:false,paused:true,activationVersion:state.activationVersion,draftRevision:state.revision,activeRevision:null,canActivate:true}});
    if(action==='save'){const body=route.request().postDataJSON();assert.equal(body.revision,state.revision);assert.equal(Object.hasOwn(body,'siteId'),false);state.draft=body.draft;state.revision++;return route.fulfill({status:200,json:{ok:true,data:{revision:state.revision,draft:state.draft}}});}
    if(action==='simulate')return route.fulfill({status:200,json:{ok:true,data:{simulationOnly:true,command:{status:'ready',intent:{message:state.draft.commands.at(-1).template}}}}});
    return route.fulfill({status:404});
   }
   const file=path==='/admin/chatbot'?'admin-tenant-chatbot.html':path.slice(1);
   const valid=['admin-tenant-chatbot.html','assets/admin-tenant-home.css','admin-chatbot.css','assets/admin-tenant-chatbot.css','assets/admin-tenant-chatbot.js','admin-managed-bot-registration.js','admin-chatbot-health.js'];if(!valid.includes(file))return route.fulfill({status:404});
   return route.fulfill({status:200,body:await readFile(new URL(file,base),'utf8'),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});
  });
  await page.goto(state.host+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);return page;
 }
 const pageA=await open(a),pageB=await open(b);
 assert.match(await pageA.locator('#tenant-command-list').textContent(),/Alice private/);assert.doesNotMatch(await pageA.locator('#tenant-command-list').textContent(),/Bob private/);
 assert.match(await pageB.locator('#tenant-command-list').textContent(),/Bob private/);assert.doesNotMatch(await pageB.locator('#tenant-command-list').textContent(),/Alice private/);
 assert.equal(await pageA.locator('#tenant-connect').isVisible(),true);assert.equal(await pageB.locator('#tenant-connect').isVisible(),false);
 assert.equal(await pageB.locator('#tenant-redirect').inputValue(),b.host+'/api/integrations/twitch/callback');
 assert.equal(await pageA.locator('a[href^="/admin/integrations"]').count(),0);
 await pageA.locator('#tenant-command-trigger').fill('szia');await pageA.locator('#tenant-command-template').fill('A new response');await pageA.locator('#tenant-add-command').click();
 await pageA.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='true'&&document.getElementById('managed-command-activate').disabled);
 await pageA.locator('#tenant-timer-message').fill('Timer A');await pageA.locator('#tenant-add-timer').click();
 assert.match(await pageA.locator('#tenant-timer-list').textContent(),/Timer A/);
 await pageA.locator('#save').click();await pageA.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false'&&document.getElementById('draft-indicator').textContent.includes('2.'));
 assert.equal(a.revision,2);assert.equal(b.revision,1);assert.equal(a.draft.commands.length,2);assert.equal(b.draft.commands.length,1);assert.equal(a.draft.timers.length,1);assert.equal(b.draft.timers.length,0);
 await pageA.locator('#tenant-simulate').click();await pageA.waitForFunction(()=>document.getElementById('tenant-sim-result').textContent.includes('A new response'));
 assert.deepEqual(requests.filter(r=>r.method==='POST').map(r=>[r.origin,r.action]),[[a.host,'save'],[a.host,'simulate']]);
 assert.equal(await pageA.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.equal(await pageB.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
