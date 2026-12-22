import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecentClipsReader} from '../src/core/twitch-recent-clips.ts';
import {createCreatorLiveReader} from '../src/core/creator-live.ts';
import {publicTwitchClips} from '../src/routes/public/twitch-clips.ts';

const auth={TWITCH_CLIENT_ID:'testclient',TWITCH_CLIENT_SECRET:'testsecret'};
const now=Date.parse('2026-12-03T14:00:00Z');
const pin='PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa';
const entry=(id,age,extra={})=>({id,broadcaster_id:'123',created_at:new Date(now-age*60000).toISOString(),
 title:'SANCI '+id,url:'javascript:wrong',duration:8.2,thumbnail_url:'https://clips-media-assets2.twitch.tv/real-preview-480x272.jpg',...extra});
const deps={appToken:async()=> 'app-for-test',permit:()=>true};
const body=(data,cursor)=>Response.json({data,pagination:cursor?{cursor}:{}});

test('Helix view order is not confused with recency; bounded pages, pins, duplicates and foreign rows',async()=>{
 const seen=[];
 const reader=createRecentClipsReader({...deps,now:()=>now,fetchImpl:async(url,init)=>{
  const u=new URL(url);seen.push(u);
  assert.equal(u.origin,'https://api.twitch.tv');assert.equal(u.pathname,'/helix/clips');
  assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer app-for-test');
  assert.equal(u.searchParams.get('broadcaster_id'),'123');assert.equal(u.searchParams.get('first'),'100');
  assert.ok(Date.parse(u.searchParams.get('started_at'))<now);
  assert.ok(Date.parse(u.searchParams.get('ended_at'))>=now);
  if(seen.length===1)return body([entry('Popular',20),entry(pin,1),entry('Foreign',1,{broadcaster_id:'456'}),entry('Third',4)],'cursor-1');
  assert.equal(u.searchParams.get('after'),'cursor-1');
  return body([entry('Newest',1,{thumbnail_url:'https://clips-media-assets2.twitch.tv.evil.test/preview.jpg'}),
   entry('Second',2),entry('Third',4),entry('Expired',181*24*60),entry('Future',-20)]);
 }});
 const result=await reader.readRecentClips(auth,'123');
 assert.equal(result.state,'ready');assert.equal(result.windowDays,180);
 assert.deepEqual(result.clips.map(x=>x.id),['Newest','Second','Third']);
 assert.equal(result.clips[0].url,'https://www.twitch.tv/sanci9517/clip/Newest');
 assert.equal(result.clips[0].thumbnail,null);
 assert.equal(result.clips[1].thumbnail,'https://clips-media-assets2.twitch.tv/real-preview-480x272.jpg');
 assert.equal((await reader.readRecentClips(auth,'123')).clips.length,3);assert.equal(seen.length,2);
});

test('incomplete pagination is not an authoritative list; stale data drops after its limit, empty is ready',async()=>{
 let time=now,calls=0,situation='empty';
 const r=createRecentClipsReader({...deps,now:()=>time,fetchImpl:async()=>{
  calls++;
  if(situation==='empty')return body([]);
  return body([entry('Popular',1)],calls%2?'cursor-a':'cursor-b');
 }});
 assert.deepEqual((await r.readRecentClips(auth,'123')).clips,[]);
 const emailNotUsed=await r.readRecentClips(auth,'unexpected-user');
 assert.equal(emailNotUsed.state,'unavailable');
 time+=6*60000;situation='partial';
 assert.equal((await r.readRecentClips(auth,'123')).state,'stale');assert.equal(calls,5);
 time+=31*60000;
 assert.equal((await r.readRecentClips(auth,'123')).state,'unavailable');assert.equal(calls,9);
});

test('busy history falls back to a complete recent window without returning view-ranked partials',async()=>{
 const days=[],events=[];
 const r=createRecentClipsReader({...deps,now:()=>now,fetchImpl:async url=>{
  const u=new URL(url),n=(now-Date.parse(u.searchParams.get('started_at')))/86400000;
  days.push(n);events.push(u.searchParams.get('after'));
  if(n===180)return body([entry('Popular',10)],events.at(-1)?'second':'first');
  if(n===7)return body([entry('OnlyTwo',3),entry('Another',7)]);
  return body([entry('Old',20),entry('Third',8),entry('One',3)]);
 }});
 const result=await r.readRecentClips(auth,'123');
 assert.equal(result.state,'ready');
 assert.deepEqual(result.clips.map(c=>c.id),['One','Third','Old']);
 assert.deepEqual(days,[180,180,7,30]);
 assert.deepEqual(events,[null,'first',null,null]);
});

test('overloaded seven-day window can still prove three chronological clips within one day',async()=>{
 const days=[];
 const r=createRecentClipsReader({...deps,now:()=>now,fetchImpl:async url=>{
  const u=new URL(url),n=(now-Date.parse(u.searchParams.get('started_at')))/86400000;
  days.push(n);
  if(n!==1)return body([],u.searchParams.get('after')?'second':'first');
  return body([entry('Third',8),entry('One',3),entry('Two',5),entry('OverWindow',1500)]);
 }});
 const result=await r.readRecentClips(auth,'123');
 assert.deepEqual(result.clips.map(c=>c.id),['One','Two','Third']);
 assert.deepEqual(days,[180,180,7,1]);
});

test('cold status and recent clip reads can both use official app auth without sharing a pending request',async()=>{
 let tokenCalls=0;const api=[];
 const r=createCreatorLiveReader({now:()=>now,fetchImpl:async url=>{
  const u=new URL(url);
  if(u.host==='id.twitch.tv'){tokenCalls++;return Response.json({access_token:'app-for-test',token_type:'bearer',expires_in:3600})}
  api.push(u.pathname);
  return body([]);
 }});
 const [s,c]=await Promise.all([r.read(auth,'site-default','123'),r.readRecentClips(auth,'123')]);
 assert.equal(s.streamStatus,'not_listed');assert.equal(c.state,'ready');
 assert.ok(tokenCalls<=2);assert.deepEqual(api.sort(),['/helix/clips','/helix/streams']);
});

test('public route refuses arbitrary channel selection, crossing sites, unsigned navigation and inactive pages',async()=>{
 let count=0,args,providerCalls=0;
 const model=(access='public')=>JSON.stringify({type:'sanci-page-document',schemaVersion:1,pages:{p:{rootId:'root',nodes:{root:{id:'root'}},settings:{access}}}});
 let rows=[{id:'p',published_slug:'twitch',broadcaster_id:'123',published_content_json:model()}];
 const env={DB:{prepare:sql=>{count++;assert.match(sql,/c.status='connected'/);assert.match(sql,/p.published_slug IN \('twitch','sanci-route-twitch'\)/);return{bind:(...x)=>{args=x;return{all:async()=>({results:rows})}}}}}};
 const reader={readRecentClips:async()=>{providerCalls++;return{state:'ready',clips:[],observedAt:new Date(now).toISOString(),windowDays:180}}};
 const request=(suffix='',headers={'X-Sanci-Clip-Feed':'1'})=>new Request('https://sanci.example.test/api/public/twitch-clips'+suffix,{headers});
 assert.equal((await publicTwitchClips(request(),env,'other-site',reader)).status,404);
 assert.equal((await publicTwitchClips(request('?channel=other'),env,'site-default',reader)).status,403);
 assert.equal((await publicTwitchClips(request('',{}),env,'site-default',reader)).status,403);
 assert.equal((await publicTwitchClips(request('',{'X-Sanci-Clip-Feed':'1','Sec-Fetch-Site':'cross-site'}),env,'site-default',reader)).status,403);
 assert.equal(count,0);
 assert.equal((await (await publicTwitchClips(request(),env,'site-default',reader)).json()).data.state,'ready');
 assert.deepEqual(args,['site-default','sanci9517']);
 rows=[{id:'p',published_slug:'twitch',broadcaster_id:'123',published_content_json:model('private')}];
 assert.equal((await (await publicTwitchClips(request(),env,'site-default',reader)).json()).data.state,'unavailable');
 assert.equal(providerCalls,1);
});

test('canonical SANCI published Twitch route is authorized only with exact site and page metadata',async()=>{
 let calls=0,rows=[];
 const env={DB:{prepare(sql){assert.match(sql,/p\.published_slug IN \('twitch','sanci-route-twitch'\)/);return{bind:()=>({all:async()=>({results:rows})})}}}};
 const reader={readRecentClips:async()=>{calls++;return {state:'ready',clips:[],observedAt:new Date().toISOString(),windowDays:180};}};
 const request=()=>new Request('https://sanci.test/api/public/twitch-clips',{headers:{'X-Sanci-Clip-Feed':'1'}});
 const canonical=(patch={},siteId='site-default')=>({id:'p',published_slug:'sanci-route-twitch',broadcaster_id:'123',published_content_json:JSON.stringify({type:'sanci-page-document',schemaVersion:1,siteId,pages:{p:{rootId:'root',nodes:{root:{id:'root'}},slug:'sanci-route-twitch',metadata:{sanciPublicRoute:'/twitch/'},settings:{access:'public'},...patch}}})});
 rows=[canonical()];assert.equal((await (await publicTwitchClips(request(),env,'site-default',reader)).json()).data.state,'ready');
 for(const bad of [canonical({slug:'different'}),canonical({metadata:{sanciPublicRoute:'/other/'}}),canonical({settings:{access:'private'}}),canonical({settings:{}}),canonical({},'other-site')]){
  rows=[bad];assert.equal((await (await publicTwitchClips(request(),env,'site-default',reader)).json()).data.state,'unavailable');
 }
 rows=[canonical(),canonical()];assert.equal((await (await publicTwitchClips(request(),env,'site-default',reader)).json()).data.state,'unavailable');assert.equal(calls,1);
});
