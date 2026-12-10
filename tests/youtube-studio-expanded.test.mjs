import test from "node:test";
import { createYoutubeStudioClient } from "../src/core/youtube-studio.mjs";
function expandedCases(createClient){
const R="https://www.googleapis.com/auth/youtube.readonly",W="https://www.googleapis.com/auth/youtube.force-ssl",cid="UC"+"A".repeat(22),foreign="UC"+"B".repeat(22),vid="Abcdefghijk",pid="PL"+"P".repeat(24);
const channel={id:cid,etag:"c",snippet:{title:"test"},contentDetails:{relatedPlaylists:{uploads:"UU"+"A".repeat(22)}}};
const oldStatus={privacyStatus:"private",embeddable:true,publicStatsViewable:true,license:"creativeCommon",selfDeclaredMadeForKids:false,containsSyntheticMedia:true,uploadStatus:"processed"};
const video={id:vid,etag:"v",snippet:{channelId:cid,title:"test",categoryId:"20"},status:oldStatus};
const playlist={id:pid,etag:"p",snippet:{channelId:cid,title:"old",description:"retain",defaultLanguage:"hu"},status:{privacyStatus:"private",podcastStatus:"disabled"}};
const confirm=etag=>({confirmed:true,expectedEtag:etag});
const equal=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("unexpected result "+JSON.stringify(a)+" != "+JSON.stringify(b));};
const reject=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}equal(actual,code);};
function fixture({scope=[R,W],videoOwner=cid,playlistOwner=cid,videoStatus=oldStatus,denyAfterAudit=false,writeStatus=200}={}){
 const calls=[],audits=[];let denied=false;
 const api=createClient({accessToken:"mock-token",channelId:cid,scopes:scope,checkAccess:async()=>{if(denied)throw Error("ACCESS_CHANGED")},beforeWrite:async x=>{audits.push(x);if(denyAfterAudit)denied=true},fetchImpl:async(url,init)=>{
 const resource=url.split("/").pop().split("?")[0],body=init.body?JSON.parse(init.body):undefined,method=init.method;
 calls.push({resource,body,method,url});
 let result;
 if(method!=="GET"){
 if(writeStatus!==200)return{ok:false,status:writeStatus};
 if(resource==="videos")result={id:vid,status:body.status};
 else if(resource==="playlists")result={id:pid,...body,snippet:{...body.snippet,channelId:cid}};
 else if(resource==="playlistItems")result={id:"playlist-item-1",...body};
 else throw Error("unexpected write");
 }else if(resource==="channels")result={items:[channel]};
 else if(resource==="videos")result={items:[{...video,snippet:{...video.snippet,channelId:videoOwner},status:videoStatus}]};
 else if(resource==="playlists")result={items:[{...playlist,snippet:{...playlist.snippet,channelId:playlistOwner}},...(url.includes("mine=true")?[{...playlist,id:"PL"+"Q".repeat(24),snippet:{...playlist.snippet,channelId:foreign}}]:[])],nextPageToken:"next"};
 else if(resource==="playlistItems")result={items:[{id:"one",snippet:{playlistId:pid}},{id:"two",snippet:{playlistId:"other"}}]};
 else if(resource==="channelSections")result={items:[{id:"s1",snippet:{channelId:cid}},{id:"s2",snippet:{channelId:foreign}}]};
 else throw Error("unexpected read");
 return{ok:true,status:200,json:async()=>result};
 }});
 return{api,calls,audits,writes:()=>calls.filter(x=>x.method!=="GET")};
}
return [
["status preserves unrelated settings",async()=>{const f=fixture();await f.api.updateVideoStatus(vid,{embeddable:false},confirm("v"));equal(f.writes()[0].body.status,{privacyStatus:"private",embeddable:false,publicStatsViewable:true,license:"creativeCommon",selfDeclaredMadeForKids:false,containsSyntheticMedia:true})}],
["status refuses unknown field",async()=>{const f=fixture();await reject(()=>f.api.updateVideoStatus(vid,{uploadStatus:"processed"},confirm("v")),"YOUTUBE_STUDIO_INVALID_PATCH");equal(f.calls.length,0)}],
["status rejects missing provider values",async()=>{const f=fixture({videoStatus:{privacyStatus:"private"}});await reject(()=>f.api.updateVideoStatus(vid,{embeddable:false},confirm("v")),"YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");equal(f.writes().length,0)}],
["explicit schedule requires private",async()=>{const f=fixture();await reject(()=>f.api.updateVideoStatus(vid,{publishAt:"2099-01-01T10:00:00Z"},confirm("v")),"YOUTUBE_STUDIO_SCHEDULE_CONFLICT");equal(f.writes().length,0)}],
["valid private schedule",async()=>{const f=fixture();await f.api.updateVideoStatus(vid,{privacyStatus:"private",publishAt:"2099-01-01T10:00:00Z"},confirm("v"));equal(f.writes()[0].body.status.publishAt,"2099-01-01T10:00:00Z")}],
["schedule conflict no implicit cancel",async()=>{const f=fixture({videoStatus:{...oldStatus,publishAt:"2099-01-01T10:00:00Z"}});await reject(()=>f.api.updateVideoStatus(vid,{privacyStatus:"public"},confirm("v")),"YOUTUBE_STUDIO_SCHEDULE_CONFLICT");equal(f.writes().length,0)}],
["playlist list owned only",async()=>{const f=fixture();const p=await f.api.listPlaylists();equal(p.items.map(x=>x.id),[pid]);equal(p.nextPageToken,"next")}],
["playlist title edit preserves other snippet and omits status",async()=>{const f=fixture();await f.api.updatePlaylist(pid,{title:"new"},confirm("p"));equal(f.writes()[0].body,{id:pid,snippet:{title:"new",description:"retain",defaultLanguage:"hu"}})}],
["playlist status preserves podcast",async()=>{const f=fixture();await f.api.updatePlaylist(pid,{privacyStatus:"unlisted"},confirm("p"));equal(f.writes()[0].body.status,{privacyStatus:"unlisted",podcastStatus:"disabled"})}],
["foreign playlist denies edit",async()=>{const f=fixture({playlistOwner:foreign});await reject(()=>f.api.updatePlaylist(pid,{title:"new"},confirm("p")),"YOUTUBE_STUDIO_PLAYLIST_NOT_OWNED");equal(f.writes().length,0)}],
["playlist create explicit visibility",async()=>{const f=fixture();await reject(()=>f.api.createPlaylist({title:"new"},{confirmed:true}),"YOUTUBE_STUDIO_INVALID_PATCH");equal(f.writes().length,0);await f.api.createPlaylist({title:"new",privacyStatus:"private"},{confirmed:true});equal(f.writes()[0].body.status.privacyStatus,"private")}],
["playlist add only owned video",async()=>{const f=fixture({videoOwner:foreign});await reject(()=>f.api.addPlaylistVideo(pid,vid,confirm("p")),"YOUTUBE_STUDIO_VIDEO_NOT_OWNED");equal(f.writes().length,0)}],
["playlist add confirmed target",async()=>{const f=fixture();await f.api.addPlaylistVideo(pid,vid,confirm("p"));equal(f.writes()[0].body.snippet,{playlistId:pid,resourceId:{kind:"youtube#video",videoId:vid}})}],
["read only playlist item filter",async()=>{const f=fixture({scope:[R]});const p=await f.api.listPlaylistItems(pid);equal(p.items.map(x=>x.id),["one"]);await reject(()=>f.api.createPlaylist({title:"new",privacyStatus:"private"},{confirmed:true}),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");equal(f.writes().length,0)}],
["channel sections filtered",async()=>{const f=fixture();equal((await f.api.listChannelSections()).items.map(x=>x.id),["s1"])}],
["stale playlist rejects",async()=>{const f=fixture();await reject(()=>f.api.updatePlaylist(pid,{title:"new"},confirm("stale")),"YOUTUBE_STUDIO_STALE_RESOURCE");equal(f.writes().length,0)}],
["access revocation blocks playlist write",async()=>{const f=fixture({denyAfterAudit:true});await reject(()=>f.api.createPlaylist({title:"new",privacyStatus:"private"},{confirmed:true}),"ACCESS_CHANGED");equal(f.writes().length,0)}],
["ambiguous playlist create does not retry",async()=>{const f=fixture({writeStatus:503});await reject(()=>f.api.createPlaylist({title:"new",privacyStatus:"private"},{confirmed:true}),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");equal(f.writes().length,1)}]
];
}
for(const [name,run] of expandedCases(createYoutubeStudioClient))test(name,run);
