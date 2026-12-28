import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {chromium} from "playwright";
const base=new URL("../../public/",import.meta.url),endpoint="/api/admin/chatbot/managed-timer-runtime";
test("separately confirmed managed timer activation, stale draft protection and independent pause",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:900}}),errors=[],requests=[];let reads=0,allowed=false,confirm=false,state={status:"unavailable",code:"ready",eligibilityCode:"ready",active:false,paused:true,timerActivationVersion:0,commandActivationVersion:2,draftRevision:3,activeRevision:null,canActivate:true,timerCount:1,timers:[]};
 page.on("pageerror",error=>errors.push(error.message));page.on("dialog",d=>confirm?d.accept():d.dismiss());
 const draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false},viewerRewards:{enabled:false}};
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path===endpoint){
   if(route.request().method()==="GET"){reads++;return allowed?route.fulfill({status:200,json:state}):route.fulfill({status:404});}
   const body=route.request().postDataJSON();requests.push(body);
   state=body.action==="activate"?{...state,active:true,paused:false,status:"active",code:"activated",canActivate:false,timerActivationVersion:1,activeRevision:3,timers:[{id:"timer-one",nextDueAt:1796580000000,lastProcessedAt:null,lastSuccessAt:null,lastResult:null,lastReason:null}]}:{...state,active:false,paused:true,status:"paused",code:"paused",eligibilityCode:"storage_unavailable",canActivate:false,timerActivationVersion:2,timers:[]};
   return route.fulfill({status:200,json:state});
  }
  if(path==="/api/admin/chatbot/managed-command-runtime")return route.fulfill({status:200,json:{status:"active",code:"active",eligibilityCode:"already_active",active:true,paused:false,activationVersion:2,draftRevision:3,activeRevision:3,canActivate:false}});
  if(path==="/api/admin/chatbot/status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:3,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:true,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
  if(path.startsWith("/api/"))return route.fulfill({status:404});
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);
 await page.locator("#bot-timers-tab").click();const panel=page.locator("#managed-timer-runtime-panel"),activate=panel.locator("#managed-timer-activate"),pause=panel.locator("#managed-timer-pause"),refresh=panel.locator("#managed-timer-refresh"),status=panel.locator("#managed-timer-runtime-status");
 assert.match(await panel.textContent(),/csak élő adásban vagy csak offline.*stream.game.*stream.uptime/);assert.match(await panel.textContent(),/parancshivatkozásként.*pont- és várakozási idő nélküli.*chataktivitási feltételhez külön szolgáltatási kapu.*UTC-naponta legfeljebb 2000 megfigyelt üzenetet.*nem teljes Twitch-forgalom/);
 await panel.waitFor({state:"visible"});assert.equal(reads,0);assert.ok(await activate.isDisabled());
 await refresh.click();await page.waitForFunction(()=>document.querySelector("#managed-timer-runtime-status").textContent.includes("nincs engedélyezve"));
 allowed=true;await refresh.click();await page.waitForFunction(()=>!document.querySelector("#managed-timer-activate").disabled);
 await activate.click();assert.equal(requests.length,0);
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});
 await page.waitForFunction(()=>document.querySelector("#managed-timer-activate").disabled);
 await page.locator("#draft").evaluate(el=>{el.value=el.value.trimEnd();el.dispatchEvent(new Event("input"));});
 await page.waitForFunction(()=>!document.querySelector("#managed-timer-activate").disabled);
 confirm=true;await activate.click();await page.waitForFunction(()=>document.querySelector("#managed-timer-runtime-revisions").textContent.includes("helyileg engedélyezve"));
 assert.deepEqual(requests,[{confirm:true,action:"activate",expectedDraftRevision:3,expectedCommandActivationVersion:2,expectedTimerActivationVersion:0}]);
 assert.match(await panel.locator("#managed-timer-runtime-items").textContent(),/timer-one/);
 await page.evaluate(()=>document.dispatchEvent(new CustomEvent("managed-command-state-changed")));
 assert.ok(await activate.isDisabled());assert.ok(await pause.isEnabled());
 state={...state,status:"unavailable",code:"storage_unavailable",eligibilityCode:"storage_unavailable",active:false,canActivate:false,timerCount:0,timers:[]};
 await page.locator("#bot-health-tab").click();
 const emergency=page.locator("#managed-timer-emergency-control"),emergencyPause=emergency.locator("#managed-timer-emergency-pause"),emergencyStatus=emergency.locator("#managed-timer-emergency-status"),emergencyRefresh=emergency.locator("#managed-timer-emergency-refresh");
 await emergency.waitFor({state:"visible"});await emergencyRefresh.click();
 await page.waitForFunction(()=>document.querySelector("#managed-timer-emergency-status").textContent.includes("vészszünet elérhető"));
 assert.ok(await emergencyPause.isEnabled());assert.ok(await activate.isDisabled());
 confirm=false;await emergencyPause.click();assert.equal(requests.length,1);
 confirm=true;await emergencyPause.click();await page.waitForFunction(()=>document.querySelector("#managed-timer-emergency-status").textContent.includes("szünetelnek"));
 assert.match(await emergencyStatus.textContent(),/feltételei nem igazolhatók/);
 assert.deepEqual(requests,[{confirm:true,action:"activate",expectedDraftRevision:3,expectedCommandActivationVersion:2,expectedTimerActivationVersion:0},{confirm:true,action:"pause",expectedTimerActivationVersion:1}]);
 assert.ok(await emergencyPause.isDisabled());assert.ok(await pause.isDisabled());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});


test("timer health shortcut DOM contract is manual, exact, shared and clears uncertain results",async()=>{
 const source=await readFile(new URL("admin-managed-bot-registration.js",base),"utf8"),part=source.slice(source.indexOf("/* Timer mode is separately gated"));assert.ok(part.includes("managed-timer-emergency-control"));
 const unavailable={status:"unavailable",code:"storage_unavailable",eligibilityCode:"storage_unavailable",active:false,paused:false,timerActivationVersion:1,commandActivationVersion:0,draftRevision:0,activeRevision:3,canActivate:false,timerCount:0,timers:[]};
 function fixture(initial){
  class Node extends EventTarget{
   constructor(tag){super();this.tagName=tag;this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.textContent="";}
   append(...children){this.children.push(...children);}prepend(...children){this.children.unshift(...children);}replaceChildren(...nodes){this.children=nodes;}
   setAttribute(key,value){this[key]=value;}
   click(){if(!this.disabled)this.dispatchEvent(new Event("click"));}
  }
  const roots=["bot-timers-panel","managed-command-runtime-panel","bot-health-panel","draft-indicator","save"].map(id=>Object.assign(new Node("section"),{id}));
  const find=(nodes,id)=>{for(const n of nodes){if(n.id===id)return n;const child=find(n.children,id);if(child)return child;}return null;};
  const document=Object.assign(new EventTarget(),{createElement:tag=>new Node(tag),getElementById:id=>find(roots,id)});
  const customEvent=class extends Event{constructor(type,init){super(type);this.detail=init?.detail;}};
  let response=initial,confirm=false,fail=false,reads=0;const posts=[],confirmations=[];
  vm.runInNewContext(part,{document,window:Object.assign(new EventTarget(),{confirm:text=>{confirmations.push(text);return confirm;}}),CustomEvent:customEvent,MutationObserver:class{observe(){}},
   fetch:async(url,input)=>{assert.equal(url,endpoint);assert.equal(input.credentials,"same-origin");if(input.method==="POST"){posts.push(JSON.parse(input.body));response={...response,status:"paused",code:"paused",paused:true,active:false,timerActivationVersion:2};}else reads++;return {ok:!fail,status:fail?503:200,json:async()=>response};}
  });
  return {node:document.getElementById,posts,confirmations,get reads(){return reads;},allow:()=>{confirm=true;},setResponse:r=>{response=r;},fail:()=>{fail=true;},event:(type,detail)=>document.dispatchEvent(new customEvent(type,{detail}))};
 }
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const a=fixture(unavailable),b=fixture({...unavailable,status:"active",code:"active",active:true});
 const emergency="managed-timer-emergency-pause",overview="managed-timer-pause",refresh="managed-timer-emergency-refresh",status="managed-timer-emergency-status";
 assert.equal(a.reads,0);assert.equal(b.reads,0);assert.equal(a.node(emergency).disabled,true);
 a.node(refresh).click();b.node(refresh).click();await settle();assert.equal(a.reads,1);assert.equal(b.reads,1);
 assert.match(a.node(status).textContent,/vészszünet elérhető/);assert.equal(a.node(emergency).disabled,false);assert.equal(a.node(overview).disabled,false);assert.equal(a.node("managed-timer-activate").disabled,true);
 a.node(emergency).click();await settle();assert.equal(a.posts.length,0);assert.match(a.confirmations[0],/aktuális munkaterület/);
 a.allow();a.node(emergency).click();a.node(overview).click();await settle();assert.deepEqual(a.posts,[{confirm:true,action:"pause",expectedTimerActivationVersion:1}]);
 assert.match(a.node(status).textContent,/szünetelnek.*feltételei nem igazolhatók/);assert.equal(a.node(emergency).disabled,true);assert.equal(a.node(overview).disabled,true);assert.equal(a.node("managed-timer-activate").disabled,true);assert.equal(b.posts.length,0);assert.equal(b.node(emergency).disabled,false);
 a.setResponse({...unavailable,status:"paused",paused:true,timerActivationVersion:2});a.node(refresh).click();await settle();assert.equal(a.reads,2);assert.equal(a.posts.length,1);assert.match(a.node(status).textContent,/szünetelnek.*feltételei nem igazolhatók/);assert.match(a.node("managed-timer-runtime-revisions").textContent,/Időzítők: nem igazolt/);
 b.allow();b.fail();b.node(emergency).click();await settle();assert.deepEqual(b.posts,[{confirm:true,action:"pause",expectedTimerActivationVersion:1}]);assert.match(b.node(status).textContent,/eredménye nem igazolt/);assert.equal(b.node(emergency).disabled,true);assert.equal(b.node(overview).disabled,true);assert.equal(b.reads,1);
});

test('P1.2 full two-shell authenticated timer release review: exact saved rows, unsaved ID-only context, themes, stale/paused/denied/expired',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const primary of [true,false])for(const theme of ['dark','light']){
  const name=(primary?'primary':'peer')+'-'+theme,origin='https://timers-'+name+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],reads=[],effects=[];page.on('pageerror',e=>errors.push(e.message));const prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};
  const timer=(suffix,enabled=true)=>({id:suffix+'-'+name,enabled,timezone:'UTC',revision:4,schedule:{kind:'interval',anchorAt:1800000000000,intervalSeconds:600},rotation:{mode:'sequential',items:[{id:'one',kind:'text',value:'Own draft '+name,weight:1}]}});const draft={prefix:'!',commands:[],timers:[timer('same'),timer('modified'),timer('new'),timer('disabled',false),timer('disabled-now',false)],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  const row=(id,state,fields=[],draftSupported=null)=>({id:id+'-'+name,state,fields,draftSupported});const rows=[row('same','unchanged',[],true),row('modified','modified',['timezone','rotation'],true),row('new','added',[],false),row('removed','removed'),row('disabled','disabled'),row('disabled-now','disabled-in-draft')];
  const data={status:'active',code:'active',eligibilityCode:'command_activation_required',active:true,paused:false,timerActivationVersion:2,commandActivationVersion:7,draftRevision:4,activeRevision:3,canActivate:false,timerCount:4,timers:['same','modified','removed','disabled-now'].map(i=>({id:i+'-'+name,nextDueAt:null,lastProcessedAt:null,lastSuccessAt:null,lastResult:null,lastReason:null})),comparison:{version:1,scope:'saved-draft-vs-stored-timer-release',draftRevision:4,releaseRevision:3,timerActivationVersion:2,commandActivationVersion:7,draftCount:5,activeCount:4,rows}};
  let mode='ready',hold,entered;await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status')return r.fulfill({json:{ok:true,data:{draftRevision:4,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   if(path===endpoint){assert.equal(req.method(),'GET');assert.equal(url.search,'');reads.push(path);if(mode==='hold'&&hold){entered?.();await hold;}if(mode==='denied')return r.fulfill({status:403,json:{code:'denied'}});let value=structuredClone(data);if(mode==='bad')value.comparison.rows[0].fields=['secret-foreign'];if(mode==='foreign')value.comparison.rows[0].id='foreign-timer';if(mode==='foreign-added')value.comparison.rows[2].id='foreign-timer';if(mode==='paused')value={...data,status:'paused',code:'paused',paused:true,active:false,timers:[],comparison:null};return r.fulfill({json:value});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')effects.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme&&document.querySelector('#adminThemeToggle')?.disabled===false,theme);await page.waitForLoadState('networkidle');await page.locator('#bot-timers-tab').click();
  const panel=page.locator('#managed-timer-compare'),read=page.locator('#managed-timer-refresh'),cards=panel.locator('[data-timer-compare-state]'),status=panel.locator('#managed-timer-compare-status'),local=panel.locator('#managed-timer-compare-local'),before=await page.locator('#draft').inputValue();assert.equal(reads.length,0);await read.click();await cards.first().waitFor();assert.equal(await cards.count(),6);assert.match(await status.textContent(),/Mentett v4 ↔ tárolt v3/);assert.match(await local.textContent(),/mentett verziót mutatja/);assert.match(await panel.textContent(),/Időzóna · Üzenetrotáció/);assert.match(await panel.textContent(),/támogatottsága nem igazolt/);assert.doesNotMatch(await panel.textContent(),/Own draft|secret-foreign|foreign-timer/);assert.equal(await page.locator('#draft').inputValue(),before);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}await read.focus();assert.ok(await read.evaluate(e=>document.activeElement===e));if(process.env.P12_COMPARE_SCREENSHOT_DIR)await panel.screenshot({path:process.env.P12_COMPARE_SCREENSHOT_DIR+'/'+name+'.png'});
  await page.evaluate(()=>{const e=document.getElementById('draft'),d=JSON.parse(e.value);d.timers[0].enabled=false;e.value=JSON.stringify(d,null,2);e.dispatchEvent(new Event('input',{bubbles:true}));});await page.waitForFunction(()=>!document.querySelector('#managed-timer-compare-rows article'));await read.click();await cards.first().waitFor();assert.match(await local.textContent(),/Mentetlen helyi piszkozat.*1 engedélyezési változás.*nincs fordítóval igazolva/);assert.equal(await cards.count(),6);
  mode='bad';await read.click();await page.waitForFunction(()=>!document.getElementById('managed-timer-refresh').disabled);assert.equal(await cards.count(),0);assert.doesNotMatch(await panel.textContent(),/secret-foreign/);mode='foreign';await read.click();await page.waitForFunction(()=>!document.getElementById('managed-timer-refresh').disabled);assert.equal(await cards.count(),0);assert.doesNotMatch(await panel.textContent(),/foreign-timer/);mode='foreign-added';await read.click();await page.waitForFunction(()=>!document.getElementById('managed-timer-refresh').disabled);assert.equal(await cards.count(),0);assert.doesNotMatch(await panel.textContent(),/foreign-timer/);
  mode='paused';await read.click();await page.waitForFunction(()=>!document.getElementById('managed-timer-refresh').disabled);assert.equal(await cards.count(),0);assert.ok(await page.locator('#managed-timer-pause').isDisabled());
  mode='ready';await read.click();await cards.first().waitFor();await page.clock.install({time:new Date()});await read.click();await cards.first().waitFor();await page.clock.fastForward(61000);assert.equal(await cards.count(),0);assert.match(await status.textContent(),/lejárt/);
  let release;mode='hold';hold=new Promise(r=>release=r);const started=new Promise(r=>entered=r);await read.click();await started;await page.evaluate(()=>{const e=document.getElementById('draft'),d=JSON.parse(e.value);d.timers[0].enabled=true;e.value=JSON.stringify(d,null,2);e.dispatchEvent(new Event('input',{bubbles:true}));});release();mode='ready';await page.waitForFunction(()=>!document.getElementById('managed-timer-refresh').disabled);assert.equal(await cards.count(),0);
  await read.click();await cards.first().waitFor();await page.evaluate(()=>document.dispatchEvent(new CustomEvent('managed-command-state-changed')));assert.equal(await cards.count(),0);await read.click();await cards.first().waitFor();mode='denied';await read.click();await page.waitForFunction(()=>document.getElementById('managed-timer-refresh').disabled);assert.equal(await cards.count(),0);assert.ok(await page.locator('#managed-timer-pause').isDisabled());assert.deepEqual(effects,[]);assert.deepEqual(errors,[]);
 }
});
