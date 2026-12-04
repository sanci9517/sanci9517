import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecentVideosReader,parseTwitchVideoDuration} from '../src/core/twitch-recent-videos.ts';

const now=Date.parse('2026-12-04T12:00:00Z');
const env={TWITCH_CLIENT_ID:'testclient',TWITCH_CLIENT_SECRET:'testsecret'};
const video=(id,age=1,extra={})=>({id,user_id:'123',type:'archive',title:'SANCI '+id,created_at:new Date(now-age*60_000).toISOString(),duration:'1h2m3s',view_count:42,thumbnail_url:'https://static-cdn.jtvnw.net/cf_vods/abc/thumb-%{width}x%{height}.jpg',...extra});

test('Twitch video duration parser accepts Helix h/m/s forms and rejects malformed or unsafe values',()=>{
 assert.equal(parseTwitchVideoDuration('1h2m3s'),3723);assert.equal(parseTwitchVideoDuration('58m9s'),3489);assert.equal(parseTwitchVideoDuration('14s'),14);
 for(const value of ['',null,'0s','1m60s','1h60m','49h','1h2h',' 2m','Infinity'])assert.equal(parseTwitchVideoDuration(value),null,String(value));
});

test('archive reader requests only the connected broadcaster public archives and projects a bounded sanitized list',async()=>{
 let calls=0,tokens=0,permits=0,requested='123';
 const reader=createRecentVideosReader({now:()=>now,permit:()=>{permits++;return true},appToken:async id=>{tokens++;assert.equal(id,env.TWITCH_CLIENT_ID);return 'app-token'},fetchImpl:async(url,init)=>{
  calls++;const u=new URL(url);assert.equal(u.origin,'https://api.twitch.tv');assert.equal(u.pathname,'/helix/videos');
  assert.deepEqual(Object.fromEntries(u.searchParams),{user_id:requested,type:'archive',sort:'time',first:'12'});
  assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer app-token');
  return Response.json({data:requested==='123'?[video('100',3),video('101',1),video('102',2),video('not-archive',1,{type:'highlight'}),video('foreign',1,{user_id:'456'}),video('bad-duration',1,{duration:'99x'}),video('bad-thumbnail',1,{id:'104',thumbnail_url:'https://static-cdn.jtvnw.net.attacker.test/x.jpg'}),video('control',1,{id:'105',title:'\u0000Safe'})]:[]});
 }});
 const result=await reader.readRecentVideos(env,'123');
 assert.equal(result.state,'ready');assert.deepEqual(result.videos.map(x=>x.id),['105','104','101','102','100']);
 assert.equal(result.videos.find(x=>x.id==='101').url,'https://www.twitch.tv/videos/101');assert.equal(result.videos[0].durationSeconds,3723);
 assert.equal(result.videos.find(x=>x.id==='101').thumbnail,'https://static-cdn.jtvnw.net/cf_vods/abc/thumb-640x360.jpg');
 assert.equal(result.videos.find(x=>x.id==='105').title,'Safe');assert.equal(result.videos[0].viewCount,42);
 await reader.readRecentVideos(env,'123');assert.equal(calls,1);assert.equal(tokens,1);assert.equal(permits,1);
 requested='456';
 const foreign=await reader.readRecentVideos(env,'456');assert.equal(foreign.state,'ready');assert.deepEqual(foreign.videos,[]);
});

test('invalid credentials and broadcaster ids cannot call token service; failed refresh serves bounded stale then unavailable',async()=>{
 let time=now,calls=0;
 const reader=createRecentVideosReader({now:()=>time,permit:()=>true,appToken:async()=> 'app-token',fetchImpl:async()=>{
  calls++;if(calls===1)return Response.json({data:[video('100')]});return new Response('unavailable',{status:503});
 }});
 assert.equal((await reader.readRecentVideos({...env,TWITCH_CLIENT_SECRET:';bad'},'123')).state,'unavailable');
 assert.equal((await reader.readRecentVideos(env,'123')).state,'ready');
 time+=5*60_000;assert.equal((await reader.readRecentVideos(env,'123')).state,'stale');assert.equal(calls,2);
 time+=31*60_000;assert.equal((await reader.readRecentVideos(env,'123')).state,'unavailable');assert.equal(calls,3);
 assert.equal((await reader.readRecentVideos(env,'12x')).state,'unavailable');assert.equal(calls,3);
});
