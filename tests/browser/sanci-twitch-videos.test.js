import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

test('public Twitch archive loads only on request, renders safely, and exposes honest empty/unavailable states',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});t.after(()=>browser.close());
 const html=`<!doctype html><meta charset="utf-8"><main><section data-twitch-vods><h2>Korábbi adások.</h2><p data-vod-status role="status">A lista csak kérésre töltődik be.</p><button data-vod-load>Adások betöltése</button><div data-vod-grid hidden></div></section></main><script type="module">import {mountRecentTwitchVideos} from '/assets/sanci-twitch-videos.js';window.stop=mountRecentTwitchVideos(document.querySelector('[data-twitch-vods]'));</script>`;
 const video={id:'123456789',title:'<script>unsafe</script> adás',createdAt:'2026-12-03T13:00:00.000Z',durationSeconds:3723,viewCount:314,thumbnail:'https://static-cdn.jtvnw.net/cf_vods/abc/thumb-640x360.jpg'};
 for(const scenario of [
  {width:1024,data:{state:'ready',videos:[video,{...video,id:'999',thumbnail:'https://evil.test/image.jpg'}]}},
  {width:390,data:{state:'stale',videos:[video]}},
  {width:390,data:{state:'ready',videos:[]},message:/nincs nyilvánosan visszanézhető adás/i},
  {width:390,data:{state:'unavailable',videos:[]},message:/nem sikerült betölteni a korábbi adásokat/i},
 ]){
  const page=await browser.newPage({viewport:{width:scenario.width,height:800}});let apiCalls=0;
  // Keep the valid image deterministic offline; exercise the real renderer's
  // safe URL check without depending on the Twitch CDN or leaking requests.
  let unsafeThumbnailRequests=0;
  await page.route('https://static-cdn.jtvnw.net/**',route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFOsAAAAASUVORK5CYII=','base64')}));
  await page.route('https://evil.test/**',route=>{unsafeThumbnailRequests++;return route.abort()});
  await page.route('https://sanci.test/**',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   if(url.pathname==='/api/public/twitch-videos'){
    apiCalls++;assert.equal(request.method(),'GET');assert.equal(url.search,'');assert.equal(request.headers()['x-sanci-video-feed'],'1');assert.equal(request.postData(),null);
    return route.fulfill({json:{ok:true,data:scenario.data}});
   }
   if(url.pathname==='/assets/sanci-twitch-videos.js')return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../../public/assets/sanci-twitch-videos.js',import.meta.url))});
   return route.abort();
  });
  await page.goto('https://sanci.test/');
  const button=page.getByRole('button',{name:'Adások betöltése'});
  await page.getByText('A lista csak kérésre töltődik be.').waitFor();assert.equal(apiCalls,0,'no automatic provider request');
  await button.click();
  if(scenario.message){await page.getByText(scenario.message).waitFor();assert.equal(await page.locator('.twitch-vod-card').count(),0)}
  else{
   await page.locator('.twitch-vod-title').first().waitFor();
   assert.equal(await page.locator('.twitch-vod-card').count(),scenario.data.videos.length);
   assert.equal(await page.locator('.twitch-vod-title').first().innerText(),video.title);
   assert.equal(await page.locator('script').count(),1,'provider text is never interpreted as markup');
   assert.match(await page.locator('.twitch-vod-facts').first().innerText(),/1:02:03\s*·\s*314 megtekintés/);
   const link=page.getByRole('link',{name:'Adás megnyitása a Twitchen ↗'}).first();
   assert.equal(await link.getAttribute('href'),'https://www.twitch.tv/videos/123456789');assert.equal(await link.getAttribute('rel'),'noopener noreferrer');assert.equal(await link.getAttribute('target'),'_blank');
   if(scenario.width>400)assert.equal(await page.locator('.twitch-vod-thumbnail').count(),1,'attacker controlled image source is excluded');
  }
  assert.equal(unsafeThumbnailRequests,0,'attacker-controlled thumbnail is never requested');assert.equal(apiCalls,1);await page.evaluate(()=>window.stop());await page.close();
 }
});
