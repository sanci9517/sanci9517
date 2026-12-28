import type {Env} from "./../types/env";
import {MANAGED_PROVIDER_SOURCE_SCOPE,type ManagedProviderEventType,managedProviderTypeReady,providerSourceTable,managedProviderCondition,matchesManagedProviderCondition} from "./managed-provider-source-policy";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {readManagedRegistrationChannel,readCurrentManagedRegistration} from "./twitch-managed-bot-registration-store";
import {readManagedVerifiedEpochPair,verifyManagedRegistrationCurrentGrant} from "./twitch-managed-bot-registration-recovery";
import {isManagedProviderSourceProof,readManagedProviderSourceProof,readManagedRegistrationPreflight} from "./twitch-managed-bot-registration-preflight";
import {prepareManagedProviderSource,observeManagedProviderSource,validManagedProviderSourceRecord,MANAGED_PROVIDER_SOURCE_LEASE_MS,MANAGED_PROVIDER_SOURCE_CALLBACK_PATH,type ManagedProviderSourceRecord,type ManagedProviderSourceObservation} from "./twitch-managed-provider-source-model";
import {requestHostSiteBinding,resolvedRequestSite} from "./site-domain";
import {deriveChatbotProviderEventSecret,readVerifiedManagedSourceCallback,verifyChatbotProviderEvent} from "./chatbot-provider-events";
import {getTwitchBotAppToken} from "./twitch-chatbot-oauth";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const profile=[
 ["table","twitch_managed_provider_source_attempts","e26ad3eb04dc410b78c817a7d8fe72bf5f0d12ed2a03ae78a23dcaeff53bcedb"],
 ["index","twitch_managed_provider_source_current","fa27adcd44a14e061df793ea01f3ab1ff4c7febd8d3dc4e180a4198823747fca"],
 ["trigger","twitch_managed_provider_source_disable","45680063f37bcc5ae36efc740b7d6ec3c9d62e492d3745556ba41a313d91d765"],
 ["index","twitch_managed_provider_source_global_time","8b6636e6b109623a6f055089b86c3d76ad51fde587e54f847da886ad1d3fa41a"],
 ["trigger","twitch_managed_provider_source_immutable_delete","e5128e5425b0d52cf97b5f184fe8c329b5fe308de817030fdc56234f3e77e265"],
 ["trigger","twitch_managed_provider_source_insert_guard","58fc6e88e2dcbeaed85f001722ac576f7f7dc2718da892cace4e2f94388ccf00"],
 ["trigger","twitch_managed_provider_source_publish","3821b51a4509d9212cfc15264dd6d95cc760cc2b7bbdfb1a5278506ff690955a"],
 ["index","twitch_managed_provider_source_site_time","dc44b7c192ebdfbb5ed6464f58963ba615768097690d75d420d943b0bc2abbb9"],
 ["trigger","twitch_managed_provider_source_update_guard","418fc643ee8e69a5f4a901a8875edc011808a8ca9953f9079bcdb2a3aa5cc506"],
] as const;
const raidProfile=[["table", "twitch_managed_raid_source_attempts", "70d388b47dac55a232189717b43259fb6b453e0b4f0bf2843ceb2064559856b8"], ["index", "twitch_managed_raid_source_current", "ed20b63d819331d6c958546d1844bc8a128a06ba602afced3c423e483ed50986"], ["trigger", "twitch_managed_raid_source_disable", "1f33dd3ec2577a0b8a6a9c5b1c393db19da16b7b1fe9966c2586d32d3ecae911"], ["index", "twitch_managed_raid_source_global_time", "4fb795650dbf886ab9d68000b63012b4b397765af03d5f5389ea735027a68bf7"], ["trigger", "twitch_managed_raid_source_immutable_delete", "64c9c2ab6af2f87697a1a678e5665524ae245166242e91564f774f729605b6f0"], ["trigger", "twitch_managed_raid_source_insert_guard", "fb6741f9772e3c4a8bf49dc98bdcce951f225fdb50a74eff1de6375cbf899a85"], ["trigger", "twitch_managed_raid_source_publish", "04b18c1b0a5bed986f02e41ed00febf1e825bf24ad8eb4e71eb5ade065f28d0e"], ["index", "twitch_managed_raid_source_site_time", "b703a881ee6fbcdbfdc520391a7bfb25fd55e9c71b8ea31380b679821610f1bf"], ["trigger", "twitch_managed_raid_source_update_guard", "e4855a4024e7122950afde07a89e2805a485f74877459e91c01b1985739532ed"]] as const;
const hex=/^[a-f0-9]{64}$/u;
export const managedProviderSourceReady=(env:Env,site:string)=>managedTenantRuntimeAllowed(env,site)&&env.TWITCH_MANAGED_PROVIDER_SOURCE_READY==="enabled"&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&env.TWITCH_MANAGED_BOT_REGISTRATION_READY==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled";
export async function readManagedProviderSourceSchema(env:Env,type:ManagedProviderEventType="channel.follow"){
 const selected=type==="channel.raid"?raidProfile:profile;
 try{
  const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?,?,?) ORDER BY name").bind(...selected.map(x=>x[1])).all<QuizSchemaObject>();
  if(r.results.length!==selected.length)return null;
  for(let i=0;i<selected.length;i++){const p=selected[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string")return null;
   const h=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS","")))),b=>b.toString(16).padStart(2,"0")).join("");if(h!==p[2])return null;
  }return r.results;
 }catch{return null;}
}
const schemaFence=(s:QuizSchemaObject[])=>s.length===9?{sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))" +(s.some(x=>x.name==="twitch_managed_raid_source_attempts")?" AND (SELECT count(*) FROM sqlite_master WHERE type='trigger' AND tbl_name='twitch_managed_raid_source_attempts')=5":""),args:[JSON.stringify(s)]}:{sql:"0=1",args:[]};
const columns="site_id AS siteId,event_type AS eventType,attempt_id AS attemptId,connection_id AS connectionId,channel_id AS channelId,channel_generation AS channelGeneration,CAST(operator_generation AS TEXT) AS operatorGeneration,managed_attempt_id AS managedAttemptId,managed_version AS managedVersion,managed_subscription_id AS managedSubscriptionId,bot_id AS botId,client_id AS clientId,callback,actor_id AS actorId,actor_session_hash AS actorSessionHash,actor_origin AS actorOrigin,source_secret_tag AS sourceSecretTag,created_at_ms AS createdAtMs,lease_until_ms AS leaseUntilMs,updated_at_ms AS updatedAtMs,version,state,create_id AS createId,challenge_id AS challengeId,challenge_delivery_id AS challengeDeliveryId";
async function digest(v:unknown){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,"0")).join("");}
type Row={connection_id:string;channel_id:string;channel_generation:string;source_scope:number;legacy_source:number;latest_attempt_id:string|null;latest_version:number|null;latest_state:ManagedProviderSourceRecord["state"]|null};
async function readCandidate(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,now:number){
 if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type))||!actor.host||!Object.hasOwn(MANAGED_PROVIDER_SOURCE_SCOPE,type))return null;
 const schemas=await readManagedProviderSourceSchema(env,type);if(!schemas)return null;
 const reg=await readCurrentManagedRegistration(env.DB,site),ch=await readManagedRegistrationChannel(env.DB,site);
 if(!reg.ok||!reg.record||reg.record.state!=="verified"||!reg.record.subscriptionId||!ch.ok||!ch.channel||ch.channel.status!=="connected"||ch.channel.conflict!==0)return null;
 const r=reg.record,c=ch.channel,pair=await readManagedVerifiedEpochPair(env.DB,r,now);
 if(!pair||c.channelUserId!==r.channelUserId||c.generation!==pair.channelGeneration)return null;
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(schemas);
 const row=await env.DB.prepare(`SELECT c.id AS connection_id,c.broadcaster_id AS channel_id,k.generation AS channel_generation,CASE WHEN ${type==="channel.raid"?"?=''":"EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value=?)"} THEN 1 ELSE 0 END AS source_scope,
 CASE WHEN EXISTS(SELECT 1 FROM chatbot_provider_event_subscriptions p WHERE p.site_id=c.site_id AND p.event_type=? AND NOT EXISTS(SELECT 1 FROM ${providerSourceTable(type)} m WHERE m.site_id=p.site_id AND m.event_type=p.event_type AND m.attempt_id=p.generation AND m.callback=p.callback AND m.create_id=p.provider_subscription_id)) OR EXISTS(SELECT 1 FROM chatbot_provider_aggregate_subscriptions p WHERE p.site_id=c.site_id AND p.event_type=? AND NOT EXISTS(SELECT 1 FROM ${providerSourceTable(type)} m WHERE m.site_id=p.site_id AND m.event_type=p.event_type AND m.attempt_id=p.generation AND m.callback=p.callback AND m.create_id=p.provider_subscription_id)) THEN 1 ELSE 0 END AS legacy_source,
 a.attempt_id AS latest_attempt_id,a.version AS latest_version,a.state AS latest_state
 FROM site_twitch_connections c JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
 LEFT JOIN ${providerSourceTable(type)} a ON a.site_id=c.site_id AND a.event_type=? AND (a.state NOT IN ('revoked','deleted','absent') OR (a.state='revoked' AND (EXISTS(SELECT 1 FROM chatbot_provider_event_subscriptions p WHERE p.site_id=a.site_id AND p.event_type=a.event_type AND p.generation=a.attempt_id AND p.callback=a.callback AND p.provider_subscription_id=a.create_id) OR EXISTS(SELECT 1 FROM chatbot_provider_aggregate_subscriptions p WHERE p.site_id=a.site_id AND p.event_type=a.event_type AND p.generation=a.attempt_id AND p.callback=a.callback AND p.provider_subscription_id=a.create_id))))
 WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND k.generation=? AND c.status='connected' AND c.refresh_lock_token IS NULL AND ${f.sql} AND ${sf.sql} LIMIT 2`).bind(MANAGED_PROVIDER_SOURCE_SCOPE[type],type,type,type,site,c.connectionId,c.channelUserId,c.generation,...f.values,...sf.args).all<Row>();
 if(row.results.length!==1)return null;const p=row.results[0];
 const context=await digest(["managed-provider-source-v1",site,type,actor.userId,actor.sessionHash,actor.host.origin,c.connectionId,c.channelUserId,c.generation,pair.operatorGeneration,r.attemptId,r.version,r.subscriptionId,p.source_scope,p.legacy_source,p.latest_attempt_id,p.latest_version,p.latest_state]);
 const attempt=p.latest_attempt_id?await env.DB.prepare("SELECT "+columns+` FROM ${providerSourceTable(type)} WHERE site_id=? AND event_type=? AND attempt_id=? AND version=? AND `+f.sql+" AND "+sf.sql).bind(site,type,p.latest_attempt_id,p.latest_version,...f.values,...sf.args).first<ManagedProviderSourceRecord>():null;
 if(p.latest_attempt_id&&!validManagedProviderSourceRecord(attempt))return null;
 return {r,c,p,pair,schemas,context,attempt};
}
/** Credential-free internal preview. No provider request, write or token. */
export async function readManagedProviderSourceCandidate(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,now=Date.now()){
 if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type)))return {code:"disabled"};
 try{const s=await readCandidate(env,site,actor,type,now);if(!s)return {code:"unavailable"};const a=s.attempt;
  const canReconcile=!!(a&&["submitted","uncertain"].includes(a.state)&&now>=a.leaseUntilMs&&s.p.source_scope===1&&s.p.legacy_source===0);
  const canDelete=!!(a&&(a.createId||a.challengeId)&&s.p.legacy_source===0&&(a.state==="matched"||a.state==="delete_pending"||(["submitted","uncertain","revoked"].includes(a.state)&&now>=a.leaseUntilMs)));
  const active=!!(a?.state==="matched"&&a.createId&&await managedProviderSourceRuntimeAllowed(env,site,type,a.callback,a.createId,now));
  return {code:"ok",type,context:s.context,available:s.p.source_scope===1&&s.p.legacy_source===0&&s.p.latest_attempt_id===null,state:s.p.latest_state??"not_subscribed",canReconcile,canDelete,active};
 }catch{return {code:"unavailable"};}
}
type SelectedProof=Extract<Awaited<ReturnType<typeof readManagedProviderSourceProof>>,{ok:true}>;
/** Internal one-shot reservation, not the provider POST. Explicit admin
 * confirmation and a fresh authentic selected scope proof are mandatory.
 * Existing legacy sources and managed registration drift fail closed. */
export async function reserveManagedProviderSourceAttempt(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,context:string,confirmed:boolean,selected:SelectedProof,now=Date.now()):Promise<ManagedProviderSourceRecord|null>{
 if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type))||!actor.host||confirmed!==true||!hex.test(context)||!selected?.ok||!isManagedProviderSourceProof(selected.proof))return null;
 try{
  const s=await readCandidate(env,site,actor,type,now);if(!s||s.context!==context||s.p.source_scope!==1||s.p.legacy_source!==0||s.p.latest_attempt_id!==null)return null;
  const proof=selected.proof,pre=selected.preflight,r=s.r,c=s.c;
  if(proof.siteId!==site||proof.eventType!==type||proof.scope!==MANAGED_PROVIDER_SOURCE_SCOPE[type]||proof.clientId!==r.clientId||proof.channelId!==c.channelUserId||proof.connectionId!==c.connectionId||proof.channelGeneration!==c.generation||proof.operatorGeneration!==s.pair.operatorGeneration||proof.validatedAtMs>now||now-proof.validatedAtMs>60000||proof.expiresAtMs<=now+60000||
   !await verifyManagedRegistrationCurrentGrant(env.DB,r,pre.snapshot,pre.grant,now)||!await proof.stillCurrent()||!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type)))return null;
  const attemptId=crypto.randomUUID(),origin=actor.host.origin,callback=origin+MANAGED_PROVIDER_SOURCE_CALLBACK_PATH+"?generation="+attemptId;
  const sourceSecretTag=await digest(["managed-source-secret-tag-v1",await deriveChatbotProviderEventSecret(env,site,type,attemptId,true)]);
  const record=prepareManagedProviderSource({siteId:site,eventType:type,attemptId,connectionId:c.connectionId,channelId:c.channelUserId,channelGeneration:c.generation,operatorGeneration:s.pair.operatorGeneration,managedAttemptId:r.attemptId,managedVersion:r.version,managedSubscriptionId:r.subscriptionId,botId:r.botUserId,clientId:r.clientId,callback,actorId:actor.userId,actorSessionHash:actor.sessionHash,actorOrigin:origin,sourceSecretTag,createdAtMs:now,leaseUntilMs:now+MANAGED_PROVIDER_SOURCE_LEASE_MS});
  if(!record)return null;const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(s.schemas);
  const inserted=await env.DB.prepare(`INSERT INTO ${providerSourceTable(type)}(site_id,event_type,attempt_id,source_scope,connection_id,channel_id,channel_generation,operator_generation,managed_attempt_id,managed_version,managed_subscription_id,bot_id,client_id,callback,actor_id,actor_session_hash,actor_origin,source_secret_tag,created_at_ms,lease_until_ms,updated_at_ms,version,state,create_id,challenge_id,challenge_delivery_id)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,'submitted',NULL,NULL,NULL
   WHERE ${f.sql} AND ${sf.sql}
   AND NOT EXISTS(SELECT 1 FROM ${providerSourceTable(type)} a WHERE a.site_id=? AND a.event_type=? AND a.state NOT IN ('revoked','deleted','absent'))
   ON CONFLICT DO NOTHING RETURNING ${columns}`).bind(site,type,attemptId,MANAGED_PROVIDER_SOURCE_SCOPE[type],record.connectionId,record.channelId,record.channelGeneration,Number(record.operatorGeneration),record.managedAttemptId,record.managedVersion,record.managedSubscriptionId,record.botId,record.clientId,record.callback,record.actorId,record.actorSessionHash,record.actorOrigin,record.sourceSecretTag,record.createdAtMs,record.leaseUntilMs,record.updatedAtMs,...f.values,...sf.args,site,type).first<ManagedProviderSourceRecord>();
  return validManagedProviderSourceRecord(inserted)&&inserted.attemptId===attemptId?Object.freeze(inserted):null;
 }catch{return null;}
}

/** Internal signed proof completion only; not a public route. The matching
 * provider create response must be recorded independently before any source
 * is published as enabled. No provider request, shadow or effect here. */
export async function receiveManagedProviderSourceCallback(env:Env,site:string,request:Request,value:unknown,now=Date.now()):Promise<{kind:"challenge";challenge:string}|{kind:"revocation"}|null>{
 if(!managedProviderSourceReady(env,site))return null;
 try{
  const verified=readVerifiedManagedSourceCallback(env,site,value),host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
  if(!verified||!managedProviderTypeReady(env,verified.type)||verified.kind==="event"||!host||host.siteId!==site||resolved?.siteId!==site||request.url!==verified.callback||request.method!=="POST"||verified.occurredAtMs>now||now-verified.occurredAtMs>=120000)return null;
  const schemas=await readManagedProviderSourceSchema(env,verified.type);if(!schemas)return null;const sf=schemaFence(schemas);
  const old=await env.DB.prepare("SELECT "+columns+` FROM ${providerSourceTable(verified.type)} WHERE site_id=? AND event_type=? AND attempt_id=? AND `+sf.sql).bind(site,verified.type,verified.generation,...sf.args).first<ManagedProviderSourceRecord>();
  const currentTag=await digest(["managed-source-secret-tag-v1",await deriveChatbotProviderEventSecret(env,site,verified.type,verified.generation,true)]);
  if(!validManagedProviderSourceRecord(old)||old.sourceSecretTag!==currentTag||old.callback!==verified.callback||old.channelId!==verified.broadcasterId||old.actorOrigin!==new URL(request.url).origin||verified.occurredAtMs<old.createdAtMs)return null;
  const actor:ManagedLifecycleActor={userId:old.actorId,sessionHash:old.actorSessionHash,host:{...host,origin:old.actorOrigin}};
  // A positive callback must still bind the original live managed owner and
  // same registration epoch. Signed revocation is terminal and can be
  // recorded after session or grant loss.
  if(verified.kind==="challenge"){
   const current=await readCandidate(env,site,actor,old.eventType,now);
   if(!current||current.p.latest_attempt_id!==old.attemptId||current.p.latest_version!==old.version||current.p.source_scope!==1||current.p.legacy_source!==0||current.r.attemptId!==old.managedAttemptId||current.r.version!==old.managedVersion||current.r.subscriptionId!==old.managedSubscriptionId||current.c.connectionId!==old.connectionId||current.c.generation!==old.channelGeneration||current.pair.operatorGeneration!==old.operatorGeneration)return null;
  }
  const action=verified.kind==="challenge"?{kind:"challenge",providerId:verified.providerSubscriptionId,deliveryId:verified.deliveryId,expectedVersion:old.version}:{kind:"revocation",providerId:verified.providerSubscriptionId,expectedVersion:old.version};
  const next=observeManagedProviderSource(old,action,now);
  if(!next||!managedProviderSourceReady(env,site)||readVerifiedManagedSourceCallback(env,site,value)!==verified)return null;
  if(next!==old){
   const f=verified.kind==="challenge"?managedLifecycleRequestFence(env,site,actor,now):{sql:"1=1",values:[] as string[]};
   const row=await env.DB.prepare(`UPDATE ${providerSourceTable(verified.type)} SET state=?,version=?,updated_at_ms=?,create_id=?,challenge_id=?,challenge_delivery_id=?
    WHERE site_id=? AND event_type=? AND attempt_id=? AND version=? AND state=? AND create_id IS ? AND challenge_id IS ? AND challenge_delivery_id IS ? AND ${f.sql} AND ${sf.sql} RETURNING ${columns}`).bind(next.state,next.version,next.updatedAtMs,next.createId,next.challengeId,next.challengeDeliveryId,site,old.eventType,old.attemptId,old.version,old.state,old.createId,old.challengeId,old.challengeDeliveryId,...f.values,...sf.args).first<ManagedProviderSourceRecord>();
   if(!validManagedProviderSourceRecord(row)||row.version!==next.version||row.state!==next.state)return null;
  }
  return verified.kind==="revocation"?next.state==="revoked"?{kind:"revocation"}:null:
   (next.state==="submitted"||next.state==="matched"||next.state==="uncertain")&&next.challengeId===verified.providerSubscriptionId&&verified.challenge?{kind:"challenge",challenge:verified.challenge}:null;
 }catch{return null;}
}

const providerId=/^[A-Za-z0-9_-]{1,128}$/u;
async function boundedProviderBody(response:Response){
 const declared=response.headers.get("content-length");if(declared!==null&&(!/^\d{1,8}$/u.test(declared)||Number(declared)>16384)){void response.body?.cancel().catch(()=>undefined);throw Error("provider_response");}
 if(!response.body)throw Error("provider_response");const reader=response.body.getReader(),data=new Uint8Array(16384);let used=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>data.length-used){void reader.cancel().catch(()=>undefined);throw Error("provider_response");}data.set(value,used);used+=value.length;}}finally{reader.releaseLock();}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(data.subarray(0,used))) as unknown;
}
function exactCreatedSource(value:unknown,record:ManagedProviderSourceRecord):string|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;const body=value as Record<string,unknown>;
 if(!Array.isArray(body.data)||body.data.length!==1||!body.data[0]||typeof body.data[0]!=="object"||Array.isArray(body.data[0]))return null;
 const row=body.data[0] as Record<string,unknown>,condition=row.condition as Record<string,unknown>,transport=row.transport as Record<string,unknown>;
 if(typeof row.id!=="string"||!providerId.test(row.id)||row.type!==record.eventType||row.version!==(record.eventType==="channel.follow"?"2":"1")||!["enabled","webhook_callback_verification_pending"].includes(String(row.status))||!condition||typeof condition!=="object"||Array.isArray(condition)||!transport||typeof transport!=="object"||Array.isArray(transport)||transport.method!=="webhook"||transport.callback!==record.callback)return null;
 if(!matchesManagedProviderCondition(record.eventType,record.channelId,condition))return null;
 return row.id;
}
async function currentAttempt(env:Env,site:string,r:ManagedProviderSourceRecord){
 if(!managedProviderTypeReady(env,r.eventType))return null;
 const schemas=await readManagedProviderSourceSchema(env,r.eventType);if(!schemas)return null;const sf=schemaFence(schemas);
 const old=await env.DB.prepare("SELECT "+columns+` FROM ${providerSourceTable(r.eventType)} WHERE site_id=? AND event_type=? AND attempt_id=? AND `+sf.sql).bind(site,r.eventType,r.attemptId,...sf.args).first<ManagedProviderSourceRecord>();
 return validManagedProviderSourceRecord(old)?{old,sf}:null;
}
async function finishCreateObservation(env:Env,site:string,actor:ManagedLifecycleActor,reserved:ManagedProviderSourceRecord,kind:ManagedProviderSourceObservation["kind"],id:string|null,now:number,expectedVersion?:number){
 const current=await currentAttempt(env,site,reserved);if(!current)return null;
 const r=current.old;if(expectedVersion!==undefined&&r.version!==expectedVersion)return null;
 const observation=kind==="uncertain"||kind==="absent"?{kind,expectedVersion:r.version}:kind!=="challenge"&&id?{kind,providerId:id,expectedVersion:r.version}:null;if(!observation)return null;
 const next=observeManagedProviderSource(r,observation,now);if(!next)return null;if(next===r)return r;
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=current.sf;
 const row=await env.DB.prepare(`UPDATE ${providerSourceTable(r.eventType)} SET state=?,version=?,updated_at_ms=?,create_id=?,challenge_id=?,challenge_delivery_id=?
 WHERE site_id=? AND event_type=? AND attempt_id=? AND version=? AND state=? AND create_id IS ? AND challenge_id IS ? AND challenge_delivery_id IS ? AND ${f.sql} AND ${sf.sql} RETURNING ${columns}`).bind(next.state,next.version,next.updatedAtMs,next.createId,next.challengeId,next.challengeDeliveryId,site,r.eventType,r.attemptId,r.version,r.state,r.createId,r.challengeId,r.challengeDeliveryId,...f.values,...sf.args).first<ManagedProviderSourceRecord>();
 return validManagedProviderSourceRecord(row)&&row.version===next.version?row:null;
}
/** Explicit internal exact source registration service. This does not wire a
 * route, activate a source, publish a legacy shadow, or perform any event
 * effect. A POST may occur only once after the durable reservation. A lost
 * response remains uncertain and is never automatically resent. */
export async function createManagedProviderSource(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,context:string,confirmed:boolean,fetcher:typeof fetch=fetch,now=Date.now()):Promise<{code:"accepted"|"uncertain"|"unavailable";state?:ManagedProviderSourceRecord["state"]}>{
 if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type))||!actor.host||confirmed!==true||!hex.test(context))return {code:"unavailable"};
 let reserved:ManagedProviderSourceRecord|null=null;
 const started=Date.now(),current=()=>now+Math.max(0,Date.now()-started);
 try{
  const preview=await readCandidate(env,site,actor,type,current());if(!preview||preview.context!==context||preview.p.source_scope!==1||preview.p.legacy_source!==0||preview.p.latest_attempt_id!==null)return {code:"unavailable"};
  const selected=await readManagedProviderSourceProof(env,site,type,fetcher,current());if(!selected.ok)return {code:"unavailable"};
  reserved=await reserveManagedProviderSourceAttempt(env,site,actor,type,context,true,selected,current());if(!reserved)return {code:"unavailable"};
  const fresh=()=>current()<reserved!.leaseUntilMs&&(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type));
  const token=await getTwitchBotAppToken(env),secret=await deriveChatbotProviderEventSecret(env,site,type,reserved.attemptId,true),tag=await digest(["managed-source-secret-tag-v1",secret]);
  if(!fresh()||tag!==reserved.sourceSecretTag||!await selected.proof.stillCurrent())throw Error("source_changed");
  const checked=await readCandidate(env,site,actor,type,current());if(!checked||checked.p.latest_attempt_id!==reserved.attemptId||checked.p.latest_version!==reserved.version||checked.p.latest_state!=="submitted"||checked.p.legacy_source!==0||checked.p.source_scope!==1||checked.r.attemptId!==reserved.managedAttemptId||checked.r.version!==reserved.managedVersion||checked.r.subscriptionId!==reserved.managedSubscriptionId||checked.c.connectionId!==reserved.connectionId||checked.c.generation!==reserved.channelGeneration||checked.pair.operatorGeneration!==reserved.operatorGeneration||!fresh())throw Error("source_changed");
  if(!await selected.proof.stillCurrent()||!fresh()||tag!==await digest(["managed-source-secret-tag-v1",await deriveChatbotProviderEventSecret(env,site,type,reserved.attemptId,true)]))throw Error("source_changed");
  const body={type,version:type==="channel.follow"?"2":"1",condition:managedProviderCondition(type,reserved.channelId),transport:{method:"webhook",callback:reserved.callback,secret}};
  const response=await fetcher("https://api.twitch.tv/helix/eventsub/subscriptions",{method:"POST",headers:{"Client-Id":reserved.clientId,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),redirect:"manual",signal:AbortSignal.timeout(4000)});
  if(response.status!==202){void response.body?.cancel().catch(()=>undefined);throw Error("source_create_uncertain");}
  const providerId=exactCreatedSource(await boundedProviderBody(response),reserved);
  if(!providerId||!fresh()||tag!==await digest(["managed-source-secret-tag-v1",await deriveChatbotProviderEventSecret(env,site,type,reserved.attemptId,true)])||!await selected.proof.stillCurrent())throw Error("source_create_uncertain");
  const completed=await finishCreateObservation(env,site,actor,reserved,"create",providerId,current());
  if(!completed)return {code:"uncertain"};
  return {code:completed.state==="matched"||completed.state==="submitted"?"accepted":"uncertain",state:completed.state};
 }catch{
  if(reserved){try{const result=await finishCreateObservation(env,site,actor,reserved,"uncertain",null,current());return {code:"uncertain",...(result?{state:result.state}:{})};}catch{return {code:"uncertain"};}}
  return {code:"unavailable"};
 }
}

/** Managed-path sources cannot fall back to a legacy row after their
 * independent readiness/role/generation is withdrawn. This SQL fragment is
 * also bound inside the final event receipt INSERT. No provider call here. */
export async function managedProviderSourceRuntimeFence(env:Env,site:string,type:ManagedProviderEventType,callback:string,subscriptionId:string,now=Date.now()):Promise<{sql:string;args:(string|number)[]}|null>{
 if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type))||!Object.hasOwn(MANAGED_PROVIDER_SOURCE_SCOPE,type)||!providerId.test(subscriptionId)||!Number.isSafeInteger(now))return null;
 try{
  const u=new URL(callback),attempt=u.searchParams.get("generation"),host=requestHostSiteBinding(new Request(u.origin),env);
  if(u.protocol!=="https:"||u.pathname!==MANAGED_PROVIDER_SOURCE_CALLBACK_PATH||!attempt||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(attempt)||u.search!=="?generation="+attempt||u.hash||u.username||u.password||u.port||!host||host.siteId!==site)return null;
  const schemas=await readManagedProviderSourceSchema(env,type);if(!schemas)return null;
  const tag=await digest(["managed-source-secret-tag-v1",await deriveChatbotProviderEventSecret(env,site,type,attempt,true)]),sf=schemaFence(schemas);
  const domain=host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d WHERE d.site_id=m.site_id AND d.hostname=? AND d.status='verified' AND d.verified_at IS NOT NULL)":"";
  const sql=`EXISTS(SELECT 1 FROM ${providerSourceTable(type)} m JOIN sites s ON s.id=m.site_id AND s.status='active'
   JOIN site_twitch_connections c ON c.site_id=m.site_id AND c.id=m.connection_id AND c.broadcaster_id=m.channel_id
   JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id AND k.generation=m.channel_generation
   JOIN twitch_managed_bot_registrations r ON r.site_id=m.site_id AND r.attempt_id=m.managed_attempt_id AND r.version=m.managed_version AND r.subscription_id=m.managed_subscription_id AND r.channel_user_id=m.channel_id AND r.bot_user_id=m.bot_id AND r.client_id=m.client_id AND r.state='verified'
   JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=m.client_id AND o.bot_user_id=m.bot_id AND o.generation=m.operator_generation
   WHERE m.site_id=? AND m.event_type=? AND m.attempt_id=? AND m.callback=? AND m.source_secret_tag=? AND m.state='matched' AND m.create_id=? AND m.challenge_id=m.create_id AND m.challenge_delivery_id IS NOT NULL
    AND c.status='connected' AND c.refresh_lock_token IS NULL AND length(c.access_token_ciphertext)>0 AND length(c.access_token_iv)>0 AND CAST(strftime('%s',c.access_token_expires_at) AS INTEGER)>?
    AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
    AND ${type==='channel.raid'?"m.source_scope=''":"EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value=m.source_scope)"}
    AND o.status='ready' AND o.verified_at<=? AND o.next_validation_due_at>? AND o.expires_at>?
    AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
    AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
    AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
    AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=c.site_id AND b.status<>'revoked')
    AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions z WHERE z.site_id=c.site_id)
    AND ((c.id=r.channel_connection_id AND o.generation=CAST(r.operator_generation AS INTEGER) AND (k.generation=r.channel_generation OR EXISTS(SELECT 1 FROM twitch_managed_registration_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id AND p.current_generation=k.generation AND p.verified_at_ms<=?)))
     OR (c.id=r.channel_connection_id AND o.generation>CAST(r.operator_generation AS INTEGER) AND EXISTS(SELECT 1 FROM twitch_managed_registration_paired_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id AND p.current_channel_generation=k.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=?))
     OR (c.id<>r.channel_connection_id AND EXISTS(SELECT 1 FROM twitch_managed_registration_reconnect_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.original_channel_connection_id=r.channel_connection_id AND p.current_channel_connection_id=c.id AND p.current_channel_generation=k.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=?)))
    AND EXISTS(SELECT 1 FROM site_memberships a JOIN users b ON b.id=a.user_id AND b.is_active=1 WHERE a.site_id=m.site_id AND a.user_id=m.actor_id AND a.role='admin' AND a.status='active')
    AND EXISTS(SELECT 1 FROM (SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status FROM chatbot_provider_event_subscriptions UNION ALL SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status FROM chatbot_provider_aggregate_subscriptions) p WHERE p.site_id=m.site_id AND p.event_type=m.event_type AND p.provider_subscription_id=m.create_id AND p.connection_id=m.connection_id AND p.broadcaster_id=m.channel_id AND p.callback=m.callback AND p.generation=m.attempt_id AND p.status='enabled')${domain})
    AND ${sf.sql}`;
  if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type)))return null;
  return {sql,args:[site,type,attempt,callback,tag,subscriptionId,Math.ceil(now/1000),now,now,now,now,now,now,...(host.requiresVerifiedDomain?[host.hostname]:[]),...sf.args]};
 }catch{return null;}
}
export async function managedProviderSourceRuntimeAllowed(env:Env,site:string,type:ManagedProviderEventType,callback:string,subscriptionId:string,now=Date.now()){
 try{const f=await managedProviderSourceRuntimeFence(env,site,type,callback,subscriptionId,now);return !!f&&!!await env.DB.prepare("SELECT 1 AS allowed WHERE "+f.sql).bind(...f.args).first();}catch{return false;}
}

/** Separate managed callback path; never falls through to the legacy
 * provider dispatcher or tries a different source secret. */
export async function managedProviderSourceWebhook(request:Request,env:Env,site:string,now=Date.now()):Promise<Response>{
 const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 const reject=(status:number)=>new Response(null,{status,headers});
 if(!managedProviderSourceReady(env,site))return reject(404);
 if(request.method!=="POST")return reject(405);
 try{
  const evt=await verifyChatbotProviderEvent(request,env,site,now),proof=readVerifiedManagedSourceCallback(env,site,evt);
  if(!proof||proof.callback!==request.url)return reject(403);
  if(proof.kind==="challenge"||proof.kind==="revocation"){
   const result=await receiveManagedProviderSourceCallback(env,site,request,evt,now);
   if(!result)return reject(403);
   return result.kind==="challenge"?new Response(result.challenge,{status:200,headers:{...headers,"Content-Type":"text/plain; charset=utf-8"}}):reject(204);
  }
  if(!await managedProviderSourceRuntimeAllowed(env,site,proof.type,proof.callback,proof.providerSubscriptionId,now))return reject(403);
  if(env.TWITCH_MANAGED_PROVIDER_OVERLAY_READY==="enabled"){
   const {emitManagedProviderOverlayAlert}=await import("./managed-provider-overlay-alerts");
   await emitManagedProviderOverlayAlert(env,site,evt,now);
  }
  // Current rule's independent provider/clock/actor/host/receipt fences
  // remain mandatory. No legacy flow, chat, award, payment or registration.
  if(proof.type!=="channel.raid"&&env.CREATOR_SUBATHON_EVENT_READY==="enabled"){
   const {applyVerifiedSubathonEvent}=await import("./community-subathon-event-runtime");
   await applyVerifiedSubathonEvent(env,site,request,evt,now);
  }
  return reject(204);
 }catch{return reject(403);}
}

type ExactInventory={code:"found";id:string;status:"enabled"|"webhook_callback_verification_pending"|"revoked"}|{code:"absent"}|{code:"unverified"};
const inventoryStatuses=new Set(["enabled","webhook_callback_verification_pending","webhook_callback_verification_failed","notification_failures_exceeded","authorization_revoked","moderator_removed","user_removed","chat_user_banned","version_removed","beta_maintenance"]);
function inventoryRow(value:unknown,r:ManagedProviderSourceRecord):{id:string;status:"enabled"|"webhook_callback_verification_pending"|"revoked"}|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const p=value as Record<string,unknown>,status=String(p.status);if(!inventoryStatuses.has(status))return null;
 const id=exactCreatedSource({data:[{...p,status:"enabled"}]},r);if(!id)return null;
 return {id,status:status==="enabled"?"enabled":status==="webhook_callback_verification_pending"?"webhook_callback_verification_pending":"revoked"};
}
async function readExactManagedInventory(env:Env,r:ManagedProviderSourceRecord,fetcher:typeof fetch=fetch):Promise<ExactInventory>{
 try{
  const token=await getTwitchBotAppToken(env),known=r.createId??r.challengeId,seen=new Set<string>(),matches:{id:string;status:"enabled"|"webhook_callback_verification_pending"|"revoked"}[]=[];let cursor:string|null=null;
  for(let page=0;page<(known?1:5);page++){
   const url=new URL("https://api.twitch.tv/helix/eventsub/subscriptions");if(known)url.searchParams.set("subscription_id",known);else{url.searchParams.set("type",r.eventType);if(cursor)url.searchParams.set("after",cursor);}
   const response=await fetcher(url.toString(),{method:"GET",headers:{"Client-Id":r.clientId,Authorization:"Bearer "+token},redirect:"manual",signal:AbortSignal.timeout(4000)});
   if(response.status!==200){void response.body?.cancel().catch(()=>undefined);return {code:"unverified"};}
   const body=await boundedProviderBody(response);if(!body||typeof body!=="object"||Array.isArray(body))return {code:"unverified"};
   const p=body as Record<string,unknown>;if(!Array.isArray(p.data)||p.data.length>(known?1:100)||!p.pagination||typeof p.pagination!=="object"||Array.isArray(p.pagination))return {code:"unverified"};
   for(const raw of p.data){if(!raw||typeof raw!=="object"||Array.isArray(raw))return {code:"unverified"};const v=raw as Record<string,unknown>,transport=v.transport as Record<string,unknown>|null;
    if(!known&&(v.type!==r.eventType||transport?.callback!==r.callback))continue;
    const exact=inventoryRow(raw,r);if(!exact||known&&exact.id!==known)return {code:"unverified"};matches.push(exact);
   }
   const next=(p.pagination as Record<string,unknown>).cursor;if(next===undefined||next===null||next==="")return matches.length===1?{code:"found",...matches[0]}:matches.length===0?{code:"absent"}:{code:"unverified"};
   if(known||typeof next!=="string"||next.length>512||seen.has(next))return {code:"unverified"};seen.add(next);cursor=next;
  }
 }catch{/* No blind retry or fallback. */}
 return {code:"unverified"};
}
/** Explicit bounded provider read, never another POST. A missing create half
 * can be proved only by exact enabled inventory and the retained signed
 * challenge. Exact complete absence after lease may close an empty attempt. */
export async function reconcileManagedProviderSource(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,context:string,confirmed:boolean,fetcher:typeof fetch=fetch,now=Date.now()):Promise<{code:"accepted"|"uncertain"|"unavailable";state?:ManagedProviderSourceRecord["state"]}>{
 if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type))||!actor.host||confirmed!==true||!hex.test(context))return {code:"unavailable"};
 const began=Date.now(),current=()=>now+Math.max(0,Date.now()-began);
 try{
  const s=await readCandidate(env,site,actor,type,current()),r=s?.attempt;if(!s||s.context!==context||!r||!["submitted","uncertain"].includes(r.state)||now<r.leaseUntilMs||s.p.source_scope!==1||s.p.legacy_source!==0)return {code:"unavailable"};
  const proof=await readManagedProviderSourceProof(env,site,type,fetcher,current());if(!proof.ok||proof.proof.connectionId!==r.connectionId||proof.proof.channelGeneration!==r.channelGeneration||proof.proof.operatorGeneration!==r.operatorGeneration||s.r.attemptId!==r.managedAttemptId||s.r.version!==r.managedVersion||!await verifyManagedRegistrationCurrentGrant(env.DB,s.r,proof.preflight.snapshot,proof.preflight.grant,current()))return {code:"unavailable"};
  const tag=await digest(["managed-source-secret-tag-v1",await deriveChatbotProviderEventSecret(env,site,type,r.attemptId,true)]);if(tag!==r.sourceSecretTag)return {code:"unavailable"};
  const found=await readExactManagedInventory(env,r,fetcher);
  if(!await proof.proof.stillCurrent()||!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type)))return {code:"unavailable"};
  const fresh=await readCandidate(env,site,actor,type,current());if(!fresh||fresh.context!==context)return {code:"unavailable"};
  let result:ManagedProviderSourceRecord|null=null;
  if(found.code==="found"&&found.status==="enabled")result=await finishCreateObservation(env,site,actor,r,"reconcile",found.id,current(),r.version);
  // A raid callback verification can fail before either proof is committed.
  // Exact authenticated inventory for the original callback may identify a
  // pending/revoked subscription for explicit cleanup, never activate it.
  // Without a signed challenge this records only the observed ID, leaves
  // the attempt uncertain, and lets the owner preview exact DELETE separately.
  else if(type==="channel.raid"&&found.code==="found"&&!r.challengeId&&!r.createId)result=await finishCreateObservation(env,site,actor,r,"reconcile",found.id,current(),r.version);
  else if(found.code==="absent"&&!r.createId&&!r.challengeId)result=await finishCreateObservation(env,site,actor,r,"absent",null,current(),r.version);
  return result?{code:result.state==="matched"||result.state==="absent"?"accepted":"uncertain",state:result.state}:{code:"uncertain"};
 }catch{return {code:"uncertain"};}
}
/** Explicit cleanup of one exact own source. A lost DELETE is not retried
 * automatically. Current admin may explicitly recheck a pending delete;
 * complete exact absence finalizes locally without another provider write. */
export async function deleteManagedProviderSource(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,context:string,confirmed:boolean,fetcher:typeof fetch=fetch,now=Date.now()):Promise<{code:"accepted"|"uncertain"|"unavailable";state?:ManagedProviderSourceRecord["state"]}>{
 if(!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type))||!actor.host||confirmed!==true||!hex.test(context))return {code:"unavailable"};
 const began=Date.now(),current=()=>now+Math.max(0,Date.now()-began);
 try{
  const s=await readCandidate(env,site,actor,type,current()),r=s?.attempt,known=r?.createId??r?.challengeId;if(!s||s.context!==context||!r||!known||s.p.legacy_source!==0||!(r.state==="matched"||r.state==="delete_pending"||(["submitted","uncertain","revoked"].includes(r.state)&&now>=r.leaseUntilMs)))return {code:"unavailable"};
  const proof=await readManagedRegistrationPreflight(env,site,fetcher,current());
  if(!proof.ok||proof.snapshot.channelUserId!==r.channelId||proof.snapshot.clientId!==r.clientId||!await verifyManagedRegistrationCurrentGrant(env.DB,s.r,proof.snapshot,proof.grant,current()))return {code:"unavailable"};
  const found=await readExactManagedInventory(env,r,fetcher);if(found.code==="unverified"||found.code==="found"&&found.id!==known)return {code:"uncertain"};
  const checked=await readCandidate(env,site,actor,type,current());if(!checked||checked.context!==context||!await verifyManagedRegistrationCurrentGrant(env.DB,checked.r,proof.snapshot,proof.grant,current())||!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type)))return {code:"unavailable"};
  const pending=await finishCreateObservation(env,site,actor,r,r.state==="delete_pending"?"retry_delete":"begin_delete",known,current(),r.version);if(!pending||pending.state!=="delete_pending")return {code:"uncertain"};
  if(found.code==="found"){
   const live=await readCandidate(env,site,actor,type,current());if(!live||live.p.latest_attempt_id!==pending.attemptId||live.p.latest_version!==pending.version||!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type)))return {code:"uncertain",state:"delete_pending"};
   const token=await getTwitchBotAppToken(env),url=new URL("https://api.twitch.tv/helix/eventsub/subscriptions");url.searchParams.set("id",known);
   const again=await readCandidate(env,site,actor,type,current());if(!again||again.p.latest_attempt_id!==pending.attemptId||again.p.latest_version!==pending.version||!await verifyManagedRegistrationCurrentGrant(env.DB,again.r,proof.snapshot,proof.grant,current())||!(managedProviderSourceReady(env,site)&&managedProviderTypeReady(env,type)))return {code:"uncertain",state:"delete_pending"};
   const response=await fetcher(url.toString(),{method:"DELETE",headers:{"Client-Id":r.clientId,Authorization:"Bearer "+token},redirect:"manual",signal:AbortSignal.timeout(4000)});
   if(response.status!==204){void response.body?.cancel().catch(()=>undefined);return {code:"uncertain",state:"delete_pending"};}
  }
  const done=await finishCreateObservation(env,site,actor,pending,"deleted",known,current(),pending.version);
  return done?.state==="deleted"?{code:"accepted",state:"deleted"}:{code:"uncertain",state:"delete_pending"};
 }catch{return {code:"uncertain"};}
}
