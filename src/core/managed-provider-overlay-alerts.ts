import type {Env} from "../types/env";
import {type ManagedProviderEventType,managedProviderTypeReady,providerSourceTable,providerOverlayGrantTable} from "./managed-provider-source-policy";
import {managedProviderSourceReady,managedProviderSourceRuntimeFence} from "./twitch-managed-provider-source-store";
import {readVerifiedManagedSourceCallback} from "./chatbot-provider-events";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {createChatbotOverlayEvent,chatbotOverlayDetailsStatement,normalizeChatbotOverlayDetails,type ChatbotOverlayDetails,type ChatbotOverlayEventKind} from "./chatbot-overlay";
import {MANAGED_OBS_TOKEN_TABLE_SCHEMA,MANAGED_OBS_EVENT_TABLE_SCHEMA} from "./managed-obs-token";

const profile=[
 ["managed_provider_overlay_grants","table","a4e3abfa18b52ba4323c20c73ef0a372eaa37fb7881f2c4a921c8b2cc353922c"],
 ["managed_provider_overlay_receipt_site_time","index","831ec28ef80d8d48453c1a00551d0f237f2073a1fe24ce10522e88c7adc63322"],
 ["managed_provider_overlay_receipt_time","index","dff267d0c8a8a17924f0bc12a0122cd593513ebca2ef2c33557805c7cad9f040"],
 ["managed_provider_overlay_receipts","table","526ba9decb6140832b06dab8d5a421bcc90d0e25034a93c8d90949f600c20c8d"],
] as const;
const raidGrantProfile=[["managed_provider_raid_overlay_grants", "table", "669bf1ff4d998470a73314cbf8137bafae462f716ff6e4a9ee4c04de3c614682"]] as const;
type Schema={name:string;type:string;sql:string};
const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,"0")).join("");
const safeHash=/^[a-f0-9]{64}$/u;
export const managedProviderOverlayReady=(env:Env,site:string)=>env.TWITCH_MANAGED_PROVIDER_OVERLAY_READY==="enabled"&&managedProviderSourceReady(env,site);
const detailSchema=`CREATE TABLE chatbot_overlay_event_details (
  site_id TEXT NOT NULL,
  overlay_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  display_text TEXT CHECK(display_text IS NULL OR length(display_text) BETWEEN 1 AND 120),
  amount INTEGER CHECK(amount IS NULL OR (typeof(amount)='integer' AND amount BETWEEN 0 AND 1000000000)),
  PRIMARY KEY(site_id,overlay_id,event_id),
  FOREIGN KEY(site_id,overlay_id,event_id) REFERENCES chatbot_overlay_events(site_id,overlay_id,event_id) ON DELETE CASCADE,
  CHECK(display_text IS NOT NULL OR amount IS NOT NULL)
)`;
const overlayNames=["chatbot_overlay_tokens","chatbot_overlay_events","chatbot_overlay_event_details"];
const overlayDDL=[MANAGED_OBS_TOKEN_TABLE_SCHEMA,MANAGED_OBS_EVENT_TABLE_SCHEMA,detailSchema];
async function readSchema(env:Env,type:ManagedProviderEventType="channel.follow"){
 const selected=type==="channel.raid"?[...profile,...raidGrantProfile].sort((a,b)=>a[0].localeCompare(b[0])):profile;
 try{
  const names=selected.map(p=>p[0]);
  const {results}=await env.DB.prepare("SELECT name,type,sql FROM sqlite_master WHERE name IN ("+names.map(()=>"?").join(",")+") ORDER BY name").bind(...names).all<Schema>();
  if(results.length!==selected.length)return null;
  for(let i=0;i<results.length;i++){const r=results[i],p=selected[i];if(r.name!==p[0]||r.type!==p[1]||typeof r.sql!=="string"||await digest(r.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}
  return results;
 }catch{return null;}
}
const schemaFence=(schemas:Schema[])=>({sql:`NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.name=json_extract(j.value,'$.name') AND m.type=json_extract(j.value,'$.type') AND m.sql=json_extract(j.value,'$.sql')))
 AND (SELECT count(*) FROM sqlite_master WHERE type='table' AND ((name='chatbot_overlay_tokens' AND sql=?) OR (name='chatbot_overlay_events' AND sql=?) OR (name='chatbot_overlay_event_details' AND sql=?)))=3
 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND (tbl_name IN (?,?,?,?,?) OR (EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.name')='managed_provider_raid_overlay_grants') AND tbl_name='managed_provider_raid_overlay_grants')))`,args:[JSON.stringify(schemas),...overlayDDL,...overlayNames,"managed_provider_overlay_grants","managed_provider_overlay_receipts",JSON.stringify(schemas)]});
const tokenActive="EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=? AND t.overlay_id='main' AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?)";
type Grant={source_attempt_id:string;actor_id:string;enabled:number;version:number;changed_at_ms:number;actorCurrent:number};
type Source={attempt_id:string;create_id:string;callback:string};
type Snapshot={grant:Grant|null;source:Source|null;active:boolean;canEnable:boolean;canDisable:boolean;context:string;schemas:Schema[]};
async function readSnapshot(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,now:number):Promise<Snapshot|null>{
 if(!(managedProviderOverlayReady(env,site)&&managedProviderTypeReady(env,type))||!actor.host)return null;
 try{
  const schemas=await readSchema(env,type);if(!schemas)return null;
  const sf=schemaFence(schemas),af=managedLifecycleRequestFence(env,site,actor,now);
  const check=await env.DB.prepare("SELECT ("+sf.sql+") AS valid,("+af.sql+") AS auth,("+tokenActive+") AS token").bind(...sf.args,...af.values,site,now).first<{valid:number;auth:number;token:number}>();
  if(!check||check.valid!==1||check.auth!==1)return null;
  const grant=await env.DB.prepare(`SELECT source_attempt_id,actor_id,enabled,version,changed_at_ms,EXISTS(SELECT 1 FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1 WHERE m.site_id=g.site_id AND m.user_id=g.actor_id AND m.role='admin' AND m.status='active') AS actorCurrent FROM ${providerOverlayGrantTable(type)} g WHERE site_id=? AND event_type=?`).bind(site,type).first<Grant>();
  const candidate=await env.DB.prepare(`SELECT attempt_id,create_id,callback FROM ${providerSourceTable(type)} WHERE site_id=? AND event_type=? AND state='matched'`).bind(site,type).first<Source>();
  const fence=candidate?await managedProviderSourceRuntimeFence(env,site,type,candidate.callback,candidate.create_id,now):null;
  const source=candidate&&fence&&await env.DB.prepare("SELECT 1 WHERE "+fence.sql).bind(...fence.args).first()?candidate:null;
  const active=!!(grant&&grant.enabled===1&&grant.actorCurrent===1&&source&&source.attempt_id===grant.source_attempt_id&&check.token===1);
  const canEnable=!!source&&check.token===1&&!active,canDisable=grant?.enabled===1;
  const context=await digest(JSON.stringify(["managed-provider-overlay-v1",site,type,actor.userId,actor.sessionHash,actor.host.origin,grant,source,check.token]));
  return {grant,source,active,canEnable,canDisable,context,schemas};
 }catch{return null;}
}
export async function readManagedProviderOverlayAlert(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,now=Date.now()){
 const s=await readSnapshot(env,site,actor,type,now);return s?{context:s.context,active:s.active,canEnable:s.canEnable,canDisable:s.canDisable}:null;
}
/** Explicit and independently confirmed alert activation. It never grants
 * Twitch permissions, connects a provider, changes the live chat release,
 * or starts a Subathon. A source must already have matched signed proof. */
export async function mutateManagedProviderOverlayAlert(env:Env,site:string,actor:ManagedLifecycleActor,type:ManagedProviderEventType,context:string,confirm:boolean,enable:boolean){
 if(!(managedProviderOverlayReady(env,site)&&managedProviderTypeReady(env,type))||confirm!==true||!safeHash.test(context))return {code:"unavailable"} as const;
 try{
  const now=Date.now(),s=await readSnapshot(env,site,actor,type,now);
  if(!s||s.context!==context||!(enable?s.canEnable:s.canDisable))return {code:"unavailable"} as const;
  const sf=schemaFence(s.schemas),af=managedLifecycleRequestFence(env,site,actor,now);
  const source=s.source;
  const fence=enable&&source?await managedProviderSourceRuntimeFence(env,site,type,source.callback,source.create_id,now):null;
  if(enable&&(!source||!fence))return {code:"unavailable"} as const;
  const guard=`(${sf.sql}) AND (${af.sql}) ${enable?`AND (${fence!.sql}) AND ${tokenActive}`:""}`;
  const args=[...sf.args,...af.values,...(enable?[...fence!.args,site,now]:[])];
  const old=s.grant,sourceId=enable?source!.attempt_id:old!.source_attempt_id,at=Math.max(now,(old?.changed_at_ms??0)+1),next=(old?.version??0)+1;
  const write=old?env.DB.prepare(`UPDATE ${providerOverlayGrantTable(type)} SET source_attempt_id=?,actor_id=?,enabled=?,version=?,changed_at_ms=?
   WHERE site_id=? AND event_type=? AND source_attempt_id=? AND actor_id=? AND enabled=? AND version=? AND changed_at_ms=? AND ${guard}`)
    .bind(sourceId,actor.userId,Number(enable),next,at,site,type,old.source_attempt_id,old.actor_id,old.enabled,old.version,old.changed_at_ms,...args):
   env.DB.prepare(`INSERT INTO ${providerOverlayGrantTable(type)}(site_id,event_type,source_attempt_id,actor_id,enabled,version,changed_at_ms)
    SELECT ?,?,?,?,?,?,? WHERE ${guard} ON CONFLICT DO NOTHING`).bind(site,type,sourceId,actor.userId,Number(enable),next,at,...args);
  if(!(managedProviderOverlayReady(env,site)&&managedProviderTypeReady(env,type)))return {code:"unavailable"} as const;
  const result=await write.run();if(!result.success||result.meta.changes!==1)return {code:"unavailable"} as const;
  const after=await readSnapshot(env,site,actor,type,Date.now());
  if(!after||after.grant?.version!==next||after.grant.enabled!==Number(enable)||enable&&!after.active)return {code:"uncertain"} as const;
  return {code:"accepted",alertActive:after.active} as const;
 }catch{return {code:"uncertain"} as const;}
}
const KINDS:Record<ManagedProviderEventType,ChatbotOverlayEventKind>={"channel.raid":"raid","channel.follow":"follow","channel.subscribe":"sub","channel.subscription.gift":"sub","channel.cheer":"cheer"};
/** Exactly one local alert for one verified delivery. No legacy flow engine,
 * Twitch send, rewards, or raw provider payload. Final receipt, event and
 * bounded details are one D1 batch, guarded by current source/role/token. */
export async function emitManagedProviderOverlayAlert(env:Env,site:string,evt:unknown,now=Date.now()){
 if(!managedProviderOverlayReady(env,site))return;
 try{
  const proof=readVerifiedManagedSourceCallback(env,site,evt);
  if(!proof||!managedProviderTypeReady(env,proof.type)||proof.kind!=="event"||!proof.alert||proof.occurredAtMs>now||now-proof.occurredAtMs>60_000)return;
  const schemas=await readSchema(env,proof.type);if(!schemas)return;
  const sf=schemaFence(schemas),fence=await managedProviderSourceRuntimeFence(env,site,proof.type,proof.callback,proof.providerSubscriptionId,now);
  if(!fence)return;
  const details:ChatbotOverlayDetails|undefined=normalizeChatbotOverlayDetails(proof.alert)??undefined;
  const event=createChatbotOverlayEvent(KINDS[proof.type],now,30_000,details);if(!event)return;
  const hash=await digest(JSON.stringify(["managed-provider-overlay-delivery-v1",site,proof.deliveryId]));
  // The event cannot precede explicit activation. A separate signed source
  // is required again after rotation or deletion; a grant won't attach to it.
  const grant=`EXISTS(SELECT 1 FROM ${providerOverlayGrantTable(proof.type)} g JOIN site_memberships m ON m.site_id=g.site_id AND m.user_id=g.actor_id AND m.status='active' AND m.role='admin' JOIN users u ON u.id=m.user_id AND u.is_active=1
   WHERE g.site_id=? AND g.event_type=? AND g.source_attempt_id=? AND g.enabled=1 AND g.changed_at_ms<=?)`;
  const receipt=env.DB.prepare(`INSERT INTO managed_provider_overlay_receipts(site_id,delivery_hash,event_id,received_at_ms)
   SELECT ?,?,?,? WHERE ${sf.sql} AND ${fence.sql} AND ${grant} AND ${tokenActive}
   AND (SELECT count(*) FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND occurred_at_ms>?)<10
   AND (SELECT count(*) FROM managed_provider_overlay_receipts WHERE site_id=? AND received_at_ms>?)<500
   AND (SELECT count(*) FROM managed_provider_overlay_receipts WHERE received_at_ms>?)<5000
   ON CONFLICT DO NOTHING`).bind(site,hash,event.id,now,...sf.args,...fence.args,site,proof.type,proof.generation,proof.occurredAtMs,site,now,site,now-60_000,site,now-86400000,now-86400000);
  const insert=env.DB.prepare(`INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms)
   SELECT ?,'main',?,?,?,? WHERE EXISTS(SELECT 1 FROM managed_provider_overlay_receipts WHERE site_id=? AND delivery_hash=? AND event_id=?)`).bind(site,event.id,event.kind,event.occurredAtMs,event.expiresAtMs,site,hash,event.id);
  const detail=chatbotOverlayDetailsStatement(env.DB,site,"main",event);
  if(!managedProviderOverlayReady(env,site)||readVerifiedManagedSourceCallback(env,site,evt)!==proof)return;
  await env.DB.batch([receipt,insert,...(detail?[detail]:[])]);
 }catch{/* Fail closed. No retry or fallback into the legacy effect engine. */}
}
export async function purgeManagedProviderOverlayReceipts(env:Env,now=Date.now()){
 if(env.TWITCH_MANAGED_PROVIDER_OVERLAY_READY!=="enabled")return;
 try{const schemas=await readSchema(env);if(!schemas)return;const sf=schemaFence(schemas);
  await env.DB.prepare(`DELETE FROM managed_provider_overlay_receipts WHERE rowid IN (SELECT rowid FROM managed_provider_overlay_receipts WHERE received_at_ms<? LIMIT 500) AND ${sf.sql}`).bind(now-86400000,...sf.args).run();
 }catch{/* no unbounded cleanup */}
}

/** One private, explicit read of accepted/queued natural event receipts.
 * Receipts are bounded/deduplicated; their existence is not OBS display proof. */
export async function readManagedProviderOverlayReceiptCount(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<number|null>{
 if(!managedProviderOverlayReady(env,site)||!actor.host||!Number.isSafeInteger(now)||now<86400000)return null;
 try{
  const schemas=await readSchema(env);if(!schemas)return null;
  const sf=schemaFence(schemas),af=managedLifecycleRequestFence(env,site,actor,now);
  const r=await env.DB.prepare(`SELECT (${sf.sql}) schema,(${af.sql}) authorized,(SELECT count(*) FROM (SELECT 1 FROM managed_provider_overlay_receipts WHERE site_id=? AND received_at_ms>=? AND received_at_ms<=? LIMIT 501)) n`).bind(...sf.args,...af.values,site,now-86400000,now).first<{n:number;schema:number;authorized:number}>();
  return r&&r.schema===1&&r.authorized===1&&Number.isSafeInteger(r.n)&&r.n>=0&&r.n<=500?r.n:null;
 }catch{return null;}
}
