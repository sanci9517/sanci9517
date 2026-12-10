/** Server-side YouTube Studio provider adapter. Not a public route.
 * Callers must supply tenant/session/credential fences and an audit callback.
 * No write is retried; a failed/ambiguous provider response must be reconciled by reading.
 * ETag pre-read is a stale-page guard, not a guarantee of upstream atomic compare-and-swap.
 */
export function createYoutubeStudioClient({accessToken, channelId, scopes, fetchImpl, checkAccess, beforeWrite}) {
  const READ="https://www.googleapis.com/auth/youtube.readonly", WRITE="https://www.googleapis.com/auth/youtube.force-ssl";
  const fail=code=>{throw new Error(code);};
  if(typeof accessToken!=="string"||!accessToken||!/^UC[A-Za-z0-9_-]{22}$/.test(channelId)||!Array.isArray(scopes)||!scopes.includes(READ)||typeof fetchImpl!=="function"||typeof checkAccess!=="function"||typeof beforeWrite!=="function") fail("YOUTUBE_STUDIO_INVALID_CONTEXT");
  const validVideo=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{11}$/.test(id);
  const object=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>own(obj,k)&&obj[k]!==undefined&&obj[k]!==null).map(k=>[k,obj[k]]));
  const requireWrite=()=>{if(!scopes.includes(WRITE))fail("YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");};
  const text=(v,max,allowEmpty=true)=>typeof v==="string"&&Array.from(v).length<=max&&(allowEmpty||v.trim().length>0)&&!/[<>]/.test(v);
  const language=v=>typeof v==="string"&&/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(v);
  const validatorsVideo={
    title:v=>text(v,100,false),
    description:v=>text(v,5000)&&new TextEncoder().encode(v).length<=5000,
    tags:v=>Array.isArray(v)&&v.length<=100&&v.every(t=>text(t,500,false))&&v.map(t=>t.includes(" ")?`"${t}"`:t).join(",").length<=500,
    categoryId:v=>typeof v==="string"&&/^\d{1,5}$/.test(v),
    defaultLanguage:language,
    defaultAudioLanguage:language
  };
  const validatorsChannel={
    description:v=>text(v,1000),
    keywords:v=>text(v,500),
    country:v=>typeof v==="string"&&/^[A-Z]{2}$/.test(v),
    defaultLanguage:language,
    unsubscribedTrailer:v=>v===""||validVideo(v)
  };
  function validatePatch(patch,validators){
    if(!object(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!own(validators,k)||!validators[k](patch[k])))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    return Object.fromEntries(Object.keys(patch).map(k=>[k,patch[k]]));
  }
  async function request(resource,params,method="GET",body,headers={}){
    await checkAccess();
    const query=Object.entries(params).map(([k,v])=>`${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
    const url=`https://www.googleapis.com/youtube/v3/${resource}?${query}`;
    let response;
    try{response=await fetchImpl(url,{method,headers:{authorization:`Bearer ${accessToken}`,...(body===undefined?{}:{"content-type":"application/json"}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"error",signal:AbortSignal.timeout(10000)});}
    catch{fail(method==="GET"?"YOUTUBE_STUDIO_READ_UNAVAILABLE":"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    if(!response.ok){
      if(method!=="GET"&&response.status>=500)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
      if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
      if(response.status===403)fail("YOUTUBE_STUDIO_PROVIDER_FORBIDDEN");
      if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
      if(response.status===412)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
      fail("YOUTUBE_STUDIO_PROVIDER_REJECTED");
    }
    let data;
    try{data=await response.json();}catch{fail(method==="GET"?"YOUTUBE_STUDIO_READ_UNAVAILABLE":"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    await checkAccess();
    if(!object(data))fail(method==="GET"?"YOUTUBE_STUDIO_READ_UNAVAILABLE":"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return data;
  }
  async function readChannel(){
    const data=await request("channels",{part:"snippet,brandingSettings,contentDetails,statistics",mine:"true",maxResults:"50"});
    if(!Array.isArray(data.items)||data.items.length!==1||data.items[0]?.id!==channelId)fail("YOUTUBE_STUDIO_CHANNEL_MISMATCH");
    return data.items[0];
  }
  async function readOwnedVideo(id){
    if(!validVideo(id))fail("YOUTUBE_STUDIO_INVALID_VIDEO_ID");
    const data=await request("videos",{part:"snippet,status,statistics,contentDetails",id});
    if(!Array.isArray(data.items)||data.items.length!==1||data.items[0]?.id!==id||data.items[0]?.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_VIDEO_NOT_OWNED");
    return data.items[0];
  }
  async function listVideos(pageToken){
    if(pageToken!==undefined&&(typeof pageToken!=="string"||!pageToken||pageToken.length>512||/[\u0000-\u001f]/.test(pageToken)))fail("YOUTUBE_STUDIO_INVALID_CURSOR");
    const channel=await readChannel();
    const uploads=channel.contentDetails?.relatedPlaylists?.uploads;
    if(typeof uploads!=="string"||!/^UU[A-Za-z0-9_-]{22}$/.test(uploads))fail("YOUTUBE_STUDIO_UPLOADS_UNAVAILABLE");
    const data=await request("playlistItems",{part:"contentDetails",playlistId:uploads,maxResults:"50",...(pageToken?{pageToken}:{})});
    if(!Array.isArray(data.items))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    const ids=[...new Set(data.items.map(x=>x?.contentDetails?.videoId).filter(validVideo))];
    if(!ids.length)return {items:[],nextPageToken:typeof data.nextPageToken==="string"?data.nextPageToken:null};
    const videos=await request("videos",{part:"snippet,status,statistics,contentDetails",id:ids.join(",")});
    if(!Array.isArray(videos.items))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    const byId=new Map(videos.items.filter(v=>ids.includes(v?.id)&&v?.snippet?.channelId===channelId).map(v=>[v.id,v]));
    return {items:ids.flatMap(id=>byId.has(id)?[byId.get(id)]:[]),nextPageToken:typeof data.nextPageToken==="string"?data.nextPageToken:null};
  }
  async function updateVideoMetadata(id,patch,{confirmed,expectedEtag}={}){
    requireWrite();
    if(confirmed!==true||typeof expectedEtag!=="string"||!expectedEtag||expectedEtag.length>512)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    const changes=validatePatch(patch,validatorsVideo);
    await readChannel();
    const current=await readOwnedVideo(id);
    if(current.etag!==expectedEtag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const snippet={...pick(current.snippet,Object.keys(validatorsVideo)),...changes};
    if(!validatorsVideo.title(snippet.title)||!validatorsVideo.categoryId(snippet.categoryId))fail("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
    await beforeWrite({operation:"video.metadata.update",channelId,videoId:id,fields:Object.keys(changes)});
    const result=await request("videos",{part:"snippet"},"PUT",{id,snippet},{"if-match":expectedEtag});
    if(result.id!==id||result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function updateChannelBranding(patch,{confirmed,expectedEtag}={}){
    requireWrite();
    if(confirmed!==true||typeof expectedEtag!=="string"||!expectedEtag||expectedEtag.length>512)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    const changes=validatePatch(patch,validatorsChannel);
    const current=await readChannel();
    if(current.etag!==expectedEtag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const existing=current.brandingSettings?.channel;
    if(!object(existing))fail("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
    if(changes.unsubscribedTrailer){
      const trailer=await readOwnedVideo(changes.unsubscribedTrailer);
      if(!["public","unlisted"].includes(trailer.status?.privacyStatus))fail("YOUTUBE_STUDIO_TRAILER_NOT_VISIBLE");
    }
    const channel={...pick(existing,[...Object.keys(validatorsChannel),"trackingAnalyticsAccountId"]),...changes};
    if(!channel.defaultLanguage)channel.defaultLanguage=current.snippet?.defaultLanguage||"en";
    await beforeWrite({operation:"channel.branding.update",channelId,fields:Object.keys(changes)});
    const result=await request("channels",{part:"brandingSettings"},"PUT",{id:channelId,brandingSettings:{channel}},{"if-match":expectedEtag});
    if(result.id!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  return Object.freeze({readChannel,listVideos,readOwnedVideo,updateVideoMetadata,updateChannelBranding});
}
