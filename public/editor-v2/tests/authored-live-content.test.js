import assert from 'node:assert/strict';
import test from 'node:test';
import {liveFields,liveDefaults,liveIssue,liveHtml,liveChannelLogin} from '../core/authored-live-content.js';
const field=(key,label,type,extra)=>({key,label,type,...extra});
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const props=(type,patch={})=>({...liveDefaults(type),...patch});
const html=(type,patch={},opts={})=>liveHtml({id:'node_fixture',type},props(type,patch),{esc,...opts});

test('only actual live status and current viewer count are authored; no fake counts or unrelated follower/sub fields',()=>{
 const fields=liveFields(field);assert.deepEqual(Object.keys(fields),['live','streamcount']);
 for(const type of Object.keys(fields)){
  assert.deepEqual(fields[type].map(f=>f.key),['channelLogin','title','showLink']);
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
