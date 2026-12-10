import test from "node:test";
import { createYoutubeStudioClient } from "../src/core/youtube-studio.mjs";
function studioContractCases(createClient){
  const read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl";
  const channelId="UC"+"A".repeat(22),otherId="UC"+"B".repeat(22),videoId="Abcdefghijk",otherVideoId="Zbcdefghijk";
  const channel={id:channelId,etag:"channel-v1",snippet:{title:"Example",defaultLanguage:"hu"},brandingSettings:{channel:{title:"read-only title",description:"old description",keywords:"gaming",country:"HU",defaultLanguage:"hu",unsubscribedTrailer:videoId,trackingAnalyticsAccountId:"UA-test"}},contentDetails:{relatedPlaylists:{uploads:"UU"+"A".repeat(22)}}};
  const video={id:videoId,etag:"video-v1",snippet:{channelId,title:"old title",description:"keep description",tags:["a","b"],categoryId:"20",defaultLanguage:"hu",defaultAudioLanguage:"hu",thumbnails:{default:{url:"example"}}},status:{privacyStatus:"public"}};
  const assert=(cond,message)=>{if(!cond)throw new Error(message)};
  const equal=(a,b,message)=>assert(JSON.stringify(a)===JSON.stringify(b),message);
  const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}assert(actual===code,`expected ${code}, got ${actual}`)};
  function fixture({scopes=[read,write],owner=channelId,actualChannel=channelId,writeStatus=200,denyAudit=false,denyAfterAudit=false,extraVideo=false}={}){
    const calls=[],audits=[];let denied=false;
    const client=createClient({accessToken:"fixture-only-token",channelId,scopes,checkAccess:async()=>{if(denied)throw Error("ACCESS_CHANGED")},beforeWrite:async intent=>{audits.push(intent);if(denyAudit)throw Error("AUDIT_UNAVAILABLE");if(denyAfterAudit)denied=true},fetchImpl:async(url,init)=>{
      const resource=url.split("/").pop().split("?")[0],method=init.method;
      const body=init.body?JSON.parse(init.body):null;
      calls.push({resource,method,body,url,headers:init.headers});
      let data;
      if(method==="PUT"){if(writeStatus!==200)return {ok:false,status:writeStatus,json:async()=>({private:"do not expose"})};data=resource==="channels"?{...channel,...body}:{...video,...body,snippet:{...body.snippet,channelId}}}
      else if(resource==="channels")data={items:[{...channel,id:actualChannel}]};
      else if(resource==="playlistItems")data={items:[{contentDetails:{videoId}},{contentDetails:{videoId:otherVideoId}}],nextPageToken:"cursor"};
      else if(resource==="videos")data={items:[{...video,snippet:{...video.snippet,channelId:owner}},...(extraVideo?[{...video,id:otherVideoId,snippet:{...video.snippet,channelId:otherId}}]:[])]};
      else throw Error("unexpected resource");
      return {ok:true,status:200,json:async()=>data};
    }});
    return {client,calls,audits,writes:()=>calls.filter(x=>x.method==="PUT")};
  }
  return [
    ["owned channel and uploads page",async()=>{const f=fixture({extraVideo:true});equal((await f.client.readChannel()).id,channelId,"channel");const p=await f.client.listVideos();equal(p.items.map(x=>x.id),[videoId],"only owned items");equal(p.nextPageToken,"cursor","cursor");equal(f.writes().length,0,"no writes")}],
    ["video metadata preserves untouched fields and excludes read-only fields",async()=>{const f=fixture();await f.client.updateVideoMetadata(videoId,{title:"new title"},{confirmed:true,expectedEtag:"video-v1"});const w=f.writes()[0];equal(w.body,{id:videoId,snippet:{title:"new title",description:"keep description",tags:["a","b"],categoryId:"20",defaultLanguage:"hu",defaultAudioLanguage:"hu"}},"full writable snippet");equal(f.audits[0].fields,["title"],"audit fields");equal(w.headers["if-match"],"video-v1","etag")}],
    ["branding preserves keywords, country, language and trailer",async()=>{const f=fixture();await f.client.updateChannelBranding({description:"new description"},{confirmed:true,expectedEtag:"channel-v1"});const c=f.writes()[0].body.brandingSettings.channel;equal(c.description,"new description","description");equal(c.keywords,"gaming","keywords");equal(c.country,"HU","country");equal(c.defaultLanguage,"hu","language");equal(c.unsubscribedTrailer,videoId,"trailer");equal(c.trackingAnalyticsAccountId,"UA-test","analytics");assert(!("title" in c),"title not writable")}],
    ["read-only scope denies write before provider call",async()=>{const f=fixture({scopes:[read]});await rejects(()=>f.client.updateVideoMetadata(videoId,{title:"new"},{confirmed:true,expectedEtag:"video-v1"}),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");equal(f.calls.length,0,"no calls")}],
    ["explicit confirmation required",async()=>{const f=fixture();await rejects(()=>f.client.updateVideoMetadata(videoId,{title:"new"},{confirmed:false,expectedEtag:"video-v1"}),"YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");equal(f.calls.length,0,"no calls")}],
    ["stale video rejected before audit or write",async()=>{const f=fixture();await rejects(()=>f.client.updateVideoMetadata(videoId,{title:"new"},{confirmed:true,expectedEtag:"stale"}),"YOUTUBE_STUDIO_STALE_RESOURCE");equal(f.writes().length,0,"no write");equal(f.audits.length,0,"no audit")}],
    ["foreign video rejected",async()=>{const f=fixture({owner:otherId});await rejects(()=>f.client.updateVideoMetadata(videoId,{title:"new"},{confirmed:true,expectedEtag:"video-v1"}),"YOUTUBE_STUDIO_VIDEO_NOT_OWNED");equal(f.writes().length,0,"no write")}],
    ["changed channel identity rejected",async()=>{const f=fixture({actualChannel:otherId});await rejects(()=>f.client.updateChannelBranding({description:"new"},{confirmed:true,expectedEtag:"channel-v1"}),"YOUTUBE_STUDIO_CHANNEL_MISMATCH");equal(f.writes().length,0,"no write")}],
    ["unsupported fields denied",async()=>{const f=fixture();await rejects(()=>f.client.updateChannelBranding({title:"new"},{confirmed:true,expectedEtag:"channel-v1"}),"YOUTUBE_STUDIO_INVALID_PATCH");await rejects(()=>f.client.updateVideoMetadata(videoId,{privacyStatus:"public"},{confirmed:true,expectedEtag:"video-v1"}),"YOUTUBE_STUDIO_INVALID_PATCH");equal(f.calls.length,0,"no calls")}],
    ["audit failure blocks mutation",async()=>{const f=fixture({denyAudit:true});await rejects(()=>f.client.updateVideoMetadata(videoId,{title:"new"},{confirmed:true,expectedEtag:"video-v1"}),"AUDIT_UNAVAILABLE");equal(f.writes().length,0,"no write")}],
    ["revoked access after audit blocks mutation",async()=>{const f=fixture({denyAfterAudit:true});await rejects(()=>f.client.updateVideoMetadata(videoId,{title:"new"},{confirmed:true,expectedEtag:"video-v1"}),"ACCESS_CHANGED");equal(f.writes().length,0,"no write")}],
    ["upstream ambiguous failure not retried",async()=>{const f=fixture({writeStatus:503});await rejects(()=>f.client.updateVideoMetadata(videoId,{title:"new"},{confirmed:true,expectedEtag:"video-v1"}),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");equal(f.writes().length,1,"no retry")}],
  ];
}
for (const [name, run] of studioContractCases(createYoutubeStudioClient)) test(name, run);
