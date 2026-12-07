import type {Env} from "../types/env";
import {getSessionToken} from "./auth/session";
import {sessionLookupHash} from "./auth/require-auth";
import {DEFAULT_SITE_ID} from "./site-context";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";

/** Only construct from an authenticated, already host-resolved admin request.
 * Never accept actor/session identifiers from a browser JSON body. Internal
 * signed-provider evidence completion is not an administrator operation. */
export type ManagedLifecycleActor=Readonly<{userId:string;sessionHash:string}>;
export async function managedLifecycleActor(request:Request,env:Env,siteId:string,userId:string):Promise<ManagedLifecycleActor|null>{
 const token=getSessionToken(request);
 const sessionHash=token?await sessionLookupHash(request,env,token,siteId):null;
 return sessionHash?Object.freeze({userId,sessionHash}):null;
}
/** Re-check the exact initiating session in the same SQL statement as a
 * user-requested write. The legacy compatibility path (membership feature
 * off) and internal provider evidence writers continue without this fence. */
export function managedLifecycleActorFence(siteId:string,actor:ManagedLifecycleActor|undefined,now:number){
 if(!actor)return {sql:"1=1",values:[] as string[]};
 return {sql:`EXISTS(SELECT 1 FROM site_memberships m JOIN sites s ON s.id=m.site_id AND s.status='active'
 JOIN users u ON u.id=m.user_id AND u.is_active=1 JOIN sessions sess ON sess.user_id=u.id
 WHERE m.site_id=? AND m.user_id=? AND m.role='admin' AND m.status='active' AND sess.token_hash=? AND sess.expires_at>?)`,
 values:[siteId,actor.userId,actor.sessionHash,new Date(now).toISOString()]};
}

/** Exact admin request fence usable in the same statement as a protected
 * platform operation, including the documented first-site legacy session. */
export function managedLifecycleRequestFence(env:Env,siteId:string,actor:ManagedLifecycleActor,now:number){
 if(!managedTenantRuntimeAllowed(env,siteId))return {sql:"0=1",values:[] as string[]};
 const membership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
 if(!membership&&siteId!==DEFAULT_SITE_ID)return {sql:"0=1",values:[] as string[]};
 return membership?managedLifecycleActorFence(siteId,actor,now):{sql:`EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin'
 JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)`,values:[siteId,actor.sessionHash,actor.userId,new Date(now).toISOString()]};
}
/** Before serializing private status or diagnostics, prove the exact browser
 * session and active site/admin role in one statement. The initial route
 * grant is not enough: logout or demotion may race any intervening read. */
export async function managedLifecycleReadAllowed(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<boolean>{
 const fence=managedLifecycleRequestFence(env,siteId,actor,now);
 return !!await env.DB.prepare("SELECT 1 AS authorized WHERE "+fence.sql).bind(...fence.values).first();
}
