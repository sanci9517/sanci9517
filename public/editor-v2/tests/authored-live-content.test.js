import assert from 'node:assert/strict';
import test from 'node:test';
import {liveFields,liveDefaults,liveIssue,liveHtml,liveChannelLogin,safeLiveDetailText,safeLiveStartedAt,classifyLiveObservation} from '../core/authored-live-content.js';
const field=(key,label,type,extra)=>({key,label,type,...extra});
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const props=(type,patch={})=>({...liveDefaults(type),...patch});
const html=(type,patch={},opts={})=>liveHtml({id:'node_fixture',type},props(type,patch),{esc,...opts});

test('only actual live status and current viewer count are authored; no fake counts or unrelated follower/sub fields',()=>{
 const fields=liveFields(field);assert.deepEqual(Object.keys(fields),['live','streamcount']);
 for(const type of Object.keys(fields)){
  assert.deepEqual(fields[type].map(f=>f.key),Object.keys(liveDefaults(type)));
  assert.equal(liveIssue(type,liveDefaults(type)).field,'channelLogin');assert.equal(liveIssue(type,props(type,{channelLogin:'FixtureChannel'})),null);
  assert.equal(liveIssue(type,props(type,{channelLogin:'channel',title:'\n'})).field,'title');assert.equal(liveIssue(type,props(type,{channelLogin:'channel',showLink:'true'})).field,'showLink');
  assert.doesNotMatch(html(type),/data-creator-live-refresh|<a[\s>]/);
 }
 assert.equal(liveHtml({type:'followers'},{},{esc}),null);assert.equal(liveHtml({type:'subscribers'},{},{esc}),null);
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
