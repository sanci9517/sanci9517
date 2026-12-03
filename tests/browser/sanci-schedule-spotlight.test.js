import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';

const url='https://schedule.example.test';
const event={title:'Szombati Fortnite-adás',id:'1b8b145a-e56b-4406-ba96-54646418574f',status:'scheduled',platform:'Twitch',
 startsAt:'2026-12-05T13:00',endsAt:null,url:'https://www.twitch.tv/sanci9517',
 imageAssetId:'75afc3a8-25c7-4354-ba2d-c6bf353440b2'};
const canvas=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/sanci-schedule-spotlight.css">
<style>body{margin:0;color:white;background:#211923}main{width:calc(100% - 24px);margin:auto;max-width:1100px}</style>
<main data-dd-root="schedule"><section data-dd-role="edition-intro"><h1>Adásrend.</h1></section><section data-dd-role="schedule-board"><h2>Heti naptár</h2><button>Tovább</button></section></main>
<script type="module">import {mountScheduleSpotlight} from '/assets/sanci-schedule-spotlight.js';window.stop=mountScheduleSpotlight(document.querySelector('main'));</script>`;
const jpg='<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><path d="M0 0h1600v900H0z" fill="#88334e"/></svg>';
test('the next programmed stream exposes artwork and an actual calendar file without touching the weekly calendar',async t=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 t.after(()=>b.close());
 for(const [width,mode] of [[320,'ok'],[1366,'ok'],[390,'none'],[390,'broken-art']]){
  const cx=await b.newContext(width<500?{...devices['Pixel 7'],viewport:{width,height:820},reducedMotion:'reduce'}:{viewport:{width,height:900},reducedMotion:'reduce'});
  const p=await cx.newPage();
  const issued=[];
  p.on('pageerror',error=>t.diagnostic(error.message));
  await p.clock.setFixedTime(new Date('2026-12-03T14:00:00Z'));
  await p.route(url+'/**',async route=>{
   const u=new URL(route.request().url()),path=u.pathname;
   if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:canvas});
   if(path==='/api/public/schedule'){
    issued.push(Object.fromEntries(u.searchParams));
    return route.fulfill({json:{ok:true,data:mode==='none'?[{...event,status:'cancelled'}]:[event]}});
   }
   if(path.startsWith('/media/'))return route.fulfill(mode==='broken-art'?{status:404}:{contentType:'image/svg+xml',body:jpg});
   if(!/^\/(?:assets|editor-v2)\/(?:[a-z\d-]+\/)*[a-z\d.-]+\.(?:css|js)$/i.test(path))return route.abort();
   return route.fulfill({contentType:path.endsWith('.css')?'text/css':'text/javascript',body:await readFile(new URL('../../public'+path,import.meta.url))});
  });
  const reply=p.waitForResponse(r=>r.url().includes('/api/public/schedule?'));
  await p.goto(url+'/');await reply;
  if(mode==='none'){
   await p.getByRole('heading',{name:'Heti naptár',exact:true}).waitFor();
   assert.equal(await p.locator('.dd-schedule-next-card').count(),0);
  }else{
   await p.getByRole('heading',{name:event.title,exact:true}).waitFor();
   const card=p.locator('.dd-schedule-next-card');
   assert.equal(await p.locator('.dd-schedule-next-card + [data-dd-role="schedule-board"]').count(),1);
   assert.equal(await card.locator('time').getAttribute('datetime'),'2026-12-05T12:00:00.000Z');
   assert.equal(await card.locator('.dd-schedule-next-clock').textContent(),'13:00');
   assert.equal(await card.evaluate(el=>getComputedStyle(el).animationName),'none');
   if(mode==='broken-art')await card.locator('.dd-schedule-next-art').waitFor({state:'detached'});
   else{
    await p.waitForFunction(()=>document.querySelector('.dd-schedule-next-image')?.naturalWidth===1600);
    const art=await card.locator('img').boundingBox();
    assert.ok(art.width>0&&art.height>=130);
   }
   const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('link',{name:'Naptárfájl letöltése'}).click()]);
   assert.equal(download.suggestedFilename(),'sanci-kovetkezo-adas.ics');
   const ics=await readFile(await download.path(),'utf8');
   assert.match(ics,/DTSTART:20261205T120000Z/);assert.doesNotMatch(ics,/DTEND/);
  }
  assert.ok(await p.getByRole('button',{name:'Tovább',exact:true}).isEnabled());
  assert.equal(issued.length,1);assert.equal(issued[0].statuses,'scheduled');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.evaluate(()=>window.stop?.());await cx.close();
 }
});
