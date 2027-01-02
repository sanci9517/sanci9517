import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const base=new URL('../../public/',import.meta.url);
const previewText='Paraméterfeltétel előnézete',applyText='Alkalmazás a piszkozatban';
async function mount(browser,siteId,tenant,limit,trigger='same',childCommand=null,childFirst=false){
 const page=await browser.newPage({viewport:{width:375,height:900}}),origin='https://'+siteId+'.test',errors=[],requests=[];
 const compile=(draft,rev)=>{const c=compileDraft(draft,syntheticIdentity(siteId),rev);assert.ok(c.ok,JSON.stringify(c));return c.draft;};
 const authored={id:'same-command',trigger,category:siteId,template:trigger.includes(' ')?'Vote':'Value {{args[0]}}'},commands=childCommand?(childFirst?[childCommand,authored]:[authored,childCommand]):[authored];
 let draft=compile({...structuredClone(emptyDraft),commands},1),revision=1;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){
   requests.push(action);
   if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{draftRevision:revision,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   assert.equal(action,'save');assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();assert.equal(body.revision,revision);
   assert.equal(body.draft.commands[0].category,siteId);assert.deepEqual(body.draft.commands[0].argumentPolicy,{fields:[{kind:'integer',required:true,min:0,max:limit}]});draft=compile(body.draft,++revision);
   return route.fulfill({status:200,json:{ok:true,data:{draft,revision}}});
  }
  const name=u.pathname==='/admin/chatbot'?(tenant?'admin-tenant-chatbot.html':'admin-chatbot.html'):u.pathname.slice(1);
  const scripts=['admin-chatbot-arguments.js',...(tenant?['assets/admin-tenant-chatbot.js']:['admin-chatbot.js','admin-chatbot-flow.js','admin-chatbot-controls.js','admin-chatbot-enhancements.js'])];
  if(name.endsWith('.js')&&!scripts.includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#bot-commands-tab').click();
 const commandCard=tenant?page.locator('#tenant-command-list .bot-card').filter({has:page.getByText('!'+trigger,{exact:true})}):page.locator('#commands .command-card[data-command-id="same-command"]');
 if(!tenant)await commandCard.locator('.v3-command-open').click();
 const editor=commandCard.locator('.command-argument-editor');const open=async()=>{await editor.waitFor({state:'visible'});if(!await editor.evaluate(n=>n.open))await editor.locator('summary').click();await editor.getByLabel('Paraméterek módja').waitFor({state:'visible'});};
 const configure=async()=>{await editor.getByLabel('Paraméterek módja').selectOption('typed');await editor.getByRole('button',{name:'Paraméter hozzáadása'}).click();const typedField=editor.locator('.command-argument-fields fieldset');await typedField.waitFor({state:'visible'});assert.equal(await typedField.count(),1);await typedField.locator('label').filter({hasText:/^Típus/}).locator('select').selectOption('integer');await editor.getByLabel('Minimum (−1 000 000)').fill('0');await editor.getByLabel('Maximum (1 000 000)').fill(String(limit));await editor.getByLabel('Minta paraméterek').fill('11');};
 const preview=()=>editor.getByRole('button',{name:previewText}).click(),apply=()=>editor.getByRole('button',{name:applyText}).click(),local=async()=>JSON.parse(await page.locator('#draft').inputValue()),status=()=>editor.locator('[role=status]').textContent();
 await open();await configure();return {page,editor,open,configure,preview,apply,local,status,requests,errors,saved:()=>draft};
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
