/** Exact one-shot capability claim. Returns human-approved text once to the
 * existing private OBS source. No provider, voice playback or public data. */
import type {Env} from "../types/env";
import {ttsSpeechGrantReady,readTtsSpeechGrantSchemas,readPermittedTtsSpeech} from "./community-tts-speech-grant";
import {readTtsTransportSchemas,readTtsTransportState,type TtsTransportState} from "./community-tts-speech-transport";
import {managedLifecycleRequestFence} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
import {isSiteId} from "./site-context";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
export type TtsClaimAction={grantVersion:number;grantId:string;claimNonce:string};
export function validTtsClaimAction(v:unknown):v is TtsClaimAction{if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).sort().join(",")!=="claimNonce,grantId,grantVersion")return false;const a=v as TtsClaimAction;return int(a.grantVersion,1,1000)&&typeof a.grantId==="string"&&uuid.test(a.grantId)&&typeof a.claimNonce==="string"&&uuid.test(a.claimNonce);}
export const ttsSpeechClaimReady=(env:Env,site:string)=>ttsSpeechGrantReady(env,site)&&env.CREATOR_TTS_SPEECH_CLAIM_READY==="enabled";
const profile=[
 ["index","community_tts_claim_global_time","085921108b5c1a3c9f1a8c41fb7fa262197c646f46be04a54ad8d4a5028880e4"],
 ["trigger","community_tts_claim_guard","842c6f1fc9b6420b15a0d23acbfe490666683bceab756f62e9a21304c1eb821e"],
 ["trigger","community_tts_claim_immutable_delete","8543b0592de666e4245e16295c15c7ea2db3f6ac794b092c8571efe31c70e4ef"],
 ["trigger","community_tts_claim_immutable_update","e27ff89e9022da609115b9f5ee1a9ddf534499327a9ecbf937fa912de5a8b099"],
 ["index","community_tts_claim_site_time","7e179f051e262a425d0da733f5e84b2e8743fce8b4a6cd10b79ae0d08f01a4c5"],
 ["table","community_tts_speech_claims","02ef1a0729d769a1216c5d1776eeda9afd1e258014b5eb706fcafde670fea028"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readTtsSpeechClaimSchemas(env:Env){try{const base=await readTtsSpeechGrantSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
const headers={"Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const deny=()=>new Response(null,{status:404,headers});
export const TTS_SPEECH_CLAIM_PATH="/api/public/chatbot-overlay-tts-claim";
async function parse(request:Request):Promise<TtsClaimAction|null>{if(!request.body)return null;const reader=request.body.getReader(),bytes=new Uint8Array(1024);let offset=0;try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),data=JSON.parse(raw);return raw===JSON.stringify(data)&&validTtsClaimAction(data)?data:null;}
export async function ttsSpeechClaimRoute(request:Request,env:Env,site:string):Promise<Response>{
 if(!isSiteId(site)||!ttsSpeechClaimReady(env,site)||request.method!=="POST")return deny();
 try{const u=new URL(request.url);if(u.protocol!=="https:"||u.pathname!==TTS_SPEECH_CLAIM_PATH||u.search||request.headers.get("Origin")!==u.origin||![null,"same-origin"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return deny();const action=await parse(request);if(!action)return deny();const base=await readTtsSpeechClaimSchemas(env);if(!base)return deny();const transportRequired=env.CREATOR_TTS_SPEECH_TRANSPORT_READY==="enabled",transportSchemas=transportRequired?await readTtsTransportSchemas(env):[];if(!transportSchemas)return deny();const s=[...base,...transportSchemas];
 const before=await readPermittedTtsSpeech(env,site,request,Date.now());if(!before||before.grant.version!==action.grantVersion||before.grant.grant_id!==action.grantId||!before.actor.host)return deny();const now=Date.now(),g=before.grant;if(g.expires_at_ms<=now||!ttsSpeechClaimReady(env,site))return deny();const f=managedLifecycleRequestFence(env,site,before.actor,now),sf=sfence(s);
 const q=await env.DB.prepare(`INSERT INTO community_tts_speech_claims(site_id,grant_version,grant_id,claim_nonce,claimed_at_ms) SELECT ?,?,?,?,? WHERE ${f.sql} AND ${sf.sql} AND EXISTS(SELECT 1 FROM community_tts_speech_grants g WHERE g.site_id=? AND g.version=? AND g.grant_id=? AND g.state='prepared' AND g.token_hash=? AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.text_digest=? AND g.expires_at_ms>? AND g.version=(SELECT max(x.version) FROM community_tts_speech_grants x WHERE x.site_id=g.site_id)) ON CONFLICT DO NOTHING RETURNING claim_nonce`).bind(site,g.version,g.grant_id,action.claimNonce,now,...f.values,...sf.args,site,g.version,g.grant_id,g.token_hash,before.actor.userId,before.actor.sessionHash,before.actor.host.origin,g.text_digest,now).first<{claim_nonce:string}>();if(q?.claim_nonce!==action.claimNonce)return deny();
 // A failed post-CAS recheck consumes the claim but discloses no text. It is
 // deliberately not retried, preventing duplicate speech after uncertainty.
 const after=await readPermittedTtsSpeech(env,site,request,Date.now());if(!after||after.grant.version!==g.version||after.grant.grant_id!==g.grant_id||after.grant.text_digest!==g.text_digest||after.candidate.text!==before.candidate.text||!ttsSpeechClaimReady(env,site))return deny();if(transportRequired){const v=await readTtsTransportState(env,site,g.grant_id,g.version,s);if(!v||v.desiredState!=="playing"||v.transportVersion!==0)return deny();}const ttl=Math.min(g.expires_at_ms,after.grant.expires_at_ms)-Date.now();if(ttl<=0)return deny();const p=after.profile;
 return Response.json({ok:true,grantId:g.grant_id,grantVersion:g.version,text:after.candidate.text,locale:p.locale,voiceName:p.voiceName,rate:p.rate,pitch:p.pitch,volume:p.volume,validForMs:Math.min(60000,ttl)},{headers});
 }catch{return deny();}
}
/** Sanitized polling projection. No candidate text until one-shot POST. */
export async function readTtsSpeechClaimProjection(env:Env,site:string,request:Request):Promise<({grantId:string;grantVersion:number;claimed:boolean;validForMs:number}&Partial<TtsTransportState>)|null>{
 if(!ttsSpeechClaimReady(env,site))return null;
 try{const base=await readTtsSpeechClaimSchemas(env);if(!base)return null;const required=env.CREATOR_TTS_SPEECH_TRANSPORT_READY==="enabled",schemas=required?await readTtsTransportSchemas(env):[];if(!schemas)return null;const s=[...base,...schemas];const g=await readPermittedTtsSpeech(env,site,request,Date.now());if(!g)return null;const claimed=await env.DB.prepare("SELECT 1 AS claimed FROM community_tts_speech_claims WHERE site_id=? AND grant_id=? AND grant_version=?").bind(site,g.grant.grant_id,g.grant.version).first<{claimed:number}>();const transport=required?await readTtsTransportState(env,site,g.grant.grant_id,g.grant.version,s):{};if(!transport||required&&!claimed&&"transportVersion" in transport&&transport.transportVersion!==0)return null;const ttl=g.grant.expires_at_ms-Date.now();if(ttl<=0)return null;return {grantId:g.grant.grant_id,grantVersion:g.grant.version,claimed:!!claimed,validForMs:Math.min(7000,ttl),...transport};}
 catch{return null;}
}
