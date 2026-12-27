/** Capability-bound browser source observations; not audible playback proof. */
import type {Env} from "../types/env";
import {mediaOBSStreamReady,readMediaOBSPlayerProjection} from "./community-media-obs-stream";
import {mediaPlaybackStreamStorageReady} from "./community-media-playback-stream";
import {readPermittedOBSMedia} from "./community-media-obs-grant";
import {readMediaOBSState,readMediaTransport,readMediaTransportSchemas} from "./community-media-obs-transport";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
import {isSiteId} from "./site-context";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const states=["playing","paused","ended","unavailable"] as const;
export type MediaOBSReport={obsVersion:number;transportVersion:number;reportNonce:string;state:typeof states[number];positionMs:number};
export function validMediaOBSReport(v:unknown):v is MediaOBSReport{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).sort().join(",")!=="obsVersion,positionMs,reportNonce,state,transportVersion")return false;const a=v as MediaOBSReport;
 return int(a.obsVersion,1,1000)&&int(a.transportVersion,1,1000)&&int(a.positionMs,0,600000)&&typeof a.reportNonce==="string"&&uuid.test(a.reportNonce)&&states.includes(a.state);
}
export const mediaOBSReportReady=(env:Env,site:string)=>env.CREATOR_MEDIA_OBS_REPORT_READY==="enabled"&&mediaOBSStreamReady(env,site);
const profile=[
 ["table","community_media_obs_reports","99781608edf8fad3fb94a1a7c575cc64a501c26c297ce698e691eb01e68388f0"],
 ["index","community_media_report_global_time","c8c7602e4eeb3b53b038201d42522c22c481a6c90bfaa2377ee3717a0464e8ea"],
 ["trigger","community_media_report_guard","8805e0238dc5422b8683c77da1c5724ca9a45d0cc496ae306d37acfb1d24c922"],
 ["trigger","community_media_report_immutable_delete","2605987899ed6f454c3faaa711841aaa3e9f7b0634da6aab2930debae1e63477"],
 ["trigger","community_media_report_immutable_update","95c900756a5ace0815ebe5bbfcce4047b7f03e8d5e9bfb51ae3b230098323295"],
 ["index","community_media_report_site_time","94bb05b6d4ca07fba1b71030b106f137a1bf0f640bf00c20b5437bac01937ab7"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readMediaOBSReportSchemas(env:Env){try{const base=await readMediaTransportSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
const matches=(state:string,report:MediaOBSReport)=>state==="playing"&&["playing","ended","unavailable"].includes(report.state)||state==="paused"&&["paused","unavailable"].includes(report.state);
const headers={"Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const deny=()=>new Response(null,{status:404,headers});
export const MEDIA_OBS_REPORT_PATH="/api/public/chatbot-overlay-media-report";
async function parse(request:Request):Promise<MediaOBSReport|null>{if(!request.body)return null;const reader=request.body.getReader(),bytes=new Uint8Array(1024);let offset=0;try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),data=JSON.parse(raw);return raw===JSON.stringify(data)&&validMediaOBSReport(data)?data:null;}
export async function mediaOBSReportRoute(request:Request,env:Env,site:string):Promise<Response>{
 if(!isSiteId(site)||!mediaOBSReportReady(env,site)||request.method!=="POST")return deny();
 try{const u=new URL(request.url);if(u.protocol!=="https:"||u.pathname!==MEDIA_OBS_REPORT_PATH||u.search||request.headers.get("Origin")!==u.origin||![null,"same-origin"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return deny();
 const action=await parse(request);if(!action||!await mediaPlaybackStreamStorageReady(env,site))return deny();const s=await readMediaOBSReportSchemas(env);if(!s)return deny();
 const now=Date.now(),g=await readPermittedOBSMedia(env,site,request,now),t=await readMediaOBSState(env,site,request,now);if(!g||!g.actor.host||g.obsVersion!==action.obsVersion||!t||!('transportVersion' in t)||t.version!==action.obsVersion||t.transportVersion!==action.transportVersion||!matches(t.state,action))return deny();
 const commit=Date.now();if(!mediaOBSReportReady(env,site)||commit>=g.expiresAtMs)return deny();const f=managedLifecycleRequestFence(env,site,g.actor,commit),sf=sfence(s);
 const q=await env.DB.prepare(`INSERT INTO community_media_obs_reports(site_id,obs_version,transport_version,report_nonce,state,position_ms,recorded_at_ms) SELECT ?,?,?,?,?,?,? WHERE ${f.sql} AND ${sf.sql} AND EXISTS(SELECT 1 FROM community_media_obs_grants g JOIN chatbot_overlay_tokens o ON o.site_id=g.site_id AND o.overlay_id=g.overlay_id AND o.token_hash=g.token_hash WHERE g.site_id=? AND g.version=? AND g.token_hash=? AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.expires_at_ms>? AND g.state='prepared' AND g.version=(SELECT max(x.version) FROM community_media_obs_grants x WHERE x.site_id=g.site_id) AND o.enabled=1 AND o.revoked_at_ms IS NULL AND o.expires_at_ms>?) ON CONFLICT DO NOTHING RETURNING report_nonce`).bind(site,action.obsVersion,action.transportVersion,action.reportNonce,action.state,action.positionMs,commit,...f.values,...sf.args,site,action.obsVersion,g.tokenHash,g.actor.userId,g.actor.sessionHash,g.actor.host.origin,commit,commit).first<{report_nonce:string}>();
 return q?.report_nonce===action.reportNonce?new Response(null,{status:204,headers}):deny();
 }catch{return deny();}
}
/** Admin reads only a fresh observation for the currently eligible exact
 * transport. A report is an authenticated browser's claim, not audio proof. */
export async function readMediaOBSReportAdmin(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!mediaOBSReportReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{if(!await mediaPlaybackStreamStorageReady(env,site))return {code:"schema_unavailable"};const s=await readMediaOBSReportSchemas(env);if(!s)return {code:"schema_unavailable"};const before=await readMediaTransport(env,site,a,now),t=before.transport;if(before.code!=="ok")return {code:"storage_unavailable"};if(!t||t.state==="stopped"||before.eligibleVersion!==t.obsVersion)return {code:"ok",report:null};
 const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s),q=await env.DB.prepare(`SELECT state,position_ms,recorded_at_ms FROM community_media_obs_reports WHERE site_id=? AND obs_version=? AND transport_version=? AND recorded_at_ms BETWEEN ? AND ? AND ${f.sql} AND ${sf.sql} ORDER BY recorded_at_ms DESC,rowid DESC LIMIT 1`).bind(site,t.obsVersion,t.version,now-20000,now,...f.values,...sf.args).first<{state:MediaOBSReport["state"];position_ms:number;recorded_at_ms:number}>();
 if(!q||!states.includes(q.state)||!int(q.position_ms,0,600000)||!int(q.recorded_at_ms,now-20000,now))return {code:"ok",report:null};const fresh=await readMediaTransport(env,site,a,Date.now());if(fresh.code!=="ok"||fresh.eligibleVersion!==t.obsVersion||fresh.transport?.version!==t.version||q.recorded_at_ms+20000<=Date.now())return {code:"ok",report:null};return {code:"ok",report:{state:q.state,positionMs:q.position_ms,observedAtMs:q.recorded_at_ms,obsVersion:t.obsVersion,transportVersion:t.version,validForMs:Math.min(20000,q.recorded_at_ms+20000-Date.now())}};
 }catch{return {code:"storage_unavailable"};}
}

/** Add report readiness only to exact separately permitted player snapshots. */
export async function readMediaOBSReportProjection(env:Env,site:string,request:Request){
 const snapshot=await readMediaOBSPlayerProjection(env,site,request);
 if(!snapshot||!("streamReady" in snapshot)||snapshot.streamReady!==true||!mediaOBSReportReady(env,site)||!await readMediaOBSReportSchemas(env))return snapshot;
 return {...snapshot,reportReady:true};
}
