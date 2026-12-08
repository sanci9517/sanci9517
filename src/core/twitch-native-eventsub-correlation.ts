import {normalizeTwitchEventSubCallbackUrl,normalizeTwitchEventSubType,TWITCH_EVENTSUB_VERSIONS} from "./twitch-eventsub.ts";
import type {Env} from "../types/env.ts";

type Type=keyof typeof TWITCH_EVENTSUB_VERSIONS;
type State="submitted"|"blocked"|"revoked"|"delete_pending"|"deleted";
export type NativeEventSubAttempt={
 siteId:string;eventType:Type;attemptId:string;connectionId:string;broadcasterId:string;callbackUrl:string;clientId:string;submittedAtMs:number;
 state:State;createSubscriptionId:string|null;challengeSubscriptionId:string|null;challengeDeliveryId:string|null;
};
export type SqlFence={sql:string;values:readonly (string|number|null)[]};
const ID=/^[A-Za-z0-9_-]{1,128}$/u,UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/iu,SUB=/^[A-Za-z0-9-]{1,80}$/u;
const CLIENT=/^[A-Za-z0-9_.-]{1,2048}$/u,ROOT=/^[\x21-\x7e]{32,100}$/u,USER=/^\d{1,32}$/u,DELIVERY=/^[\x21-\x2b\x2d-\x7e]{1,128}$/u;
const safe=(v:unknown,re:RegExp):v is string=>typeof v==="string"&&re.test(v);
export const nativeEventSubCorrelationReady=(env:Env)=>env.TWITCH_EVENTSUB_CORRELATION_READY==="enabled";
export const NATIVE_EVENTSUB_ATTEMPT_LEASE=120_000;
function tuple(a:NativeEventSubAttempt){
 if(!a||!safe(a.siteId,ID)||!normalizeTwitchEventSubType(a.eventType)||!safe(a.attemptId,UUID)||!safe(a.connectionId,ID)||!safe(a.broadcasterId,USER)||
  typeof a.callbackUrl!=="string"||a.callbackUrl.length>2048||normalizeTwitchEventSubCallbackUrl(a.callbackUrl)!==a.callbackUrl||!safe(a.clientId,CLIENT)||
  !Number.isSafeInteger(a.submittedAtMs)||a.submittedAtMs<0)throw Error("TWITCH_EVENTSUB_CORRELATION_INVALID");
 return ["sanci-native-eventsub-v1",a.siteId,a.eventType,TWITCH_EVENTSUB_VERSIONS[a.eventType],a.attemptId,a.connectionId,a.broadcasterId,a.callbackUrl,a.clientId,a.submittedAtMs];
}
export async function deriveNativeEventSubSecret(root:string,a:NativeEventSubAttempt):Promise<string>{
 if(!safe(root,ROOT))throw Error("TWITCH_EVENTSUB_NOT_CONFIGURED");
 const encoder=new TextEncoder(),key=await crypto.subtle.importKey("raw",encoder.encode(root),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const bits=new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(JSON.stringify(tuple(a)))));
 return Array.from(bits,b=>b.toString(16).padStart(2,"0")).join("");
}
const columns=`site_id AS siteId,event_type AS eventType,attempt_id AS attemptId,connection_id AS connectionId,broadcaster_id AS broadcasterId,
 callback_url AS callbackUrl,client_id AS clientId,submitted_at_ms AS submittedAtMs,state,
 create_subscription_id AS createSubscriptionId,challenge_subscription_id AS challengeSubscriptionId,challenge_delivery_id AS challengeDeliveryId`;
function validated(a:NativeEventSubAttempt):NativeEventSubAttempt{
 tuple(a);
 if(!["submitted","blocked","revoked","delete_pending","deleted"].includes(a.state)||
  !(a.createSubscriptionId===null||safe(a.createSubscriptionId,SUB))||
  !(a.challengeSubscriptionId===null||safe(a.challengeSubscriptionId,SUB))||
  !(a.challengeDeliveryId===null||safe(a.challengeDeliveryId,DELIVERY))||
  ((a.challengeSubscriptionId===null)!==(a.challengeDeliveryId===null))||
  (a.state==="submitted"&&a.createSubscriptionId&&a.challengeSubscriptionId&&a.createSubscriptionId!==a.challengeSubscriptionId))
  throw Error("TWITCH_EVENTSUB_CORRELATION_INVALID");
 return a;
}
export async function readNativeEventSubAttempt(env:Env,siteId:string,eventType:Type):Promise<NativeEventSubAttempt|null>{
 const row=await env.DB.prepare(`SELECT ${columns} FROM twitch_native_eventsub_attempts WHERE site_id=? AND event_type=? LIMIT 1`).bind(siteId,eventType).first<NativeEventSubAttempt>();
 return row?validated(row):null;
}
export function readyNativeEventSubAttempt(a:NativeEventSubAttempt|null):a is NativeEventSubAttempt&{createSubscriptionId:string;challengeSubscriptionId:string}{
 return !!a&&a.state==="submitted"&&a.createSubscriptionId!==null&&a.createSubscriptionId===a.challengeSubscriptionId&&a.challengeDeliveryId!==null;
}
export function nativeAttemptIdentity(a:NativeEventSubAttempt,alias=""):SqlFence{
 tuple(a); // aliases are fixed internal literals
 const cols=["site_id","event_type","attempt_id","connection_id","broadcaster_id","callback_url","client_id","submitted_at_ms"];
 return {sql:cols.map(k=>alias+k+"=?").join(" AND "),values:[a.siteId,a.eventType,a.attemptId,a.connectionId,a.broadcasterId,a.callbackUrl,a.clientId,a.submittedAtMs]};
}
export async function reserveNativeEventSubAttempt(env:Env,a:NativeEventSubAttempt,fence:SqlFence):Promise<boolean>{
 const key=nativeAttemptIdentity(a);
 const result=await env.DB.prepare(`INSERT INTO twitch_native_eventsub_attempts
   (site_id,event_type,attempt_id,connection_id,broadcaster_id,callback_url,client_id,submitted_at_ms,state)
   SELECT ?,?,?,?,?,?,?,?,'submitted' WHERE ${fence.sql}
   ON CONFLICT(site_id,event_type) DO UPDATE SET attempt_id=excluded.attempt_id,connection_id=excluded.connection_id,
   broadcaster_id=excluded.broadcaster_id,callback_url=excluded.callback_url,client_id=excluded.client_id,submitted_at_ms=excluded.submitted_at_ms,
   state='submitted',create_subscription_id=NULL,challenge_subscription_id=NULL,challenge_delivery_id=NULL
   -- A new grant may replace only a known old registration, not an
   -- ambiguous pending delete/challenge-only/blocked result. Same-epoch
   -- terminal recreation needs its own future protocol.
   WHERE twitch_native_eventsub_attempts.connection_id<>excluded.connection_id AND
     (twitch_native_eventsub_attempts.state IN ('revoked','deleted') OR
      (twitch_native_eventsub_attempts.state='submitted' AND create_subscription_id IS NOT NULL AND
       create_subscription_id=challenge_subscription_id AND challenge_delivery_id IS NOT NULL))`)
   .bind(...key.values,...fence.values).run();
 return result.meta?.changes===1;
}
/** Create and challenge can arrive in either order. An inconsistent signed
 * proof freezes the attempt instead of rebinding to a different provider ID.
 * No raw payload, root/derived secret, token, or challenge text is stored. */
export async function observeNativeEventSubProof(env:Env,a:NativeEventSubAttempt,source:"create"|"challenge",id:string,delivery:string|null,fence:SqlFence):Promise<boolean>{
 if(!safe(id,SUB)||source==="challenge"&&!safe(delivery,DELIVERY))return false;
 const key=nativeAttemptIdentity(a),column=source==="create"?"create_subscription_id":"challenge_subscription_id";
 const conflict=`(create_subscription_id IS NOT NULL AND create_subscription_id<>?) OR (challenge_subscription_id IS NOT NULL AND challenge_subscription_id<>?)`;
 const challengeConflict=source==="challenge"?" OR (challenge_delivery_id IS NOT NULL AND challenge_delivery_id<>?)":"";
 const setDelivery=source==="challenge"?`,challenge_delivery_id=CASE WHEN ${conflict}${challengeConflict} THEN challenge_delivery_id ELSE COALESCE(challenge_delivery_id,?) END`:"";
 const mismatch=[id,id,...(source==="challenge"?[delivery]:[])];
 const result=await env.DB.prepare(`UPDATE twitch_native_eventsub_attempts SET state=CASE WHEN ${conflict}${challengeConflict} THEN 'blocked' ELSE state END,
  ${column}=CASE WHEN ${conflict}${challengeConflict} THEN ${column} ELSE COALESCE(${column},?) END${setDelivery}
  WHERE ${key.sql} AND state='submitted' AND ${fence.sql}
  RETURNING state`).bind(...mismatch,...mismatch,id,...(source==="challenge"?[...mismatch,delivery]:[]),...key.values,...fence.values).first<{state:State}>();
 return result?.state==="submitted";
}
export async function markNativeEventSubTerminal(env:Env,a:NativeEventSubAttempt,next:"revoked"|"delete_pending"|"deleted",id:string,fence:SqlFence):Promise<boolean>{
 if(!safe(id,SUB))return false;
 const key=nativeAttemptIdentity(a),from=next==="deleted"?"delete_pending":"submitted";
 const result=await env.DB.prepare(`UPDATE twitch_native_eventsub_attempts SET state=? WHERE ${key.sql}
  AND (state=? OR (state IN ('delete_pending','revoked') AND ?='revoked') OR (state='revoked' AND ?='deleted'))
  AND (create_subscription_id=? OR challenge_subscription_id=?)
  AND (create_subscription_id IS NULL OR create_subscription_id=?) AND (challenge_subscription_id IS NULL OR challenge_subscription_id=?)
  AND ${fence.sql}`).bind(next,...key.values,from,next,next,id,id,id,id,...fence.values).run();
 return result.meta?.changes===1;
}
