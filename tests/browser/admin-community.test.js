import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin='https://community.test';
const files=new URL('../../public/',import.meta.url);
async function fixture(t){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(6000);
 const errors=[],calls=[];
 page.on('pageerror',err=>errors.push(err.message));
 let handler=()=>({ok:true,data:null});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname.startsWith('/api/')){
   const call={path:url.pathname,kind:url.searchParams.get('kind'),mode:url.searchParams.get('mode'),method:req.method(),payload:req.postDataJSON()};
   calls.push(call);return route.fulfill({status:200,json:handler(call)});
  }
  if(url.pathname==='/program')return route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><section data-community-state="game"><p class="participate-state">Zárt</p><p>Most nem.</p></section><script type="module" src="/assets/sanci-v3/community-participation.js?v=2"></script>`});
  const filename=url.pathname==='/admin/community'?'admin-community.html':url.pathname.slice(1);
  if(!['admin-community.html','assets/admin-community.js','assets/admin-community.css','assets/admin-action-dialog.css','assets/admin-v3-provider-workspaces.css','assets/admin-v3-editorial.css','assets/sanci-v3/community-participation.js'].includes(filename))return route.fulfill({status:404,body:'Not found'});
  return route.fulfill({status:200,contentType:filename.endsWith('.html')?'text/html':filename.endsWith('.js')?'text/javascript':'text/css',
   body:await readFile(new URL(filename,files),'utf8')});
 });
 return {page,errors,calls,respond:fn=>{handler=fn}};
}
test('community admin mobile controls send explicit capacity/role, CAS next and confirmed reopen',async t=>{
 const {page,errors,calls,respond}=await fixture(t);
 const now=Date.now(),id='game-1';
 let state={round:null,entries:[],draws:[],canActivate:true,providerReady:true};
 const options={capacity:1,required_role:'vip'};
 const alice={login:'first_viewer',status:'waiting',joined_at:now+1,queuePosition:1,placement:'seat'};
 const bob={login:'next_viewer',status:'waiting',joined_at:now+2,queuePosition:2,placement:'waitlist'};
 respond(call=>{
  if(call.method==='GET')return {ok:true,data:state};
  if(call.payload.action==='create')state={...state,options,round:{id,title:call.payload.title,rules:'',status:'draft',deadline_at:now+3600000,opened_at:null}};
  if(call.payload.action==='open')state={...state,round:{...state.round,status:'open',opened_at:now},entries:[alice,bob],queue:{capacity:1,seatedCount:1,waitlistCount:1,availableSlots:0}};
  if(call.payload.action==='next')state={...state,entries:[{...alice,status:'called',placement:undefined,queuePosition:undefined},{...bob,queuePosition:1,placement:'seat'}],queue:{capacity:1,seatedCount:1,waitlistCount:0,availableSlots:0}};
  if(call.payload.action==='close')state={...state,round:{...state.round,status:'closed'}};
  if(call.payload.action==='reopen')state={...state,round:{...state.round,status:'open'}};
  return {ok:true,data:{id}};
 });
 await page.goto(origin+'/admin/community');
 await page.locator('#create-panel').waitFor({state:'visible'});
 await page.locator('#create-panel').click();
 await page.locator('#create').waitFor({state:'visible'});
 await page.locator('input[name=title]').fill('Közös játék');
 await page.locator('input[name=capacity]').fill('1');
 await page.locator('select[name=requiredRole]').selectOption('vip');
 await page.getByRole('button',{name:'Vázlat mentése'}).click();
 await page.getByRole('button',{name:'Jelentkezés megnyitása'}).waitFor();
 assert.equal(calls.find(c=>c.payload?.action==='create').payload.capacity,1);
 assert.equal(calls.find(c=>c.payload?.action==='create').payload.requiredRole,'vip');
 await page.getByRole('button',{name:'Jelentkezés megnyitása'}).click();
 await page.getByText('next_viewer · 2. · várólista').waitFor();
 assert.match(await page.locator('#entry-info').textContent(),/1 \/ 1.*1 várólistás/);
 await page.getByRole('button',{name:'Következő behívása'}).click();
 await page.getByText('next_viewer · 1. · férőhely').waitFor();
 const next=calls.find(c=>c.payload?.action==='next').payload;
 assert.deepEqual(next,{action:'next',roundId:id,expectedNextLogin:alice.login,expectedNextJoinedAt:alice.joined_at});
 await page.getByRole('button',{name:'Jelentkezés lezárása'}).click();
 await page.getByRole('button',{name:'Kör újranyitása (6 óra)'}).waitFor();
 await page.locator('#mode').selectOption('live');
 await page.getByRole('button',{name:'Kör újranyitása (6 óra)'}).waitFor();
 page.once('dialog',dialog=>dialog.dismiss());
 await page.getByRole('button',{name:'Kör újranyitása (6 óra)'}).click();
 assert.equal(calls.filter(c=>c.payload?.action==='reopen').length,0);
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Kör újranyitása (6 óra)'}).click();
 await page.getByRole('button',{name:'Jelentkezés lezárása'}).waitFor();
 assert.equal(calls.find(c=>c.payload?.action==='reopen').payload.confirmed,true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
});
test('public program safely shows queue capacity and known offline status without participant names',async t=>{
 const {page,errors,respond}=await fixture(t);
 respond(()=>({ok:true,data:{title:'<img src=x onerror=alert(1)>',rules:'Részvétel',state:'paused',streamState:'offline',deadline:null,
  count:3,capacity:2,seatedCount:2,waitlistCount:1,availableSlots:0,requiredRole:'vip',winner:null}}));
 await page.goto(origin+'/program');
 await page.getByText('Az adás offline: a jelentkezés szünetel').waitFor();
 assert.match(await page.locator('[data-community-state]').textContent(),/2 \/ 2 várakozási hely.*1 várólistás/s);
 assert.match(await page.locator('[data-community-state]').textContent(),/Részvételi feltétel: VIP/);
 assert.equal(await page.locator('img').count(),0);
 assert.doesNotMatch(await page.locator('[data-community-state]').textContent(),/!kor/);
 assert.deepEqual(errors,[]);
});

test('community v3 keeps draft input separate from live mode and never writes on view change',async t=>{
 const {page,errors,calls,respond}=await fixture(t);
 respond(()=>({ok:true,data:{round:null,entries:[],draws:[],canActivate:false,providerReady:false}}));
 await page.goto(origin+'/admin/community');
 await page.locator('#create-panel').waitFor();
 assert.equal(await page.locator('#community-mode-note').getAttribute('data-mode'),'test');
 await page.locator('#create-panel').click();
 await page.locator('#create input[name=title]').fill('Kizárólag próba');
 await page.keyboard.press('Escape');
 await page.locator('#program-dialog').waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.activeElement?.id==='create-panel');
 await page.locator('#mode').selectOption('live');
 await page.locator('#create-panel').waitFor();
 assert.equal(await page.locator('#community-mode-note').getAttribute('data-mode'),'live');
 assert.equal(await page.locator('#program-dialog').getAttribute('open'),null);
 await page.locator('#create-panel').click();
 assert.equal(await page.locator('#create input[name=title]').inputValue(),'');
 await page.locator('#program-cancel').click();
 await page.locator('#kind').selectOption('giveaway');
 await page.locator('#create-panel').waitFor();
 await page.locator('#create-panel').click();
 assert.equal(await page.locator('#capacity-control').isVisible(),false);
 for(const width of [320,390,1366]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout fits '+width);
  const box=await page.locator('#program-dialog').boundingBox();assert.ok(Math.abs(box.x+box.width/2-width/2)<2);
 }
 assert.equal(calls.filter(c=>c.method!=='GET').length,0);
 assert.deepEqual(errors,[]);
});

test('V3 sidebar giveaway target lands in rehearsal mode and switching programs sends no writes',async t=>{
 const {page,calls,errors,respond}=await fixture(t);
 respond(()=>({ok:true,data:{round:null,entries:[],draws:[],canActivate:false,providerReady:false}}));
 await page.goto(origin+'/admin/community#nyeremenyjatek');
 await page.locator('#create-panel').waitFor();
 assert.equal(await page.locator('#kind').inputValue(),'giveaway');
 assert.equal(await page.locator('#mode').inputValue(),'test');
 assert.ok(calls.some(c=>c.method==='GET'&&c.kind==='giveaway'&&c.mode==='test'));
 await page.evaluate(()=>location.hash='main');
 await page.waitForFunction(()=>location.hash==='#main');
 assert.equal(await page.locator('#kind').inputValue(),'giveaway');
 await page.locator('#kind').selectOption('game');
 await page.waitForFunction(()=>location.hash==='');
 assert.equal(await page.locator('#mode').inputValue(),'test');
 assert.ok(calls.some(c=>c.method==='GET'&&c.kind==='game'&&c.mode==='test'));
 assert.equal(calls.filter(c=>c.method!=='GET').length,0);
 assert.deepEqual(errors,[]);
});
