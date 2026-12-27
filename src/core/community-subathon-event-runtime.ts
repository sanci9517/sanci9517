import type {Env} from "../types/env";
import {subathonEventReady,readSubathonEventSchemas,subathonEventSchemaFence} from "./community-subathon-event-store";
import {isManagedProviderSourceCallbackUrl} from "./twitch-managed-provider-source-model";
import {readVerifiedSubathonEventFacts} from "./chatbot-provider-events";
import {subathonDigest} from "./community-subathon-clock-store";
import {decideSubathonEventAdd,type SubathonEventRates} from "./community-subathon-event-policy";
import {validSubathonClock,type SubathonClock} from "./community-subathon-clock";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {requestHostSiteBinding,resolvedRequestSite} from "./site-domain";
type VerifiedEnvelope={kind:"event";type:string;deliveryId:string;providerSubscriptionId:string;broadcasterId:string;callback:string;fingerprint:string;occurredAtMs:number};
type RunRow={grant_version:number;start_version:number;connection_id:string;channel_id:string;channel_generation:string;actor_id:string;actor_session_hash:string;actor_origin:string;rate_seconds:number;grant_at:number;expires_at:number;current_start:number;last_transition:number;version:number;state:SubathonClock["state"];cap_ms:number;allocated_ms:number;remaining_ms:number;recorded_at_ms:number;deadline_ms:number|null};
const digest=(s:string)=>/^[a-f0-9]{64}$/u.test(s);
const providerID=(s:string)=>/^[A-Za-z0-9_-]{1,128}$/u.test(s);
const requestUUID=(hash:string)=>hash.slice(0,8)+"-"+hash.slice(8,12)+"-4"+hash.slice(13,16)+"-a"+hash.slice(17,20)+"-"+hash.slice(20,32);
/** Existing exact verified callback only; no provider read/send, payment,
 * chat, point or overlay action. Receipt insert and clock addition are one
 * SQLite statement. No replay on duplicate, CAS conflict or uncertain error.
 * An independently consented current admin's exact grant is still required. */
export async function applyVerifiedSubathonEvent(env:Env,site:string,request:Request,value:unknown,now=Date.now()):Promise<void>{
 if(!subathonEventReady(env,site))return;
 try{
  const verified=readVerifiedSubathonEventFacts(env,site,value);if(!verified)return;
  const evt=value as VerifiedEnvelope,started=Date.now(),current=()=>now+Math.max(0,Date.now()-started);
  if(evt.kind!=="event"||evt.type!==verified.facts.type||!providerID(evt.deliveryId)||!providerID(evt.providerSubscriptionId)||!digest(evt.fingerprint)||!digest(verified.keyHash)||!Number.isSafeInteger(evt.occurredAtMs)||evt.occurredAtMs>now||now-evt.occurredAtMs>=60000)return;
  const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env),origin=new URL(request.url).origin;
  if(!host||host.siteId!==site||resolved?.siteId!==site||request.url!==evt.callback||request.method!=="POST")return;
  const schemas=await readSubathonEventSchemas(env);if(!schemas)return;const sf=subathonEventSchemaFence(schemas);
  const grant=await env.DB.prepare(`SELECT g.version AS grant_version,g.start_version,g.connection_id,g.channel_id,g.channel_generation,g.actor_id,g.actor_session_hash,g.actor_origin,g.rate_seconds,g.recorded_at_ms AS grant_at,g.expires_at_ms AS expires_at,
   (SELECT max(v.version) FROM community_subathon_clock_events v WHERE v.site_id=g.site_id AND v.connection_id=g.connection_id AND v.channel_generation=g.channel_generation AND v.action='start') AS current_start,
   (SELECT max(v.recorded_at_ms) FROM community_subathon_clock_events v WHERE v.site_id=g.site_id AND v.connection_id=g.connection_id AND v.channel_generation=g.channel_generation AND v.version>=g.start_version AND v.action IN ('start','pause','resume')) AS last_transition,
   e.version,e.state,e.cap_ms,e.allocated_ms,e.remaining_ms,e.recorded_at_ms,e.deadline_ms
   FROM community_subathon_event_grants g JOIN community_subathon_clock_events e ON e.site_id=g.site_id AND e.connection_id=g.connection_id AND e.channel_generation=g.channel_generation AND e.channel_id=g.channel_id AND e.version=(SELECT max(p.version) FROM community_subathon_clock_events p WHERE p.site_id=g.site_id AND p.connection_id=g.connection_id AND p.channel_generation=g.channel_generation)
   WHERE g.site_id=? AND g.event_type=? AND g.version=(SELECT max(x.version) FROM community_subathon_event_grants x WHERE x.site_id=g.site_id AND x.event_type=g.event_type) AND g.state='prepared' AND g.provider_subscription_id=? AND g.provider_generation=? AND g.provider_callback=? AND g.provider_key_hash=? AND g.channel_id=? AND g.actor_origin=? AND g.recorded_at_ms<=? AND g.expires_at_ms>? AND ${sf.sql}
    AND NOT EXISTS(SELECT 1 FROM community_subathon_event_receipts r WHERE r.site_id=g.site_id AND r.provider_message_id=?) LIMIT 1`).bind(site,evt.type,evt.providerSubscriptionId,verified.generation,evt.callback,verified.keyHash,evt.broadcasterId,origin,evt.occurredAtMs,now,...sf.args,evt.deliveryId).first<RunRow>();
  if(!grant||grant.start_version!==grant.current_start||grant.actor_origin!==origin||!grant.actor_id||!grant.actor_session_hash||grant.version>=1_000_000)return;
  const clock={version:grant.version,state:grant.state,capMs:grant.cap_ms,allocatedMs:grant.allocated_ms,remainingMs:grant.remaining_ms,recordedAtMs:grant.recorded_at_ms,deadlineMs:grant.deadline_ms};
  if(!validSubathonClock(clock))return;
  const actor:ManagedLifecycleActor={userId:grant.actor_id,sessionHash:grant.actor_session_hash,host:{...host,origin}};
  const facts=verified.facts,rates:SubathonEventRates={followSeconds:0,subscriptionSeconds:0,giftSeconds:0,cheerSecondsPer100Bits:0};
  if(facts.type==="channel.follow")rates.followSeconds=grant.rate_seconds;
  else if(facts.type==="channel.subscribe")rates.subscriptionSeconds=grant.rate_seconds;
  else if(facts.type==="channel.subscription.gift")rates.giftSeconds=grant.rate_seconds;
  else rates.cheerSecondsPer100Bits=grant.rate_seconds;
  const units=facts.type==="channel.follow"?1:facts.type==="channel.subscribe"?(facts.isGift?0:1):facts.type==="channel.subscription.gift"?facts.count:facts.bits;
  const viewerKey=facts.type==="channel.follow"?facts.viewerKey:null,followedAt=facts.type==="channel.follow"?facts.followedAtMs:null;
  const requestId=requestUUID(await subathonDigest(["subathon-event-clock-v1",site,evt.type,evt.deliveryId]));
  const commit=current(),f=managedLifecycleRequestFence(env,site,actor,commit);
  if(commit<now||commit-evt.occurredAtMs>=60000||commit>=grant.expires_at||!subathonEventReady(env,site)||readVerifiedSubathonEventFacts(env,site,value)!==verified)return;
  const freshHost=requestHostSiteBinding(request,env);if(freshHost?.siteId!==site||freshHost.hostname!==host.hostname||freshHost.requiresVerifiedDomain!==host.requiresVerifiedDomain)return;
  const applied=evt.occurredAtMs<grant.last_transition?0:decideSubathonEventAdd(clock,rates,{startVersion:grant.start_version,confirmedAtMs:grant.grant_at,expiresAtMs:grant.expires_at},grant.current_start,facts,evt.occurredAtMs,commit)?.seconds??0;
  const managedFence=isManagedProviderSourceCallbackUrl(evt.callback)?await (await import("./twitch-managed-provider-source-store")).managedProviderSourceRuntimeFence(env,site,verified.facts.type,evt.callback,evt.providerSubscriptionId,commit):{sql:"1=1",args:[]};
  if(!managedFence)return;
  // Receipt trigger independently computes exact quantity, rate, cumulative
  // cap and current clock version. No partial time if its insert fails.
  await env.DB.prepare(`INSERT INTO community_subathon_event_receipts(site_id,event_type,provider_message_id,fingerprint,grant_version,connection_id,channel_id,channel_generation,start_version,provider_subscription_id,provider_generation,provider_key_hash,viewer_key,followed_at_ms,units,occurred_at_ms,received_at_ms,expected_clock_version,clock_request_id,applied_seconds)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${f.sql} AND ${sf.sql} AND ${managedFence.sql}
   AND NOT EXISTS(SELECT 1 FROM community_subathon_event_receipts r WHERE r.site_id=? AND r.provider_message_id=?)
   AND (? IS NULL OR NOT EXISTS(SELECT 1 FROM community_subathon_event_receipts r WHERE r.site_id=? AND r.connection_id=? AND r.channel_generation=? AND r.start_version=? AND r.event_type='channel.follow' AND r.viewer_key=?))
   ON CONFLICT DO NOTHING`).bind(site,evt.type,evt.deliveryId,evt.fingerprint,grant.grant_version,grant.connection_id,grant.channel_id,grant.channel_generation,grant.start_version,evt.providerSubscriptionId,verified.generation,verified.keyHash,viewerKey,followedAt,units,evt.occurredAtMs,commit,grant.version,requestId,applied,...f.values,...sf.args,...managedFence.args,site,evt.deliveryId,viewerKey,site,grant.connection_id,grant.channel_generation,grant.start_version,viewerKey).run();
 }catch{/* No blind retry or fallback; signed callback's unrelated flow remains independent. */}
}
