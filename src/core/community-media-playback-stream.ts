/** Exact private streaming of an authorized Creator-owned upload only.
 * No external music provider, no public asset URL or automatic playback. */
import type {Env} from "../types/env";
import {mediaPlaybackReady,readMediaPlaybackSchemas,readPermittedPlaybackAsset,privatePlaybackContextHash} from "./community-media-playback";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export const mediaPlaybackStreamReady=(env:Env,site:string)=>mediaPlaybackReady(env,site)&&env.CREATOR_MEDIA_PLAYBACK_STREAM_READY==="enabled";
const profile=[
 ["table","community_media_playback_usage","375f5a24b2ed6ce5888bcdc7b0beb4fffc0edfc74b91c818c170ed8ca823d9c1"],
 ["index","community_media_playback_usage_global","e1ae6ae5dfb480d3f69ed1ad44ba6f0ea5b3fffe964d9117a9779840048a10fc"],
 ["index","community_media_playback_usage_grant","bc4e3e49ca53b4c427a4b9dde72cbf4ffd415492a95e995b24be866647c5caa3"],
 ["trigger","community_media_playback_usage_guard","28f92a1c583ca6924bc21cf3d7e02ef23befcbe454f5c30aa2dae12dc329b9ab"],
 ["trigger","community_media_playback_usage_immutable","9849ef049de53cca3df450871219a92eb2cd97b6597c11d1b1a799d9dc7c5bbd"],
 ["index","community_media_playback_usage_site","01ac9e6282c1087b92b595cadd946474504055e530b988bd5042a43098c80e77"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
async function schemas(env:Env){
 try{const base=await readMediaPlaybackSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
export const mediaPlaybackStreamStorageReady=async(env:Env,site:string)=>mediaPlaybackStreamReady(env,site)&&!!await schemas(env);
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
export type PrivateMediaRange={offset:number;length:number;partial:boolean};
const maxRange=4194304;
export function parsePrivateMediaRange(value:string|null,size:number):PrivateMediaRange|null{
 if(!int(size,1,52428800))return null;if(value===null)return {offset:0,length:size,partial:false};
 const m=/^bytes=(\d{0,12})-(\d{0,12})$/u.exec(value);if(!m||!m[1]&&!m[2])return null;
 if(!m[1]){const n=Number(m[2]);if(!int(n,1,Number.MAX_SAFE_INTEGER))return null;const length=Math.min(size,n,maxRange);return {offset:size-length,length,partial:true};}
 const offset=Number(m[1]);if(!int(offset,0,size-1))return null;const end=m[2]?Number(m[2]):size-1;if(!int(end,offset,Number.MAX_SAFE_INTEGER))return null;
 return {offset,length:Math.min(size-offset,end-offset+1,maxRange),partial:true};
}
type Asset=NonNullable<Awaited<ReturnType<typeof readPermittedPlaybackAsset>>>;
const same=(a:Asset,b:Asset|null)=>!!b&&a.objectKey===b.objectKey&&a.etag===b.etag&&a.mime===b.mime&&a.size===b.size&&a.expiresAtMs===b.expiresAtMs;
async function reserve(env:Env,site:string,actor:ManagedLifecycleActor,version:number,asset:Asset,n:number,now:number,s:QuizSchemaObject[]){
 if(!mediaPlaybackStreamReady(env,site)||!int(n,0,52428800)||asset.expiresAtMs<=now)return false;const ctx=await privatePlaybackContextHash(site,actor),f=managedLifecycleRequestFence(env,site,actor,now),sf=sfence(s),nonce=crypto.randomUUID();
 try{const row=await env.DB.prepare(`INSERT INTO community_media_playback_usage(site_id,grant_version,read_nonce,actor_context_hash,reserved_bytes,recorded_at_ms) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM community_media_playback_grants g WHERE g.site_id=? AND g.version=? AND g.state='prepared' AND g.actor_context_hash=? AND g.object_key=? AND g.object_etag=? AND g.mime_type=? AND g.size_bytes=? AND g.expires_at_ms=? AND g.expires_at_ms>? AND g.version=(SELECT max(v.version) FROM community_media_playback_grants v WHERE v.site_id=g.site_id)) AND ${f.sql} AND ${sf.sql} RETURNING read_nonce`).bind(site,version,nonce,ctx,n,now,site,version,ctx,asset.objectKey,asset.etag,asset.mime,asset.size,asset.expiresAtMs,now,...f.values,...sf.args).first<{read_nonce:string}>();return row?.read_nonce===nonce;}catch{return false;}
}
const headers={"Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Accept-Ranges":"bytes"};
const missing=(status=404,extra:Record<string,string>={})=>new Response(null,{status,headers:{...headers,...extra}});
export async function servePrivatePlaybackMedia(request:Request,env:Env,site:string,actor:ManagedLifecycleActor,version:number,now=Date.now()):Promise<Response>{
 if(!["GET","HEAD"].includes(request.method))return missing(405,{Allow:"GET, HEAD"});if(!mediaPlaybackStreamReady(env,site)||!actor.host||!actor.userId||!actor.sessionHash)return missing();
 try{const s=await schemas(env);if(!s)return missing();const a=await readPermittedPlaybackAsset(env,site,actor,version,now);if(!a)return missing();
 const range=parsePrivateMediaRange(request.headers.get("Range"),a.size);if(!range)return missing(416,{"Content-Range":"bytes */"+a.size});
 if(!await reserve(env,site,actor,version,a,request.method==="HEAD"?0:range.length,Math.max(now,Date.now()),s))return missing(429,{"Retry-After":"60"});
 // The exact grant is checked after reservation and again after obtaining
 // the conditional object. No byte stream is returned on rights/version race.
 const second=await readPermittedPlaybackAsset(env,site,actor,version,Math.max(now,Date.now()));if(!same(a,second))return missing();
 const responseHeaders={...headers,"Content-Type":a.mime,"Content-Length":String(range.length),"Content-Disposition":"inline",ETag:'"'+a.etag+'"',...(range.partial?{"Content-Range":`bytes ${range.offset}-${range.offset+range.length-1}/${a.size}`}:{})};
 if(request.method==="HEAD"){const h=await env.MEDIA.head(a.objectKey);const final=await readPermittedPlaybackAsset(env,site,actor,version,Math.max(now,Date.now()));if(!h||h.etag!==a.etag||h.size!==a.size||h.httpMetadata?.contentType!==a.mime||!same(a,final))return missing();return new Response(null,{status:range.partial?206:200,headers:responseHeaders});}
 const result=await env.MEDIA.get(a.objectKey,{onlyIf:{etagMatches:a.etag},...(range.partial?{range:{offset:range.offset,length:range.length}}:{})});
 if(!result||!("body" in result)||result.etag!==a.etag||result.size!==a.size||result.httpMetadata?.contentType!==a.mime||range.partial&&(!result.range||!("offset" in result.range)||!("length" in result.range)||result.range.offset!==range.offset||result.range.length!==range.length)){if(result&&"body" in result)await result.body.cancel().catch(()=>undefined);return missing();}
 const final=await readPermittedPlaybackAsset(env,site,actor,version,Math.max(now,Date.now()));if(!same(a,final)){await result.body.cancel().catch(()=>undefined);return missing();}
 return new Response(result.body,{status:range.partial?206:200,headers:responseHeaders});
 }catch{return missing();}
}
