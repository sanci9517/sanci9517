import test from 'node:test';
import assert from 'node:assert/strict';
import {twitchFeedFields,twitchFeedDefaults,twitchFeedIssue,twitchFeedHtml,normalizeTwitchFeedResponse,safeTwitchFeedThumbnail} from '../core/authored-twitch-feed.js';
const field=(key,label,type,extra)=>({key,label,type,...extra});
const defaults=patch=>({...twitchFeedDefaults('twitchfeed'),...patch});
const now=Date.parse('2026-12-05T07:00:00Z'),at=offset=>new Date(now+offset).toISOString();
const clip={id:'Fixture_Test-123',title:'Klip <b> & 🎮',createdAt:at(-60_000),duration:4.7,url:'https://www.twitch.tv/sanci9517/clip/Fixture_Test-123',thumbnail:'https://clips-media-assets2.twitch.tv/clip.png'};
const vod={id:'123456789',title:'VOD',createdAt:at(-3600_000),durationSeconds:3661,viewCount:0,url:'https://www.twitch.tv/videos/123456789',thumbnail:null};
const clips=(patch={})=>({ok:true,data:{state:'ready',clips:[clip],windowDays:180,observedAt:at(0),...patch}});
const videos=(patch={})=>({ok:true,data:{state:'ready',videos:[vod],observedAt:at(0),...patch}});

test('authored feed fields contain display preferences only; public markup is safe and editor is inert',()=>{
 assert.deepEqual(twitchFeedFields(field).twitchfeed.map(f=>f.key),Object.keys(twitchFeedDefaults('twitchfeed')));
 assert.equal(twitchFeedIssue('twitchfeed',defaults()),null);
 for(const [key,value] of [['feedKind','https://evil.test'],['feedKind','constructor'],['title','  '],['limit','7'],['limit','toString'],['showThumbnail','true']]){
  assert.equal(twitchFeedIssue('twitchfeed',defaults({[key]:value})).field,key);
 }
 const markup=twitchFeedHtml({type:'twitchfeed'},defaults({title:'Klip <svg>',limit:'6',endpoint:'https://evil.test',token:'secret'}));
 assert.match(markup,/data-feed-limit="3"/);assert.match(markup,/Klip &lt;svg&gt;/);assert.match(markup,/href="https:\/\/www.twitch.tv\/sanci9517\/clips"/);
 assert.doesNotMatch(markup,/evil\.test|secret|<svg>|<img|<iframe/);
 const editor=twitchFeedHtml({type:'twitchfeed'},defaults({feedKind:'videos',limit:'6'}),{editor:true});
 assert.match(editor,/data-feed-editor="1"/);assert.match(editor,/data-feed-limit="6"/);assert.match(editor,/data-feed-load disabled/);
 assert.doesNotMatch(editor,/href=|<iframe|<img/);
});
test('bounded public DTO normalizer preserves actual data and marks stale and empty independently',()=>{
 const parsed=normalizeTwitchFeedResponse('clips',clips(),now);
 assert.deepEqual(parsed,{state:'ready',observedAt:at(0),items:[{id:clip.id,title:clip.title,createdAt:clip.createdAt,duration:clip.duration,url:clip.url,thumbnail:clip.thumbnail,views:null}]});
 assert.equal(normalizeTwitchFeedResponse('videos',videos(),now).items[0].views,0);
 assert.equal(normalizeTwitchFeedResponse('clips',clips({observedAt:at(-5*60_000),clips:[]}),now).state,'stale');
 assert.deepEqual(normalizeTwitchFeedResponse('videos',videos({state:'unavailable',observedAt:null,videos:[]}),now),{state:'unavailable',observedAt:null,items:[]});
 assert.deepEqual(normalizeTwitchFeedResponse('videos',videos({videos:[]}),now).items,[]);
 for(const payload of [
  clips({windowDays:30}),clips({clips:[clip,clip]}),clips({clips:Array(4).fill(clip)}),
  clips({clips:[{...clip,id:'../unsafe'}]}),clips({clips:[{...clip,url:'https://evil.test/clip'}]}),
  clips({clips:[{...clip,url:clip.url+'?track=1'}]}),clips({clips:[{...clip,duration:Infinity}]}),
  clips({clips:[{...clip,title:'x\u202e'}]}),clips({clips:[{...clip,createdAt:'2026-11-31T12:00:00Z'}]}),
  clips({observedAt:at(-30*60_000-1)}),clips({observedAt:at(60_001)}),clips({state:'unknown'})
 ])assert.equal(normalizeTwitchFeedResponse('clips',payload,now),null);
 for(const value of [-1,1.5,'100',null])assert.equal(normalizeTwitchFeedResponse('videos',videos({videos:[{...vod,viewCount:value}]}),now),null);
});
test('only allowlisted HTTPS canonical image URLs survive; a bad optional image does not invent an empty feed',()=>{
 for(const value of ['javascript:alert(1)','https://evil.test/a.jpg','https://static-cdn.jtvnw.net.evil.test/a.jpg','http://static-cdn.jtvnw.net/a.jpg','https://static-cdn.jtvnw.net:1234/a.png','https://secret@static-cdn.jtvnw.net/a.png','https://static-cdn.jtvnw.net/a.png?track=1','https://static-cdn.jtvnw.net/a.svg'])
  assert.equal(safeTwitchFeedThumbnail(value),null);
 const item=normalizeTwitchFeedResponse('clips',clips({clips:[{...clip,thumbnail:'https://evil.test/a.png'}]}),now).items[0];
 assert.equal(item.thumbnail,null);assert.equal(item.title,clip.title);
});

import {activateTwitchFeeds} from '../core/authored-twitch-feed.js';
// Small deterministic DOM harness for lifecycle coverage without browser
// dependencies; the companion Chromium test exercises actual DOM semantics.
class FixtureElement {
 constructor(doc){this.ownerDocument=doc;this.children=[];this.dataset={};this.attributes={};this.events={};this.isConnected=true;this.hidden=false;this.disabled=false;this.textContent='';}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(event,handler){this.events[event]=handler}
 setAttribute(key,value){this.attributes[key]=value}
 removeAttribute(key){delete this.attributes[key]}
 remove(){this.removed=true}
 querySelector(selector){return this.selectors?.[selector]??null}
 click(){if(!this.disabled)this.events.click?.()}
}
function fixtureHost(doc,kind,{editor=false}={}){
 const host=new FixtureElement(doc);
 host.dataset={creatorTwitchFeed:kind,feedLimit:'3',feedShowDate:'true',feedShowDuration:'true',feedShowThumbnail:'false',feedShowViews:'true',...(editor?{feedEditor:'1'}:{})};
 const status=new FixtureElement(doc),grid=new FixtureElement(doc),button=new FixtureElement(doc),archive=new FixtureElement(doc);
 archive.setAttribute('href','https://www.twitch.tv/sanci9517');
 host.selectors={'[data-feed-status]':status,'[data-feed-grid]':grid,'[data-feed-load]':button,'a.creator-twitch-feed-archive':archive};
 return {host,status,grid,button,archive};
}
const rootFor=(...fixtures)=>({querySelectorAll:()=>fixtures.map(fixture=>fixture.host)});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('activation deduplicates automatic clip reads; preview, editor and other sites never request; VOD waits for click',async()=>{
 const doc={createElement:()=>new FixtureElement(doc)};
 const a=fixtureHost(doc,'clips'),b=fixtureHost(doc,'clips'),c=fixtureHost(doc,'videos');
 const preview=fixtureHost(doc,'clips'),editor=fixtureHost(doc,'videos',{editor:true}),tenant=fixtureHost(doc,'clips');
 const calls=[];
 const timestamp=new Date().toISOString();
 const fetchImpl=async(endpoint,options)=>{
  calls.push({endpoint,options});
  const data=endpoint.endsWith('twitch-clips')?{state:'ready',clips:[{...clip,createdAt:timestamp}],windowDays:180,observedAt:timestamp}:{state:'ready',videos:[{...vod,createdAt:timestamp}],observedAt:timestamp};
  return {ok:true,json:async()=>({ok:true,data})};
 };
 activateTwitchFeeds(rootFor(preview),{preview:true,fetchImpl});
 activateTwitchFeeds(rootFor(editor),{fetchImpl});
 activateTwitchFeeds(rootFor(tenant),{enabled:false,fetchImpl});
 await flush();assert.equal(calls.length,0);
 assert.equal(preview.host.dataset.feedState,'preview');assert.equal(preview.button.disabled,true);assert.ok(!preview.archive.attributes.href);
 assert.equal(tenant.host.dataset.feedState,'unavailable');assert.equal(tenant.archive.removed,true);
 activateTwitchFeeds(rootFor(a,b,c),{fetchImpl});await flush();
 assert.equal(calls.length,1);assert.equal(calls[0].endpoint,'/api/public/twitch-clips');
 assert.equal(a.host.dataset.feedState,'ready');assert.equal(b.host.dataset.feedState,'ready');
 assert.equal(a.grid.children.length,1);assert.equal(b.grid.children.length,1);
 assert.equal(c.grid.children.length,0);
 c.button.click();await flush();
 assert.equal(calls.length,2);assert.equal(calls[1].endpoint,'/api/public/twitch-videos');
 assert.equal(c.host.dataset.feedState,'ready');assert.equal(c.grid.children.length,1);
 for(const call of calls){assert.equal(call.options.credentials,'omit');assert.equal(call.options.redirect,'error');assert.equal(call.options.cache,'no-store');}
 assert.equal(calls[0].options.headers['X-Sanci-Clip-Feed'],'1');assert.equal(calls[1].options.headers['X-Sanci-Video-Feed'],'1');
 activateTwitchFeeds(rootFor(a,b,c),{fetchImpl});await flush();assert.equal(calls.length,2);
});
