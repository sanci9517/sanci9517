/**
 * CB-05/08: dedicated, site-bound EventSub trigger inbox. No provider payload,
 * raw chat, resub message, or cheer message persists. Only published flows
 * may receive a bounded typed snapshot from verified deliveries.
 *
 * Twitch EventSub API uses app tokens for webhook subscriptions; prior grant
 * by the user in the condition is checked separately.
 * https://dev.twitch.tv/docs/api/reference/eventsub/
 * https://dev.twitch.tv/docs/eventsub/reference/channel/
 * https://dev.twitch.tv/docs/eventsub/reference/stream/
 * https://dev.twitch.tv/docs/eventsub/reference/channel-points/
 * https://dev.twitch.tv/docs/eventsub/reference/hype-train/
 * https://dev.twitch.tv/docs/eventsub/handling-webhook-events/
 */
import type { Env } from "../types/env";
import {normalizeChatbotOverlayDetails,type ChatbotOverlayDetails} from "./chatbot-overlay";
import {managedProviderTypeReady,type ManagedProviderEventType,matchesManagedProviderCondition} from "./managed-provider-source-policy";
import {SUBATHON_EVENT_SCOPE,validSubathonEventFacts,type SubathonEventFacts,type SubathonEventType} from "./community-subathon-event-policy";
import {MANAGED_PROVIDER_SOURCE_CALLBACK_PATH,isManagedProviderSourceCallbackUrl} from "./twitch-managed-provider-source-model";
import {getValidTwitchAccessToken} from "./twitch-oauth";
import {getTwitchBotAppToken,ensureValidTwitchBotConnection} from "./twitch-chatbot-oauth";
import {createChatbotFlowRun,type FlowRuntimeIdentity} from "./chatbot-flow-runtime";
import {compileChatbotFlow,CHATBOT_WORKSPACE_FLOW_LIMIT,type FlowVariable,type ChatbotFlowConfig} from "./chatbot-flows";
import {CHATBOT_POWER_EVENT_TYPES,TWITCH_BITS_USE,TWITCH_CUSTOM_POWER_REDEMPTION,powerEventType,powerEventSchemaReady,projectPowerEvent,powerEventVariables,type PowerEventProjection} from "./chatbot-provider-power-events";

import {TWITCH_AD_BREAK_BEGIN,adBreakEventType,adBreakSchemaReady,projectAdBreak,adBreakVariables,type AdBreakProjection} from "./chatbot-provider-ad-break";

import {CHATBOT_SHOUTOUT_EVENT_TYPES,TWITCH_SHOUTOUT_CREATE,TWITCH_SHOUTOUT_RECEIVE,shoutoutEventType,shoutoutSchemaReady,projectShoutout,shoutoutVariables,type ShoutoutProjection} from "./chatbot-provider-shoutouts";

import {readOptionalProviderSchemaStates} from "./chatbot-provider-schema-health";

import {TWITCH_HYPE_PROGRESS,hypeProgressType,hypeProgressSchemaReady,projectHypeProgress,hypeProgressVariables,type HypeProgressProjection} from "./chatbot-provider-hype-progress";

import {CHATBOT_GOAL_EVENT_TYPES,TWITCH_GOAL_BEGIN,TWITCH_GOAL_PROGRESS,TWITCH_GOAL_END,goalEventType,goalSchemaReady,projectGoal,goalVariables,type GoalProjection} from "./chatbot-provider-goals";

export const CHATBOT_PROVIDER_EVENT_CALLBACK_PATH="/api/integrations/twitch/chatbot/events/webhook";
export const TWITCH_NATIVE_REDEMPTION_TRIGGER="channel.channel_points_custom_reward_redemption.add" as const;
export const CHATBOT_AGGREGATE_EVENT_TYPES=["channel.subscription.gift","channel.hype_train.begin","channel.hype_train.end"] as const;
type AggregateEventType=typeof CHATBOT_AGGREGATE_EVENT_TYPES[number];
export const CHATBOT_PROVIDER_EVENT_TYPES=["channel.raid","channel.follow","channel.subscribe","channel.subscription.message","channel.cheer","stream.online","stream.offline",TWITCH_NATIVE_REDEMPTION_TRIGGER,...CHATBOT_AGGREGATE_EVENT_TYPES,...CHATBOT_POWER_EVENT_TYPES,TWITCH_AD_BREAK_BEGIN,...CHATBOT_SHOUTOUT_EVENT_TYPES,TWITCH_HYPE_PROGRESS,...CHATBOT_GOAL_EVENT_TYPES] as const;
export type ProviderEventType=typeof CHATBOT_PROVIDER_EVENT_TYPES[number];
export const CHATBOT_PROVIDER_EVENT_MAX_FLOWS=4;
const DEFINITIONS:Record<ProviderEventType,{version:string;requiredScope:string|null}>={
 "channel.raid":{version:"1",requiredScope:null},
 "channel.follow":{version:"2",requiredScope:"moderator:read:followers"},
 "channel.subscribe":{version:"1",requiredScope:"channel:read:subscriptions"},
 "channel.subscription.message":{version:"1",requiredScope:"channel:read:subscriptions"},
 "channel.cheer":{version:"1",requiredScope:"bits:read"},
 "stream.online":{version:"1",requiredScope:null},
 "stream.offline":{version:"1",requiredScope:null},
 [TWITCH_NATIVE_REDEMPTION_TRIGGER]:{version:"1",requiredScope:"channel:read:redemptions"},
 "channel.subscription.gift":{version:"1",requiredScope:"channel:read:subscriptions"},
 "channel.hype_train.begin":{version:"2",requiredScope:"channel:read:hype_train"},
 "channel.hype_train.end":{version:"2",requiredScope:"channel:read:hype_train"},
 [TWITCH_AD_BREAK_BEGIN]:{version:"1",requiredScope:"channel:read:ads"},
 [TWITCH_HYPE_PROGRESS]:{version:"2",requiredScope:"channel:read:hype_train"},
 [TWITCH_GOAL_BEGIN]:{version:"1",requiredScope:"channel:read:goals"}, [TWITCH_GOAL_PROGRESS]:{version:"1",requiredScope:"channel:read:goals"}, [TWITCH_GOAL_END]:{version:"1",requiredScope:"channel:read:goals"},
 [TWITCH_SHOUTOUT_CREATE]:{version:"1",requiredScope:"moderator:read:shoutouts"},
 [TWITCH_SHOUTOUT_RECEIVE]:{version:"1",requiredScope:"moderator:read:shoutouts"},
 [TWITCH_BITS_USE]:{version:"1",requiredScope:"bits:read"},
 [TWITCH_CUSTOM_POWER_REDEMPTION]:{version:"1",requiredScope:"bits:read"},
};
const MAX_AGE=600_000,MAX_FUTURE=30_000,MAX_BODY=64*1024,REGISTRATION_TTL=120_000,DAY=86_400_000;
const LIMIT_DAY=500,LIMIT_MINUTE=50,MAX_PAGES=5,HELIX="https://api.twitch.tv/helix/eventsub/subscriptions";
const ID=/^[A-Za-z0-9_-]{1,128}$/u,USER_ID=/^[1-9]\d{0,31}$/u,HEX=/^[0-9a-f]{64}$/u,CONTROL=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const REVOCATIONS=new Set(["webhook_callback_verification_failed","notification_failures_exceeded","authorization_revoked","moderator_removed","user_removed","chat_user_banned","version_removed","beta_maintenance"]);
type Status="not_subscribed"|"registering"|"webhook_callback_verification_pending"|"enabled"|"revoked"|"deleting"|"uncertain";
type StoredStatus=Exclude<Status,"not_subscribed">;
type Row={site_id:string;event_type:ProviderEventType;provider_subscription_id:string|null;connection_id:string;broadcaster_id:string;callback:string;generation:string;status:StoredStatus;updated_at:number;enabled_at:number|null};
type Owner={id:string;broadcaster_id:string;status:string;scopes_json:string};
export type ProviderEventStatus={type:ProviderEventType;version:string;requiredScope:string|null;status:Status;scopeAvailable:boolean;updatedAt:number|null;schemaAvailable?:boolean;alternateScope?:string};
type Obj=Record<string,unknown>;
type Vars=Partial<Record<FlowVariable,string|number|boolean>>;
type NativeRedemption={occurrenceId:string;rewardId:string;amount:number;actionable:boolean};
type AggregateEvent={occurrenceId:string;amount:number;level:number|null};
type Envelope={deliveryId:string;occurredAtMs:number;fingerprint:string;type:ProviderEventType;providerSubscriptionId:string;broadcasterId:string;callback:string}&({kind:"challenge";challenge:string}|{kind:"revocation"}|{kind:"event";variables:Vars;nativeRedemption?:Readonly<NativeRedemption>;aggregateEvent?:Readonly<AggregateEvent>;powerEvent?:PowerEventProjection;adBreak?:AdBreakProjection;shoutout?:ShoutoutProjection;hypeProgress?:HypeProgressProjection;goal?:GoalProjection});
const trusted=new WeakSet<Envelope>();
// Internal source-creation callback proof; never accept a structural copy.
type VerifiedManagedSourceCallback=Readonly<{siteId:string;generation:string;type:ManagedProviderEventType;kind:"challenge"|"revocation"|"event";providerSubscriptionId:string;broadcasterId:string;callback:string;deliveryId:string;occurredAtMs:number;challenge?:string;alert?:Readonly<ChatbotOverlayDetails>}>;
const managedSourceCallbackProofs=new WeakMap<Envelope,{root:string;proof:VerifiedManagedSourceCallback}>();
export function readVerifiedManagedSourceCallback(env:Env,siteId:string,evt:unknown):VerifiedManagedSourceCallback|null{
 if(env.TWITCH_MANAGED_PROVIDER_SOURCE_READY!=="enabled"||!evt||typeof evt!=="object"||!trusted.has(evt as Envelope))return null;
 const r=managedSourceCallbackProofs.get(evt as Envelope);return r?.proof.siteId===siteId&&r.root===providerRoot(env)?r.proof:null;
}

// No new fields are serialized into existing provider projections. Facts
// belong only to the same frozen, HMAC-verified envelope in this invocation.
// A copy, unsigned caller, disabled flag or malformed optional event fact
// cannot supply clock policy input.
type VerifiedSubathonEvent=Readonly<{siteId:string;generation:string;keyHash:string;facts:Readonly<SubathonEventFacts>}>;
const subathonEventFacts=new WeakMap<Envelope,{root:string;proof:VerifiedSubathonEvent}>();
const providerRoot=(env:Env)=>env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET;
async function subathonProviderKeyHash(root:string,siteId:string,channelId:string){
 return hex(new Uint8Array(await crypto.subtle.sign("HMAC",await hmacKey(root),new TextEncoder().encode(JSON.stringify(["sanci/subathon-provider-key-v1",siteId,channelId])))));
}
export async function currentSubathonProviderKeyHash(env:Env,siteId:string,channelId:string):Promise<string|null>{
 const root=providerRoot(env);if(env.CREATOR_SUBATHON_EVENT_READY!=="enabled"||!root||!ID.test(siteId)||!USER_ID.test(channelId))return null;
 try{const hash=await subathonProviderKeyHash(root,siteId,channelId);return root===providerRoot(env)&&env.CREATOR_SUBATHON_EVENT_READY==="enabled"?hash:null;}catch{return null;}
}
export function readVerifiedSubathonEventFacts(env:Env,siteId:string,evt:unknown):VerifiedSubathonEvent|null{
 if(env.CREATOR_SUBATHON_EVENT_READY!=="enabled"||!evt||typeof evt!=="object"||!trusted.has(evt as Envelope))return null;
 const r=subathonEventFacts.get(evt as Envelope);
 return r?.proof.siteId===siteId&&r.root===providerRoot(env)?r.proof:null;
}
async function rememberSubathonEventFacts(env:Env,siteId:string,generation:string,evt:Envelope,event:Obj,root:string|undefined){
 if(env.CREATOR_SUBATHON_EVENT_READY!=="enabled"||evt.kind!=="event"||!root||root!==providerRoot(env))return;
 // HMAC viewer identity only for one-follow-per-viewer throttling. Root
 // rotation must invalidate any actual grant (runtime admission separate).
 let facts:SubathonEventFacts|null=null;
 try{
  switch(evt.type){
   case "channel.follow":{
    const followedAtMs=parseProviderTimestamp(event.followed_at),user=match(event.user_id,USER_ID);
    if(followedAtMs>evt.occurredAtMs)return;
    const viewerKey=hex(new Uint8Array(await crypto.subtle.sign("HMAC",await hmacKey(root),new TextEncoder().encode(JSON.stringify(["sanci/subathon-follow-v1",siteId,evt.broadcasterId,user])))));
    facts={type:evt.type,followedAtMs,viewerKey};break;
   }
   case "channel.subscribe":if(typeof event.is_gift==="boolean")facts={type:evt.type,isGift:event.is_gift};break;
   case "channel.subscription.gift":facts={type:evt.type,count:evt.aggregateEvent?.amount??0};break;
   case "channel.cheer":facts={type:evt.type,bits:typeof evt.variables["event.amount"]==="number"?evt.variables["event.amount"]:0};break;
  }
  if(validSubathonEventFacts(facts)){
   const keyHash=await subathonProviderKeyHash(root,siteId,evt.broadcasterId);
   if(root===providerRoot(env)&&env.CREATOR_SUBATHON_EVENT_READY==="enabled")subathonEventFacts.set(evt,{root,proof:Object.freeze({siteId,generation,keyHash,facts:Object.freeze(facts)})});
  }
 }catch{/* Legacy provider projections remain unchanged; no clock fact on uncertainty. */}
}
function fail(suffix:string):never {throw new Error("CHATBOT_PROVIDER_EVENT_"+suffix);}
function typeOf(value:unknown):ProviderEventType{if(typeof value!=="string"||!CHATBOT_PROVIDER_EVENT_TYPES.includes(value as ProviderEventType))fail("TYPE_UNSUPPORTED");return value as ProviderEventType;}
const aggregateType=(type:ProviderEventType):type is AggregateEventType=>(CHATBOT_AGGREGATE_EVENT_TYPES as readonly string[]).includes(type);
function rec(v:unknown):Obj{if(!v||typeof v!=="object"||Array.isArray(v))fail("INVALID_PAYLOAD");return v as Obj;}
function match(v:unknown,re:RegExp):string{if(typeof v!=="string"||!re.test(v))fail("INVALID_PAYLOAD");return v;}
function count(v:unknown,max=Number.MAX_SAFE_INTEGER):number{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0||v>max)fail("INVALID_PAYLOAD");return v;}
function display(v:unknown):string{if(typeof v!=="string"||!v||v.length>256||[...v].length>128||CONTROL.test(v))fail("INVALID_PAYLOAD");return v.normalize("NFC");}
function callbackOf(v:unknown,withGeneration=false,managed=false):string{
 if(typeof v!=="string"||v.length>2048||CONTROL.test(v))fail("CALLBACK_INVALID");
 let u:URL;try{u=new URL(v);}catch{fail("CALLBACK_INVALID");}
 if(u.protocol!=="https:"||u.port||u.username||u.password||u.hash||u.pathname!==(managed?MANAGED_PROVIDER_SOURCE_CALLBACK_PATH:CHATBOT_PROVIDER_EVENT_CALLBACK_PATH)||u.toString()!==v||(!withGeneration&&u.search)||(withGeneration&&(!/^[?]generation=[a-f0-9-]{36}$/.test(u.search))))fail("CALLBACK_INVALID");
 return v;
}
function generatedCallback(base:string,generation:string):string{const u=new URL(base);u.searchParams.set("generation",generation);return callbackOf(u.toString(),true);}
function scopeOf(owner:Owner|null,type:ProviderEventType):boolean{
 if(!owner||owner.status!=="connected")return false;
 const scope=DEFINITIONS[type].requiredScope,alt=alternateScope(type);
 if(scope===null)return true;
 try{const scopes:unknown=JSON.parse(owner.scopes_json);return Array.isArray(scopes)&&scopes.every(x=>typeof x==="string")&&(scopes.includes(scope)||(alt!==null&&scopes.includes(alt)));}
 catch{return false;}
}
const ownerRow=(env:Env,siteId:string)=>env.DB.prepare("SELECT id,broadcaster_id,status,scopes_json FROM site_twitch_connections WHERE site_id=? LIMIT 1").bind(siteId).first<Owner>();
// Only this closed enum selects a storage table. The original deployed CHECK
// constraint remains untouched; the additive native table shares read shape.
const subscriptionUnion=(type:ProviderEventType)=>goalEventType(type)?"chatbot_provider_goal_subscriptions":hypeProgressType(type)?"chatbot_provider_hype_progress_subscriptions":shoutoutEventType(type)?"chatbot_provider_shoutout_subscriptions":adBreakEventType(type)?"chatbot_provider_ad_subscriptions":powerEventType(type)?"chatbot_provider_event_subscriptions_v3":"chatbot_provider_event_subscriptions_v2";
const subscriptionTable=(type:ProviderEventType)=>goalEventType(type)?"chatbot_provider_goal_subscriptions":hypeProgressType(type)?"chatbot_provider_hype_progress_subscriptions":shoutoutEventType(type)?"chatbot_provider_shoutout_subscriptions":adBreakEventType(type)?"chatbot_provider_ad_subscriptions":powerEventType(type)?"chatbot_provider_power_subscriptions":aggregateType(type)?"chatbot_provider_aggregate_subscriptions":type===TWITCH_NATIVE_REDEMPTION_TRIGGER?"chatbot_provider_redemption_subscriptions":"chatbot_provider_event_subscriptions";
const alternateScope=(type:ProviderEventType)=>shoutoutEventType(type)?"moderator:manage:shoutouts":type===TWITCH_NATIVE_REDEMPTION_TRIGGER?"channel:manage:redemptions":type===TWITCH_CUSTOM_POWER_REDEMPTION?"channel:manage:power_ups":null;
const getRow=(env:Env,siteId:string,type:ProviderEventType)=>env.DB.prepare(`SELECT * FROM ${subscriptionTable(type)} WHERE site_id=? AND event_type=?`).bind(siteId,type).first<Row>();
function publicStatus(type:ProviderEventType,row:Row|null,owner:Owner|null,schemaAvailable=true):ProviderEventStatus{
 return {type,...DEFINITIONS[type],status:row?.status??"not_subscribed",scopeAvailable:schemaAvailable&&scopeOf(owner,type),updatedAt:row?.updated_at??null,...((powerEventType(type)||adBreakEventType(type)||shoutoutEventType(type)||hypeProgressType(type)||goalEventType(type))?{schemaAvailable,...(alternateScope(type)?{alternateScope:alternateScope(type)!}:{})}:{})};
}
export async function readChatbotProviderEvents(env:Env,siteId:string):Promise<ProviderEventStatus[]>{
 if(!ID.test(siteId))fail("SITE_INVALID");
 const {power:powerState,ad:adState,shoutout:soState,hype:hypeState,goal:goalState}=await readOptionalProviderSchemaStates(env),powerReady=powerState==="ready",adReady=adState==="ready",soReady=soState==="ready",hypeReady=hypeState==="ready",goalReady=goalState==="ready";
 const [owner,{results},ads,shoutouts,hype,goals]=await Promise.all([ownerRow(env,siteId),env.DB.prepare(`SELECT * FROM ${powerReady?"chatbot_provider_event_subscriptions_v3":"chatbot_provider_event_subscriptions_v2"} WHERE site_id=? ORDER BY event_type`).bind(siteId).all<Row>(),adReady?env.DB.prepare("SELECT * FROM chatbot_provider_ad_subscriptions WHERE site_id=?").bind(siteId).all<Row>():Promise.resolve({results:[] as Row[]}),soReady?env.DB.prepare("SELECT * FROM chatbot_provider_shoutout_subscriptions WHERE site_id=?").bind(siteId).all<Row>():Promise.resolve({results:[] as Row[]}),hypeReady?env.DB.prepare("SELECT * FROM chatbot_provider_hype_progress_subscriptions WHERE site_id=?").bind(siteId).all<Row>():Promise.resolve({results:[] as Row[]}),goalReady?env.DB.prepare("SELECT * FROM chatbot_provider_goal_subscriptions WHERE site_id=?").bind(siteId).all<Row>():Promise.resolve({results:[] as Row[]})]);
 return CHATBOT_PROVIDER_EVENT_TYPES.map(type=>{const status=publicStatus(type,[...results,...ads.results,...shoutouts.results,...hype.results,...goals.results].find(r=>r.event_type===type)??null,owner,goalEventType(type)?goalReady:hypeProgressType(type)?hypeReady:shoutoutEventType(type)?soReady:adBreakEventType(type)?adReady:!powerEventType(type)||powerReady);return (powerEventType(type)&&powerState==="partial"||adBreakEventType(type)&&adState==="partial"||shoutoutEventType(type)&&soState==="partial"||hypeProgressType(type)&&hypeState==="partial"||goalEventType(type)&&goalState==="partial")?{...status,status:"uncertain"}:status;});
}
function condition(type:ProviderEventType,channel:string):Record<string,string>{
 if(type==="channel.raid")return {to_broadcaster_user_id:channel};
 if(type==="channel.follow"||shoutoutEventType(type))return {broadcaster_user_id:channel,moderator_user_id:channel};
 return {broadcaster_user_id:channel};
}
function conditionChannel(type:ProviderEventType,input:unknown,managed=false):string{
 const got=rec(input),name=type==="channel.raid"?"to_broadcaster_user_id":"broadcaster_user_id";
 const channel=match(got[name],USER_ID),expected=condition(type,channel);
 if(managed&&type==="channel.raid"){if(!matchesManagedProviderCondition("channel.raid",channel,got))fail("CONDITION_MISMATCH");return channel;}
 // Twitch returns reward_id="" for an unrestricted custom-reward subscription.
 // Only all-reward scope is supported; reward-specific routing happens in our
 // verified graph reference, never on a client-supplied callback condition.
 if((type===TWITCH_NATIVE_REDEMPTION_TRIGGER||type===TWITCH_CUSTOM_POWER_REDEMPTION)&&Object.hasOwn(got,"reward_id")){
  if((got.reward_id!==""&&!(type===TWITCH_CUSTOM_POWER_REDEMPTION&&got.reward_id===null))||Object.keys(got).length!==2)fail("CONDITION_MISMATCH");
  return channel;
 }
 if(Object.keys(got).length!==Object.keys(expected).length||Object.entries(expected).some(([k,v])=>got[k]!==v))fail("CONDITION_MISMATCH");
 return channel;
}
function validateStatus(type:ProviderEventType,provider:unknown,channel:string,callback:string):{id:string;status:string}{
 const r=rec(provider),transport=rec(r.transport);
 const id=match(r.id,ID);const status=match(r.status,/^[a-z_]{1,64}$/u);
 if(r.type!==type||r.version!==DEFINITIONS[type].version||conditionChannel(type,r.condition)!==channel||transport.method!=="webhook"||transport.callback!==callback)fail("PROVIDER_BINDING_MISMATCH");
 return {id,status};
}
function hmacKey(secret:string):Promise<CryptoKey>{return crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);}
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
/** Separate secret per site, type and registration generation, derived from configured server secret.
 * The native/command webhook secrets are never sent for these subscriptions. */
export async function deriveChatbotProviderEventSecret(env:Pick<Env,"TWITCH_CHATBOT_EVENTSUB_SECRET"|"TWITCH_EVENTSUB_SECRET">,siteId:string,type:ProviderEventType,generation:string,managed=false):Promise<string>{
 const secret=env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET;
 if(!secret||!/^[\x21-\x7e]{10,100}$/u.test(secret)||!ID.test(siteId)||!/^[a-f0-9-]{36}$/.test(generation))fail("SECRET_UNAVAILABLE");
 typeOf(type);
 return hex(new Uint8Array(await crypto.subtle.sign("HMAC",await hmacKey(secret),new TextEncoder().encode((managed?"sanci/managed-provider-source/v1:":"sanci/chatbot-provider-events/v1:")+siteId+":"+type+":"+generation))));
}
async function providerRequest(env:Env,url:URL,method:"POST"|"GET"|"DELETE",body?:unknown):Promise<Response>{
 if(!env.TWITCH_CLIENT_ID)fail("CONFIG_UNAVAILABLE");
 const token=await getTwitchBotAppToken(env);
 let r:Response;try{r=await fetch(url.toString(),{method,headers:{"Client-Id":env.TWITCH_CLIENT_ID,Authorization:"Bearer "+token,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"manual",signal:AbortSignal.timeout(4000)});}catch{fail("PROVIDER_UNAVAILABLE");}
 if(r.status>=300&&r.status<400){void r.body?.cancel().catch(()=>undefined);fail("PROVIDER_UNAVAILABLE");}
 if(r.status===429)fail("RATE_LIMITED");
 if(r.status===401||r.status===403)fail("PROVIDER_AUTHORIZATION_REQUIRED");
 return r;
}
async function owned(env:Env,siteId:string,connectionId:string):Promise<Owner>{
 if(!ID.test(siteId)||!ID.test(connectionId))fail("CONNECTION_INVALID");
 const owner=await ownerRow(env,siteId);
 if(!owner||owner.id!==connectionId||!USER_ID.test(owner.broadcaster_id))fail("CONNECTION_MISMATCH");
 return owner;
}
function assertRow(row:Row,owner:Owner,callback:string):void{
 if(row.connection_id!==owner.id||row.broadcaster_id!==owner.broadcaster_id||row.callback!==generatedCallback(callback,row.generation))fail("CONNECTION_MISMATCH");
}
async function listExact(env:Env,type:ProviderEventType,channel:string,callback:string):Promise<{id:string;status:string}[]>{
 let cursor:string|undefined;const seen=new Set<string>(),matches:{id:string;status:string}[]=[];
 for(let page=0;page<MAX_PAGES;page++){
  const url=new URL(HELIX);url.searchParams.set("type",type);if(cursor)url.searchParams.set("after",cursor);
  const r=await providerRequest(env,url,"GET");if(r.status!==200)fail("PROVIDER_LIST_FAILED");
  const body=rec(await r.json()),pagination=rec(body.pagination);
  if(!Array.isArray(body.data)||body.data.length>100)fail("INVALID_PROVIDER_RESPONSE");
  for(const item of body.data){
   const row=rec(item),transport=rec(row.transport);
   if(row.type!==type||row.version!==DEFINITIONS[type].version||transport.method!=="webhook"||transport.callback!==callback)continue;
   let id:string;try{id=conditionChannel(type,row.condition);}catch{continue;}
   if(id!==channel)continue;
   matches.push(validateStatus(type,row,channel,callback));
  }
  if(pagination.cursor===undefined||pagination.cursor===null||pagination.cursor==="")return matches;
  const next=match(pagination.cursor,/^[^\u0000-\u001f\u007f]{1,512}$/u);if(seen.has(next))fail("PROVIDER_LIST_INCOMPLETE");
  seen.add(next);cursor=next;
 }
 return fail("PROVIDER_LIST_INCOMPLETE");
}
async function readExact(env:Env,row:Row):Promise<{id:string;status:string}|null>{
 // For a stored ID query directly. Unknown creation outcomes need an exact,
 // bounded full page search, and must never match another callback or tenant.
 if(row.provider_subscription_id){
  const url=new URL(HELIX);url.searchParams.set("subscription_id",row.provider_subscription_id);
  const r=await providerRequest(env,url,"GET");
  if(r.status!==200)fail("PROVIDER_LIST_FAILED");
  const body=rec(await r.json());
  if(!Array.isArray(body.data)||body.data.length>1||rec(body.pagination).cursor)fail("INVALID_PROVIDER_RESPONSE");
  if(!body.data.length)return null;
  const found=validateStatus(row.event_type,body.data[0],row.broadcaster_id,row.callback);
  if(found.id!==row.provider_subscription_id)fail("PROVIDER_BINDING_MISMATCH");
  return found;
 }
 const list=await listExact(env,row.event_type,row.broadcaster_id,row.callback);
 if(list.length>1)fail("PROVIDER_MULTIPLE_MATCHES");
 return list[0]??null;
}
/** A read-only exact current provider proof for a future explicit rule
 * confirmation. Caller must check verified admin/host and schema before
 * invoking, and bind the returned row in the same DB mutation. No
 * registration, grant expansion, token or provider payload is returned. */
export type SubathonProviderBinding=Readonly<{siteId:string;type:SubathonEventType;connectionId:string;channelId:string;subscriptionId:string;generation:string;callback:string;enabledAt:number;keyHash:string}>;
export async function readSubathonProviderBinding(env:Env,siteId:string,type:SubathonEventType,connectionId:string,channelId:string,origin:string):Promise<SubathonProviderBinding|null>{
 if(env.CREATOR_SUBATHON_EVENT_READY!=="enabled"||!Object.hasOwn(SUBATHON_EVENT_SCOPE,type)||!ID.test(siteId)||!ID.test(connectionId)||!USER_ID.test(channelId))return null;
 const root=providerRoot(env);if(!root)return null;
 try{
  const owner=await ownerRow(env,siteId),row=await getRow(env,siteId,type);
  if(!owner||owner.id!==connectionId||owner.broadcaster_id!==channelId||!scopeOf(owner,type)||!row||row.status!=="enabled"||!row.provider_subscription_id||row.connection_id!==connectionId||row.broadcaster_id!==channelId||!Number.isSafeInteger(row.enabled_at)||row.enabled_at===null||row.enabled_at<0)return null;
  const managed=isManagedProviderSourceCallbackUrl(row.callback);
  if(new URL(row.callback).origin!==origin||new URL(row.callback).searchParams.get("generation")!==row.generation||callbackOf(row.callback,true,managed)!==row.callback)return null;
  if(managed){const {managedProviderSourceRuntimeAllowed}=await import("./twitch-managed-provider-source-store");if(!await managedProviderSourceRuntimeAllowed(env,siteId,type,row.callback,row.provider_subscription_id))return null;}
  const found=await readExact(env,row);if(!found||found.id!==row.provider_subscription_id||found.status!=="enabled")return null;
  const current=await getRow(env,siteId,type),again=await ownerRow(env,siteId),keyHash=await subathonProviderKeyHash(root,siteId,channelId);
  if(env.CREATOR_SUBATHON_EVENT_READY!=="enabled"||root!==providerRoot(env)||!current||(["site_id","event_type","provider_subscription_id","connection_id","broadcaster_id","callback","generation","status","updated_at","enabled_at"] as const).some(k=>current[k]!==row[k])||!again||again.id!==connectionId||again.broadcaster_id!==channelId||!scopeOf(again,type))return null;
  if(managed){const {managedProviderSourceRuntimeAllowed}=await import("./twitch-managed-provider-source-store");if(!await managedProviderSourceRuntimeAllowed(env,siteId,type,row.callback,row.provider_subscription_id))return null;}
  return Object.freeze({siteId,type,connectionId,channelId,subscriptionId:row.provider_subscription_id,generation:row.generation,callback:row.callback,enabledAt:row.enabled_at,keyHash});
 }catch{return null;}
}
export async function subscribeChatbotProviderEvent(env:Env,siteId:string,eventType:unknown,callbackInput:string,connectionId:string):Promise<ProviderEventStatus>{
 const type=typeOf(eventType),baseCallback=callbackOf(callbackInput);
 if(powerEventType(type)&&!await powerEventSchemaReady(env)||adBreakEventType(type)&&!await adBreakSchemaReady(env)||shoutoutEventType(type)&&!await shoutoutSchemaReady(env)||hypeProgressType(type)&&!await hypeProgressSchemaReady(env)||goalEventType(type)&&!await goalSchemaReady(env))fail("SCHEMA_UNAVAILABLE");
 const owner=await owned(env,siteId,connectionId);
 if(!scopeOf(owner,type))fail("SCOPE_REQUIRED");
 if(await getRow(env,siteId,type))fail("SUBSCRIPTION_EXISTS");
 // Freshly verify broadcaster and bot identities; no app-token grant is inferred
 // from the bot's scopes or stale metadata.
 await getValidTwitchAccessToken(env,siteId,"",owner.id,{forceValidation:true});
 const fresh=await owned(env,siteId,connectionId);
 if(fresh.broadcaster_id!==owner.broadcaster_id||!scopeOf(fresh,type))fail("SCOPE_REQUIRED");
 const bot=await ensureValidTwitchBotConnection(env,siteId,true);
 if(bot.channelId!==owner.broadcaster_id||bot.botUserId===owner.broadcaster_id)fail("BOT_CONNECTION_REQUIRED");
 const chat=await env.DB.prepare("SELECT 1 FROM chatbot_subscriptions WHERE site_id=? AND broadcaster_id=? AND bot_id=? AND status='enabled'").bind(siteId,bot.channelId,bot.botUserId).first();
 if(!chat)fail("BOT_SUBSCRIPTION_REQUIRED");
 const generation=crypto.randomUUID(),callback=generatedCallback(baseCallback,generation),secret=await deriveChatbotProviderEventSecret(env,siteId,type,generation),now=Date.now();
 const requiredScope=DEFINITIONS[type].requiredScope;
 const claimed=await env.DB.prepare(`INSERT INTO ${subscriptionTable(type)}(site_id,event_type,connection_id,broadcaster_id,callback,generation,status,updated_at)
  SELECT ?,?,?,?,?,?,'registering',?
  WHERE EXISTS(SELECT 1 FROM site_twitch_connections t JOIN bot_connections b USING(site_id) JOIN chatbot_subscriptions s USING(site_id)
    WHERE t.site_id=? AND t.id=? AND t.broadcaster_id=? AND t.status='connected'
    AND b.status='connected' AND b.channel_id=t.broadcaster_id AND b.bot_user_id=? AND s.status='enabled'
    AND s.broadcaster_id=b.channel_id AND s.bot_id=b.bot_user_id
    AND (? IS NULL OR EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE value=? OR value=?)))
  ON CONFLICT DO NOTHING`).bind(siteId,type,owner.id,owner.broadcaster_id,callback,generation,now,siteId,owner.id,owner.broadcaster_id,bot.botUserId,requiredScope,requiredScope,alternateScope(type)).run();
 if(claimed.meta.changes!==1)fail("SUBSCRIPTION_EXISTS");
 try{
  const r=await providerRequest(env,new URL(HELIX),"POST",{type,version:DEFINITIONS[type].version,condition:condition(type,owner.broadcaster_id),transport:{method:"webhook",callback,secret}});
  if(r.status!==202)fail(r.status===409?"PROVIDER_CONFLICT":"PROVIDER_CREATE_FAILED");
  const body=rec(await r.json());if(!Array.isArray(body.data)||body.data.length!==1)fail("INVALID_PROVIDER_RESPONSE");
  const result=validateStatus(type,body.data[0],owner.broadcaster_id,callback);
  if(result.status!=="webhook_callback_verification_pending"&&result.status!=="enabled")fail("INVALID_PROVIDER_RESPONSE");
  const saved=await env.DB.prepare(`UPDATE ${subscriptionTable(type)} SET provider_subscription_id=?,status=CASE WHEN status='enabled' THEN 'enabled' ELSE 'webhook_callback_verification_pending' END,updated_at=? WHERE site_id=? AND event_type=? AND generation=? AND (provider_subscription_id IS NULL OR provider_subscription_id=?) AND status IN ('registering','enabled')`).bind(result.id,Date.now(),siteId,type,generation,result.id).run();
  if(saved.meta.changes!==1)fail("SUBSCRIPTION_CONFLICT");
 }catch(cause){
  // A response loss could mean Twitch accepted the request. Never resend.
  await env.DB.prepare(`UPDATE ${subscriptionTable(type)} SET status='uncertain',updated_at=? WHERE site_id=? AND event_type=? AND generation=? AND status='registering'`).bind(Date.now(),siteId,type,generation).run();
  throw cause;
 }
 return publicStatus(type,await getRow(env,siteId,type),fresh);
}
export async function reconcileChatbotProviderEvent(env:Env,siteId:string,eventType:unknown,callbackInput:string,connectionId:string):Promise<ProviderEventStatus>{
 const type=typeOf(eventType),callback=callbackOf(callbackInput);
 if(powerEventType(type)&&!await powerEventSchemaReady(env)||adBreakEventType(type)&&!await adBreakSchemaReady(env)||shoutoutEventType(type)&&!await shoutoutSchemaReady(env)||hypeProgressType(type)&&!await hypeProgressSchemaReady(env)||goalEventType(type)&&!await goalSchemaReady(env))fail("SCHEMA_UNAVAILABLE");
 const owner=await owned(env,siteId,connectionId),row=await getRow(env,siteId,type);
 if(!row)return publicStatus(type,null,owner);
 assertRow(row,owner,callback);
 if((row.status==="registering"||row.status==="uncertain"||row.status==="deleting")&&Date.now()-row.updated_at<REGISTRATION_TTL)fail("RECONCILE_WAIT");
 const found=await readExact(env,row);
 if(!found){
  await env.DB.prepare(`DELETE FROM ${subscriptionTable(type)} WHERE site_id=? AND event_type=? AND generation=? AND status=? AND updated_at=?`).bind(siteId,type,row.generation,row.status,row.updated_at).run();
 }else{
  // A revoke/delete state cannot be re-enabled by stale provider inventory.
  const next:StoredStatus=row.status==="deleting"?"deleting":row.status==="revoked"||!scopeOf(owner,type)?"revoked":found.status==="enabled"?"enabled":found.status==="webhook_callback_verification_pending"?"webhook_callback_verification_pending":"revoked";
  await env.DB.prepare(`UPDATE ${subscriptionTable(type)} SET provider_subscription_id=?,status=?,enabled_at=CASE WHEN ?='enabled' THEN coalesce(enabled_at,?) ELSE enabled_at END,updated_at=? WHERE site_id=? AND event_type=? AND generation=? AND status=? AND updated_at=?`).bind(found.id,next,next,Date.now(),Date.now(),siteId,type,row.generation,row.status,row.updated_at).run();
 }
 return publicStatus(type,await getRow(env,siteId,type),owner);
}
export async function unsubscribeChatbotProviderEvent(env:Env,siteId:string,eventType:unknown,callbackInput:string,connectionId:string):Promise<ProviderEventStatus>{
 const type=typeOf(eventType),callback=callbackOf(callbackInput);
 if(powerEventType(type)&&!await powerEventSchemaReady(env)||adBreakEventType(type)&&!await adBreakSchemaReady(env)||shoutoutEventType(type)&&!await shoutoutSchemaReady(env)||hypeProgressType(type)&&!await hypeProgressSchemaReady(env)||goalEventType(type)&&!await goalSchemaReady(env))fail("SCHEMA_UNAVAILABLE");
 const owner=await owned(env,siteId,connectionId),row=await getRow(env,siteId,type);
 if(!row)return publicStatus(type,null,owner);
 assertRow(row,owner,callback);
 if((row.status==="registering"||row.status==="uncertain"||row.status==="deleting")&&Date.now()-row.updated_at<REGISTRATION_TTL)fail("RECONCILE_WAIT");
 const marked=await env.DB.prepare(`UPDATE ${subscriptionTable(type)} SET status='deleting',updated_at=? WHERE site_id=? AND event_type=? AND generation=? AND status=? AND updated_at=?`).bind(Date.now(),siteId,type,row.generation,row.status,row.updated_at).run();
 if(marked.meta.changes!==1)fail("SUBSCRIPTION_CONFLICT");
 const found=await readExact(env,row);
 if(found){
  const url=new URL(HELIX);url.searchParams.set("id",found.id);
  const r=await providerRequest(env,url,"DELETE");
  if(r.status!==204&&r.status!==404)fail("PROVIDER_DELETE_FAILED");
 }
 await env.DB.prepare(`DELETE FROM ${subscriptionTable(type)} WHERE site_id=? AND event_type=? AND generation=? AND status='deleting'`).bind(siteId,type,row.generation).run();
 return publicStatus(type,await getRow(env,siteId,type),owner);
}
async function boundedBody(request:Request):Promise<Uint8Array<ArrayBuffer>>{
 const len=request.headers.get("content-length");if(len!==null&&(!/^\d{1,6}$/u.test(len)||Number(len)>MAX_BODY))fail("BODY_TOO_LARGE");
 if(!request.body)fail("INVALID_PAYLOAD");
 const reader=request.body.getReader(),bytes=new Uint8Array(MAX_BODY);let n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(n+value.byteLength>MAX_BODY){void reader.cancel().catch(()=>undefined);fail("BODY_TOO_LARGE");}bytes.set(value,n);n+=value.byteLength;}}finally{reader.releaseLock();}
 return bytes.subarray(0,n);
}
function payloadVariables(type:ProviderEventType,event:Obj,channel:string):Vars{
 const user=():Vars=>({"user.id":match(event.user_id,USER_ID),"user.display_name":display(event.user_name)});
 if(type==="channel.raid"){
  if(event.to_broadcaster_user_id!==channel)fail("BROADCASTER_MISMATCH");
  const source=match(event.from_broadcaster_user_id,USER_ID);if(source===channel)fail("INVALID_PAYLOAD");
  return {"event.source_channel_id":source,"event.source_user_id":source,"user.id":source,"user.display_name":display(event.from_broadcaster_user_name),"event.viewer_count":count(event.viewers)};
 }
 if(event.broadcaster_user_id!==channel)fail("BROADCASTER_MISMATCH");
 switch(type){
  case TWITCH_GOAL_BEGIN:case TWITCH_GOAL_PROGRESS:case TWITCH_GOAL_END:case TWITCH_HYPE_PROGRESS:case TWITCH_SHOUTOUT_CREATE:case TWITCH_SHOUTOUT_RECEIVE:case TWITCH_AD_BREAK_BEGIN:case TWITCH_BITS_USE:case TWITCH_CUSTOM_POWER_REDEMPTION:return fail("INVALID_PAYLOAD");
  case "channel.follow":return user();
  case "channel.subscribe":return user();
  case "channel.subscription.message":return {...user(),"event.amount":count(event.cumulative_months)};
  case "channel.cheer":{
   if(typeof event.is_anonymous!=="boolean")fail("INVALID_PAYLOAD");
   return {"event.amount":count(event.bits),...(event.is_anonymous?{}:user())};
  }
  case "stream.online":return {"stream.live":true};
  case "stream.offline":return {"stream.live":false};
  case "channel.subscription.gift":{
   // Gift count only, including Twitch matching promotions as Twitch reports.
   // No gifter identity, tier, anonymity flag or cumulative lifetime total.
   if(typeof event.is_anonymous!=="boolean")fail("INVALID_PAYLOAD");
   const total=count(event.total,1_000_000_000);if(total<1)fail("INVALID_PAYLOAD");
   return {"event.amount":total};
  }
  case "channel.hype_train.begin":
  case "channel.hype_train.end":{
   // Shared train totals may include multiple channels; contributors and
   // participant identities, types and other detailed data aren't projected.
   const level=count(event.level,1_000_000);if(level<1)fail("INVALID_PAYLOAD");
   return {"event.amount":count(event.total,1_000_000_000),"event.level":level};
  }
  case TWITCH_NATIVE_REDEMPTION_TRIGGER:{
   const reward=rec(event.reward),amount=count(reward.cost,1_000_000_000);
   if(amount<1)fail("INVALID_PAYLOAD");
   return {"event.reward_id":match(reward.id,ID),"event.amount":amount};
  }
 }
}
function parseProviderTimestamp(value:unknown):number{
 if(typeof value!=="string")fail("INVALID_PAYLOAD");
 const timestamp=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/u.exec(value);
 if(!timestamp)fail("INVALID_PAYLOAD");
 const truncated=timestamp[1]+"."+(timestamp[2]??"").padEnd(3,"0").slice(0,3)+"Z";
 const millis=Date.parse(truncated);
 if(!Number.isFinite(millis)||new Date(millis).toISOString()!==truncated)fail("INVALID_PAYLOAD");
 return millis;
}
async function nativeRedemptionIdentity(siteId:string,channelId:string,event:Obj,variables:Vars):Promise<Readonly<NativeRedemption>>{
 const redemptionId=match(event.id,ID);
 if(typeof event.status!=="string"||!["unknown","unfulfilled","fulfilled","canceled"].includes(event.status))fail("INVALID_PAYLOAD");
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["sanci/native-redemption/v1",siteId,channelId,redemptionId])));
 return Object.freeze({occurrenceId:"redeem_"+hex(new Uint8Array(digest)),rewardId:variables["event.reward_id"] as string,amount:variables["event.amount"] as number,actionable:event.status==="unfulfilled"||event.status==="fulfilled"});
}
async function aggregateIdentity(siteId:string,channelId:string,type:AggregateEventType,event:Obj,variables:Vars,deliveryId:string):Promise<Readonly<AggregateEvent>>{
 // Gift payloads have no event ID distinct from the signed delivery ID.
 // Hype begin/end share a train ID; include type so both transitions can
 // run once, even across a repeated notification with a new message ID.
 const eventId=type==="channel.subscription.gift"?deliveryId:match(event.id,ID);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["sanci/aggregate-event/v1",siteId,channelId,type,eventId])));
 return Object.freeze({occurrenceId:"aggv1_"+hex(new Uint8Array(digest)),amount:variables["event.amount"] as number,level:type==="channel.subscription.gift"?null:variables["event.level"] as number});
}
/** Cryptographically verified projection; raw body is not returned or stored. */
export async function verifyChatbotProviderEvent(request:Request,env:Env,siteId:string,now=Date.now()):Promise<Envelope>{
 if(request.method!=="POST"||!Number.isSafeInteger(now)||now<0)fail("INVALID_PAYLOAD");
 const head=(name:string)=>request.headers.get("Twitch-Eventsub-"+name);
 const type=typeOf(head("Subscription-Type")),version=head("Subscription-Version"),deliveryId=match(head("Message-Id"),ID);
 const rawTimestamp=head("Message-Timestamp")??"";
 const matchSignature=/^sha256=([0-9a-f]{64})$/iu.exec(head("Message-Signature")??"");
 const kind=head("Message-Type");
 if(version!==DEFINITIONS[type].version||!matchSignature||!["webhook_callback_verification","notification","revocation"].includes(kind??""))fail("INVALID_PAYLOAD");
 const occurredAtMs=parseProviderTimestamp(rawTimestamp);
 if(now-occurredAtMs>MAX_AGE||occurredAtMs-now>MAX_FUTURE)fail("STALE");
 const fingerprint=matchSignature[1].toLowerCase();if(!HEX.test(fingerprint))fail("SIGNATURE_INVALID");
 const raw=await boundedBody(request),prefix=new TextEncoder().encode(deliveryId+rawTimestamp),signed=new Uint8Array(prefix.length+raw.length);
 signed.set(prefix);signed.set(raw,prefix.length);
 const managed=isManagedProviderSourceCallbackUrl(request.url);if(managed&&!managedProviderTypeReady(env,type))fail("CALLBACK_INVALID");
 const requestedCallback=callbackOf(new URL(request.url).toString(),true,managed),generation=new URL(requestedCallback).searchParams.get("generation")!;
 const verifiedRoot=providerRoot(env),secret=await deriveChatbotProviderEventSecret(env,siteId,type,generation,managed);
 const sig=Uint8Array.from(fingerprint.match(/../gu)!.map(x=>parseInt(x,16)));
 if(!await crypto.subtle.verify("HMAC",await hmacKey(secret),sig,signed))fail("SIGNATURE_INVALID");
 let body:Obj;try{body=rec(JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(raw)));}catch{fail("INVALID_PAYLOAD");}
 const sub=rec(body.subscription),broadcasterId=conditionChannel(type,sub.condition,managed),transport=rec(sub.transport),callback=callbackOf(transport.callback,true,managed);
 if(sub.type!==type||sub.version!==version||transport.method!=="webhook"||requestedCallback!==callback)fail("PROVIDER_BINDING_MISMATCH");
 const providerSubscriptionId=match(sub.id,ID),base={deliveryId,occurredAtMs,fingerprint,type,providerSubscriptionId,broadcasterId,callback};
 let envelope:Envelope;
 if(kind==="webhook_callback_verification"){
  if(sub.status!=="webhook_callback_verification_pending"||"event" in body)fail("INVALID_PAYLOAD");
  envelope={...base,kind:"challenge",challenge:match(body.challenge,/^[\x21-\x7e]{1,256}$/u)};
 }else if(kind==="revocation"){
  if(!REVOCATIONS.has(String(sub.status))||"challenge" in body||"event" in body)fail("INVALID_PAYLOAD");
  envelope={...base,kind:"revocation"};
 }else{
  if(sub.status!=="enabled"||"challenge" in body)fail("INVALID_PAYLOAD");
  const event=rec(body.event);
  if(goalEventType(type)){
   const started=parseProviderTimestamp(event.started_at),occurred=type===TWITCH_GOAL_BEGIN?started:type===TWITCH_GOAL_END?parseProviderTimestamp(event.ended_at):occurredAtMs;
   if(occurred>occurredAtMs+MAX_FUTURE)fail("INVALID_PAYLOAD");
   const goal=await projectGoal(siteId,broadcasterId,type,event,started,occurred,deliveryId);
   envelope={...base,occurredAtMs:occurred,kind:"event",variables:goalVariables(goal) as Vars,goal};
  }else if(hypeProgressType(type)){
   const started=parseProviderTimestamp(event.started_at),expires=parseProviderTimestamp(event.expires_at);
   const hypeProgress=await projectHypeProgress(siteId,broadcasterId,event,started,expires,occurredAtMs);
   envelope={...base,kind:"event",variables:hypeProgressVariables(hypeProgress) as Vars,hypeProgress};
  }else if(shoutoutEventType(type)){
   const occurred=parseProviderTimestamp(event.started_at);
   if(occurred>occurredAtMs+MAX_FUTURE)fail("INVALID_PAYLOAD");
   const shoutout=await projectShoutout(siteId,broadcasterId,type,event,occurred);
   envelope={...base,occurredAtMs:occurred,kind:"event",variables:shoutoutVariables(shoutout) as Vars,shoutout};
  }else if(adBreakEventType(type)){
   const occurred=parseProviderTimestamp(event.started_at);
   if(occurred>occurredAtMs+MAX_FUTURE)fail("INVALID_PAYLOAD");
   const adBreak=await projectAdBreak(siteId,broadcasterId,event,occurred);
   envelope={...base,occurredAtMs:occurred,kind:"event",variables:adBreakVariables(adBreak) as Vars,adBreak};
  }else if(powerEventType(type)){
   const powerEvent=await projectPowerEvent(siteId,broadcasterId,type,event,deliveryId);
   const occurred=type===TWITCH_CUSTOM_POWER_REDEMPTION?parseProviderTimestamp(event.redeemed_at):occurredAtMs;
   if(occurred>occurredAtMs+MAX_FUTURE)fail("INVALID_PAYLOAD");
   envelope={...base,occurredAtMs:occurred,kind:"event",variables:powerEventVariables(powerEvent) as Vars,powerEvent};
  }else {
  const variables=Object.freeze(payloadVariables(type,event,broadcasterId));
  if(type===TWITCH_NATIVE_REDEMPTION_TRIGGER){
   const redeemedAt=parseProviderTimestamp(event.redeemed_at);
   const nativeRedemption=await nativeRedemptionIdentity(siteId,broadcasterId,event,variables);
   // Original redemption time, rather than a later notification timestamp,
   // fences stale or paused events. Never admit future-dated redemptions.
   if(redeemedAt>occurredAtMs+MAX_FUTURE)fail("INVALID_PAYLOAD");
   envelope={...base,occurredAtMs:redeemedAt,kind:"event",variables,nativeRedemption};
  }else if(aggregateType(type)){
   let occurred=occurredAtMs;
   if(type!=="channel.subscription.gift"){
    const started=parseProviderTimestamp(event.started_at);
    occurred=type==="channel.hype_train.end"?parseProviderTimestamp(event.ended_at):started;
    // Respect original start/end time, even if a channel joins an existing
    // shared Hype Train later. Never replay a transition from before publish.
    if(started<0||occurred<started||occurred>occurredAtMs+MAX_FUTURE)fail("INVALID_PAYLOAD");
   }
   const aggregateEvent=await aggregateIdentity(siteId,broadcasterId,type,event,variables,deliveryId);
   envelope={...base,occurredAtMs:occurred,kind:"event",variables,aggregateEvent};
  }else envelope={...base,kind:"event",variables};
  }
 }
 if(envelope.kind==="event")await rememberSubathonEventFacts(env,siteId,generation,envelope,rec(body.event),verifiedRoot);
 if(managed&&managedProviderTypeReady(env,type)&&verifiedRoot&&verifiedRoot===providerRoot(env)){
  const alert=(()=>{if(env.TWITCH_MANAGED_PROVIDER_OVERLAY_READY!=="enabled"||envelope.kind!=="event")return null;
   const bodyEvent=rec(body.event);
   if(type==="channel.subscribe"&&bodyEvent.is_gift!==false)return null;
   const name=envelope.variables["user.display_name"],amount=envelope.variables["event.amount"];
   const user=typeof name==="string"?normalizeChatbotOverlayDetails({text:name})?.text:undefined;
   if(type==="channel.follow"||type==="channel.subscribe")return Object.freeze(user?{text:user}:{});
   if(type==="channel.raid"){const viewers=envelope.variables["event.viewer_count"];return typeof viewers==="number"&&Number.isSafeInteger(viewers)&&viewers>=1&&viewers<=1_000_000_000?Object.freeze({...(user?{text:user}:{}),amount:viewers}):null;}
   if(type==="channel.cheer"||type==="channel.subscription.gift"){
    if(typeof amount!=="number"||!Number.isSafeInteger(amount)||amount<1||amount>1_000_000_000)return null;
    return Object.freeze(type==="channel.subscription.gift"?{text:"Ajándék feliratkozás",amount}:{...(user?{text:user}:{}),amount});
   }
   return null;
  })();
  managedSourceCallbackProofs.set(envelope,{root:verifiedRoot,proof:Object.freeze({siteId,generation,type:type as ManagedProviderEventType,kind:envelope.kind,providerSubscriptionId:envelope.providerSubscriptionId,broadcasterId:envelope.broadcasterId,callback:envelope.callback,deliveryId:envelope.deliveryId,occurredAtMs:envelope.occurredAtMs,...(envelope.kind==="challenge"?{challenge:envelope.challenge}:{}),...(alert?{alert}:{})})});
 }

 trusted.add(envelope);return Object.freeze(envelope);
}

const noStore={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const response=(status:number)=>new Response(null,{status,headers:noStore});
type Admission={revision:number;bot_user_id:string;active_json:string;updated_at:number};
/** Runtime gate for every provider-originated effect; ordinary command flow
 * execution is unchanged. The caller supplies the identity of a durable run,
 * not any browser input. Missing, revoked, reconnected or cross-tenant
 * subscription/grant fails closed before dispatch. */
export async function providerEventFlowAuthorized(env:Env,identity:FlowRuntimeIdentity):Promise<boolean>{
 const found=await env.DB.prepare("SELECT trigger_json,variables_json FROM chatbot_flow_runs WHERE site_id=? AND run_id=? AND flow_id=? AND occurrence_id=? AND revision=? AND channel_id=? AND bot_user_id=? AND status='active'").bind(identity.siteId,identity.runId,identity.flowId,identity.occurrenceId,identity.revision,identity.channelId,identity.botUserId).first<{trigger_json:string;variables_json:string}>();
 if(!found)return false;
 let kind:unknown,reference:unknown;try{const trigger=rec(JSON.parse(found.trigger_json));kind=trigger.kind;reference=trigger.reference;}catch{return false;}
 if(!CHATBOT_PROVIDER_EVENT_TYPES.includes(kind as ProviderEventType))return true;
 const type=typeOf(kind);
 if(powerEventType(type)&&!await powerEventSchemaReady(env)||adBreakEventType(type)&&!await adBreakSchemaReady(env)||shoutoutEventType(type)&&!await shoutoutSchemaReady(env)||hypeProgressType(type)&&!await hypeProgressSchemaReady(env)||goalEventType(type)&&!await goalSchemaReady(env))return false;
 if((type===TWITCH_NATIVE_REDEMPTION_TRIGGER||type===TWITCH_CUSTOM_POWER_REDEMPTION)&&reference!==undefined&&(typeof reference!=="string"||!ID.test(reference)))return false;
 if((aggregateType(type)||type===TWITCH_BITS_USE||adBreakEventType(type)||shoutoutEventType(type)||hypeProgressType(type)||goalEventType(type))&&reference!==undefined)return false;
 const current=await env.DB.prepare(`SELECT t.id,t.broadcaster_id,t.status,t.scopes_json
  FROM chatbot_provider_event_receipts r JOIN ${subscriptionUnion(type)} p ON p.site_id=r.site_id AND p.event_type=r.event_type AND p.provider_subscription_id=r.provider_subscription_id
  JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
  JOIN chatbot_subscriptions s ON s.site_id=r.site_id AND s.broadcaster_id=r.broadcaster_id AND s.bot_id=r.bot_user_id
  WHERE r.site_id=? AND r.delivery_id=? AND r.revision=? AND r.broadcaster_id=? AND r.bot_user_id=? AND r.event_type=? AND p.status='enabled' AND s.status='enabled'
  ${type===TWITCH_NATIVE_REDEMPTION_TRIGGER?"AND EXISTS(SELECT 1 FROM chatbot_provider_redemption_receipts n WHERE n.site_id=r.site_id AND n.delivery_id=r.delivery_id AND (? IS NULL OR n.reward_id=?))":aggregateType(type)?"AND EXISTS(SELECT 1 FROM chatbot_provider_aggregate_receipts n WHERE n.site_id=r.site_id AND n.delivery_id=r.delivery_id)":powerEventType(type)?`AND EXISTS(SELECT 1 FROM chatbot_provider_power_receipts n WHERE n.site_id=r.site_id AND n.delivery_id=r.delivery_id AND (? IS NULL OR n.reward_id=?) AND json_type(CASE WHEN json_valid(?) THEN ? ELSE 'null' END)='object' AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(?) THEN ? ELSE '{}' END) WHERE NOT ((key='event.amount' AND type='integer' AND value=n.amount) OR (key='event.is_free' AND type=CASE n.is_free WHEN 1 THEN 'true' ELSE 'false' END) OR (key='event.reward_id' AND n.reward_id IS NOT NULL AND type='text' AND value=n.reward_id) OR (key='event.power_up_type' AND n.power_type IS NOT NULL AND type='text' AND value=n.power_type))))`:adBreakEventType(type)?`AND EXISTS(SELECT 1 FROM chatbot_provider_ad_receipts n WHERE n.site_id=r.site_id AND n.delivery_id=r.delivery_id AND json_type(CASE WHEN json_valid(?) THEN ? ELSE 'null' END)='object' AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(?) THEN ? ELSE '{}' END) WHERE COALESCE((key='event.ad_duration_seconds' AND type='integer' AND value=n.duration_seconds) OR (key='event.ad_is_automatic' AND type=CASE n.is_automatic WHEN 1 THEN 'true' ELSE 'false' END),0)=0))`:shoutoutEventType(type)?`AND EXISTS(SELECT 1 FROM chatbot_provider_shoutout_receipts n WHERE n.site_id=r.site_id AND n.delivery_id=r.delivery_id AND json_type(CASE WHEN json_valid(?) THEN ? ELSE 'null' END)='object' AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(?) THEN ? ELSE '{}' END) WHERE COALESCE((key='event.shoutout_channel_id' AND type='text' AND value=n.counterpart_channel_id) OR (key='event.viewer_count' AND type='integer' AND value=n.viewer_count),0)=0))`:hypeProgressType(type)?`AND EXISTS(SELECT 1 FROM chatbot_provider_hype_progress_receipts n WHERE n.site_id=r.site_id AND n.delivery_id=r.delivery_id AND json_type(CASE WHEN json_valid(?) THEN ? ELSE 'null' END)='object' AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(?) THEN ? ELSE '{}' END) WHERE COALESCE((key='event.amount' AND type='integer' AND value=n.total) OR (key='event.level' AND type='integer' AND value=n.level) OR (key='event.hype_progress' AND type='integer' AND value=n.progress) OR (key='event.hype_goal' AND type='integer' AND value=n.goal) OR (key='event.hype_is_shared' AND type=CASE n.is_shared WHEN 1 THEN 'true' ELSE 'false' END),0)=0))`:goalEventType(type)?`AND EXISTS(SELECT 1 FROM chatbot_provider_goal_receipts n WHERE n.site_id=r.site_id AND n.delivery_id=r.delivery_id AND ((r.event_type='channel.goal.end' AND n.achieved IS NOT NULL) OR (r.event_type<>'channel.goal.end' AND n.achieved IS NULL)) AND json_type(CASE WHEN json_valid(?) THEN ? ELSE 'null' END)='object' AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(?) THEN ? ELSE '{}' END) WHERE COALESCE((key='event.goal_type' AND type='text' AND value=n.goal_kind) OR (key='event.goal_current' AND type='integer' AND value=n.current_amount) OR (key='event.goal_target' AND type='integer' AND value=n.target_amount) OR (key='event.goal_achieved' AND n.achieved IS NOT NULL AND type=CASE n.achieved WHEN 1 THEN 'true' ELSE 'false' END),0)=0))`:""}`)
  .bind(identity.siteId,identity.occurrenceId,identity.revision,identity.channelId,identity.botUserId,type,
   ...((type===TWITCH_NATIVE_REDEMPTION_TRIGGER||powerEventType(type))?[reference??null,reference??null]:[]),...((powerEventType(type)||adBreakEventType(type)||shoutoutEventType(type)||hypeProgressType(type)||goalEventType(type))?Array(4).fill(found.variables_json):[])).first<Owner>();
 return scopeOf(current,type);
}
async function ingest(env:Env,siteId:string,row:Row,evt:Extract<Envelope,{kind:"event"}>,now:number):Promise<void>{
 if(!trusted.has(evt)||evt.occurredAtMs>now||now-evt.occurredAtMs>MAX_AGE||evt.nativeRedemption?.actionable===false||evt.powerEvent?.actionable===false||row.status!=="enabled"||row.enabled_at===null||evt.occurredAtMs<row.enabled_at)return;
 const active=await env.DB.prepare(`SELECT c.active_revision AS revision,c.active_json,c.updated_at,b.bot_user_id FROM chatbot_configs c
  JOIN bot_connections b USING(site_id) JOIN chatbot_subscriptions s USING(site_id)
  WHERE c.site_id=? AND c.paused=0 AND c.active_revision IS NOT NULL AND c.active_json IS NOT NULL
    AND b.channel_id=? AND b.status='connected' AND b.bot_user_id<>b.channel_id
    AND s.status='enabled' AND s.broadcaster_id=b.channel_id AND s.bot_id=b.bot_user_id`)
  .bind(siteId,row.broadcaster_id).first<Admission>();
 // Timestamp fence prevents a previously unconsumed paused/disabled event
 // becoming actionable after a later activation. No backlog replay on enable.
 if(!active||evt.occurredAtMs<active.updated_at)return;
 let raw:Obj;try{raw=rec(JSON.parse(active.active_json));}catch{return;}
 if(!Array.isArray(raw.flows)||raw.flows.length>CHATBOT_WORKSPACE_FLOW_LIMIT)return;
 const matches:ChatbotFlowConfig[]=[];
 for(const rawFlow of raw.flows){
  if(!rawFlow||typeof rawFlow!=="object"||Array.isArray(rawFlow))continue;
  const compiled=compileChatbotFlow({...rawFlow,siteId,channelId:row.broadcaster_id,platform:"twitch",revision:active.revision});
  if(compiled.ok&&compiled.config.enabled&&compiled.config.trigger.kind===evt.type&&
     (compiled.config.trigger.reference===undefined||compiled.config.trigger.reference===(evt.nativeRedemption?.rewardId??evt.powerEvent?.rewardId)))matches.push(compiled.config);
 }
 if(!matches.length||matches.length>CHATBOT_PROVIDER_EVENT_MAX_FLOWS||new Set(matches.map(f=>f.id)).size!==matches.length)return;
 const scope=DEFINITIONS[evt.type].requiredScope,occurrenceId=evt.nativeRedemption?.occurrenceId??evt.aggregateEvent?.occurrenceId??evt.powerEvent?.occurrenceId??evt.adBreak?.occurrenceId??evt.shoutout?.occurrenceId??evt.hypeProgress?.occurrenceId??evt.goal?.occurrenceId??evt.deliveryId;
 const detailsTable=evt.nativeRedemption?"chatbot_provider_redemption_receipts":evt.aggregateEvent?"chatbot_provider_aggregate_receipts":evt.powerEvent?"chatbot_provider_power_receipts":evt.adBreak?"chatbot_provider_ad_receipts":evt.shoutout?"chatbot_provider_shoutout_receipts":evt.hypeProgress?"chatbot_provider_hype_progress_receipts":evt.goal?"chatbot_provider_goal_receipts":null;
 // Receipt records only immutable identity, revision and keyed signature.
 // Re-delivery can safely finish missing reservations from the same revision.
 const insert=env.DB.prepare(`INSERT INTO chatbot_provider_event_receipts(site_id,delivery_id,provider_subscription_id,broadcaster_id,bot_user_id,event_type,revision,occurred_at,received_at,fingerprint)
  SELECT ?,?,?,?,?,?,?,?,?,?
  WHERE EXISTS(SELECT 1 FROM chatbot_configs c JOIN ${subscriptionUnion(evt.type)} p USING(site_id)
   JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
   JOIN bot_connections b ON b.site_id=c.site_id AND b.channel_id=t.broadcaster_id
   JOIN chatbot_subscriptions s ON s.site_id=c.site_id AND s.broadcaster_id=b.channel_id AND s.bot_id=b.bot_user_id
   WHERE c.site_id=? AND c.active_revision=? AND c.active_json=? AND c.updated_at=? AND c.paused=0
     AND p.event_type=? AND p.generation=? AND p.provider_subscription_id=? AND p.status='enabled'
     AND t.status='connected' AND t.broadcaster_id=? AND b.status='connected' AND b.bot_user_id=? AND s.status='enabled'
     AND (? IS NULL OR EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE value=? OR value=?)))
  ${detailsTable?`AND NOT EXISTS(SELECT 1 FROM ${detailsTable} WHERE site_id=? AND provider_message_id=? AND delivery_id<>?)`:""}
  ${evt.hypeProgress?"AND NOT EXISTS(SELECT 1 FROM chatbot_provider_hype_progress_receipts WHERE site_id=? AND train_key=? AND total>=? AND delivery_id<>?)":""}
  AND (SELECT count(*) FROM chatbot_provider_event_receipts WHERE site_id=? AND received_at>=?)<?
  AND (SELECT count(*) FROM chatbot_provider_event_receipts WHERE site_id=? AND received_at>=?)<?
  ON CONFLICT DO NOTHING`)
  .bind(siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,now,evt.fingerprint,
  siteId,active.revision,active.active_json,active.updated_at,evt.type,row.generation,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,scope,scope,alternateScope(evt.type),
  ...(detailsTable?[siteId,evt.deliveryId,occurrenceId]:[]),...(evt.hypeProgress?[siteId,evt.hypeProgress.trainKey,evt.hypeProgress.total,occurrenceId]:[]),siteId,now-DAY,LIMIT_DAY,siteId,now-60000,LIMIT_MINUTE);
 if(evt.nativeRedemption){
  // First accepted delivery wins even if Twitch sends another delivery ID for
  // the same redemption. Exact receipt binding + unique message ID prevents
  // a changed signed replay from overwriting reward or cost metadata.
  const native=evt.nativeRedemption,details=env.DB.prepare(`INSERT INTO chatbot_provider_redemption_receipts(site_id,delivery_id,provider_message_id,reward_id,amount)
   SELECT site_id,delivery_id,?,?,? FROM chatbot_provider_event_receipts
   WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?
   ON CONFLICT DO NOTHING`).bind(evt.deliveryId,native.rewardId,native.amount,siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint);
  await env.DB.batch([insert,details]);
 }else if(evt.aggregateEvent){
  const aggregate=evt.aggregateEvent,details=env.DB.prepare(`INSERT INTO chatbot_provider_aggregate_receipts(site_id,delivery_id,provider_message_id,amount,level)
   SELECT site_id,delivery_id,?,?,? FROM chatbot_provider_event_receipts
   WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?
   ON CONFLICT DO NOTHING`).bind(evt.deliveryId,aggregate.amount,aggregate.level,siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint);
  await env.DB.batch([insert,details]);
 }else if(evt.powerEvent){
  const power=evt.powerEvent,details=env.DB.prepare(`INSERT INTO chatbot_provider_power_receipts(site_id,delivery_id,provider_message_id,amount,reward_id,power_type,is_free)
   SELECT site_id,delivery_id,?,?,?,?,? FROM chatbot_provider_event_receipts
   WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?
   ON CONFLICT DO NOTHING`).bind(evt.deliveryId,power.amount,power.rewardId,power.powerType,power.free?1:0,siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint);
  await env.DB.batch([insert,details]);
 }else if(evt.adBreak){
  const ad=evt.adBreak,details=env.DB.prepare(`INSERT INTO chatbot_provider_ad_receipts(site_id,delivery_id,provider_message_id,duration_seconds,is_automatic)
   SELECT site_id,delivery_id,?,?,? FROM chatbot_provider_event_receipts
   WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?
   ON CONFLICT DO NOTHING`).bind(evt.deliveryId,ad.duration,ad.automatic?1:0,siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint);
  await env.DB.batch([insert,details]);
 }else if(evt.shoutout){
  const so=evt.shoutout,details=env.DB.prepare(`INSERT INTO chatbot_provider_shoutout_receipts(site_id,delivery_id,provider_message_id,counterpart_channel_id,viewer_count)
   SELECT site_id,delivery_id,?,?,? FROM chatbot_provider_event_receipts
   WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?
   ON CONFLICT DO NOTHING`).bind(evt.deliveryId,so.counterpartId,so.viewerCount,siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint);
  await env.DB.batch([insert,details]);
 }else if(evt.hypeProgress){
  const h=evt.hypeProgress,details=env.DB.prepare(`INSERT INTO chatbot_provider_hype_progress_receipts(site_id,delivery_id,provider_message_id,train_key,total,level,progress,goal,is_shared)
   SELECT site_id,delivery_id,?,?,?,?,?,?,? FROM chatbot_provider_event_receipts
   WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?
   ON CONFLICT DO NOTHING`).bind(evt.deliveryId,h.trainKey,h.total,h.level,h.progress,h.goal,h.shared?1:0,siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint);
  await env.DB.batch([insert,details]);
 }else if(evt.goal){
  const g=evt.goal,details=env.DB.prepare(`INSERT INTO chatbot_provider_goal_receipts(site_id,delivery_id,provider_message_id,goal_key,goal_kind,current_amount,target_amount,achieved)
   SELECT site_id,delivery_id,?,?,?,?,?,? FROM chatbot_provider_event_receipts
   WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?
   ON CONFLICT DO NOTHING`).bind(evt.deliveryId,g.goalKey,g.kind,g.current,g.target,g.achieved===null?null:g.achieved?1:0,siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint);
  await env.DB.batch([insert,details]);
 }else await insert.run();
 const receipt=await env.DB.prepare(`SELECT 1 FROM chatbot_provider_event_receipts WHERE site_id=? AND delivery_id=? AND provider_subscription_id=? AND broadcaster_id=? AND bot_user_id=? AND event_type=? AND revision=? AND occurred_at=? AND fingerprint=?`)
 .bind(siteId,occurrenceId,evt.providerSubscriptionId,evt.broadcasterId,active.bot_user_id,evt.type,active.revision,evt.occurredAtMs,evt.fingerprint).first();
 if(!receipt)return;
 for(const f of matches)await createChatbotFlowRun(env.DB,{siteId,channelId:evt.broadcasterId,flowId:f.id,verified:true,trigger:f.trigger,occurrenceId,occurredAtMs:evt.occurredAtMs,variables:evt.variables},now);
}
/** Public canonical-site webhook; only a verified exact tenant binding grants
 * challenge or event delivery. No provider API calls during ingress. */
export async function chatbotProviderEventsWebhook(request:Request,env:Env,siteId:string,now=Date.now(),subathonOnly=false):Promise<Response>{
 if(request.method!=="POST")return response(405);
 if(!ID.test(siteId))return response(403);
 let evt:Envelope;
 try{evt=await verifyChatbotProviderEvent(request,env,siteId,now);}catch(cause){
  const code=cause instanceof Error?cause.message:"";
  return response(code.endsWith("SECRET_UNAVAILABLE")?503:code.endsWith("BODY_TOO_LARGE")?413:403);
 }
 try{
  if(subathonOnly&&(env.CREATOR_SUBATHON_EVENT_READY!=="enabled"||!Object.hasOwn(SUBATHON_EVENT_SCOPE,evt.type)||evt.kind==="challenge"))return response(403);
  if(powerEventType(evt.type)&&!await powerEventSchemaReady(env)||adBreakEventType(evt.type)&&!await adBreakSchemaReady(env)||shoutoutEventType(evt.type)&&!await shoutoutSchemaReady(env)||hypeProgressType(evt.type)&&!await hypeProgressSchemaReady(env)||goalEventType(evt.type)&&!await goalSchemaReady(env))return response(503);
  const row=await getRow(env,siteId,evt.type);
  if(!row||row.callback!==evt.callback||row.broadcaster_id!==evt.broadcasterId)return response(403);
  const registering=(row.status==="registering"||row.status==="uncertain")&&now>=row.updated_at&&now-row.updated_at<=REGISTRATION_TTL;
  const bound=row.provider_subscription_id===evt.providerSubscriptionId;
  if(evt.kind==="challenge"){
   if(!(registering&&(!row.provider_subscription_id||bound))&&!(bound&&(row.status==="webhook_callback_verification_pending"||row.status==="enabled")))return response(403);
   const owner=await ownerRow(env,siteId);
   if(!owner||owner.id!==row.connection_id||owner.broadcaster_id!==row.broadcaster_id||!scopeOf(owner,evt.type))return response(403);
   const chat=await env.DB.prepare("SELECT 1 FROM bot_connections b JOIN chatbot_subscriptions s USING(site_id) WHERE b.site_id=? AND b.status='connected' AND b.channel_id=? AND s.broadcaster_id=b.channel_id AND s.bot_id=b.bot_user_id AND s.status='enabled'").bind(siteId,row.broadcaster_id).first();
   if(!chat)return response(403);
   const result=await env.DB.prepare(`UPDATE ${subscriptionTable(evt.type)} SET provider_subscription_id=?,status='enabled',enabled_at=coalesce(enabled_at,?),updated_at=? WHERE site_id=? AND event_type=? AND generation=? AND (provider_subscription_id IS NULL OR provider_subscription_id=?) AND status IN ('registering','uncertain','webhook_callback_verification_pending','enabled')`).bind(evt.providerSubscriptionId,now,now,siteId,evt.type,row.generation,evt.providerSubscriptionId).run();
   return result.meta.changes===1?new Response(evt.challenge,{status:200,headers:{...noStore,"Content-Type":"text/plain; charset=utf-8"}}):response(403);
  }
  if(!bound)return response(403);
  if(evt.kind==="revocation"){
   await env.DB.prepare(`UPDATE ${subscriptionTable(evt.type)} SET status=CASE WHEN status='deleting' THEN 'deleting' ELSE 'revoked' END,updated_at=? WHERE site_id=? AND event_type=? AND generation=? AND provider_subscription_id=?`).bind(now,siteId,evt.type,row.generation,evt.providerSubscriptionId).run();
   return response(204);
  }
  if(row.status!=="enabled")return response(204);
  const owner=await ownerRow(env,siteId);
  if(!owner||owner.id!==row.connection_id||owner.broadcaster_id!==row.broadcaster_id||!scopeOf(owner,evt.type))return response(204);
  if(env.CREATOR_SUBATHON_EVENT_READY==="enabled"&&readVerifiedSubathonEventFacts(env,siteId,evt)){
   const {applyVerifiedSubathonEvent}=await import("./community-subathon-event-runtime");
   await applyVerifiedSubathonEvent(env,siteId,request,evt,now);
  }
  if(!subathonOnly)await ingest(env,siteId,row,evt,now);
  return response(204);
 }catch{return response(503);}
}
export async function purgeChatbotProviderEventReceipts(env:Env,now=Date.now()):Promise<number>{
 if(!Number.isSafeInteger(now)||now<0)return 0;
 // Flow run lifetime is one day; receipts stay beyond seven-day retention of
 // results/dedup and contain no user payload. Limit each scheduled deletion.
 const result=await env.DB.prepare("DELETE FROM chatbot_provider_event_receipts WHERE rowid IN (SELECT rowid FROM chatbot_provider_event_receipts WHERE received_at<? LIMIT 600)").bind(now-8*DAY).run();
 return result.meta.changes;
}
