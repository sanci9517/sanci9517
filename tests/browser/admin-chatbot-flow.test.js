import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const base=new URL('../../public/',import.meta.url);
const repo=new URL('../../',import.meta.url);
// Run the actual authoritative server compiler in a local child rather than
// duplicate it in the fixture. The browser never contacts Twitch or D1.
function server(action,body){
 const command=`import {compileDraft,simulateDraft,syntheticIdentity} from './src/core/chatbot-workspace.ts';const raw=await Array.fromAsync(process.stdin);const {action,body}=JSON.parse(raw.join(''));const site='site-default';const revision=body.revision+1;const output=action==='save'?compileDraft(body.draft,syntheticIdentity(site),revision):simulateDraft(body.draft,site,revision,body.text,body.badges,body.liveStatus);process.stdout.write(JSON.stringify(output));`;
 return JSON.parse(execFileSync(process.execPath,['--experimental-loader','./tests/ts-extension-loader.mjs','--input-type=module','-e',command],{cwd:repo,input:JSON.stringify({action,body}),stdio:['pipe','pipe','pipe']}));
}
async function fixture(t){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:900}}),calls=[],errors=[];
 page.setDefaultTimeout(10000);page.on('pageerror',err=>errors.push(err.message));page.on('dialog',dialog=>dialog.accept());
 let deferredSimulation=null;
 let revision=0,draft={prefix:'!',commands:[{id:'hello',trigger:'hello',template:'Szia!',enabled:true,globalCooldownSeconds:10,userCooldownSeconds:30}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
 const files={'assets/admin-chatbot-command-flow.js':'text/javascript','admin-chatbot.html':'text/html','admin-chatbot.js':'text/javascript','admin-chatbot-simulator.js':'text/javascript','admin-chatbot.css':'text/css','admin-integrations.css':'text/css','admin-stream-workspace.css':'text/css','admin-chatbot-flow.js':'text/javascript','admin-chatbot-flow.css':'text/css','admin-chatbot-controls.js':'text/javascript','admin-chatbot-enhancements.js':'text/javascript','admin-chatbot-health.js':'text/javascript'};
 await page.route('https://creator.test/**',async route=>{
  const path=new URL(route.request().url()).pathname,action=path.split('/').at(-1);
  if(path.startsWith('/api/admin/chatbot/')){
   const body=route.request().method()==='POST'?route.request().postDataJSON():null;calls.push(action);
   let data;
   if(action==='status')data={draftRevision:revision,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],oauthRedirect:'https://example.test/worker/deep/path/chatbot/callback',providerEventsAvailable:false};
   else if(action==='save'||action==='simulate'){
    if(action==='simulate'&&deferredSimulation){const gate=deferredSimulation;deferredSimulation=null;gate.started();await gate.released;}
    const result=server(action,body);if(!result.ok)return route.fulfill({status:400,json:{ok:false,errors:result.errors}});
    if(action==='save'){assert.equal(revision,body.revision);revision++;draft=result.draft;data={revision,draft};}else data=result;
   }else if(action==='reward-list')data={catalog:[],redemptions:[]};
   else throw Error('Unexpected request: '+action);
   return route.fulfill({status:200,json:{ok:true,data}});
  }
  const file=path==='/admin/chatbot'?'admin-chatbot.html':path.slice(1);
  if(!files[file])return route.fulfill({status:404,body:'Not found'});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),'utf8'),contentType:files[file]});
 });
 await page.goto('https://creator.test/admin/chatbot#bot-automation');await page.locator('#cb-flow-add').waitFor();
 return {page,calls,errors,current:()=>draft,readDraft:()=>page.locator('#draft').evaluate(el=>JSON.parse(el.value)),deferNextSimulation(){let started,release;const sent=new Promise(r=>started=r),released=new Promise(r=>release=r);deferredSimulation={started,released};return {sent,release};}};
}
test('visual flow template, branches, typed fields, edit without activation and actual server compile/preview',async t=>{
 const {page,calls,errors,current,readDraft}=await fixture(t);
 const flow=page.locator('#chatbot-flow-editor');
 await flow.locator('#cb-flow-template').selectOption('role');await flow.locator('#cb-flow-add').click();
 assert.equal(await flow.locator('.cb-flow-node').count(),3);assert.equal((await readDraft()).flows[0].enabled,false);
 assert.equal(await flow.locator('#cb-flow-variable').inputValue(),'role.moderator');
 assert.equal(await flow.locator('#cb-flow-condition-value').inputValue(),'true');
 // Add a delay to the success path, then an overlay cue and a merge link.
 await flow.getByRole('button',{name:'2. Chatüzenet küldése',exact:true}).click();
 await flow.locator('#cb-flow-text').fill('Helló, <img src=x onerror=alert(1)> {{user.id}}!');
 await flow.locator('#cb-flow-new-node-kind').selectOption('delay');await flow.locator('#cb-flow-add-node').click();
 await flow.locator('#cb-flow-seconds').fill('8');
 await flow.locator('#cb-flow-new-node-kind').selectOption('action');await flow.locator('#cb-flow-add-node').click();
 await flow.locator('#cb-flow-action').selectOption('overlay.emit');
 assert.equal(await flow.locator('#cb-flow-overlay-id').inputValue(),'main');
 await flow.locator('#cb-flow-overlay-event').selectOption('milestone');
 assert.equal(await flow.locator('#cb-flow-existing-target option').count(),1); // only independent stop branch, not ancestors/self
 await flow.locator('#cb-flow-connect-existing').click();
 assert.equal(await flow.locator('.cb-flow-node').count(),5);assert.equal(await flow.locator('img').count(),0);
 const draft=await readDraft();const f=draft.flows[0];assert.equal(f.nodes.filter(n=>n.kind==='action').length,2);assert.equal(f.nodes.find(n=>n.kind==='delay').seconds,8);assert.ok(f.edges.some(e=>e.from===f.nodes[4].id&&e.to===f.nodes[2].id));
 assert.equal(calls.filter(x=>x==='save'||x==='simulate').length,0);
 await flow.locator('#cb-flow-enabled').check();
 assert.equal((await readDraft()).flows[0].enabled,true);
 await page.locator('#role').selectOption('moderator');await flow.locator('#cb-flow-simulate').click();
 await page.waitForFunction(()=>document.querySelector('#cb-flow-trace')?.textContent.includes('Szimulált'));
 assert.match(await flow.locator('#cb-flow-trace').innerText(),/Igaz|TRUE/);
 await flow.locator('#cb-flow-save').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Piszkozat mentve: 1'));
 assert.equal(current().flows[0].enabled,true);assert.ok(await page.locator('#activate').isDisabled());assert.ok(!calls.includes('activate'));
 assert.deepEqual(calls.filter(x=>['save','simulate','activate','subscribe'].includes(x)),['simulate','save']);
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:900});const size=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(size.scroll<=size.w+2,JSON.stringify(size));
 }
 assert.deepEqual(errors,[]);
});
test('flow template safety, blocked live combinations, duplicate/delete, invalid JSON preservation and load synchronization',async t=>{
 const {page,calls,errors,readDraft}=await fixture(t);const flow=page.locator('#chatbot-flow-editor');
 await flow.locator('#cb-flow-template').selectOption('raid');await flow.locator('#cb-flow-add').click();
 assert.match(await flow.innerText(),/külön EventSub-előfizetés/);assert.equal((await readDraft()).flows[0].enabled,false);
 await flow.locator('#cb-flow-trigger').selectOption('chat.keyword');assert.ok(await flow.locator('#cb-flow-enabled').isEnabled());assert.match(await flow.innerText(),/Kulcsszó/);await flow.locator('#cb-flow-reference').fill('Árvíz');await flow.locator('#cb-flow-reference').blur();assert.ok(await flow.locator('#cb-flow-enabled').isEnabled());
 await flow.locator('#cb-flow-trigger').selectOption('chat.command');await flow.locator('#cb-flow-action').selectOption('twitch.shoutout');assert.ok(await flow.locator('#cb-flow-enabled').isDisabled());
 await flow.locator('#cb-flow-duplicate').click();const copied=(await readDraft()).flows;assert.equal(copied.length,2);assert.notEqual(copied[0].id,copied[1].id);assert.equal(copied[1].enabled,false);
 await flow.locator('#cb-flow-delete').click();assert.equal((await readDraft()).flows.length,1);
 // Editing JSON/import uses the same source of truth; invalid data cannot be overwritten by the UI.
 await page.locator('#draft').evaluate(el=>{el.value='{ invalid ';el.dispatchEvent(new Event('chatbot-draft-changed'));});
 assert.match(await flow.innerText(),/JSON nem érvényes/);assert.equal(await page.locator('#draft').inputValue(),'{ invalid ');assert.equal(await flow.locator('#cb-flow-add').count(),0);
 await page.locator('#reload').click();await flow.locator('#cb-flow-add').waitFor();assert.equal((await readDraft()).flows.length,0);
 await flow.locator('#cb-flow-template').selectOption('blank');await flow.locator('#cb-flow-add').click();assert.equal(await flow.locator('#cb-flow-kind').inputValue(),'stop');
 await flow.locator('#cb-flow-kind').selectOption('chance');await flow.locator('#cb-flow-percent').fill('63');await flow.locator('#cb-flow-new-node-kind').selectOption('stop');await flow.locator('#cb-flow-add-node').click();
 const blank=(await readDraft()).flows[0];assert.equal(blank.nodes[0].percent,63);assert.equal(blank.edges[0].when,'true');assert.equal(blank.nodes[1].kind,'stop');
 assert.equal(server('save',{revision:0,draft:await readDraft()}).ok,true);assert.ok(!calls.some(x=>['save','activate','subscribe'].includes(x)));assert.deepEqual(errors,[]);
});

test('in-flight dry run never labels a newer draft as simulated',async t=>{
 const {page,deferNextSimulation,readDraft,errors}=await fixture(t);const flow=page.locator('#chatbot-flow-editor');
 await flow.locator('#cb-flow-add').click();
 const pending=deferNextSimulation();await flow.locator('#cb-flow-simulate').click();await pending.sent;
 await flow.locator('#cb-flow-text').fill('Más szöveg az újabb piszkozatban.');
 assert.match((await readDraft()).flows[0].nodes[0].action.text,/Más szöveg/);
 const response=page.waitForResponse(r=>r.url().endsWith('/simulate'));pending.release();await response;
 assert.match(await page.locator('#result').textContent(),/Nincs igazolt/);
 assert.match(await page.locator('#bot-result-summary').textContent(),/megváltozott/);
 assert.match(await flow.locator('#cb-flow-trace').innerText(),/még nincs szimuláció/);
 await flow.locator('#cb-flow-simulate').click();await page.waitForFunction(()=>document.querySelector('#cb-flow-trace')?.textContent.includes('Szimulált'));
 assert.deepEqual(errors,[]);
});
test('Power-up flow authoring exposes separate typed triggers and custom reward references without activation',async t=>{
 const {page,calls,errors,readDraft}=await fixture(t);const editor=page.locator('#chatbot-flow-editor');
 await editor.locator('#cb-flow-template').selectOption('role');await editor.locator('#cb-flow-add').click();
 await editor.locator('#cb-flow-trigger').selectOption('channel.custom_power_up_redemption.add');
 await editor.locator('#cb-flow-reference').fill('reward-demo');await editor.locator('#cb-flow-reference').blur();
 await editor.locator('#cb-flow-variable').selectOption('event.is_free');
 assert.equal(await editor.locator('#cb-flow-condition-value').inputValue(),'true');
 let f=(await readDraft()).flows[0];assert.equal(f.trigger.reference,'reward-demo');assert.equal(f.nodes[0].variable,'event.is_free');assert.equal(f.enabled,false);
 await editor.locator('#cb-flow-trigger').selectOption('channel.bits.use');assert.equal(await editor.locator('#cb-flow-reference').count(),0);
 await editor.locator('#cb-flow-variable').selectOption('event.power_up_type');
 f=(await readDraft()).flows[0];assert.deepEqual(f.trigger,{kind:'channel.bits.use'});assert.equal(f.nodes[0].variable,'event.power_up_type');assert.equal(f.enabled,false);
 assert.equal(server('save',{revision:0,draft:await readDraft()}).ok,true);assert.ok(!calls.includes('activate'));assert.deepEqual(errors,[]);
});

test('first Creator no-code role command pairs safely, edits, saves disabled and blocks collisions',async t=>{
 const {page,calls,current,readDraft,errors}=await fixture(t);
 const builder=page.locator('#managed-command-flow-builder');
 await builder.locator('#managed-command-flow-trigger').fill('kozosseg');
 await builder.locator('#managed-command-flow-role').selectOption('role.vip');
 await builder.locator('#managed-command-flow-yes').fill('VIP {{user.display_name}}');
 await builder.locator('#managed-command-flow-no').fill('Üdv néző!');
 await builder.locator('#managed-command-flow-add').click();
 let d=await readDraft();const c=d.commands.find(c=>c.trigger==='kozosseg'),f=d.flows.find(f=>f.trigger.reference===c.id);
 assert.equal(c.enabled,false);assert.equal(c.replyMode,'none');assert.equal(c.actionRef,'flow:'+f.id);assert.equal(f.enabled,false);assert.equal(f.nodes[0].variable,'role.vip');
 await builder.getByRole('button',{name:'Szerkesztés',exact:true}).click();
 await builder.locator('#managed-command-flow-yes').fill('Új VIP válasz');await builder.locator('#managed-command-flow-add').click();
 d=await readDraft();assert.equal(d.flows.find(f=>f.id===c.actionRef.slice(5)).nodes[1].action.text,'Új VIP válasz');
 await builder.getByRole('button',{name:'Mindkettő engedélyezése'}).click();d=await readDraft();assert.equal(d.commands.find(c=>c.trigger==='kozosseg').enabled,true);assert.equal(d.flows.find(f=>f.trigger.reference===c.id).enabled,true);
 await builder.getByRole('button',{name:'Mindkettő letiltása'}).click();
 await builder.locator('#managed-command-flow-trigger').fill('kozosseg');await builder.locator('#managed-command-flow-yes').fill('Duplicate');await builder.locator('#managed-command-flow-add').click();assert.match(await builder.locator('#managed-command-flow-status').textContent(),/már van/);
 await page.locator('#cb-flow-save').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Piszkozat mentve: 1'));
 assert.equal(current().commands.find(c=>c.trigger==='kozosseg').enabled,false);assert.ok(!calls.includes('activate'));assert.deepEqual(errors,[]);
});

test('ad break observation has typed duration and automatic condition, stores only disabled draft',async t=>{
 const {page,calls,errors,readDraft}=await fixture(t);const editor=page.locator('#chatbot-flow-editor');
 await editor.locator('#cb-flow-template').selectOption('role');await editor.locator('#cb-flow-add').click();
 await editor.locator('#cb-flow-trigger').selectOption('channel.ad_break.begin');
 assert.equal(await editor.locator('#cb-flow-reference').count(),0);
 await editor.locator('#cb-flow-variable').selectOption('event.ad_duration_seconds');
 await editor.locator('#cb-flow-condition-value').fill('60');await editor.locator('#cb-flow-condition-value').blur();
 let f=(await readDraft()).flows[0];assert.deepEqual(f.trigger,{kind:'channel.ad_break.begin'});assert.equal(f.nodes[0].variable,'event.ad_duration_seconds');assert.equal(f.nodes[0].value,60);assert.equal(f.enabled,false);
 await editor.locator('#cb-flow-variable').selectOption('event.ad_is_automatic');
 f=(await readDraft()).flows[0];assert.equal(f.nodes[0].variable,'event.ad_is_automatic');assert.equal(typeof f.nodes[0].value,'boolean');
 assert.equal(server('save',{revision:0,draft:await readDraft()}).ok,true);assert.ok(!calls.includes('activate'));assert.deepEqual(errors,[]);
});

test('shoutout observation exposes distinct incoming and outgoing triggers, typed counterpart and viewer count only',async t=>{
 const {page,calls,errors,readDraft}=await fixture(t);const editor=page.locator('#chatbot-flow-editor');
 await editor.locator('#cb-flow-template').selectOption('role');await editor.locator('#cb-flow-add').click();
 await editor.locator('#cb-flow-trigger').selectOption('channel.shoutout.receive');
 assert.equal(await editor.locator('#cb-flow-reference').count(),0);
 await editor.locator('#cb-flow-variable').selectOption('event.shoutout_channel_id');
 await editor.locator('#cb-flow-condition-value').fill('12345');await editor.locator('#cb-flow-condition-value').blur();
 let f=(await readDraft()).flows[0];assert.deepEqual(f.trigger,{kind:'channel.shoutout.receive'});assert.equal(f.nodes[0].value,'12345');assert.equal(f.enabled,false);
 await editor.locator('#cb-flow-trigger').selectOption('channel.shoutout.create');
 await editor.locator('#cb-flow-variable').selectOption('event.viewer_count');
 await editor.locator('#cb-flow-condition-value').fill('30');await editor.locator('#cb-flow-condition-value').blur();
 f=(await readDraft()).flows[0];assert.deepEqual(f.trigger,{kind:'channel.shoutout.create'});assert.equal(f.nodes[0].value,30);
 assert.equal(server('save',{revision:0,draft:await readDraft()}).ok,true);assert.ok(!calls.includes('activate'));assert.deepEqual(errors,[]);
});

test('Hype Train progress draft exposes bounded aggregate progress, goal and shared flag without activation',async t=>{
 const {page,calls,errors,readDraft}=await fixture(t);const editor=page.locator('#chatbot-flow-editor');
 await editor.locator('#cb-flow-template').selectOption('role');await editor.locator('#cb-flow-add').click();
 await editor.locator('#cb-flow-trigger').selectOption('channel.hype_train.progress');
 assert.equal(await editor.locator('#cb-flow-reference').count(),0);
 await editor.locator('#cb-flow-variable').selectOption('event.hype_progress');
 await editor.locator('#cb-flow-condition-value').fill('123');await editor.locator('#cb-flow-condition-value').blur();
 let f=(await readDraft()).flows[0];assert.deepEqual(f.trigger,{kind:'channel.hype_train.progress'});assert.equal(f.nodes[0].value,123);assert.equal(f.enabled,false);
 await editor.locator('#cb-flow-variable').selectOption('event.hype_goal');
 await editor.locator('#cb-flow-condition-value').fill('300');await editor.locator('#cb-flow-condition-value').blur();
 f=(await readDraft()).flows[0];assert.equal(f.nodes[0].value,300);
 await editor.locator('#cb-flow-variable').selectOption('event.hype_is_shared');
 f=(await readDraft()).flows[0];assert.equal(typeof f.nodes[0].value,'boolean');
 assert.equal(server('save',{revision:0,draft:await readDraft()}).ok,true);assert.ok(!calls.includes('activate'));assert.deepEqual(errors,[]);
});

test('Creator Goal lifecycle drafts expose typed current/target and end achieved condition only',async t=>{
 const {page,calls,errors,readDraft}=await fixture(t);const editor=page.locator('#chatbot-flow-editor');
 await editor.locator('#cb-flow-template').selectOption('role');await editor.locator('#cb-flow-add').click();
 await editor.locator('#cb-flow-trigger').selectOption('channel.goal.begin');
 assert.equal(await editor.locator('#cb-flow-reference').count(),0);
 await editor.locator('#cb-flow-variable').selectOption('event.goal_current');
 await editor.locator('#cb-flow-condition-value').fill('123');await editor.locator('#cb-flow-condition-value').blur();
 let f=(await readDraft()).flows[0];assert.deepEqual(f.trigger,{kind:'channel.goal.begin'});assert.equal(f.nodes[0].value,123);assert.equal(f.enabled,false);
 await editor.locator('#cb-flow-trigger').selectOption('channel.goal.progress');
 await editor.locator('#cb-flow-variable').selectOption('event.goal_target');
 await editor.locator('#cb-flow-condition-value').fill('300');await editor.locator('#cb-flow-condition-value').blur();
 f=(await readDraft()).flows[0];assert.equal(f.nodes[0].value,300);
 await editor.locator('#cb-flow-trigger').selectOption('channel.goal.end');
 await editor.locator('#cb-flow-variable').selectOption('event.goal_achieved');
 f=(await readDraft()).flows[0];assert.equal(typeof f.nodes[0].value,'boolean');
 assert.equal(server('save',{revision:0,draft:await readDraft()}).ok,true);assert.ok(!calls.includes('activate'));assert.deepEqual(errors,[]);
});
