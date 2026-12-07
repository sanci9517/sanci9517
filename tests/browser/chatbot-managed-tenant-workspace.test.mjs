import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL('../../public/',import.meta.url);
const draft=template=>({prefix:'!',commands:[{id:'colliding-logical-id',trigger:'hello',template,enabled:true}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[{id:'advanced-mod',kind:'phrase',enabled:false,exemptRoles:['vip'],action:{kind:'ban'},steps:[],terms:['unusual phrase'],exceptions:[],ignoreDiacritics:false}]},flows:[{schemaVersion:1,id:'advanced-flow',enabled:false,trigger:{kind:'chat.keyword',reference:'halado'},entry:'leaf',nodes:[{id:'leaf',kind:'stop'}],edges:[]}],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60},viewerRewards:{enabled:false}});
test('tenant chatbot browser uses only same-origin managed APIs, gates OAuth and activates only saved revisions',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 let requests=[],errors=[];const a={host:'https://tenant-a.test',draft:draft('Alice private'),revision:1,oauth:true,pointsReady:true,points:20,activationVersion:1,release:draft('Alice old release')},b={host:'https://tenant-b.test',draft:draft('Bob private'),revision:1,oauth:false,pointsReady:true,points:43,activationVersion:0};
 b.draft.moderation.mode='enforce';
 async function open(state){
  const page=await browser.newPage({viewport:{width:375,height:900}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url()),path=url.pathname,method=route.request().method();
   assert.equal(url.origin,state.host,'all network requests use the current tenant origin');
   if(path.startsWith('/api/')){
    const action=path.split('/').at(-1);requests.push({origin:url.origin,action,method,body:method==='POST'?route.request().postDataJSON():null});
    if(action==='status'&&state.revoked)return route.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});
    if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{draftRevision:state.revision,draft:state.draft,broadcaster:null,managedBot:{code:'tenant_disconnected'},tenantOAuthRedirectConfigured:state.oauth,tenantOAuthRedirect:state.host+'/api/integrations/twitch/callback',tenantOAuthScopeExpansionSupported:true,managedPointsReadAvailable:state.pointsReady,channelBotScopeRecorded:false,moderatorScopeRecorded:false}}});
    if(action==='managed-registration')return route.fulfill({status:200,json:{code:'not_registered',phase:'none',active:false}});
    if(action==='managed-command-runtime')return route.fulfill({status:200,json:{status:'paused',code:'ready',eligibilityCode:'ready',active:false,paused:true,activationVersion:state.activationVersion,draftRevision:state.revision,activeRevision:null,canActivate:true}});
    if(action==='save'){const body=route.request().postDataJSON();assert.equal(body.revision,state.revision);assert.equal(Object.hasOwn(body,'siteId'),false);state.draft=body.draft;state.revision++;return route.fulfill({status:200,json:{ok:true,data:{revision:state.revision,draft:state.draft}}});}
    if(action==='managed-config-diff'){
     const scope={scope:'managed-command-release',fullRestoreAvailable:false,draftRevision:state.revision};
     if(!state.release)return route.fulfill({status:200,json:{ok:true,data:{...scope,available:false,activationVersion:null,releaseDraftRevision:null,releasePaused:null,identical:null,sections:[],settings:[],canRestore:false,restoreBlocker:'no-release'}}});
     const identical=JSON.stringify(state.draft.commands)===JSON.stringify(state.release.commands)&&state.draft.prefix===state.release.prefix;
     return route.fulfill({status:200,json:{ok:true,data:{...scope,available:true,activationVersion:1,releaseDraftRevision:1,releasePaused:true,identical,sections:[{key:'commands',draftCount:state.draft.commands.length,activeCount:state.release.commands.length,orderChanged:false,changes:identical?[]:[{id:'colliding-logical-id',label:'hello',kind:'changed',fields:['template']}]}],settings:[{key:'prefix',fields:[]}],canRestore:!identical,restoreBlocker:identical?'identical':null}}});
    }
    if(action==='restore-managed-commands'){
     assert.ok(state.release);
     assert.deepEqual(route.request().postDataJSON(),{confirm:true,expectedDraftRevision:state.revision,expectedActivationVersion:1,expectedReleaseDraftRevision:1});
     state.draft={...state.draft,prefix:state.release.prefix,commands:structuredClone(state.release.commands)};state.revision++;
     return route.fulfill({status:200,json:{ok:true,data:{scope:'managed-command-release',revision:state.revision,activationVersion:1,releaseDraftRevision:1,draft:state.draft}}});
    }
    if(action==='managed-points-read'){
     assert.equal(method,'POST');assert.equal(url.search,'');assert.equal(state.pointsReady,true);assert.deepEqual(route.request().postDataJSON(),{userId:'12345'});
     return route.fulfill({status:200,json:{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',known:true,balance:state.points,recent:[{kind:'earn',delta:1,balanceAfter:state.points,createdAtMs:Date.UTC(2025,0,1)}],hasMore:false}}});
    }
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
 assert.match(await pageA.locator('#tenant-faq-list').textContent(),/Haladó folyamat/);assert.equal(await pageA.locator('#tenant-faq-list button').count(),0);
 await pageA.locator('#tenant-faq-keyword').fill('KE\u0301RDE\u0301S');await pageA.locator('#tenant-faq-message').fill('A private FAQ');await pageA.locator('#tenant-faq-apply').click();
 const faqCard=pageA.locator('#tenant-faq-list article').last();assert.match(await faqCard.textContent(),/kérdés.*A private FAQ.*Letiltva/);assert.equal(a.draft.flows.length,1);
 await faqCard.getByRole('button',{name:'Szerkesztés'}).click();await pageA.locator('#tenant-faq-message').fill('A updated FAQ');await pageA.locator('#tenant-faq-enabled').selectOption('true');await pageA.locator('#tenant-faq-apply').click();
 assert.match(await faqCard.textContent(),/A updated FAQ.*Engedélyezett/);assert.doesNotMatch(await pageB.locator('#tenant-faq-list').textContent(),/A updated FAQ/);
 await pageA.locator('#tenant-faq-keyword').fill('kérdés');await pageA.locator('#tenant-faq-message').fill('Duplicate');await pageA.locator('#tenant-faq-enabled').selectOption('true');await pageA.locator('#tenant-faq-apply').click();
 assert.match(await pageA.locator('#status').textContent(),/Már van engedélyezett folyamat/);assert.equal(await pageA.locator('#tenant-faq-list article').count(),2);
 await pageA.locator('#tenant-faq-keyword').fill('másik');await pageA.locator('#tenant-faq-message').fill('/ban someone');await pageA.locator('#tenant-faq-apply').click();assert.equal(await pageA.locator('#tenant-faq-list article').count(),2);
 await pageA.locator('#tenant-loyalty-enabled').selectOption('true');await pageA.locator('#tenant-loyalty-award').fill('60');await pageA.locator('#tenant-loyalty-cap').fill('50');await pageA.locator('#tenant-loyalty-apply').click();assert.match(await pageA.locator('#status').textContent(),/nem lehet nagyobb/);
 await pageA.locator('#tenant-loyalty-award').fill('3');await pageA.locator('#tenant-loyalty-interval').fill('90');await pageA.locator('#tenant-loyalty-apply').click();
 assert.match(await pageA.locator('#tenant-loyalty-summary').textContent(),/engedélyezve/);assert.equal(a.draft.loyalty.enabled,false);assert.match(await pageB.locator('#tenant-loyalty-summary').textContent(),/letiltva/);
 // Independent moderation policies: advanced rule is preserved, and an
 // existing enforce-mode draft cannot be changed through the simple editor
 // until explicitly switched to dry-run locally.
 assert.equal(await pageA.locator('#tenant-mod-list article').count(),1);assert.equal(await pageA.locator('#tenant-mod-list button').count(),0);
 assert.equal(await pageB.locator('#tenant-mod-apply').isDisabled(),true);assert.equal(await pageB.locator('#tenant-mod-dry-run').isVisible(),true);
 await pageB.locator('#tenant-mod-dry-run').click();assert.equal(await pageB.locator('#tenant-mod-apply').isDisabled(),false);assert.equal(b.draft.moderation.mode,'enforce');
 await pageA.locator('#tenant-mod-threshold').fill('15');await pageA.locator('#tenant-mod-secondary').fill('90');await pageA.locator('#tenant-mod-apply').click();
 const capsCard=pageA.locator('#tenant-mod-list article').last();assert.match(await capsCard.textContent(),/Letiltva/);assert.equal(a.draft.moderation.rules.length,1);
 await capsCard.getByRole('button',{name:'Szerkesztés'}).click();await pageA.locator('#tenant-mod-threshold').fill('18');await pageA.locator('#tenant-mod-enabled').selectOption('true');await pageA.locator('#tenant-mod-apply').click();assert.match(await capsCard.textContent(),/Engedélyezett.*18/);
 // Editing JSON while a structured edit is open invalidates the old edit
 // selection instead of overwriting newer values.
 await capsCard.getByRole('button',{name:'Szerkesztés'}).click();await pageA.locator('summary').filter({hasText:'Teljes konfiguráció'}).click();
 const modChange=JSON.parse(await pageA.locator('#draft').inputValue());modChange.moderation.rules[1].minLetters=19;await pageA.locator('#draft').fill(JSON.stringify(modChange,null,2));
 assert.equal(await pageA.locator('#tenant-mod-cancel').isVisible(),false);assert.match(await capsCard.textContent(),/19/);
 await pageA.locator('#tenant-mod-kind').selectOption('link');await pageA.locator('#tenant-mod-domains').fill('https://bad.example/path');await pageA.locator('#tenant-mod-apply').click();assert.match(await pageA.locator('#status').textContent(),/érvényes hostnév/);assert.equal(await pageA.locator('#tenant-mod-list article').count(),2);
 await pageA.locator('#tenant-mod-domains').fill('EXAMPLE.COM\nbücher.de');await pageA.locator('#tenant-mod-subdomains').selectOption('true');await pageA.locator('#tenant-mod-apply').click();
 assert.match(await pageA.locator('#tenant-mod-list article').last().textContent(),/example.com, xn--bcher-kva.de/);assert.equal(await pageB.locator('#tenant-mod-list article').count(),1);
 await pageA.locator('#tenant-mod-allow-users').fill('11111\n11111');await pageA.locator('#tenant-mod-allow-apply').click();assert.match(await pageA.locator('#status').textContent(),/különböző/);
 await pageA.locator('#tenant-mod-allow-users').fill('11111\n22222');await pageA.locator('#tenant-mod-allow-apply').click();assert.equal(await pageB.locator('#tenant-mod-allow-users').inputValue(),'');
 await pageA.locator('#save').click();await pageA.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false'&&document.getElementById('draft-indicator').textContent.includes('2.'));
 assert.equal(a.revision,2);assert.equal(b.revision,1);assert.equal(a.draft.commands.length,2);assert.equal(b.draft.commands.length,1);assert.equal(a.draft.timers.length,1);assert.equal(b.draft.timers.length,0);assert.deepEqual(a.draft.loyalty,{enabled:true,award:3,dailyCap:50,minIntervalSeconds:90});assert.equal(b.draft.loyalty.enabled,false);assert.equal(a.draft.flows.length,2);assert.equal(b.draft.flows.length,1);assert.deepEqual(a.draft.flows[0],b.draft.flows[0]);assert.equal(a.draft.flows[1].trigger.reference,'kérdés');assert.equal(a.draft.flows[1].nodes[0].action.text,'A updated FAQ');assert.equal(a.draft.flows[1].enabled,true);assert.equal(a.draft.moderation.mode,'dry-run');assert.deepEqual(a.draft.moderation.allowUserIds,['11111','22222']);assert.equal(a.draft.moderation.rules.length,3);assert.deepEqual(a.draft.moderation.rules[0],b.draft.moderation.rules[0]);assert.equal(a.draft.moderation.rules[1].minLetters,19);assert.equal(a.draft.moderation.rules[1].action.kind,'warn');assert.deepEqual(a.draft.moderation.rules[2].allowDomains,['example.com','xn--bcher-kva.de']);assert.equal(a.draft.moderation.rules[2].enabled,false);assert.equal(b.draft.moderation.mode,'enforce');
 await pageA.locator('#tenant-simulate').click();await pageA.waitForFunction(()=>document.getElementById('tenant-sim-result').textContent.includes('A new response'));
 await pageA.locator('#tenant-compare-commands').click();
 await pageA.waitForFunction(()=>!document.getElementById('tenant-restore-commands').disabled);
 assert.match(await pageA.locator('#tenant-history-results').textContent(),/Módosított/);
 assert.doesNotMatch(await pageA.locator('#tenant-history-results').textContent(),/Alice private|Alice old release|Bob private/);
 await pageB.locator('#tenant-compare-commands').click();
 await pageB.getByText('Még nincs tárolt közös bot parancskiadás.').waitFor();
 assert.equal(await pageB.locator('#tenant-restore-commands').isDisabled(),true);
 // Unsaved local edits must not be overwritten by restore. Revert the
 // local-only edit, then consciously restore just the stored commands.
 await pageA.locator('#tenant-prefix').fill('?');await pageA.locator('#tenant-prefix').press('Tab');
 assert.equal(await pageA.locator('#tenant-restore-commands').isDisabled(),true);
 await pageA.locator('#tenant-prefix').fill('!');await pageA.locator('#tenant-prefix').press('Tab');
 await pageA.waitForFunction(()=>!document.getElementById('tenant-restore-commands').disabled);
 await pageA.locator('#tenant-restore-commands').click();
 await pageA.waitForFunction(()=>document.getElementById('draft-indicator').textContent.includes('3.'));
 assert.equal(a.revision,3);assert.equal(a.draft.commands.length,1);assert.equal(a.draft.commands[0].template,'Alice old release');assert.equal(a.draft.timers.length,1);assert.equal(a.draft.loyalty.enabled,true);assert.equal(a.draft.flows[1].nodes[0].action.text,'A updated FAQ');assert.equal(a.draft.moderation.rules[1].minLetters,19);assert.deepEqual(a.draft.moderation.allowUserIds,['11111','22222']);
 assert.match(await pageA.locator('#tenant-timer-list').textContent(),/Timer A/);
 assert.equal(b.revision,1);assert.equal(b.draft.commands[0].template,'Bob private');
 await pageA.locator('#tenant-compare-commands').click();await pageA.getByText('A parancsok és a parancselőtag tartalma azonos.').waitFor();
 assert.equal(await pageA.locator('#tenant-restore-commands').isDisabled(),true);
 // Same exact viewer ID has independent virtual balance/history at each site.
 for(const [page,balance] of [[pageA,20],[pageB,43]]){
  await page.locator('#tenant-points-user').fill('12345');await page.locator('#tenant-points-read').click();
  await page.getByText('Tárolt egyenleg: '+balance+' virtuális pont.').waitFor();
  assert.match(await page.locator('#tenant-points-results').textContent(),/Jóváírás/);
 }
 assert.doesNotMatch(await pageA.locator('#tenant-points-summary').textContent(),/43 virtuális/);assert.doesNotMatch(await pageB.locator('#tenant-points-summary').textContent(),/20 virtuális/);
 await pageA.locator('#tenant-points-user').fill('99999');assert.equal(await pageA.locator('#tenant-points-results').textContent(),'');
 await pageA.locator('#tenant-points-clear').click();assert.equal(await pageA.locator('#tenant-points-user').inputValue(),'');
 // The readiness flag must hide the capability and clear selected private data on reload.
 b.pointsReady=false;await pageB.locator('#reload').click();await pageB.getByText('A saját pontnapló lekérése még nem érhető el.').waitFor();
 assert.equal(await pageB.locator('#tenant-points-form').isVisible(),false);assert.equal(await pageB.locator('#tenant-points-results').textContent(),'');assert.equal(await pageB.locator('#tenant-points-user').inputValue(),'');
 assert.deepEqual(requests.filter(r=>r.method==='POST').map(r=>[r.origin,r.action]),[[a.host,'save'],[a.host,'simulate'],[a.host,'restore-managed-commands'],[a.host,'managed-points-read'],[b.host,'managed-points-read']]);
 // A revoked site can no longer display the old draft, including newly
 // added FAQ and loyalty forms; the other tenant's workspace stays usable.
 a.revoked=true;await pageA.locator('#reload').click();await pageA.getByText('Nincs ellenőrzött mentett állapot.').waitFor();
 for(const id of ['tenant-command-list','tenant-timer-list','tenant-faq-list','tenant-mod-list'])assert.equal(await pageA.locator('#'+id).textContent(),'');
 assert.equal(await pageA.locator('#draft').inputValue(),'');assert.equal(await pageA.locator('#tenant-loyalty-apply').isDisabled(),true);
 assert.equal(await pageA.locator('#tenant-faq-apply').isDisabled(),true);assert.equal(await pageA.locator('#tenant-mod-apply').isDisabled(),true);assert.equal(await pageA.locator('#tenant-mod-allow-users').inputValue(),'');assert.match(await pageB.locator('#tenant-command-list').textContent(),/Bob private/);
 assert.equal(await pageA.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.equal(await pageB.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
