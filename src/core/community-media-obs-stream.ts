/** Same-origin capability-only delivery for explicitly started, rights-cleared
 * Creator-owned uploads. No remote provider retrieval or automatic queue play. */
import type {Env} from "../types/env";
import {readPermittedOBSMedia} from "./community-media-obs-grant";
import {mediaTransportReady,readMediaOBSState} from "./community-media-obs-transport";
import {mediaPlaybackStreamReady,mediaPlaybackStreamStorageReady,servePrivatePlaybackMedia} from "./community-media-playback-stream";
import {isSiteId} from "./site-context";
export const MEDIA_OBS_STREAM_PATH="/api/public/chatbot-overlay-media";
const headers={"Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const deny=()=>new Response(null,{status:404,headers});
const positive=(v:string|null)=>!!v&&/^([1-9]\d{0,2}|1000)$/u.test(v);
export const mediaOBSStreamReady=(env:Env,site:string)=>env.CREATOR_MEDIA_OBS_STREAM_READY==="enabled"&&mediaTransportReady(env,site)&&mediaPlaybackStreamReady(env,site);
/** Match the exact current desired command and current grant, independently of
 * the metadata sampling allowance. Shared private-stream quota bounds reads. */
export async function mediaOBSStreamRoute(request:Request,env:Env,site:string):Promise<Response>{
 if(!isSiteId(site)||!mediaOBSStreamReady(env,site)||request.method!=="GET")return deny();
 let acquired:Response|null=null;
 try{const u=new URL(request.url),origin=request.headers.get("Origin"),fetchSite=request.headers.get("Sec-Fetch-Site");
 if(u.protocol!=="https:"||u.pathname!==MEDIA_OBS_STREAM_PATH||origin!==null&&origin!==u.origin||![null,"same-origin","none"].includes(fetchSite)||request.headers.has("Range"))return deny();
 const gRaw=u.searchParams.get("obsVersion"),tRaw=u.searchParams.get("transportVersion");
 if(u.searchParams.size!==2||u.searchParams.getAll("obsVersion").length!==1||u.searchParams.getAll("transportVersion").length!==1||!positive(gRaw)||!positive(tRaw))return deny();
 const gv=Number(gRaw),tv=Number(tRaw),now=Date.now();
 const match=(s:Awaited<ReturnType<typeof readMediaOBSState>>)=>s?.state==="playing"&&s.version===gv&&"transportVersion" in s&&s.transportVersion===tv&&s.expiresInMs>0;
 let snapshot=await readMediaOBSState(env,site,request,now);if(!match(snapshot))return deny();
 const g=await readPermittedOBSMedia(env,site,request,now);if(!g||g.obsVersion!==gv)return deny();
 // The private implementation verifies the original authenticated actor, exact
 // grant, rights, immutable R2 metadata and read/byte quota before returning.
 const out=acquired=await servePrivatePlaybackMedia(request,env,site,g.actor,g.privateVersion,now);
 if(out.status!==200){if(out.body)await out.body.cancel().catch(()=>undefined);return deny();}
 const fresh=await readPermittedOBSMedia(env,site,request,Date.now());snapshot=await readMediaOBSState(env,site,request,Date.now());
 if(!mediaOBSStreamReady(env,site)||!fresh||fresh.obsVersion!==gv||fresh.privateVersion!==g.privateVersion||fresh.tokenHash!==g.tokenHash||fresh.asset.objectKey!==g.asset.objectKey||fresh.asset.etag!==g.asset.etag||fresh.asset.size!==g.asset.size||fresh.asset.mime!==g.asset.mime||!match(snapshot)){
 if(out.body)await out.body.cancel().catch(()=>undefined);return deny();}
 // Do not expose private object ETag or grant identifiers in headers.
 return new Response(out.body,{status:200,headers:{...headers,"Content-Type":g.asset.mime,"Content-Length":String(g.asset.size),"Content-Disposition":"inline"}});
 }catch{if(acquired?.body)await acquired.body.cancel().catch(()=>undefined);return deny();}
}

/** Only advertise browser playback when its distinct gate and schema exist. */
export async function readMediaOBSPlayerProjection(env:Env,site:string,request:Request){
 const ready=mediaOBSStreamReady(env,site)&&await mediaPlaybackStreamStorageReady(env,site);
 return readMediaOBSState(env,site,request,Date.now(),ready);
}
