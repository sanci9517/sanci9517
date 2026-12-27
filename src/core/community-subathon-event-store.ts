import type {Env} from "../types/env";
import {subathonReady,readSubathonClockSchema,readSubathonClock,subathonContext,subathonDigest} from "./community-subathon-clock-store";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {type QuizSchemaObject} from "./community-quiz-drafts";
import {isManagedProviderSourceCallbackUrl} from "./twitch-managed-provider-source-model";
import {SUBATHON_EVENT_SCOPE,validSubathonEventGrantAction,type SubathonEventType,type SubathonEventGrantAction} from "./community-subathon-event-policy";
import {currentSubathonProviderKeyHash,readSubathonProviderBinding} from "./chatbot-provider-events";
const profile=[
 ["table","chatbot_provider_aggregate_subscriptions","2f9d9fc99616f8d05d53dafc6ec07553e08c2c7e0a2d1b1ebfdaf575ce70b131"],
 ["table","chatbot_provider_event_subscriptions","57cce999a1bc005300b4eb626f00517e1c6867f1cf42e2ad45c12069a004c34f"],
 ["index","community_subathon_event_grant_global_time","763a5112a7c5dc282700d2a2e4b44215aa56e1e1223b9cfe6353be6e7c9a85bd"],
 ["trigger","community_subathon_event_grant_guard","6a8304288890a8cdd81042375eb9ebb0a3a4f36004b70ab4bedb8160f088f8e3"],
 ["trigger","community_subathon_event_grant_immutable_delete","a0ffb9cf6aab74c31f055e02456e45473556b8ecb7b9d78b4213b76df67ed550"],
 ["trigger","community_subathon_event_grant_immutable_update","a51392fa4895332fd2742682daf06c3268ce997fcb7c17b66392e31355901a08"],
 ["index","community_subathon_event_grant_site_time","f4337b1f06bdb3e999f6e56245de90efb92121ed62d2870928aaaf5adf2caa8e"],
 ["table","community_subathon_event_grants","4fbd755c95710743225b61c1bfbd9baa9cd1b9a186ead5c098724c31b2bf8e3b"],
 ["trigger","community_subathon_event_receipt_clock","d87196ad9e3ec5c088cdcee80dfba75a3fa9c9bfce64867b0e363a133fdd6c04"],
 ["index","community_subathon_event_receipt_follow_once","1e98a86d48d0ee43eb098c6d093588decf16165a2a18f11237927b79c4c2c915"],
 ["index","community_subathon_event_receipt_global_time","0c829802a1b3e6c3d29b318fdbc3ba6aceb41d2df97750cf23061692f64d4201"],
 ["trigger","community_subathon_event_receipt_guard","fcd712155a66e88b18d2fe996b03af672db1369aa8c74b87ab44ccd5860c0df7"],
 ["trigger","community_subathon_event_receipt_immutable_delete","8ce86e4eb8e2519b765cb0c53b7b7c68969b5ed9ce3d7f17bd37615d264c7f27"],
 ["trigger","community_subathon_event_receipt_immutable_update","83afc9bab7e33c23cacf85571d4fbcd1de5491db514c335fb95cf7b07ac7fafd"],
 ["index","community_subathon_event_receipt_site_time","0b496f9b53cf40ffd249228c8704c48001946df63a06786e1ebd2f76f8a8c98a"],
 ["table","community_subathon_event_receipts","7fdf48d48fc3a2c8b4dc3536deb5f599a0451d4edfd2b1a6fa67b94a4187ec5f"],
] as const;
const hex=/^[a-f0-9]{64}$/u;
export const subathonEventReady=(env:Env,site:string)=>subathonReady(env,site)&&env.CREATOR_SUBATHON_EVENT_READY==="enabled";
export async function readSubathonEventSchemas(env:Env){
 try{
  const base=await readSubathonClockSchema(env);if(!base)return null;
  const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();
  if(r.results.length!==profile.length)return null;
  for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string")return null;
   const h=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS","")))),b=>b.toString(16).padStart(2,"0")).join("");if(h!==p[2])return null;
  }return [...base,...r.results];
 }catch{return null;}
}
// More than 20 pinned objects would otherwise exceed D1's 100 SQL bind
// parameter limit during the final compare-and-swap. Every exact original
// sqlite_master type/name/SQL definition is still compared atomically.
export const subathonEventSchemaFence=(s:QuizSchemaObject[])=>s.length===22?{sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]}:{sql:"0=1",args:[]};
const provider="(SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,enabled_at FROM chatbot_provider_event_subscriptions UNION ALL SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,enabled_at FROM chatbot_provider_aggregate_subscriptions)";
const currentConnection="c.status='connected' AND c.refresh_lock_token IS NULL AND length(c.access_token_ciphertext)>0 AND length(c.access_token_iv)>0 AND CAST(strftime('%s',c.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')";
const hasScope="EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value=?)";
const latest="g.version=(SELECT max(x.version) FROM community_subathon_event_grants x WHERE x.site_id=g.site_id AND x.event_type=g.event_type)";
type AdminRow={version:number|null;state:"prepared"|"revoked"|null;connection_id:string|null;channel_id:string|null;channel_generation:string|null;start_version:number|null;provider_subscription_id:string|null;provider_generation:string|null;provider_callback:string|null;provider_key_hash:string|null;actor_id:string|null;actor_session_hash:string|null;actor_origin:string|null;rate_seconds:number|null;expires_at_ms:number|null;current_provider_id:string|null;current_provider_generation:string|null;current_callback:string|null;current_provider_status:string|null;current_provider_enabled_at:number|null;scope_available:number;current_start_version:number|null;current_clock_version:number|null};
async function readAdminSnapshot(env:Env,site:string,actor:ManagedLifecycleActor,type:SubathonEventType){
 if(!subathonEventReady(env,site)||!actor.host||!actor.userId||!actor.sessionHash||!Object.hasOwn(SUBATHON_EVENT_SCOPE,type))return null;
 const clock=await readSubathonClock(env,site,actor);if(clock.code!=="ok")return null;
 const schemas=await readSubathonEventSchemas(env);if(!schemas)return null;
 const now=Date.now(),f=managedLifecycleRequestFence(env,site,actor,now),sf=subathonEventSchemaFence(schemas),target=clock.target;
 const row=await env.DB.prepare(`SELECT g.version,g.state,g.connection_id,g.channel_id,g.channel_generation,g.start_version,g.provider_subscription_id,g.provider_generation,g.provider_callback,g.provider_key_hash,g.actor_id,g.actor_session_hash,g.actor_origin,g.rate_seconds,g.expires_at_ms,
  p.provider_subscription_id AS current_provider_id,p.generation AS current_provider_generation,p.callback AS current_callback,p.status AS current_provider_status,p.enabled_at AS current_provider_enabled_at,CASE WHEN ${hasScope} THEN 1 ELSE 0 END AS scope_available,
  (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id AND e.action='start') AS current_start_version,
  (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id) AS current_clock_version
  FROM site_twitch_connections c JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
  LEFT JOIN community_subathon_event_grants g ON g.site_id=c.site_id AND g.event_type=? AND ${latest}
  LEFT JOIN ${provider} p ON p.site_id=c.site_id AND p.event_type=? AND p.connection_id=c.id AND p.broadcaster_id=c.broadcaster_id
  WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND k.generation=? AND ${currentConnection} AND ${f.sql} AND ${sf.sql} LIMIT 2`).bind(SUBATHON_EVENT_SCOPE[type],type,type,site,target.connectionId,target.channelId,target.generation,Math.ceil(now/1000),...f.values,...sf.args).all<AdminRow>();
 if(row.results.length!==1)return null;const r=row.results[0];if((r.current_clock_version??0)!==(clock.clock?.version??0))return null;
 const keyHash=await currentSubathonProviderKeyHash(env,site,target.channelId);if(!keyHash||!subathonEventReady(env,site))return null;
 let providerAvailable=!!(r.scope_available===1&&r.current_provider_status==="enabled"&&r.current_provider_id&&r.current_provider_generation&&r.current_callback&&new URL(r.current_callback).origin===actor.host.origin&&Number.isSafeInteger(r.current_provider_enabled_at)&&r.current_provider_enabled_at!==null&&r.current_provider_enabled_at<=now);
 if(providerAvailable&&r.current_callback&&r.current_provider_id&&isManagedProviderSourceCallbackUrl(r.current_callback)){const {managedProviderSourceRuntimeAllowed}=await import("./twitch-managed-provider-source-store");providerAvailable=await managedProviderSourceRuntimeAllowed(env,site,type,r.current_callback,r.current_provider_id,now);}
 const active=!!(r.version&&r.state==="prepared"&&r.expires_at_ms&&r.expires_at_ms>now&&r.start_version===r.current_start_version&&r.connection_id===target.connectionId&&r.channel_id===target.channelId&&r.channel_generation===target.generation&&providerAvailable&&r.provider_subscription_id===r.current_provider_id&&r.provider_generation===r.current_provider_generation&&r.provider_callback===r.current_callback&&r.provider_key_hash===keyHash&&r.actor_id===actor.userId&&r.actor_session_hash===actor.sessionHash&&r.actor_origin===actor.host.origin);
 const context=await subathonDigest(["subathon-event-admin-v1",await subathonContext(site,actor,target,actor.host.origin),type,r.current_clock_version,r.current_start_version,r.version,r.current_provider_id,r.current_provider_generation,r.current_callback,r.current_provider_status,r.current_provider_enabled_at,r.scope_available,providerAvailable,keyHash]);
 const clockVersion=clock.projection&&clock.projection.state!=="ended"?clock.projection.version:null;
 return {row:r,schemas,clock,target,context,now,keyHash,view:{type,grant:r.version?{version:r.version,state:r.state,expiresAtMs:r.expires_at_ms,rateSeconds:r.rate_seconds,eligible:active}:null,providerAvailable,clockVersion,startVersion:r.current_start_version}};
}
export async function readSubathonEventAdmin(env:Env,site:string,actor:ManagedLifecycleActor,type:SubathonEventType){
 if(!subathonEventReady(env,site))return {code:"disabled"};
 try{const s=await readAdminSnapshot(env,site,actor,type);return s?{code:"ok",context:s.context,...s.view}:{code:"authorization_or_storage_unavailable"};}catch{return {code:"authorization_or_storage_unavailable"};}
}
export async function mutateSubathonEventGrant(env:Env,site:string,actor:ManagedLifecycleActor,context:string,action:SubathonEventGrantAction){
 if(!subathonEventReady(env,site))return {code:"disabled"};
 if(!actor.host||!validSubathonEventGrantAction(action)||typeof context!=="string"||!hex.test(context))return {code:"invalid"};
 try{
  let s=await readAdminSnapshot(env,site,actor,action.type);
  if(!s||s.context!==context||(s.row.version??0)!==action.expectedVersion)return {code:"conflict"};
  if(action.action==="prepare"){
   if(!s.view.providerAvailable||s.view.clockVersion!==action.expectedClockVersion)return {code:"conflict"};
   const proof=await readSubathonProviderBinding(env,site,action.type,s.target.connectionId,s.target.channelId,actor.host.origin);
   if(!proof||proof.subscriptionId!==s.row.current_provider_id||proof.generation!==s.row.current_provider_generation||proof.callback!==s.row.current_callback||proof.enabledAt!==s.row.current_provider_enabled_at||proof.keyHash!==s.keyHash)return {code:"provider_unverified"};
   const fresh=await readAdminSnapshot(env,site,actor,action.type);if(!fresh||fresh.context!==context||fresh.view.clockVersion!==action.expectedClockVersion)return {code:"conflict"};s=fresh;
  }
  const commit=Date.now(),r=s.row,t=s.target;if(commit<s.now||!subathonEventReady(env,site))return {code:"conflict"};
  const f=managedLifecycleRequestFence(env,site,actor,commit),sf=subathonEventSchemaFence(s.schemas);
  let row:{version:number}|null;
  if(action.action==="prepare"){
   if(!r.current_start_version||!r.current_provider_id||!r.current_provider_generation||!r.current_callback||r.current_provider_enabled_at===null||commit>Number.MAX_SAFE_INTEGER-86400000)return {code:"conflict"};
   const managedFence=isManagedProviderSourceCallbackUrl(r.current_callback)?await (await import("./twitch-managed-provider-source-store")).managedProviderSourceRuntimeFence(env,site,action.type,r.current_callback,r.current_provider_id,commit):{sql:"1=1",args:[]};
   if(!managedFence)return {code:"provider_unverified"};
   row=await env.DB.prepare(`INSERT INTO community_subathon_event_grants(site_id,event_type,version,state,connection_id,channel_id,channel_generation,start_version,provider_subscription_id,provider_generation,provider_callback,provider_key_hash,actor_id,actor_session_hash,actor_origin,request_id,rate_seconds,recorded_at_ms,expires_at_ms)
    SELECT c.site_id,?,?+1,'prepared',c.id,c.broadcaster_id,k.generation,?,?,?,?,?,?,?,?,?,?,?,? FROM site_twitch_connections c JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
    WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND k.generation=? AND ${currentConnection} AND ${hasScope}
    AND (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id)=?
    AND EXISTS(SELECT 1 FROM ${provider} p WHERE p.site_id=c.site_id AND p.event_type=? AND p.connection_id=c.id AND p.broadcaster_id=c.broadcaster_id AND p.provider_subscription_id=? AND p.generation=? AND p.callback=? AND p.enabled_at=? AND p.status='enabled')
    AND coalesce((SELECT max(v.version) FROM community_subathon_event_grants v WHERE v.site_id=c.site_id AND v.event_type=?),0)=? AND NOT EXISTS(SELECT 1 FROM community_subathon_event_grants v WHERE v.site_id=c.site_id AND v.request_id=?)
    AND ${f.sql} AND ${sf.sql} AND ${managedFence.sql} ON CONFLICT DO NOTHING RETURNING version`).bind(action.type,action.expectedVersion,r.current_start_version,r.current_provider_id,r.current_provider_generation,r.current_callback,s.keyHash,actor.userId,actor.sessionHash,actor.host.origin,action.requestId,action.rateSeconds,commit,commit+86400000,site,t.connectionId,t.channelId,t.generation,Math.ceil(commit/1000),SUBATHON_EVENT_SCOPE[action.type],action.expectedClockVersion,action.type,r.current_provider_id,r.current_provider_generation,r.current_callback,r.current_provider_enabled_at,action.type,action.expectedVersion,action.requestId,...f.values,...sf.args,...managedFence.args).first<{version:number}>();
  }else{
   if(r.state!=="prepared"||!r.version)return {code:"conflict"};
   row=await env.DB.prepare(`INSERT INTO community_subathon_event_grants(site_id,event_type,version,state,connection_id,channel_id,channel_generation,start_version,provider_subscription_id,provider_generation,provider_callback,provider_key_hash,actor_id,actor_session_hash,actor_origin,request_id,rate_seconds,recorded_at_ms,expires_at_ms)
   SELECT g.site_id,g.event_type,g.version+1,'revoked',g.connection_id,g.channel_id,g.channel_generation,g.start_version,g.provider_subscription_id,g.provider_generation,g.provider_callback,g.provider_key_hash,?,?,?,?,g.rate_seconds,?,g.expires_at_ms
   FROM community_subathon_event_grants g WHERE g.site_id=? AND g.event_type=? AND g.version=? AND g.state='prepared' AND ${latest} AND NOT EXISTS(SELECT 1 FROM community_subathon_event_grants v WHERE v.site_id=g.site_id AND v.request_id=?) AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING version`).bind(actor.userId,actor.sessionHash,actor.host.origin,action.requestId,commit,site,action.type,action.expectedVersion,action.requestId,...f.values,...sf.args).first<{version:number}>();
  }
  if(!row||row.version!==action.expectedVersion+1)return {code:"conflict"};
  const readback=await readAdminSnapshot(env,site,actor,action.type);
  return readback?.row.version===row.version?{code:"ok",context:readback.context,...readback.view}:{code:"unverified"};
 }catch{return {code:"authorization_or_storage_unavailable"};}
}

/** Private current-run audit only. No raw viewer, delivery, fingerprint,
 * grant actor, provider binding or callback identity is returned. A source
 * may have been revoked; historical receipts are not grants or effects. */
type HistoryRow={occurred_at_ms:number|null;received_at_ms:number|null;units:number|null;applied_seconds:number|null;current_start_version:number|null;current_clock_version:number|null};
export async function readSubathonEventHistory(env:Env,site:string,actor:ManagedLifecycleActor,type:SubathonEventType){
 if(!subathonEventReady(env,site))return {code:"disabled"};
 try{
  const s=await readAdminSnapshot(env,site,actor,type);if(!s)return {code:"authorization_or_storage_unavailable"};
  const n=Date.now(),f=managedLifecycleRequestFence(env,site,actor,n),sf=subathonEventSchemaFence(s.schemas),target=s.target;
  const r=await env.DB.prepare(`WITH current AS (
   SELECT c.site_id,c.id AS connection_id,c.broadcaster_id,k.generation,
    (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id AND e.action='start') AS current_start_version,
    (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id) AS current_clock_version
   FROM site_twitch_connections c JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
   WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND k.generation=? AND ${currentConnection} AND ${f.sql} AND ${sf.sql})
   SELECT x.current_start_version,x.current_clock_version,r.occurred_at_ms,r.received_at_ms,r.units,r.applied_seconds
   FROM current x LEFT JOIN community_subathon_event_receipts r ON r.site_id=x.site_id AND r.connection_id=x.connection_id AND r.channel_id=x.broadcaster_id AND r.channel_generation=x.generation
    AND r.start_version=x.current_start_version AND r.event_type=?
   ORDER BY r.received_at_ms DESC,r.provider_message_id DESC LIMIT 20`).bind(site,target.connectionId,target.channelId,target.generation,Math.ceil(n/1000),...f.values,...sf.args,type).all<HistoryRow>();
  if(!r.results.length)return {code:"authorization_or_storage_unavailable"};
  const rows=r.results,history: {occurredAtMs:number;receivedAtMs:number;units:number;appliedSeconds:number}[]=[];
  for(const x of rows){
   if(x.current_start_version!==s.row.current_start_version||x.current_clock_version!==s.row.current_clock_version)return {code:"conflict"};
   if(x.occurred_at_ms===null&&x.received_at_ms===null&&x.units===null&&x.applied_seconds===null&&rows.length===1)break;
   if(typeof x.occurred_at_ms!=="number"||typeof x.received_at_ms!=="number"||typeof x.units!=="number"||typeof x.applied_seconds!=="number"||
    !Number.isSafeInteger(x.occurred_at_ms)||!Number.isSafeInteger(x.received_at_ms)||x.occurred_at_ms<0||x.received_at_ms<x.occurred_at_ms||x.received_at_ms>n||x.received_at_ms-x.occurred_at_ms>=60000||
    !Number.isSafeInteger(x.units)||x.units<0||x.units>1000000000||type==="channel.follow"&&x.units!==1||type==="channel.subscribe"&&x.units>1||((type==="channel.subscription.gift"||type==="channel.cheer")&&x.units===0)||
    !Number.isSafeInteger(x.applied_seconds)||x.applied_seconds<0||x.applied_seconds>3600)return {code:"authorization_or_storage_unavailable"};
   history.push({occurredAtMs:x.occurred_at_ms,receivedAtMs:x.received_at_ms,units:x.units,appliedSeconds:x.applied_seconds});
  }
  const fresh=await readAdminSnapshot(env,site,actor,type);
  if(!fresh||fresh.context!==s.context||fresh.row.current_clock_version!==s.row.current_clock_version)return {code:"conflict"};
  return {code:"ok",context:s.context,type,startVersion:s.row.current_start_version,clockVersion:s.row.current_clock_version,history};
 }catch{return {code:"authorization_or_storage_unavailable"};}
}
