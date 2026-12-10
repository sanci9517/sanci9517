import test from "node:test";
import {createYoutubeStudioClient as createClient} from "../src/core/youtube-studio.mjs";

const channelId="UC"+"A".repeat(22),videoId="Abcdefghijk",playlistId="PL"+"A".repeat(24),imageId="image-A",captionId="caption-A",read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl";
const conf=expectedEtag=>({confirmed:true,expectedEtag}),srt=new TextEncoder().encode("1\n00:00:01,000 --> 00:00:02,000\nHello\n"),vtt=new TextEncoder().encode("WEBVTT\n\n00:01.000 --> 00:02.000\nHello\n");
const png=(w,h)=>{const a=new Uint8Array(24);a.set([137,80,78,71,13,10,26,10]);const v=new DataView(a.buffer);v.setUint32(8,13);a.set([73,72,68,82],12);v.setUint32(16,w);v.setUint32(20,h);return a};
function fixture({existing=true,foreign=false,auto=false,scopes=[read,write],deny=false,uploadStatus=200}={}){
 const calls=[],audits=[];let revoked=false;
 const image={id:imageId,snippet:{playlistId:foreign?"foreign":playlistId,type:"hero",width:500,height:500}};
 const caption={id:captionId,etag:"caption",snippet:{videoId:foreign?"Zbcdefghijk":videoId,trackKind:auto?"ASR":"standard",isDraft:true,language:"hu"}};
 const client=createClient({accessToken:"mock",channelId,scopes,checkAccess:async()=>{if(revoked)throw Error("REVOKED")},beforeWrite:async intent=>{audits.push(intent);if(deny)revoked=true},fetchImpl:async(url,init)=>{
 const resource=url.split("?")[0].split("/").pop();calls.push({url,method:init.method,headers:init.headers,body:init.body});
 if(init.method==="GET"&&resource===captionId){let done=false;return {ok:true,status:200,body:{getReader:()=>({read:async()=>done?{done:true}:(done=true,{done:false,value:srt}),releaseLock:()=>{}})}}}
 if(init.method==="GET"){let items;if(resource==="channels")items=[{id:channelId}];else if(resource==="videos")items=[{id:videoId,etag:"video",snippet:{channelId}}];else if(resource==="playlists")items=[{id:playlistId,etag:"playlist",snippet:{channelId}}];else if(resource==="playlistImages")items=existing?[image]:[];else if(resource==="captions")items=[caption];else throw Error("resource");return {ok:true,status:200,json:async()=>({items})}}
 if(init.method==="DELETE")return {ok:true,status:204,json:async()=>{throw Error("empty")}};
 if(uploadStatus!==200)return {ok:false,status:uploadStatus,json:async()=>({})};
 return {ok:true,status:200,json:async()=>resource==="playlistImages"?{id:imageId,snippet:{playlistId,type:"hero"}}:{id:captionId,snippet:{videoId}}};
 }});
 return {client,calls,audits,writes:()=>calls.filter(x=>x.method!=="GET")};
}
const assert=x=>{if(!x)throw Error("assertion failed")};
const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}if(actual!==code)throw Error("expected "+code+" got "+actual)};
const raw=w=>String.fromCharCode(...w.body);
const cases=[
["playlist image insert metadata contains hero and part",async()=>{const f=fixture({existing:false});await f.client.setPlaylistImage(playlistId,"",png(500,500),"image/png",conf("playlist"));const w=f.writes()[0];assert(w.method==="POST"&&w.url.includes("part=snippet&uploadType=multipart")&&raw(w).includes('"type":"hero"')&&raw(w).includes('"playlistId":"'+playlistId+'"'))}],
["playlist image update omits snippet and part",async()=>{const f=fixture();await f.client.setPlaylistImage(playlistId,imageId,png(500,500),"image/png",conf("playlist"));const w=f.writes()[0];assert(w.method==="PUT"&&w.url.endsWith("?uploadType=multipart")&&raw(w).includes('"id":"'+imageId+'"')&&!raw(w).includes('"snippet"'))}],
["existing image prevents accidental duplicate",async()=>{const f=fixture();await rejects(()=>f.client.setPlaylistImage(playlistId,"",png(500,500),"image/png",conf("playlist")),"YOUTUBE_STUDIO_STALE_RESOURCE");assert(!f.writes().length)}],
["foreign playlist image blocked",async()=>{const f=fixture({foreign:true});await rejects(()=>f.client.removePlaylistImage(playlistId,imageId,conf("playlist")),"YOUTUBE_STUDIO_PLAYLIST_IMAGE_NOT_OWNED");assert(!f.writes().length)}],
["image delete accepts 204",async()=>{const f=fixture();assert((await f.client.removePlaylistImage(playlistId,imageId,conf("playlist"))).accepted)}],
["non-square image denied",async()=>{const f=fixture();await rejects(()=>f.client.setPlaylistImage(playlistId,imageId,png(500,600),"image/png",conf("playlist")),"YOUTUBE_STUDIO_PLAYLIST_IMAGE_DIMENSIONS");assert(!f.calls.length)}],
["caption list filters foreign tracks",async()=>{const f=fixture({foreign:true});assert(!(await f.client.listCaptions(videoId)).items.length)}],
["caption create uses uploaded SRT and draft metadata",async()=>{const f=fixture();await f.client.uploadCaption(videoId,"",srt,{language:"hu",name:"Magyar",isDraft:true},conf("video"));const w=f.writes()[0];assert(w.method==="POST"&&raw(w).includes('"videoId":"'+videoId+'"')&&raw(w).includes('"isDraft":true')&&raw(w).includes("00:00:01,000"))}],
["caption replace uses VTT and existing id only",async()=>{const f=fixture();await f.client.uploadCaption(videoId,captionId,vtt,{},conf("caption"));const w=f.writes()[0];assert(w.method==="PUT"&&raw(w).includes('"id":"'+captionId+'"')&&!raw(w).includes('"snippet"')&&raw(w).includes("WEBVTT"))}],
["caption invalid file rejected before API",async()=>{const f=fixture();await rejects(()=>f.client.uploadCaption(videoId,"",new TextEncoder().encode("not timed"),{language:"hu",name:"",isDraft:true},conf("video")),"YOUTUBE_STUDIO_CAPTION_FILE_INVALID");assert(!f.calls.length)}],
["foreign caption denied",async()=>{const f=fixture({foreign:true});await rejects(()=>f.client.changeCaption(videoId,captionId,null,conf("caption"),true),"YOUTUBE_STUDIO_CAPTION_NOT_OWNED");assert(!f.writes().length)}],
["automatic caption protected",async()=>{const f=fixture({auto:true});await rejects(()=>f.client.changeCaption(videoId,captionId,null,conf("caption"),true),"YOUTUBE_STUDIO_CAPTION_NOT_EDITABLE");assert(!f.writes().length)}],
["draft change only writes status",async()=>{const f=fixture();await f.client.changeCaption(videoId,captionId,{isDraft:false},conf("caption"));assert(JSON.stringify(JSON.parse(f.writes()[0].body))===JSON.stringify({id:captionId,snippet:{isDraft:false}}))}],
["caption delete accepts 204",async()=>{const f=fixture();assert((await f.client.changeCaption(videoId,captionId,null,conf("caption"),true)).accepted)}],
["caption download validates own track and text",async()=>{const f=fixture();const x=await f.client.downloadCaption(videoId,captionId,"srt");assert(x.format==="srt"&&x.text.includes("Hello")&&!f.writes().length)}],
["scope blocks caption access",async()=>{const f=fixture({scopes:[read]});await rejects(()=>f.client.listCaptions(videoId),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");assert(!f.calls.length)}],
["revocation after audit blocks image",async()=>{const f=fixture({deny:true});await rejects(()=>f.client.setPlaylistImage(playlistId,imageId,png(500,500),"image/png",conf("playlist")),"REVOKED");assert(!f.writes().length)}],
["ambiguous media failure not retried",async()=>{const f=fixture({uploadStatus:503});await rejects(()=>f.client.uploadCaption(videoId,"",srt,{language:"hu",name:"",isDraft:true},conf("video")),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");assert(f.writes().length===1)}]
];
for(const [name,run] of cases)test(name,run);
