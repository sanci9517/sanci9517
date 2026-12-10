import test from "node:test";
import {createYoutubeStudioClient as createClient} from "../src/core/youtube-studio.mjs";

const channelId="UC"+"A".repeat(22),videoId="Abcdefghijk",playlistId="PL"+"A".repeat(24);
const read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl";
function fixture({foreign=false,defaultLang="hu",scopes=[read,write],deny=false,uploadStatus=204}={}){
 const calls=[],audits=[];let revoked=false;
 const snippet={channelId:foreign?"UC"+"B".repeat(22):channelId,title:"Original",description:"Original description",defaultLanguage:defaultLang};
 const localizations={en:{title:"English",description:"Keep"},de:{title:"Deutsch",description:"Alt"}};
 const channel={id:channelId,etag:"channel",snippet:{...snippet,channelId},brandingSettings:{channel:{defaultLanguage:defaultLang}},localizations};
 const video={id:videoId,etag:"video",snippet,localizations};
 const playlist={id:playlistId,etag:"playlist",snippet,localizations};
 const client=createClient({accessToken:"mock",channelId,scopes,checkAccess:async()=>{if(revoked)throw Error("REVOKED")},beforeWrite:async x=>{audits.push(x);if(deny)revoked=true},fetchImpl:async(url,init)=>{
 const path=url.split("?")[0],resource=path.split("/").pop();calls.push({url,method:init.method,headers:init.headers,body:init.body});
 if(init.method==="GET"){const value=resource==="channels"?channel:resource==="videos"?video:playlist;return {ok:true,status:200,json:async()=>({items:[value]})}}
 if(resource==="set"||resource==="unset")return {ok:uploadStatus>=200&&uploadStatus<300,status:uploadStatus,json:async()=>{throw Error("empty")}};
 const b=JSON.parse(init.body);return {ok:true,status:200,json:async()=>b};
 }});
 return {client,calls,audits,writes:()=>calls.filter(x=>x.method!=="GET")};
}
const assert=x=>{if(!x)throw Error("assertion failed")};
const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}if(actual!==code)throw Error("expected "+code+" got "+actual)};
const png=(w,h)=>{const a=new Uint8Array(24);a.set([137,80,78,71,13,10,26,10]);const v=new DataView(a.buffer);v.setUint32(8,13);a.set([73,72,68,82],12);v.setUint32(16,w);v.setUint32(20,h);return a};
const translation={title:"New German",description:"Neue Beschreibung"};
const conf=expectedEtag=>({confirmed:true,expectedEtag});
const cases=[
["channel translation preserves other languages",async()=>{const f=fixture();await f.client.changeLocalization("channel","",{language:"de",translation},conf("channel"));const b=JSON.parse(f.writes()[0].body);assert(b.localizations.en.description==="Keep"&&b.localizations.de.title===translation.title&&!b.snippet)}],
["remove only selected translation",async()=>{const f=fixture();await f.client.changeLocalization("video",videoId,{language:"DE",translation:null},conf("video"));const b=JSON.parse(f.writes()[0].body);assert(!b.localizations.de&&b.localizations.en.title==="English")}],
["playlist preserves base snippet",async()=>{const f=fixture();await f.client.changeLocalization("playlist",playlistId,{language:"uk",translation},conf("playlist"));const b=JSON.parse(f.writes()[0].body);assert(b.snippet.title==="Original"&&b.snippet.defaultLanguage==="hu"&&b.localizations.uk.title===translation.title)}],
["foreign video denied",async()=>{const f=fixture({foreign:true});await rejects(()=>f.client.changeLocalization("video",videoId,{language:"de",translation},conf("video")),"YOUTUBE_STUDIO_VIDEO_NOT_OWNED");assert(!f.writes().length)}],
["missing default language denied",async()=>{const f=fixture({defaultLang:""});await rejects(()=>f.client.changeLocalization("channel","",{language:"de",translation},conf("channel")),"YOUTUBE_STUDIO_DEFAULT_LANGUAGE_REQUIRED");assert(!f.writes().length)}],
["base language protected",async()=>{const f=fixture();await rejects(()=>f.client.changeLocalization("channel","",{language:"HU",translation},conf("channel")),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.writes().length)}],
["stale localization blocked",async()=>{const f=fixture();await rejects(()=>f.client.changeLocalization("channel","",{language:"de",translation},conf("stale")),"YOUTUBE_STUDIO_STALE_RESOURCE");assert(!f.writes().length)}],
["read only denied",async()=>{const f=fixture({scopes:[read]});await rejects(()=>f.client.unsetWatermark(conf("channel")),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");assert(!f.calls.length)}],
["watermark multipart and 204",async()=>{const f=fixture();const result=await f.client.setWatermark(png(150,150),"image/png",{type:"offsetFromEnd",offsetMs:15000,durationMs:15000},conf("channel"));const w=f.writes()[0],raw=String.fromCharCode(...w.body);assert(result.accepted&&w.url.includes("uploadType=multipart&channelId="+channelId)&&w.headers["content-type"].startsWith("multipart/related; boundary=")&&raw.includes('"offsetMs":"15000"')&&raw.includes('"targetChannelId":"'+channelId+'"')&&raw.includes("\r\nContent-Type: image/png\r\n"))}],
["watermark dimensions denied",async()=>{const f=fixture();await rejects(()=>f.client.setWatermark(png(150,160),"image/png",{type:"offsetFromStart",offsetMs:0},conf("channel")),"YOUTUBE_STUDIO_WATERMARK_DIMENSIONS");assert(!f.calls.length)}],
["invalid timing denied",async()=>{const f=fixture();await rejects(()=>f.client.setWatermark(png(150,150),"image/png",{type:"offsetFromEnd",offsetMs:5000,durationMs:6000},conf("channel")),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["watermark unset uses own channel and accepts 204",async()=>{const f=fixture();assert((await f.client.unsetWatermark(conf("channel"))).accepted&&f.writes()[0].url.endsWith("watermarks/unset?channelId="+channelId))}],
["revocation after audit blocks upload",async()=>{const f=fixture({deny:true});await rejects(()=>f.client.setWatermark(png(150,150),"image/png",{type:"offsetFromStart",offsetMs:0},conf("channel")),"REVOKED");assert(!f.writes().length)}],
["ambiguous upload not retried",async()=>{const f=fixture({uploadStatus:503});await rejects(()=>f.client.setWatermark(png(150,150),"image/png",{type:"offsetFromStart",offsetMs:0},conf("channel")),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");assert(f.writes().length===1)}]
];
for(const [name,run] of cases)test(name,run);
