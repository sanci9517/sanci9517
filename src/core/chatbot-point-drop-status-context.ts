/** Fixed aggregate only: opt-in managed owner/mod status reply. No titles,
 * claimant identities, arbitrary template input, provider lookup or mutation. */
import type {Env} from "../types/env";
import type {ChatbotCommand} from "./chatbot-commands";
import type {ManagedCommandActivation} from "./twitch-managed-bot-command-activation";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLoyaltyReady} from "./twitch-managed-bot-loyalty-capability";
export type PointDropStatusFlags=Pick<Env,"DB"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY"|"CREATOR_POINT_DROP_DRAFT_READY"|"TWITCH_MANAGED_BOT_POINT_DROP_READY"|"TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY"|"TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY"|"TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY">;
const trigger=/^[a-z][a-z0-9_-]{1,23}$/u,prefix=/^[!?.#$%&*+:-]$/u,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export function pointDropStatusTarget(c:ChatbotCommand|undefined):boolean{
 return !!c&&c.pointDropStatusDisclosure===true&&c.template==="{{pointdrop.status}}"&&c.pointsCost===0&&c.actionRef===null&&c.replyMode==="reply"&&c.availability==="always"&&!c.publicListed&&!c.argumentPolicy&&!c.counterBinding&&!c.counterMutation&&!c.replyPool&&!c.quoteBinding&&!c.timeTarget&&!c.followAgeDisclosure&&c.aliases.length===0&&/^[a-z0-9_-]+$/u.test(c.trigger)&&!c.roles.ownerBypass&&c.roles.anyOf.includes("owner")&&c.roles.anyOf.every(r=>r==="owner"||r==="moderator")&&!c.roles.allOf.length&&!c.roles.noneOf.length&&c.globalCooldownSeconds>=5&&c.userCooldownSeconds>=15;
}
export function pointDropStatusReady(env:PointDropStatusFlags,siteId:string){return env.TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY==="enabled"&&env.TWITCH_MANAGED_BOT_POINT_DROP_READY==="enabled"&&env.CREATOR_POINT_DROP_DRAFT_READY==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&managedTenantRuntimeAllowed(env,siteId)&&managedLoyaltyReady(env);}
const objects=["community_point_drop_sessions","community_point_drop_sessions_current","community_point_drop_sessions_global_day","community_point_drop_sessions_site_day","community_point_drop_claims","community_point_drop_session_launch_guard","community_point_drop_session_stop_guard","community_point_drop_claim_guard","community_point_drop_claim_award","community_point_drop_claim_immutable"];
export async function pointDropStatusStorageReady(env:PointDropStatusFlags,siteId:string){
 if(!pointDropStatusReady(env,siteId))return false;
 try{const r=await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?,?,?,?)").bind(...objects).first<{n:number}>();return r?.n===objects.length;}catch{return false;}
}
const scope="s.site_id=? AND s.state='open' AND s.starts_at_ms<=? AND s.ends_at_ms>? AND s.channel_connection_id=? AND s.broadcaster_id=? AND s.bot_user_id=? AND s.attempt_id=? AND s.registration_version=? AND s.activation_version=? AND s.activation_draft_revision=? AND s.channel_generation=? AND s.operator_generation=? AND s.prefix=?";
const scopeArgs=(a:ManagedCommandActivation,now:number)=>[a.registration.siteId,now,now,a.registration.channelConnectionId,a.registration.channelUserId,a.registration.botUserId,a.registration.attemptId,a.registration.version,a.activationVersion,a.draftRevision,a.registration.channelGeneration,a.registration.operatorGeneration,a.config.prefix];
type Raw=Readonly<{session_id:string;amount:number;max_claims:number;claimed:number;audience:"viewer"|"subscriber";claim_trigger:string;ends_at_ms:number}>;
export type PointDropStatusEvidence=Readonly<{siteId:string;commandId:string;binding:string;observedAtMs:number;row:Raw|null;text:string}>;
const issued=new WeakSet<object>();
const binding=(a:ManagedCommandActivation)=>JSON.stringify(scopeArgs(a,0));
export async function readPointDropStatusEvidence(env:PointDropStatusFlags,a:ManagedCommandActivation,c:ChatbotCommand,now=Date.now()):Promise<PointDropStatusEvidence|undefined>{
 if(!c.enabled||!pointDropStatusTarget(c)||!integer(now,0,Number.MAX_SAFE_INTEGER-600000)||!a.loyalty||!await pointDropStatusStorageReady(env,a.registration.siteId))return;
 try{
  const result=await env.DB.prepare("SELECT s.session_id,s.amount,s.max_claims,s.audience,s.claim_trigger,s.ends_at_ms,(SELECT count(*) FROM community_point_drop_claims cl WHERE cl.site_id=s.site_id AND cl.session_id=s.session_id) AS claimed FROM community_point_drop_sessions s WHERE "+scope+" LIMIT 2").bind(...scopeArgs(a,now)).all<Raw>();
  if(result.results.length>1)return;
  const r=result.results[0]??null;if(r&&(!uuid.test(r.session_id)||!trigger.test(r.claim_trigger)||!prefix.test(a.config.prefix)||!integer(r.amount,1,100)||!integer(r.max_claims,1,100)||!integer(r.claimed,0,r.max_claims)||!["viewer","subscriber"].includes(r.audience)||!integer(r.ends_at_ms,now+1,now+600000)))return;
  const text=r?"Ponteső: "+a.config.prefix+r.claim_trigger+" · "+r.amount+" pont/fő · "+r.claimed+"/"+r.max_claims+" · "+r.claimed*r.amount+" pont kiosztva · "+(r.audience==="subscriber"?"feliratkozóknak":"jogosult nézőknek")+" · kb. "+Math.ceil((r.ends_at_ms-now)/1000)+" mp.":"Nincs aktív ponteső.";
  const proof=Object.freeze({siteId:a.registration.siteId,commandId:c.id,binding:binding(a),observedAtMs:now,row:r?Object.freeze({...r}):null,text});issued.add(proof);return proof;
 }catch{return;}
}
export function pointDropStatusEvidenceValid(e:PointDropStatusEvidence|undefined,a:ManagedCommandActivation,c:ChatbotCommand|undefined,now:number):boolean{
 if(!pointDropStatusTarget(c))return e===undefined&&!c?.pointDropStatusDisclosure;
 return !!e&&issued.has(e)&&e.siteId===a.registration.siteId&&e.commandId===c?.id&&e.binding===binding(a)&&integer(now,e.observedAtMs,e.observedAtMs+15000)&&(!e.row||e.row.ends_at_ms>now);
}
export function pointDropStatusFinalFence(e:PointDropStatusEvidence|undefined,a:ManagedCommandActivation,c:ChatbotCommand|undefined,now:number):{sql:string;args:(string|number)[]}{
 if(!pointDropStatusEvidenceValid(e,a,c,now))return {sql:"0",args:[]};if(!e)return {sql:"1",args:[]};
 const presence="(SELECT count(*) FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?,?,?,?))=10";
 if(!e.row)return {sql:presence+" AND NOT EXISTS(SELECT 1 FROM community_point_drop_sessions s WHERE "+scope+")",args:[...objects,...scopeArgs(a,now)]};
 const r=e.row;
 return {sql:presence+" AND EXISTS(SELECT 1 FROM community_point_drop_sessions s WHERE "+scope+" AND s.session_id=? AND s.amount=? AND s.max_claims=? AND s.audience=? AND s.claim_trigger=? AND s.ends_at_ms=? AND (SELECT count(*) FROM community_point_drop_claims cl WHERE cl.site_id=s.site_id AND cl.session_id=s.session_id)=?)",args:[...objects,...scopeArgs(a,now),r.session_id,r.amount,r.max_claims,r.audience,r.claim_trigger,r.ends_at_ms,r.claimed]};
}
