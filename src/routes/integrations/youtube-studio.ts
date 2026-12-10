import type { Env } from "../../types/env.ts";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access.ts";
import { managedLifecycleActor, managedLifecycleActorFence } from "../../core/twitch-managed-bot-admin-authorization.ts";
import { requestHostSiteBinding, resolvedRequestSite } from "../../core/site-domain.ts";
import { DEFAULT_SITE_ID } from "../../core/site-context.ts";
import { getValidSocialProviderAccessToken } from "../../core/social-integrations.ts";
import { decryptIntegrationToken, encryptIntegrationToken } from "../../core/integration-crypto.ts";
import { auditStatement } from "../../core/audit.ts";
import { createYoutubeStudioClient, type YoutubeUploadSession } from "../../core/youtube-studio.mjs";
import { error, ok } from "../../core/response.ts";
import { youtubeStudioReadAllowed, youtubeStudioWriteAllowed, youtubeStudioQueryAllowed } from "../../core/tenant-admin-boundary.ts";

type StudioEnv = Env & { YOUTUBE_STUDIO_READY?: string; YOUTUBE_STUDIO_WRITE_READY?: string };
type Epoch = { id:string; accountId:string; scopesJson:string; cipher:string; iv:string; refreshCipher:string; refreshIv:string; expiresAt:string; refreshLock:string|null; status:string };
const own = (value:object,key:string) => Object.prototype.hasOwnProperty.call(value,key);
const object = (value:unknown):value is Record<string,unknown> => !!value && typeof value==="object" && !Array.isArray(value);
const fail=(code:string):never=>{throw new Error(code);};
const READ_SCOPE="https://www.googleapis.com/auth/youtube.readonly";
const WRITE_SCOPE="https://www.googleapis.com/auth/youtube.force-ssl";

async function boundedBody(request:Request):Promise<Record<string,unknown>>{
  if(!request.body || Number(request.headers.get("content-length")||0)>16384) fail("YOUTUBE_STUDIO_INVALID_REQUEST");
  const reader=request.body!.getReader(),chunks:Uint8Array[]=[];let total=0;
  try {
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384){await reader.cancel();fail("YOUTUBE_STUDIO_INVALID_REQUEST");}chunks.push(value);}
    const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const result:unknown=JSON.parse(new TextDecoder().decode(bytes));if(!object(result))return fail("YOUTUBE_STUDIO_INVALID_REQUEST");return result;
  }catch{return fail("YOUTUBE_STUDIO_INVALID_REQUEST");}finally{reader.releaseLock();}
}

async function boundedImage(request:Request,max:number):Promise<Uint8Array>{
  const declared=Number(request.headers.get("content-length")||0);
  if(!request.body||!Number.isFinite(declared)||declared<0||declared>max) return fail("YOUTUBE_STUDIO_IMAGE_TOO_LARGE");
  const reader=request.body.getReader(),chunks:Uint8Array[]=[];let total=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();return fail("YOUTUBE_STUDIO_IMAGE_TOO_LARGE");}chunks.push(value);}
    const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
  }finally{reader.releaseLock();}
}
function mapFailure(cause:unknown):Response{
  const code=cause instanceof Error?cause.message:"";
  const statuses:Record<string,number>={
    YOUTUBE_STUDIO_INVALID_REQUEST:400,YOUTUBE_STUDIO_INVALID_PATCH:400,YOUTUBE_STUDIO_INVALID_VIDEO_ID:400,
    YOUTUBE_STUDIO_INVALID_CURSOR:400,YOUTUBE_STUDIO_CONFIRMATION_REQUIRED:400,YOUTUBE_STUDIO_TRAILER_NOT_VISIBLE:400,
    YOUTUBE_STUDIO_IMAGE_INVALID:400,YOUTUBE_STUDIO_IMAGE_TOO_LARGE:413,YOUTUBE_STUDIO_BANNER_DIMENSIONS:400,YOUTUBE_STUDIO_INVALID_PLAYLIST_ID:400,YOUTUBE_STUDIO_SCHEDULE_CONFLICT:409,YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE:409,YOUTUBE_STUDIO_PLAYLIST_NOT_OWNED:404,
    YOUTUBE_STUDIO_SCOPE_REQUIRED:403,YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED:403,YOUTUBE_STUDIO_PROVIDER_FORBIDDEN:403,
    YOUTUBE_STUDIO_ACCESS_CHANGED:409,YOUTUBE_STUDIO_CHANNEL_MISMATCH:409,YOUTUBE_STUDIO_STALE_RESOURCE:409,
    YOUTUBE_STUDIO_SECTION_NOT_OWNED:404,YOUTUBE_STUDIO_SECTION_PLAYLIST_NOT_PUBLIC:400,YOUTUBE_STUDIO_PLAYLIST_ITEM_NOT_OWNED:404,YOUTUBE_STUDIO_DEFAULT_LANGUAGE_REQUIRED:400,YOUTUBE_STUDIO_WATERMARK_DIMENSIONS:400,YOUTUBE_STUDIO_COMMENT_NOT_OWNED:404,YOUTUBE_STUDIO_COMMENT_REPLY_DISABLED:409,YOUTUBE_STUDIO_PLAYLIST_IMAGE_DIMENSIONS:400,YOUTUBE_STUDIO_PLAYLIST_IMAGE_NOT_OWNED:404,YOUTUBE_STUDIO_CAPTION_FILE_INVALID:400,YOUTUBE_STUDIO_CAPTION_NOT_OWNED:404,YOUTUBE_STUDIO_CAPTION_NOT_EDITABLE:409,YOUTUBE_STUDIO_ANALYTICS_SCOPE_REQUIRED:403,YOUTUBE_STUDIO_ANALYTICS_UNAVAILABLE:403,YOUTUBE_STUDIO_UPLOAD_INVALID:400,YOUTUBE_STUDIO_UPLOAD_EXPIRED:409,YOUTUBE_STUDIO_UPLOAD_INTERRUPTED:502,YOUTUBE_STUDIO_STREAM_NOT_OWNED:404,YOUTUBE_STUDIO_STREAM_NOT_IDLE:409,YOUTUBE_STUDIO_STREAM_NOT_ACTIVE:409,YOUTUBE_STUDIO_INVALID_TRANSITION:409,YOUTUBE_STUDIO_STREAM_SETUP_UNAVAILABLE:409,YOUTUBE_STUDIO_BROADCAST_NOT_OWNED:404,YOUTUBE_STUDIO_BROADCAST_NOT_EDITABLE:409,YOUTUBE_STUDIO_VIDEO_NOT_OWNED:404,YOUTUBE_STUDIO_CONNECTION_NOT_FOUND:404,INTEGRATION_CONNECTION_NOT_FOUND:404,
    YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED:401,INTEGRATION_REAUTHORIZATION_REQUIRED:401,INTEGRATION_SCOPES_INSUFFICIENT:401,
    YOUTUBE_STUDIO_RATE_LIMITED:429,YOUTUBE_STUDIO_PROVIDER_REJECTED:422,YOUTUBE_STUDIO_WRITE_UNCONFIRMED:502,
    YOUTUBE_STUDIO_READ_UNAVAILABLE:502,YOUTUBE_STUDIO_AUDIT_UNAVAILABLE:503,YOUTUBE_STUDIO_DISABLED:503,INTEGRATION_REFRESH_BUSY:409
  };
  return own(statuses,code)?error(code,statuses[code]):error("YOUTUBE_STUDIO_UNAVAILABLE",502);
}

/** Candidate only until both deployment readiness and exact route admission are enabled.
 * Site and actor come from Worker ingress, not a caller-supplied tenant id. */
export async function youtubeStudioRoute(request:Request,env:StudioEnv,siteId:string):Promise<Response>{
  if(!youtubeStudioReadAllowed(env,siteId))return error("YOUTUBE_STUDIO_DISABLED",503);
  if(!["GET","POST"].includes(request.method))return error("METHOD_NOT_ALLOWED",405);
  const write=request.method==="POST",url=new URL(request.url);
  const mime=(request.headers.get("content-type")||"").toLowerCase();
  const image=write&&["image/jpeg","image/png","text/plain"].includes(mime);
  const chunk=write&&mime==="application/octet-stream"&&request.headers.get("x-youtube-action")==="upload-chunk";
  if(write&&!youtubeStudioWriteAllowed(env,siteId))return error("YOUTUBE_STUDIO_DISABLED",503);
  if(write&&(url.search||url.protocol!=="https:"||request.headers.get("origin")!==url.origin||
    ![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||
    !image&&!chunk&&!/^application\/json(?:;|$)/i.test(mime)))return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
  const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return user;
  try{
    const actor=await managedLifecycleActor(request,env,siteId,user.id,true);if(!actor)return error("UNAUTHORIZED",401);
    const membership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled",secret=env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY,clientId=env.YOUTUBE_CLIENT_ID,clientSecret=env.YOUTUBE_CLIENT_SECRET;
    if(!secret||!clientId||!clientSecret||!membership&&siteId!==DEFAULT_SITE_ID)return error("YOUTUBE_STUDIO_UNAVAILABLE",503);
    const readEpoch=async():Promise<Epoch>=>{
      if(!youtubeStudioReadAllowed(env,siteId)||write&&!youtubeStudioWriteAllowed(env,siteId)||
        (env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled")!==membership||env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!==secret||env.YOUTUBE_CLIENT_ID!==clientId||env.YOUTUBE_CLIENT_SECRET!==clientSecret)fail("YOUTUBE_STUDIO_ACCESS_CHANGED");
      const host=actor.host,actual=resolvedRequestSite(request,env),current=requestHostSiteBinding(request,env);
      if(host&&(!current||current.siteId!==siteId||current.hostname!==host.hostname||current.requiresVerifiedDomain!==host.requiresVerifiedDomain)||
        actual&&actual.siteId!==siteId||!host&&(actual||siteId!==DEFAULT_SITE_ID))fail("YOUTUBE_STUDIO_ACCESS_CHANGED");
      const grant=membership?managedLifecycleActorFence(siteId,actor,Date.now()):{
        sql:"EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin' JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)",
        values:[siteId,actor.sessionHash,user.id,new Date().toISOString()]
      };
      const hostSql=host?.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)":"";
      const hostValues=host?.requiresVerifiedDomain?[host.hostname,siteId]:[];
      const row=await env.DB.prepare("SELECT id,account_id AS accountId,scopes_json AS scopesJson,access_token_ciphertext AS cipher,access_token_iv AS iv,refresh_token_ciphertext AS refreshCipher,refresh_token_iv AS refreshIv,access_token_expires_at AS expiresAt,refresh_lock_token AS refreshLock,status FROM social_provider_connections WHERE site_id=? AND provider='youtube' AND ("+grant.sql+")"+hostSql).bind(siteId,...grant.values,...hostValues).first<Epoch>();
      if(!row)return fail("YOUTUBE_STUDIO_CONNECTION_NOT_FOUND");
      if(row.status!=="connected")return fail("YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED");
      return row;
    };
    const scopeList=(row:Epoch):string[]=>{
      const scopes:unknown=JSON.parse(row.scopesJson);
      if(!Array.isArray(scopes)||!scopes.every(x=>typeof x==="string")||!scopes.includes(READ_SCOPE)||write&&!scopes.includes(WRITE_SCOPE))return fail(write?"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED":"YOUTUBE_STUDIO_SCOPE_REQUIRED");
      return scopes;
    };
    let body:Record<string,unknown>|null=null;
    const params=url.searchParams;
    let media:{kind:string;expectedChannelId:string;expectedEtag:string;videoId:string;playlistId:string;itemId:string;captionOptions?:Record<string,unknown>;timing?:{type:string;offsetMs:number;durationMs?:number}}|null=null;
    let uploadChunk:{expectedChannelId:string;handle:string;offset:number}|null=null;
    if(chunk){
      const expectedChannelId=request.headers.get("x-youtube-channel")||"",handle=request.headers.get("x-youtube-upload-handle")||"",raw=request.headers.get("x-youtube-upload-offset")||"";
      if(request.headers.get("x-youtube-confirmed")!=="true"||!/^UC[A-Za-z0-9_-]{22}$/.test(expectedChannelId)||!/^[-_A-Za-z0-9]{1,16}\.[-_A-Za-z0-9]{1,4096}$/.test(handle)||!/^\d{1,12}$/.test(raw))return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
      uploadChunk={expectedChannelId,handle,offset:Number(raw)};
    }else if(image){
      const kind=request.headers.get("x-youtube-action")||"",expectedChannelId=request.headers.get("x-youtube-channel")||"",expectedEtag=request.headers.get("x-youtube-etag")||"",videoId=request.headers.get("x-youtube-video")||"";
      const playlistId=request.headers.get("x-youtube-playlist")||"",itemId=request.headers.get("x-youtube-item")||"";
      const caption=kind==="caption-create"||kind==="caption-replace",needsVideo=kind==="thumbnail"||caption;
      if(!["thumbnail","banner","watermark","playlist-image","caption-create","caption-replace"].includes(kind)||request.headers.get("x-youtube-confirmed")!=="true"||!/^UC[A-Za-z0-9_-]{22}$/.test(expectedChannelId)||!expectedEtag||expectedEtag.length>512||needsVideo&&!/^[A-Za-z0-9_-]{11}$/.test(videoId)||!needsVideo&&videoId||caption!==(mime==="text/plain")||kind==="playlist-image"&&!/^[A-Za-z0-9_-]{10,128}$/.test(playlistId)||kind!=="playlist-image"&&playlistId||itemId&&!/^[A-Za-z0-9_.-]{1,256}$/.test(itemId)||kind==="caption-replace"&&!itemId||!["playlist-image","caption-replace"].includes(kind)&&itemId)return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
      let captionOptions:Record<string,unknown>|undefined;
      const language=request.headers.get("x-youtube-caption-language"),name=request.headers.get("x-youtube-caption-name"),draft=request.headers.get("x-youtube-caption-draft");
      if(kind==="caption-create"){
        if(language===null||name===null||!["true","false"].includes(draft||"")||name.length>1800)return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
        let decoded:string;try{decoded=decodeURIComponent(name);}catch{return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);}
        captionOptions={language,name:decoded,isDraft:draft==="true"};
      }else if(language!==null||name!==null||draft!==null)return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
      let timing:{type:string;offsetMs:number;durationMs?:number}|undefined;
      const mode=request.headers.get("x-youtube-watermark-mode"),offset=request.headers.get("x-youtube-watermark-offset");
      if(kind==="watermark"){
        if(mode==="full"&&offset===null)timing={type:"offsetFromStart",offsetMs:0};
        else if(mode==="end"&&offset===null)timing={type:"offsetFromEnd",offsetMs:15000,durationMs:15000};
        else if(mode==="start"&&offset!==null&&/^\d{1,5}$/.test(offset)&&Number(offset)<=86400)timing={type:"offsetFromStart",offsetMs:Number(offset)*1000};
        else return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
      }else if(mode!==null||offset!==null)return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
      media={kind,expectedChannelId,expectedEtag,videoId,playlistId,itemId,captionOptions,timing};
    }else if(write){
      body=await boundedBody(request);
      const base=["kind","confirmed","expectedChannelId"],kind=body.kind;
      const fields=kind==="video"||kind==="video-status"?["videoId","patch","expectedEtag"]:kind==="channel"?["patch","expectedEtag"]:kind==="playlist"?["playlistId","patch","expectedEtag"]:kind==="playlist-create"?["patch"]:kind==="playlist-add-video"?["playlistId","videoId","expectedEtag"]:kind==="section-create"?["patch"]:kind==="section-update"?["sectionId","patch","expectedEtag"]:kind==="section-delete"?["sectionId","expectedEtag"]:kind==="playlist-item-move"?["playlistId","itemId","patch","expectedEtag"]:kind==="playlist-item-remove"?["playlistId","itemId","expectedEtag"]:kind==="channel-localization"?["patch","expectedEtag"]:kind==="video-localization"?["videoId","patch","expectedEtag"]:kind==="playlist-localization"?["playlistId","patch","expectedEtag"]:kind==="watermark-unset"?["expectedEtag"]:kind==="comment-action"?["threadId","patch","expectedEtag"]:kind==="playlist-image-delete"?["playlistId","itemId","expectedEtag"]:kind==="caption-status"?["videoId","itemId","patch","expectedEtag"]:kind==="caption-delete"?["videoId","itemId","expectedEtag"]:kind==="broadcast-create"?["patch"]:kind==="broadcast-update"||kind==="broadcast-bind"||kind==="broadcast-transition"?["videoId","patch","expectedEtag"]:kind==="stream-create"?["patch"]:kind==="stream-setup"?["itemId","expectedEtag"]:kind==="upload-begin"?["patch"]:kind==="upload-status"?["uploadHandle"]:[];
      if(!fields.length||Object.keys(body).some(k=>![...base,...fields].includes(k))||
        body.confirmed!==true||typeof body.expectedChannelId!=="string"||!/^UC[A-Za-z0-9_-]{22}$/.test(body.expectedChannelId)||
        fields.some(k=>!own(body!,k))||
        fields.includes("expectedEtag")&&(typeof body.expectedEtag!=="string"||!body.expectedEtag||body.expectedEtag.length>512)||
        fields.includes("patch")&&!object(body.patch)||
        fields.includes("videoId")&&typeof body.videoId!=="string"||
        fields.includes("playlistId")&&typeof body.playlistId!=="string"||
        fields.includes("sectionId")&&typeof body.sectionId!=="string"||
        fields.includes("itemId")&&typeof body.itemId!=="string"||fields.includes("threadId")&&typeof body.threadId!=="string"||fields.includes("uploadHandle")&&(typeof body.uploadHandle!=="string"||!/^[-_A-Za-z0-9]{1,16}\.[-_A-Za-z0-9]{1,4096}$/.test(body.uploadHandle)))return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
    }else{
      if(!youtubeStudioQueryAllowed(params))return error("YOUTUBE_STUDIO_INVALID_REQUEST",400);
    }
    const original=await readEpoch();scopeList(original);
    if((body&&body.expectedChannelId!==original.accountId)||(media&&media.expectedChannelId!==original.accountId)||(uploadChunk&&uploadChunk.expectedChannelId!==original.accountId))return error("YOUTUBE_STUDIO_CHANNEL_MISMATCH",409);
    const token=await getValidSocialProviderAccessToken(env,"youtube",siteId);
    const epoch=await readEpoch(),scopes=scopeList(epoch);
    if(epoch.id!==original.id||epoch.accountId!==original.accountId||epoch.refreshLock!==null||Date.parse(epoch.expiresAt)<=Date.now()||
       await decryptIntegrationToken(secret,epoch.cipher,epoch.iv)!==token)return error("YOUTUBE_STUDIO_ACCESS_CHANGED",409);
    const checkAccess=async()=>{
      const next=await readEpoch();scopeList(next);
      if(next.id!==epoch.id||next.accountId!==epoch.accountId||next.scopesJson!==epoch.scopesJson||next.cipher!==epoch.cipher||
        next.iv!==epoch.iv||next.refreshCipher!==epoch.refreshCipher||next.refreshIv!==epoch.refreshIv||next.expiresAt!==epoch.expiresAt||
        next.refreshLock!==null||Date.parse(next.expiresAt)<=Date.now())fail("YOUTUBE_STUDIO_ACCESS_CHANGED");
    };
    const api=createYoutubeStudioClient({accessToken:token,channelId:epoch.accountId,scopes,fetchImpl:fetch,checkAccess,beforeWrite:async intent=>{
      await checkAccess();try{await env.DB.batch([auditStatement(env,user.id,"integration.youtube."+intent.operation+"_requested","youtube_channel",siteId+":"+epoch.accountId,{fields:intent.fields,...(intent.videoId?{videoId:intent.videoId}:{}),...(intent.playlistId?{playlistId:intent.playlistId}:{}),...(intent.sectionId?{sectionId:intent.sectionId}:{}),...(intent.itemId?{itemId:intent.itemId}:{}),...(intent.commentId?{commentId:intent.commentId}:{})})]);}
      catch{fail("YOUTUBE_STUDIO_AUDIT_UNAVAILABLE");}await checkAccess();
    }});

    // The browser receives a sealed, site/account/session-bound handle, never the upstream upload URI.
    // Routine access-token refresh is allowed; refresh-credential rotation invalidates the handle.
    const handleSecret=secret+":youtube-upload:v1";
    const uploadBinding={siteId,userId:user.id,sessionHash:actor.sessionHash,accountId:epoch.accountId,connectionId:epoch.id};
    const uploadCredential=async()=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(epoch.refreshCipher+"."+epoch.refreshIv))),x=>x.toString(16).padStart(2,"0")).join("");
    const openUpload=async(handle:string):Promise<YoutubeUploadSession>=>{
      let value:unknown;try{const [iv,cipher]=handle.split(".");value=JSON.parse(await decryptIntegrationToken(handleSecret,cipher,iv));}catch{return fail("YOUTUBE_STUDIO_UPLOAD_INVALID");}
      if(!object(value)||value.version!==1||!object(value.binding))return fail("YOUTUBE_STUDIO_UPLOAD_INVALID");
      const binding=value.binding;
      if(Object.entries(uploadBinding).some(([k,v])=>binding[k]!==v)||value.credential!==await uploadCredential()||typeof value.expiresAt!=="number"||value.expiresAt<=Date.now()||!object(value.upload)||typeof value.upload.location!=="string"||typeof value.upload.total!=="number"||typeof value.upload.mime!=="string")return fail("YOUTUBE_STUDIO_UPLOAD_EXPIRED");
      return {location:value.upload.location,total:value.upload.total,mime:value.upload.mime};
    };
    if(body?.kind==="upload-begin"){
      const upload=await api.beginVideoUpload(body.patch,{confirmed:true});await checkAccess();
      const sealed=await encryptIntegrationToken(handleSecret,JSON.stringify({version:1,binding:uploadBinding,credential:await uploadCredential(),expiresAt:Date.now()+12*3600000,upload}));
      await checkAccess();return ok({uploadHandle:sealed.iv+"."+sealed.ciphertext,total:upload.total,nextOffset:0});
    }
    if(body?.kind==="upload-status"){
      const upload=await openUpload(body.uploadHandle as string),result=await api.readUploadStatus(upload);await checkAccess();return ok(result);
    }
    if(uploadChunk){
      const upload=await openUpload(uploadChunk.handle),bytes=await boundedImage(request,8*1024*1024);
      await checkAccess();const result=await api.sendUploadChunk(upload,bytes,uploadChunk.offset);await checkAccess();return ok(result);
    }
    if(media){
      const bytes=await boundedImage(request,(media.kind==="banner"?6:media.kind==="watermark"?1:2)*1024*1024);
      await checkAccess();
      const confirmation={confirmed:true,expectedEtag:media.expectedEtag};
      const result=media.kind==="thumbnail"?await api.setThumbnail(media.videoId,bytes,mime,confirmation):media.kind==="watermark"?await api.setWatermark(bytes,mime,media.timing,confirmation):
        media.kind==="playlist-image"?await api.setPlaylistImage(media.playlistId,media.itemId,bytes,mime,confirmation):
        media.kind==="caption-create"||media.kind==="caption-replace"?await api.uploadCaption(media.videoId,media.itemId,bytes,media.captionOptions??{},confirmation):
        await api.setChannelBanner(bytes,mime,confirmation);
      await checkAccess();return ok(result);
    }
    if(!body){
      const kind=params.get("kind");
      const cursor=params.get("cursor")??undefined,id=params.get("id")??"";
      const data=kind==="channel"?{channel:await api.readChannel(),canEdit:youtubeStudioWriteAllowed(env,siteId)&&scopes.includes(WRITE_SCOPE),canAnalytics:scopes.includes("https://www.googleapis.com/auth/yt-analytics.readonly"),canUpgradeAnalytics:siteId===DEFAULT_SITE_ID}:
        kind==="videos"?await api.listVideos(cursor):
        kind==="video"?{video:await api.readOwnedVideo(id)}:
        kind==="playlists"?await api.listPlaylists(cursor):
        kind==="playlist"?{playlist:await api.readOwnedPlaylist(id)}:
        kind==="playlist-items"?await api.listPlaylistItems(id,cursor):
        kind==="comments"?await api.listCommentThreads(params.get("status")??undefined,cursor,params.get("videoId")??undefined):
        kind==="comment-replies"?await api.listCommentReplies(id,cursor):
        kind==="playlist-images"?await api.listPlaylistImages(id):
        kind==="captions"?await api.listCaptions(id):
        kind==="caption-download"?await api.downloadCaption(params.get("videoId")??"",id,params.get("format")??""):
        kind==="analytics"?await api.readAnalytics(Number(params.get("days")),params.get("report")??undefined):
        kind==="broadcasts"?await api.listBroadcasts(cursor):
        kind==="streams"?await api.listStreams(cursor):
        kind==="broadcast"?{broadcast:await api.readOwnedBroadcast(id)}:await api.listChannelSections();
      await checkAccess();return ok(data);
    }
    const confirmation={confirmed:true,expectedEtag:body.expectedEtag as string};
    const result=body.kind==="video"?await api.updateVideoMetadata(body.videoId as string,body.patch,confirmation):
      body.kind==="video-status"?await api.updateVideoStatus(body.videoId as string,body.patch,confirmation):
      body.kind==="channel"?await api.updateChannelBranding(body.patch,confirmation):
      body.kind==="playlist"?await api.updatePlaylist(body.playlistId as string,body.patch,confirmation):
      body.kind==="playlist-create"?await api.createPlaylist(body.patch,{confirmed:true}):
      body.kind==="section-create"?await api.createChannelSection(body.patch,{confirmed:true}):
      body.kind==="section-update"?await api.updateChannelSection(body.sectionId as string,body.patch,confirmation):
      body.kind==="section-delete"?await api.deleteChannelSection(body.sectionId as string,confirmation):
      body.kind==="playlist-item-move"||body.kind==="playlist-item-remove"?await api.changePlaylistItem(body.playlistId as string,body.itemId as string,body.patch,confirmation,body.kind==="playlist-item-remove"):
      body.kind==="channel-localization"?await api.changeLocalization("channel","",body.patch,confirmation):
      body.kind==="video-localization"?await api.changeLocalization("video",body.videoId as string,body.patch,confirmation):
      body.kind==="playlist-localization"?await api.changeLocalization("playlist",body.playlistId as string,body.patch,confirmation):
      body.kind==="watermark-unset"?await api.unsetWatermark(confirmation):
      body.kind==="comment-action"?await api.changeCommentThread(body.threadId as string,body.patch,confirmation):
      body.kind==="playlist-image-delete"?await api.removePlaylistImage(body.playlistId as string,body.itemId as string,confirmation):
      body.kind==="caption-status"||body.kind==="caption-delete"?await api.changeCaption(body.videoId as string,body.itemId as string,body.patch,confirmation,body.kind==="caption-delete"):
      body.kind==="broadcast-create"?await api.createBroadcast(body.patch,{confirmed:true}):
      body.kind==="broadcast-update"?await api.updateBroadcast(body.videoId as string,body.patch,confirmation):
      body.kind==="broadcast-bind"?await api.bindStream(body.videoId as string,body.patch,confirmation):
      body.kind==="broadcast-transition"?await api.transitionBroadcast(body.videoId as string,body.patch,confirmation):
      body.kind==="stream-create"?await api.createStream(body.patch,{confirmed:true}):
      body.kind==="stream-setup"?await api.revealStreamSetup(body.itemId as string,confirmation):
      await api.addPlaylistVideo(body.playlistId as string,body.videoId as string,confirmation);
    await checkAccess();return ok({resource:result});
  }catch(cause){return mapFailure(cause);}
}
