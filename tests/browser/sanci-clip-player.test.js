import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {sanciClipEmbed} from '../../public/assets/sanci-clip-player.js';

const origin='https://sanci.example.test';
const victory='PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa';
const slow='TenaciousCooperativeLatteOptimizePrime-PjGofm09MWKCo9t7';
const twitch=id=>'https://www.twitch.tv/sanci9517/clip/'+id;

test('exact source, HTTPS, narrow origin and explicit autoplay opt-out',()=>{
 const url=new URL(sanciClipEmbed(twitch(victory),'sanci.example.test'));
 assert.equal(url.origin,'https://clips.twitch.tv');
 assert.equal(url.pathname,'/embed');
 assert.deepEqual([...url.searchParams],[['clip',victory],['parent','sanci.example.test'],['autoplay','false']]);
 for(const bad of ['http://www.twitch.tv/sanci9517/clip/Test','https://www.twitch.tv.evil.test/sanci9517/clip/Test',
  'https://www.twitch.tv/another/clip/Test','https://www.twitch.tv/sanci9517/clip/%2f','javascript:void(0)',
  twitch(victory)+'?autoplay=true','https://user@www.twitch.tv/sanci9517/clip/Test']){
  assert.equal(sanciClipEmbed(bad,'sanci.example.test'),null,bad);
 }
 for(const bad of ['localhost','sanci.example.test:8080','sanci.example.test&autoplay=true','https://sanci.example.test']){
  assert.equal(sanciClipEmbed(twitch(victory),bad),null,bad);
 }
});

test('native clip actions create one player lazily, preserve original links and remove iframe on dismissal',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1100,height:800},reducedMotion:'reduce'});
 const local=async name=>readFile(new URL('../../public/assets/'+name,import.meta.url),'utf8');
 const fixture=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/stage.css">
 <body data-sanci-native-page="twitch"><main id="root">
 <a id="victory" href="${twitch(victory)}">Klip a Twitchen</a>
 <a id="slow" href="${twitch(slow)}">Klip a Twitchen</a></main>
 <script type="module">import {enhanceSanciClipPlayer} from '/stage.js';
 window.release=enhanceSanciClipPlayer(document.querySelector('main'),['victory','slow'].map(id=>({link:document.getElementById(id),title:id})));
 </script>`;
 let embeds=[];
 await page.route(origin+'/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/stage.css')return route.fulfill({contentType:'text/css',body:await local('sanci-twitch-studio.css')});
  if(path==='/stage.js')return route.fulfill({contentType:'text/javascript',body:await local('sanci-clip-player.js')});
  return route.fulfill({contentType:'text/html',body:fixture});
 });
 await page.route('https://clips.twitch.tv/embed?**',route=>{
  embeds.push(new URL(route.request().url()).searchParams.get('clip'));
  return route.fulfill({contentType:'text/html',body:'<button type="button">Fixture play</button>'});
 });
 await page.route('https://www.twitch.tv/**',route=>route.fulfill({contentType:'text/html',body:'Twitch fallback'}));
 await page.goto(origin);
 await page.locator('#victory').focus();
 assert.equal(await page.locator('iframe').count(),0);
 assert.deepEqual(embeds,[]);
 await page.keyboard.press('Enter');
 const dialog=page.getByRole('dialog',{name:'victory'});
 await dialog.waitFor();
 await dialog.frameLocator('iframe').getByRole('button',{name:'Fixture play'}).waitFor();
 assert.deepEqual(embeds,[victory]);
 assert.equal(await dialog.getByRole('link').getAttribute('href'),twitch(victory));
 assert.equal(await dialog.evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Bezárás');
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('iframe').count(),0);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'victory');
 await page.locator('#slow').click();
 await page.frameLocator('iframe').getByRole('button',{name:'Fixture play'}).waitFor();
 assert.deepEqual(embeds,[victory,slow]);
 await page.setViewportSize({width:390,height:780});
 await page.getByRole('dialog').waitFor({state:'hidden'});
 assert.equal(await page.locator('iframe').count(),0);
 assert.equal(await page.locator('#slow').innerText(),'Klip a Twitchen');
 await page.setViewportSize({width:400,height:780});
 await page.locator('#slow').click();
 const frame=await page.locator('iframe').boundingBox();
 assert.ok(frame.width>=400&&frame.height>=300);
 await page.evaluate(()=>window.release());
 assert.equal(await page.locator('dialog').count(),0);
 assert.equal(await page.locator('#slow').innerText(),'Klip a Twitchen');
 await page.setViewportSize({width:320,height:780});
 await Promise.all([page.waitForURL(twitch(slow)),page.locator('#slow').click()]);
});

test('320px mobile uses one same-site video after Play and never opens a Twitch frame',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:680},isMobile:true,hasTouch:true});
 const media='/media/7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc';
 let mediaRequests=0,providerRequests=0;
 await page.route('https://clips.twitch.tv/**',route=>{providerRequests++;return route.abort()});
 await page.route(origin+'/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/stage.js')return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../../public/assets/sanci-clip-player.js',import.meta.url))});
  if(path===media){
   mediaRequests++;
   if(process.env.SANCI_TEST_CLIP)return route.fulfill({path:process.env.SANCI_TEST_CLIP,contentType:'video/webm'});
   return route.fulfill({status:404});
  }
  return route.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><main><a href="${twitch(victory)}">Klip a Twitchen</a></main>
  <script type="module">import {enhanceSanciClipPlayer} from '/stage.js';enhanceSanciClipPlayer(document.querySelector('main'),[{link:document.querySelector('a'),title:'Victory',media:'${media}'}]);</script>`});
 });
 await page.goto(origin);
 const play=page.getByRole('link',{name:/Victory.*klip lejátszása/});
 await play.waitFor();
 assert.equal(mediaRequests,0);
 await play.tap();
 const video=page.locator('dialog video');
 await video.waitFor();
 assert.equal(await video.getAttribute('src'),media);
 assert.deepEqual(await video.evaluate(v=>[v.controls,v.playsInline]),[true,true]);
 if(process.env.SANCI_TEST_CLIP)await page.waitForFunction(()=>document.querySelector('video').currentTime>.25);
 else await page.getByText('A lejátszó nem tudta megnyitni ezt a videót.',{exact:false}).waitFor();
 assert.equal(mediaRequests,1);
 assert.equal(providerRequests,0);
 await page.getByRole('button',{name:'Bezárás',exact:true}).click();
 assert.equal(await page.locator('video').count(),0);
});

test('the watch shelf decorates the public authored text nodes and keeps their real durations',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:680}});
 page.on('pageerror',error=>t.diagnostic(error.message));
 page.on('requestfailed',request=>t.diagnostic(request.url()+' '+request.failure()?.errorText));
 await page.route(origin+'/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><main><section data-dd-role="clips"><article data-dd-role="clip" data-dd-open-card="1"><h2>Victory</h2><div class="visual-layout-managed visual-editor-node creator-node" data-content-type="text">0:06 · A kör vége.</div></article></section></main>
  <script type="module">import {dressSanciWatchCards} from '/assets/sanci-watch.js';dressSanciWatchCards(document.querySelector('main'));</script>`});
  if(!/^\/(?:assets|editor-v2)\/(?:[a-z\d-]+\/)*[a-z\d.-]+\.js$/i.test(path))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../../public'+path,import.meta.url))});
 });
 await page.goto(origin);
 await page.locator('.dd-watch-play').waitFor({state:'attached',timeout:6000});
 assert.equal(await page.locator('.dd-watch-tag > span').last().textContent(),'0:06');
 assert.equal(await page.locator('[data-content-type="text"]').textContent(),'A kör vége.');
});
