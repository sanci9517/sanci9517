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
