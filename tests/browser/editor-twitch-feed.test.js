import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {twitchFeedDefaults,twitchFeedHtml} from '../../public/editor-v2/core/authored-twitch-feed.js';
const defaults=patch=>({...twitchFeedDefaults('twitchfeed'),showThumbnail:false,...patch});
const html=(patch={},opts={})=>twitchFeedHtml({type:'twitchfeed'},defaults(patch),opts);
test('native Twitch feed auto-loads clips only, shares pending projection, retries VOD, and disables draft/Canvas requests',async t=>{
 const moduleSource=await readFile(new URL('../../public/editor-v2/core/authored-twitch-feed.js',import.meta.url));
 const observedAt=new Date(Date.now()-6*60_000).toISOString(),createdAt=new Date(Date.now()-3600_000).toISOString();
 const clip={id:'FixtureClip',title:'<script>bad()</script>',createdAt,duration:5.2,url:'https://www.twitch.tv/sanci9517/clip/FixtureClip',thumbnail:null};
 const video={id:'123456',title:'Korábbi adás',createdAt,durationSeconds:3661,viewCount:0,url:'https://www.twitch.tv/videos/123456',thumbnail:null};
 const calls=[],errors=[];
 const server=createServer((req,res)=>{
  if(req.url==='/fixture'){
   res.setHeader('content-type','text/html');
   return res.end(`<!doctype html><meta charset=utf-8><main id="public">${html({title:'Klipek A'})}${html({title:'Klipek B'})}${html({feedKind:'videos',title:'VOD',limit:'6'})}</main><aside id="preview">${html({title:'Preview clips'})}${html({feedKind:'videos',title:'Preview VOD'})}</aside><aside id="canvas">${html({},{editor:true})}</aside><aside id="other-site">${html({title:"Other-site clips"})}</aside><script type=module>import {activateTwitchFeeds} from '/feed.js';activateTwitchFeeds(document.querySelector('#preview'),{preview:true});activateTwitchFeeds(document.querySelector('#canvas'));activateTwitchFeeds(document.querySelector('#other-site'),{enabled:false});activateTwitchFeeds(document.querySelector('#public'));</script>`);
  }
  if(req.url==='/feed.js'){res.setHeader('content-type','text/javascript');return res.end(moduleSource);}
  if(req.url==='/api/public/twitch-clips'){
   calls.push({path:req.url,header:req.headers['x-sanci-clip-feed'],cookie:req.headers.cookie});
   res.setHeader('content-type','application/json');
   return setTimeout(()=>res.end(JSON.stringify({ok:true,data:{state:'stale',windowDays:180,observedAt,clips:[clip]}})),75);
  }
  if(req.url==='/api/public/twitch-videos'){
   calls.push({path:req.url,header:req.headers['x-sanci-video-feed'],cookie:req.headers.cookie});
   if(calls.filter(c=>c.path.endsWith('twitch-videos')).length===1)return res.writeHead(503).end();
   res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({ok:true,data:{state:'ready',observedAt:new Date().toISOString(),videos:[video]}}));
  }
  res.writeHead(404).end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 t.after(async()=>{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const context=await browser.newContext(),base='http://127.0.0.1:'+server.address().port;
 await context.addCookies([{name:'fixture-private',value:'must-not-transmit',url:base}]);
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));await page.goto(base+'/fixture');
 const feeds=page.locator('#public [data-creator-twitch-feed]'),clips=page.locator('#public [data-creator-twitch-feed=clips]');
 await page.locator('#public [data-feed-state="stale"]').nth(1).waitFor();
 assert.equal(await page.locator('#public [data-feed-state="stale"]').count(),2);
 assert.equal(await clips.nth(0).locator('.creator-twitch-feed-card-title').textContent(),clip.title);
 assert.equal(await page.locator('#public li script').count(),0);
 assert.equal(await feeds.nth(0).locator('a.creator-twitch-feed-card-link').getAttribute('href'),clip.url);
 assert.match(await feeds.nth(0).locator('[role=status]').textContent(),/Korábbi, legutóbb/);
 assert.equal(await page.locator('#preview [data-feed-state="preview"]').count(),2);
 assert.equal(await page.locator('#preview [data-feed-load]:disabled').count(),2);
 assert.equal(await page.locator('#preview a[href]').count(),0);
 assert.equal(await page.locator('#canvas [data-feed-load]:disabled').count(),1);
 assert.equal(await page.locator('#other-site [data-feed-state=unavailable]').count(),1);
 assert.equal(await page.locator('#other-site a').count(),0);
 assert.deepEqual(calls,[{path:'/api/public/twitch-clips',header:'1',cookie:undefined}]);
 const vod=page.locator('#public [data-creator-twitch-feed=videos]');
 await vod.locator('[data-feed-load]').click();await page.locator('#public [data-feed-state=unavailable]').waitFor();
 await vod.locator('[data-feed-load]').click();await page.locator('#public [data-feed-state=ready]').waitFor();
 assert.match(await vod.locator('.creator-twitch-feed-facts').textContent(),/1:01:01 · 0 megtekintés/);
 assert.equal(await vod.locator('.creator-twitch-feed-card-link').getAttribute('href'),video.url);
 assert.equal(calls.length,3);assert.ok(calls.every(call=>call.header==='1'&&call.cookie===undefined));
 assert.deepEqual(errors,[]);
});
