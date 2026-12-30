import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {twitchChatHtml,TWITCH_CHAT_SANDBOX} from '../../public/editor-v2/core/authored-twitch-chat.js';

import {resolve,extname} from 'node:path';
import {createPage,createDocument,createNode} from '../../public/editor-v2/core/schema.js';

const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const markup=twitchChatHtml({type:'twitchchat'},{channel:'SANCI9517',title:'SANCI Twitch-chat'},{esc,id:'example'});
const embeddingUrl='https://www.twitch.tv/embed/sanci9517/chat?parent=creator.example.test';
const externalUrl='https://www.twitch.tv/sanci9517';
const moduleText=await readFile(new URL('../../public/editor-v2/core/authored-twitch-chat.js',import.meta.url),'utf8');

test('Twitch chat: real user consent only, narrow fallback, unload, no preview requests',async t=>{
  const browser=await chromium.launch({headless:true,
    executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:['--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1024,height:900}});
  const requests=[],errors=[];
  // Entirely intercepted network. No real Twitch access/credentials/messages.
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='creator.example.test'){
      if(url.pathname==='/chat.js')return route.fulfill({status:200,contentType:'text/javascript',body:moduleText});
      if(url.pathname==='/'){
        const preview=url.searchParams.get('preview')==='1';
        return route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><title>Chat fixture</title><style>[hidden]{display:none!important}.creator-twitch-chat{width:450px;max-width:100%}.creator-twitch-chat-iframe{display:block;width:100%;height:450px}</style>
          <main>${markup}</main><script type="module">import {activateTwitchChats} from '/chat.js';
          const root=document.querySelector('main');
          window.activateAgain=(preview=${preview})=>activateTwitchChats(root,{preview});
          window.activateAgain();window.ready=true;</script>`});
      }
      return route.fulfill({status:404,body:''});
    }
    requests.push(url.href);
    return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Intercepted Twitch fixture</title>'});
  });
  const page=await context.newPage();page.on('pageerror',err=>errors.push(err.message));
  const open=async url=>{
    await page.goto(url);await page.waitForFunction(()=>window.ready===true);
  };
  await open('https://creator.example.test/');
  const host=page.locator('.creator-twitch-chat'),toggle=host.locator('[data-twitch-chat-toggle]'),
    fallback=host.locator('[data-twitch-chat-fallback]'),status=host.locator('[data-twitch-chat-status]'),iframe=host.locator('iframe');
  assert.equal(await toggle.isVisible(),true);assert.equal(await toggle.isEnabled(),true);
  assert.equal(await fallback.getAttribute('href'),externalUrl);
  assert.equal(await iframe.count(),0);assert.deepEqual(requests,[]);
  await page.evaluate(()=>{window.activateAgain();window.activateAgain();document.querySelector('[data-twitch-chat-toggle]').click()});
  assert.equal(await iframe.count(),0,'synthetic click cannot load third party');
  assert.deepEqual(requests,[]);
  const loaded=page.waitForRequest(request=>request.url()===embeddingUrl);
  await toggle.click();await loaded;await iframe.waitFor();
  assert.equal(await iframe.getAttribute('title'),'SANCI Twitch-chat');
  assert.equal(await iframe.getAttribute('src'),embeddingUrl);
  assert.equal(await iframe.getAttribute('sandbox'),TWITCH_CHAT_SANDBOX);
  assert.equal(await iframe.getAttribute('referrerpolicy'),'strict-origin-when-cross-origin');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await toggle.click();assert.equal(await iframe.count(),0);assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.deepEqual(requests,[embeddingUrl]);
  const reopened=page.waitForRequest(request=>request.url()===embeddingUrl);
  await toggle.click();await reopened;
  await host.evaluate(el=>el.style.width='320px');
  await toggle.waitFor({state:'hidden'});assert.equal(await iframe.count(),0);
  assert.match(await status.textContent(),/szélesebb hely/);assert.equal(await fallback.getAttribute('href'),externalUrl);
  await host.evaluate(el=>el.style.width='450px');
  await toggle.waitFor({state:'visible'});assert.equal(await iframe.count(),0,'resize back does not auto-load');
  assert.deepEqual(requests,[embeddingUrl,embeddingUrl]);
  await page.evaluate(()=>window.activateAgain(true));await toggle.waitFor({state:'hidden'});
  assert.equal(await fallback.getAttribute('href'),null);assert.match(await status.textContent(),/nem kapcsolódik/);
  await open('https://creator.example.test/?preview=1');
  assert.equal(await toggle.isVisible(),false);assert.equal(await fallback.getAttribute('href'),null);assert.equal(await iframe.count(),0);
  assert.deepEqual(requests,[embeddingUrl,embeddingUrl]);
  await open('http://creator.example.test/');
  assert.equal(await toggle.isVisible(),false);assert.match(await status.textContent(),/HTTPS/);assert.equal(await fallback.getAttribute('href'),externalUrl);
  assert.equal(await iframe.count(),0);assert.deepEqual(requests,[embeddingUrl,embeddingUrl]);assert.deepEqual(errors,[]);
});


test('native Editor and real public renderer: one trusted Twitch player click opens only its opted-in, eligible chat',async t=>{
 const make=(key,{optIn=true,channel='twitchdev',duplicate=false,duplicatePlayer=false,legacyAuto=false,hidePlayer=false,chatWidth=480,adaptive=false,remember=false,compact=false,mobileArena=false,darkTheme=false,playerWidth=480}={})=>{
  const page=createPage({id:'page-'+key,name:'Twitch fixture',slug:key}),root=page.nodes[page.rootId];
  if(adaptive)root.style={padding:'0px',margin:'0px',width:'100%'};
  const add=(type,id,props,width,metadata)=>{const node=createNode(type,{id,parentId:root.id,style:{width:'100%',maxWidth:width+'px',minWidth:'0'},props,metadata});page.nodes[node.id]=node;root.children.push(node.id)};
  if(!hidePlayer){
   if(legacyAuto)add('embed','player-'+key,{embedContent:{version:1,provider:'twitch-live',source:'TwItChDeV',title:'Élő lejátszó',ratio:'landscape',clickToLoad:false}},480,{embedContentVersion:1});
   else add('twitch','player-'+key,{source:'https://www.twitch.tv/TwItChDeV',title:'Élő lejátszó',playerRatio:'landscape',...(adaptive?{adaptiveTwitch:true,rememberTwitchConsent:remember,compactTwitchArena:compact,mobileTwitchArenaViewport:mobileArena}:{})},playerWidth,{contentVersion:1});
  }
  if(duplicatePlayer)add('twitch','other-player-'+key,{source:'twitchdev',title:'Második lejátszó',playerRatio:'landscape'},480,{contentVersion:1});
  add('twitchchat','chat-'+key,{channel,title:'Twitch beszélgetés',darkTheme,...(optIn?{loadWithPlayer:true}:{})},chatWidth,{contentVersion:1});
  if(duplicate)add('twitchchat','other-chat-'+key,{channel,title:'Külön második chat',loadWithPlayer:true},480,{contentVersion:1});
  return createDocument(page,{modern:true});
 };
 const models={
  joint:make('joint'),separate:make('separate',{optIn:false}),mismatch:make('mismatch',{channel:'otherchannel'}),
  duplicate:make('duplicate',{duplicate:true}),duplicateplayer:make('duplicateplayer',{duplicatePlayer:true}),
  automatic:make('automatic',{legacyAuto:true}),missing:make('missing',{hidePlayer:true}),smallchat:make('smallchat',{chatWidth:320}),adaptive:make('adaptive',{adaptive:true,playerWidth:1320,chatWidth:1320}),adaptiveOther:make('adaptiveOther',{adaptive:true,playerWidth:1320,chatWidth:1320}),remember:make('remember',{adaptive:true,remember:true,compact:true,playerWidth:1320,chatWidth:1320}),rememberDelayed:make('rememberDelayed',{adaptive:true,remember:true,compact:true,playerWidth:1320,chatWidth:320}),arena:make('arena',{adaptive:true,remember:true,compact:true,mobileArena:true,darkTheme:true,playerWidth:1320,chatWidth:1320}),arenaMismatch:make('arenaMismatch',{adaptive:true,remember:true,compact:true,mobileArena:true,channel:'otherchannel',playerWidth:1320,chatWidth:1320}),rememberMismatch:make('rememberMismatch',{adaptive:true,remember:true,channel:'otherchannel',playerWidth:1320,chatWidth:1320}),rememberDuplicate:make('rememberDuplicate',{adaptive:true,remember:true,duplicate:true,playerWidth:1320,chatWidth:1320})
 };
 const pageFor=(doc)=>doc.pages[doc.activePageId],published=()=>pageFor(models.joint);
 let draft=structuredClone(models.joint),revision=1;
 const domain='https://native-editor.example.test',publicRoot=resolve(import.meta.dirname,'../../public');
 const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),requests=[],writes=[];
 const routeHandler=async route=>{
  const req=route.request(),url=new URL(req.url());
  const json=body=>route.fulfill({status:200,json:{ok:true,data:body}});
  if(url.origin!==domain){
   if(['player.twitch.tv','www.twitch.tv'].includes(url.hostname))requests.push({host:url.hostname,path:url.pathname,channel:(url.searchParams.get('channel')||'').toLowerCase(),parent:url.searchParams.get('parent'),autoplay:url.searchParams.get('autoplay')});
   return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Intercepted provider</title>'});
  }
  if(url.pathname==='/api/admin/pages')return json(url.searchParams.get('archived')==='1'?[]:[{id:draft.activePageId,slug:'joint',title:'Twitch fixture',content:draft,revision,isPublished:true}]);
  if(url.pathname==='/api/admin/editor'){
   if(req.method()!=='GET'){
    const data=req.postDataJSON();writes.push(data);draft=structuredClone(data.document);
    return json({pageId:draft.activePageId,version:++revision,revisionId:'revision-'+revision});
   }
   return json({page:{id:draft.activePageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]});
  }
  if(url.pathname==='/api/public/pages'){
   const key=url.searchParams.get('slug'),content=url.searchParams.get('preview')==='1'?pageFor(draft):pageFor(models[key]||models.joint);
   return json({id:content.id,slug:key,title:'Twitch fixture',content});
  }
  if(url.pathname==='/api/public/navigation')return json({items:[]});
  if(url.pathname.startsWith('/api/'))return json({siteName:'Fixture',tokens:{}});
  const file=resolve(publicRoot,'.'+(url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname));
  if(!file.startsWith(publicRoot+'/'))return route.fulfill({status:404});
  try{
   const body=await readFile(file);
   return route.fulfill({status:200,contentType:mime[extname(file)]||'application/octet-stream',body:file.endsWith('/visual-page.html')?body.toString().replace('__SANCI_SHELL__','0'):body});
  }catch{return route.fulfill({status:404})}
 };
 await context.route('**/*',routeHandler);
 const editor=await context.newPage(),pub=await context.newPage(),errors=[];
 for(const page of [pub,editor]){page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message))}
 await editor.goto(domain+'/editor-v2/index.html',{waitUntil:'domcontentloaded'});
 // Exercise the real authored Content inspector, not a fixture-only command.
 await editor.locator('.node[data-node-id="chat-joint"]').evaluate(el=>el.click());
 if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
 const checkbox=editor.getByRole('checkbox',{name:'Betöltés a Twitch-lejátszó gombjával'});
 assert.equal(await checkbox.isChecked(),true);
 const themeOption=editor.getByRole('checkbox',{name:'Sötét Twitch-chat'});
 assert.equal(await themeOption.isChecked(),false);await themeOption.check();
 await checkbox.uncheck();await checkbox.check();
 assert.equal(await editor.locator('.creator-twitch-chat-preview iframe').count(),0);
 assert.match(await editor.locator('.creator-twitch-chat-preview').textContent(),/publikált oldalon/);
 assert.equal(writes.length,0);
 await editor.locator('#save').click();
 await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(writes.at(-1).publish,false);
 assert.equal(pageFor(draft).nodes['chat-joint'].props.loadWithPlayer,true);assert.equal(pageFor(draft).nodes['chat-joint'].props.darkTheme,true);
 assert.equal(published().nodes['chat-joint'].props.loadWithPlayer,true);
 await editor.reload();await editor.locator('.node[data-node-id="chat-joint"]').evaluate(el=>el.click());
 if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
 assert.equal(await checkbox.isChecked(),true);
 // The new presentation option is native and opt-in; toggling in the Inspector
 // never creates a remote frame or changes the published page without Publish.
 await editor.locator('.node[data-node-id="player-joint"]').evaluate(el=>el.click());
 await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
 const adaptiveOption=editor.getByRole('checkbox',{name:'Alkalmazkodó Twitch-lejátszó'});
 assert.equal(await adaptiveOption.isChecked(),false);await adaptiveOption.check();
 const rememberOption=editor.getByRole('checkbox',{name:'Twitch-engedély megjegyzése'});
 assert.equal(await rememberOption.isChecked(),false);await rememberOption.check();
 const compactOption=editor.getByRole('checkbox',{name:'Letisztult Twitch-nézet'});
 assert.equal(await compactOption.isChecked(),false);await compactOption.check();
 const arenaOption=editor.getByRole('checkbox',{name:'Twitch-aréna mobil nézet'});
 assert.equal(await arenaOption.isChecked(),false);await arenaOption.check();
 assert.equal(await editor.locator('.visual-embed-player[data-embed-adaptive-twitch="true"] iframe').count(),0);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(pageFor(draft).nodes['player-joint'].props.adaptiveTwitch,true);assert.equal(pageFor(draft).nodes['player-joint'].props.rememberTwitchConsent,true);assert.equal(pageFor(draft).nodes['player-joint'].props.compactTwitchArena,true);assert.equal(pageFor(draft).nodes['player-joint'].props.mobileTwitchArenaViewport,true);assert.equal(published().nodes['player-joint'].props.adaptiveTwitch,undefined);
 await arenaOption.uncheck();await compactOption.uncheck();await rememberOption.uncheck();await adaptiveOption.uncheck();await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.deepEqual(requests,[]);
 const player=()=>pub.locator('#content-canvas button.visual-embed-load').first();
 const chat=()=>pub.locator('#content-canvas [data-twitch-chat-toggle]').first();
 const chatFrames=()=>pub.locator('#content-canvas .creator-twitch-chat iframe');
 const playerFrames=()=>pub.locator('#content-canvas iframe.visual-embed-frame');
 const sharedLabel=/Twitch-lejátszó és chat betöltése/;
 const go=async(key,width=1440)=>{await pub.setViewportSize({width,height:1000});await pub.goto(domain+'/p/'+key,{waitUntil:'domcontentloaded'});await pub.locator('#content-canvas .creator-twitch-chat').first().waitFor()};
 await go('joint');
 const joint=pub.getByRole('button',{name:sharedLabel});
 assert.equal(await joint.count(),1);
 assert.deepEqual(requests,[]);
 await joint.evaluate(el=>{window.detachedTwitchButton=el;el.click();el.click()});
 assert.equal(await playerFrames().count(),0);assert.equal(await chatFrames().count(),0);assert.deepEqual(requests,[]);
 const waitOne=host=>pub.waitForResponse(response=>new URL(response.url()).hostname===host);
 await Promise.all([waitOne('player.twitch.tv'),waitOne('www.twitch.tv'),joint.press('Enter')]);
 assert.equal(await chatFrames().count(),1);assert.equal(await playerFrames().count(),1);
 assert.match(await playerFrames().getAttribute('sandbox'),/allow-scripts allow-same-origin allow-presentation/);
 const playerBox=await playerFrames().boundingBox();assert.ok(playerBox.width>=400&&playerBox.height>=300,JSON.stringify(playerBox));
 assert.equal(await chatFrames().getAttribute('sandbox'),TWITCH_CHAT_SANDBOX);
 assert.deepEqual(requests.map(r=>r.host).sort(),['player.twitch.tv','www.twitch.tv']);
 assert.ok(requests.every(r=>r.parent==='native-editor.example.test'));
 assert.equal(requests.find(r=>r.host==='player.twitch.tv').autoplay,'false');
 assert.equal(requests.find(r=>r.host==='www.twitch.tv').path,'/embed/twitchdev/chat');
 await pub.evaluate(()=>{window.detachedTwitchButton.click();window.detachedTwitchButton.click()});
 assert.equal(requests.length,2);
 await chat().click();assert.equal(await chatFrames().count(),0);assert.equal(await playerFrames().count(),1);
 for(const key of ['separate','mismatch','duplicate','duplicateplayer','smallchat']){
  const before=requests.length;
  await go(key);assert.equal(await pub.getByRole('button',{name:sharedLabel}).count(),0);
  assert.equal(requests.length,before);
  await Promise.all([waitOne('player.twitch.tv'),player().click()]);
  assert.equal(await chatFrames().count(),0);assert.equal(requests.length,before+1);
  if(key!=='smallchat'){
   await Promise.all([waitOne('www.twitch.tv'),chat().click()]);
   assert.equal(await chatFrames().count(),1);
  }else await chat().waitFor({state:'hidden'});
 }
 await go('missing');
 assert.equal(await player().count(),0);
 await Promise.all([waitOne('www.twitch.tv'),chat().click()]);assert.equal(await chatFrames().count(),1);
 const beforeAuto=requests.length;
 await go('automatic');
 assert.equal(requests.length,beforeAuto,'legacy automatic player never bypasses explicit paired consent');
 await Promise.all([waitOne('player.twitch.tv'),waitOne('www.twitch.tv'),pub.getByRole('button',{name:sharedLabel}).click()]);
 const beforeNarrow=requests.length;
 await go('joint',390);
 assert.equal(await pub.getByRole('button',{name:sharedLabel}).count(),0);
 await player().click();assert.equal(await playerFrames().count(),0);
 assert.equal(await pub.locator('.visual-embed-external').getAttribute('href'),'https://www.twitch.tv/TwItChDeV');
 assert.equal(requests.length,beforeNarrow);
 await go('joint',320);
 await chat().waitFor({state:'hidden'});
 assert.equal(await pub.locator('[data-twitch-chat-fallback]').getAttribute('href'),'https://www.twitch.tv/twitchdev');
 await player().click();assert.equal(await chatFrames().count(),0);assert.equal(requests.length,beforeNarrow);
 await pub.setViewportSize({width:1440,height:1000});
 await pub.goto(domain+'/p/joint?preview=1&embed=1',{waitUntil:'domcontentloaded'});
 await pub.locator('.creator-twitch-chat-preview').getByText(/nem kapcsolódik a Twitchhez/).waitFor();
 assert.equal(await pub.getByRole('button',{name:sharedLabel}).count(),0);
 assert.equal(requests.length,beforeNarrow);
 await Promise.all([waitOne('player.twitch.tv'),player().click()]);
 assert.equal(await chatFrames().count(),0);assert.equal(requests.length,beforeNarrow+1);

 // Renderer still obeys real available CSS width, not device name. The fixture
 // uses an edge-to-edge container matching the intended native mobile design.
 const edge=async()=>pub.addStyleTag({content:'.wrap.content-page,#content-canvas{width:100%!important;max-width:none!important;margin:0!important;padding:0!important} main.page{padding-inline:0!important}'});
 const fallback=()=>pub.locator('a.visual-embed-adaptive-fallback');
 const revoke=()=>pub.getByRole('button',{name:'Twitch bezárása'});
 const adaptiveGo=async(key,width)=>{await go(key,width);await edge();};
 let start=requests.length;
 for(const width of [320,390]){
  await adaptiveGo('adaptive',width);await fallback().waitFor({state:'visible'});
  assert.equal(await player().isVisible(),false);assert.equal(await fallback().getAttribute('href'),'https://www.twitch.tv/TwItChDeV');assert.equal(await fallback().getAttribute('target'),'_blank');assert.equal(await playerFrames().count(),0);assert.equal(requests.length,start);
 }
 for(const width of [430,667,1440]){
  await adaptiveGo('adaptive',width);await player().waitFor({state:'visible'});assert.equal(await fallback().isVisible(),false);assert.equal(await playerFrames().count(),0);assert.equal(requests.length,start);
 }
 await adaptiveGo('adaptive',430);
 await player().waitFor({state:'visible'});
 await player().evaluate(el=>el.click());assert.equal(await playerFrames().count(),0);assert.equal(requests.length,start);
 await Promise.all([waitOne('player.twitch.tv'),waitOne('www.twitch.tv'),player().press('Enter')]);assert.equal(await playerFrames().count(),1);assert.equal(await chatFrames().count(),1);
 const checkFrame=async()=>{const box=await playerFrames().boundingBox();assert.ok(box.width>=400&&box.height>=300,JSON.stringify(box));assert.equal(new URL(await playerFrames().getAttribute('src')).searchParams.get('autoplay'),'false')};
 await checkFrame();await revoke().waitFor({state:'visible'});
 await pub.setViewportSize({width:390,height:844});await fallback().waitFor({state:'visible'});assert.equal(await playerFrames().count(),0);
 await pub.setViewportSize({width:667,height:430});await playerFrames().waitFor({state:'attached'});await checkFrame();assert.equal(await fallback().isVisible(),false);
 await adaptiveGo('adaptive',1440);await playerFrames().waitFor({state:'attached'});await checkFrame();await chatFrames().waitFor({state:'attached'});
 // Same browser tab but a different page/channel authorization scope must
 // never inherit an approval. Preview likewise never inherits live consent.
 await adaptiveGo('adaptiveOther',430);await player().waitFor({state:'visible'});assert.equal(await playerFrames().count(),0);assert.equal(await chatFrames().count(),0);
 await pub.goto(domain+'/p/adaptive?preview=1&embed=1',{waitUntil:'domcontentloaded'});await edge();await player().waitFor({state:'visible'});assert.equal(await playerFrames().count(),0);assert.equal(await chatFrames().count(),0);
 await adaptiveGo('adaptive',430);await playerFrames().waitFor({state:'attached'});await revoke().click();assert.equal(await playerFrames().count(),0);assert.equal(await chatFrames().count(),0);
 await adaptiveGo('adaptive',430);await player().waitFor({state:'visible'});assert.equal(await playerFrames().count(),0);assert.equal(await chatFrames().count(),0);
 start=requests.length;
 for(const key of ['rememberMismatch','rememberDuplicate']){
  await adaptiveGo(key,390);await fallback().waitFor({state:'visible'});
  assert.equal(await pub.getByRole('button',{name:'Twitch-lejátszó és chat engedélyezése 180 napra'}).count(),0);
  assert.equal(await chatFrames().count(),0);assert.equal(requests.length,start);
 }
 for(const width of [320,390,430,667,1440]){
  await adaptiveGo('remember',width);await (width<400?fallback():player()).waitFor({state:'visible'});
  assert.equal(await playerFrames().count(),0);assert.equal(await chatFrames().count(),0);assert.equal(requests.length,start);
 }
 await adaptiveGo('remember',320);assert.equal(await pub.getByRole('button',{name:'Twitch-lejátszó és chat engedélyezése 180 napra'}).isVisible(),false);
 await adaptiveGo('remember',390);
 const narrowConsent=pub.getByRole('button',{name:'Twitch-lejátszó és chat engedélyezése 180 napra'});
 await narrowConsent.waitFor({state:'visible'});
 assert.match(await pub.locator('.creator-twitch-chat-notice').textContent(),/sütiket használhat/);
 await narrowConsent.evaluate(el=>el.click());assert.equal(await chatFrames().count(),0);
 await narrowConsent.click();await chatFrames().waitFor({state:'attached'});assert.equal(await playerFrames().count(),0);
 await pub.setViewportSize({width:430,height:844});await playerFrames().waitFor({state:'attached'});await checkFrame();
 assert.equal(await pub.locator('.creator-twitch-chat-title').isVisible(),false);
 assert.equal(await pub.locator('.creator-twitch-chat-controls').isVisible(),false);
 assert.equal(await pub.locator('.creator-twitch-chat-notice').isVisible(),false);
 assert.equal(await revoke().textContent(),'×');
 const rememberedKey=await pub.evaluate(()=>Object.keys(localStorage).find(key=>key.startsWith('sanci:twitch-persistent-consent:')));
 assert.ok(rememberedKey);
 // New tab without inherited sessionStorage, same first-party persistent grant.
 const fresh=await context.newPage();fresh.on('pageerror',error=>errors.push(error.message));await fresh.setViewportSize({width:430,height:844});
 const freshOpen=async()=>{await fresh.goto(domain+'/p/remember',{waitUntil:'domcontentloaded'});await fresh.addStyleTag({content:'.wrap.content-page,#content-canvas{width:100%!important;max-width:none!important;margin:0!important;padding:0!important} main.page{padding-inline:0!important}'});};
 const freshPlayer=fresh.locator('#content-canvas iframe.visual-embed-frame'),freshChat=fresh.locator('#content-canvas .creator-twitch-chat iframe');
 await freshOpen();await freshPlayer.waitFor({state:'attached'});await freshChat.waitFor({state:'attached'});
 assert.equal(await fresh.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.includes('twitch-session-consent')).length),0);
 await freshOpen();await freshPlayer.waitFor({state:'attached'});await freshChat.waitFor({state:'attached'});
 await fresh.setViewportSize({width:390,height:844});await fresh.locator('a.visual-embed-adaptive-fallback').waitFor({state:'visible'});assert.equal(await freshPlayer.count(),0);await freshChat.waitFor({state:'attached'});
 await fresh.setViewportSize({width:667,height:430});await freshPlayer.waitFor({state:'attached'});
 // Scope/channel mismatch and unauthenticated preview never read a saved grant.
 const modes=await fresh.evaluate(async()=>{
  const {readTwitchSessionConsent:read}=await import('/editor-v2/core/creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7');
  return [read(window,{pageId:'page-remember',siteScope:''},'twitchdev',true),read(window,{pageId:'page-remember',siteScope:'/creator/other'},'twitchdev',true),read(window,{pageId:'page-remember',siteScope:''},'otherchannel',true),read(window,undefined,'twitchdev',true)];
 });
 assert.deepEqual(modes,['joint','','','']);
 const previousDraft=draft;draft=structuredClone(models.remember);
 const persistedBefore=await fresh.evaluate(key=>localStorage.getItem(key),rememberedKey);
 await fresh.goto(domain+'/p/remember?preview=1&embed=1',{waitUntil:'domcontentloaded'});
 await fresh.addStyleTag({content:'.wrap.content-page,#content-canvas{width:100%!important;max-width:none!important;margin:0!important;padding:0!important} main.page{padding-inline:0!important}'});
 await fresh.locator('#content-canvas button.visual-embed-load').waitFor({state:'visible'});
 assert.doesNotMatch(await fresh.locator('#content-canvas button.visual-embed-load').textContent(),/180 napra/);
 assert.equal(await freshPlayer.count(),0);assert.equal(await freshChat.count(),0);
 assert.equal(await fresh.evaluate(key=>localStorage.getItem(key),rememberedKey),persistedBefore);
 draft=previousDraft;await freshOpen();await freshPlayer.waitFor({state:'attached'});await freshChat.waitFor({state:'attached'});
 await fresh.getByRole('button',{name:'Twitch bezárása'}).click();await freshPlayer.waitFor({state:'detached'});await freshChat.waitFor({state:'detached'});
 await playerFrames().waitFor({state:'detached'});await chatFrames().waitFor({state:'detached'});assert.equal(await pub.evaluate(key=>localStorage.getItem(key),rememberedKey),null);
 await freshOpen();await fresh.locator('#content-canvas button.visual-embed-load').waitFor({state:'visible'});assert.equal(await freshPlayer.count(),0);
 assert.match(await fresh.locator('#content-canvas button.visual-embed-load').getAttribute('aria-label'),/180 napra/);
 // Expired grants fail closed on next hydration and are removed.
 await fresh.evaluate(key=>localStorage.setItem(key,JSON.stringify({mode:'joint',issuedAt:Date.now()-180*86400000})),rememberedKey);
 await freshOpen();await fresh.locator('#content-canvas button.visual-embed-load').waitFor({state:'visible'});assert.equal(await freshPlayer.count(),0);assert.equal(await freshChat.count(),0);assert.equal(await fresh.evaluate(key=>localStorage.getItem(key),rememberedKey),null);
 // A previously stored player-only grant cannot silently authorize chat.
 // The existing chat action explicitly renews both permissions even when video
 // is already loaded. Compact controls only disappear after the joint grant.
 await fresh.evaluate(key=>localStorage.setItem(key,JSON.stringify({mode:'player',issuedAt:Date.now()})),rememberedKey);
 await freshOpen();await freshPlayer.waitFor({state:'attached'});
 assert.equal(await freshChat.count(),0);
 const upgrade=fresh.getByRole('button',{name:'Twitch-lejátszó és chat engedélyezése 180 napra'});
 await upgrade.waitFor({state:'visible'});await upgrade.evaluate(el=>el.click());assert.equal(await freshChat.count(),0);
 await upgrade.click();await freshChat.waitFor({state:'attached'});
 assert.equal(await fresh.locator('.creator-twitch-chat-title').isVisible(),false);
 assert.equal(await fresh.locator('.creator-twitch-chat-controls').isVisible(),false);
 assert.equal(await fresh.locator('.creator-twitch-chat-notice').isVisible(),false);
 assert.equal(await fresh.getByRole('button',{name:'Twitch bezárása'}).textContent(),'×');
 await freshOpen();await freshPlayer.waitFor({state:'attached'});await freshChat.waitFor({state:'attached'});
 await fresh.getByRole('button',{name:'Twitch bezárása'}).click();await freshChat.waitFor({state:'detached'});
 await fresh.close();
 // Unique opted-in chat with insufficient initial width does not silently
 // downgrade the disclosed joint grant; it attaches when the layout fits.
 await adaptiveGo('rememberDelayed',1440);await player().waitFor({state:'visible'});
 assert.match(await player().getAttribute('aria-label'),/lejátszó és chat/);
 await player().click();await playerFrames().waitFor({state:'attached'});
 assert.equal(await chatFrames().count(),0);
 await pub.locator('[data-node-id=chat-rememberDelayed]').evaluate(el=>el.style.maxWidth='500px');
 await chatFrames().waitFor({state:'attached'});
 assert.equal(await pub.locator('.creator-twitch-chat-controls').isVisible(),false);
 await revoke().click();await chatFrames().waitFor({state:'detached'});
 // Mobile arena is a real whole-document native viewport, not transformed or
 // clipped content, and applies exclusively to a unique opted-in public pair.
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});
 await mobile.route('**/*',routeHandler);
 const phone=await mobile.newPage();phone.setDefaultTimeout(10000);phone.on('pageerror',error=>errors.push(error.message));
 const phoneOpen=async(key,width,height=844)=>{await phone.setViewportSize({width,height});await phone.goto(domain+'/p/'+key,{waitUntil:'domcontentloaded'});await phone.addStyleTag({content:'.wrap.content-page,#content-canvas{width:100%!important;max-width:none!important;margin:0!important;padding:0!important} main.page{padding-inline:0!important}'});};
 const meta=phone.locator('meta[name=viewport]'),phoneFrame=phone.locator('iframe.visual-embed-frame'),phoneChat=phone.locator('.creator-twitch-chat iframe'),phoneButton=phone.locator('button.visual-embed-load'),phoneFallback=phone.locator('a.visual-embed-adaptive-fallback');
 const geometry=()=>phone.evaluate(()=>({layout:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,visual:visualViewport.width,scale:visualViewport.scale,screen:screen.width}));
 let noProvider=requests.length;
 for(const width of [300,319]){
  await phoneOpen('arena',width);await phoneFallback.waitFor({state:'visible'});assert.match(await phoneFallback.textContent(),/fordítsd el/);
  assert.equal(await meta.getAttribute('content'),'width=device-width,initial-scale=1');assert.equal(await phoneFrame.count(),0);assert.equal(requests.length,noProvider);
 }
 await phoneOpen('arenaMismatch',390);await phoneFallback.waitFor({state:'visible'});assert.equal(await meta.getAttribute('content'),'width=device-width,initial-scale=1');
 for(const width of [320,340,360,375,390,415]){
  await phoneOpen('arena',width);await phoneButton.waitFor({state:'visible'});
  assert.equal(await meta.getAttribute('content'),'width=424');
  const g=await geometry();assert.equal(g.layout,424);assert.ok(Math.abs(g.visual-424)<2,JSON.stringify(g));assert.ok(g.scroll<=g.layout+1,JSON.stringify(g));assert.equal(await phoneFrame.count(),0);assert.equal(requests.length,noProvider);
 }
 await phoneOpen('arena',320);await phoneButton.waitFor({state:'visible'});await phoneButton.click();
 await phoneFrame.waitFor({state:'attached'});await phoneChat.waitFor({state:'attached'});
 assert.ok(new URL(await phoneChat.getAttribute('src')).searchParams.has('darkpopout'));
 const arenaBox=await phoneFrame.boundingBox();assert.ok(arenaBox.width>=400&&arenaBox.height>=300,JSON.stringify(arenaBox));
 const orientation=await geometry();assert.ok(orientation.scroll<=orientation.layout+1,JSON.stringify(orientation));
 const closeBox=await phone.getByRole('button',{name:'Twitch bezárása'}).boundingBox();
 assert.ok(closeBox.width*orientation.scale>=44&&closeBox.height*orientation.scale>=44,JSON.stringify({closeBox,orientation}));
 await phoneOpen('arena',360);await phoneFrame.waitFor({state:'attached'});await phoneChat.waitFor({state:'attached'});
 assert.equal(await meta.getAttribute('content'),'width=424');
 assert.equal(await phone.locator('.visual-embed-player').getAttribute('data-embed-fallback-reason'),null);
 assert.equal(await phoneFrame.evaluate(el=>getComputedStyle(el).transform),'none');
 assert.equal(new URL(await phoneFrame.getAttribute('src')).searchParams.get('autoplay'),'false');
 assert.equal(await phone.locator('.creator-twitch-chat-controls').isVisible(),false);
 const cdp=await mobile.newCDPSession(phone);await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1.2});
 await phone.waitForFunction(()=>visualViewport.scale>=1.19);assert.equal(await meta.getAttribute('content'),'width=424');
 await phone.setViewportSize({width:667,height:375});
 await phone.waitForLoadState('networkidle');
 await phone.waitForFunction(()=>document.querySelector('meta[name=viewport]').content==='width=device-width,initial-scale=1');
 await phoneFrame.waitFor({state:'attached'});assert.ok((await phoneFrame.boundingBox()).width>=400);
 await phone.setViewportSize({width:390,height:844});
 await phone.waitForLoadState('networkidle');
 await phone.waitForFunction(()=>document.querySelector('meta[name=viewport]').content==='width=424');
 await phoneFrame.waitFor({state:'attached'});assert.ok((await phoneFrame.boundingBox()).width>=400);
 await phone.getByRole('button',{name:'Twitch bezárása'}).click();await phoneFrame.waitFor({state:'detached'});await phoneChat.waitFor({state:'detached'});
 await phoneOpen('arena',430);await phoneButton.waitFor({state:'visible'});assert.equal(await meta.getAttribute('content'),'width=device-width,initial-scale=1');
 // Desktop-site mode on a touchscreen has a wide document despite the
 // physical screen dimensions. It must not be forced back into portrait mode.
 const desktopPhone=await browser.newContext({viewport:{width:980,height:1200},screen:{width:360,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});
 await desktopPhone.route('**/*',routeHandler);
 const desktopPage=await desktopPhone.newPage();
 await desktopPage.goto(domain+'/p/arena',{waitUntil:'domcontentloaded'});
 await desktopPage.locator('button.visual-embed-load').waitFor({state:'visible'});
 assert.equal(await desktopPage.locator('meta[name=viewport]').getAttribute('content'),'width=device-width,initial-scale=1');
 assert.ok(await desktopPage.evaluate(()=>document.documentElement.clientWidth)>=900);
 assert.equal(await desktopPage.locator('iframe.visual-embed-frame').count(),0);
 await desktopPhone.close();await mobile.close();
 assert.deepEqual(errors,[]);
});

test('published shared footer site consent: home to Twitch, direct decision, deny precedence, cross-tab, expiry and preview isolation',async t=>{
 const {instantiateSanciSiteShell,validatePublicSanciShell}=await import('../../public/editor-v2/core/sanci-site-shell.js');
 const shellDoc=instantiateSanciSiteShell({id:'shared-shell-test',slug:'sanci-site-shell'});
 const shell=shellDoc.pages[shellDoc.activePageId],regions=validatePublicSanciShell(shell);
 const footer=shell.nodes[regions.footerId],row=shell.nodes[footer.children[0]],nav=shell.nodes[row.children.find(id=>shell.nodes[id].type==='navbar')],link=shell.nodes[nav.children[0]];
 link.props={...link.props,text:'Twitch-beállítások',href:'https://www.twitch.tv/p/en/legal/privacy-notice/',twitchSiteConsentChannel:'twitchdev'};
 assert.equal(validatePublicSanciShell(shell).twitchConsentChannel,'twitchdev');
 const make=(key,withTwitch=false)=>{
  const page=createPage({id:'site-page-'+key,name:key,slug:'sanci-route-'+key});
  page.metadata.sanciPublicRoute=key==='home'?'/':'/twitch/';const root=page.nodes[page.rootId];
  const add=(type,props)=>{const node=createNode(type,{parentId:root.id,style:{width:'100%',maxWidth:'720px',minWidth:'0'},props,metadata:{contentVersion:1}});page.nodes[node.id]=node;root.children.push(node.id)};
  add('heading',{text:key,level:'1'});
  if(withTwitch){add('twitch',{source:'twitchdev',title:'Élő lejátszó',playerRatio:'landscape',adaptiveTwitch:true,rememberTwitchConsent:true,compactTwitchArena:true});add('twitchchat',{channel:'twitchdev',title:'Twitch chat',loadWithPlayer:true,darkTheme:true})}
  return page;
 };
 const home=make('home'),twitch=make('twitch',true),domain='https://native-site-consent.example.test',rootDir=resolve(import.meta.dirname,'../../public');
 // Even legacy authored autoplay cannot bypass the published site preference.
 const legacy=createNode('embed',{parentId:home.rootId,style:{width:'600px',height:'360px'},props:{embedContent:{version:1,provider:'twitch-live',source:'twitchdev',title:'Régi lejátszó',ratio:'landscape',clickToLoad:false}},metadata:{embedContentVersion:1}});
 home.nodes[legacy.id]=legacy;home.nodes[home.rootId].children.push(legacy.id);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1366,height:900}}),requests=[],errors=[];
 await context.addInitScript(()=>{window.__tinyReconcileTimers=0;const native=window.setTimeout;window.setTimeout=function(fn,delay,...args){if(fn?.name==='reconcile'&&delay<5)window.__tinyReconcileTimers++;return native.call(this,fn,delay,...args)}});
 const routes=async route=>{
  const url=new URL(route.request().url()),json=data=>route.fulfill({status:200,json:{ok:true,data}});
  if(url.origin!==domain){
   if(['player.twitch.tv','www.twitch.tv'].includes(url.hostname))requests.push(url.hostname);
   return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Intercepted Twitch</title>'});
  }
  if(url.pathname==='/api/public/pages'){
   const page=url.searchParams.get('slug')==='sanci-route-home'?home:twitch;
   return json({id:page.id,slug:page.slug,title:page.name,content:page,siteShell:shell});
  }
  if(url.pathname.startsWith('/api/'))return json({items:[],tokens:{}});
  const canonical=['/','/twitch/'].includes(url.pathname);
  const preview=url.pathname.startsWith('/p/');
  const file=resolve(rootDir,'.'+(canonical||preview?'/visual-page.html':url.pathname));
  if(!file.startsWith(rootDir+'/'))return route.fulfill({status:404});
  try{const body=await readFile(file);return route.fulfill({status:200,contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream',
   body:canonical||preview?body.toString().replace('__SANCI_SHELL__','1').replace('</head>','<meta name="sanci-page-slug" content="'+(url.pathname==='/'?'sanci-route-home':'sanci-route-twitch')+'"></head>'):body});
  }catch{return route.fulfill({status:404})}
 };
 await context.route('**/*',routes);
 const pub=await context.newPage(),other=await context.newPage();
 for(const p of [pub,other]){p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message))}
 const open=async(p,path)=>{await p.goto(domain+path,{waitUntil:'domcontentloaded'});await p.locator('[data-native-sanci-shell-region=footer]').waitFor()};
 const panel=p=>p.locator('.twitch-site-consent-preferences');
 const player=p=>p.locator('iframe.visual-embed-frame'),chat=p=>p.locator('.creator-twitch-chat iframe');
 const allow=p=>panel(p).getByRole('button',{name:'Engedélyezem',exact:true});
 const deny=p=>panel(p).getByRole('button',{name:/Nem engedélyezem|Engedély visszavonása/});
 const pref=p=>p.getByRole('button',{name:'Twitch-beállítások',exact:true});
 await open(pub,'/');await panel(pub).waitFor({state:'visible'});
 assert.equal(await panel(pub).evaluate(el=>el.previousElementSibling?.dataset.nativeSanciShellRegion),'header');
 assert.equal(requests.length,0);await allow(pub).evaluate(el=>el.click());assert.equal(requests.length,0);assert.equal(await panel(pub).isVisible(),true);
 await allow(pub).click();await panel(pub).waitFor({state:'hidden'});assert.equal(requests.length,0);
 const key=await pub.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('sanci:twitch-site-consent:')));
 assert.ok(key);assert.equal(JSON.parse(await pub.evaluate(k=>localStorage.getItem(k),key)).mode,'allow');
 await pub.locator('[data-native-sanci-shell-region=header]').getByRole('link',{name:'Élő adás · Twitch'}).click();await player(pub).waitFor({state:'attached'});await chat(pub).waitFor({state:'attached'});
 assert.equal(await panel(pub).isVisible(),false);assert.equal(await pub.locator('.visual-embed-player button.visual-embed-load').isVisible(),false);
 const closeToggle=p=>p.getByRole('button',{name:'Twitch bezárása',exact:true});
 const startToggle=p=>p.getByRole('button',{name:'Twitch indítása',exact:true});
 const accepted=await pub.evaluate(k=>localStorage.getItem(k),key);
 assert.equal(await closeToggle(pub).textContent(),'Bezárás');assert.equal(await closeToggle(pub).evaluate(el=>el.previousElementSibling?.classList.contains('visual-embed-player')),true,'desktop stays below the player');
 assert.equal(await closeToggle(pub).locator('img').getAttribute('src'),'/assets/platform-marks/twitch-glitch-white.svg');
 await closeToggle(pub).evaluate(el=>el.click());assert.equal(await player(pub).count(),1);
 await closeToggle(pub).click();await player(pub).waitFor({state:'detached'});await chat(pub).waitFor({state:'detached'});
 assert.equal(await startToggle(pub).textContent(),'Indítás');assert.equal(await pub.evaluate(k=>localStorage.getItem(k),key),accepted);
 const stoppedRequests=requests.length;await pub.waitForTimeout(150);assert.equal(requests.length,stoppedRequests);
 // The same document's responsive Page Model rebuild cannot reopen media.
 await pub.setViewportSize({width:667,height:430});await pub.waitForFunction(()=>document.querySelector('.visual-embed-adaptive-close')?.previousElementSibling?.classList.contains('creator-twitch-chat'));await startToggle(pub).waitFor({state:'visible'});assert.equal(await startToggle(pub).evaluate(el=>el.previousElementSibling?.classList.contains('creator-twitch-chat')),true,'stacked mobile puts the sole control below chat');assert.equal(await player(pub).count(),0);assert.equal(await chat(pub).count(),0);
 await pub.setViewportSize({width:1366,height:900});await pub.waitForFunction(()=>document.querySelector('.visual-embed-adaptive-close')?.previousElementSibling?.classList.contains('visual-embed-player'));await startToggle(pub).waitFor({state:'visible'});assert.equal(await startToggle(pub).evaluate(el=>el.previousElementSibling?.classList.contains('visual-embed-player')),true);assert.equal(await requests.length,stoppedRequests);
 await startToggle(pub).click();await player(pub).waitFor({state:'attached'});await chat(pub).waitFor({state:'attached'});
 assert.equal(await pub.evaluate(k=>localStorage.getItem(k),key),accepted);assert.equal(await pub.evaluate(()=>window.__tinyReconcileTimers),0,'site controller owns expiry, no zero-date polling');
 // A real reload and fresh browser tab respect the unchanged global grant.
 await closeToggle(pub).click();await player(pub).waitFor({state:'detached'});await open(pub,'/twitch/');await player(pub).waitFor({state:'attached'});await chat(pub).waitFor({state:'attached'});
 await closeToggle(pub).click();await player(pub).waitFor({state:'detached'});
 await open(other,'/twitch/');await player(other).waitFor({state:'attached'});await chat(other).waitFor({state:'attached'});
 assert.equal(await player(pub).count(),0);assert.equal(await chat(pub).count(),0);
 // Existing page-only consent cannot expand to site consent; denial overrides it.
 await other.evaluate(()=>localStorage.setItem('sanci:twitch-persistent-consent:v1:'+JSON.stringify(['','site-page-twitch','twitchdev']),JSON.stringify({mode:'joint',issuedAt:Date.now()})));
 await pref(other).click();await panel(other).waitFor({state:'visible'});await deny(other).click();
 await other.waitForFunction(k=>{try{return JSON.parse(localStorage.getItem(k))?.mode==='deny'}catch{return false}},key,{timeout:5000});
 assert.equal(JSON.parse(await other.evaluate(k=>localStorage.getItem(k),key)).mode,'deny');await player(other).waitFor({state:'detached'});await chat(other).waitFor({state:'detached'});
 await player(pub).waitFor({state:'detached'});await chat(pub).waitFor({state:'detached'});await startToggle(pub).waitFor({state:'hidden'});
 assert.equal(JSON.parse(await other.evaluate(k=>localStorage.getItem(k),key)).mode,'deny');
 await open(pub,'/');assert.equal(await panel(pub).isVisible(),false);
 await open(pub,'/twitch/');assert.equal(await player(pub).count(),0);assert.equal(await chat(pub).count(),0);
 assert.equal(await pub.locator('.creator-twitch-chat-controls').isVisible(),false);
 const direct=pub.getByRole('button',{name:'Twitch-lejátszó és chat engedélyezése ezen a webhelyen 180 napra'});
 await direct.waitFor({state:'visible'});assert.equal(await panel(pub).isVisible(),false);
 await direct.click();await player(pub).waitFor({state:'attached'});await chat(pub).waitFor({state:'attached'});
 // Site scope is separate and preview never activates the public preference or frames.
 const before=requests.length;
 await pub.goto(domain+'/p/sanci-route-twitch?preview=1&embed=1',{waitUntil:'domcontentloaded'});await pub.locator('.visual-embed-player').waitFor();
 assert.equal(await player(pub).count(),0);assert.equal(await chat(pub).count(),0);assert.equal(await panel(pub).count(),0);assert.equal(requests.length,before);
 await open(pub,'/twitch/');await player(pub).waitFor({state:'attached'});
 await closeToggle(pub).click();await player(pub).waitFor({state:'detached'});await chat(pub).waitFor({state:'detached'});
 await pref(pub).click();await deny(pub).click();await startToggle(pub).waitFor({state:'hidden'});
 await pub.evaluate(k=>{localStorage.removeItem('sanci:twitch-persistent-consent:v1:'+JSON.stringify(['','site-page-twitch','twitchdev']));localStorage.setItem(k,JSON.stringify({mode:'allow',issuedAt:Date.now()-180*86400000}))},key);
 await open(pub,'/twitch/');assert.equal(await player(pub).count(),0);
 // A different channel on the same origin cannot inherit the site's grant.
 await pub.evaluate(k=>localStorage.setItem(k,JSON.stringify({mode:'allow',issuedAt:Date.now()})),key);
 const changed=Object.values(twitch.nodes).find(n=>n.type==='twitch');changed.props.source='otherchannel';
 const changedChat=Object.values(twitch.nodes).find(n=>n.type==='twitchchat');changedChat.props.channel='otherchannel';
 await open(pub,'/twitch/');assert.equal(await player(pub).count(),0);assert.equal(await chat(pub).count(),0);
 // A changed layout that removes the old chat pairing may not undo denial.
 changed.props.source='twitchdev';delete twitch.nodes[changedChat.id];twitch.nodes[twitch.rootId].children=twitch.nodes[twitch.rootId].children.filter(id=>id!==changedChat.id);
 await pub.evaluate(k=>{localStorage.setItem(k,JSON.stringify({mode:'deny',issuedAt:Date.now()}));localStorage.setItem('sanci:twitch-persistent-consent:v1:'+JSON.stringify(['','site-page-twitch','twitchdev']),JSON.stringify({mode:'player',issuedAt:Date.now()}))},key);
 await open(pub,'/twitch/');assert.equal(await player(pub).count(),0);
 assert.deepEqual(errors,[]);
});

test('site revoke reaches a preserved player after native footer-controller replacement',async t=>{
 const {renderEmbedHtml}=await import('../../public/editor-v2/core/creator-embed.js');
 const media=renderEmbedHtml({version:1,provider:'twitch-live',source:'twitchdev',title:'Megőrzött Twitch',ratio:'landscape',clickToLoad:true},{adaptiveTwitch:true,rememberTwitchConsent:true,compactTwitchArena:true});
 const chat=twitchChatHtml({type:'twitchchat'},{channel:'twitchdev',title:'Chat',loadWithPlayer:true},{esc,id:'preserved'});
 const footer='<footer data-native-sanci-shell-region="footer"><a data-page-node-id="pref" href="https://www.twitch.tv/p/en/legal/privacy-notice/">Twitch-beállítások</a></footer>';
 const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>.visual-embed-player{width:600px;height:340px;position:relative}.visual-embed-frame{width:100%;height:100%;border:0}.creator-twitch-chat{width:440px}.creator-twitch-chat [hidden]{display:none!important}.creator-twitch-chat iframe{width:100%;height:300px}</style><header data-native-sanci-shell-region="header">Fejléc</header><main id="canvas">'+media+chat+'</main>'+footer+
 '<script type="module">import {activateEmbeds,activateTwitchSiteConsent,readTwitchSessionConsent} from "/core/creator-embed.js";import {activateTwitchChats} from "/core/authored-twitch-chat.js";const root=document.querySelector("#canvas"),scope={pageId:"preserved-player",siteScope:""};const regions={twitchConsentId:"pref",twitchConsentChannel:"twitchdev"};let site;const activateFooter=()=>{site=activateTwitchSiteConsent(document.querySelector("footer"),regions,{onTwitchPage:true})};activateFooter();const pair=activateTwitchChats(root,{twitchConsentScope:scope,readTwitchConsent:(view,scope,channel,remember)=>{const mode=site.read();return mode==="allow"?"joint":mode==="deny"?"":readTwitchSessionConsent(view,scope,channel,remember)}});activateEmbeds(root,{twitchChatConsent:pair,twitchConsentScope:scope,twitchSiteConsent:site});window.originalPlayer=root.querySelector(".visual-embed-player");window.replaceFooter=()=>{site.dispose();document.querySelector("footer").outerHTML='+JSON.stringify(footer)+';activateFooter();return window.originalPlayer===root.querySelector(".visual-embed-player")};window.removeFooter=()=>{site.dispose();document.querySelector("footer").remove()};</script>';
 const rootDir=process.env.TWITCH_TEST_PUBLIC_ROOT||resolve(import.meta.dirname,'../../public'),domain='https://preserved-footer.example.test';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1366,height:900}});const requests=[];
 // This test must prove explicit decision delivery, not depend on the old
 // erroneous 1ms reconcile loop. Simulate a throttled/background timer;
 // the fixed runtime never schedules the tiny repeating timer.
 await context.addInitScript(()=>{const native=window.setTimeout;window.setTimeout=function(fn,delay,...args){return native.call(this,fn,fn?.name==='reconcile'&&delay<5?60000:delay,...args)}});
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==domain){if(['player.twitch.tv','www.twitch.tv'].includes(url.hostname))requests.push(url.hostname);return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html>'})}
  if(url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:html});
  const file=resolve(rootDir,url.pathname.startsWith('/core/')?'editor-v2'+url.pathname:'.'+url.pathname);
  try{return route.fulfill({status:200,contentType:extname(file)==='.js'?'text/javascript':'image/svg+xml',body:await readFile(file)})}catch{return route.fulfill({status:404})}
 });
 const p=await context.newPage();p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(domain+'/',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>typeof window.replaceFooter==='function').catch(error=>{throw new Error('fixture module failed: '+errors.join('; '),{cause:error})});
 const pref=()=>p.getByRole('button',{name:'Twitch-beállítások'}),player=()=>p.locator('iframe.visual-embed-frame'),chatFrame=()=>p.locator('.creator-twitch-chat iframe');
 await pref().click();await p.getByRole('button',{name:'Engedélyezem',exact:true}).click();
 await player().waitFor({state:'attached'});await chatFrame().waitFor({state:'attached'});
 assert.equal(await p.evaluate(()=>window.replaceFooter()),true,'player host is really preserved');
 await pref().click();await p.getByRole('button',{name:'Engedély visszavonása',exact:true}).click();
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('sanci:twitch-site-consent:v1:'+JSON.stringify(['site-default','twitchdev']))).mode),'deny');
 await player().waitFor({state:'detached'});await chatFrame().waitFor({state:'detached'});
 // Restart consent, stop media, replace only footer again, then direct start
 // must still use the same granted site decision and preserved host.
 await pref().click();await p.getByRole('button',{name:'Engedélyezem',exact:true}).click();
 await player().waitFor({state:'attached'});await chatFrame().waitFor({state:'attached'});
 await p.getByRole('button',{name:'Twitch bezárása',exact:true}).click();await player().waitFor({state:'detached'});await chatFrame().waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>window.replaceFooter()),true);
 const start=p.getByRole('button',{name:'Twitch indítása',exact:true});await start.waitFor({state:'visible'});
 assert.equal(await player().count(),0);assert.equal(await chatFrame().count(),0);
 await start.click();await player().waitFor({state:'attached'});await chatFrame().waitFor({state:'attached'});
 await pref().click();await p.getByRole('button',{name:'Engedély visszavonása',exact:true}).click();await player().waitFor({state:'detached'});await chatFrame().waitFor({state:'detached'});
 // Losing the validated footer entirely is different from a same-render
 // replacement. A stale preserved player must fail closed even if an old
 // page-only grant still exists.
 await pref().click();await p.getByRole('button',{name:'Engedélyezem',exact:true}).click();await player().waitFor({state:'attached'});await chatFrame().waitFor({state:'attached'});
 await p.evaluate(()=>{localStorage.setItem('sanci:twitch-persistent-consent:v1:'+JSON.stringify(['','preserved-player','twitchdev']),JSON.stringify({mode:'joint',issuedAt:Date.now()}));window.removeFooter()});
 await player().waitFor({state:'detached'});await chatFrame().waitFor({state:'detached'});
 assert.deepEqual(errors,[]);
});

test('site consent panel keeps explicit open and keyboard focus only on same document/channel responsive shell replacement',async t=>{
 const {instantiateSanciSiteShell,validatePublicSanciShell}=await import('../../public/editor-v2/core/sanci-site-shell.js');
 const shellDoc=instantiateSanciSiteShell({id:'responsive-consent-shell',slug:'sanci-site-shell'}),shell=shellDoc.pages[shellDoc.activePageId],regions=validatePublicSanciShell(shell),footer=shell.nodes[regions.footerId],row=shell.nodes[footer.children[0]],nav=shell.nodes[row.children.find(id=>shell.nodes[id].type==='navbar')],link=shell.nodes[nav.children[0]];
 let channel='twitchdev';const domain='https://responsive-consent.example.test',tenant='https://other-consent.example.test',rootDir=resolve(import.meta.dirname,'../../public');
 function shellFor(){const copy=structuredClone(shell);copy.nodes[link.id].props={...link.props,text:'Twitch-beállítások',href:'https://www.twitch.tv/p/en/legal/privacy-notice/',twitchSiteConsentChannel:channel};assert.equal(validatePublicSanciShell(copy).twitchConsentChannel,channel);return copy;}
 function pageFor(isTenant=false){const page=createPage({id:isTenant?'tenant-page':'responsive-consent-page',name:'Twitch consent',slug:isTenant?'tenant-page':'sanci-route-twitch'});if(!isTenant)page.metadata.sanciPublicRoute='/twitch/';const root=page.nodes[page.rootId],add=(type,props)=>{const node=createNode(type,{parentId:root.id,style:{width:'100%',maxWidth:'720px',minWidth:'0'},props,metadata:{contentVersion:1}});page.nodes[node.id]=node;root.children.push(node.id)};add('heading',{text:'Twitch consent',level:'1'});add('twitch',{source:channel,title:'Élő lejátszó',playerRatio:'landscape',adaptiveTwitch:true,rememberTwitchConsent:true,compactTwitchArena:true});add('twitchchat',{channel,title:'Twitch chat',loadWithPlayer:true,darkTheme:true});return page;}
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());const context=await browser.newContext({viewport:{width:1366,height:900}}),requests=[],errors=[];
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url()),json=data=>route.fulfill({status:200,json:{ok:true,data}});
  if(![domain,tenant].includes(u.origin)){if(['player.twitch.tv','www.twitch.tv'].includes(u.hostname))requests.push(u.hostname);return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Intercepted Twitch</title>'});}
  const foreign=u.origin===tenant;if(u.pathname==='/api/public/pages'){const page=pageFor(foreign);return json({id:page.id,slug:page.slug,title:page.name,content:page,siteShell:shellFor()});}
  if(u.pathname.startsWith('/api/'))return json({items:[],tokens:{}});
  const canonical=u.pathname==='/twitch/'||u.pathname.startsWith('/p/'),file=resolve(rootDir,'.'+(canonical?'/visual-page.html':u.pathname));
  if(!file.startsWith(rootDir+'/'))return route.fulfill({status:404});
  try{const body=await readFile(file);return route.fulfill({status:200,contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream',body:canonical?body.toString().replace('__SANCI_SHELL__',foreign?'0':'1').replace('</head>','<meta name="sanci-page-slug" content="'+(foreign?'tenant-page':'sanci-route-twitch')+'"></head>'):body});}catch{return route.fulfill({status:404});}
 });
 const tab=await context.newPage();tab.setDefaultTimeout(10000);tab.on('pageerror',e=>errors.push(e.message));
 const panel=()=>tab.locator('.twitch-site-consent-preferences'),pref=()=>tab.getByRole('button',{name:'Twitch-beállítások',exact:true}),deny=()=>panel().getByRole('button',{name:/Nem engedélyezem|Engedély visszavonása/}),allow=()=>panel().getByRole('button',{name:'Engedélyezem',exact:true}),player=()=>tab.locator('iframe.visual-embed-frame'),chat=()=>tab.locator('.creator-twitch-chat iframe'),key='sanci:twitch-site-consent:v1:'+JSON.stringify(['site-default','twitchdev']);
 await tab.goto(domain+'/twitch/',{waitUntil:'domcontentloaded'});await pref().waitFor();await pref().focus();await pref().press('Enter');await panel().waitFor({state:'visible'});assert.equal(requests.length,0);
 await allow().focus();await allow().press('Enter');await player().waitFor({state:'attached'});await chat().waitFor({state:'attached'});
 const accepted=await tab.evaluate(k=>localStorage.getItem(k),key);assert.equal(JSON.parse(accepted).mode,'allow');await tab.getByRole('button',{name:'Twitch bezárása',exact:true}).click();await player().waitFor({state:'detached'});await chat().waitFor({state:'detached'});const stopped=requests.length;
 await pref().focus();await pref().press('Enter');await panel().waitFor({state:'visible'});await deny().focus();assert.equal(await deny().evaluate(el=>document.activeElement===el),true);
 await panel().evaluate(el=>{window.__responsiveConsentPanel=el});await tab.setViewportSize({width:667,height:430});await tab.waitForFunction(()=>document.querySelector('.visual-embed-adaptive-close')?.previousElementSibling?.classList.contains('creator-twitch-chat'));await tab.waitForFunction(()=>document.querySelector('.twitch-site-consent-preferences')!==window.__responsiveConsentPanel);
 assert.equal(await panel().isVisible(),true);assert.equal(await deny().evaluate(el=>document.activeElement===el),true);assert.equal(await tab.evaluate(k=>localStorage.getItem(k),key),accepted);assert.equal(await player().count(),0);assert.equal(await chat().count(),0);assert.equal(requests.length,stopped);
 await deny().press('Enter');await panel().waitFor({state:'hidden'});assert.equal(JSON.parse(await tab.evaluate(k=>localStorage.getItem(k),key)).mode,'deny');assert.equal(await pref().evaluate(el=>document.activeElement===el),true);assert.equal(requests.length,stopped);
 // Opening preferences is not a decision, and a different channel/snapshot
 // cannot inherit the open or focused presentation state.
 await pref().press('Enter');await panel().waitFor({state:'visible'});await allow().focus();await panel().evaluate(el=>{window.__responsiveConsentPanel=el});channel='secondchannel';await tab.setViewportSize({width:1366,height:900});await tab.waitForFunction(()=>document.querySelector('.twitch-site-consent-preferences')!==window.__responsiveConsentPanel);
 await panel().waitFor({state:'hidden'});assert.equal(await tab.evaluate(()=>document.activeElement?.closest('.twitch-site-consent-preferences')!==null),false);assert.equal(await tab.evaluate(()=>localStorage.getItem('sanci:twitch-site-consent:v1:'+JSON.stringify(['site-default','secondchannel']))),null);assert.equal(await player().count(),0);assert.equal(await chat().count(),0);assert.equal(requests.length,stopped);
 await pref().focus();await pref().press('Enter');await panel().waitFor({state:'visible'});await tab.goto(domain+'/p/sanci-route-twitch?preview=1&embed=1',{waitUntil:'domcontentloaded'});await tab.locator('.visual-embed-player').waitFor();assert.equal(await panel().count(),0);assert.equal(await player().count(),0);assert.equal(await chat().count(),0);assert.equal(requests.length,stopped);
 await tab.goto(tenant+'/p/tenant-page',{waitUntil:'domcontentloaded'});await tab.locator('.visual-embed-player').waitFor();assert.equal(await panel().count(),0);assert.equal(await player().count(),0);assert.equal(await chat().count(),0);assert.equal(requests.length,stopped);assert.deepEqual(errors,[]);
});
