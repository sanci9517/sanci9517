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
    if(method!=="GET"&&response.status===204){await checkAccess();return {accepted:true};}
    let data;
    try{data=await response.json();}catch{fail(method==="GET"?"YOUTUBE_STUDIO_READ_UNAVAILABLE":"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    await checkAccess();
    if(!object(data))fail(method==="GET"?"YOUTUBE_STUDIO_READ_UNAVAILABLE":"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return data;
  }
  async function readChannel(){
    const data=await request("channels",{part:"snippet,brandingSettings,contentDetails,statistics,localizations",mine:"true",maxResults:"50"});
    if(!Array.isArray(data.items)||data.items.length!==1||data.items[0]?.id!==channelId)fail("YOUTUBE_STUDIO_CHANNEL_MISMATCH");
    return data.items[0];
  }
  async function readOwnedVideo(id){
    if(!validVideo(id))fail("YOUTUBE_STUDIO_INVALID_VIDEO_ID");
    const data=await request("videos",{part:"snippet,status,statistics,contentDetails,localizations",id});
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
  const privacy=v=>["private","unlisted","public"].includes(v);
  const bool=v=>typeof v==="boolean";
  const validPlaylist=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{10,128}$/.test(id);
  const cursor=value=>{
    if(value!==undefined&&(typeof value!=="string"||!value||value.length>512||/[\u0000-\u001f]/.test(value)))fail("YOUTUBE_STUDIO_INVALID_CURSOR");
    return value?{pageToken:value}:{};
  };
  const confirmation=value=>{
    requireWrite();
    if(value?.confirmed!==true||typeof value.expectedEtag!=="string"||!value.expectedEtag||value.expectedEtag.length>512)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    return value.expectedEtag;
  };
  const page=data=>{
    if(!Array.isArray(data.items))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    return {items:data.items,nextPageToken:typeof data.nextPageToken==="string"?data.nextPageToken:null};
  };
  async function updateVideoStatus(id,patch,confirm){
    const etag=confirmation(confirm);
    const changes=validatePatch(patch,{privacyStatus:privacy,embeddable:bool,publicStatsViewable:bool,license:v=>["youtube","creativeCommon"].includes(v),selfDeclaredMadeForKids:bool,containsSyntheticMedia:bool,publishAt:v=>v===null||typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))&&Date.parse(v)>Date.now()+60000});
    await readChannel();const current=await readOwnedVideo(id);
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const old=current.status;
    if(!object(old)||!privacy(old.privacyStatus)||!bool(old.embeddable)||!bool(old.publicStatsViewable)||!["youtube","creativeCommon"].includes(old.license))fail("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
    const status={...pick(old,["privacyStatus","embeddable","publicStatsViewable","license","selfDeclaredMadeForKids","containsSyntheticMedia","publishAt"]),...changes};
    if(status.publishAt&&status.privacyStatus!=="private")fail("YOUTUBE_STUDIO_SCHEDULE_CONFLICT");
    if(own(changes,"publishAt")&&changes.publishAt!==null&&(changes.privacyStatus!=="private"||old.privacyStatus!=="private"))fail("YOUTUBE_STUDIO_SCHEDULE_CONFLICT");
    if(status.publishAt===null)delete status.publishAt;
    await beforeWrite({operation:"video.status.update",channelId,videoId:id,fields:Object.keys(changes)});
    const result=await request("videos",{part:"status"},"PUT",{id,status},{"if-match":etag});
    if(result.id!==id||!object(result.status))fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function listPlaylists(pageToken){
    const token=cursor(pageToken);await readChannel();
    const data=page(await request("playlists",{part:"snippet,status,contentDetails",mine:"true",maxResults:"50",...token}));
    return {...data,items:data.items.filter(p=>validPlaylist(p?.id)&&p?.snippet?.channelId===channelId)};
  }
  async function readOwnedPlaylist(id){
    if(!validPlaylist(id))fail("YOUTUBE_STUDIO_INVALID_PLAYLIST_ID");
    const data=await request("playlists",{part:"snippet,status,contentDetails,localizations",id});
    if(!Array.isArray(data.items)||data.items.length!==1||data.items[0]?.id!==id||data.items[0]?.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_PLAYLIST_NOT_OWNED");
    return data.items[0];
  }
  async function listPlaylistItems(id,pageToken){
    const token=cursor(pageToken);await readChannel();await readOwnedPlaylist(id);
    const data=page(await request("playlistItems",{part:"snippet,contentDetails,status",playlistId:id,maxResults:"50",...token}));
    return {...data,items:data.items.filter(p=>p?.snippet?.playlistId===id)};
  }
  async function updatePlaylist(id,patch,confirm){
    const etag=confirmation(confirm),changes=validatePatch(patch,{title:v=>text(v,150,false),description:v=>text(v,5000),defaultLanguage:language,privacyStatus:privacy});
    await readChannel();const current=await readOwnedPlaylist(id);
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const parts=[],body={id};
    if(["title","description","defaultLanguage"].some(k=>own(changes,k))){
      const snippet={...pick(current.snippet,["title","description","defaultLanguage"]),...pick(changes,["title","description","defaultLanguage"])};
      if(!text(snippet.title,150,false))fail("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
      parts.push("snippet");body.snippet=snippet;
    }
    if(own(changes,"privacyStatus")){
      if(!object(current.status)||!privacy(current.status.privacyStatus))fail("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
      parts.push("status");body.status={...pick(current.status,["privacyStatus","podcastStatus"]),privacyStatus:changes.privacyStatus};
    }
    await beforeWrite({operation:"playlist.update",channelId,playlistId:id,fields:Object.keys(changes)});
    const result=await request("playlists",{part:parts.join(",")},"PUT",body,{"if-match":etag});
    if(result.id!==id||body.snippet&&result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function createPlaylist(patch,confirm){
    requireWrite();if(confirm?.confirmed!==true)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    const changes=validatePatch(patch,{title:v=>text(v,150,false),description:v=>text(v,5000),defaultLanguage:language,privacyStatus:privacy});
    if(!own(changes,"title")||!own(changes,"privacyStatus"))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await readChannel();
    await beforeWrite({operation:"playlist.create",channelId,fields:Object.keys(changes)});
    const result=await request("playlists",{part:"snippet,status"},"POST",{snippet:pick(changes,["title","description","defaultLanguage"]),status:{privacyStatus:changes.privacyStatus}});
    if(!validPlaylist(result.id)||result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function addPlaylistVideo(id,videoId,confirm){
    const etag=confirmation(confirm);await readChannel();const current=await readOwnedPlaylist(id);
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    await readOwnedVideo(videoId);
    await beforeWrite({operation:"playlist.video.add",channelId,playlistId:id,videoId,fields:["playlistId"]});
    const result=await request("playlistItems",{part:"snippet"},"POST",{snippet:{playlistId:id,resourceId:{kind:"youtube#video",videoId}}});
    if(!result.id||result.snippet?.playlistId!==id||result.snippet?.resourceId?.videoId!==videoId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function listChannelSections(){
    await readChannel();
    const data=page(await request("channelSections",{part:"snippet,contentDetails",mine:"true"}));
    return {items:data.items.filter(p=>p?.snippet?.channelId===channelId)};
  }

  const sectionTypes=["recentUploads","popularUploads","singlePlaylist","multiplePlaylists"];
  const validResourceId=id=>typeof id==="string"&&/^[A-Za-z0-9_.-]{1,256}$/.test(id);
  const position=v=>Number.isSafeInteger(v)&&v>=0&&v<=5000;
  async function sectionBody(patch,current){
    const changes=validatePatch(patch,{type:v=>sectionTypes.includes(v),title:v=>text(v,100),position,playlists:v=>Array.isArray(v)&&v.length<=50&&v.every(validPlaylist)&&new Set(v).size===v.length});
    const type=changes.type??current?.snippet?.type,pos=changes.position??current?.snippet?.position,title=changes.title??current?.snippet?.title??"",playlists=changes.playlists??current?.contentDetails?.playlists??[];
    if(!sectionTypes.includes(type)||!position(pos)||pos>12)fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const snippet={type,position:pos},body={snippet};
    if(type==="multiplePlaylists"){if(!text(title,100,false))fail("YOUTUBE_STUDIO_INVALID_PATCH");snippet.title=title;}
    else if(own(changes,"title"))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    if(["singlePlaylist","multiplePlaylists"].includes(type)){
      if(!Array.isArray(playlists)||!playlists.length||playlists.length>50||!playlists.every(validPlaylist)||new Set(playlists).size!==playlists.length||type==="singlePlaylist"&&playlists.length!==1)fail("YOUTUBE_STUDIO_INVALID_PATCH");
      for(const id of playlists){const p=await readOwnedPlaylist(id);if(p.status?.privacyStatus!=="public")fail("YOUTUBE_STUDIO_SECTION_PLAYLIST_NOT_PUBLIC");}
      body.contentDetails={playlists};
    }else if(own(changes,"playlists"))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    return {body,fields:Object.keys(changes)};
  }
  async function ownedSection(id){
    if(!validResourceId(id))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const {items}=await listChannelSections(),found=items.filter(s=>s.id===id);
    if(found.length!==1)fail("YOUTUBE_STUDIO_SECTION_NOT_OWNED");
    return found[0];
  }
  async function createChannelSection(patch,confirm){
    requireWrite();if(confirm?.confirmed!==true)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    await readChannel();const {body,fields}=await sectionBody(patch);
    await beforeWrite({operation:"channel.section.create",channelId,fields});
    const result=await request("channelSections",{part:body.contentDetails?"snippet,contentDetails":"snippet"},"POST",body);
    if(!validResourceId(result.id)||result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function updateChannelSection(id,patch,confirm){
    const etag=confirmation(confirm),current=await ownedSection(id);
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    if(!sectionTypes.includes(current.snippet?.type)||own(patch??{},"type")&&patch.type!==current.snippet.type)fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const {body,fields}=await sectionBody(patch,current);
    await beforeWrite({operation:"channel.section.update",channelId,sectionId:id,fields});
    const result=await request("channelSections",{part:body.contentDetails?"snippet,contentDetails":"snippet"},"PUT",{id,...body},{"if-match":etag});
    if(result.id!==id||result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function deleteChannelSection(id,confirm){
    const etag=confirmation(confirm),current=await ownedSection(id);
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    await beforeWrite({operation:"channel.section.delete",channelId,sectionId:id,fields:["section"]});
    const result=await request("channelSections",{id},"DELETE",undefined,{"if-match":etag});
    if(result.accepted!==true)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {id,accepted:true};
  }
  async function changePlaylistItem(playlistId,itemId,patch,confirm,remove=false){
    const etag=confirmation(confirm);
    if(!validResourceId(itemId))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await readChannel();const playlist=await readOwnedPlaylist(playlistId);
    const {items}=await request("playlistItems",{part:"snippet,contentDetails",id:itemId});
    if(!Array.isArray(items)||items.length!==1||items[0]?.id!==itemId||items[0]?.snippet?.playlistId!==playlistId)fail("YOUTUBE_STUDIO_PLAYLIST_ITEM_NOT_OWNED");
    const item=items[0];if(item.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    if(remove){
      await beforeWrite({operation:"playlist.item.remove",channelId,playlistId,itemId,fields:["membership"]});
      const result=await request("playlistItems",{id:itemId},"DELETE",undefined,{"if-match":etag});
      if(result.accepted!==true)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
      return {id:itemId,accepted:true};
    }
    const changes=validatePatch(patch,{position}),count=playlist.contentDetails?.itemCount;
    if(!Number.isSafeInteger(count)||changes.position>=count||item.snippet?.resourceId?.kind!=="youtube#video"||!validVideo(item.snippet.resourceId.videoId))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await beforeWrite({operation:"playlist.item.move",channelId,playlistId,itemId,fields:["position"]});
    const result=await request("playlistItems",{part:"snippet"},"PUT",{id:itemId,snippet:{playlistId,resourceId:{kind:"youtube#video",videoId:item.snippet.resourceId.videoId},position:changes.position}},{"if-match":etag});
    if(result.id!==itemId||result.snippet?.playlistId!==playlistId||result.snippet?.position!==changes.position)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }


  function ownedVideoThread(thread){
    return validResourceId(thread?.id)&&thread?.snippet?.channelId===channelId&&validVideo(thread.snippet?.videoId)&&validResourceId(thread.snippet?.topLevelComment?.id)&&thread.snippet.topLevelComment.snippet?.videoId===thread.snippet.videoId;
  }
  async function listCommentThreads(status="published",pageToken,videoId){
    if(!["published","heldForReview"].includes(status))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const token=cursor(pageToken);await readChannel();
    if(videoId!==undefined)await readOwnedVideo(videoId);
    const data=page(await request("commentThreads",{part:"snippet",...(videoId?{videoId}:{allThreadsRelatedToChannelId:channelId}),moderationStatus:status,textFormat:"plainText",order:"time",maxResults:"25",...token}));
    return {...data,items:data.items.filter(t=>ownedVideoThread(t)&&(!videoId||t.snippet.videoId===videoId))};
  }
  async function readOwnedThread(id){
    if(!validResourceId(id))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await readChannel();const data=await request("commentThreads",{part:"snippet",id,textFormat:"plainText"});
    if(!Array.isArray(data.items)||data.items.length!==1||data.items[0]?.id!==id||!ownedVideoThread(data.items[0]))fail("YOUTUBE_STUDIO_COMMENT_NOT_OWNED");
    const thread=data.items[0];await readOwnedVideo(thread.snippet.videoId);return thread;
  }
  async function listCommentReplies(id,pageToken){
    const token=cursor(pageToken),thread=await readOwnedThread(id),parentId=thread.snippet.topLevelComment.id;
    const data=page(await request("comments",{part:"snippet",parentId,textFormat:"plainText",maxResults:"25",...token}));
    return {...data,items:data.items.filter(c=>validResourceId(c?.id)&&c?.snippet?.parentId===parentId&&c.snippet?.videoId===thread.snippet.videoId)};
  }
  async function changeCommentThread(id,patch,confirm){
    const etag=confirmation(confirm),changes=validatePatch(patch,{reply:v=>typeof v==="string"&&v.trim().length>0&&Array.from(v).length<=10000,moderationStatus:v=>["published","heldForReview","rejected"].includes(v)});
    if(Object.keys(changes).length!==1)fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const thread=await readOwnedThread(id);
    if(thread.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const parentId=thread.snippet.topLevelComment.id,videoId=thread.snippet.videoId;
    if(own(changes,"reply")){
      if(thread.snippet.canReply!==true)fail("YOUTUBE_STUDIO_COMMENT_REPLY_DISABLED");
      await beforeWrite({operation:"comment.reply",channelId,videoId,commentId:parentId,fields:["reply"]});
      const result=await request("comments",{part:"snippet"},"POST",{snippet:{parentId,textOriginal:changes.reply}});
      if(!validResourceId(result.id)||result.snippet?.parentId!==parentId||result.snippet?.authorChannelId?.value!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
      return result;
    }
    await beforeWrite({operation:"comment.moderate",channelId,videoId,commentId:parentId,fields:["moderationStatus"]});
    const result=await request("comments/setModerationStatus",{id:parentId,moderationStatus:changes.moderationStatus},"POST");
    if(result.accepted!==true)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {id:parentId,accepted:true};
  }
  async function changeLocalization(kind,id,patch,confirm){
    const etag=confirmation(confirm);
    const changes=validatePatch(patch,{language:v=>language(v)&&!["constructor","prototype","__proto__"].includes(v),translation:v=>v===null||object(v)&&Object.keys(v).length===2&&own(v,"title")&&own(v,"description")&&text(v.title,kind==="playlist"?150:100,false)&&text(v.description,kind==="channel"?1000:5000)&&new TextEncoder().encode(v.description).length<=5000});
    if(!own(changes,"language")||!own(changes,"translation")||!["channel","video","playlist"].includes(kind))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const channel=await readChannel();
    const current=kind==="channel"?channel:kind==="video"?await readOwnedVideo(id):await readOwnedPlaylist(id);
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const defaultLanguage=kind==="channel"?current.brandingSettings?.channel?.defaultLanguage??current.snippet?.defaultLanguage:current.snippet?.defaultLanguage;
    if(!language(defaultLanguage))fail("YOUTUBE_STUDIO_DEFAULT_LANGUAGE_REQUIRED");
    if(changes.language.toLowerCase()===defaultLanguage.toLowerCase())fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const old=current.localizations??{};
    if(!object(old)||Object.entries(old).some(([k,v])=>!language(k)||!object(v)||typeof v.title!=="string"||typeof v.description!=="string"))fail("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
    const previousKey=Object.keys(old).find(k=>k.toLowerCase()===changes.language.toLowerCase());
    const entries=Object.entries(old).filter(([k])=>k!==previousKey).map(([k,v])=>[k,{title:v.title,description:v.description}]);
    if(changes.translation!==null)entries.push([previousKey??changes.language,{title:changes.translation.title,description:changes.translation.description}]);
    else if(!previousKey)fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const localizations=Object.fromEntries(entries),body={id:current.id,localizations};
    let part="localizations";
    // Playlist localization requires snippet.defaultLanguage in the same update.
    if(kind==="playlist"){
      body.snippet=pick(current.snippet,["title","description","defaultLanguage"]);
      if(!text(body.snippet.title,150,false)||!language(body.snippet.defaultLanguage))fail("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
      part="snippet,localizations";
    }
    await beforeWrite({operation:kind+".localization.update",channelId,...(kind==="video"?{videoId:id}:kind==="playlist"?{playlistId:id}:{}),fields:["localizations",changes.language]});
    const result=await request(kind==="channel"?"channels":kind==="video"?"videos":"playlists",{part},"PUT",body,{"if-match":etag});
    if(result.id!==current.id)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function setWatermark(bytes,mime,timing,confirm){
    const etag=confirmation(confirm),dimensions=validateImage(bytes,mime,1024*1024);
    if(dimensions.width!==dimensions.height||dimensions.width<150||dimensions.width>1920)fail("YOUTUBE_STUDIO_WATERMARK_DIMENSIONS");
    if(!object(timing)||Object.keys(timing).some(k=>!["type","offsetMs","durationMs"].includes(k))||!["offsetFromStart","offsetFromEnd"].includes(timing.type)||!Number.isSafeInteger(timing.offsetMs)||timing.offsetMs<0||timing.offsetMs>86400000||timing.durationMs!==undefined&&(!Number.isSafeInteger(timing.durationMs)||timing.durationMs<1000||timing.durationMs>86400000)||timing.type==="offsetFromEnd"&&(timing.offsetMs<1000||timing.durationMs===undefined||timing.durationMs>timing.offsetMs))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const current=await readChannel();if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const metadata={timing:{type:timing.type,offsetMs:String(timing.offsetMs),...(timing.durationMs!==undefined?{durationMs:String(timing.durationMs)}:{})},targetChannelId:channelId};
    const boundary="youtube_"+crypto.randomUUID().replaceAll("-","");
    const encoder=new TextEncoder(),head=encoder.encode("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(metadata)+"\r\n--"+boundary+"\r\nContent-Type: "+mime+"\r\n\r\n"),tail=encoder.encode("\r\n--"+boundary+"--\r\n");
    const body=new Uint8Array(head.length+bytes.length+tail.length);body.set(head);body.set(bytes,head.length);body.set(tail,head.length+bytes.length);
    await beforeWrite({operation:"channel.watermark.set",channelId,fields:["watermark","timing"]});await checkAccess();
    let response;try{response=await fetchImpl("https://youtube.googleapis.com/upload/youtube/v3/watermarks/set?uploadType=multipart&channelId="+encodeURIComponent(channelId),{method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":"multipart/related; boundary="+boundary},body,redirect:"error",signal:AbortSignal.timeout(30000)});}catch{fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
    if(response.status===403)fail("YOUTUBE_STUDIO_PROVIDER_FORBIDDEN");
    if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
    if(response.status>=500||response.ok&&response.status!==204)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    if(!response.ok)fail("YOUTUBE_STUDIO_PROVIDER_REJECTED");
    await checkAccess();return {accepted:true,...dimensions};
  }
  async function unsetWatermark(confirm){
    const etag=confirmation(confirm),current=await readChannel();
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    await beforeWrite({operation:"channel.watermark.unset",channelId,fields:["watermark"]});
    const result=await request("watermarks/unset",{channelId},"POST");
    if(result.accepted!==true)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {accepted:true};
  }

  async function multipartResource(resource,params,method,metadata,bytes,mime){
    const boundary="youtube_"+crypto.randomUUID().replaceAll("-","");
    const encoder=new TextEncoder(),head=encoder.encode("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(metadata)+"\r\n--"+boundary+"\r\nContent-Type: "+mime+"\r\n\r\n"),tail=encoder.encode("\r\n--"+boundary+"--\r\n");
    const body=new Uint8Array(head.length+bytes.length+tail.length);body.set(head);body.set(bytes,head.length);body.set(tail,head.length+bytes.length);
    const query=Object.entries({...params,uploadType:"multipart"}).map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v)).join("&");
    await checkAccess();let response;
    try{response=await fetchImpl("https://youtube.googleapis.com/upload/youtube/v3/"+resource+"?"+query,{method,headers:{authorization:"Bearer "+accessToken,"content-type":"multipart/related; boundary="+boundary},body,redirect:"error",signal:AbortSignal.timeout(30000)});}catch{fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
    if(response.status===403)fail("YOUTUBE_STUDIO_PROVIDER_FORBIDDEN");
    if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
    if(response.status>=500)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    if(response.status===409||response.status===412)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    if(!response.ok)fail("YOUTUBE_STUDIO_PROVIDER_REJECTED");
    let result;try{result=await response.json();}catch{fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    await checkAccess();if(!object(result))fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");return result;
  }
  async function listPlaylistImages(id){
    await readChannel();await readOwnedPlaylist(id);
    const {items}=await request("playlistImages",{part:"snippet",playlistId:id});
    if(!Array.isArray(items))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    return {items:items.filter(i=>validResourceId(i?.id)&&i.snippet?.playlistId===id&&i.snippet?.type==="hero")};
  }
  async function setPlaylistImage(id,imageId,bytes,mime,confirm){
    const etag=confirmation(confirm),dimensions=validateImage(bytes,mime,2*1024*1024);
    if(Math.abs(dimensions.width/dimensions.height-1)>0.05)fail("YOUTUBE_STUDIO_PLAYLIST_IMAGE_DIMENSIONS");
    await readChannel();const playlist=await readOwnedPlaylist(id);if(playlist.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const {items}=await listPlaylistImages(id);
    if(imageId?items.length!==1||items[0].id!==imageId:items.length!==0)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    await beforeWrite({operation:imageId?"playlist.image.update":"playlist.image.insert",channelId,playlistId:id,...(imageId?{itemId:imageId}:{}),fields:["image"]});
    const result=await multipartResource("playlistImages",imageId?{}:{part:"snippet"},imageId?"PUT":"POST",imageId?{id:imageId}:{snippet:{playlistId:id,type:"hero"}},bytes,mime);
    if(!validResourceId(result.id)||imageId&&result.id!==imageId||result.snippet&&result.snippet.playlistId!==id)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {accepted:true,...dimensions};
  }
  async function removePlaylistImage(id,imageId,confirm){
    const etag=confirmation(confirm);await readChannel();const playlist=await readOwnedPlaylist(id);if(playlist.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const {items}=await listPlaylistImages(id);if(!validResourceId(imageId)||items.length!==1||items[0].id!==imageId)fail("YOUTUBE_STUDIO_PLAYLIST_IMAGE_NOT_OWNED");
    await beforeWrite({operation:"playlist.image.delete",channelId,playlistId:id,itemId:imageId,fields:["image"]});
    const result=await request("playlistImages",{id:imageId},"DELETE");if(result.accepted!==true)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");return {accepted:true};
  }
  async function listCaptions(videoId){
    requireWrite();await readChannel();await readOwnedVideo(videoId);
    const {items}=await request("captions",{part:"snippet",videoId});
    if(!Array.isArray(items))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    return {items:items.filter(x=>validResourceId(x?.id)&&x.snippet?.videoId===videoId)};
  }
  async function ownedCaption(videoId,captionId){
    if(!validResourceId(captionId))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const {items}=await listCaptions(videoId),found=items.filter(x=>x.id===captionId);
    if(found.length!==1)fail("YOUTUBE_STUDIO_CAPTION_NOT_OWNED");return found[0];
  }
  function validCaptionFile(bytes){
    if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>2*1024*1024)fail("YOUTUBE_STUDIO_CAPTION_FILE_INVALID");
    let contents;try{contents=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{fail("YOUTUBE_STUDIO_CAPTION_FILE_INVALID");}
    const vtt=/^\uFEFF?WEBVTT(?:[ \t]|\r?\n)/.test(contents)&&/\d{2}:\d{2}(?::\d{2})?\.\d{3}\s+-->\s+\d{2}:\d{2}(?::\d{2})?\.\d{3}/.test(contents);
    const srt=/(?:^|\r?\n)\d+\r?\n\d{2}:\d{2}:\d{2},\d{3}\s+-->\s+\d{2}:\d{2}:\d{2},\d{3}/.test(contents);
    if(contents.includes("\u0000")||!vtt&&!srt)fail("YOUTUBE_STUDIO_CAPTION_FILE_INVALID");
  }
  async function uploadCaption(videoId,captionId,bytes,options,confirm){
    const etag=confirmation(confirm);validCaptionFile(bytes);
    let meta,operation;
    if(captionId){
      const current=await ownedCaption(videoId,captionId);
      if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
      if(current.snippet?.trackKind!=="standard")fail("YOUTUBE_STUDIO_CAPTION_NOT_EDITABLE");
      if(!object(options)||Object.keys(options).length!==0)fail("YOUTUBE_STUDIO_INVALID_PATCH");
      meta={id:captionId};operation="caption.replace";
    }else{
      const changes=validatePatch(options,{language,name:v=>text(v,150)&&new TextEncoder().encode(v).length<=150,isDraft:bool});
      if(!["language","name","isDraft"].every(k=>own(changes,k)))fail("YOUTUBE_STUDIO_INVALID_PATCH");
      await readChannel();const video=await readOwnedVideo(videoId);if(video.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
      meta={snippet:{videoId,language:changes.language,name:changes.name,isDraft:changes.isDraft}};operation="caption.insert";
    }
    await beforeWrite({operation,channelId,videoId,...(captionId?{itemId:captionId}:{}),fields:["captionFile",...(!captionId?["language","name","isDraft"]:[])]});
    const result=await multipartResource("captions",captionId?{}:{part:"snippet"},captionId?"PUT":"POST",meta,bytes,"application/octet-stream");
    if(!validResourceId(result.id)||captionId&&result.id!==captionId||result.snippet&&result.snippet.videoId!==videoId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {accepted:true,id:result.id};
  }
  async function changeCaption(videoId,captionId,patch,confirm,remove=false){
    const etag=confirmation(confirm),caption=await ownedCaption(videoId,captionId);
    if(caption.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    if(caption.snippet?.trackKind!=="standard")fail("YOUTUBE_STUDIO_CAPTION_NOT_EDITABLE");
    const changes=remove?null:validatePatch(patch,{isDraft:bool});
    await beforeWrite({operation:remove?"caption.delete":"caption.status.update",channelId,videoId,itemId:captionId,fields:remove?["caption"]:["isDraft"]});
    const result=remove?await request("captions",{id:captionId},"DELETE"):await request("captions",{part:"snippet"},"PUT",{id:captionId,snippet:{isDraft:changes.isDraft}},{"if-match":etag});
    if(remove?result.accepted!==true:result.id!==captionId||result.snippet?.videoId!==videoId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {id:captionId,accepted:true};
  }
  async function downloadCaption(videoId,captionId,format){
    if(!["srt","vtt"].includes(format))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await ownedCaption(videoId,captionId);await checkAccess();
    let response;try{response=await fetchImpl("https://www.googleapis.com/youtube/v3/captions/"+encodeURIComponent(captionId)+"?tfmt="+format,{method:"GET",headers:{authorization:"Bearer "+accessToken},redirect:"error",signal:AbortSignal.timeout(15000)});}catch{fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");}
    if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
    if(response.status===403)fail("YOUTUBE_STUDIO_PROVIDER_FORBIDDEN");
    if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
    if(!response.ok||!response.body)fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    const reader=response.body.getReader(),chunks=[];let total=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>2*1024*1024){await reader.cancel();fail("YOUTUBE_STUDIO_CAPTION_FILE_INVALID");}chunks.push(value);}}finally{reader.releaseLock();}
    const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    validCaptionFile(bytes);await checkAccess();return {format,text:new TextDecoder("utf-8",{fatal:true}).decode(bytes)};
  }

  const ANALYTICS="https://www.googleapis.com/auth/yt-analytics.readonly";
  async function readAnalytics(days,report="daily"){
    if(!scopes.includes(ANALYTICS))fail("YOUTUBE_STUDIO_ANALYTICS_SCOPE_REQUIRED");
    if(![7,28,90].includes(days)||!["daily","videos","countries","traffic","devices","subscribed"].includes(report))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await readChannel();await checkAccess();
    const day=86400000,today=new Date();today.setUTCHours(0,0,0,0);
    const endDate=new Date(today.getTime()-day).toISOString().slice(0,10),startDate=new Date(today.getTime()-day*days).toISOString().slice(0,10);
    const definitions={daily:{dimension:"day",metrics:["views","estimatedMinutesWatched","averageViewDuration","subscribersGained","subscribersLost"],sort:"day",limit:days},videos:{dimension:"video",metrics:["views","estimatedMinutesWatched","averageViewDuration","subscribersGained"],sort:"-estimatedMinutesWatched",limit:10},countries:{dimension:"country",metrics:["views","estimatedMinutesWatched","averageViewDuration"],sort:"-estimatedMinutesWatched",limit:250},traffic:{dimension:"insightTrafficSourceType",metrics:["views","estimatedMinutesWatched"],sort:"-views",limit:100},devices:{dimension:"deviceType",metrics:["views","estimatedMinutesWatched"],sort:"-views",limit:30},subscribed:{dimension:"subscribedStatus",metrics:["views","estimatedMinutesWatched"],sort:"-views",limit:10}};
    const def=definitions[report],columns=[def.dimension,...def.metrics];
    const params={ids:"channel=="+channelId,startDate,endDate,metrics:def.metrics.join(","),dimensions:def.dimension,sort:def.sort,...(report==="videos"?{maxResults:"10"}:{})};
    const query=Object.entries(params).map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v)).join("&");
    let response;try{response=await fetchImpl("https://youtubeanalytics.googleapis.com/v2/reports?"+query,{method:"GET",headers:{authorization:"Bearer "+accessToken},redirect:"error",signal:AbortSignal.timeout(15000)});}catch{fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");}
    if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
    if(response.status===403)fail("YOUTUBE_STUDIO_ANALYTICS_UNAVAILABLE");
    if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
    if(!response.ok)fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    let result;try{result=await response.json();}catch{fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");}
    await checkAccess();
    if(!Array.isArray(result?.columnHeaders)||JSON.stringify(result.columnHeaders.map(h=>h.name))!==JSON.stringify(columns)||result.rows!==undefined&&(!Array.isArray(result.rows)||result.rows.length>def.limit))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    const rows=result.rows??[];
    const validDimension=v=>typeof v==="string"&&(report==="daily"?/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>=startDate&&v<=endDate:report==="videos"?validVideo(v):report==="countries"?/^[A-Z]{2}$/.test(v):/^[A-Z0-9_]{1,80}$/.test(v));
    if(rows.some(row=>!Array.isArray(row)||row.length!==columns.length||!validDimension(row[0])||row.slice(1).some(n=>typeof n!=="number"||!Number.isFinite(n)||n<0)))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
    const labels={};
    if(report==="videos"&&rows.length){
      const ids=[...new Set(rows.map(r=>r[0]))],videos=await request("videos",{part:"snippet",id:ids.join(",")});
      if(!Array.isArray(videos.items))fail("YOUTUBE_STUDIO_READ_UNAVAILABLE");
      for(const v of videos.items)if(ids.includes(v?.id)&&v.snippet?.channelId===channelId&&typeof v.snippet.title==="string")labels[v.id]=v.snippet.title;
    }
    return {startDate,endDate,columns,rows,report,labels};
  }
  async function listBroadcasts(pageToken){
    const token=cursor(pageToken);await readChannel();
    const data=page(await request("liveBroadcasts",{part:"snippet,status,contentDetails",mine:"true",broadcastType:"all",maxResults:"25",...token}));
    return {...data,items:data.items.filter(x=>validVideo(x?.id)&&x.snippet?.channelId===channelId)};
  }
  async function readOwnedBroadcast(id){
    if(!validVideo(id))fail("YOUTUBE_STUDIO_INVALID_VIDEO_ID");
    const {items}=await request("liveBroadcasts",{part:"snippet,status,contentDetails",id});
    if(!Array.isArray(items)||items.length!==1||items[0]?.id!==id||items[0]?.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_BROADCAST_NOT_OWNED");
    return items[0];
  }
  const futureTime=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))&&Date.parse(v)>Date.now()+60000;
  async function createBroadcast(patch,confirm){
    requireWrite();if(confirm?.confirmed!==true)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    const changes=validatePatch(patch,{title:v=>text(v,100,false),description:v=>text(v,5000)&&new TextEncoder().encode(v).length<=5000,scheduledStartTime:futureTime,privacyStatus:privacy,selfDeclaredMadeForKids:bool});
    if(!["title","scheduledStartTime","privacyStatus","selfDeclaredMadeForKids"].every(k=>own(changes,k)))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await readChannel();await beforeWrite({operation:"broadcast.schedule.create",channelId,fields:Object.keys(changes)});
    const result=await request("liveBroadcasts",{part:"snippet,status"},"POST",{snippet:pick(changes,["title","description","scheduledStartTime"]),status:pick(changes,["privacyStatus","selfDeclaredMadeForKids"])});
    if(!validVideo(result.id)||result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");return result;
  }
  async function updateBroadcast(id,patch,confirm){
    const etag=confirmation(confirm),changes=validatePatch(patch,{title:v=>text(v,100,false),description:v=>text(v,5000)&&new TextEncoder().encode(v).length<=5000,scheduledStartTime:futureTime});
    await readChannel();const current=await readOwnedBroadcast(id);
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    if(!["created","ready"].includes(current.status?.lifeCycleStatus)||!futureTime(current.snippet?.scheduledStartTime))fail("YOUTUBE_STUDIO_BROADCAST_NOT_EDITABLE");
    const snippet={...pick(current.snippet,["title","description","scheduledStartTime","scheduledEndTime"]),...changes};
    if(!text(snippet.title,100,false)||!futureTime(snippet.scheduledStartTime)||snippet.scheduledEndTime&&Date.parse(snippet.scheduledEndTime)<=Date.parse(snippet.scheduledStartTime))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await beforeWrite({operation:"broadcast.schedule.update",channelId,videoId:id,fields:Object.keys(changes)});
    const result=await request("liveBroadcasts",{part:"snippet"},"PUT",{id,snippet},{"if-match":etag});
    if(result.id!==id||result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");return result;
  }

  function streamSummary(stream){
    return {id:stream.id,etag:stream.etag,snippet:pick(stream.snippet||{},["title","description","channelId"]),cdn:pick(stream.cdn||{},["frameRate","resolution","ingestionType"]),status:{streamStatus:stream.status?.streamStatus,healthStatus:stream.status?.healthStatus?.status},contentDetails:{isReusable:stream.contentDetails?.isReusable}};
  }
  async function readOwnedStream(id,credentials=false){
    if(!validResourceId(id))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    const {items}=await request("liveStreams",{part:"snippet,cdn,status,contentDetails",id});
    if(!Array.isArray(items)||items.length!==1||items[0]?.id!==id||items[0]?.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_STREAM_NOT_OWNED");
    return credentials?items[0]:streamSummary(items[0]);
  }
  async function listStreams(pageToken){
    const token=cursor(pageToken);await readChannel();
    const data=page(await request("liveStreams",{part:"snippet,cdn,status,contentDetails",mine:"true",maxResults:"25",...token}));
    return {...data,items:data.items.filter(x=>validResourceId(x?.id)&&x.snippet?.channelId===channelId).map(streamSummary)};
  }
  async function createStream(patch,confirm){
    requireWrite();if(confirm?.confirmed!==true)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    const changes=validatePatch(patch,{title:v=>text(v,100,false),description:v=>text(v,5000),resolution:v=>["720p","1080p","1440p","2160p","variable"].includes(v),frameRate:v=>["30fps","60fps","variable"].includes(v)});
    if(!["title","resolution","frameRate"].every(k=>own(changes,k))||(changes.resolution==="variable")!==(changes.frameRate==="variable"))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await readChannel();await beforeWrite({operation:"stream.create",channelId,fields:Object.keys(changes)});
    const result=await request("liveStreams",{part:"snippet,cdn,contentDetails,status"},"POST",{snippet:pick(changes,["title","description"]),cdn:{ingestionType:"rtmp",resolution:changes.resolution,frameRate:changes.frameRate},contentDetails:{isReusable:true}});
    if(!validResourceId(result.id)||result.snippet?.channelId!==channelId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return streamSummary(result);
  }
  async function bindStream(videoId,patch,confirm){
    const etag=confirmation(confirm),changes=validatePatch(patch,{streamId:v=>v===null||validResourceId(v)});
    await readChannel();const broadcast=await readOwnedBroadcast(videoId);
    if(broadcast.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    if(!["created","ready"].includes(broadcast.status?.lifeCycleStatus)||!object(broadcast.contentDetails)||broadcast.contentDetails.enableAutoStart!==false)fail("YOUTUBE_STUDIO_BROADCAST_NOT_EDITABLE");
    if(changes.streamId){
      const stream=await readOwnedStream(changes.streamId);
      if(!["ready","inactive"].includes(stream.status.streamStatus))fail("YOUTUBE_STUDIO_STREAM_NOT_IDLE");
    }
    await beforeWrite({operation:changes.streamId?"broadcast.stream.bind":"broadcast.stream.unbind",channelId,videoId,...(changes.streamId?{itemId:changes.streamId}:{}),fields:["boundStreamId"]});
    const result=await request("liveBroadcasts/bind",{part:"snippet,status,contentDetails",id:videoId,...(changes.streamId?{streamId:changes.streamId}:{})},"POST",undefined,{"if-match":etag});
    if(result.id!==videoId||result.snippet?.channelId!==channelId||!object(result.contentDetails)||(result.contentDetails.boundStreamId||null)!==changes.streamId)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function transitionBroadcast(videoId,patch,confirm){
    const etag=confirmation(confirm),changes=validatePatch(patch,{target:v=>["testing","live","complete"].includes(v)});
    await readChannel();const broadcast=await readOwnedBroadcast(videoId);
    if(broadcast.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const state=broadcast.status?.lifeCycleStatus,target=changes.target,details=broadcast.contentDetails;
    if(target==="complete"){
      if(state!=="live")fail("YOUTUBE_STUDIO_INVALID_TRANSITION");
    }else{
      if(!object(details)||details.enableAutoStart!==false||!validResourceId(details.boundStreamId)||!object(details.monitorStream)||typeof details.monitorStream.enableMonitorStream!=="boolean")fail("YOUTUBE_STUDIO_INVALID_TRANSITION");
      if(target==="testing"?state!=="ready"||details.monitorStream.enableMonitorStream!==true:!(state==="testing"||state==="ready"&&details.monitorStream.enableMonitorStream===false))fail("YOUTUBE_STUDIO_INVALID_TRANSITION");
      const stream=await readOwnedStream(details.boundStreamId);
      if(stream.status.streamStatus!=="active"||stream.status.healthStatus==="bad")fail("YOUTUBE_STUDIO_STREAM_NOT_ACTIVE");
    }
    await beforeWrite({operation:"broadcast.transition."+target,channelId,videoId,fields:["lifeCycleStatus"]});
    const result=await request("liveBroadcasts/transition",{part:"snippet,status,contentDetails",id:videoId,broadcastStatus:target},"POST",undefined,{"if-match":etag});
    const allowed=target==="testing"?["testStarting","testing"]:target==="live"?["liveStarting","live"]:["complete"];
    if(result.id!==videoId||result.snippet?.channelId!==channelId||!allowed.includes(result.status?.lifeCycleStatus))fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function revealStreamSetup(streamId,confirm){
    const etag=confirmation(confirm);
    await readChannel();const stream=await readOwnedStream(streamId,true);
    if(stream.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    const info=stream.cdn?.ingestionInfo,key=info?.streamName,address=info?.rtmpsIngestionAddress;
    if(stream.cdn?.ingestionType!=="rtmp"||typeof key!=="string"||!key||key.length>512||/[\s\u0000-\u001f]/.test(key)||typeof address!=="string"||!/^rtmps:\/\/[a-z0-9.-]+\.youtube\.com(?::443)?\/live2\/?$/i.test(address))fail("YOUTUBE_STUDIO_STREAM_SETUP_UNAVAILABLE");
    await beforeWrite({operation:"stream.setup.reveal",channelId,itemId:streamId,fields:["obsSetup"]});
    await checkAccess();return {server:address,key};
  }

  const UPLOAD_MAX=16*1024*1024*1024,CHUNK=8*1024*1024,ALIGN=256*1024;
  const validUploadMime=v=>typeof v==="string"&&(/^video\/[a-z0-9.+-]{1,60}$/.test(v)||v==="application/octet-stream");
  const validUploadSize=v=>Number.isSafeInteger(v)&&v>0&&v<=UPLOAD_MAX;
  function validUploadUrl(v){
    if(typeof v!=="string"||v.length>2048||!/^https:\/\/(?:www\.googleapis\.com|youtube\.googleapis\.com)\/upload\/youtube\/v3\/videos\?[A-Za-z0-9_.~%=&,\-]+$/.test(v))return false;
    const ids=v.slice(v.indexOf("?")+1).split("&").filter(x=>x.startsWith("upload_id="));
    return ids.length===1&&/^upload_id=[A-Za-z0-9_.~%\-]+$/.test(ids[0]);
  }
  async function beginVideoUpload(patch,confirm){
    requireWrite();if(confirm?.confirmed!==true)fail("YOUTUBE_STUDIO_CONFIRMATION_REQUIRED");
    const changes=validatePatch(patch,{...validatorsVideo,total:validUploadSize,mime:validUploadMime,selfDeclaredMadeForKids:bool});
    if(!["title","categoryId","total","mime","selfDeclaredMadeForKids"].every(k=>own(changes,k)))fail("YOUTUBE_STUDIO_INVALID_PATCH");
    await readChannel();await beforeWrite({operation:"video.upload.begin",channelId,fields:Object.keys(changes)});await checkAccess();
    const meta={snippet:pick(changes,Object.keys(validatorsVideo)),status:{privacyStatus:"private",selfDeclaredMadeForKids:changes.selfDeclaredMadeForKids}};
    let response;try{response=await fetchImpl("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet%2Cstatus&notifySubscribers=false",{method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":"application/json; charset=UTF-8","x-upload-content-length":String(changes.total),"x-upload-content-type":changes.mime},body:JSON.stringify(meta),redirect:"manual",signal:AbortSignal.timeout(15000)});}catch{fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
    if(response.status===403)fail("YOUTUBE_STUDIO_PROVIDER_FORBIDDEN");
    if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
    if(response.status>=500)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    if(!response.ok)fail("YOUTUBE_STUDIO_PROVIDER_REJECTED");
    const location=response.headers.get("location");
    if(!validUploadUrl(location))fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    await checkAccess();return {location,total:changes.total,mime:changes.mime};
  }
  async function uploadExchange(session,bytes,offset){
    requireWrite();
    if(!object(session)||!validUploadUrl(session.location)||!validUploadSize(session.total)||!validUploadMime(session.mime))fail("YOUTUBE_STUDIO_UPLOAD_INVALID");
    const probe=bytes===undefined;
    if(!probe&&(!(bytes instanceof Uint8Array)||!Number.isSafeInteger(offset)||offset<0||offset>=session.total||offset%ALIGN!==0||bytes.length===0||bytes.length>CHUNK||offset+bytes.length>session.total||offset+bytes.length!==session.total&&bytes.length%ALIGN!==0))fail("YOUTUBE_STUDIO_UPLOAD_INVALID");
    await checkAccess();let response;
    const range=probe?"bytes */"+session.total:"bytes "+offset+"-"+(offset+bytes.length-1)+"/"+session.total;
    try{response=await fetchImpl(session.location,{method:"PUT",headers:{authorization:"Bearer "+accessToken,"content-type":session.mime,"content-range":range},body:probe?new Uint8Array(0):bytes,redirect:"manual",signal:AbortSignal.timeout(60000)});}catch{fail("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");}
    await checkAccess();
    if(response.status===308){
      const range=response.headers.get("range"),location=response.headers.get("location");
      // A replacement session URI is not silently followed or returned to the browser.
      if(location&&location!==session.location)fail("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");
      const match=range===null?null:/^bytes=0-(\d{1,12})$/.exec(range);
      if(range!==null&&!match)fail("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");
      const nextOffset=match?Number(match[1])+1:0;
      if(!Number.isSafeInteger(nextOffset)||nextOffset>=session.total||nextOffset%ALIGN!==0||!probe&&(nextOffset<offset||nextOffset>offset+bytes.length))fail("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");
      return {complete:false,nextOffset};
    }
    if(response.status===404||response.status===410)fail("YOUTUBE_STUDIO_UPLOAD_EXPIRED");
    if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
    if(response.status===403)fail("YOUTUBE_STUDIO_PROVIDER_FORBIDDEN");
    if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
    if(response.status>=500)fail("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");
    if(![200,201].includes(response.status))fail("YOUTUBE_STUDIO_PROVIDER_REJECTED");
    let result;try{result=await response.json();}catch{fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    if(!validVideo(result?.id)||result.snippet?.channelId!==channelId||result.status?.privacyStatus!=="private")fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    await checkAccess();return {complete:true,nextOffset:session.total,videoId:result.id};
  }
  async function readUploadStatus(session){return uploadExchange(session);}
  async function sendUploadChunk(session,bytes,offset){
    requireWrite();
    if(!object(session)||!validUploadUrl(session.location)||!validUploadSize(session.total)||!validUploadMime(session.mime)||!(bytes instanceof Uint8Array)||!Number.isSafeInteger(offset)||offset<0||offset>=session.total||offset%ALIGN!==0||bytes.length===0||bytes.length>CHUNK||offset+bytes.length>session.total||offset+bytes.length!==session.total&&bytes.length%ALIGN!==0)fail("YOUTUBE_STUDIO_UPLOAD_INVALID");
    const current=await uploadExchange(session);
    if(current.complete||current.nextOffset!==offset)return current;
    await beforeWrite({operation:"video.upload.chunk",channelId,fields:["videoBytes"]});
    return uploadExchange(session,bytes,offset);
  }
  function validateImage(bytes,mime,max,banner=false){
    if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>max||!["image/png","image/jpeg"].includes(mime))fail("YOUTUBE_STUDIO_IMAGE_INVALID");
    let width=0,height=0;
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(mime==="image/png"){
      const signature=[137,80,78,71,13,10,26,10];
      if(!signature.every((b,i)=>bytes[i]===b)||view.getUint32(8)!==13||String.fromCharCode(...bytes.slice(12,16))!=="IHDR")fail("YOUTUBE_STUDIO_IMAGE_INVALID");
      width=view.getUint32(16);height=view.getUint32(20);
    }else{
      if(bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)fail("YOUTUBE_STUDIO_IMAGE_INVALID");
      for(let p=2;p+4<=bytes.length;){
        if(bytes[p++]!==255)break;
        while(p<bytes.length&&bytes[p]===255)p++;
        const marker=bytes[p++];
        if(marker===217||marker===218||p+2>bytes.length)break;
        const size=view.getUint16(p);
        if(size<2||p+size>bytes.length)break;
        if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&size>=8){
          height=view.getUint16(p+3);width=view.getUint16(p+5);break;
        }
        p+=size;
      }
    }
    if(!width||!height||width>8192||height>8192||width*height>40000000)fail("YOUTUBE_STUDIO_IMAGE_INVALID");
    if(banner&&(width<2048||height<1152||Math.abs(width/height-16/9)>0.01))fail("YOUTUBE_STUDIO_BANNER_DIMENSIONS");
    return {width,height};
  }
  async function uploadImage(resource,params,bytes,mime){
    await checkAccess();
    const query=Object.entries({...params,uploadType:"media"}).map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v)).join("&");
    let response;
    try{response=await fetchImpl("https://youtube.googleapis.com/upload/youtube/v3/"+resource+"?"+query,{method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":mime},body:bytes,redirect:"error",signal:AbortSignal.timeout(30000)});}
    catch{fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    if(!response.ok){
      if(response.status>=500)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
      if(response.status===401)fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
      if(response.status===403)fail("YOUTUBE_STUDIO_PROVIDER_FORBIDDEN");
      if(response.status===429)fail("YOUTUBE_STUDIO_RATE_LIMITED");
      fail("YOUTUBE_STUDIO_PROVIDER_REJECTED");
    }
    let result;try{result=await response.json();}catch{fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");}
    await checkAccess();
    if(!object(result))fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return result;
  }
  async function setThumbnail(id,bytes,mime,confirm){
    const etag=confirmation(confirm);
    const dimensions=validateImage(bytes,mime,2*1024*1024);
    await readChannel();const video=await readOwnedVideo(id);
    if(video.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    await beforeWrite({operation:"video.thumbnail.set",channelId,videoId:id,fields:["thumbnail"]});
    const result=await uploadImage("thumbnails/set",{videoId:id},bytes,mime);
    if(!Array.isArray(result.items)||!result.items.length)fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {accepted:true,...dimensions};
  }
  async function setChannelBanner(bytes,mime,confirm){
    const etag=confirmation(confirm);
    const dimensions=validateImage(bytes,mime,6*1024*1024,true);
    const current=await readChannel();
    if(current.etag!==etag)fail("YOUTUBE_STUDIO_STALE_RESOURCE");
    await beforeWrite({operation:"channel.banner.set",channelId,fields:["banner"]});
    // Current channels.update documentation directs clients to the direct banner
    // media upload; never write brandingSettings.channel simply to set an image.
    const result=await uploadImage("channelBanners/insert",{},bytes,mime);
    if(typeof result.url!=="string"||!/^https:\/\/[^ ]+$/u.test(result.url))fail("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return {accepted:true,...dimensions};
  }
  return Object.freeze({readChannel,listVideos,readOwnedVideo,updateVideoMetadata,updateChannelBranding,updateVideoStatus,listPlaylists,readOwnedPlaylist,listPlaylistItems,updatePlaylist,createPlaylist,addPlaylistVideo,listChannelSections,createChannelSection,updateChannelSection,deleteChannelSection,changePlaylistItem,listCommentThreads,listCommentReplies,changeCommentThread,changeLocalization,setWatermark,unsetWatermark,listPlaylistImages,setPlaylistImage,removePlaylistImage,listCaptions,uploadCaption,changeCaption,downloadCaption,readAnalytics,listBroadcasts,readOwnedBroadcast,createBroadcast,updateBroadcast,listStreams,createStream,bindStream,transitionBroadcast,revealStreamSetup,beginVideoUpload,readUploadStatus,sendUploadChunk,setThumbnail,setChannelBanner});
}
