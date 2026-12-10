import test from "node:test";
import { createYoutubeStudioClient } from "../src/core/youtube-studio.mjs";
function imageCases(createClient){
const R="https://www.googleapis.com/auth/youtube.readonly",W="https://www.googleapis.com/auth/youtube.force-ssl",cid="UC"+"A".repeat(22),foreign="UC"+"B".repeat(22),vid="Abcdefghijk";
const png=(w=2560,h=1440)=>{const a=new Uint8Array(33);a.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);const v=new DataView(a.buffer);v.setUint32(16,w);v.setUint32(20,h);a[24]=8;a[25]=2;return a;};
const jpeg=()=>{const a=new Uint8Array(30);a.set([255,216,255,192,0,17,8,2,208,5,0,3,1,17,0,2,17,0,3,17,0]);a.set([255,217],28);return a;};
const confirm=etag=>({confirmed:true,expectedEtag:etag});
const equal=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("unexpected result "+JSON.stringify(a)+" != "+JSON.stringify(b));};
const reject=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}equal(actual,code);};
function fixture({scope=[R,W],owner=cid,actual=cid,deny=false,status=200,invalidResult=false}={}){
 const calls=[],audits=[];let denied=false;
 const api=createClient({accessToken:"fixture-only",channelId:cid,scopes:scope,checkAccess:async()=>{if(denied)throw Error("ACCESS_CHANGED")},beforeWrite:async x=>{audits.push(x);if(deny)denied=true},fetchImpl:async(url,init)=>{
 calls.push({url,init});
 let data;
 if(init.method==="POST"){if(status!==200)return{ok:false,status};data=invalidResult?{}:url.includes("thumbnails/set")?{items:[{default:{url:"https://i.ytimg.com/test"}}]}:{url:"https://yt3.googleusercontent.com/banner"}}
 else if(url.includes("/channels?"))data={items:[{id:actual,etag:"c",snippet:{title:"test"}}]};
 else if(url.includes("/videos?"))data={items:[{id:vid,etag:"v",snippet:{channelId:owner}}]};
 else throw Error("unexpected request");
 return {ok:true,status:200,json:async()=>data};
 }});
 return{api,calls,audits,writes:()=>calls.filter(x=>x.init.method==="POST")};
}
return [
["thumbnail PNG binary upload exact target",async()=>{const f=fixture(),bytes=png(1280,720);equal(await f.api.setThumbnail(vid,bytes,"image/png",confirm("v")),{accepted:true,width:1280,height:720});const w=f.writes()[0];equal(w.url,"https://youtube.googleapis.com/upload/youtube/v3/thumbnails/set?videoId="+vid+"&uploadType=media");equal(w.init.headers["content-type"],"image/png");equal(w.init.body===bytes,true);equal(f.audits[0].videoId,vid)}],
["thumbnail JPEG dimensions",async()=>{const f=fixture();equal(await f.api.setThumbnail(vid,jpeg(),"image/jpeg",confirm("v")),{accepted:true,width:1280,height:720})}],
["banner direct media and no channel metadata overwrite",async()=>{const f=fixture();equal(await f.api.setChannelBanner(png(),"image/png",confirm("c")),{accepted:true,width:2560,height:1440});equal(f.writes().length,1);equal(f.writes()[0].url,"https://youtube.googleapis.com/upload/youtube/v3/channelBanners/insert?uploadType=media");equal(f.audits[0].channelId,cid)}],
["foreign video blocks upload",async()=>{const f=fixture({owner:foreign});await reject(()=>f.api.setThumbnail(vid,png(),"image/png",confirm("v")),"YOUTUBE_STUDIO_VIDEO_NOT_OWNED");equal(f.writes().length,0)}],
["wrong channel blocks banner",async()=>{const f=fixture({actual:foreign});await reject(()=>f.api.setChannelBanner(png(),"image/png",confirm("c")),"YOUTUBE_STUDIO_CHANNEL_MISMATCH");equal(f.writes().length,0)}],
["missing edit scope blocks upload",async()=>{const f=fixture({scope:[R]});await reject(()=>f.api.setThumbnail(vid,png(),"image/png",confirm("v")),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");equal(f.calls.length,0)}],
["stale target blocks banner",async()=>{const f=fixture();await reject(()=>f.api.setChannelBanner(png(),"image/png",confirm("old")),"YOUTUBE_STUDIO_STALE_RESOURCE");equal(f.writes().length,0)}],
["wrong dimensions and MIME rejected before network",async()=>{const f=fixture();await reject(()=>f.api.setChannelBanner(png(1200,600),"image/png",confirm("c")),"YOUTUBE_STUDIO_BANNER_DIMENSIONS");await reject(()=>f.api.setThumbnail(vid,png(),"image/jpeg",confirm("v")),"YOUTUBE_STUDIO_IMAGE_INVALID");equal(f.calls.length,0)}],
["oversize image rejected",async()=>{const f=fixture();await reject(()=>f.api.setThumbnail(vid,new Uint8Array(2*1024*1024+1),"image/png",confirm("v")),"YOUTUBE_STUDIO_IMAGE_INVALID");equal(f.calls.length,0)}],
["explicit confirmation required",async()=>{const f=fixture();await reject(()=>f.api.setChannelBanner(png(),"image/png",{confirmed:false,expectedEtag:"c"}),"YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");equal(f.calls.length,0)}],
["revocation after audit blocks upload",async()=>{const f=fixture({deny:true});await reject(()=>f.api.setChannelBanner(png(),"image/png",confirm("c")),"ACCESS_CHANGED");equal(f.writes().length,0)}],
["ambiguous upload no retry",async()=>{const f=fixture({status:503});await reject(()=>f.api.setChannelBanner(png(),"image/png",confirm("c")),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");equal(f.writes().length,1)}],
["malformed success response uncertain",async()=>{const f=fixture({invalidResult:true});await reject(()=>f.api.setThumbnail(vid,png(),"image/png",confirm("v")),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");equal(f.writes().length,1)}]
];
}
for(const [name,run] of imageCases(createYoutubeStudioClient))test(name,run);
