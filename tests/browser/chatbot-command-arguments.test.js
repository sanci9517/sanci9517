import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const base=new URL('../../public/',import.meta.url);
const previewText='Paraméterfeltétel előnézete',applyText='Alkalmazás a piszkozatban';
async function mount(browser,siteId,tenant,limit,trigger='same',childCommand=null,childFirst=false,initialCommands=null,configurePolicy=true,initialTimers=[],genericSave=false){
 const page=await browser.newPage({viewport:{width:375,height:900}}),origin='https://'+siteId+'.test',errors=[],requests=[];page.setDefaultTimeout(6000);
 const compile=(draft,rev)=>{const c=compileDraft(draft,syntheticIdentity(siteId),rev);assert.ok(c.ok,JSON.stringify(c));return c.draft;};
 const authored={id:'same-command',trigger,category:siteId,template:trigger.includes(' ')?'Vote':'Value {{args[0]}}'},commands=initialCommands??(childCommand?(childFirst?[childCommand,authored]:[authored,childCommand]):[authored]);
 let draft=compile({...structuredClone(emptyDraft),commands,timers:initialTimers},1),revision=1;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){
   requests.push(action);
   if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{draftRevision:revision,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   assert.equal(action,'save');assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();assert.equal(body.revision,revision);
   if(!genericSave){assert.equal(body.draft.commands[0].category,siteId);assert.deepEqual(body.draft.commands[0].argumentPolicy,{fields:[{kind:'integer',required:true,min:0,max:limit}]});}draft=compile(body.draft,++revision);
   return route.fulfill({status:200,json:{ok:true,data:{draft,revision}}});
  }
  const name=u.pathname==='/admin/chatbot'?(tenant?'admin-tenant-chatbot.html':'admin-chatbot.html'):u.pathname.slice(1);
  const scripts=['admin-chatbot-arguments.js',...(tenant?['assets/admin-tenant-chatbot.js']:['admin-chatbot.js','admin-chatbot-flow.js','admin-chatbot-controls.js','admin-chatbot-enhancements.js'])];
  if(name.endsWith('.js')&&!scripts.includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#bot-commands-tab').click();
 const selectedTrigger=commands.find(command=>command.id==='same-command')?.trigger??trigger;
 const commandCard=tenant?page.locator('#tenant-command-list .bot-card').filter({has:page.getByText('!'+selectedTrigger,{exact:true})}):page.locator('#commands .command-card[data-command-id="same-command"]');
 if(!tenant)await commandCard.locator('.v3-command-open').click();
 const editor=commandCard.locator('.command-argument-editor');const open=async()=>{await editor.waitFor({state:'visible'});if(!await editor.evaluate(n=>n.open))await editor.locator('summary').click();await editor.getByLabel('Paraméterek módja').waitFor({state:'visible'});};
 const configure=async()=>{await editor.getByLabel('Paraméterek módja').selectOption('typed');await editor.getByRole('button',{name:'Paraméter hozzáadása'}).click();const typedField=editor.locator('.command-argument-fields fieldset');await typedField.waitFor({state:'visible'});assert.equal(await typedField.count(),1);await typedField.locator('label').filter({hasText:/^Típus/}).locator('select').selectOption('integer');await editor.getByLabel('Minimum (−1 000 000)').fill('0');await editor.getByLabel('Maximum (1 000 000)').fill(String(limit));await editor.getByLabel('Minta paraméterek').fill('11');};
 const preview=()=>editor.getByRole('button',{name:previewText}).click(),apply=()=>editor.getByRole('button',{name:applyText}).click(),local=async()=>JSON.parse(await page.locator('#draft').inputValue()),status=()=>editor.locator('[role=status]').textContent();
 if(configurePolicy){await open();await configure();}return {page,editor,open,configure,preview,apply,local,status,requests,errors,saved:()=>draft};
}
test('real mobile typed command authoring both tenants: local preview, exact snapshot, explicit save, no external effects',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,10),b=await mount(browser,'site-private-b',true,20);
 await a.preview();await b.preview();assert.match(await a.status(),/típusa vagy tartománya hibás/);assert.match(await b.status(),/megfelel/);
 for(const x of [a,b]){assert.deepEqual(x.requests,['status']);assert.equal((await x.local()).commands[0].argumentPolicy,undefined);await x.page.setViewportSize({width:320,height:900});assert.ok(await x.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 await a.apply();assert.equal((await a.local()).commands[0].argumentPolicy.fields[0].max,10);assert.equal(a.saved().commands[0].argumentPolicy,undefined);assert.equal((await b.local()).commands[0].argumentPolicy,undefined);assert.deepEqual(a.requests,['status']);
 // A silent same-page draft change invalidates the old preview, regardless of
 // whether the normal change/input listener had time to rebuild the editor.
 await b.page.evaluate(()=>{const n=document.getElementById('draft'),d=JSON.parse(n.value);d.commands[0].category='changed';n.value=JSON.stringify(d,null,2);});
 await b.apply();assert.equal((await b.local()).commands[0].argumentPolicy,undefined);assert.match(await b.status(),/változott/);assert.deepEqual(b.requests,['status']);
 await b.page.evaluate(()=>{const n=document.getElementById('draft'),d=JSON.parse(n.value);d.commands[0].category='site-private-b';n.value=JSON.stringify(d,null,2);n.dispatchEvent(new Event('input',{bubbles:true}));});
 // Reopen against the current draft. Native rendering may replace the card.
 if(await b.editor.evaluate(n=>n.open))await b.editor.locator('summary').click();
 await b.open();await b.configure();await b.preview();await b.apply();assert.equal((await b.local()).commands[0].argumentPolicy.fields[0].max,20);
 for(const x of [a,b]){await x.page.locator('#save').click();await x.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.deepEqual(x.requests,['status','save']);assert.ok(x.saved().commands[0].argumentPolicy);assert.deepEqual(x.errors,[]);}
 await a.open();assert.equal(await a.editor.getByLabel('Maximum (1 000 000)').inputValue(),'10');await b.open();assert.equal(await b.editor.getByLabel('Maximum (1 000 000)').inputValue(),'20');
});


test('real mobile typed two-token subcommand authoring in both shells: bounded required policy and explicit save',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,20,'info vote'),b=await mount(browser,'site-private-b',true,30,'info vote');
 for(const x of [a,b]){
  await x.preview();assert.match(await x.status(),/megfelel/);
  const field=x.editor.locator('.command-argument-fields fieldset');assert.equal(await field.count(),1);
  assert.equal(await field.getByLabel('Megadás').locator('option').count(),1);
  assert.equal(await field.getByLabel('Megadás').inputValue(),'true');
  assert.deepEqual(x.requests,['status']);assert.equal((await x.local()).commands[0].argumentPolicy,undefined);
  await x.apply();assert.equal((await x.local()).commands[0].argumentPolicy.fields.length,1);
  assert.deepEqual(x.requests,['status']);
 }
 for(const x of [a,b]){await x.page.locator('#save').click();await x.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.deepEqual(x.requests,['status','save']);assert.deepEqual(x.errors,[]);assert.equal(x.saved().commands[0].trigger,'info vote');assert.equal(x.saved().commands[0].argumentPolicy.fields[0].required,true);}
});
test('both command authoring shells reject an overlapping exact child in either draft order',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const [tenant,childFirst] of [[false,false],[false,true],[true,false],[true,true]]){
  const siteId=`collision-${tenant}-${childFirst}`,child={id:'exact-child',trigger:'info vote 3',template:'Exact child',enabled:false,roles:{anyOf:['moderator']}};
  const x=await mount(browser,siteId,tenant,20,'info vote',child,childFirst);
  await x.preview();assert.match(await x.status(),/megfelel/);
  await x.apply();assert.equal((await x.local()).commands.find(command=>command.id==='same-command').argumentPolicy,undefined);
  assert.match(await x.status(),/ütközne/);assert.deepEqual(x.requests,['status']);assert.equal(x.saved().commands.find(command=>command.id==='same-command').argumentPolicy,undefined);assert.deepEqual(x.errors,[]);
  await x.page.close();
 }
});
test('both normal command forms reject exact child creation and rename against an existing typed parent',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const makeCommands=()=>[{id:'same-command',trigger:'info vote',template:'Vote {{args[0]}}',argumentPolicy:{fields:[{kind:'choice',required:true,values:['STATUS','blue']}]},enabled:false,category:'site',availability:'always',replyMode:'chat',pointsCost:0},{id:'rename-me',trigger:'hello',template:'Hello',enabled:false,category:'site',availability:'always',replyMode:'chat',pointsCost:0}];
 for(const tenant of [false,true]){
  const siteId='reverse-create-'+tenant,x=await mount(browser,siteId,tenant,20,'info vote',null,false,makeCommands(),false),before=await x.local();
  if(tenant){await x.page.locator('#tenant-command-open').click();await x.page.locator('#tenant-command-trigger').fill('info vote STATUS');await x.page.locator('#tenant-command-template').fill('Child');await x.page.locator('#tenant-add-command').click();assert.match(await x.page.locator('#tenant-command-dialog-feedback').textContent(),/ütközik/);await x.page.locator('#tenant-cancel-command').click();}
  else{await x.page.locator('#add').click();await x.page.locator('#new-command-trigger').fill('!info vote STATUS');await x.page.locator('#new-command-template').fill('Child');await x.page.locator('.v3-command-extra-actions summary').click();await x.page.locator('#new-command-stage').click();assert.match(await x.page.locator('#new-command-feedback').textContent(),/ütközik/);await x.page.locator('#new-command-close').click();}
  assert.deepEqual(await x.local(),before);assert.deepEqual(x.requests,['status']);
  if(tenant){await x.page.locator('#tenant-command-list .bot-card').filter({hasText:'!hello'}).getByRole('button',{name:'Szerkesztés'}).click();await x.page.locator('#tenant-command-trigger').fill('info vote STATUS');await x.page.locator('#tenant-add-command').click();assert.match(await x.page.locator('#tenant-command-dialog-feedback').textContent(),/ütközik/);}
  else{const card=x.page.locator('#commands .command-card[data-command-id="rename-me"]');await card.locator('.v3-command-open').click();const trigger=card.locator('input[data-command-field="trigger"]');await trigger.fill('info vote STATUS');await trigger.dispatchEvent('change');assert.equal(await trigger.inputValue(),'hello');}
  assert.deepEqual(await x.local(),before);assert.deepEqual(x.requests,['status']);assert.deepEqual(x.errors,[]);await x.page.close();
  const parentCommands=[{id:'same-command',trigger:'info poll',template:'Poll {{args[0]}}',argumentPolicy:{fields:[{kind:'choice',required:true,values:['blue','red']}]},enabled:false,category:'site',availability:'always',replyMode:'chat',pointsCost:0},{id:'exact-child',trigger:'info vote blue',template:'Exact',enabled:false,category:'site',availability:'always',replyMode:'chat',pointsCost:0}],y=await mount(browser,'reverse-parent-rename-'+tenant,tenant,20,'info poll',null,false,parentCommands,false),parentBefore=await y.local();
  if(tenant){await y.page.locator('#tenant-command-list .bot-card').filter({hasText:'!info poll'}).getByRole('button',{name:'Szerkesztés'}).click();await y.page.locator('#tenant-command-trigger').fill('info vote');await y.page.locator('#tenant-add-command').click();assert.match(await y.page.locator('#tenant-command-dialog-feedback').textContent(),/ütközik/);}
  else{const card=y.page.locator('#commands .command-card[data-command-id="same-command"]'),toggle=card.locator('.v3-command-open');if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();const trigger=card.locator('input[data-command-field="trigger"]');await trigger.fill('info vote');await trigger.dispatchEvent('change');assert.equal(await trigger.inputValue(),'info poll');}
  assert.deepEqual(await y.local(),parentBefore);assert.deepEqual(y.requests,['status']);assert.deepEqual(y.errors,[]);await y.page.close();
 }
});
test('both normal command forms retain disjoint exact children beside typed parents',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const tenant of [false,true]){
  const siteId='reverse-disjoint-'+tenant,commands=[{id:'same-command',trigger:'info vote',template:'Vote {{args[0]}}',argumentPolicy:{fields:[{kind:'choice',required:true,values:['STATUS','blue']}]},enabled:false,category:siteId,availability:'always',replyMode:'chat',pointsCost:0}],x=await mount(browser,siteId,tenant,20,'info vote',null,false,commands,false);
  if(tenant){await x.page.locator('#tenant-command-open').click();await x.page.locator('#tenant-command-trigger').fill('info vote green');await x.page.locator('#tenant-command-template').fill('Green child');await x.page.locator('#tenant-add-command').click();}
  else{await x.page.locator('#add').click();await x.page.locator('#new-command-trigger').fill('!info vote green');await x.page.locator('#new-command-template').fill('Green child');await x.page.locator('.v3-command-extra-actions summary').click();await x.page.locator('#new-command-stage').click();}
  const saved=await x.local();assert.equal(saved.commands.length,2);assert.equal(saved.commands[1].trigger,'info vote green');assert.deepEqual(x.requests,['status']);assert.deepEqual(x.errors,[]);await x.page.close();
 }
});
test('both admin shells save unrestricted compound renames and one-token typed edits without reference false positives',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const tenant of [false,true]){
  const siteId=`positive-edit-${tenant}`,typed={id:'same-command',trigger:'hello',template:'Value {{args[0]}}',argumentPolicy:{fields:[{kind:'integer',required:true,min:0,max:20}]},enabled:false,category:siteId,availability:'always',replyMode:'chat',pointsCost:0};
  const one=await mount(browser,siteId,tenant,20,'hello',null,false,[typed],false,[],true);
  if(tenant){await one.page.locator('#tenant-command-list .bot-card').filter({hasText:'!hello'}).getByRole('button',{name:'Szerkesztés'}).click();await one.page.locator('#tenant-command-trigger').fill('welcome');await one.page.locator('#tenant-command-category').fill('Általános');await one.page.locator('#tenant-add-command').click();}
  else{const card=one.page.locator('#commands .command-card[data-command-id="same-command"]');await card.locator('input[data-command-field="trigger"]').fill('welcome');await card.locator('input[data-command-field="trigger"]').dispatchEvent('change');await one.page.locator('#commands .command-card[data-command-id="same-command"] input.command-select-item').check();await one.page.locator('#command-selection-tools').evaluate(node=>node.open=true);await one.page.locator('.command-bulk-metadata').evaluate(node=>node.open=true);await one.page.locator('#command-bulk-metadata-mode').selectOption('category');await one.page.locator('#command-bulk-metadata-value').fill('Általános');await one.page.locator('#command-bulk-metadata-apply').click();}
  assert.equal((await one.local()).commands[0].trigger,'welcome');assert.equal((await one.local()).commands[0].category,'Általános');assert.deepEqual((await one.local()).commands[0].argumentPolicy,typed.argumentPolicy);
  await one.page.locator('#save').click();await one.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.deepEqual(one.requests,['status','save']);assert.equal(one.saved().commands[0].trigger,'welcome');assert.deepEqual(one.errors,[]);await one.page.close();

  const compound={id:'same-command',trigger:'info rules',template:'A súgó',enabled:false,category:siteId,availability:'always',replyMode:'chat',pointsCost:0},two=await mount(browser,siteId+'-compound',tenant,20,'info rules',null,false,[compound],false,[],true);
  if(tenant){await two.page.locator('#tenant-command-list .bot-card').filter({hasText:'!info rules'}).getByRole('button',{name:'Szerkesztés'}).click();await two.page.locator('#tenant-command-trigger').fill('info help');await two.page.locator('#tenant-command-category').fill('Súgó');await two.page.locator('#tenant-add-command').click();}
  else{const card=two.page.locator('#commands .command-card[data-command-id="same-command"]'),triggerField=card.locator('input[data-command-field="trigger"]');await triggerField.fill('info help');await triggerField.dispatchEvent('change');await two.page.locator('#commands .command-card[data-command-id="same-command"] input.command-select-item').check();await two.page.locator('#command-selection-tools').evaluate(node=>node.open=true);await two.page.locator('.command-bulk-metadata').evaluate(node=>node.open=true);await two.page.locator('#command-bulk-metadata-mode').selectOption('category');await two.page.locator('#command-bulk-metadata-value').fill('Súgó');await two.page.locator('#command-bulk-metadata-apply').click();}
  assert.equal((await two.local()).commands[0].trigger,'info help');assert.equal((await two.local()).commands[0].category,'Súgó');
  await two.page.locator('#save').click();await two.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.deepEqual(two.requests,['status','save']);assert.equal(two.saved().commands[0].trigger,'info help');assert.deepEqual(two.errors,[]);await two.page.close();
 }
});
test('both admin shells require explicit unlisting before converting a public typed command to a typed subcommand',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const tenant of [false,true]){
  const command={id:'same-command',trigger:'hello',template:'Value {{args[0]}}',argumentPolicy:{fields:[{kind:'integer',required:true,min:0,max:20}]},publicListed:true,enabled:false,category:'site',availability:'always',replyMode:'chat',pointsCost:0};
  const x=await mount(browser,`public-convert-${tenant}`,tenant,20,'hello',null,false,[command],false,[],true),before=await x.local();
  if(tenant){await x.page.locator('#tenant-command-list .bot-card').filter({hasText:'!hello'}).getByRole('button',{name:'Szerkesztés'}).click();await x.page.locator('#tenant-command-trigger').fill('info vote');await x.page.locator('#tenant-add-command').click();assert.match(await x.page.locator('#tenant-command-dialog-feedback').textContent(),/nyilvánosnak/);}
  else{const card=x.page.locator('#commands .command-card[data-command-id="same-command"]'),field=card.locator('input[data-command-field="trigger"]');await field.fill('info vote');await field.dispatchEvent('change');assert.equal(await field.inputValue(),'hello');assert.match(await x.page.locator('#status').textContent(),/nem nyilvános/);}
  assert.deepEqual(await x.local(),before);assert.deepEqual(x.requests,['status']);assert.deepEqual(x.errors,[]);await x.page.close();
 }
});
test('compound reference guard allows an empty list and blocks a real disabled timer reference',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const tenant of [false,true]){
  const command={id:'same-command',trigger:'info rules',template:'A súgó',enabled:false,category:'site',availability:'always',replyMode:'chat',pointsCost:0},x=await mount(browser,`compound-ref-${tenant}`,tenant,20,'info rules',null,false,[command],false,[],true);
  if(tenant){await x.page.locator('#tenant-command-list .bot-card').filter({hasText:'!info rules'}).getByRole('button',{name:'Szerkesztés'}).click();await x.page.locator('#tenant-command-trigger').fill('info help');await x.page.locator('#tenant-add-command').click();assert.equal((await x.local()).commands[0].trigger,'info help');await x.page.locator('#save').click();await x.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.deepEqual(x.requests,['status','save']);}
  else{const card=x.page.locator('#commands .command-card[data-command-id="same-command"]'),field=card.locator('input[data-command-field="trigger"]');await field.fill('info help');await field.dispatchEvent('change');assert.equal((await x.local()).commands[0].trigger,'info help');await x.page.locator('#save').click();await x.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.deepEqual(x.requests,['status','save']);}
  await x.page.close();

  const y=await mount(browser,`compound-ref-block-${tenant}`,tenant,20,'info rules',null,false,[command],false,[],true);
  await y.page.evaluate(()=>{const draft=document.getElementById('draft'),value=JSON.parse(draft.value);value.timers=[{id:'disabled-reference',enabled:false,rotation:{items:[{kind:'command',value:'same-command'}]}}];draft.value=JSON.stringify(value,null,2);draft.dispatchEvent(new Event('input',{bubbles:true}));});
  if(tenant){await y.page.locator('#tenant-command-list .bot-card').filter({hasText:'!info rules'}).getByRole('button',{name:'Szerkesztés'}).click();await y.page.locator('#tenant-command-trigger').fill('info help');await y.page.locator('#tenant-add-command').click();assert.match(await y.page.locator('#tenant-command-dialog-feedback').textContent(),/időzítőből vagy folyamatból/);}
  else{const card=y.page.locator('#commands .command-card[data-command-id="same-command"]'),field=card.locator('input[data-command-field="trigger"]');await field.fill('info help');await field.dispatchEvent('change');assert.equal(await field.inputValue(),'info rules');assert.equal((await y.local()).commands[0].trigger,'info rules');}
  assert.deepEqual(y.requests,['status']);assert.deepEqual(y.errors,[]);await y.page.close();
 }
});
test('public legacy compound opt-in stays intact and typed policy requires unlisting first in both shells',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const tenant of [false,true]){
  const siteId='public-legacy-'+tenant,legacy={id:'same-command',trigger:'info vote',template:'Vote',publicListed:true,enabled:false,category:siteId,availability:'always',replyMode:'chat',pointsCost:0};
  const x=await mount(browser,siteId,tenant,20,'info vote',null,false,[legacy],false),publicCheck=x.page.locator(tenant?'.tenant-public-command-opt-in':'input[data-command-field="publicListed"]');
  assert.equal(await publicCheck.isChecked(),true);await x.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-status',{detail:{providerEventsAvailable:false,overlay:null,activationAvailable:false,broadcaster:null,bot:null,subscription:null}})));await assert.doesNotReject(()=>publicCheck.waitFor({state:'visible'}));assert.equal(await publicCheck.isDisabled(),false);
  await x.page.close();
  const typed={...legacy,publicListed:undefined,template:'Vote {{args[0]}}',argumentPolicy:{fields:[{kind:'integer',required:true,min:0,max:20}]}},y=await mount(browser,siteId+'-typed',tenant,20,'info vote',null,false,[typed],false),typedCheck=y.page.locator(tenant?'.tenant-public-command-opt-in':'input[data-command-field="publicListed"]');
  await y.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-status',{detail:{providerEventsAvailable:false,overlay:null,activationAvailable:false,broadcaster:null,bot:null,subscription:null}})));const checkboxState=await typedCheck.evaluate(node=>({checked:node.checked,disabled:node.disabled,policy:node.dataset.argumentPolicy}));assert.equal(checkboxState.checked,false,`unexpected public opt-in state tenant=${tenant} ${JSON.stringify(checkboxState)}`);assert.equal(checkboxState.disabled,true,`typed public checkbox not disabled tenant=${tenant} ${JSON.stringify(checkboxState)}`);assert.ok((await y.local()).commands[0].argumentPolicy);assert.deepEqual(y.requests,['status']);assert.deepEqual(y.errors,[]);await y.page.close();
 }
});
test('real mobile optional default authoring both shells: exact omission preview, local draft only, no peer change',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,10),b=await mount(browser,'site-private-b',true,20);
 for(const [x,v] of [[a,'7'],[b,'17']]){
  await x.editor.locator('fieldset label').filter({hasText:/^Megadás/}).locator('select').selectOption('false');await x.editor.getByLabel('1. paraméter alapértéke').fill(v);
  await x.editor.getByLabel('Minta paraméterek').fill('');await x.preview();
  assert.match(await x.status(),new RegExp('alapértékei: #1: '+v));
  assert.equal((await x.local()).commands[0].argumentPolicy,undefined);
 }
 await a.apply();assert.equal((await a.local()).commands[0].argumentPolicy.fields[0].defaultValue,'7');
 assert.equal((await b.local()).commands[0].argumentPolicy,undefined);await b.apply();
 assert.equal((await b.local()).commands[0].argumentPolicy.fields[0].defaultValue,'17');
 for(const x of [a,b]){assert.deepEqual(x.requests,['status']);assert.equal(x.saved().commands[0].argumentPolicy,undefined);assert.deepEqual(x.errors,[]);}
});
