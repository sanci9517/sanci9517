import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {renderEmbedHtml} from '../../public/editor-v2/core/creator-embed.js';
import {liveDefaults,liveHtml} from '../../public/editor-v2/core/authored-live-content.js';
import {twitchFeedDefaults,twitchFeedHtml} from '../../public/editor-v2/core/authored-twitch-feed.js';
import {youtubeFeedDefaults,youtubeFeedHtml} from '../../public/editor-v2/core/authored-youtube-feed.js';
import {communityStateDefaults,communityStateHtml} from '../../public/editor-v2/core/authored-community-state.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const live=(id,patch={})=>liveHtml({id,type:'live'},{...liveDefaults('live'),channelLogin:'FixtureChannel',visitorMode:true,hideOfflinePlayback:true,offlineFallbackPath:'#clip',...patch},{esc});
const counter=(id,type='followers')=>liveHtml({id,type},{...liveDefaults(type),channelLogin:'FixtureChannel',visitorMode:true,showLink:false},{esc});
const feed=(type,props,html,defaults)=>html({type},{...defaults(type),visitorMode:true,...props});
test('opt-in visitor widgets hide technical controls, keep truthful content, restore playback when live changes, and never consent to a provider',async t=>{
 const core=resolve(import.meta.dirname,'../../public/editor-v2'),errors=[],external=[];
 const adaptive=renderEmbedHtml({version:1,provider:'twitch-live',source:'fixturechannel',title:'Adaptive fixture',ratio:'landscape',clickToLoad:true},{adaptiveTwitch:true,sandbox:true});
 const body=`<!doctype html><meta charset=utf-8><link rel=stylesheet href=/live-content.css><link rel=stylesheet href=/element-content.css><section id=stage>
 <div data-node-id=live-node>${live('live-node')}</div><div data-node-id=stage-media><div data-node-id=player><div data-embed-provider=twitch-live data-embed-source=fixturechannel><button>Play</button></div></div><div data-node-id=chat><div data-twitch-chat-channel=fixturechannel><button>Chat</button></div></div></div>
 <div data-node-id=foreign><div data-embed-provider=twitch-live data-embed-source=otherchannel><button>Other</button></div></div><div data-node-id=unrelated>Unrelated</div><div data-node-id=clip id=clip>Clip recommendation</div></section>
 <section id=adaptive-stage><div data-node-id=adaptive-live>${live('adaptive-live')}</div>
 <div data-node-id=adaptive-media><div data-node-id=adaptive-player>${adaptive}</div><div data-node-id=adaptive-chat><div data-twitch-chat-channel=fixturechannel><button>Chat</button></div></div></div>
 <div data-node-id=lookalike><div data-embed-provider=twitch-live data-embed-source=fixturechannel><button>Play</button></div><button class=visual-embed-adaptive-close>Unrelated control</button></div>
 <div data-node-id=adaptive-foreign><div data-embed-provider=twitch-live data-embed-source=otherchannel><button>Play</button></div></div></section>
 <div id=counts>${counter('count-node')}${counter('subs-node','subs')}</div>
 <div id=public>${feed('twitchfeed',{feedKind:'videos',showThumbnail:false},twitchFeedHtml,twitchFeedDefaults)}${feed('youtubefeed',{showThumbnail:false},youtubeFeedHtml,youtubeFeedDefaults)}${feed('communitystate',{},communityStateHtml,communityStateDefaults)}</div>
 <div id=preview>${live('preview-node')}${counter('count-preview')}${feed('twitchfeed',{feedKind:'videos'},twitchFeedHtml,twitchFeedDefaults)}${feed('youtubefeed',{},youtubeFeedHtml,youtubeFeedDefaults)}${feed('communitystate',{},communityStateHtml,communityStateDefaults)}</div>
 <script type=module>
 import {activateLiveContent} from '/core/authored-live-content.js';
 import {activateEmbeds} from '/core/creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
 import {activateTwitchFeeds} from '/core/authored-twitch-feed.js';
 import {activateYoutubeFeeds} from '/core/authored-youtube-feed.js';
 import {activateCommunityStates} from '/core/authored-community-state.js';
 window.requests=[];window.stream='not_listed';window.countState='fresh';
 const fetchImpl=async(url,options)=>{
 window.requests.push({url,credentials:options.credentials});
 const now=Date.now(),observedAt=new Date(now).toISOString();
 if(url.includes('node=count-node')||url.includes('node=subs-node'))return Response.json({ok:true,data:window.countState==='unavailable'?{state:'unavailable'}:{state:window.countState,observedAt,aggregateCount:url.includes('node=count-node')?123:0}});
 if(url.includes('creator-live'))return Response.json({ok:true,data:window.stream==='unknown'?{state:'unavailable'}:{state:'fresh',streamStatus:window.stream,observedAt}});
 if(url.includes('twitch-videos'))return Response.json({ok:true,data:{state:'ready',videos:[],observedAt}});
 if(url.includes('youtube-feed'))return Response.json({ok:true,data:{state:'ready',channelId:'UCabcdefghijklmnopqrstuv',observedAt,items:[{id:'AAAAAAAAAAA',title:'Real video',kind:'video',publishedAt:new Date(now-60000).toISOString()}]}});
 return Response.json({ok:true,data:null});
 };
 const preview=document.getElementById('preview'),root=document.getElementById('public');activateLiveContent(preview,{slug:'test-page',preview:true,fetchImpl});activateTwitchFeeds(preview,{preview:true,fetchImpl});activateYoutubeFeeds(preview,{preview:true,pageId:'page-one',fetchImpl});activateCommunityStates(preview,{preview:true,fetchImpl});
 const adaptiveStage=document.getElementById('adaptive-stage');activateEmbeds(adaptiveStage);activateLiveContent(adaptiveStage,{slug:'test-page',fetchImpl});
 activateLiveContent(document.getElementById('counts'),{slug:'test-page',fetchImpl});activateLiveContent(document.getElementById('stage'),{slug:'test-page',fetchImpl});activateTwitchFeeds(root,{fetchImpl});activateYoutubeFeeds(root,{pageId:'page-one',fetchImpl});activateCommunityStates(root,{fetchImpl});
 </script>`;
 const server=createServer(async(req,res)=>{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path==='/fixture'){res.setHeader('content-type','text/html');return res.end(body);}
   const file=resolve(core,'.'+path);if(!file.startsWith(core+'/'))return res.writeHead(403).end();
   try{res.setHeader('content-type',extname(file)==='.css'?'text/css':'text/javascript');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
 t.after(async()=>{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const context=await browser.newContext(),base='http://127.0.0.1:'+server.address().port;await context.route('**/*',route=>{if(new URL(route.request().url()).origin===base)return route.continue();external.push(route.request().url());return route.abort()});
 const page=await context.newPage();page.on('pageerror',err=>errors.push(err.message));await page.clock.install();await page.goto(base+'/fixture');
 const status=page.locator('#stage [data-creator-live-result]'),widget=page.locator('#stage [data-creator-live-visitor]');
 await page.waitForFunction(()=>document.querySelector('#stage [data-creator-live-visitor]').dataset.creatorLiveState==='not_listed');
 assert.match(await status.textContent(),/nincs nyilvánosan látható élő adás/);
 assert.equal(await widget.locator('[data-creator-live-refresh]').isVisible(),false);
 assert.equal(await widget.locator('.creator-live-notice').isVisible(),false);
 assert.equal(await page.locator('[data-node-id=stage-media]').isVisible(),false);
 await page.waitForFunction(()=>document.querySelector('#adaptive-stage [data-creator-live-visitor]').dataset.creatorLiveState==='not_listed');
 assert.equal(await page.locator('[data-node-id=adaptive-player] > button.visual-embed-adaptive-close').count(),1);
 assert.equal(await page.locator('[data-node-id=adaptive-media]').isVisible(),false);
 assert.equal(await page.locator('[data-node-id=lookalike]').isVisible(),true);
 assert.equal(await page.locator('[data-node-id=adaptive-foreign]').isVisible(),true);
 assert.equal(await page.locator('[data-node-id=foreign]').isVisible(),true);assert.equal(await page.locator('[data-node-id=unrelated]').isVisible(),true);
 assert.equal(await widget.locator('[data-creator-live-fallback]').getAttribute('href'),'#clip');
 assert.equal(await page.locator('#preview a[href]').count(),0);
 await page.waitForFunction(()=>document.querySelector('#public [data-youtube-state]')?.dataset.youtubeState==='ready');
 for(const selector of ['[data-feed-load]','[data-youtube-refresh]','[data-community-refresh]'])assert.equal(await page.locator('#public '+selector).isVisible(),false);
 assert.equal(await page.locator('#public [data-youtube-status]').isVisible(),false);
 assert.doesNotMatch(await page.locator('#public').textContent(),/Ellenőrizve:|ellenőrizve:/);
 assert.equal(await page.locator('#public [data-youtube-grid] li').count(),1);
 assert.equal(await page.locator('iframe').count(),0);
 let requests=await page.evaluate(()=>window.requests);assert.equal(requests.length,7);assert.ok(requests.every(x=>x.credentials==='omit'));
 const counts=page.locator('#counts [data-creator-aggregate-visitor]');
 assert.equal(await counts.nth(0).locator('[data-creator-live-result]').textContent(),'123 követő');
 assert.equal(await counts.nth(1).locator('[data-creator-live-result]').textContent(),'0 feliratkozó');
 assert.equal(await counts.nth(0).locator('[data-creator-live-refresh]').isVisible(),false);
 await page.evaluate(()=>{window.stream='live';window.countState='unavailable'});await page.clock.fastForward(30_001);
 await page.waitForFunction(()=>document.querySelector('#stage [data-creator-live-visitor]').dataset.creatorLiveState==='live');
 assert.equal(await page.locator('[data-node-id=stage-media]').isVisible(),true);
 await page.waitForFunction(()=>document.querySelector('#adaptive-stage [data-creator-live-visitor]').dataset.creatorLiveState==='live');
 assert.equal(await page.locator('[data-node-id=adaptive-media]').isVisible(),true);
 assert.equal(await widget.locator('[data-creator-live-fallback]').isVisible(),false);
 await page.evaluate(()=>{window.stream='unknown'});await page.clock.fastForward(30_001);
 await page.waitForFunction(()=>document.querySelector('#stage [data-creator-live-visitor]').dataset.creatorLiveState==='unavailable');
 assert.equal(await page.locator('[data-node-id=stage-media]').isVisible(),true);
 assert.equal(await widget.locator('[data-creator-live-fallback]').isVisible(),true);
 assert.doesNotMatch(await status.textContent(),/Élőben|nincs nyilvánosan/);
 await page.waitForFunction(()=>document.querySelector('#counts [data-creator-live-visitor]').dataset.creatorLiveState==='unavailable');
 assert.doesNotMatch(await counts.nth(0).locator('[data-creator-live-result]').textContent(),/123/);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
