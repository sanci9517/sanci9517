import test from "node:test";
import {createYoutubeStudioClient as createClient} from "../src/core/youtube-studio.mjs";

const channelId="UC"+"A".repeat(22),videoId="Abcdefghijk",read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl";
const total=512*1024,location="https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=fixture-1",session={location,total,mime:"video/mp4"},patch={title:"VOD",categoryId:"20",total,mime:"video/mp4",selfDeclaredMadeForKids:false};
function fixture({scopes=[read,write],initialLocation=location,offset=0,ambiguous=false,foreign=false,expire=false,deny=false,badRange=false}={}){
 const calls=[],audits=[];let revoked=false,pos=offset;
 const client=createClient({accessToken:"mock",channelId,scopes,checkAccess:async()=>{if(revoked)throw Error("REVOKED")},beforeWrite:async intent=>{audits.push(intent);if(deny)revoked=true},fetchImpl:async(url,init)=>{
 calls.push({url,method:init.method,headers:init.headers,body:init.body,redirect:init.redirect});
 const response=(status,headers={},data={})=>({status,ok:status>=200&&status<300,headers:{get:k=>headers[k]??null},json:async()=>data});
 if(init.method==="GET")return response(200,{}, {items:[{id:channelId}]});
 if(init.method==="POST")return response(200,{location:initialLocation});
 if(expire)return response(404);
 const range=init.headers["content-range"];
 if(range.startsWith("bytes */"))return pos===total?response(201,{}, {id:videoId,snippet:{channelId:foreign?"UC"+"B".repeat(22):channelId},status:{privacyStatus:"private"}}):response(308,badRange?{range:"bytes=0-999"}:pos?{range:"bytes=0-"+(pos-1)}:{});
 if(ambiguous)return response(503);
 pos+=init.body.length;
 return pos===total?response(201,{}, {id:videoId,snippet:{channelId:foreign?"UC"+"B".repeat(22):channelId},status:{privacyStatus:"private"}}):response(308,{range:"bytes=0-"+(pos-1)});
 }});return {client,calls,audits};
}
const assert=x=>{if(!x)throw Error("assertion failed")};
const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}if(actual!==code)throw Error("expected "+code+" got "+actual)};
const cases=[
["begin private upload without subscriber notification",async()=>{const f=fixture();const x=await f.client.beginVideoUpload(patch,{confirmed:true});const w=f.calls[1];assert(x.location===location&&w.url.includes("notifySubscribers=false")&&JSON.parse(w.body).status.privacyStatus==="private"&&w.headers["x-upload-content-length"]===String(total)&&w.redirect==="manual")}],
["scope blocks begin",async()=>{const f=fixture({scopes:[read]});await rejects(()=>f.client.beginVideoUpload(patch,{confirmed:true}),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");assert(!f.calls.length)}],
["explicit kids classification required",async()=>{const f=fixture();const {selfDeclaredMadeForKids,...rest}=patch;await rejects(()=>f.client.beginVideoUpload(rest,{confirmed:true}),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["reject externally supplied privacy setting",async()=>{const f=fixture();await rejects(()=>f.client.beginVideoUpload({...patch,privacyStatus:"public"},{confirmed:true}),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["provider session must have trusted exact upload endpoint",async()=>{const f=fixture({initialLocation:"https://evil.example/upload/youtube/v3/videos?upload_id=1"});await rejects(()=>f.client.beginVideoUpload(patch,{confirmed:true}),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED")}],
["untrusted session URL blocked before fetch",async()=>{const f=fixture();await rejects(()=>f.client.readUploadStatus({...session,location:"https://www.googleapis.com.evil.example/upload/youtube/v3/videos?upload_id=x"}),"YOUTUBE_STUDIO_UPLOAD_INVALID");assert(!f.calls.length)}],
["probe uses zero byte body and manual redirect",async()=>{const f=fixture({offset:256*1024});const x=await f.client.readUploadStatus(session);assert(x.nextOffset===256*1024&&f.calls[0].headers["content-range"]==="bytes */"+total&&f.calls[0].body.length===0&&f.calls[0].redirect==="manual")}],
["chunk checks status first and acknowledges exact range",async()=>{const f=fixture();const x=await f.client.sendUploadChunk(session,new Uint8Array(256*1024),0);assert(!x.complete&&x.nextOffset===256*1024&&f.calls.length===2&&f.calls[1].headers["content-range"]==="bytes 0-262143/"+total&&f.audits.length===1)}],
["stale offset reconciled without resending bytes",async()=>{const f=fixture({offset:256*1024});const x=await f.client.sendUploadChunk(session,new Uint8Array(256*1024),0);assert(x.nextOffset===256*1024&&f.calls.length===1&&!f.audits.length)}],
["last chunk verifies private own video",async()=>{const f=fixture({offset:256*1024});const x=await f.client.sendUploadChunk(session,new Uint8Array(256*1024),256*1024);assert(x.complete&&x.videoId===videoId&&x.nextOffset===total)}],
["status recovers completed video without duplicate upload",async()=>{const f=fixture({offset:total});const x=await f.client.readUploadStatus(session);assert(x.complete&&x.videoId===videoId&&f.calls.length===1)}],
["foreign video result rejected",async()=>{const f=fixture({offset:total,foreign:true});await rejects(()=>f.client.readUploadStatus(session),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED")}],
["nonaligned chunk rejected",async()=>{const f=fixture();await rejects(()=>f.client.sendUploadChunk(session,new Uint8Array(123),0),"YOUTUBE_STUDIO_UPLOAD_INVALID");assert(!f.calls.length)}],
["malformed range fails closed",async()=>{const f=fixture({badRange:true});await rejects(()=>f.client.readUploadStatus(session),"YOUTUBE_STUDIO_UPLOAD_INTERRUPTED")}],
["expired session distinguished",async()=>{const f=fixture({expire:true});await rejects(()=>f.client.readUploadStatus(session),"YOUTUBE_STUDIO_UPLOAD_EXPIRED")}],
["ambiguous chunk not retried automatically",async()=>{const f=fixture({ambiguous:true});await rejects(()=>f.client.sendUploadChunk(session,new Uint8Array(256*1024),0),"YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");assert(f.calls.length===2)}],
["revocation after audit stops chunk",async()=>{const f=fixture({deny:true});await rejects(()=>f.client.sendUploadChunk(session,new Uint8Array(256*1024),0),"REVOKED");assert(f.calls.length===1)}]
];
for(const [name,run] of cases)test(name,run);
