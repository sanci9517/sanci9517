import test from "node:test";
import {createYoutubeStudioClient as createClient} from "../src/core/youtube-studio.mjs";

const channelId="UC"+"A".repeat(22),videoId="Abcdefghijk",read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl",analytics="https://www.googleapis.com/auth/yt-analytics.readonly";
const future=new Date(Date.now()+3600000).toISOString(),conf={confirmed:true,expectedEtag:"live"};
function fixture({scopes=[read,write,analytics],foreign=false,life="ready",deny=false,invalidAnalytics=false}={}){
 const calls=[],audits=[];let revoked=false;
 const broadcast={id:videoId,etag:"live",snippet:{channelId:foreign?"UC"+"B".repeat(22):channelId,title:"Original",description:"Keep",scheduledStartTime:future},status:{lifeCycleStatus:life,privacyStatus:"private"}};
 const client=createClient({accessToken:"mock",channelId,scopes,checkAccess:async()=>{if(revoked)throw Error("REVOKED")},beforeWrite:async intent=>{audits.push(intent);if(deny)revoked=true},fetchImpl:async(url,init)=>{
 const resource=url.split("?")[0].split("/").pop(),body=init.body?JSON.parse(init.body):null;calls.push({url,method:init.method,body});
 let data;if(resource==="reports"){
 const endDate=decodeURIComponent(url.match(/endDate=([^&]+)/)[1]);
 data={columnHeaders:["day","views","estimatedMinutesWatched","averageViewDuration","subscribersGained","subscribersLost"].map(name=>({name})),rows:[[endDate,invalidAnalytics?-1:12,60,300,3,1]]};
 }else if(init.method==="GET")data={items:[resource==="channels"?{id:channelId}:broadcast]};else data={id:videoId,...body,snippet:{...body.snippet,channelId}};
 return {ok:true,status:200,json:async()=>data};
 }});
 return {client,calls,audits,writes:()=>calls.filter(x=>x.method!=="GET")};
}
const assert=x=>{if(!x)throw Error("assertion failed")};
const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}if(actual!==code)throw Error("expected "+code+" got "+actual)};
const cases=[
["analytics own channel and fixed metrics",async()=>{const f=fixture();const x=await f.client.readAnalytics(28);assert(x.rows[0][1]===12&&f.calls[1].url.includes("ids=channel%3D%3D"+channelId)&&!f.writes().length)}],
["analytics missing scope blocked",async()=>{const f=fixture({scopes:[read,write]});await rejects(()=>f.client.readAnalytics(28),"YOUTUBE_STUDIO_ANALYTICS_SCOPE_REQUIRED");assert(!f.calls.length)}],
["analytics invalid date range blocked",async()=>{const f=fixture();await rejects(()=>f.client.readAnalytics(1000),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["analytics malformed response blocked",async()=>{const f=fixture({invalidAnalytics:true});await rejects(()=>f.client.readAnalytics(7),"YOUTUBE_STUDIO_READ_UNAVAILABLE")}],
["broadcast list filters other owners",async()=>{const f=fixture({foreign:true});assert(!(await f.client.listBroadcasts()).items.length)}],
["schedule private live event",async()=>{const f=fixture();await f.client.createBroadcast({title:"New",scheduledStartTime:future,privacyStatus:"private",selfDeclaredMadeForKids:false},{confirmed:true});const w=f.writes()[0];assert(w.body.status.privacyStatus==="private"&&w.body.status.selfDeclaredMadeForKids===false&&w.body.snippet.scheduledStartTime===future)}],
["schedule requires explicit audience classification",async()=>{const f=fixture();await rejects(()=>f.client.createBroadcast({title:"New",scheduledStartTime:future,privacyStatus:"private"},{confirmed:true}),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["update preserves current description and schedule",async()=>{const f=fixture();await f.client.updateBroadcast(videoId,{title:"New"},conf);assert(f.writes()[0].body.snippet.description==="Keep"&&f.writes()[0].body.snippet.scheduledStartTime===future&&!f.writes()[0].body.status)}],
["foreign broadcast blocked",async()=>{const f=fixture({foreign:true});await rejects(()=>f.client.updateBroadcast(videoId,{title:"New"},conf),"YOUTUBE_STUDIO_BROADCAST_NOT_OWNED");assert(!f.writes().length)}],
["active broadcast not editable",async()=>{const f=fixture({life:"live"});await rejects(()=>f.client.updateBroadcast(videoId,{title:"New"},conf),"YOUTUBE_STUDIO_BROADCAST_NOT_EDITABLE");assert(!f.writes().length)}],
["stale broadcast blocked",async()=>{const f=fixture();await rejects(()=>f.client.updateBroadcast(videoId,{title:"New"},{...conf,expectedEtag:"old"}),"YOUTUBE_STUDIO_STALE_RESOURCE");assert(!f.writes().length)}],
["revocation after audit blocks scheduling",async()=>{const f=fixture({deny:true});await rejects(()=>f.client.createBroadcast({title:"New",scheduledStartTime:future,privacyStatus:"private",selfDeclaredMadeForKids:false},{confirmed:true}),"REVOKED");assert(!f.writes().length)}]
];
for(const [name,run] of cases)test(name,run);
