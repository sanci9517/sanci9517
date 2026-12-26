/** Native correlated stream transition -> one managed chat response.
 * Input is the already verified retained native projection; no synthetic
 * chat user, fabricated timer, raw payload or provider-effect retry. */
import type {Env} from "../types/env";
import type {TwitchEventSubProjection} from "./twitch-eventsub-webhook";
import {nativeAttemptIdentity,readyNativeEventSubAttempt,type NativeEventSubAttempt} from "./twitch-native-eventsub-correlation";
import {managedStreamType,managedStreamFlowFlag,managedStreamRuleReady,type ManagedStreamType} from "./twitch-managed-bot-stream-rules";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedCommandBindingMatches,managedModerationActivationCTEs,readManagedCommandActivation} from "./twitch-managed-bot-command-activation";
import {managedRegistrationAvailability} from "./twitch-managed-bot-registration-service";
import {readManagedRegistrationPreflight} from "./twitch-managed-bot-registration-preflight";
import {verifyManagedRegistrationCurrentGrant} from "./twitch-managed-bot-registration-recovery";
import {getTwitchBotAppToken,readTwitchBotChatSubscription} from "./twitch-chatbot-oauth";
import {readExactTwitchEventSubSubscription} from "./twitch-eventsub";
import {sendTwitchChatbotMessage} from "./twitch-chatbot-sender";
import {requestHostSiteBinding} from "./site-domain";
type ReceiptStatus="sent"|"dropped"|"rejected"|"rate_limited"|"uncertain"|"cancelled";
const WINDOW=30_000,DAY=86_400_000,ID=/^[\x21-\x2b\x2d-\x7e]{1,128}$/u;
const hex=(data:Uint8Array)=>Array.from(data,x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(input:string)=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(input))));
const flags=(env:Env,siteId:string)=>managedStreamFlowFlag(env)&&managedTenantRuntimeAllowed(env,siteId)&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY==="enabled"&&managedRegistrationAvailability(env)==="ready";
/** Called only after the native callback has inserted a new exact signed receipt.
 * It remains fail-closed when no schema/correlation or eligible release exists. */
export async function prepareManagedNativeStreamReply(env:Env,attempt:NativeEventSubAttempt,messageId:string,projection:TwitchEventSubProjection,now=Date.now()):Promise<(()=>Promise<void>)|null>{
 try{
  const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
  const {siteId,eventType,connectionId,broadcasterId,clientId,callbackUrl}=attempt;
  if(!flags(env,siteId)||!readyNativeEventSubAttempt(attempt)||!managedStreamType(eventType)||projection.eventType!==eventType||projection.broadcasterId!==broadcasterId||!ID.test(messageId)||env.TWITCH_CLIENT_ID!==clientId)return null;
  const occurredAt=Date.parse(projection.occurredAt);
  if(!Number.isSafeInteger(occurredAt)||!Number.isSafeInteger(now)||occurredAt<attempt.submittedAtMs||occurredAt>now||now-occurredAt>=60_000)return null;
  const streamId=projection.event.streamId;
  if(eventType==="stream.online"&&(projection.event.streamType!=="live"||typeof streamId!=="string"||!ID.test(streamId)))return null;
  const bound=requestHostSiteBinding(new Request(callbackUrl),env),nativeSecret=env.TWITCH_EVENTSUB_SECRET;
  if(!bound||bound.siteId!==siteId||!nativeSecret)return null;
  const active=await readManagedCommandActivation(env.DB,siteId,actualNow());
  if(!active||active.registration.channelConnectionId!==connectionId||active.registration.channelUserId!==broadcasterId||!managedCommandBindingMatches(env,active.registration)||occurredAt<active.activatedAtMs||
   !await managedStreamRuleReady(env,siteId,broadcasterId,connectionId,eventType))return null;
  const rule=active.streamRules.find(r=>r.type===eventType);if(!rule)return null;
  const r=active.registration,subscription=attempt.createSubscriptionId;
  const key=await hash(JSON.stringify([siteId,broadcasterId,eventType,eventType==="stream.online"?streamId:messageId]));
  const nonce=hex(crypto.getRandomValues(new Uint8Array(32))),eventJson=JSON.stringify(projection.event),identity=nativeAttemptIdentity(attempt,"n.");
  const reservedAt=actualNow(),lease=reservedAt+WINDOW;
  if(reservedAt-occurredAt>=60_000)return null;
  const fresh=()=>{const current=requestHostSiteBinding(new Request(callbackUrl),env);return flags(env,siteId)&&env.TWITCH_EVENTSUB_SECRET===nativeSecret&&managedCommandBindingMatches(env,r)&&current?.siteId===siteId&&current.hostname===bound.hostname&&current.requiresVerifiedDomain===bound.requiresVerifiedDomain&&actualNow()<lease;};
  if(!fresh())return null;
  // Include exact persisted native projection and current correlated attempt,
  // not merely a channel status or a claimed provider type.
  const nativeSql=`EXISTS(SELECT 1 FROM twitch_eventsub_events e JOIN twitch_native_eventsub_attempts n ON n.site_id=e.site_id
    AND n.attempt_id=e.correlation_attempt_id AND n.connection_id=e.correlation_connection_id AND n.create_subscription_id=e.correlation_subscription_id
    WHERE ${identity.sql} AND n.state='submitted' AND n.create_subscription_id=? AND n.challenge_subscription_id=? AND n.challenge_delivery_id IS NOT NULL
    AND e.message_id=? AND e.event_type=? AND e.broadcaster_id=? AND e.occurred_at=? AND e.event_json=?
    AND (?=0 OR EXISTS(SELECT 1 FROM site_domains d WHERE d.site_id=e.site_id AND d.hostname=? AND d.status='verified' AND d.verified_at IS NOT NULL)))`;
  const nativeArgs=[...identity.values,subscription,subscription,messageId,eventType,broadcasterId,projection.occurredAt,eventJson,bound.requiresVerifiedDomain?1:0,bound.hostname];
  const activation=managedModerationActivationCTEs(active,reservedAt);if(!activation||!fresh())return null;
  // Per-site transition rate in addition to the three-ledger global SQLite
  // triggers; ignored occurrences are durable and do not consume send quota.
  const inserted=await env.DB.prepare(`WITH ${activation.ctes}, permitted AS MATERIALIZED(SELECT CASE WHEN
      (SELECT count(*) FROM twitch_managed_stream_receipts WHERE site_id=? AND reserved_at_ms>=? AND state<>'ignored')<20
      AND NOT EXISTS(SELECT 1 FROM twitch_managed_stream_receipts WHERE site_id=? AND event_type=? AND reserved_at_ms>=? AND state<>'ignored')
      THEN 'reserved' ELSE 'ignored' END AS state)
    INSERT INTO twitch_managed_stream_receipts(site_id,channel_user_id,event_type,native_message_id,native_attempt_id,native_subscription_id,occurrence_key,attempt_id,activation_version,draft_revision,rule_id,nonce,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,p.state,?,?,?,?,CASE WHEN p.state='ignored' THEN ? ELSE NULL END FROM permitted p
    WHERE EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND ${nativeSql}
      AND (SELECT count(*) FROM twitch_managed_stream_receipts WHERE site_id=? AND reserved_at_ms>=?)<200
    ON CONFLICT DO NOTHING RETURNING nonce,state`)
    .bind(...activation.values,siteId,reservedAt-DAY,siteId,eventType,reservedAt-60_000,siteId,broadcasterId,eventType,messageId,attempt.attemptId,subscription,key,r.attemptId,active.activationVersion,active.draftRevision,rule.id,nonce,occurredAt,reservedAt,lease,reservedAt+2*DAY,reservedAt,...nativeArgs,siteId,reservedAt-DAY).first<{nonce:string;state:string}>();
  if(inserted?.nonce!==nonce||inserted.state!=="reserved")return null;
  let used=false;
  return async()=>{
   if(used)return;used=true;
   let status:ReceiptStatus="cancelled";
   try{
    if(!fresh())return;
    const proof=await readManagedRegistrationPreflight(env,siteId,fetch,actualNow());
    if(!proof.ok||!await verifyManagedRegistrationCurrentGrant(env.DB,r,proof.snapshot,proof.grant,actualNow())||!fresh())return;
    const native=await readExactTwitchEventSubSubscription({TWITCH_CLIENT_ID:env.TWITCH_CLIENT_ID,TWITCH_CLIENT_SECRET:env.TWITCH_CLIENT_SECRET,broadcasterId,subscriptionId:subscription,callbackUrl,beforeRead:async()=>{if(!fresh())throw Error("MANAGED_STREAM_DEADLINE");}});
    if(native?.status!=="enabled"||native.type!==eventType||native.version!=="1"||!fresh())return;
    const appToken=await getTwitchBotAppToken(env);
    if(!fresh())return;
    const chat=await readTwitchBotChatSubscription({env,broadcasterId,botUserId:r.botUserId,callback:r.callback,subscriptionId:r.subscriptionId!,beforeProviderRequest:async()=>fresh()});
    if(chat?.status!=="enabled"||!fresh()||!await verifyManagedRegistrationCurrentGrant(env.DB,r,proof.snapshot,proof.grant,actualNow()))return;
    const final=managedModerationActivationCTEs(active,actualNow());if(!final||!fresh())return;
    const claim=await env.DB.prepare(`WITH ${final.ctes} UPDATE twitch_managed_stream_receipts SET state='sending'
      WHERE site_id=? AND nonce=? AND state='reserved' AND lease_until_ms>? AND EXISTS(SELECT 1 FROM moderation_exact)
       AND EXISTS(SELECT 1 FROM moderation_live) AND ${nativeSql} RETURNING nonce,state`)
      .bind(...final.values,siteId,nonce,actualNow(),...nativeArgs).first<{nonce:string;state:string}>();
    if(claim?.nonce!==nonce||claim.state!=="sending"||!fresh())return;
    status="uncertain";
    const result=await sendTwitchChatbotMessage({clientId:r.clientId,accessToken:appToken,broadcasterId,botId:r.botUserId,botScopes:proof.grant.botScopes,broadcasterScopes:proof.grant.channelScopes,message:rule.message});status=result.status;
   }catch{/* no retry, no raw provider data */}
   finally{try{await env.DB.prepare("UPDATE twitch_managed_stream_receipts SET state=?,finalized_at_ms=? WHERE site_id=? AND nonce=? AND state IN ('reserved','sending')").bind(status,actualNow(),siteId,nonce).run();}catch{/* durable one-shot blocker */}}
  };
 }catch{return null;}
}
export async function purgeManagedStreamReceipts(env:Env,siteId:string,now=Date.now()):Promise<void>{
 if(!managedStreamFlowFlag(env))return;
 try{await env.DB.prepare("DELETE FROM twitch_managed_stream_receipts WHERE rowid IN (SELECT rowid FROM twitch_managed_stream_receipts WHERE site_id=? AND expires_at_ms<=? ORDER BY expires_at_ms LIMIT 200)").bind(siteId,now).run();}catch{/* optional stage */}
}
