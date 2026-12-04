import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

test('recent list handles real card shape, opt-in player, mobile link, and honest empty states',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const root='https://sanci.test';
 const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/sanci-twitch-studio.css">
 <main><section data-dd-role="clips"><h2>Az adásból.</h2><p>Két kiemelt klip.</p></section><section id="archive">Korábbi adások</section></main>
 <script type="module">import {mountRecentTwitchClips} from '/assets/sanci-recent-clips.js';window.stop=mountRecentTwitchClips(document.querySelector('main'));</script>`;
 const fake={id:'NewClip',title:'<Game> rendben',url:'https://www.twitch.tv/sanci9517/clip/NewClip',thumbnail:'https://evil.test/image.jpg',createdAt:'2026-12-03T13:00:00Z',duration:26.3};
 const cases=[
  {width:1024,response:{state:'ready',clips:[fake],windowDays:180}},
  {width:320,response:{state:'ready',clips:[fake],windowDays:180}},
  {width:390,response:{state:'ready',clips:[],windowDays:180},message:/elmúlt 180 napban nincs másik klip/i},
  {width:390,response:{state:'unavailable',clips:[],windowDays:180},message:/nem sikerült frissíteni a kliplistát/i},
 ];
 for(const item of cases){
  const page=await browser.newPage({viewport:{width:item.width,height:800}});
  const requests=[];
  await page.route(root+'/**',async route=>{
   const url=new URL(route.request().url()),path=url.pathname;
   if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
   if(path==='/api/public/twitch-clips'){
    requests.push('feed');assert.equal(route.request().headers()['x-sanci-clip-feed'],'1');
    return route.fulfill({json:{ok:true,data:item.response}});
   }
   if(!/^\/assets\/[a-z\d-]+\.(?:css|js)$/.test(path))return route.abort();
   return route.fulfill({contentType:path.endsWith('.css')?'text/css':'text/javascript',body:await readFile(new URL('../../public'+path,import.meta.url))});
  });
  await page.route('https://clips.twitch.tv/embed?**',route=>{
   requests.push('embed');
   const url=new URL(route.request().url());assert.equal(url.searchParams.get('clip'),'NewClip');
   assert.equal(url.searchParams.get('parent'),'sanci.test');assert.equal(url.searchParams.get('autoplay'),'false');
   return route.fulfill({body:'<button>Play</button>',contentType:'text/html'});
  });
  await page.goto(root+'/');
  await page.getByRole('heading',{name:'Friss klipek',exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:/Összes klip a Twitchen/}).getAttribute('href'),'https://www.twitch.tv/sanci9517/clips');
  assert.ok(await page.locator('[data-dd-role="clips"] + .dd-recent-clips + #archive').count());
  if(item.message){
   await page.getByText(item.message).waitFor();
   assert.equal(await page.locator('.dd-recent-card').count(),0);
  }else{
   await page.getByText('<Game> rendben',{exact:true}).waitFor();
   assert.equal(await page.getByText('0:26',{exact:true}).count(),1);
   const link=page.locator('.dd-recent-action');
   assert.equal(await link.getAttribute('href'),fake.url);
   assert.equal(await page.locator('.dd-recent-poster').count(),0);
   assert.deepEqual(requests,['feed']);
   if(item.width>400){
    await link.click();
    await page.frameLocator('iframe').getByRole('button',{name:'Play'}).waitFor();
    assert.equal(await page.getByRole('dialog',{name:'<Game> rendben'}).count(),1);
    assert.deepEqual(requests,['feed','embed']);
    await page.getByRole('button',{name:'Bezárás',exact:true}).click();
    assert.equal(await page.locator('iframe').count(),0);
   }else{
    assert.equal(await link.getAttribute('aria-haspopup'),null);
    assert.equal(await link.innerText(),'Megnyitás a Twitchen ↗');
   }
  }
  await page.evaluate(()=>window.stop());
  assert.equal(await page.locator('.dd-recent-clips').count(),0);
  assert.equal(await page.getByText('Két kiemelt klip.',{exact:true}).count(),1);
  await page.close();
 }
});
