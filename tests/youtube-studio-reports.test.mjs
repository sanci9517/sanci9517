import test from "node:test";
import {createYoutubeStudioClient as createClient} from "../src/core/youtube-studio.mjs";

const channelId="UC"+"A".repeat(22),videoId="Abcdefghijk",read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl",analytics="https://www.googleapis.com/auth/yt-analytics.readonly";
function fixture({scope=[read,write,analytics],bad=false,foreign=false}={}){
 const calls=[];
 const client=createClient({accessToken:"mock",channelId,scopes:scope,checkAccess:async()=>{},beforeWrite:async()=>{throw Error("unexpected write")},fetchImpl:async(url,init)=>{
 calls.push(url);let data;
 if(url.includes("/reports?")){
 const param=k=>decodeURIComponent(url.match(new RegExp("[?&]"+k+"=([^&]+)"))[1]);
 const dimension=param("dimensions"),metrics=param("metrics").split(","),key={day:param("endDate"),video:videoId,country:"HU",insightTrafficSourceType:"YT_SEARCH",deviceType:"MOBILE",subscribedStatus:"SUBSCRIBED"}[dimension];
 data={columnHeaders:[dimension,...metrics].map(name=>({name})),rows:[[bad?"bad!":key,...metrics.map(()=>12)]]};
 }else if(url.includes("/videos?"))data={items:[{id:videoId,snippet:{channelId:foreign?"UC"+"B".repeat(22):channelId,title:"Own video"}}]};
 else data={items:[{id:channelId}]};
 return {ok:true,status:200,json:async()=>data};
 }});return {client,calls};
}
const assert=x=>{if(!x)throw Error("assertion failed")};
const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}if(actual!==code)throw Error("expected "+code+" got "+actual)};
const cases=[
["top videos report limit and own titles",async()=>{const f=fixture();const x=await f.client.readAnalytics(28,"videos");assert(x.labels[videoId]==="Own video"&&f.calls[1].includes("maxResults=10")&&f.calls[1].includes("sort=-estimatedMinutesWatched"))}],
["foreign metadata never exposed",async()=>{const f=fixture({foreign:true});const x=await f.client.readAnalytics(7,"videos");assert(!x.labels[videoId])}],
["country report dimension",async()=>{const f=fixture();const x=await f.client.readAnalytics(28,"countries");assert(x.rows[0][0]==="HU"&&f.calls[1].includes("dimensions=country"))}],
["traffic report dimension",async()=>{const f=fixture();const x=await f.client.readAnalytics(28,"traffic");assert(x.rows[0][0]==="YT_SEARCH"&&f.calls[1].includes("dimensions=insightTrafficSourceType"))}],
["devices report dimension",async()=>{const f=fixture();const x=await f.client.readAnalytics(28,"devices");assert(x.rows[0][0]==="MOBILE"&&f.calls[1].includes("dimensions=deviceType"))}],
["subscription report dimension",async()=>{const f=fixture();const x=await f.client.readAnalytics(28,"subscribed");assert(x.rows[0][0]==="SUBSCRIBED"&&f.calls[1].includes("dimensions=subscribedStatus"))}],
["unrecognized report blocked before provider",async()=>{const f=fixture();await rejects(()=>f.client.readAnalytics(28,"arbitrary"),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["malformed dimension rejected",async()=>{const f=fixture({bad:true});await rejects(()=>f.client.readAnalytics(28,"countries"),"YOUTUBE_STUDIO_READ_UNAVAILABLE")}],
["scope required for reports",async()=>{const f=fixture({scope:[read,write]});await rejects(()=>f.client.readAnalytics(28,"traffic"),"YOUTUBE_STUDIO_ANALYTICS_SCOPE_REQUIRED");assert(!f.calls.length)}]
];
for(const [name,run] of cases)test(name,run);
