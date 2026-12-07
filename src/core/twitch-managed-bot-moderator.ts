/** A channel owner explicitly opts in to the fixed, verified central bot role.
 * No arbitrary user/broadcaster IDs, follow, auto-regrant or chat activation.
 * https://dev.twitch.tv/docs/api/reference/moderation/#add-channel-moderator
 */
import type {Env} from "../types/env.ts";
import {managedLifecycleActorFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {auditStatement} from "./audit.ts";
import {readManagedModeratorProof} from "./twitch-managed-bot-registration-preflight.ts";
import {readTwitchChannelRoles,mutateTwitchChannelRole} from "./twitch-channel-roles.ts";

type Code="moderator_verified"|"moderator_missing"|"moderator_scope_required"|"role_result_unconfirmed"|"provider_rejected"|"connection_changed"|"storage_unavailable"|"provider_unavailable"|"channel_disconnected"|"channel_conflict"|"channel_grant_invalid"|"operator_grant_invalid"|"configuration_invalid"|"disabled";
export type ManagedModeratorResult=Readonly<{code:Code;canGrant:boolean}>;
const result=(code:Code,canGrant=false):ManagedModeratorResult=>Object.freeze({code,canGrant});

export async function manageCentralBotModerator(env:Env,siteId:string,actorId:string,action:"check"|"grant",authorize?:()=>Promise<boolean>,actor?:ManagedLifecycleActor):Promise<ManagedModeratorResult>{
  const authorized=async()=>{try{return !authorize||await authorize();}catch{return false;}};
  const prepared=await readManagedModeratorProof(env,siteId);
  if(!prepared.ok)return result(prepared.code);
  const proof=prepared.proof;
  if(!proof.canRead)return result("moderator_scope_required");
  const input={clientId:proof.clientId,accessToken:proof.accessToken,broadcasterId:proof.channelId,kind:"moderators" as const};
  const read=async()=> (await readTwitchChannelRoles({...input,userIds:[proof.botId]})).items.some(row=>row.id===proof.botId);
  let already:boolean;
  if(!await authorized())return result("connection_changed");
  try{already=await read();}catch{return result("provider_unavailable",proof.canGrant);}
  if(!await proof.stillCurrent()||!await authorized())return result("connection_changed");
  if(already)return result("moderator_verified",proof.canGrant);
  if(action==="check")return result("moderator_missing",proof.canGrant);
  if(!proof.canGrant)return result("moderator_scope_required");
  // Audit intent only. A failed audit or changed site/operator proof blocks the effect.
  try{
    const action="integration.twitch.managed_bot.moderator_requested",entity=siteId+":"+proof.channelId,metadata={kind:"moderators",operation:"add",managedBot:true};
    const fence=managedLifecycleActorFence(siteId,actor,Date.now());
    // Strict route requests may not commit even audit intent after the
    // initiating session has been revoked. A still valid other session or
    // membership for the actor is not enough.
    const audit=await (actor?env.DB.prepare("INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE "+fence.sql)
      .bind(crypto.randomUUID(),actorId,action,"twitch_channel",entity,JSON.stringify(metadata),...fence.values):
      auditStatement(env,actorId,action,"twitch_channel",entity,metadata)).run();
    if(audit.meta.changes!==1)return result(!await authorized()?"connection_changed":"storage_unavailable");
  }catch{return result("storage_unavailable");}
  if(!await proof.stillCurrent()||!await authorized())return result("connection_changed");
  let rejected=false;
  try{await mutateTwitchChannelRole({...input,operation:"add",userId:proof.botId});}
  catch(cause){
    // No retry: a timeout or Twitch conflict can mean the role already exists.
    rejected=cause instanceof Error&&["TWITCH_CHANNEL_ROLES_AUTHORIZATION_FAILED","TWITCH_CHANNEL_ROLES_FORBIDDEN","TWITCH_CHANNEL_ROLES_NOT_FOUND","TWITCH_CHANNEL_ROLES_PROVIDER_REJECTED","TWITCH_CHANNEL_ROLES_CONFLICT","TWITCH_CHANNEL_ROLES_RATE_LIMITED"].includes(cause.message);
  }
  // An HTTP success by itself is not role proof. Read the exact bot again.
  if(!await proof.stillCurrent()||!await authorized())return result("connection_changed");
  try{
    const confirmed=await read();
    if(!await proof.stillCurrent()||!await authorized())return result("connection_changed");
    if(confirmed)return result("moderator_verified",proof.canGrant);
  }catch{/* uncertain, never repeat the write */}
  return result(rejected?"provider_rejected":"role_result_unconfirmed",proof.canGrant);
}
