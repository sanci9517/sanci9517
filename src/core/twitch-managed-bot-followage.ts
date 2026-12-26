/** Self-only follower duration. One bounded official Helix GET after durable
 * command admission, only with exact current broadcaster token and the
 * explicit command-local disclosure. No raw followed_at or viewer profile
 * retained, no non-follower inference from a missing/forbidden result. */
import type {Env} from "../types/env";
import type {ChatbotCommand} from "./chatbot-commands";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {FOLLOW_AGE_SCOPE,selfFollowAgeSeconds} from "./chatbot-followage";
import {isManagedFollowerProof,type ManagedFollowerProof} from "./twitch-managed-bot-registration-preflight";
const ID=/^[1-9][0-9]{0,31}$/u,SITE=/^[A-Za-z0-9_-]{1,128}$/u,EVENT=/^[A-Za-z0-9_-]{1,128}$/u;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const trusted=new WeakSet<SelfFollowAgeEvidence>();
export type SelfFollowAgeEvidence=Readonly<{siteId:string;channelId:string;userId:string;messageId:string;connectionId:string;seconds:number;stillCurrent:()=>Promise<boolean>}>;
/** Local activation/admission predicate only. Does not read Twitch. */
export async function selfFollowAgeLocalReady(env:Pick<Env,"DB"|"TWITCH_CLIENT_ID">,siteId:string,channelId:string,connectionId:string,now:number):Promise<boolean>{
 try{
  if(!SITE.test(siteId)||!ID.test(channelId)||!SITE.test(connectionId)||!env.TWITCH_CLIENT_ID||!Number.isSafeInteger(now))return false;
  const row=await env.DB.prepare("SELECT scopes_json AS scopes,access_token_expires_at AS expires FROM site_twitch_connections WHERE site_id=? AND id=? AND broadcaster_id=? AND status='connected' AND refresh_lock_token IS NULL AND EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active')").bind(siteId,connectionId,channelId,siteId).first<{scopes:string;expires:string}>();
  if(!row||typeof row.scopes!=="string"||row.scopes.length>32768||typeof row.expires!=="string")return false;
  const scopes=JSON.parse(row.scopes),expires=Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(row.expires)?row.expires.replace(" ","T")+"Z":row.expires);
  return Array.isArray(scopes)&&scopes.includes(FOLLOW_AGE_SCOPE)&&Number.isFinite(expires)&&expires>now+60000;
 }catch{return false;}
}
async function boundedJSON(response:Response):Promise<unknown>{
 const limit=16*1024,declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d{1,8}$/u.test(declared)||Number(declared)>limit)){void response.body?.cancel().catch(()=>undefined);throw Error("INVALID_RESPONSE");}
 if(!response.body)throw Error("INVALID_RESPONSE");const read=response.body.getReader(),bytes=new Uint8Array(limit);let used=0;
 try{for(;;){const {done,value}=await read.read();if(done)break;if(used+value.byteLength>limit){void read.cancel().catch(()=>undefined);throw Error("INVALID_RESPONSE");}bytes.set(value,used);used+=value.byteLength;}}
 finally{read.releaseLock();}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,used)));
}
export async function readManagedSelfFollowAge(proof:ManagedFollowerProof,event:TwitchChatbotInboundEvent,command:ChatbotCommand,available:()=>boolean,fetcher:typeof fetch=fetch):Promise<SelfFollowAgeEvidence|undefined>{
 try{
  if(!isManagedFollowerProof(proof)||!command.followAgeDisclosure||command.replyMode!=="reply"||!event.verified||event.platform!=="twitch"||event.siteId!==proof.siteId||event.channelId!==proof.channelId||!ID.test(event.userId)||!EVENT.test(event.messageId)||event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId||!available()||!await proof.stillCurrent())return undefined;
  const url=new URL("https://api.twitch.tv/helix/channels/followers");url.searchParams.set("broadcaster_id",proof.channelId);url.searchParams.set("user_id",event.userId);url.searchParams.set("first","1");
  const response=await fetcher(url,{method:"GET",redirect:"manual",headers:{Authorization:"Bearer "+proof.accessToken,"Client-Id":proof.clientId},signal:AbortSignal.timeout(4000)});
  if(response.status!==200){void response.body?.cancel().catch(()=>undefined);return undefined;}
  const raw=await boundedJSON(response);
  // Empty data can also mean missing scope. Never invent zero or a negative
  // follow relationship. Only the exact requested positive row is usable.
  if(!object(raw)||!Array.isArray(raw.data)||raw.data.length!==1||!object(raw.data[0])||raw.data[0].user_id!==event.userId||raw.pagination!==undefined&&(!object(raw.pagination)||Object.hasOwn(raw.pagination,"cursor")))return undefined;
  const seconds=selfFollowAgeSeconds(raw.data[0].followed_at,event.occurredAtMs);
  if(seconds===null||!available()||!await proof.stillCurrent())return undefined;
  const evidence=Object.freeze({siteId:proof.siteId,channelId:proof.channelId,userId:event.userId,messageId:event.messageId,connectionId:proof.connectionId,seconds,stillCurrent:proof.stillCurrent});
  trusted.add(evidence);return evidence;
 }catch{return undefined;}
}
export function selfFollowAgeEvidenceValid(e:SelfFollowAgeEvidence|undefined,siteId:string,channelId:string,userId:string,messageId:string,connectionId:string):e is SelfFollowAgeEvidence{
 return !!e&&trusted.has(e)&&e.siteId===siteId&&e.channelId===channelId&&e.userId===userId&&e.messageId===messageId&&e.connectionId===connectionId;
}
