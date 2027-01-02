import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL('../../public/',import.meta.url);
const accountEvidence=(at=Date.now())=>{const end=Math.floor(at/86400000);return {sampledAt:at,level:{pointsKind:'sanci_virtual',basis:'verified_activity_earn_only',earnedProgressCapped:1,level:1,badge:'Kezdő',nextLevelAt:100},activityWeek:{basis:'verified_activity_earn_only',utcStartDay:end-6,utcEndDay:end,days:Array.from({length:7},(_,i)=>({utcDay:end-6+i,earned:0,events:0})),totalEarned:0,events:0,activeDays:0}};};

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
    if(action==='quotes'){assert.equal(method,'GET');return route.fulfill({status:200,json:{code:'ok',context:(state===a?'a':'b').repeat(64),sampledAt:Date.now(),runtimeReadiness:{managed:false,private:false},quotes:[{quoteId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',revision:state===a?2:3,text:state===a?'Alice idézet':'Bob idézet',state:'active',createdAtMs:1,updatedAtMs:1}]}});}
    if(action==='named-counters')return route.fulfill({status:200,json:{code:'ok',counters:[{counterId:state===a?'alice_wins':'bob_wins',revision:1,value:state===a?77:99,archived:false,updatedAtMs:1}]}});
    if(action==='managed-registration')return route.fulfill({status:200,json:{code:'not_registered',phase:'none',active:false}});
    if(action==='managed-command-runtime')return route.fulfill({status:200,json:{status:'paused',code:'ready',eligibilityCode:'ready',active:false,paused:true,activationVersion:state.activationVersion,draftRevision:state.revision,activeRevision:null,canActivate:true}});
    if(action==='save'){const body=route.request().postDataJSON();assert.equal(body.revision,state.revision);assert.equal(Object.hasOwn(body,'siteId'),false);state.draft=body.draft;state.revision++;return route.fulfill({status:200,json:{ok:true,data:{revision:state.revision,draft:state.draft}}});}
    if(action==='managed-config-diff'){
     const scope={scope:'managed-command-release',fullRestoreAvailable:false,draftRevision:state.revision};
     if(!state.release)return route.fulfill({status:200,json:{ok:true,data:{...scope,available:false,activationVersion:null,releaseDraftRevision:null,releasePaused:null,identical:null,sections:[],settings:[],canRestore:false,restoreBlocker:'no-release'}}});
     const identical=JSON.stringify(state.draft.commands)===JSON.stringify(state.release.commands)&&state.draft.prefix===state.release.prefix;
     return route.fulfill({status:200,json:{ok:true,data:{...scope,available:true,activationVersion:1,releaseDraftRevision:1,releasePaused:true,identical,sections:[{key:'commands',draftCount:state.draft.commands.length,activeCount:state.release.commands.length,orderChanged:false,changes:identical?[]:[{id:'colliding-logical-id',label:'hello',kind:'changed',fields:['template']}]}],settings:[{key:'prefix',fields:[]}],canRestore:!identical&&!state.historyBlocked,restoreBlocker:state.historyBlocked?'incompatible-draft':identical?'identical':null,restoreIssues:state.historyBlocked?[{kind:'timer',id:'local-timer',commandId:'missing-command',reason:'missing_command'},{kind:'flow',id:'local-flow',commandId:'inactive-command',reason:'disabled_command'}]:[],restoreIssuesTruncated:false}}});
    }
    if(action==='restore-managed-commands'){
     assert.ok(state.release);
     assert.deepEqual(route.request().postDataJSON(),{confirm:true,expectedDraftRevision:state.revision,expectedActivationVersion:1,expectedReleaseDraftRevision:1});
     state.draft={...state.draft,prefix:state.release.prefix,commands:structuredClone(state.release.commands)};state.revision++;
     return route.fulfill({status:200,json:{ok:true,data:{scope:'managed-command-release',revision:state.revision,activationVersion:1,releaseDraftRevision:1,draft:state.draft}}});
    }
    if(action==='managed-points-read'){
     assert.equal(method,'POST');assert.equal(url.search,'');assert.equal(state.pointsReady,true);assert.deepEqual(route.request().postDataJSON(),{userId:'12345'});
     return route.fulfill({status:200,json:{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',...accountEvidence(),known:true,balance:state.points,held:state.points===43?13:7,available:state.points-(state.points===43?13:7),recent:[{kind:'earn',delta:1,balanceAfter:state.points,createdAtMs:Date.UTC(2025,0,1)}],hasMore:false}}});
    }
    if(action==='points-leaderboard'){
     assert.equal(method,'POST');assert.equal(state.pointsReady,true);assert.deepEqual(route.request().postDataJSON(),{});
     return route.fulfill({status:200,json:{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',sampledAt:Date.now(),entries:[{user_id:'12345',balance:state.points,held:state.points===43?13:7,available:state.points-(state.points===43?13:7)}],hasMore:false}}});
    }
    if(action==='points-adjust'){
     const body=route.request().postDataJSON();assert.equal(method,'POST');assert.equal(state.pointsReady,true);assert.deepEqual(Object.keys(body),['userId','delta','reason','sourceId','confirm']);
     assert.equal(body.userId,'12345');assert.equal(body.confirm,true);assert.equal(body.delta,5);assert.equal(body.reason,'Helyi korrekció');assert.match(body.sourceId,/^[0-9a-f-]{36}$/u);
     state.points+=body.delta;return route.fulfill({status:200,json:{ok:true,data:{status:'applied',pointsKind:'sanci_virtual',entry:{kind:'adjust',delta:body.delta,balance_after:state.points,created_at_ms:1796550000000}}}});
    }
    if(action==='simulate'){const message=state.draft.commands.at(-1).template;if(state.holdSimulation)await state.holdSimulation;return route.fulfill({status:200,json:{ok:true,data:{simulationOnly:true,command:{status:'ready',intent:{message}}}}});}
    return route.fulfill({status:404});
   }
   const file=path==='/admin/chatbot'?'admin-tenant-chatbot.html':path.slice(1);
   const valid=['admin-tenant-chatbot.html','assets/admin-tenant-home.css','admin-chatbot.css','assets/admin-tenant-chatbot.css','assets/admin-action-dialog.css','assets/admin-tenant-chatbot.js','assets/admin-chatbot-points-rank.js','assets/admin-chatbot-points-account.js','assets/admin-chatbot-command-flow.js','assets/admin-chatbot-public-catalogue.js','assets/admin-chatbot-named-counters.js','assets/admin-chatbot-named-counters.css','assets/admin-community-quote-library.js','assets/admin-community-quote-library.css','assets/admin-chatbot-quote-command.js','assets/admin-community-quote-sample.js','assets/admin-chatbot-point-drop-status.js','assets/admin-chatbot-reward-status.js','assets/admin-chatbot-reward-web.js','assets/admin-chatbot-reward-cover.js','assets/admin-chatbot-viewer-auth.js','assets/admin-chatbot-viewer-history.js','assets/admin-chatbot-viewer-redeem.js','assets/admin-community-point-drop-drafts.js','assets/admin-community-point-drop-sessions.js','assets/admin-community-point-drop-chat-controls.js','admin-chatbot-simulator.js','admin-chatbot-arguments.js','assets/admin-tenant-chatbot-rewards.js','admin-managed-bot-registration.js','admin-chatbot-health.js'];if(!valid.includes(file))return route.fulfill({status:404});
   return route.fulfill({status:200,body:await readFile(new URL(file,base),'utf8'),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});
  });
  await page.goto(state.host+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);return page;
 }
 const pageA=await open(a),pageB=await open(b);
 assert.equal(await pageA.locator('.quote-command-binding').count(),1);assert.equal(await pageB.locator('.quote-command-binding').count(),1);
 assert.equal(await pageA.locator('#named-counter-panel').count(),1);assert.equal(await pageB.locator('#named-counter-panel').count(),1);
 assert.match(await pageA.locator('#tenant-command-list').textContent(),/Alice private/);assert.doesNotMatch(await pageA.locator('#tenant-command-list').textContent(),/Bob private/);
 assert.match(await pageB.locator('#tenant-command-list').textContent(),/Bob private/);assert.doesNotMatch(await pageB.locator('#tenant-command-list').textContent(),/Alice private/);
 assert.equal(await pageA.locator('#tenant-connect').isVisible(),true);assert.equal(await pageB.locator('#tenant-connect').isVisible(),false);
 assert.equal(await pageB.locator('#tenant-redirect').inputValue(),b.host+'/api/integrations/twitch/callback');
 assert.equal(await pageA.locator('a[href^="/admin/integrations"]').count(),0);
 // Independent typed point-drop status: exact local-only consent and no peer draft changes.
 const pdA=pageA.locator('.point-drop-status-command'),pdB=pageB.locator('.point-drop-status-command'),pdBefore=requests.length;
 await pdA.locator('summary').click();assert.equal(await pdA.getByRole('button',{name:'Állapotparancs előnézete'}).isDisabled(),true);
 await pdA.getByLabel(/Engedélyezem az összesített pontesőállapot/u).check();await pdA.getByLabel(/hitelesített saját csatorna moderátorai/u).check();await pdA.getByRole('button',{name:'Állapotparancs előnézete'}).click();await pdA.getByRole('button',{name:'Piszkozat módosításának megerősítése'}).click();
 const pd=JSON.parse(await pageA.locator('#draft').inputValue()).commands[0];assert.equal(pd.pointDropStatusDisclosure,true);assert.equal(pd.enabled,false);assert.deepEqual(pd.roles,{anyOf:['owner','moderator'],allOf:[],noneOf:[],ownerBypass:false});assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].pointDropStatusDisclosure,undefined);assert.equal(a.draft.commands[0].pointDropStatusDisclosure,undefined);assert.equal(requests.length,pdBefore);assert.equal(await pdB.count(),1);
 await pageA.locator('#reload').click();await pageA.waitForFunction(()=>!document.getElementById('save').disabled&&JSON.parse(document.getElementById('draft').value).commands[0].template==='Alice private');
 // Independent typed own reward status: exact local-only consent and no peer draft changes.
 const rsA=pageA.locator('.reward-status-command'),rsB=pageB.locator('.reward-status-command'),rsBefore=requests.length;
 await rsA.locator('summary').click();assert.equal(await rsA.getByRole('button',{name:'Beváltásállapot előnézete'}).isDisabled(),true);
 await rsA.getByLabel(/Engedélyezem, hogy a néző saját/u).check();await rsA.getByRole('button',{name:'Beváltásállapot előnézete'}).click();await rsA.getByRole('button',{name:'Piszkozat módosításának megerősítése'}).click();
 const rs=JSON.parse(await pageA.locator('#draft').inputValue()).commands[0];assert.equal(rs.rewardStatusDisclosure,true);assert.equal(rs.enabled,false);assert.deepEqual(rs.roles,{anyOf:[],allOf:[],noneOf:[],ownerBypass:false});assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].rewardStatusDisclosure,undefined);assert.equal(a.draft.commands[0].rewardStatusDisclosure,undefined);assert.equal(requests.length,rsBefore);assert.equal(await rsB.count(),1);
 await pageA.locator('#reload').click();await pageA.waitForFunction(()=>!document.getElementById('save').disabled&&JSON.parse(document.getElementById('draft').value).commands[0].template==='Alice private');
 // Quote choices are exact and isolated. The selection only changes the local disabled draft.
 const quoteA=pageA.locator('.quote-command-binding'),quoteB=pageB.locator('.quote-command-binding'),qBefore=requests.length;
 await quoteA.locator('summary').click();await quoteB.locator('summary').click();
 await quoteA.getByRole('button',{name:'Idézetek betöltése'}).click();await quoteB.getByRole('button',{name:'Idézetek betöltése'}).click();
 await quoteA.getByLabel('Alice idézet · v2').check();await quoteB.getByLabel('Bob idézet · v3').waitFor();
 assert.equal(await quoteA.getByLabel('Bob idézet · v3').count(),0);
 await quoteA.getByLabel(/kijelölt verziók szövege/iu).check();await quoteA.getByRole('button',{name:'Piszkozat előnézete'}).click();
 await quoteA.getByRole('button',{name:'Kikapcsolt piszkozatba'}).click();
 const q=JSON.parse(await pageA.locator('#draft').inputValue()).commands[0];assert.deepEqual(q.quoteBinding,{quotes:[{quoteId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',revision:2}],discloseToChat:true});assert.equal(q.enabled,false);
 assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].quoteBinding,undefined);assert.equal(a.draft.commands[0].quoteBinding,undefined);
 assert.ok(requests.slice(qBefore).every(r=>r.action==='quotes'&&r.method==='GET'));
 await pageA.locator('#reload').click();await pageA.waitForFunction(()=>!document.getElementById('save').disabled&&JSON.parse(document.getElementById('draft').value).commands[0].template==='Alice private');
 // The counter binding uses only an explicit, same-origin name selection.
 const counterPanel=pageA.locator('.command-counter-binding').first(),counterPanelB=pageB.locator('.command-counter-binding').first();
 await counterPanel.locator('summary').click();await counterPanelB.locator('summary').click();
 const counterBefore=requests.length;
 await counterPanel.getByRole('button',{name:'Saját számlálók kiválasztása'}).click();await counterPanelB.getByRole('button',{name:'Saját számlálók kiválasztása'}).click();
 const selA=counterPanel.getByLabel('Parancshoz kötött számláló'),selB=counterPanelB.getByLabel('Parancshoz kötött számláló');
 await selA.locator('option[value=alice_wins]').waitFor({state:'attached'});await selB.locator('option[value=bob_wins]').waitFor({state:'attached'});
 assert.equal(await selA.locator('option[value=bob_wins]').count(),0);assert.equal(await selB.locator('option[value=alice_wins]').count(),0);
 await selA.selectOption('alice_wins');const bind=counterPanel.getByRole('button',{name:'Kötés alkalmazása a piszkozatban'});assert.equal(await bind.isDisabled(),true);
 await counterPanel.getByLabel('Engedélyezem a számláló értékének megjelenítését a Twitch chatben').check();await bind.click();
 const bound=JSON.parse(await pageA.locator('#draft').inputValue()).commands[0];assert.deepEqual(bound.counterBinding,{counterId:'alice_wins',discloseToChat:true});assert.equal(bound.enabled,false);assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].counterBinding,undefined);
 assert.ok(requests.slice(counterBefore).every(r=>r.action==='named-counters'&&r.method==='GET'));assert.equal(a.draft.commands[0].counterBinding,undefined);
 await pageA.locator('#reload').click();await pageA.waitForFunction(()=>!document.getElementById('save').disabled&&JSON.parse(document.getElementById('draft').value).commands[0].template==='Alice private');
 const mutationPanel=pageA.locator('.command-counter-mutation').first();await mutationPanel.locator('summary').click();const mutationBefore=requests.length;
 await mutationPanel.getByRole('button',{name:'Saját módosítható számlálók lekérése'}).click();const mutationSelector=mutationPanel.getByLabel('Módosítandó saját számláló');
 await mutationSelector.locator('option[value=alice_wins]').waitFor({state:'attached'});assert.equal(await mutationSelector.locator('option[value=bob_wins]').count(),0);
 await mutationSelector.selectOption('alice_wins');await mutationPanel.getByLabel('Fix számlálóművelet').selectOption('reset');
 const mutationApply=mutationPanel.getByRole('button',{name:'Tulajdonosi művelet alkalmazása a piszkozatban'});assert.equal(await mutationApply.isDisabled(),true);
 await mutationPanel.getByLabel('Engedélyezem a tulajdonosi parancs fix számlálómódosítását').check();await mutationApply.click();
 const mutation=JSON.parse(await pageA.locator('#draft').inputValue()).commands[0];assert.deepEqual(mutation.counterMutation,{counterId:'alice_wins',operation:'reset',argument:null,confirmed:true});assert.deepEqual(mutation.roles,{anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:false});assert.equal(mutation.enabled,false);
 assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].counterMutation,undefined);assert.ok(requests.slice(mutationBefore).every(r=>r.action==='named-counters'&&r.method==='GET'));assert.equal(a.draft.commands[0].counterMutation,undefined);
 await pageA.locator('#reload').click();await pageA.waitForFunction(()=>!document.getElementById('save').disabled&&JSON.parse(document.getElementById('draft').value).commands[0].template==='Alice private');

 // Native UTC picker stores an exact fixed target in a disabled local draft.
 await pageA.locator('#tenant-command-open').click();await pageA.locator('#tenant-command-trigger').fill('countdown_local');await pageA.locator('#tenant-command-template').fill('Hátra: {{time.until}}');await pageA.locator('#tenant-add-command').click();
 const timeCard=pageA.locator('#tenant-command-list article').last();const timePanel=timeCard.locator('.command-time-target');await timePanel.evaluate(n=>n.addEventListener('toggle',e=>e.stopImmediatePropagation(),true));await timePanel.locator('summary').click();
 await timePanel.getByLabel('Rögzített célidő UTC').fill('2026-12-31T23:59');await timePanel.getByRole('button',{name:'Célidő alkalmazása a piszkozatban'}).click();
 const temporal=JSON.parse(await pageA.locator('#draft').inputValue()).commands.at(-1);assert.equal(temporal.timeTarget,'2026-12-31T23:59:00Z');assert.equal(temporal.enabled,false);assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands.length,1);assert.equal(a.draft.commands.length,1);
 await pageA.locator('#reload').click();await pageA.waitForFunction(()=>!document.getElementById('save').disabled&&JSON.parse(document.getElementById('draft').value).commands.length===1);
 // Self followage disclosure remains a disabled local draft on Alice, with no network or other tenant effect.
 const followBefore=requests.length,followCard=pageA.locator('#tenant-command-list article').first(),followPanel=followCard.locator('.command-follow-age');
 await followPanel.evaluate(n=>n.addEventListener('toggle',e=>e.stopImmediatePropagation(),true));await followPanel.locator('summary').click();
 const followApply=followPanel.getByRole('button',{name:'Saját követési idő parancs alkalmazása'});assert.equal(await followApply.isDisabled(),true);
 await followPanel.getByLabel('Engedélyezem a kérdező saját követési időtartamának chatbeli megjelenítését.').check();await followApply.click();
 const followed=JSON.parse(await pageA.locator('#draft').inputValue()).commands[0];assert.equal(followed.followAgeDisclosure,true);assert.equal(followed.enabled,false);assert.equal(followed.replyMode,'reply');
 assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].followAgeDisclosure,undefined);assert.equal(a.draft.commands[0].followAgeDisclosure,undefined);assert.equal(requests.length,followBefore);
 assert.equal(await followCard.getByRole('checkbox',{name:'Nyilvános parancslistában szerepelhet'}).isDisabled(),true);
 await pageA.locator('#reload').click();await pageA.waitForFunction(()=>!document.getElementById('save').disabled&&JSON.parse(document.getElementById('draft').value).commands.length===1);
 const optInA=pageA.getByRole('checkbox',{name:'Nyilvános parancslistában szerepelhet'}),optInB=pageB.getByRole('checkbox',{name:'Nyilvános parancslistában szerepelhet'});
 assert.equal(await optInA.isChecked(),false);assert.equal(await optInB.isChecked(),false);
 const beforePublic=requests.length;await optInA.click();assert.equal(JSON.parse(await pageA.locator('#draft').inputValue()).commands[0].publicListed,true);assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].publicListed,undefined);
 await optInA.click();assert.equal(JSON.parse(await pageA.locator('#draft').inputValue()).commands[0].publicListed,undefined);assert.equal(requests.length,beforePublic);
 await pageA.getByText('Nyilvános parancslista összeállítása',{exact:true}).click();
 await pageA.getByRole('button',{name:'Parancslista előnézete'}).click();await pageA.getByRole('checkbox',{name:'Listázás: !hello'}).check();
 assert.equal(JSON.parse(await pageA.locator('#draft').inputValue()).commands[0].publicListed,undefined);
 await pageA.getByRole('button',{name:'Listázási kijelölések alkalmazása a piszkozatban'}).click();assert.equal(JSON.parse(await pageA.locator('#draft').inputValue()).commands[0].publicListed,true);
 assert.equal(JSON.parse(await pageB.locator('#draft').inputValue()).commands[0].publicListed,undefined);await optInA.click();assert.equal(JSON.parse(await pageA.locator('#draft').inputValue()).commands[0].publicListed,undefined);
 assert.equal(requests.length,beforePublic);
 assert.equal(await pageA.locator('#tenant-command-dialog').isVisible(),false);
 await pageA.locator('#tenant-command-open').click();
 assert.equal(await pageA.locator('#tenant-command-dialog').isVisible(),true);
 const beforeCancel=await pageA.locator('#draft').inputValue(),beforeCancelRequests=requests.length;
 await pageA.locator('#tenant-command-trigger').fill('elvetett');await pageA.keyboard.press('Escape');
 assert.equal(await pageA.locator('#tenant-command-dialog').isVisible(),false);
 assert.equal(await pageA.locator('#draft').inputValue(),beforeCancel);assert.equal(requests.length,beforeCancelRequests);
 await pageA.locator('#tenant-command-open').click();
 assert.equal(await pageA.locator('#tenant-command-trigger').inputValue(),'');
 await pageA.locator('#tenant-command-trigger').fill('hello');await pageA.locator('#tenant-command-template').fill('Duplicate');await pageA.locator('#tenant-add-command').click();
 assert.match(await pageA.locator('#tenant-command-dialog-feedback').textContent(),/foglalt/);
 assert.equal(await pageA.locator('#tenant-command-dialog').isVisible(),true);
 assert.equal(await pageA.locator('#draft').inputValue(),beforeCancel);
 await pageA.locator('#tenant-command-trigger').fill('szia');await pageA.locator('#tenant-command-template').fill('A new response');await pageA.locator('#tenant-add-command').click();
 assert.equal(await pageA.locator('#tenant-command-dialog').isVisible(),false);
 await pageA.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='true'&&document.getElementById('managed-command-activate').disabled);
 // Edit the new command without touching the other tenant's colliding hello.
 const newCommand=pageA.locator('#tenant-command-list article').last();await newCommand.getByRole('button',{name:'Szerkesztés',exact:true}).click();
 await pageA.locator('#tenant-command-policy summary').click();await pageA.locator('#tenant-command-aliases').fill('szalut, SZERVUSZ');
 await pageA.locator('#tenant-command-availability').selectOption('live');await pageA.locator('#tenant-command-reply-mode').selectOption('reply');await pageA.locator('#tenant-command-global-cooldown').fill('45');await pageA.locator('#tenant-command-user-cooldown').fill('90');
 await pageA.locator('#tenant-command-role-anyOf-vip').check();await pageA.locator('#tenant-command-role-noneOf-founder').check();
 for(const name of ['user.roles','args.count','args.mention','stream.title','stream.category_id','user.login','user.id','channel.id','command.invoked','clock.utc_iso','clock.budapest_time','clock.utc_date_hu','clock.utc_time_hu','clock.utc_date_en','clock.utc_time_en','clock.budapest_date_hu','clock.budapest_time_hu','clock.budapest_date_en','clock.budapest_time_en']){await pageA.locator('#tenant-command-template').fill('Preview ');await pageA.locator('#tenant-command-variable').selectOption(name);await pageA.locator('#tenant-command-insert-variable').click();assert.equal(await pageA.locator('#tenant-command-template').inputValue(),'Preview {{'+name+'}}');}
 await pageA.locator('#tenant-command-template').fill('A new response ');await pageA.locator('#tenant-command-variable').selectOption('user.display_name');await pageA.locator('#tenant-command-insert-variable').click();await pageA.locator('#tenant-add-command').click();
 assert.match(await newCommand.textContent(),/A new response.*user.display_name.*szalut.*szervusz.*Csak élő adásban.*45 mp.*90 mp.*VIP.*Alapító/);
 await newCommand.getByRole('button',{name:'Másolás letiltva',exact:true}).click();await pageA.locator('#tenant-command-filter').selectOption('disabled');assert.equal(await pageA.locator('#tenant-command-list article').count(),1);assert.match(await pageA.locator('#tenant-command-list article').textContent(),/szia-masolat/);
 assert.doesNotMatch(await pageA.locator('#tenant-command-list article').textContent(),/Aliasok:/);await pageA.locator('#tenant-command-list article').getByRole('button',{name:'Eltávolítás',exact:true}).click();await pageA.locator('#tenant-command-filter').selectOption('all');assert.equal(a.draft.commands.length,1);assert.equal(b.draft.commands.length,1);

 await pageA.locator('#tenant-timer-open').click();
 assert.equal(await pageA.locator('#tenant-timer-dialog').isVisible(),true);
 await pageA.locator('#tenant-timer-message').fill('Timer A');await pageA.locator('#tenant-add-timer').click();assert.equal(await pageA.locator('#tenant-timer-dialog').isVisible(),false);
 assert.match(await pageA.locator('#tenant-timer-list').textContent(),/Timer A/);
 const timerCard=pageA.locator('#tenant-timer-list article').first();
 await timerCard.getByRole('button',{name:'Szerkesztés',exact:true}).click();await pageA.locator('#tenant-timer-minutes').fill('23');await pageA.locator('#tenant-timer-message').fill('Timer A edited');await pageA.locator('#tenant-timer-live').selectOption('live-only');await pageA.locator('#tenant-add-timer').click();
 assert.match(await timerCard.textContent(),/23 perc.*Timer A edited.*Csak élő adásban/);
 await timerCard.getByRole('button',{name:'Másolás letiltva',exact:true}).click();assert.equal(await pageA.locator('#tenant-timer-list article').count(),2);
 await pageA.locator('#tenant-timer-filter').selectOption('disabled');assert.match(await pageA.locator('#tenant-timer-count').textContent(),/1 \/ 2/);assert.match(await pageA.locator('#tenant-timer-list article').textContent(),/Letiltva/);
 await pageA.locator('#tenant-timer-search').fill('BoB');assert.equal(await pageA.locator('#tenant-timer-list article').count(),0);
 await pageA.locator('#tenant-timer-search').fill('TIMER A EDITED');assert.equal(await pageA.locator('#tenant-timer-list article').count(),1);
 await pageA.locator('#tenant-timer-list article').getByRole('button',{name:'Eltávolítás',exact:true}).click();await pageA.locator('#tenant-timer-filter').selectOption('all');await pageA.locator('#tenant-timer-search').fill('');
 assert.equal(await pageA.locator('#tenant-timer-list article').count(),1);assert.equal(await pageB.locator('#tenant-timer-list article').count(),0);assert.equal(a.draft.timers.length,0);
 await pageA.locator('#tenant-command-search').fill('!hello');assert.equal(await pageA.locator('#tenant-command-list article').count(),1);await pageA.locator('#tenant-command-search').fill('');
 assert.equal(await pageA.locator('#draft-indicator').getAttribute('data-dirty'),'true');assert.equal(await pageA.locator('#managed-command-activate').isDisabled(),true);
 const pairA=pageA.locator('#managed-command-flow-builder'),pairB=pageB.locator('#managed-command-flow-builder');
 const pairBefore=await pageA.locator('#draft').inputValue(),otherBefore=await pageB.locator('#draft').inputValue(),requestCount=requests.length;
 await pairA.locator('#managed-command-flow-trigger').fill('kozosseg');await pairA.locator('#managed-command-flow-yes').fill('Alice VIP {{user.display_name}}');
 await pairA.locator('#managed-command-flow-role').selectOption('role.vip');await pairA.locator('#managed-command-flow-no').fill('Alice viewer');await pairA.locator('#managed-command-flow-add').click();
 const pairDraft=JSON.parse(await pageA.locator('#draft').inputValue()),pc=pairDraft.commands.find(c=>c.trigger==='kozosseg'),pf=pairDraft.flows.find(f=>f.trigger.reference===pc.id);
 assert.equal(pc.enabled,false);assert.equal(pf.enabled,false);assert.equal(pc.actionRef,'flow:'+pf.id);assert.equal(await pageB.locator('#draft').inputValue(),otherBefore);assert.doesNotMatch(await pairB.textContent(),/Alice VIP/);
 await pairA.getByRole('button',{name:'Mindkettő engedélyezése'}).click();const paired=JSON.parse(await pageA.locator('#draft').inputValue());assert.equal(paired.commands.find(c=>c.id===pc.id).enabled,true);assert.equal(paired.flows.find(f=>f.id===pf.id).enabled,true);
 await pairA.getByRole('button',{name:'Pár eltávolítása'}).click();assert.equal(await pageA.locator('#draft').inputValue(),pairBefore);assert.equal(requests.length,requestCount);
 assert.match(await pageA.locator('#tenant-faq-list').textContent(),/Haladó folyamat/);assert.equal(await pageA.locator('#tenant-faq-list button').count(),0);
 await pageA.locator('#tenant-faq-open').click();
 assert.equal(await pageA.locator('#tenant-faq-dialog').isVisible(),true);
 await pageA.locator('#tenant-faq-keyword').fill('KE\u0301RDE\u0301S');await pageA.locator('#tenant-faq-message').fill('A private FAQ');await pageA.locator('#tenant-faq-apply').click();
 const faqCard=pageA.locator('#tenant-faq-list article').last();assert.match(await faqCard.textContent(),/kérdés.*A private FAQ.*Letiltva/);assert.equal(a.draft.flows.length,1);
 await faqCard.getByRole('button',{name:'Szerkesztés'}).click();await pageA.locator('#tenant-faq-message').fill('A updated FAQ');await pageA.locator('#tenant-faq-enabled').selectOption('true');await pageA.locator('#tenant-faq-apply').click();
 assert.match(await faqCard.textContent(),/A updated FAQ.*Engedélyezett/);assert.doesNotMatch(await pageB.locator('#tenant-faq-list').textContent(),/A updated FAQ/);
 await pageA.locator('#tenant-faq-search').fill('KÉRDÉS');assert.equal(await pageA.locator('#tenant-faq-list article').count(),1);await pageA.locator('#tenant-faq-filter').selectOption('disabled');assert.equal(await pageA.locator('#tenant-faq-list article').count(),0);await pageA.locator('#tenant-faq-search').fill('');await pageA.locator('#tenant-faq-filter').selectOption('all');
 await pageA.locator('#tenant-faq-open').click();
 assert.equal(await pageA.locator('#tenant-faq-dialog').isVisible(),true);
 await pageA.locator('#tenant-faq-keyword').fill('kérdés');await pageA.locator('#tenant-faq-message').fill('Duplicate');await pageA.locator('#tenant-faq-enabled').selectOption('true');await pageA.locator('#tenant-faq-apply').click();
 assert.match(await pageA.locator('#tenant-faq-dialog-feedback').textContent(),/Már van engedélyezett folyamat/);assert.equal(await pageA.locator('#tenant-faq-dialog').isVisible(),true);assert.equal(await pageA.locator('#tenant-faq-list article').count(),2);
 await pageA.locator('#tenant-faq-keyword').fill('másik');await pageA.locator('#tenant-faq-message').fill('/ban someone');await pageA.locator('#tenant-faq-apply').click();assert.equal(await pageA.locator('#tenant-faq-list article').count(),2);
 // Role and chance are exact terminal two-branch keyword graphs. A stop
 // leaf is not a second action; unsupported advanced flow stays untouched.
 await pageA.locator('#tenant-faq-kind').selectOption('role');await pageA.locator('#tenant-faq-keyword').fill('kedvezmény');await pageA.locator('#tenant-faq-role').selectOption('role.vip');
 await pageA.locator('#tenant-faq-yes-message').fill('A VIP reply');await pageA.locator('#tenant-faq-enabled').selectOption('true');await pageA.locator('#tenant-faq-apply').click();
 const roleCard=pageA.locator('#tenant-faq-list article').last();assert.match(await roleCard.textContent(),/Szerepkör: VIP.*A VIP reply.*Leállítás/);
 const graphBefore=JSON.parse(await pageA.locator('#draft').inputValue()).flows[2];assert.equal(graphBefore.nodes.length,3);assert.equal(graphBefore.edges.length,2);
 await roleCard.getByRole('button',{name:'Szerkesztés'}).click();assert.equal(await pageA.locator('#tenant-faq-kind').isDisabled(),true);
 await pageA.locator('#tenant-faq-role-value').selectOption('false');await pageA.locator('#tenant-faq-no-kind').selectOption('reply');await pageA.locator('#tenant-faq-no-message').fill('A alternative');await pageA.locator('#tenant-faq-apply').click();
 const graphAfter=JSON.parse(await pageA.locator('#draft').inputValue()).flows[2];assert.deepEqual(graphAfter.nodes.map(n=>n.id),graphBefore.nodes.map(n=>n.id));assert.deepEqual(graphAfter.edges,graphBefore.edges);assert.equal(graphAfter.nodes[0].value,false);
 await pageA.locator('#tenant-faq-open').click();
 assert.equal(await pageA.locator('#tenant-faq-dialog').isVisible(),true);
 await pageA.locator('#tenant-faq-kind').selectOption('chance');await pageA.locator('#tenant-faq-keyword').fill('szerencse');await pageA.locator('#tenant-faq-chance').fill('0');
 await pageA.locator('#tenant-faq-yes-kind').selectOption('stop');await pageA.locator('#tenant-faq-apply').click();assert.match(await pageA.locator('#status').textContent(),/Legalább az egyik ág/);
 await pageA.locator('#tenant-faq-no-kind').selectOption('reply');await pageA.locator('#tenant-faq-no-message').fill('/ban someone');await pageA.locator('#tenant-faq-apply').click();assert.equal(await pageA.locator('#tenant-faq-list article').count(),3);
 await pageA.locator('#tenant-faq-no-message').fill('A chance reply');await pageA.locator('#tenant-faq-enabled').selectOption('true');await pageA.locator('#tenant-faq-apply').click();
 assert.match(await pageA.locator('#tenant-faq-list article').last().textContent(),/0%.*Leállítás.*A chance reply/);
 await pageB.locator('#tenant-faq-open').click();
 assert.equal(await pageB.locator('#tenant-faq-dialog').isVisible(),true);
 await pageB.locator('#tenant-faq-kind').selectOption('role');await pageB.locator('#tenant-faq-keyword').fill('kedvezmény');await pageB.locator('#tenant-faq-role').selectOption('role.subscriber');await pageB.locator('#tenant-faq-yes-message').fill('B own graph');await pageB.locator('#tenant-faq-apply').click();
 assert.match(await pageB.locator('#tenant-faq-list article').last().textContent(),/B own graph/);assert.doesNotMatch(await pageA.locator('#tenant-faq-list').textContent(),/B own graph/);assert.doesNotMatch(await pageB.locator('#tenant-faq-list').textContent(),/A VIP reply|A chance reply/);
 await pageA.locator('#tenant-loyalty-enabled').selectOption('true');await pageA.locator('#tenant-loyalty-award').fill('60');await pageA.locator('#tenant-loyalty-cap').fill('50');await pageA.locator('#tenant-loyalty-apply').click();assert.match(await pageA.locator('#status').textContent(),/nem lehet nagyobb/);
 await pageA.locator('#tenant-loyalty-award').fill('3');await pageA.locator('#tenant-loyalty-interval').fill('90');await pageA.locator('#tenant-loyalty-apply').click();
 assert.match(await pageA.locator('#tenant-loyalty-summary').textContent(),/engedélyezve/);assert.equal(a.draft.loyalty.enabled,false);assert.match(await pageB.locator('#tenant-loyalty-summary').textContent(),/letiltva/);
 // Independent moderation policies: advanced rule is preserved, and an
 // existing enforce-mode draft cannot be changed through the simple editor
 // until explicitly switched to dry-run locally.
 assert.equal(await pageA.locator('#tenant-mod-list article').count(),1);assert.equal(await pageA.locator('#tenant-mod-list button').count(),0);
 assert.equal(await pageB.locator('#tenant-mod-apply').isDisabled(),true);assert.equal(await pageB.locator('#tenant-mod-dry-run').isVisible(),true);
 await pageB.locator('#tenant-mod-dry-run').click();assert.equal(await pageB.locator('#tenant-mod-apply').isDisabled(),false);assert.equal(b.draft.moderation.mode,'enforce');
 await pageA.locator('#tenant-mod-open').click();
 assert.equal(await pageA.locator('#tenant-mod-dialog').isVisible(),true);
 await pageA.locator('#tenant-mod-threshold').fill('15');await pageA.locator('#tenant-mod-secondary').fill('90');await pageA.locator('#tenant-mod-apply').click();
 const capsCard=pageA.locator('#tenant-mod-list article').last();assert.match(await capsCard.textContent(),/Letiltva/);assert.equal(a.draft.moderation.rules.length,1);
 await capsCard.getByRole('button',{name:'Szerkesztés'}).click();await pageA.locator('#tenant-mod-threshold').fill('18');await pageA.locator('#tenant-mod-enabled').selectOption('true');await pageA.locator('#tenant-mod-apply').click();assert.match(await capsCard.textContent(),/Engedélyezett.*18/);
 // Editing JSON while a structured edit is open invalidates the old edit
 // selection instead of overwriting newer values.
 await capsCard.getByRole('button',{name:'Szerkesztés'}).click();assert.equal(await pageA.locator('#tenant-mod-dialog').isVisible(),true);
 const modChange=JSON.parse(await pageA.locator('#draft').inputValue());modChange.moderation.rules[1].minLetters=19;await pageA.locator('#draft').evaluate((field,value)=>{field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));},JSON.stringify(modChange,null,2));assert.equal(await pageA.locator('#tenant-mod-dialog').isVisible(),false);
 assert.equal(await pageA.locator('#tenant-mod-cancel').isVisible(),false);assert.match(await capsCard.textContent(),/19/);
 await pageA.locator('#tenant-mod-open').click();
 assert.equal(await pageA.locator('#tenant-mod-dialog').isVisible(),true);
 await pageA.locator('#tenant-mod-kind').selectOption('link');await pageA.locator('#tenant-mod-domains').fill('https://bad.example/path');await pageA.locator('#tenant-mod-apply').click();assert.match(await pageA.locator('#status').textContent(),/érvényes hostnév/);assert.equal(await pageA.locator('#tenant-mod-list article').count(),2);
 await pageA.locator('#tenant-mod-domains').fill('EXAMPLE.COM\nbücher.de');await pageA.locator('#tenant-mod-subdomains').selectOption('true');await pageA.locator('#tenant-mod-apply').click();
 assert.match(await pageA.locator('#tenant-mod-list article').last().textContent(),/example.com, xn--bcher-kva.de/);assert.equal(await pageB.locator('#tenant-mod-list article').count(),1);
 await pageA.locator('#tenant-mod-allow-users').fill('11111\n11111');await pageA.locator('#tenant-mod-allow-apply').click();assert.match(await pageA.locator('#status').textContent(),/különböző/);
 await pageA.locator('#tenant-mod-allow-users').fill('11111\n22222');await pageA.locator('#tenant-mod-allow-apply').click();assert.equal(await pageB.locator('#tenant-mod-allow-users').inputValue(),'');
 await pageA.locator('#save').click();await pageA.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false'&&document.getElementById('draft-indicator').textContent.includes('2.'));
 assert.equal(a.revision,2);assert.equal(b.revision,1);assert.equal(a.draft.commands.length,2);assert.equal(b.draft.commands.length,1);assert.equal(a.draft.timers.length,1);assert.equal(b.draft.timers.length,0);assert.deepEqual(a.draft.loyalty,{enabled:true,award:3,dailyCap:50,minIntervalSeconds:90});assert.equal(b.draft.loyalty.enabled,false);assert.equal(a.draft.flows.length,4);assert.equal(b.draft.flows.length,1);assert.deepEqual(a.draft.flows[0],b.draft.flows[0]);assert.equal(a.draft.flows[1].trigger.reference,'kérdés');assert.equal(a.draft.flows[1].nodes[0].action.text,'A updated FAQ');assert.equal(a.draft.flows[1].enabled,true);assert.equal(a.draft.flows[2].nodes[0].kind,'condition');assert.equal(a.draft.flows[2].nodes[0].variable,'role.vip');assert.equal(a.draft.flows[2].nodes[0].value,false);assert.equal(a.draft.flows[3].nodes[0].percent,0);assert.equal(a.draft.flows[3].nodes[1].kind,'stop');assert.equal(a.draft.flows[3].nodes[2].action.text,'A chance reply');assert.equal(a.draft.moderation.mode,'dry-run');assert.deepEqual(a.draft.moderation.allowUserIds,['11111','22222']);assert.equal(a.draft.moderation.rules.length,3);assert.deepEqual(a.draft.moderation.rules[0],b.draft.moderation.rules[0]);assert.equal(a.draft.moderation.rules[1].minLetters,19);assert.equal(a.draft.moderation.rules[1].action.kind,'warn');assert.deepEqual(a.draft.moderation.rules[2].allowDomains,['example.com','xn--bcher-kva.de']);assert.equal(a.draft.moderation.rules[2].enabled,false);assert.equal(b.draft.moderation.mode,'enforce');
 await pageA.locator('#tenant-simulate').click();await pageA.waitForFunction(()=>document.getElementById('tenant-sim-result').textContent.includes('A new response'));
 assert.match(await pageA.locator('#tenant-sim-summary').textContent(),/A new response/);
 await pageA.locator('#tenant-sim-live').selectOption('offline');assert.doesNotMatch(await pageA.locator('#tenant-sim-result').textContent(),/A new response/);assert.match(await pageA.locator('#tenant-sim-summary').textContent(),/megváltozott/);
 a.historyBlocked=true;await pageA.locator('#tenant-compare-commands').click();
 await pageA.getByText('Időzítő · local-timer · parancs: missing-command · A hivatkozott parancs hiányozna.').waitFor();
 assert.match(await pageA.locator('#tenant-history-results').textContent(),/Folyamat · local-flow · parancs: inactive-command · A hivatkozott parancs letiltott lenne/);
 assert.equal(await pageA.locator('#tenant-restore-commands').isDisabled(),true);
 assert.doesNotMatch(await pageB.locator('#tenant-history-results').textContent(),/missing-command|inactive-command/);
 a.historyBlocked=false;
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
 assert.equal(a.revision,3);assert.equal(a.draft.commands.length,1);assert.equal(a.draft.commands[0].template,'Alice old release');assert.equal(a.draft.timers.length,1);assert.equal(a.draft.loyalty.enabled,true);assert.equal(a.draft.flows[1].nodes[0].action.text,'A updated FAQ');assert.equal(a.draft.flows[3].nodes[0].percent,0);assert.equal(a.draft.moderation.rules[1].minLetters,19);assert.deepEqual(a.draft.moderation.allowUserIds,['11111','22222']);
 assert.match(await pageA.locator('#tenant-timer-list').textContent(),/Timer A/);
 assert.equal(b.revision,1);assert.equal(b.draft.commands[0].template,'Bob private');
 await pageA.locator('#tenant-compare-commands').click();await pageA.getByText('A parancsok és a parancselőtag tartalma azonos.').waitFor();
 assert.equal(await pageA.locator('#tenant-restore-commands').isDisabled(),true);
 // Same exact viewer ID has independent virtual balance/history at each site.
 for(const [page,balance] of [[pageA,20],[pageB,43]]){
  await page.locator('#tenant-points-user').fill('12345');await page.locator('#tenant-points-read').click();
  await page.getByText('Tárolt egyenleg: '+balance+' virtuális pont.').waitFor();
  assert.match(await page.locator('#tenant-points-results').textContent(),/Jóváírás/);
  const held=balance===43?13:7;await page.getByText('Teljes naplózott egyenleg: '+balance+' pont · Foglalt: '+held+' pont · elkölthető: '+(balance-held)+' pont.',{exact:true}).waitFor();
 }
 assert.doesNotMatch(await pageA.locator('#tenant-points-summary').textContent(),/43 virtuális/);assert.doesNotMatch(await pageB.locator('#tenant-points-summary').textContent(),/20 virtuális/);
 await pageA.locator('#tenant-points-rank').click();await pageA.getByText('Twitch ID: 12345 · teljes: 20 pont · Foglalt: 7 pont · elkölthető: 13 pont.',{exact:true}).waitFor();
 await pageA.locator('#tenant-points-delta').fill('5');await pageA.locator('#tenant-points-reason').fill('Helyi korrekció');await pageA.locator('#tenant-points-adjust').click();
 await pageA.getByText('A naplózott korrekció egyenlege: 25 virtuális pont. Friss egyenlegért kérd le a pontnaplót.').waitFor();
 assert.equal(a.points,25);assert.equal(b.points,43);assert.equal(await pageA.locator('#tenant-points-reason').inputValue(),'');
 await pageA.locator('#tenant-points-user').fill('99999');assert.equal(await pageA.locator('#tenant-points-results').textContent(),'');
 await pageA.locator('#tenant-points-clear').click();assert.equal(await pageA.locator('#tenant-points-user').inputValue(),'');
 // The readiness flag must hide the capability and clear selected private data on reload.
 b.pointsReady=false;await pageB.locator('#reload').click();await pageB.getByText('A saját pontnapló lekérése még nem érhető el.').waitFor();
 assert.equal(await pageB.locator('#tenant-points-form').isVisible(),false);assert.equal(await pageB.locator('#tenant-points-results').textContent(),'');assert.equal(await pageB.locator('#tenant-points-user').inputValue(),'');
 assert.deepEqual(requests.filter(r=>r.method==='POST').map(r=>[r.origin,r.action]),[[a.host,'save'],[a.host,'simulate'],[a.host,'restore-managed-commands'],[a.host,'managed-points-read'],[b.host,'managed-points-read'],[a.host,'points-leaderboard'],[a.host,'points-adjust']]);
 // A revoked site can no longer display the old draft, including newly
 // added FAQ and loyalty forms; the other tenant's workspace stays usable.
 a.revoked=true;await pageA.locator('#reload').click();await pageA.getByText('Nincs ellenőrzött mentett állapot.').waitFor();
 for(const id of ['tenant-command-list','tenant-timer-list','tenant-faq-list','tenant-mod-list'])assert.equal(await pageA.locator('#'+id).textContent(),'');
 assert.equal(await pageA.locator('#draft').inputValue(),'');assert.equal(await pageA.locator('#tenant-loyalty-apply').isDisabled(),true);
 assert.equal(await pageA.locator('#tenant-faq-apply').isDisabled(),true);assert.equal(await pageA.locator('#tenant-faq-yes-message').inputValue(),'');assert.equal(await pageA.locator('#tenant-faq-kind').isDisabled(),true);assert.equal(await pageA.locator('#tenant-mod-apply').isDisabled(),true);assert.equal(await pageA.locator('#tenant-mod-allow-users').inputValue(),'');assert.match(await pageB.locator('#tenant-command-list').textContent(),/Bob private/);
 assert.equal(await pageA.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.equal(await pageB.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
 // Simulate the BFCache lifecycle while a private result is still in flight.
 // Leaving the old session must hide/clear its entire workspace, not just points.
 let releaseSimulation;b.holdSimulation=new Promise(resolve=>{releaseSimulation=resolve;});
 const pending=pageB.waitForRequest(r=>r.url().endsWith('/simulate'));
 await pageB.locator('#tenant-simulate').click();await pending;
 await pageB.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
 assert.equal(await pageB.locator('#main').isVisible(),false);
 assert.equal(await pageB.locator('#main').evaluate(el=>el.inert),true);
 assert.equal(await pageB.locator('#draft').inputValue(),'');assert.equal(await pageB.locator('#tenant-command-list').textContent(),'');
 const returned=pageB.waitForResponse(r=>r.url().endsWith('/simulate'));releaseSimulation();await returned;
 await pageB.waitForFunction(()=>document.getElementById('status').textContent.includes('újra ellenőrizni'));
 assert.doesNotMatch(await pageB.locator('#tenant-sim-result').textContent(),/Bob private/);
 // A different authorized session can own the same host after navigation.
 b.draft=draft('New session private');b.revision=2;
 const reload=pageB.waitForNavigation();await pageB.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))).catch(()=>{});await reload;
 await pageB.waitForFunction(()=>!document.getElementById('save').disabled);
 assert.equal(await pageB.locator('#main').isVisible(),true);
 assert.match(await pageB.locator('#tenant-command-list').textContent(),/New session private/);
 assert.doesNotMatch(await pageB.locator('#main').textContent(),/Bob private|Alice private/);
 assert.deepEqual(errors,[]);
});

// A deterministic DOM-event contract test, independent of Playwright's browser
// binary. It executes the real tenant script, uses IDs/options read from the
// real HTML, and checks its saved projection with the canonical server compiler.
// This is not a replacement for the mobile/native browser test above.
test('tenant beginner graph DOM contract uses verified compiler shape, isolated drafts and stale/scope fences',async()=>{
 const {runInNewContext}=await import('node:vm');
 const {register}=await import('node:module');
 register(new URL('../ts-extension-loader.mjs',import.meta.url));
 const {compileDraft,syntheticIdentity}=await import('../../src/core/chatbot-workspace.ts');
 const {compileManagedKeywordGraph}=await import('../../src/core/twitch-managed-bot-keyword-flow.ts');
 const html=await readFile(new URL('admin-tenant-chatbot.html',base),'utf8'),source=await readFile(new URL('assets/admin-chatbot-points-account.js',base),'utf8')+'\n'+await readFile(new URL('assets/admin-chatbot-points-rank.js',base),'utf8')+'\n'+await readFile(new URL('assets/admin-tenant-chatbot.js',base),'utf8');
 class Node {
  constructor(tag='div',value=''){this.tag=tag;this.defaultValue=this.value=value;this.disabled=false;this.hidden=false;this.required=false;this.dataset={};this.children=[];this.handlers={};this.text='';}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
  set textContent(value){this.text=String(value);this.children=[];}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.text='';this.children=nodes;}
  addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
  async fire(type){for(const fn of this.handlers[type]??[])await fn({preventDefault(){},target:this});}
  focus(){} select(){} setAttribute(){} before(){}
 }
 function fixture(siteId){
  const nodes=new Map();for(const m of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/gu)){
   const [,tag,id]=m;let value=/\bvalue="([^"]*)"/u.exec(m[0])?.[1]??'';
   if(tag==='select'){const body=html.slice(m.index+m[0].length).split('</select>')[0];value=/<option\b[^>]*value="([^"]*)"/u.exec(body)?.[1]??'';}
   const n=new Node(tag,value);n.disabled=/\bdisabled\b/u.test(m[0]);n.hidden=/\bhidden\b/u.test(m[0]);nodes.set(id,n);
  }
  const $=id=>{assert.ok(nodes.has(id),'DOM ID '+id+' exists in real HTML');return nodes.get(id);};
  for(const match of html.matchAll(/<form\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/form>/gu)){
   const form=$(match[1]),ids=[...match[2].matchAll(/\bid="([^"]+)"/gu)].map(x=>x[1]);form.reset=()=>{for(const id of ids){const n=$(id);if(['input','textarea','select'].includes(n.tag))n.value=n.defaultValue;}};
  }
  const state={siteId,revision:1,draft:draft(siteId+' private'),revoked:false,calls:[],reloads:0,points:siteId==='site-a'?20:43,confirm:true};
  Object.assign(state.draft.commands[0],{category:'Private group '+siteId,tags:['test','private'],locale:'hu-HU',aliases:['greeting'],roles:{anyOf:['subscriber','vip'],allOf:[],noneOf:['founder'],ownerBypass:false},globalCooldownSeconds:8,userCooldownSeconds:13,availability:'always',replyMode:'chat',pointsCost:0,actionRef:null});

  const interval={id:'shared-timer-id',revision:1,enabled:true,timezone:'Europe/Budapest',schedule:{kind:'interval',anchorAt:Date.UTC(2025,0,1),intervalSeconds:900},startAt:Date.UTC(2025,0,1),endAt:Date.UTC(2029,0,1),livePolicy:'live-only',channelId:null,gameIds:['123'],titleEquals:' Exact '+siteId+' ',quietHours:{startMinute:60,endMinute:420},activity:{windowSeconds:180,minMessages:4,minContributors:2},cooldownSeconds:60,maxLatenessSeconds:90,priority:17,rotation:{mode:'weighted',items:[{id:'shared-item-id',kind:'text',value:siteId+' timer',weight:7}]}};
  const calendar={...interval,id:'advanced-timer-id',schedule:{kind:'weekly',weekdays:[1,5],minuteOfDay:1200},rotation:{mode:'sequential',items:[{id:'other-item-id',kind:'command',value:'colliding-logical-id',weight:1}]}};
  const seed=compileDraft({...state.draft,timers:[interval,calendar]},syntheticIdentity(siteId),1);assert.ok(seed.ok);state.draft.timers=seed.draft.timers;
const lifecycle=new Map();let nextId=0;
  const fetch=async(path,options)=>{
   assert.match(path,/^\/api\/admin\/chatbot\/(status|save|managed-points-read|points-leaderboard|points-adjust)$/u);assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');state.calls.push(path.split('/').at(-1));
   const response=(status,j)=>({status,ok:status===200,json:async()=>structuredClone(j)});
   if(state.revoked)return response(403,{ok:false,error:{code:'SITE_ACCESS_DENIED'}});
   if(path.endsWith('/status')){const captured=structuredClone(state.draft);if(state.holdStatus)await state.holdStatus;return response(200,{ok:true,data:{draftRevision:state.revision,draft:captured,tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:true}});}
   if(path.endsWith('/points-leaderboard')){assert.deepEqual(JSON.parse(options.body),{});return response(200,{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',sampledAt:Date.now(),entries:[{user_id:'12345',balance:state.points,held:state.points===43?13:7,available:state.points-(state.points===43?13:7)}],hasMore:false}});}
   if(path.endsWith('/managed-points-read')){assert.deepEqual(JSON.parse(options.body),{userId:'12345'});return response(200,{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',...accountEvidence(),known:true,balance:state.points,held:state.points===43?13:7,available:state.points-(state.points===43?13:7),recent:[{kind:'earn',delta:1,balanceAfter:state.points,createdAtMs:1796550000000}],hasMore:false}});}
   if(path.endsWith('/points-adjust')){
    const value=JSON.parse(options.body);assert.deepEqual(Object.keys(value),['userId','delta','reason','sourceId','confirm']);assert.equal(value.userId,'12345');assert.equal(value.confirm,true);assert.equal(value.reason,'Javítás');
    if(state.adjustFail)return response(503,{ok:false,error:{code:'CHATBOT_STORAGE_UNAVAILABLE'}});
    state.points+=value.delta;return response(200,{ok:true,data:{status:'applied',pointsKind:'sanci_virtual',entry:{kind:'adjust',delta:value.delta,balance_after:state.points,created_at_ms:1796550000000}}});
   }
   const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body),['revision','draft']);if(body.revision!==state.revision)return response(409,{ok:false,error:{code:'REVISION_CONFLICT'}});
   const compiled=compileDraft(body.draft,syntheticIdentity(siteId),state.revision+1);assert.equal(compiled.ok,true,JSON.stringify(compiled));state.draft=compiled.draft;state.revision++;return response(200,{ok:true,data:{revision:state.revision,draft:state.draft}});
  };
  const documentEvents=new Map();
  const document={getElementById:$,createElement:tag=>new Node(tag),querySelectorAll:()=>[],addEventListener(type,fn){const listeners=documentEvents.get(type)??[];listeners.push(fn);documentEvents.set(type,listeners);},dispatchEvent(event){for(const fn of documentEvents.get(event.type)??[])fn(event);return true;}};
  runInNewContext(source,{document,setTimeout:(fn,delay)=>setTimeout(fn,delay).unref(),clearTimeout,window:{confirm:()=>state.confirm,addEventListener:(type,fn)=>lifecycle.set(type,fn)},location:{origin:'https://'+siteId+'.test',href:'https://'+siteId+'.test/admin/chatbot',replace(){},assign(){},reload(){state.reloads++;}},history:{replaceState(){}},CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},URL,fetch,crypto:{randomUUID:()=>`12345678-1234-4123-a123-${String(++nextId).padStart(12,'0')}`},navigator:{},console});
  const set=async(id,value,event)=>{$(id).value=value;if(event)await $(id).fire(event);};
  const read=()=>JSON.parse($('draft').value);
  const card=i=>$('tenant-faq-list').children[i];
  const edit=async i=>{const walk=n=>[n,...n.children.flatMap(walk)];const b=walk(card(i)).find(n=>n.tag==='button'&&n.textContent==='Szerkesztés');assert.ok(b);await b.fire('click');};
  return {state,$,set,read,card,edit,lifecycle,submit:()=> $('tenant-faq-form').fire('submit')};
 }
 const a=fixture('site-a'),b=fixture('site-b');await new Promise(setImmediate);assert.equal(a.$('save').disabled,false);assert.equal(b.$('save').disabled,false);
 const advancedA=structuredClone(a.state.draft.flows[0]),advancedB=structuredClone(b.state.draft.flows[0]);
 for(const [f,mode,message] of [[a,'role','A private reply'],[b,'chance','B private reply']]){
  await f.set('tenant-faq-kind',mode,'change');await f.set('tenant-faq-keyword','KÉRDÉS');await f.set('tenant-faq-yes-message',message);await f.set('tenant-faq-enabled','true');
  assert.equal(f.$('tenant-faq-message').disabled,true);assert.equal(f.$('tenant-faq-branches').hidden,false);
  if(mode==='role'){await f.set('tenant-faq-role','role.vip');await f.set('tenant-faq-role-value','false');}else await f.set('tenant-faq-chance','100');
  await f.submit();assert.equal(f.read().flows.length,2);assert.equal(f.state.draft.flows.length,1);assert.equal(f.read().flows[1].trigger.reference,'kérdés');assert.equal(f.read().flows[1].nodes[2].kind,'stop');
 }
 // Deliberately colliding IDs in both tenants cannot alias data/edits.
 assert.equal(a.read().flows[1].id,b.read().flows[1].id);assert.doesNotMatch(a.$('tenant-faq-list').textContent,/B private reply/);assert.doesNotMatch(b.$('tenant-faq-list').textContent,/A private reply/);
 const before=a.read().flows[1];await a.edit(1);assert.equal(a.$('tenant-faq-kind').disabled,true);await a.set('tenant-faq-no-kind','reply','change');await a.set('tenant-faq-no-message','A alternative');await a.submit();
 assert.deepEqual(a.read().flows[1].nodes.map(n=>n.id),before.nodes.map(n=>n.id));assert.deepEqual(a.read().flows[1].edges,before.edges);
 // No all-stop graph, no slash or arbitrary token in a reply leaf.
 const savedLocal=a.$('draft').value;await a.set('tenant-faq-kind','chance','change');await a.set('tenant-faq-keyword','másik');await a.set('tenant-faq-yes-kind','stop','change');await a.submit();assert.match(a.$('status').textContent,/Legalább az egyik ág/);assert.equal(a.$('draft').value,savedLocal);
 await a.set('tenant-faq-no-kind','reply','change');await a.set('tenant-faq-no-message','{{user.id}}');await a.submit();assert.equal(a.$('draft').value,savedLocal);
 // Raw JSON edits invalidate stale form selection and preserve the later edit.
 await a.edit(1);const edited=a.read();edited.flows[1].nodes[0].value=true;await a.set('draft',JSON.stringify(edited,null,2),'input');assert.equal(a.$('tenant-faq-cancel').hidden,true);assert.equal(a.read().flows[1].nodes[0].value,true);
 for(const [f,old] of [[a,advancedA],[b,advancedB]]){
  await f.$('save').fire('click');assert.equal(f.state.revision,2);assert.equal(f.$('draft-indicator').dataset.dirty,'false');assert.deepEqual(f.state.draft.flows[0],{...old,revision:2});
  const flow=f.state.draft.flows[1],compiled=compileManagedKeywordGraph(flow,{siteId:f.state.siteId,channelId:'100',revision:2});assert.ok(compiled);assert.equal(compiled.flow.siteId,f.state.siteId);assert.equal(compiled.flow.edges.length,2);assert.equal(compiled.flow.nodes[1].action.text,f===a?'A private reply':'B private reply');
 }
 // Two-tenant timer editor: the identical IDs never alias host-local state.
 const buttonAt=(f,i,label)=>{const walk=n=>[n,...n.children.flatMap(walk)];const found=walk(f.$('tenant-timer-list').children[i]).find(n=>n.tag==='button'&&n.textContent===label);assert.ok(found,label);return found;};
 const timerBefore=structuredClone(a.state.draft.timers[0]),advancedTimer=structuredClone(a.state.draft.timers[1]),bTimers=structuredClone(b.state.draft.timers);
 assert.equal(timerBefore.id,bTimers[0].id);assert.equal(timerBefore.rotation.items[0].id,bTimers[0].rotation.items[0].id);
 assert.doesNotMatch(a.$('tenant-timer-list').textContent,/site-b timer/);assert.doesNotMatch(b.$('tenant-timer-list').textContent,/site-a timer/);
 const localBefore=a.$('draft').value,callsBefore=a.state.calls.slice();
 await a.set('tenant-command-search','SITE-A','input');assert.equal(a.$('tenant-command-count').textContent,'1 / 1 tétel');
 await a.set('tenant-command-search','site-b','input');assert.equal(a.$('tenant-command-list').children.length,0);await a.set('tenant-command-search','','input');
 await a.set('tenant-faq-search','KÉRDÉS','input');assert.equal(a.$('tenant-faq-count').textContent,'1 / 2 tétel');await a.set('tenant-faq-search','','input');
 await a.set('tenant-timer-search','SITE-A TIMER','input');assert.equal(a.$('tenant-timer-count').textContent,'1 / 2 tétel');
 await a.set('tenant-timer-filter','disabled','change');assert.equal(a.$('tenant-timer-count').textContent,'0 / 2 tétel');await a.set('tenant-timer-filter','all','change');await a.set('tenant-timer-search','','input');
 assert.equal(a.$('draft').value,localBefore);assert.deepEqual(a.state.calls,callsBefore);assert.equal(a.$('draft-indicator').dataset.dirty,'false');
 assert.doesNotMatch(a.$('tenant-timer-list').children[1].textContent,/Szerkesztés|Másolás letiltva/);
 await buttonAt(a,0,'Szerkesztés').fire('click');assert.equal(a.$('tenant-timer-message').value,'site-a timer');assert.equal(a.$('tenant-timer-title-equals').value,' Exact site-a ');assert.doesNotMatch(b.$('tenant-timer-list').textContent,/Exact site-a/);
 await a.set('tenant-timer-message','/ban someone');await a.$('tenant-timer-form').fire('submit');assert.equal(a.$('draft').value,localBefore);
 await a.set('tenant-timer-message','A edited timer');await a.set('tenant-timer-live','offline-only');await a.$('tenant-timer-form').fire('submit');assert.equal(a.$('draft').value,localBefore);assert.match(a.$('status').textContent,/pontos adáscím/);
 await a.set('tenant-timer-live','live-only');await a.set('tenant-timer-message','{{user.id}}');await a.$('tenant-timer-form').fire('submit');assert.equal(a.$('draft').value,localBefore);
 await a.set('tenant-timer-message','Játék: {{stream.game}}');await a.$('tenant-timer-form').fire('submit');assert.match(a.$('tenant-timer-list').textContent,/Játék: \{\{stream.game\}\}/);
 await buttonAt(a,0,'Szerkesztés').fire('click');assert.equal(a.$('tenant-timer-message').value,'Játék: {{stream.game}}');await a.set('tenant-timer-message','A edited timer');
 await a.set('tenant-timer-minutes','23');const beforeTitle=a.$('draft').value;await a.set('tenant-timer-title-equals','invalid\ntext');await a.$('tenant-timer-form').fire('submit');assert.equal(a.$('draft').value,beforeTitle);await a.set('tenant-timer-title-equals',' New Exact Title 🎮 ');await a.$('tenant-timer-form').fire('submit');
 const expected={...timerBefore,titleEquals:' New Exact Title 🎮 ',schedule:{...timerBefore.schedule,intervalSeconds:1380},rotation:{...timerBefore.rotation,items:[{...timerBefore.rotation.items[0],value:'A edited timer'}]}};
 assert.deepEqual(a.read().timers[0],expected);assert.deepEqual(a.read().timers[1],advancedTimer);assert.deepEqual(a.state.draft.timers[0],timerBefore);
 await buttonAt(a,0,'Másolás letiltva').fire('click');const duplicate=a.read().timers[2];assert.notEqual(duplicate.id,expected.id);assert.notEqual(duplicate.rotation.items[0].id,expected.rotation.items[0].id);
 assert.deepEqual(duplicate,{...expected,id:duplicate.id,enabled:false,rotation:{...expected.rotation,items:[{...expected.rotation.items[0],id:duplicate.rotation.items[0].id}]}});
 await buttonAt(a,0,'Szerkesztés').fire('click');await a.set('tenant-timer-title-equals','');await a.$('tenant-timer-form').fire('submit');assert.equal('titleEquals' in a.read().timers[0],false);assert.equal(a.read().timers[2].titleEquals,' New Exact Title 🎮 ');
 await a.set('tenant-timer-filter','disabled','change');assert.equal(a.$('tenant-timer-count').textContent,'1 / 3 tétel');await a.set('tenant-timer-filter','all','change');
 await buttonAt(a,0,'Szerkesztés').fire('click');const raw=a.read();raw.timers[0].priority=38;await a.set('draft',JSON.stringify(raw,null,2),'input');assert.equal(a.$('tenant-cancel-timer').hidden,true);assert.equal(a.$('tenant-timer-message').value,'');
 // Advanced command policy editor + duplication from the real normalized
 // shape. Existing unrelated metadata and timer references remain exact.
 const commandBefore=structuredClone(a.state.draft.commands[0]),bCommands=structuredClone(b.state.draft.commands),commandLocalBefore=a.$('draft').value;
 const commandButton=(f,i,label)=>{const walk=n=>[n,...n.children.flatMap(walk)];const found=walk(f.$('tenant-command-list').children[i]).find(n=>n.tag==='button'&&n.textContent===label);assert.ok(found,label);return found;};
 assert.equal(commandBefore.id,bCommands[0].id);await commandButton(a,0,'Szerkesztés').fire('click');
 assert.equal(a.$('tenant-command-aliases').value,'greeting');assert.equal(a.$('tenant-command-role-anyOf-vip').checked,true);assert.equal(a.$('tenant-command-role-noneOf-founder').checked,true);
 await a.set('tenant-command-aliases','HELLO');await a.$('tenant-command-form').fire('submit');assert.equal(a.$('draft').value,commandLocalBefore);assert.match(a.$('status').textContent,/különböző ASCII/);
 await a.set('tenant-command-aliases','hi, SZIA');a.$('tenant-command-role-allOf-founder').checked=true;await a.$('tenant-command-form').fire('submit');assert.equal(a.$('draft').value,commandLocalBefore);assert.match(a.$('status').textContent,/Ellentmondó/);
 a.$('tenant-command-role-allOf-founder').checked=false;await a.set('tenant-command-template','{{unknown}}');await a.$('tenant-command-form').fire('submit');assert.equal(a.$('draft').value,commandLocalBefore);
 await a.set('tenant-command-template','site-a reply ');await a.set('tenant-command-variable','user.display_name','change');await a.$('tenant-command-insert-variable').fire('click');assert.equal(a.$('tenant-command-template').value,'site-a reply {{user.display_name}}');
 for(const [name,note] of [['user.roles','viewer, moderator'],['args.count','→ 2'],['args.mention','mintanezo'],['user.login','tesztnezo'],['user.id','102'],['channel.id','100'],['command.invoked','parancs'],['commands.public','!info, !menetrend'],['channel.followers','1234'],['channel.subscribers','56'],['random.number','1 10'],['math.add','3 5 → 8'],['math.sub','3 5 → -2'],['math.mul','3 5 → 15'],['math.div','5 2 → 2.5'],['text.repeat','🎮🎮🎮'],['math.round','1.005 2 → 1.01'],['text.url_encode','Szia%20vil%C3%A1g'],['text.url_decode','Szia világ'],['clock.utc_iso','2026-03-29T01:30:00.000Z'],['clock.budapest_time','03:30:00'],['clock.utc_date_hu','2026. március 29.'],['clock.utc_time_hu','01:30:00'],['clock.utc_date_en','March 29, 2026'],['clock.utc_time_en','01:30:00 AM'],['clock.budapest_date_hu','2026. március 29.'],['clock.budapest_time_hu','03:30:00'],['clock.budapest_date_en','March 29, 2026'],['clock.budapest_time_en','03:30:00 AM'],['stream.uptime_human_en','1 hour 30 minutes']]){await a.set('tenant-command-variable',name,'change');assert.ok(a.$('tenant-command-variable-note').textContent.includes(note));await a.$('tenant-command-insert-variable').fire('click');assert.ok(a.$('tenant-command-template').value.includes('{{'+name+'}}'));}
 await a.set('tenant-command-template','site-a reply {{user.display_name}}');
 await a.set('tenant-command-availability','live');await a.set('tenant-command-reply-mode','reply');await a.set('tenant-command-global-cooldown','45');await a.set('tenant-command-user-cooldown','90');a.$('tenant-command-role-allOf-viewer').checked=true;
 await a.$('tenant-command-form').fire('submit');
 const expectedCommand={...commandBefore,aliases:['hi','szia'],template:'site-a reply {{user.display_name}}',availability:'live',replyMode:'reply',globalCooldownSeconds:45,userCooldownSeconds:90,roles:{ownerBypass:false,anyOf:['subscriber','vip'],allOf:['viewer'],noneOf:['founder']}};
 assert.deepEqual(a.read().commands[0],expectedCommand);assert.deepEqual(a.state.draft.commands[0],commandBefore);assert.deepEqual(b.read().commands,bCommands);
 await commandButton(a,0,'Másolás letiltva').fire('click');const commandCopy=a.read().commands[1];assert.notEqual(commandCopy.id,expectedCommand.id);assert.deepEqual(commandCopy,{...expectedCommand,id:commandCopy.id,trigger:'hello-masolat',aliases:[],enabled:false});
 await commandButton(a,0,'Másolás letiltva').fire('click');assert.equal(a.read().commands[2].trigger,'hello-masolat-2');await commandButton(a,2,'Eltávolítás').fire('click');
 await commandButton(a,0,'Szerkesztés').fire('click');const rawCommand=a.read();rawCommand.commands[0].category='Later category';await a.set('draft',JSON.stringify(rawCommand,null,2),'input');assert.equal(a.$('tenant-cancel-command').hidden,true);assert.equal(a.$('tenant-command-template').value,'');assert.equal(a.$('tenant-command-role-anyOf-vip').checked,false);
 // Timer variable picker supports context-only data without a viewer.
 await buttonAt(a,0,'Szerkesztés').fire('click');await a.set('tenant-timer-live','live-only');await a.set('tenant-timer-message','Web: ');await a.set('tenant-timer-variable','site.url','change');await a.$('tenant-timer-insert-variable').fire('click');assert.equal(a.$('tenant-timer-message').value,'Web: {{site.url}}');await a.set('tenant-timer-message','Web: {{site.url}} ');await a.set('tenant-timer-variable','stream.uptime_human_en','change');await a.$('tenant-timer-insert-variable').fire('click');assert.equal(a.$('tenant-timer-message').value,'Web: {{site.url}} {{stream.uptime_human_en}}');await a.$('tenant-timer-form').fire('submit');assert.equal(a.read().timers[0].rotation.items[0].value,'Web: {{site.url}} {{stream.uptime_human_en}}');
 await buttonAt(a,0,'Szerkesztés').fire('click');await a.set('tenant-timer-message','A edited timer {{site.url}} {{channel.name}} {{schedule.next}}');await a.$('tenant-timer-form').fire('submit');
 // All non-viewer tenant data is allowed offline, unlike live stream data.
 await a.set('tenant-timer-live','offline-only');await a.set('tenant-timer-message','{{channel.name}} {{site.url}} ');await a.set('tenant-timer-variable','schedule.next','change');await a.$('tenant-timer-insert-variable').fire('click');
 assert.equal(a.$('tenant-timer-message').value,'{{channel.name}} {{site.url}} {{schedule.next}}');await a.set('tenant-timer-variable','stream.game','change');await a.$('tenant-timer-insert-variable').fire('click');assert.doesNotMatch(a.$('tenant-timer-message').value,/stream.game/);await a.set('tenant-timer-variable','stream.uptime_human_en','change');await a.$('tenant-timer-insert-variable').fire('click');assert.doesNotMatch(a.$('tenant-timer-message').value,/stream\.uptime_human_en/);
 await a.$('tenant-timer-form').fire('submit');assert.equal(a.read().timers[3].livePolicy,'offline-only');await buttonAt(a,3,'Eltávolítás').fire('click');
 assert.deepEqual(b.state.draft.commands,bCommands);assert.deepEqual(a.state.calls,callsBefore);
 const compiledTimers=compileDraft(a.read(),syntheticIdentity('site-a'),3);assert.ok(compiledTimers.ok,JSON.stringify(compiledTimers));assert.equal(compiledTimers.draft.timers[0].priority,38);assert.equal(compiledTimers.draft.timers[0].schedule.anchorAt,timerBefore.schedule.anchorAt);assert.deepEqual(compiledTimers.draft.timers[1],{...advancedTimer,revision:3});
 assert.deepEqual(b.read().timers,bTimers);assert.deepEqual(b.state.draft.timers,bTimers);assert.deepEqual(a.state.calls,callsBefore);
 await a.$('save').fire('click');assert.equal(a.state.revision,3);assert.equal(a.$('draft-indicator').dataset.dirty,'false');assert.deepEqual(a.state.draft,compiledTimers.draft);assert.equal(a.state.draft.commands[0].category,'Later category');assert.deepEqual(b.state.draft.commands,bCommands);assert.deepEqual(b.state.draft.timers,bTimers);assert.equal(b.state.revision,2);
 // Preserve local timer edits through a conflict, then scrub private form/filter
 // copies from the revoked workspace (including a currently edited timer).
 await commandButton(a,0,'Szerkesztés').fire('click');await buttonAt(a,0,'Szerkesztés').fire('click');await a.set('tenant-timer-search','A edited timer','input');
 // Server revision conflict leaves the local draft intact but cannot overwrite
 // the later saved state. Explicit scope loss clears all private form data.
 await a.edit(1);await a.set('tenant-faq-yes-message','A stale local edit');await a.submit();const stale=a.$('draft').value;const remote=structuredClone(a.state.draft);a.state.revision=4;await a.$('save').fire('click');assert.equal(a.$('draft').value,stale);assert.deepEqual(a.state.draft,remote);assert.match(a.$('status').textContent,/időközben változott/);
 a.state.revoked=true;await a.$('reload').fire('click');assert.equal(a.$('draft').value,'');assert.equal(a.$('tenant-faq-yes-message').value,'');assert.equal(a.$('tenant-faq-kind').disabled,true);assert.equal(a.$('tenant-faq-list').children.length,0);assert.equal(a.$('tenant-timer-list').children.length,0);assert.equal(a.$('tenant-timer-search').value,'');assert.equal(a.$('tenant-timer-message').value,'');assert.equal(a.$('tenant-add-timer').disabled,true);assert.equal(a.$('tenant-command-template').value,'');assert.equal(a.$('tenant-command-role-anyOf-vip').checked,false);assert.equal(a.$('tenant-command-role-anyOf-vip').disabled,true);assert.match(b.$('tenant-faq-list').textContent,/B private reply/);
 assert.deepEqual(a.state.calls,['status','save','save','save','status']);assert.deepEqual(b.state.calls,['status','save']);
 // Discard an in-flight status response after navigation, even when it
 // contained a successfully authenticated prior-session draft. No retry.
 let release;b.state.holdStatus=new Promise(resolve=>{release=resolve;});const pending=b.$('reload').fire('click');
 assert.equal(b.state.calls.at(-1),'status');b.lifecycle.get('pagehide')({persisted:true});
 assert.equal(b.$('main').hidden,true);assert.equal(b.$('main').inert,true);assert.equal(b.$('draft').value,'');
 release();await pending;assert.equal(b.$('draft').value,'');assert.equal(b.$('tenant-command-list').textContent,'');assert.equal(b.$('save').disabled,true);
 b.lifecycle.get('pageshow')({persisted:true});assert.equal(b.state.reloads,1);assert.equal(b.$('main').hidden,true);
 assert.deepEqual(b.state.calls,['status','save','status']);
 // Separate exact managed points controls with confirmed writes and no retry.
 const c=fixture('site-a'),d=fixture('site-b');await new Promise(setImmediate);
 for(const f of [c,d]){await f.set('tenant-points-user','12345','input');await f.$('tenant-points-rank').fire('click');assert.match(f.$('tenant-points-results').textContent,new RegExp(f.state.points+' pont'));assert.match(f.$('tenant-points-results').textContent,new RegExp('elkölthető: '+(f.state.points-(f.state.points===43?13:7))+' pont'));}
 await c.set('tenant-points-delta','5');await c.set('tenant-points-reason','Javítás');c.state.confirm=false;await c.$('tenant-points-adjust').fire('click');assert.equal(c.state.points,20);assert.equal(c.state.calls.at(-1),'points-leaderboard');
 c.state.confirm=true;await c.$('tenant-points-adjust').fire('click');assert.equal(c.state.points,25);assert.equal(d.state.points,43);assert.match(c.$('tenant-points-summary').textContent,/25 virtuális/);assert.equal(c.$('tenant-points-reason').value,'');
 await c.set('tenant-points-delta','1');await c.set('tenant-points-reason','Javítás');c.state.adjustFail=true;await c.$('tenant-points-adjust').fire('click');assert.equal(c.$('tenant-points-adjust').disabled,true);const count=c.state.calls.length;
 await c.$('tenant-points-adjust').fire('click');assert.equal(c.state.calls.length,count);await c.$('tenant-points-form').fire('submit');assert.equal(c.$('tenant-points-adjust').disabled,false);
 c.state.revoked=true;await c.$('tenant-points-rank').fire('click');assert.equal(c.$('tenant-points-form').hidden,true);assert.equal(c.$('tenant-points-reason').value,'');assert.equal(c.$('tenant-points-results').textContent,'');
});

test('private leaderboard native pager in first and secondary Creator shells; own cursor, previous, stale and no write',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const allowed=new Set(['admin-chatbot.html','admin-tenant-chatbot.html','admin-chatbot.js','assets/admin-tenant-chatbot.js','assets/admin-chatbot-points-rank.js','assets/admin-chatbot-points-account.js','admin-chatbot.css','assets/admin-tenant-chatbot.css','admin-chatbot-flow.js','admin-chatbot-flow.css','admin-chatbot-controls.js','admin-chatbot-enhancements.js','admin-chatbot-health.js','admin-chatbot-import.js','admin-chatbot-simulator.js','admin-chatbot-arguments.js','admin-integrations.css','admin-stream-workspace.css','admin-managed-bot-registration.js','assets/admin-action-dialog.css','assets/admin-tenant-home.css']);
 async function open(secondary){
  const host=secondary?'https://peer-rank.test':'https://owner-rank.test',page=await browser.newPage({viewport:{width:375,height:900}}),calls=[],p=secondary?2000:1000,rows=Array.from({length:51},(_,i)=>({user_id:String(p+i),balance:100,held:0,available:100}));let stale=false,malformedWeek=false,unknownViewer=false;
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url()),path=u.pathname,action=path.split('/').at(-1);assert.equal(u.origin,host);
   if(path.startsWith('/api/')){
    if(action==='status')return route.fulfill({json:{ok:true,data:{draftRevision:1,draft:draft('Own draft'),activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],managedPointsReadAvailable:true,managedBot:{code:'tenant_disconnected'},tenantOAuthRedirectConfigured:false}}});
    if(action==='managed-points-read'||action==='points-read'){assert.equal(action,'managed-points-read');const body=route.request().postDataJSON();assert.deepEqual(body,{userId:'12345'});if(unknownViewer)return route.fulfill({json:{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',sampledAt:Date.now(),known:false,balance:null,held:null,available:null,recent:[],hasMore:false}}});const earned=secondary?500:100,weekEarn=secondary?25:10,utcEnd=Math.floor(Date.now()/86400000),days=Array.from({length:7},(_,i)=>({utcDay:utcEnd-6+i,earned:i===5?weekEarn:0,events:i===5?1:0})),activityWeek={basis:'verified_activity_earn_only',utcStartDay:utcEnd-6,utcEndDay:utcEnd,days,totalEarned:malformedWeek?5001:weekEarn,events:1,activeDays:1};return route.fulfill({json:{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',sampledAt:Date.now(),known:true,balance:1000,held:0,available:1000,recent:[{kind:'earn',delta:1,balanceAfter:1000,createdAtMs:Date.UTC(2025,0,1)}],hasMore:false,level:{pointsKind:'sanci_virtual',basis:'verified_activity_earn_only',earnedProgressCapped:earned,level:secondary?3:2,badge:secondary?'Törzstag':'Aktív',nextLevelAt:secondary?2000:500},activityWeek}}});}
    if(action==='points-leaderboard'){assert.equal(route.request().method(),'POST');assert.equal(u.search,'');const body=route.request().postDataJSON();calls.push(body);const data={scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',sampledAt:Date.now(),entries:rows.slice(0,50),hasMore:true};if(Object.keys(body).length){assert.deepEqual(body,{afterBalance:100,afterUserId:String(p+49)});data.entries=stale?[]:rows.slice(50);data.hasMore=false;if(stale)data.cursorStale=true;}return route.fulfill({json:{ok:true,data}});}
    return route.fulfill({status:404});
   }
   const file=path==='/admin/chatbot'?(secondary?'admin-tenant-chatbot.html':'admin-chatbot.html'):path.slice(1);
   if(!allowed.has(file))return route.fulfill({status:404});
   return route.fulfill({body:await readFile(new URL(file,base),'utf8'),contentType:file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(host+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);
  if(!secondary)await page.locator('#bot-points-tab').click();
  return {page,calls,p,secondary,rank:page.locator(secondary?'#tenant-points-rank':'#pointsRank'),result:page.locator(secondary?'#tenant-points-results':'#pointsResult'),summary:page.locator(secondary?'#tenant-points-summary':'#pointsResult'),stale:()=>stale=true,malformedWeek:()=>malformedWeek=true,unknownViewer:()=>unknownViewer=true};
 }
 const a=await open(false),b=await open(true);
 for(const f of [a,b]){
  await f.rank.click();await f.page.getByRole('button',{name:'Következő ranglistaoldal'}).waitFor();assert.match(await f.result.textContent(),new RegExp(String(f.p+49)));assert.doesNotMatch(await f.result.textContent(),new RegExp('Twitch ID: '+(f.p+50)));
  await f.page.getByRole('button',{name:'Következő ranglistaoldal'}).click();await f.page.getByRole('button',{name:'Előző ranglistaoldal'}).waitFor();assert.match(await f.result.textContent(),new RegExp('Twitch ID: '+(f.p+50)));assert.doesNotMatch(await f.result.textContent(),new RegExp('Twitch ID: '+f.p+'\\b'));
  await f.page.getByRole('button',{name:'Előző ranglistaoldal'}).click();await f.page.getByRole('button',{name:'Következő ranglistaoldal'}).waitFor();
  f.stale();await f.page.getByRole('button',{name:'Következő ranglistaoldal'}).click();await f.page.getByText(/lapozási pont megváltozott/u).waitFor();
  assert.equal(await f.page.getByRole('button',{name:'Következő ranglistaoldal'}).isVisible(),false);assert.deepEqual(f.calls,[{},{afterBalance:100,afterUserId:String(f.p+49)},{},{afterBalance:100,afterUserId:String(f.p+49)}]);
  await f.page.locator(f.secondary?'#tenant-points-user':'#pointsUser').fill('12345');
  if(f.secondary)await f.page.locator('#tenant-points-form').getByRole('button',{name:/lekérés|lekérése|Pontnapló|Megtekintés/u}).first().click();else await f.page.locator('#pointsRead').click();
  await f.page.getByText(/Aktivitási szint/u).waitFor();assert.match(await f.result.textContent(),f.secondary?/Törzstag.*500 \/ 2000/:/Aktív.*100 \/ 500/);assert.match(await f.result.textContent(),/Nem elkölthető egyenleg és nem nézett idő/);assert.match(await f.result.textContent(),f.secondary?/25 szerzett pont · 1 jóváírás · 1 aktív nap/:/10 szerzett pont · 1 jóváírás · 1 aktív nap/);assert.match(await f.result.textContent(),/Utolsó 7 naptári nap \(UTC, ma is\)/);
  f.malformedWeek();
  if(f.secondary)await f.page.locator('#tenant-points-form').getByRole('button',{name:/lekérés|lekérése|Pontnapló|Megtekintés/u}).first().click();else await f.page.locator('#pointsRead').click();
  await f.page.getByText(/A pontnapló nem érhető el vagy nem ellenőrizhető/u).waitFor();assert.doesNotMatch(await f.result.textContent(),/5001 szerzett pont|Utolsó 7 naptári nap/);
  f.unknownViewer();
  if(f.secondary)await f.page.locator('#tenant-points-form').getByRole('button',{name:/lekérés|lekérése|Pontnapló|Megtekintés/u}).first().click();else await f.page.locator('#pointsRead').click();
  await f.page.getByText(/Nincs tárolt pontegyenleg ennél a nézőnél/u).waitFor();assert.doesNotMatch(await f.result.textContent(),/Utolsó 7 naptári nap|Aktivitási szint/);
 }
});

test('P2.1 BR07 shared actual rank review: both authorized shells, page-only facets, exact cursor/arithmetic, sample expiry and legacy isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());const colors=new Map();
 for(const secondary of [false,true])for(const theme of ['light','dark']){
  const name=secondary?'peer':'primary',host='https://rank-review-'+name+'-'+theme+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],writes=[],errors=[],at=Date.now(),prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let sampledAt=at,mode='ok',managed=true,delayStart=null,delayRelease=null;page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(at)});
  const start=secondary?2000:1000,all=()=>Array.from({length:51},(_,i)=>({user_id:String(start+i),balance:i<3?100:80,held:i===0?10:0,available:i===0?90:i<3?100:80}));
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==host)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status')return r.fulfill({json:{ok:true,data:{draftRevision:1,draft:draft('Own draft'),activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],managedPointsReadAvailable:managed,managedBot:{code:'tenant_disconnected'},tenantOAuthRedirectConfigured:false}}});
   if(path==='/api/admin/chatbot/points-leaderboard'){assert.equal(req.method(),'POST');assert.equal(url.search,'');const body=req.postDataJSON();calls.push(body);const after=Object.keys(body).length>0;let entries=after?all().slice(50):all().slice(0,50),more=!after;if(after)assert.deepEqual(body,{afterBalance:80,afterUserId:String(start+49)});if(mode==='delay'){delayStart?.();await new Promise(resolve=>delayRelease=resolve);}if(mode==='denied')return r.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});if(mode==='order')entries.reverse();if(mode==='duplicate')entries[1].user_id=entries[0].user_id;if(mode==='field')entries[0].actorId='private';if(mode==='held')entries[0].available=999;if(mode==='id')entries[0].user_id='00';if(mode==='large')entries=all();if(mode==='sentinel')entries=entries.slice(0,49);if(mode==='cursor'&&after)entries[0].user_id=String(start+49);if(mode==='cursor-stale'&&after){entries=[];more=false;}
    const v=managed?{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',sampledAt:mode==='stale'?sampledAt-120000:mode==='future'?sampledAt+60000:sampledAt,entries,hasMore:more,...(mode==='cursor-stale'&&after?{cursorStale:true}:{})}:{pointsKind:'sanci_virtual',entries,hasMore:more};
    return r.fulfill({json:{ok:true,data:v}});
   }
   if(path.startsWith('/api/')){if(req.method()!=='GET')writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(secondary?'admin-tenant-chatbot.html':'admin-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}if(asset==='assets/admin-chatbot-points-rank.js')assert.equal(url.search,'?v=1');return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(host+'/admin/chatbot');await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForLoadState('networkidle');colors.set(name+'-'+theme,await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));if(!secondary)await page.locator('#bot-points-tab').click();
  const rank=page.locator(secondary?'#tenant-points-rank':'#pointsRank'),result=page.locator(secondary?'#tenant-points-results':'#pointsResult'),summary=page.locator(secondary?'#tenant-points-summary':'#pointsResult'),controls=page.locator(secondary?'#tenant-points-rank-controls':'#pointsRankControls'),next=controls.getByRole('button',{name:'Következő ranglistaoldal'}),previous=controls.getByRole('button',{name:'Előző ranglistaoldal'});assert.equal(calls.length,0);await rank.click();await next.waitFor();assert.match(await result.textContent(),new RegExp('Twitch ID: '+start+' · teljes: 100 pont · Foglalt: 10 pont · elkölthető: 90 pont'));assert.match(await controls.textContent(),/nem rögzített globális rang vagy nézési idő/u);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await controls.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  const q=controls.getByLabel(/Twitch ID keresése/u),min=controls.getByLabel(/Minimum teljes pont/u),max=controls.getByLabel(/Maximum teljes pont/u);await min.fill('90');assert.match(await controls.textContent(),/3 \/ 50 találat/u);await q.fill(String(start+1));assert.match(await controls.textContent(),/1 \/ 50 találat/u);assert.doesNotMatch(await result.textContent(),new RegExp('Twitch ID: '+start+' ·'));await max.fill('70');assert.match(await controls.textContent(),/Érvényes egész ponttartomány/u);assert.equal(calls.length,1);await next.click();await previous.waitFor();assert.match(await result.textContent(),new RegExp('Twitch ID: '+(start+50)));assert.doesNotMatch(await result.textContent(),new RegExp('Twitch ID: '+start+' ·'));await previous.click();await next.waitFor();
  mode='cursor';await next.click();await summary.getByText(/nem érhető el vagy nem ellenőrizhető/u).waitFor();assert.ok(!(await controls.isVisible()));mode='ok';await rank.click();await next.waitFor();mode='cursor-stale';await next.click();await summary.getByText(/lapozási pont megváltozott/u).waitFor();assert.ok(!(await controls.isVisible()));
  mode='ok';await rank.click();await next.waitFor();await page.clock.fastForward(61000);sampledAt+=61000;assert.ok(!(await controls.isVisible()));assert.match(await summary.textContent(),/lejárt/u);assert.doesNotMatch(await result.textContent(),/Twitch ID:/u);
  for(const invalid of ['order','duplicate','field','held','id','large','sentinel','stale','future']){mode=invalid;await rank.click();await summary.getByText(/nem érhető el vagy nem ellenőrizhető/u).waitFor();assert.ok(!(await controls.isVisible()));assert.doesNotMatch(await result.textContent(),/Twitch ID:/u);}
  mode='ok';await rank.click();await next.waitFor();if(!secondary&&theme==='dark'){
   await page.locator('#bot-timers-tab').click();await page.locator('#bot-points-tab').click();assert.ok(!(await controls.isVisible()));await rank.click();await next.waitFor();
   await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});assert.ok(!(await controls.isVisible()));await rank.click();await next.waitFor();await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));assert.ok(!(await controls.isVisible()));
   managed=false;await page.locator('#reload').click();await page.waitForFunction(()=>!document.getElementById('save').disabled);await rank.click();await controls.getByText(/Korábbi saját virtuális pontlista/u).waitFor();assert.ok(!(await next.isVisible()));assert.match(await controls.textContent(),/szerver-mintaidő és lapozás nem érhető el/u);managed=true;
  }
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(!(await controls.isVisible()));assert.doesNotMatch(await result.textContent(),/Twitch ID:/u);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await page.close();
 }
 for(const name of ['primary','peer'])assert.notEqual(colors.get(name+'-dark'),colors.get(name+'-light'));
});

test('P2.1 BR07 shared actual per-viewer ledger: two authorized shells, exact movement and UTC facets, freshness and legacy isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());const colors=new Map();
 for(const secondary of [false,true])for(const theme of ['light','dark']){
  const name=secondary?'peer':'primary',host='https://ledger-review-'+name+'-'+theme+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],writes=[],errors=[],at=Date.now(),prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let sampledAt=at,mode='ok',managed=true,delayStart=null,delayRelease=null;page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(at)});
  const sample=()=>{
   const end=Math.floor(sampledAt/86400000),today=end*86400000,earned=secondary?500:100,balance=secondary?43:20,held=secondary?13:7,rows=[{kind:'adjust',delta:-3,balanceAfter:balance,createdAtMs:sampledAt-100},{kind:'earn',delta:5,balanceAfter:balance+3,createdAtMs:sampledAt-100},{kind:'spend',delta:-2,balanceAfter:balance-2,createdAtMs:today-1000},{kind:'refund',delta:2,balanceAfter:balance,createdAtMs:today-8*86400000}];
   const days=Array.from({length:7},(_,i)=>({utcDay:end-6+i,earned:i===6?10:0,events:i===6?2:0}));
   const s={scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',sampledAt,known:true,balance,held,available:balance-held,recent:rows,hasMore:false,level:{pointsKind:'sanci_virtual',basis:'verified_activity_earn_only',earnedProgressCapped:earned,level:secondary?3:2,badge:secondary?'Törzstag':'Aktív',nextLevelAt:secondary?2000:500},activityWeek:{basis:'verified_activity_earn_only',utcStartDay:end-6,utcEndDay:end,days,totalEarned:10,events:2,activeDays:1}};
   if(mode==='unknown')return {scope:s.scope,pointsKind:s.pointsKind,sampledAt,known:false,balance:null,held:null,available:null,recent:[],hasMore:false};
   if(mode==='zero'){s.balance=s.held=s.available=0;s.recent=[{kind:'adjust',delta:-5,balanceAfter:0,createdAtMs:sampledAt-100}];}
   if(mode==='order')s.recent.reverse();if(mode==='sign')s.recent[2].delta=2;if(mode==='earn')s.recent[1].delta=101;if(mode==='field')s.recent[0].actorId='private';if(mode==='future-row')s.recent[0].createdAtMs=sampledAt+1;if(mode==='future')s.sampledAt=sampledAt+60000;if(mode==='stale')s.sampledAt=sampledAt-120000;if(mode==='held')s.available=999;if(mode==='week')s.activityWeek.totalEarned=100;if(mode==='week-day')s.activityWeek.utcEndDay=end-1;if(mode==='week-recent'){s.activityWeek.days[6].earned=1;s.activityWeek.days[6].events=1;s.activityWeek.totalEarned=1;s.activityWeek.events=1;}if(mode==='level')s.level.badge='Forged';if(mode==='large')s.recent=Array(21).fill(s.recent[0]);if(mode==='sentinel')s.hasMore=true;return s;
  };
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==host)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status')return r.fulfill({json:{ok:true,data:{draftRevision:1,draft:draft('Own draft'),activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],managedPointsReadAvailable:managed,managedBot:{code:'tenant_disconnected'},tenantOAuthRedirectConfigured:false}}});
   if(path==='/api/admin/chatbot/managed-points-read'){assert.equal(req.method(),'POST');assert.equal(url.search,'');const body=req.postDataJSON();assert.deepEqual(Object.keys(body),['userId']);calls.push(body.userId);if(mode==='delay'){delayStart?.();await new Promise(resolve=>delayRelease=resolve);}if(mode==='denied')return r.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});return r.fulfill({json:{ok:true,data:sample()}});}
   if(path==='/api/admin/chatbot/points-read'){assert.ok(!managed&&!secondary);assert.equal(req.method(),'POST');calls.push('legacy');return r.fulfill({json:{ok:true,data:{balance:20,held:7,available:13,history:[],pointsKind:'sanci_virtual'}}});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(secondary?'admin-tenant-chatbot.html':'admin-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}if(asset==='assets/admin-chatbot-points-account.js')assert.equal(url.search,'?v=1');return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(host+'/admin/chatbot');await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForLoadState('networkidle');colors.set(name+'-'+theme,await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));if(!secondary)await page.locator('#bot-points-tab').click();
  const read=page.locator(secondary?'#tenant-points-read':'#pointsRead'),input=page.locator(secondary?'#tenant-points-user':'#pointsUser'),result=page.locator(secondary?'#tenant-points-results':'#pointsResult'),summary=page.locator(secondary?'#tenant-points-summary':'#pointsResult'),controls=page.locator(secondary?'#tenant-points-account-controls':'#pointsAccountControls');assert.equal(calls.length,0);await input.fill('12345');await read.click();await controls.getByText(/60 mp-ig ellenőrzött saját minta/u).waitFor();assert.match(await result.textContent(),secondary?/Teljes naplózott egyenleg: 43 pont · Foglalt: 13 pont · elkölthető: 30 pont/u:/Teljes naplózott egyenleg: 20 pont · Foglalt: 7 pont · elkölthető: 13 pont/u);assert.match(await result.textContent(),/10 szerzett pont · 2 jóváírás · 1 aktív nap/u);assert.doesNotMatch(await result.textContent(),/createdAtMs|balanceAfter|actor_id/u);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await controls.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  const kind=controls.getByLabel('Pontmozgás'),time=controls.getByLabel('Időszak (UTC)');await kind.selectOption('earn');assert.match(await controls.textContent(),/1 \/ 4 találat/u);assert.match(await result.textContent(),/Jóváírás · \+5 pont/u);assert.doesNotMatch(await result.textContent(),/Helyi korrekció · -3/u);await kind.selectOption('all');await time.selectOption('today');assert.match(await controls.textContent(),/2 \/ 4 találat/u);await time.selectOption('week');assert.match(await controls.textContent(),/3 \/ 4 találat/u);assert.equal(calls.length,1);
  mode='unknown';await read.click();await summary.getByText(/Nincs tárolt pontegyenleg/u).waitFor();assert.doesNotMatch(await result.textContent(),/Aktivitási szint|Utolsó 7/u);assert.equal(await controls.locator('select').count(),0);
  mode='zero';await read.click();await controls.getByText(/60 mp-ig/u).waitFor();assert.match(await result.textContent(),/Teljes naplózott egyenleg: 0 pont/u);assert.doesNotMatch(await summary.textContent(),/Nincs tárolt/u);
  mode='ok';await read.click();await controls.getByText(/60 mp-ig/u).waitFor();await page.clock.fastForward(61000);sampledAt+=61000;assert.ok(!(await controls.isVisible()));assert.match(await summary.textContent(),/lejárt/u);assert.doesNotMatch(await result.textContent(),/Aktivitási szint/u);
  for(const invalid of ['order','sign','earn','field','future-row','future','stale','held','week','week-day','week-recent','level','large','sentinel']){mode=invalid;await read.click();await summary.getByText(/nem érhető el vagy nem ellenőrizhető/u).waitFor();assert.ok(!(await controls.isVisible()));assert.doesNotMatch(await result.textContent(),/Aktivitási szint/u);}
  mode='ok';await read.click();await controls.getByText(/60 mp-ig/u).waitFor();if(!secondary&&theme==='dark'){
   await page.locator('#bot-timers-tab').click();await page.locator('#bot-points-tab').click();assert.ok(!(await controls.isVisible()));await read.click();await controls.getByText(/60 mp-ig/u).waitFor();
   await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});assert.ok(!(await controls.isVisible()));await read.click();await controls.getByText(/60 mp-ig/u).waitFor();
   mode='delay';const started=new Promise(resolve=>delayStart=resolve);await read.click();await started;await input.fill('12346');delayRelease();mode='ok';await page.waitForLoadState('networkidle');assert.ok(!(await controls.isVisible()));assert.doesNotMatch(await result.textContent(),/Aktivitási szint/u);await input.fill('12345');await read.click();await controls.getByText(/60 mp-ig/u).waitFor();await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));assert.ok(!(await controls.isVisible()));
   managed=false;await page.locator('#reload').click();await page.waitForFunction(()=>!document.getElementById('save').disabled);await input.fill('12345');await read.click();await result.getByText(/Teljes: 20 · foglalt: 7 · elkölthető: 13/u).waitFor();assert.ok(!(await controls.isVisible()));assert.equal(calls.at(-1),'legacy');
  }
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(!(await controls.isVisible()));assert.doesNotMatch(await result.textContent(),/Aktivitási szint/u);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await page.close();
 }
 for(const name of ['primary','peer'])assert.notEqual(colors.get(name+'-dark'),colors.get(name+'-light'));
});

test('P2.1 BR09 shared sampled reward review in both actual authenticated admin shells, no provider or reward writes',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());const colors=new Map();
 for(const secondary of [false,true])for(const theme of ['light','dark']){
  const name=secondary?'peer':'primary',host='https://reward-review-'+name+'-'+theme+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],writes=[],errors=[],at=Date.now(),prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let sampledAt=at,mode='ok';page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(at)});
  const catalog={reward_id:'a',revision:2,title:name+' current',description:'new',cost:5,enabled:1,stock:0,cooldown_seconds:0,starts_at_ms:null,ends_at_ms:null,actor_id:'owner',updated_at_ms:at,claimed_stock:9};
  const claim={redemption_id:'b',platform:'twitch',user_id:'123',reward_id:'a',reward_revision:1,reward_title:name+' previous',reward_description:'old',cost:10,active_revision:1,status:'review_required',status_revision:2,actor_id:'owner',reason:'check',created_at_ms:at-10,updated_at_ms:at};
  const sample=()=>({catalog:mode==='duplicate'?[catalog,catalog]:[catalog],redemptions:[claim],pointsKind:'sanci_virtual',reservationAvailable:false,sampledAtMs:mode==='stale'?sampledAt-61000:sampledAt});
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==host)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status')return r.fulfill({json:{ok:true,data:{draftRevision:1,draft:draft('Own draft'),activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],managedPointsReadAvailable:true,managedBot:{code:'tenant_disconnected'},tenantOAuthRedirectConfigured:false}}});
   if(path==='/api/admin/chatbot/reward-list'){assert.equal(req.method(),'POST');assert.deepEqual(req.postDataJSON(),{});calls.push('list');return r.fulfill({json:{ok:true,data:sample()}});}
   if(path==='/api/admin/chatbot/reward-history'){assert.deepEqual(req.postDataJSON(),{redemptionId:'b'});calls.push('history');return r.fulfill({json:{ok:true,data:{sampledAtMs:sampledAt,history:[{status_revision:1,status:'reserved',actor_id:'viewer:123',reason:null,created_at_ms:at-10},{status_revision:2,status:'review_required',actor_id:'owner',reason:mode==='changed'?'different':'check',created_at_ms:at}]}}});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(secondary?'admin-tenant-chatbot.html':'admin-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(host+'/admin/chatbot');await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForLoadState('networkidle');colors.set(name+'-'+theme,await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));if(!secondary)await page.locator('#bot-points-tab').click();
  const refresh=secondary?page.locator('#tenant-reward-management').getByRole('button',{name:'Jutalmak frissítése'}):page.locator('#rewardRefresh');
  const current=page.getByText(name+' current',{exact:true}),previous=page.getByText(name+' previous',{exact:true}),details=page.getByRole('button',{name:'Részletek',exact:true});assert.equal(calls.length,0);
  await refresh.click();await current.waitFor();await previous.waitFor();assert.equal(calls.length,1);const search=page.getByLabel('Jutalom vagy kérés keresése');await search.fill('no match');assert.ok(!(await current.isVisible()));await search.fill('');await current.waitFor();
  await page.getByLabel('Beváltás állapota').selectOption('fulfilled');assert.ok(!(await previous.isVisible()));await page.getByLabel('Beváltás állapota').selectOption('');await previous.waitFor();
  await details.click();await page.getByText(/check/).last().waitFor();assert.equal(calls.filter(x=>x==='history').length,1);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);}
  await page.clock.fastForward(61000);sampledAt+=61000;assert.ok(!(await previous.isVisible()));assert.ok(!(await current.isVisible()));
  for(const bad of ['duplicate','stale']){mode=bad;await refresh.click();await page.waitForTimeout(100);assert.ok(!(await current.isVisible()));}
  mode='ok';await refresh.click();await current.waitFor();mode='changed';await details.click();await page.waitForTimeout(100);assert.ok(!(await current.isVisible()));
  mode='ok';await refresh.click();await current.waitFor();await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));assert.ok(!(await current.isVisible()));
  await refresh.click();await current.waitFor();await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(!(await current.isVisible()));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await page.close();
 }
 for(const name of ['primary','peer'])assert.notEqual(colors.get(name+'-dark'),colors.get(name+'-light'));
});
