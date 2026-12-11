import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const origin='https://provider-v3.test';
const channelId='UCabcdefghijklmnopqrstuv';
const scopes=['channel:manage:broadcast','channel:read:guest_star'];
const files={twitch:'admin-integrations.html',youtube:'admin-youtube-studio.html',chatbot:'admin-chatbot.html'};
const bot={
  draftRevision:1,draft:{prefix:'!',commands:[{id:'one',trigger:'hello',template:'Szia',enabled:true}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},
  activeRevision:null,paused:true,broadcaster:{id:'100',login:'creator',status:'connected'},bot:null,subscription:null,connectionAvailable:true,inboxConfigured:true,activationAvailable:false,overlay:null,metrics:[],timerStates:[],
  managedBot:{mode:'managed',code:'verification_required',active:false,verification:'not_checked'}
};
async function setup(t,routeName) {
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const requests=[],errors=[];
 let invalidYouTube=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const request=r.request(),u=new URL(request.url());
  if(u.origin!==origin)return r.abort();
  const ok=data=>r.fulfill({status:200,json:{ok:true,data}});
  if(u.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:'test',role:'owner'}});
  if(u.pathname==='/api/admin/ui-preferences')return ok({ownerUserId:'test',theme:'light',experience:'advanced',focusModules:['live','chatbot'],recentRoutes:[],revision:1});
  if(u.pathname.startsWith('/api/')){
   requests.push([request.method(),u.pathname,u.searchParams.get('kind')]);
   if(u.pathname==='/api/integrations')return ok({schemaReady:true,providers:[{provider:'twitch',configured:true,requestedScopes:scopes,connection:{connected:true,status:'connected',account:{id:'123',name:'Példa'},scopes,accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
   if(u.pathname==='/api/admin/chatbot/status')return ok(bot);
   if(u.searchParams.get('kind')==='channel')return ok({channel:{id:invalidYouTube?'invalid-id':channelId,snippet:{title:'Tesztcsatorna'},statistics:{videoCount:34,viewCount:110}},canEdit:false});
   if(u.searchParams.get('kind')==='videos')return ok({items:[{id:'some-video',snippet:{title:'Tesztvideó'},status:{privacyStatus:'public'}}]});
   return r.fulfill({status:404,json:{ok:false,error:{code:'FIXTURE_NOT_FOUND'}}});
  }
  const path=u.pathname==='/admin/'+routeName?files[routeName]:u.pathname.slice(1);
  const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'}[path.split('.').at(-1)];
  if(!mime)return r.fulfill({status:404});
  try {return r.fulfill({status:200,contentType:mime,body:await readFile(new URL('../../public/'+path,import.meta.url))});}
  catch {return r.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/'+routeName);
 await page.locator('body.admin-shell-ready').waitFor();
 return {page,requests,errors,invalidateYouTube(){invalidYouTube=true}};
}
async function fit(page,label) {
 if(process.env.SANCI_V3_SCREENSHOTS)await page.screenshot({path:'/tmp/sanci-v3-'+label+'-desktop.png'});
 for(const width of [320,390,850,1366]){
  await page.setViewportSize({width,height:900});
  const sidebar=page.locator('.admin-sidebar');
  if(width<=900)await sidebar.waitFor({state:'hidden'});
  else assert.equal(await sidebar.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(25, 28, 37)');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflows at '+width);
  if(width===390&&process.env.SANCI_V3_SCREENSHOTS)await page.screenshot({path:'/tmp/sanci-v3-'+label+'-mobile.png'});
 }
}
test('Twitch v3 task list: real module navigation, keyboard focus, no provider mutation',async t=>{
 const {page,requests,errors}=await setup(t,'twitch');
 await page.getByRole('heading',{name:'Gyakori Twitch-feladatok'}).waitFor();
 assert.equal(await page.locator('.v3-task-list li').count(),5);
 await fit(page,'twitch');
 const initial=requests.length;
 await page.getByRole('button',{name:'Csatornaadatok szerkesztése megnyitása'}).click();
 assert.ok(page.url().endsWith('#twitch-stream'));
 assert.equal(await page.locator('#twitch-module-stream-tab').getAttribute('aria-selected'),'true');
 assert.equal(await page.locator('.twitch-broadcast').evaluate(e=>e.contains(document.activeElement)),true);
 await page.goBack();
 await page.getByRole('button',{name:'Klipek és VOD megnyitása'}).click();
 assert.ok(page.url().endsWith('#twitch-content'));
 assert.equal(requests.length,initial);
 assert.deepEqual(errors,[]);
});
test('YouTube v3: actual channel link, native navigation and no wrong/stale channel URL',async t=>{
 const {page,requests,errors,invalidateYouTube}=await setup(t,'youtube');
 const link=page.getByRole('link',{name:'Csatorna megtekintése'});
 await link.waitFor();
 assert.equal(await link.getAttribute('href'),'https://www.youtube.com/channel/'+channelId);
 await fit(page,'youtube');
 await page.getByRole('button',{name:'Videók',exact:true}).click();
 await page.getByText('Tesztvideó').waitFor();
 assert.equal(await page.locator('#tabs [aria-current=page]').innerText(),'Videók');
 invalidateYouTube();
 await page.getByRole('button',{name:'Frissítés'}).click();
 assert.equal(await page.locator('#public-channel').isHidden(),true);
 assert.equal(await page.locator('#public-channel').getAttribute('href'),null);
 assert.ok(requests.every(([method])=>method==='GET'));
 assert.deepEqual(errors,[]);
});
test('Chatbot v3: draft UI stays reachable and tab switching keeps local edits',async t=>{
 const {page,requests,errors}=await setup(t,'chatbot');
 await page.waitForFunction(()=>!document.getElementById('save').disabled);
 await fit(page,'chatbot');
 await page.locator('#bot-commands-tab').click();
 const saved=async()=>JSON.parse(await page.locator('#draft').inputValue());
 const before=(await saved()).commands.length;
 await page.locator('#add').click();
 await page.locator('#new-command-trigger').fill('qa-local');
 await page.locator('#new-command-template').fill('Tesztválasz');
 await page.locator('#new-command-stage').click();
 await page.locator('#bot-timers-tab').click();
 await page.locator('#bot-commands-tab').click();
 assert.equal((await saved()).commands.length,before+1);
 assert.ok(await page.locator('#save').isVisible());
 await fit(page,'chatbot-commands');
 assert.ok(requests.every(([method])=>method==='GET'));
 assert.deepEqual(errors,[]);
});
