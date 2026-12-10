import test from "node:test";
import {createYoutubeStudioClient as createClient} from "../src/core/youtube-studio.mjs";

const channelId="UC"+"A".repeat(22),videoId="Abcdefghijk",streamId="stream-A",read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl";
function fixture({foreign=false,foreignStream=false,state="ready",signal="active",monitor=true,auto=false,health="good",deny=false,scopes=[read,write],unsafeAddress=false}={}){
 const calls=[],audits=[];let revoked=false;
 const broadcast={id:videoId,etag:"broadcast",snippet:{channelId:foreign?"UC"+"B".repeat(22):channelId,title:"test"},status:{lifeCycleStatus:state},contentDetails:{boundStreamId:streamId,enableAutoStart:auto,monitorStream:{enableMonitorStream:monitor}}};
 const stream={id:streamId,etag:"stream",snippet:{channelId:foreignStream?"UC"+"B".repeat(22):channelId,title:"OBS"},cdn:{ingestionType:"rtmp",resolution:"1080p",frameRate:"60fps",ingestionInfo:{rtmpsIngestionAddress:unsafeAddress?"rtmps://evil.example/live2":"rtmps://a.rtmps.youtube.com/live2",streamName:"secret-test-key"}},status:{streamStatus:signal,healthStatus:{status:health}},contentDetails:{isReusable:true}};
 const client=createClient({accessToken:"mock",channelId,scopes,checkAccess:async()=>{if(revoked)throw Error("REVOKED")},beforeWrite:async intent=>{audits.push(intent);if(deny)revoked=true},fetchImpl:async(url,init)=>{
 const path=url.split("?")[0],resource=path.split("/").pop(),body=init.body?JSON.parse(init.body):null;calls.push({url,method:init.method,body});
 let data;if(init.method==="GET")data={items:[resource==="channels"?{id:channelId}:resource==="liveStreams"?stream:broadcast]};
 else if(resource==="bind"){const v=url.match(/streamId=([^&]+)/)?.[1];data={...broadcast,contentDetails:{...broadcast.contentDetails,boundStreamId:v?decodeURIComponent(v):undefined}}}
 else if(resource==="transition"){const v=url.match(/broadcastStatus=([^&]+)/)[1];data={...broadcast,status:{lifeCycleStatus:v==="live"?"liveStarting":v==="testing"?"testStarting":"complete"}}}
 else data=stream;
 return {ok:true,status:200,json:async()=>data};
 }});return {client,calls,audits,writes:()=>calls.filter(x=>x.method!=="GET")};
}
const assert=x=>{if(!x)throw Error("assertion failed")};
const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}if(actual!==code)throw Error("expected "+code+" got "+actual)};
const conf={confirmed:true,expectedEtag:"broadcast"},sc={confirmed:true,expectedEtag:"stream"};
const cases=[
["stream list never exposes stream key",async()=>{const f=fixture();const x=await f.client.listStreams();assert(x.items.length===1&&!JSON.stringify(x).includes("secret-test-key")&&!JSON.stringify(x).includes("ingestionInfo"))}],
["foreign streams filtered",async()=>{const f=fixture({foreignStream:true});assert(!(await f.client.listStreams()).items.length)}],
["create reusable stream omits secrets from result",async()=>{const f=fixture();const x=await f.client.createStream({title:"OBS",resolution:"1080p",frameRate:"60fps"},{confirmed:true});assert(f.writes()[0].body.cdn.ingestionType==="rtmp"&&f.writes()[0].body.contentDetails.isReusable===true&&!JSON.stringify(x).includes("secret-test-key"))}],
["variable modes must match",async()=>{const f=fixture();await rejects(()=>f.client.createStream({title:"OBS",resolution:"variable",frameRate:"60fps"},{confirmed:true}),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["bind idle owned stream",async()=>{const f=fixture({signal:"ready"});await f.client.bindStream(videoId,{streamId},conf);assert(f.writes()[0].url.includes("streamId="+streamId)&&f.writes()[0].body===null)}],
["unbind owned scheduled broadcast",async()=>{const f=fixture();await f.client.bindStream(videoId,{streamId:null},conf);assert(!f.writes()[0].url.includes("streamId="))}],
["active stream cannot be bound",async()=>{const f=fixture();await rejects(()=>f.client.bindStream(videoId,{streamId},conf),"YOUTUBE_STUDIO_STREAM_NOT_IDLE");assert(!f.writes().length)}],
["foreign stream cannot be bound",async()=>{const f=fixture({foreignStream:true,signal:"ready"});await rejects(()=>f.client.bindStream(videoId,{streamId},conf),"YOUTUBE_STUDIO_STREAM_NOT_OWNED");assert(!f.writes().length)}],
["auto-start binding blocked",async()=>{const f=fixture({auto:true,signal:"ready"});await rejects(()=>f.client.bindStream(videoId,{streamId},conf),"YOUTUBE_STUDIO_BROADCAST_NOT_EDITABLE");assert(!f.writes().length)}],
["testing requires active stream",async()=>{const f=fixture();const x=await f.client.transitionBroadcast(videoId,{target:"testing"},conf);assert(x.status.lifeCycleStatus==="testStarting"&&f.writes()[0].url.includes("broadcastStatus=testing"))}],
["live from tested stream",async()=>{const f=fixture({state:"testing"});assert((await f.client.transitionBroadcast(videoId,{target:"live"},conf)).status.lifeCycleStatus==="liveStarting")}],
["ready directly live only without monitor",async()=>{const f=fixture({monitor:false});await f.client.transitionBroadcast(videoId,{target:"live"},conf);assert(f.writes().length===1)}],
["monitor must be tested first",async()=>{const f=fixture();await rejects(()=>f.client.transitionBroadcast(videoId,{target:"live"},conf),"YOUTUBE_STUDIO_INVALID_TRANSITION");assert(!f.writes().length)}],
["inactive input prevents starting",async()=>{const f=fixture({signal:"inactive",state:"testing"});await rejects(()=>f.client.transitionBroadcast(videoId,{target:"live"},conf),"YOUTUBE_STUDIO_STREAM_NOT_ACTIVE");assert(!f.writes().length)}],
["bad health prevents starting",async()=>{const f=fixture({health:"bad",state:"testing"});await rejects(()=>f.client.transitionBroadcast(videoId,{target:"live"},conf),"YOUTUBE_STUDIO_STREAM_NOT_ACTIVE");assert(!f.writes().length)}],
["complete only live broadcast",async()=>{const f=fixture({state:"live",signal:"inactive"});assert((await f.client.transitionBroadcast(videoId,{target:"complete"},conf)).status.lifeCycleStatus==="complete")}],
["foreign broadcast blocked",async()=>{const f=fixture({foreign:true,state:"live"});await rejects(()=>f.client.transitionBroadcast(videoId,{target:"complete"},conf),"YOUTUBE_STUDIO_BROADCAST_NOT_OWNED");assert(!f.writes().length)}],
["stale broadcast blocked",async()=>{const f=fixture();await rejects(()=>f.client.transitionBroadcast(videoId,{target:"testing"},{...conf,expectedEtag:"old"}),"YOUTUBE_STUDIO_STALE_RESOURCE");assert(!f.writes().length)}],
["explicit setup reveals only owned key and never audits secret",async()=>{const f=fixture();const x=await f.client.revealStreamSetup(streamId,sc);assert(x.key==="secret-test-key"&&x.server.startsWith("rtmps://")&&!JSON.stringify(f.audits).includes("secret-test-key")&&!f.writes().length)}],
["untrusted ingestion address refused",async()=>{const f=fixture({unsafeAddress:true});await rejects(()=>f.client.revealStreamSetup(streamId,sc),"YOUTUBE_STUDIO_STREAM_SETUP_UNAVAILABLE")}],
["read-only scope cannot reveal setup",async()=>{const f=fixture({scopes:[read]});await rejects(()=>f.client.revealStreamSetup(streamId,sc),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");assert(!f.calls.length)}],
["revocation after audit blocks transition",async()=>{const f=fixture({deny:true});await rejects(()=>f.client.transitionBroadcast(videoId,{target:"testing"},conf),"REVOKED");assert(!f.writes().length)}]
];
for(const [name,run] of cases)test(name,run);
