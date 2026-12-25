import assert from 'node:assert/strict';
import test from 'node:test';
import {liveFields,liveDefaults,liveIssue,liveHtml,liveChannelLogin,safeLiveDetailText,safeLiveStartedAt,classifyLiveObservation,activateLiveContent} from '../core/authored-live-content.js';
const field=(key,label,type,extra)=>({key,label,type,...extra});
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const props=(type,patch={})=>({...liveDefaults(type),...patch});
const html=(type,patch={},opts={})=>liveHtml({id:'node_fixture',type},props(type,patch),{esc,...opts});

test('only approved Twitch bindings are authored; no fake counts or unrelated fields',()=>{
 const fields=liveFields(field);assert.deepEqual(Object.keys(fields),['live','streamcount','followers','subs']);
 for(const type of Object.keys(fields)){
  assert.deepEqual(fields[type].map(f=>f.key),Object.keys(liveDefaults(type)));
  assert.equal(liveIssue(type,liveDefaults(type)).field,'channelLogin');assert.equal(liveIssue(type,props(type,{channelLogin:'FixtureChannel'})),null);
  assert.equal(liveIssue(type,props(type,{channelLogin:'channel',title:'\n'})).field,'title');assert.equal(liveIssue(type,props(type,{channelLogin:'channel',showLink:'true'})).field,'showLink');
  assert.doesNotMatch(html(type),/data-creator-live-refresh|<a[\s>]/);
 }
 assert.match(liveHtml({type:'followers'},{},{esc}),/nem érhető el/);assert.equal(liveHtml({type:'subscribers'},{},{esc}),null);
 assert.equal(liveChannelLogin('  FiXtUrE_123  '),'fixture_123');
 for(const value of ['javascript:alert(1)','https://www.twitch.tv/channel','https://evil.test','<svg>','fixture/name','channel?user=','\u0000x','x'.repeat(26),['xx'],12]){
  assert.equal(liveChannelLogin(value),'');assert.equal(liveIssue('live',props('live',{channelLogin:value})).field,'channelLogin');assert.doesNotMatch(html('live',{channelLogin:value}),/data-creator-live-refresh|<a[\s>]|evil.test/);
 }
});
test('live-only optional details are explicit backwards-compatible settings, not authored stream values',()=>{
 const defaults=liveDefaults('live');for(const setting of ['showStreamTitle','showCategory','showStartTime'])assert.equal(defaults[setting],false);
 const legacy={channelLogin:'FixtureChannel',title:'Élő',showLink:true};assert.equal(liveIssue('live',legacy),null);
 assert.doesNotMatch(html('live',legacy),/data-creator-live-details/);
 for(const setting of ['showStreamTitle','showCategory','showStartTime'])assert.equal(liveIssue('live',{...legacy,[setting]:'true'}).field,setting);
 const configured={...legacy,showStreamTitle:true,showStartTime:true,streamTitle:'Fake authored title',streamStartedAt:'2000-01-01T00:00:00Z'};
 const markup=html('live',configured);assert.match(markup,/data-creator-live-details hidden/);assert.match(markup,/data-creator-live-detail="streamTitle" hidden/);assert.match(markup,/data-creator-live-detail="streamStartedAt" hidden/);
 assert.doesNotMatch(markup,/streamCategory|Fake authored title|2000-01-01/);
 const canvas=html('live',configured,{editor:true});assert.match(canvas,/Lekérdezés után/);assert.doesNotMatch(canvas,/Fake authored title|2000-01-01/);
 assert.doesNotMatch(html('streamcount',configured),/data-creator-live-details/);
});
test('provider metadata is bounded text and strict observed/past UTC time; missing/malformed values are omitted',()=>{
 assert.equal(safeLiveDetailText('🎮 Kaland & <a> — 日本語','streamTitle'),'🎮 Kaland & <a> — 日本語');
 for(const bad of ['',null,[],{},'x'.repeat(281),'control\u0000','x\u202e','a\u009f'])assert.equal(safeLiveDetailText(bad,'streamTitle'),'');
 assert.equal(safeLiveDetailText('x'.repeat(201),'streamCategory'),'');assert.equal(safeLiveDetailText('ok','toString'),'');
 const observedAt=Date.parse('2026-12-02T18:00:00Z');
 assert.equal(safeLiveStartedAt('2026-12-02T17:59:00Z',observedAt),'2026-12-02T17:59:00.000Z');
 assert.equal(safeLiveStartedAt('2026-12-02T17:59:00.123+00:00',observedAt),'2026-12-02T17:59:00.123Z');
 for(const bad of ['2026-12-02T18:00:01Z','2026-02-31T12:00:00Z','2026-02-28T24:00:00Z','2026-01-01','2026-01-01T01:02:03+01:00','not a date',12,null])assert.equal(safeLiveStartedAt(bad,observedAt),'');
});
test('markup is inert until explicit activation, escapes authored titles and isolates Canvas',()=>{
 for(const type of ['live','streamcount']){
  const patch={channelLogin:'FixtureChannel',title:'<script>alert(1)</script>',viewerCount:999999};
  const publicHtml=html(type,patch,{device:'mobile'});
  assert.match(publicHtml,/data-creator-live-device="mobile"/);assert.match(publicHtml,/data-creator-live-node="node_fixture"/);assert.match(publicHtml,/data-creator-live-state="unknown"/);
  assert.match(publicHtml,/még nem ellenőrizve/);assert.match(publicHtml,/&lt;script&gt;/);assert.match(publicHtml,/role="status" aria-live="polite"/);assert.match(publicHtml,/href="https:\/\/www.twitch.tv\/fixturechannel"/);assert.match(publicHtml,/rel="noopener noreferrer"/);
  assert.doesNotMatch(publicHtml,/<script>|<iframe|999999|api\.twitch|access_token/);
  const canvas=html(type,patch,{editor:true});assert.match(canvas,/disabled/);assert.match(canvas,/A szerkesztő nem kér le élő adatot/);assert.doesNotMatch(canvas,/<a[\s>]|href=|<iframe|999999/);
  assert.doesNotMatch(html(type,{...patch,showLink:false}),/<a[\s>]/);
 }
});


test('live observation age and strict UTC DTO classification never invent status or count',()=>{
 const now=Date.parse('2026-12-03T08:30:01Z'),at=offset=>new Date(now+offset).toISOString();
 const fresh={state:'fresh',streamStatus:'live',observedAt:at(0),viewerCount:0};
 assert.deepEqual(classifyLiveObservation('streamcount',fresh,now),{state:'live',streamStatus:'live',observedAt:now,stale:false,viewerCount:0});
 assert.equal(classifyLiveObservation('live',fresh,now).viewerCount,null);
 assert.equal(classifyLiveObservation('live',{...fresh,observedAt:at(-29_999)},now).state,'live');
 assert.equal(classifyLiveObservation('live',{...fresh,observedAt:at(-30_000)},now).state,'stale');
 assert.equal(classifyLiveObservation('live',{...fresh,state:'stale'},now).state,'stale');
 assert.equal(classifyLiveObservation('live',{...fresh,observedAt:at(-300_000)},now).state,'stale');
 for(const observedAt of [at(-300_001),at(60_001),'2026-12-03','2026-12-03T08:30:00+01:00','2026-11-31T08:30:00Z',42,null])assert.equal(classifyLiveObservation('live',{...fresh,observedAt},now),null);
 for(const viewerCount of [-1,1.5,NaN,'999',null])assert.equal(classifyLiveObservation('streamcount',{...fresh,viewerCount},now),null);
 assert.deepEqual(classifyLiveObservation('streamcount',{...fresh,streamStatus:'not_listed',viewerCount:999},now),{state:'not_listed',streamStatus:'not_listed',observedAt:now,stale:false,viewerCount:null});
 assert.equal(classifyLiveObservation('followers',fresh,now),null);
 assert.equal(classifyLiveObservation('live',{...fresh,state:'unavailable'},now),null);
});

test('aggregate bindings render only inert authored fields; values come only from an approved snapshot',()=>{
 for(const type of ['followers','subs']){
  const value=props(type,{channelLogin:'FixtureChannel',aggregateCount:7777777,viewerCount:8888888});
  assert.deepEqual(Object.keys(liveDefaults(type)),['channelLogin','title','showLink','visitorMode']);
  assert.match(liveFields(field)[type][0].help,/külön kell jóváhagyni/);
  const published=liveHtml({id:'counter',type},value,{esc});
  assert.match(published,/időponti összesítés, nem valós idejű adat/);
  assert.match(published,/Közzétett összesítés lekérése/);
  assert.doesNotMatch(published,/7777777|8888888|api\.twitch|access_token/);
  const preview=liveHtml({id:'counter',type},value,{esc,editor:true});
  assert.match(preview,/külön oldalpublikálás után/);assert.match(preview,/disabled/);assert.doesNotMatch(preview,/<a[\s>]|7777777/);
 }
});

test('aggregate observation validates type, zero, timestamp, 60s freshness, five-minute expiry and never borrows viewerCount',()=>{
 const now=Date.parse('2026-12-08T11:00:00Z'),at=offset=>new Date(now+offset).toISOString();
 const fresh={state:'fresh',observedAt:at(0),aggregateCount:0};
 for(const type of ['followers','subs']){
  assert.deepEqual(classifyLiveObservation(type,fresh,now),{state:'fresh',observedAt:now,stale:false,aggregateCount:0});
  assert.equal(classifyLiveObservation(type,{...fresh,observedAt:at(-59_999)},now).state,'fresh');
  assert.equal(classifyLiveObservation(type,{...fresh,observedAt:at(-60_000)},now).state,'stale');
  assert.equal(classifyLiveObservation(type,{...fresh,observedAt:at(-300_000)},now).state,'stale');
  for(const payload of [{...fresh,observedAt:at(-300_001)},{...fresh,state:'unavailable'},{...fresh,aggregateCount:null,viewerCount:123},{...fresh,aggregateCount:-1},{...fresh,aggregateCount:'12'},{...fresh,aggregateCount:1.5},{...fresh,observedAt:at(60_001)}])assert.equal(classifyLiveObservation(type,payload,now),null);
 }
});

test('aggregate UI sends one same-origin bound query per deliberate click; preview is inert and unauthorized data clears',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const mockWidget=(type)=>{
  const attrs=new Map(),button={disabled:false,textContent:'',attrs:new Map(),
   setAttribute(key,v){this.attrs.set(key,v)},removeAttribute(key){this.attrs.delete(key)},addEventListener(key,fn){assert.equal(key,'click');this.click=fn;}};
  const result={textContent:''},link={attrs:new Set(['href','target']),removeAttribute(k){this.attrs.delete(k)}};
  const widget={dataset:{creatorLiveType:type,creatorLiveNode:'node-a',creatorLiveDevice:'mobile'},isConnected:true,
   setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),
   querySelector:s=>s==='[data-creator-live-refresh]'?button:s==='[data-creator-live-result]'?result:s==='a.creator-live-link'?link:null};
  return {widget,button,result,link,host:{querySelectorAll:()=>[widget]}};
 };
 const preview=mockWidget('subs'),publicView=mockWidget('followers'),requests=[];
 let authorized=true;
 const fetchImpl=async(url,options)=>{
  requests.push({url,options});
  return Response.json({ok:true,data:authorized?{state:'fresh',observedAt:new Date().toISOString(),aggregateCount:0}:{state:'unavailable',observedAt:null,aggregateCount:null}});
 };
 activateLiveContent(preview.host,{slug:'test-page',preview:true,fetchImpl});
 assert.equal(preview.button.disabled,true);assert.equal(preview.button.click,undefined);assert.equal(preview.link.attrs.size,0);
 activateLiveContent(publicView.host,{slug:'test-page',fetchImpl});assert.equal(requests.length,0);
 await publicView.button.click();
 assert.equal(requests.length,1);assert.equal(requests[0].url,'/api/public/creator-live?slug=test-page&node=node-a&device=mobile');
 assert.equal(requests[0].options.credentials,'omit');assert.equal(requests[0].options.cache,'no-store');
 assert.equal(requests[0].options.headers['X-Creator-Live-Refresh'],'1');
 assert.match(publicView.result.textContent,/0 követő/);assert.equal(publicView.widget.dataset.creatorLiveState,'fresh');
 authorized=false;await publicView.button.click();assert.equal(requests.length,2);
 assert.equal(publicView.widget.dataset.creatorLiveState,'unavailable');assert.doesNotMatch(publicView.result.textContent,/0 követő/);
 const scoped=mockWidget('followers'),bad=mockWidget('followers'),scopedPreview=mockWidget('subs');authorized=true;
 activateLiveContent(scoped.host,{slug:'test-page',scope:'/creator/path-fixture',fetchImpl});await scoped.button.click();assert.equal(requests.length,3);assert.equal(requests[2].url,'/creator/path-fixture/published-live?slug=test-page&node=node-a&device=mobile');assert.equal(requests[2].options.redirect,'error');assert.equal(requests[2].options.credentials,'omit');
 activateLiveContent(bad.host,{slug:'test-page',scope:'/creator/../../admin',fetchImpl});activateLiveContent(scopedPreview.host,{slug:'test-page',scope:'/creator/path-fixture',preview:true,fetchImpl});assert.equal(bad.button.disabled,true);assert.equal(scopedPreview.button.disabled,true);assert.equal(bad.button.click,undefined);assert.equal(scopedPreview.button.click,undefined);assert.equal(requests.length,3);
 t.mock.timers.reset();
});

test('automatic aggregate is opt-in and legacy defaults remain click-to-read',()=>{
 for(const type of ['followers','subs']){
  const legacy={channelLogin:'FixtureChannel',title:'Követők',showLink:true};
  assert.equal(liveIssue(type,legacy),null);
  assert.doesNotMatch(html(type,legacy),/data-creator-aggregate-visitor/);
  assert.match(html(type,{...legacy,visitorMode:true}),/data-creator-aggregate-visitor="1"/);
  assert.match(html(type,{...legacy,visitorMode:true}),/data-creator-live-refresh hidden/);
  assert.match(html(type,{...legacy,visitorMode:true},{editor:true}),/data-creator-live-refresh disabled/);
  assert.equal(liveIssue(type,{...legacy,visitorMode:'true'}).field,'visitorMode');
 }
});
