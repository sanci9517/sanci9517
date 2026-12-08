import type {Env} from "../types/env";
import {getSessionToken} from "./auth/session";
import {sessionLookupHash} from "./auth/require-auth";
import {DEFAULT_SITE_ID} from "./site-context";
import {requestHostSiteBinding,resolvedRequestSite} from "./site-domain";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";

/** Only construct from an authenticated, already host-resolved admin request.
 * Never accept actor/session identifiers from a browser JSON body. Internal
 * signed-provider evidence completion is not an administrator operation. */
type ManagedHostProof=Readonly<{origin:string;hostname:string;siteId:string;requiresVerifiedDomain:boolean}>;
export type ManagedLifecycleActor=Readonly<{userId:string;sessionHash:string;host?:ManagedHostProof}>;
export async function managedLifecycleActor(request:Request,env:Env,siteId:string,userId:string,hostAware=false):Promise<ManagedLifecycleActor|null>{
 const token=getSessionToken(request);
 const sessionHash=token?await sessionLookupHash(request,env,token,siteId):null;
 if(!sessionHash)return null;
 if(!hostAware)return Object.freeze({userId,sessionHash});
 const bound=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
 // The Worker already resolved its request host; every secondary route
 // requires that same binding. Only old direct first-site helper fixtures
 // without any resolved/bound origin retain their prior compatibility.
 if(!bound){return resolved||siteId!==DEFAULT_SITE_ID?null:Object.freeze({userId,sessionHash});}
 if(bound.siteId!==siteId||resolved&&resolved.siteId!==siteId)return null;
 return Object.freeze({userId,sessionHash,host:Object.freeze({...bound,origin:new URL(request.url).origin})});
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
export type ManagedLifecycleFenceEnv=Pick<Env,"SITE_HOST_BINDINGS"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_TENANT_ADMIN_ENABLED"|"SITE_SCOPED_SETTINGS_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY">;
export function managedLifecycleRequestFence(env:ManagedLifecycleFenceEnv,siteId:string,actor:ManagedLifecycleActor,now:number){
 if(!managedTenantRuntimeAllowed(env,siteId))return {sql:"0=1",values:[] as string[]};
 const membership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
 if(!membership&&siteId!==DEFAULT_SITE_ID)return {sql:"0=1",values:[] as string[]};
 const fence=membership?managedLifecycleActorFence(siteId,actor,now):{sql:`EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin'
 JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)`,values:[siteId,actor.sessionHash,actor.userId,new Date(now).toISOString()]};
 const host=actor.host;if(!host)return fence;
 const current=requestHostSiteBinding(new Request(host.origin),env);
 if(!current||host.siteId!==siteId||current.siteId!==siteId||current.hostname!==host.hostname||current.requiresVerifiedDomain!==host.requiresVerifiedDomain)return {sql:"0=1",values:[] as string[]};
 // The current verified persisted domain and membership/session must hold
 // in the very same read or mutation statement, not a second query.
 return host.requiresVerifiedDomain?{sql:fence.sql+" AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)",values:[...fence.values,host.hostname,siteId]}:fence;
}
/** Before serializing private status or diagnostics, prove the exact browser
 * session and active site/admin role in one statement. The initial route
 * grant is not enough: logout or demotion may race any intervening read. */
export async function managedLifecycleReadAllowed(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<boolean>{
 const fence=managedLifecycleRequestFence(env,siteId,actor,now);
 return !!await env.DB.prepare("SELECT 1 AS authorized WHERE "+fence.sql).bind(...fence.values).first();
}

/** Shared store boundary: a browser proof must use the current deployment
 * policy, not just its membership/session. Internal provider evidence has no
 * actor and is intentionally published under its separately signed fence. */
export function managedLifecycleStoreFence(siteId:string,actor:ManagedLifecycleActor|undefined,now:number,env?:ManagedLifecycleFenceEnv){
 if(!actor)return {sql:"1=1",values:[] as string[]};
 if(env)return managedLifecycleRequestFence(env,siteId,actor,now);
 return actor.host?{sql:"0=1",values:[] as string[]}:managedLifecycleActorFence(siteId,actor,now);
}
