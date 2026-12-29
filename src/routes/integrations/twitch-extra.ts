import { describeTwitchNativeCapabilityReview } from '../../core/twitch-native-capability-review.ts';
import { executePowerUpAction, normalizePowerUpAction, readManageablePowerUps, TWITCH_POWER_UP_MANAGE_SCOPE } from "../../core/twitch-power-ups.ts";
import { normalizeTwitchContentLibraryQuery, readTwitchContentLibrary, normalizeTwitchVideoDeletionTarget, readTwitchVideoDeletionTarget, normalizeTwitchPublicMediaQuery, readTwitchPublicMedia, TWITCH_PUBLIC_MEDIA_KEYS } from "../../core/twitch-content-library.ts";
import { normalizeTwitchDeveloperAnalyticsQuery, readTwitchDeveloperAnalytics, TWITCH_DEVELOPER_ANALYTICS_SCOPES } from "../../core/twitch-developer-analytics.ts";
import { normalizeTwitchAudienceQuery, readTwitchAudience, TWITCH_AUDIENCE_SCOPES } from "../../core/twitch-audience.ts";
import { readTwitchInstalledExtensions, readTwitchActiveExtensions, readTwitchUserAuthorization, normalizeTwitchUserExtraAction, updateTwitchUserExtension, sendTwitchWhisper, TWITCH_EXTENSIONS_READ_SCOPE_OPTIONS, TWITCH_EXTENSIONS_WRITE_SCOPE_OPTIONS, TWITCH_WHISPERS_SCOPE } from '../../core/twitch-user-extras.ts';
import { normalizeTwitchGuestStarAction, normalizeTwitchGuestStarOwnedRemoval, executeTwitchGuestStarOwnedRemoval, normalizeTwitchGuestStarOwnedPlacement, executeTwitchGuestStarOwnedPlacement, normalizeTwitchGuestStarSettingsSnapshot, TWITCH_GUEST_STAR_SETTINGS_KEYS, isTwitchGuestStarReadAction, executeTwitchGuestStarAction, readTwitchCurrentGuestStarInvites, TWITCH_GUEST_STAR_READ_SCOPE, TWITCH_GUEST_STAR_MANAGE_SCOPE } from '../../core/twitch-guest-star.ts';
import { readTwitchChannelPolicy, normalizeTwitchChannelPolicySnapshot, sameTwitchChannelPolicy, normalizeTwitchChannelPolicyAction, executeTwitchChannelPolicyAction, TWITCH_CHANNEL_POLICY_WRITE_SCOPES } from '../../core/twitch-channel-policy.ts';
import { managedLifecycleActor, managedLifecycleActorFence } from '../../core/twitch-managed-bot-admin-authorization.ts';
import { DEFAULT_SITE_ID } from '../../core/site-context.ts';
import { requestHostSiteBinding,resolvedRequestSite } from '../../core/site-domain.ts';
import { auditStatement } from '../../core/audit.ts';
import { error, ok } from '../../core/response.ts';
import { getOwnedTwitchConnection, assertTwitchConnectionOwnership } from '../../core/twitch-site-ownership.ts';
import { getTwitchConnection, getValidTwitchAccessToken } from '../../core/twitch-oauth.ts';
import { decryptTwitchToken } from '../../core/twitch-crypto.ts';
import { normalizeTwitchShoutoutLogin, normalizeTwitchShoutoutTarget, readTwitchShoutoutTarget, sendTwitchConfirmedShoutout, twitchChatTimestamp, executeTwitchChatAction, normalizeTwitchChatAction, readTwitchPinnedChatMessage, readTwitchSharedChatSession, TWITCH_CHAT_ACTIONS_READ_SCOPE, TWITCH_CHAT_ACTIONS_MANAGE_SCOPE, TWITCH_SHOUTOUT_SCOPE } from '../../core/twitch-chat-actions.ts';
import { normalizeTwitchAutoModMessage, normalizeTwitchSuspiciousStatus, normalizeTwitchSuspiciousUserId, normalizeTwitchModeratedChannelsCursor, checkTwitchAutoModStatus, readTwitchModeratedChannels, setTwitchSuspiciousStatus, TWITCH_AUTOMOD_CHECK_SCOPE, TWITCH_MODERATED_CHANNELS_READ_SCOPE, TWITCH_SUSPICIOUS_USERS_MANAGE_SCOPE } from '../../core/twitch-moderation-extra.ts';
import { readTwitchTenantCatalog, normalizeTwitchTenantCatalogQuery, TWITCH_TENANT_CATALOG_SCOPES, readTwitchCommunityInsight, normalizeTwitchCommunityInsightQuery, TWITCH_COMMUNITY_INSIGHTS_SCOPES, readTwitchDiscovery, normalizeTwitchLeaderboardQuery, readTwitchLiveDirectory, normalizeTwitchLiveDirectoryQuery, readTwitchChatCatalog, readTwitchPublicCatalog, normalizeTwitchPublicCatalogQuery, normalizeTwitchChatCatalogQuery, TWITCH_DISCOVERY_SCOPES } from '../../core/twitch-discovery.ts';
import { executeTwitchConfirmedRaid, normalizeTwitchConfirmedRaidAction, TWITCH_RAID_SCOPE, readTwitchChannelICalendar, readTwitchAccountTools, readTwitchAccountBlockState, executeTwitchConfirmedVideoDeletion, executeTwitchAccountAction, normalizeTwitchAccountAction, normalizeTwitchClipDownloadIds, TWITCH_ACCOUNT_READ_SCOPES, TWITCH_ACCOUNT_WRITE_SCOPES } from '../../core/twitch-account-tools.ts';
import { twitchTenantManagementMediaWriteAllowed, twitchTenantManagementChatWriteAllowed, twitchTenantManagementExtraReadAllowed, twitchTenantManagementNativeSettingsWriteAllowed, twitchTenantManagementPinnedWriteAllowed, twitchTenantManagementModerationWriteAllowed } from '../../core/tenant-admin-boundary.ts';
import type { Env } from '../../types/env.ts';

// Called only by socialProviderRoute AFTER its site-admin/session gate.
export const TWITCH_EXTRA_ROUTES = ['chat-actions', 'chat-delete', 'pinned-chat-actions', 'shoutout', 'raid', 'automod-check', 'suspicious-status', 'moderation-extra', 'discovery', 'community-insights', 'account-tools', 'account-read', 'account-update', 'account-blocks', 'vod-delete', 'whisper-send', 'authorization-read', 'catalog-read', 'moderated-channels', 'guest-star', 'guest-star-read', 'extension-read', 'extension-update', 'guest-star-update', 'power-up-read', 'power-up-update', 'channel-policy', 'channel-policy-update', 'user-extras', 'audience', 'developer-analytics', 'content-library'] as const;
export type TwitchExtraRoute = typeof TWITCH_EXTRA_ROUTES[number];
const hasOwn = (value: object, key: string): boolean => Object.hasOwn(value, key);
const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const only = (body: Record<string, unknown>, keys: string[]) => Object.keys(body).every(key => keys.includes(key));
const required = (scope: string | null | readonly string[]): readonly string[] => typeof scope === 'string' ? [scope] : scope ?? [];

type ReadConnection = NonNullable<Awaited<ReturnType<typeof getTwitchConnection>>>;
type ReadAccess = {siteId:string;user:{id:string}};
type ReadEpoch = {
  sessionValid:number;grantValid:number;hostValid:number;id:string;broadcasterId:string;status:string;scopesJson:string;
  accessCiphertext:string;accessIv:string;refreshCiphertext:string;refreshIv:string;
  expiresAt:string;refreshLock:string|null;
};
function strictScopes(value:string):string[]|null {
  try {
    const parsed:unknown=JSON.parse(value);
    return Array.isArray(parsed)&&parsed.every(x=>typeof x==="string")?[...new Set(parsed)].sort():null;
  } catch { return null; }
}
/** Capture the validated connection's exact durable credential epoch.
 * Re-authenticate the initiating session for every boundary; neither a global
 * role nor a previously checked OAuth link grants authority after drift. */
async function captureTwitchExtraEpoch(
 request:Request,env:Env,access:ReadAccess,connection:ReadConnection,accessToken:string|null,
 expectedScopes?:readonly string[],requiredExtraScopes?:readonly string[],expectedBroadcasterId?:string
):Promise<Response|{check:()=>Promise<Response|null>}>{
 const {siteId,user}=access;
 const expected=expectedScopes?[...new Set(expectedScopes)].sort():strictScopes(connection.scopesJson);
 if(!expected)return error("TWITCH_CONNECTION_CHANGED",409);
 const changed=()=>error(expectedBroadcasterId!==undefined?"TWITCH_EXTRA_CONNECTION_CHANGED":"TWITCH_CONNECTION_CHANGED",409);
 const membership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
 if(!membership&&siteId!==DEFAULT_SITE_ID)return error("SITE_ACCESS_DENIED",403);
 let actor:Awaited<ReturnType<typeof managedLifecycleActor>>;
 try{actor=await managedLifecycleActor(request,env,siteId,user.id);}
 catch{return error("SITE_ACCESS_UNAVAILABLE",503);}
 if(!actor)return error("UNAUTHORIZED",401);
 const app={clientId:env.TWITCH_CLIENT_ID,clientSecret:env.TWITCH_CLIENT_SECRET};
 // Real Worker ingress always provides the resolved host, while the
 // explicitly staged tenant path additionally resolves one at session lookup.
 // Legacy direct-handler compatibility without host bindings is unchanged.
 const actualHost=resolvedRequestSite(request,env);
 const host=requestHostSiteBinding(request,env);
 const requireHost=Boolean(actualHost||env.SITE_HOST_BINDINGS!==undefined||env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&membership);
 if(requireHost&&(!host||host.siteId!==siteId||actualHost&&actualHost.siteId!==siteId))return error("SITE_ACCESS_DENIED",403);
 const sameContext=()=>{
   if(env.TWITCH_CLIENT_ID!==app.clientId||env.TWITCH_CLIENT_SECRET!==app.clientSecret||
      (env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled")!==membership)return false;
   if(!requireHost)return true;
   const current=requestHostSiteBinding(request,env);
   return !!host&&!!current&&current.hostname===host.hostname&&current.siteId===siteId&&current.requiresVerifiedDomain===host.requiresVerifiedDomain;
 };
 const hostFence=host?.requiresVerifiedDomain&&requireHost?`EXISTS(SELECT 1 FROM site_domains d JOIN sites s ON s.id=d.site_id AND s.status='active'
   WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL)`:"1";
 const hostValues=host?.requiresVerifiedDomain&&requireHost?[host.hostname,siteId]:[];
 const readEpoch=async():Promise<ReadEpoch|Response>=>{
   if(!sameContext())return changed();
   const now=Date.now(),expiresAfter=new Date(now).toISOString();
   const grant=membership?managedLifecycleActorFence(siteId,actor,now):{
     sql:`EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin'
       JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)`,
     values:[siteId,actor.sessionHash,actor.userId,expiresAfter]
   };
   // Session validity, the exact site's live admin grant and the credential
   // epoch share one SQLite snapshot. A role read followed by a connection
   // read would admit a grant revoked in that asynchronous gap. The LEFT JOIN
   // allows independent access-denied and missing-connection classifications.
   let current:ReadEpoch|null;
   try{current=await env.DB.prepare(
     `SELECT c.id,c.broadcaster_id AS broadcasterId,c.status,c.scopes_json AS scopesJson,
       c.access_token_ciphertext AS accessCiphertext,c.access_token_iv AS accessIv,c.refresh_token_ciphertext AS refreshCiphertext,
       c.refresh_token_iv AS refreshIv,c.access_token_expires_at AS expiresAt,c.refresh_lock_token AS refreshLock,
       EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1
         WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?) AS sessionValid,
       (${grant.sql}) AS grantValid,(${hostFence}) AS hostValid
       FROM (SELECT 1) AS snapshot LEFT JOIN site_twitch_connections c ON c.id=? AND c.site_id=? LIMIT 1`
   ).bind(actor.sessionHash,actor.userId,expiresAfter,...grant.values,...hostValues,connection.id,siteId).first<ReadEpoch>();}
   catch{return error("SITE_ACCESS_UNAVAILABLE",503);}
   if(!sameContext())return changed();
   if(!current||current.sessionValid!==1)return error("UNAUTHORIZED",401);
   if(current.grantValid!==1)return error(membership?"SITE_ACCESS_DENIED":"FORBIDDEN",403);
   if(current.hostValid!==1)return error("SITE_ACCESS_DENIED",403);
   if(current.id!==connection.id||current.broadcasterId!==connection.broadcasterId||current.status!=="connected")
     return expectedBroadcasterId!==undefined?changed():error("INTEGRATION_CONNECTION_NOT_FOUND",404);
   const scopes=strictScopes(current.scopesJson);
   if(requiredExtraScopes?.length&&(!scopes||!requiredExtraScopes.some(scope=>scopes.includes(scope))))return error("TWITCH_EXTRA_SCOPE_REQUIRED",403);
   if(!scopes||JSON.stringify(scopes)!==JSON.stringify(expected)||current.refreshLock!==null||
      typeof current.accessCiphertext!=="string"||!current.accessCiphertext||typeof current.accessIv!=="string"||!current.accessIv||
      !Number.isFinite(Date.parse(current.expiresAt))||Date.parse(current.expiresAt)<=Date.now())
     return changed();
   return current;
 };
 const before=await readEpoch();if(before instanceof Response)return before;
 if(accessToken!==null&&(!env.TWITCH_TOKEN_ENCRYPTION_KEY||await decryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,before.accessCiphertext,before.accessIv)!==accessToken))return changed();
 return {check:async()=>{
   const current=await readEpoch();if(current instanceof Response)return current;
   if(current.accessCiphertext!==before.accessCiphertext||current.accessIv!==before.accessIv||current.refreshCiphertext!==before.refreshCiphertext||
      current.refreshIv!==before.refreshIv||current.expiresAt!==before.expiresAt)return changed();
   return null;
 }};
}
class ExtraWriteDenied extends Error{
 readonly response:Response;
 constructor(response:Response){super("TWITCH_EXTRA_WRITE_DENIED");this.response=response;}
}
/** Read-only provider boundary, including POST-only simulations. No private
 * result is released after session, scope or exact credential epoch changes. */
export async function fencedTwitchRead(
 request:Request,env:Env,access:ReadAccess,connection:ReadConnection,accessToken:string|null,
 invoke:(beforeProviderRead:()=>Promise<void>)=>Promise<unknown>,expectedScopes?:readonly string[],requiredExtraScopes?:readonly string[]
):Promise<Response>{
 const fence=await captureTwitchExtraEpoch(request,env,access,connection,accessToken,expectedScopes,requiredExtraScopes);
 if(fence instanceof Response)return fence;
 const before=await fence.check();if(before)return before;
 try{
   const result=await invoke(async()=>{const failure=await fence.check();if(failure)throw new ExtraWriteDenied(failure);});
   const after=await fence.check();if(after)return after;
   return ok(result);
 }catch(cause){
   if(cause instanceof ExtraWriteDenied)return cause.response;
   // Failed provider reads (including invalid/malformed responses) are still
   // observations of the old account. Do not expose their classifications
   // after authorization or the validated credential epoch has moved.
   const after=await fence.check();if(after)return after;
   throw cause;
 }
}

// Only endpoint-specific inputs are accepted; the server controls all actor IDs.
export async function twitchExtraRoute(request: Request, env: Env, access: { siteId: string; user: { id: string } }, route: TwitchExtraRoute, readJson: (request: Request) => Promise<{ok:true;value:unknown}|{ok:false;status:400|413}>): Promise<Response> {
  const method = request.method;
  const stagedOwnRead = route==='authorization-read' || route === 'guest-star-read' || route === 'extension-read' || route === 'power-up-read' || (route==='account-blocks'||route==='vod-delete'||route==='whisper-send')&&method==='GET';
  const stagedOwnWrite = route === 'guest-star-update' || route === 'extension-update' || route === 'power-up-update' || (route==='account-blocks'||route==='vod-delete'||route==='whisper-send')&&method==='POST';
  const ownWriteStage = () => twitchTenantManagementExtraReadAllowed(env,access.siteId)&&(route==='vod-delete'?twitchTenantManagementMediaWriteAllowed(env,access.siteId):route==='whisper-send'?twitchTenantManagementChatWriteAllowed(env,access.siteId):twitchTenantManagementNativeSettingsWriteAllowed(env,access.siteId));
  const requireOwnWriteStage = () => {if(stagedOwnWrite&&!ownWriteStage())throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
  const requireOwnReadStage = () => {if(stagedOwnRead&&(!twitchTenantManagementExtraReadAllowed(env,access.siteId)||(route==='power-up-read'||route==='account-blocks'||route==='vod-delete'||route==='whisper-send')&&!ownWriteStage()))throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
  if (stagedOwnRead && method !== 'GET') return error('METHOD_NOT_ALLOWED',405);
  if (stagedOwnWrite && method !== 'POST') return error('METHOD_NOT_ALLOWED',405);
  if (method !== 'GET' && method !== 'POST') return error('METHOD_NOT_ALLOWED', 405);
  if (method === 'POST' && (request.headers.get('origin') !== new URL(request.url).origin ||
      ![null,'same-origin','none'].includes(request.headers.get('Sec-Fetch-Site')))) return error('CSRF_ORIGIN_INVALID', 403);
  const url = new URL(request.url);
  let body: Record<string, unknown> | null = null;
  if (method === 'POST') {
    const parsed = await readJson(request);
    if (!parsed.ok) return error(parsed.status === 413 ? 'REQUEST_TOO_LARGE' : 'INVALID_JSON', parsed.status);
    body = record(parsed.value);
    if (!body) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
    if (url.searchParams.size) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
  }
  const kind = url.searchParams.get('kind') ?? '';
  const liveFilterKeys = ['userIds','logins','gameIds','languages','first','type','after','before'];
  const leaderboardFilterKeys = ['period','count','start','userId'];
  const chatCatalogFilterKeys = ['resource','target','ids','after'];
  const publicCatalogFilterKeys = ['resource','ids','logins','igdbIds','names','query','target','teamName','first','liveOnly','after'];
  if (method === 'GET') {
    const allowedParams = route === 'developer-analytics' ? ['kind','query','after','start','end'] :
      route === 'content-library' ? ['kind','query','after','type','period','sort','featured','start','end'] :
      route === 'discovery' && kind === 'live-directory' ? ['kind',...liveFilterKeys] :
      route === 'discovery' && kind === 'chat-catalog' ? ['kind',...chatCatalogFilterKeys] :
      route === 'discovery' && kind === 'public-media' ? ['kind',...TWITCH_PUBLIC_MEDIA_KEYS] :
      route === 'discovery' && kind === 'public-catalog' ? ['kind',...publicCatalogFilterKeys] :
      route === 'discovery' && kind === 'bits-leaderboard' ? ['kind',...leaderboardFilterKeys] : ['kind','query','after'];
    for (const key of url.searchParams.keys()) if (!allowedParams.includes(key) || url.searchParams.getAll(key).length !== 1) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
  }
  const query = url.searchParams.get('query') ?? undefined;
  const cursor = url.searchParams.get('after') ?? undefined;
  type Context = { clientId: string; clientSecret: string; accessToken: string; broadcasterId: string; connectionId: string; siteScopes:readonly string[]; beforeProviderRead?:()=>Promise<void>; beforeProviderWrite?:()=>Promise<void> };
  let invoke: (ctx: Context) => Promise<unknown>;
  let scopes: readonly string[] = [];
  let intent: string | null = null;
  let auditMetadata:Record<string,unknown>={};
  // This is a stale-page guard, never a caller-controlled source identity.
  let expectedBroadcasterId: string | undefined;
  let expectedConnectionId: string | undefined;
  function removeExpectedBroadcaster(input: Record<string, unknown>): boolean {
    if (!hasOwn(input, 'expectedBroadcasterId')) return true;
    if (typeof input.action !== 'string'  || typeof input.expectedBroadcasterId !== 'string' || !/^\d{1,32}$/u.test(input.expectedBroadcasterId)) return false;
    expectedBroadcasterId = input.expectedBroadcasterId;
    delete input.expectedBroadcasterId;
    return true;
  }
  if(body&&!removeExpectedBroadcaster(body))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
  if (route === 'power-up-read') {
    if(!ownWriteStage())return error('SITE_FEATURE_UNAVAILABLE',403);
    if(kind!=='manageable'||url.searchParams.size!==1)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=[TWITCH_POWER_UP_MANAGE_SCOPE];
    const check=()=>{if(!ownWriteStage())throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
    invoke=async ctx=>{const out=await readManageablePowerUps({...ctx,beforeProviderRead:async()=>{check();await ctx.beforeProviderRead?.();check();}});check();return {...out,broadcasterId:ctx.broadcasterId,connectionId:ctx.connectionId};};
  } else if (route === 'power-up-update') {
    if(!ownWriteStage())return error('SITE_FEATURE_UNAVAILABLE',403);
    if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
    const {confirmed:_confirmed,expectedConnectionId:expectedConnection,...input}=body!;
    const action=normalizePowerUpAction(input);
    if(typeof expectedConnection!=='string'||!/^[A-Za-z0-9_-]{1,120}$/u.test(expectedConnection))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    expectedConnectionId=expectedConnection;
    if(!expectedBroadcasterId||!action)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=[TWITCH_POWER_UP_MANAGE_SCOPE];intent='power_up.'+action.action;
    invoke=ctx=>executePowerUpAction(ctx,action);
  } else if (route === 'automod-check') {
    // POST is the documented Helix simulation, not a provider mutation.
    // Keep it separate from the legacy broad moderation-extra POST surface.
    if (!twitchTenantManagementExtraReadAllowed(env,access.siteId)) return error('SITE_FEATURE_UNAVAILABLE',403);
    if (method !== 'POST') return error('METHOD_NOT_ALLOWED',405);
    if (!expectedBroadcasterId || body!.action !== 'check-automod' || !only(body!, ['action','message']))
      return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    const message=normalizeTwitchAutoModMessage(body!.message);
    if (!message) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=[TWITCH_AUTOMOD_CHECK_SCOPE];
    // Exactly one normalized sample, own server-derived broadcaster, generated
    // provider correlation ID and boolean projection. No audit or write capability.
    invoke=ctx=>checkTwitchAutoModStatus({...ctx,message});
  } else if(route === 'suspicious-status'){
    // Narrow, manual own-channel moderation, separate from the legacy API.
    // A public exact-login lookup is not evidence of chat presence, current
    // suspicious status or provider eligibility. The provider decides those.
    const stage=()=>twitchTenantManagementExtraReadAllowed(env,access.siteId)&&twitchTenantManagementModerationWriteAllowed(env,access.siteId);
    if(!stage())return error('SITE_FEATURE_UNAVAILABLE',403);
    const requireStage=()=>{if(!stage())throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
    const guardedContext=(ctx:Context):Context=>({...ctx,
      beforeProviderRead:async()=>{requireStage();await ctx.beforeProviderRead?.();requireStage();},
      beforeProviderWrite:async()=>{requireStage();await ctx.beforeProviderWrite?.();requireStage();}
    });
    scopes=[TWITCH_SUSPICIOUS_USERS_MANAGE_SCOPE];
    if(method==='GET'){
      const targetLogin=normalizeTwitchShoutoutLogin(query);
      if(kind!=='target'||!targetLogin||cursor!==undefined)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke=async ctx=>{
        const target=await readTwitchShoutoutTarget({...guardedContext(ctx),targetLogin});
        requireStage();
        return target;
      };
    }else{
      if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const targetLogin=normalizeTwitchShoutoutLogin(body!.targetLogin);
      const targetId=normalizeTwitchSuspiciousUserId(body!.targetUserId);
      const status=normalizeTwitchSuspiciousStatus(body!.status);
      if(!expectedBroadcasterId||body!.action!=='suspicious-status'||!only(body!,['action','targetLogin','targetUserId','status','confirmed'])||!targetLogin||!targetId||!status)
        return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      intent='moderation.suspicious_status';
      invoke=async ctx=>{
        const guarded=guardedContext(ctx);
        const current=await readTwitchShoutoutTarget({...guarded,targetLogin});
        if(!current||current.id!==targetId||await readTwitchSharedChatSession(guarded))
          throw Error('TWITCH_SUSPICIOUS_STATUS_PRECONDITION_FAILED');
        requireStage();
        // Twitch binds both broadcaster and moderator to the active site's
        // own OAuth identity. Never send a caller-supplied actor or foreign
        // channel, infer a sanction from bot data, or retry an uncertain call.
        const result=await setTwitchSuspiciousStatus({...guarded,moderatorId:ctx.broadcasterId,userId:current.id,status});
        if(!stage())throw Error('TWITCH_MODERATION_EXTRA_RESULT_UNCONFIRMED');
        return result;
      };
    }
  } else if(route === 'shoutout'){
    if(!twitchTenantManagementExtraReadAllowed(env,access.siteId)||!twitchTenantManagementChatWriteAllowed(env,access.siteId))return error('SITE_FEATURE_UNAVAILABLE',403);
    scopes=[TWITCH_SHOUTOUT_SCOPE];
    if(method==='GET'){
      const targetLogin=normalizeTwitchShoutoutLogin(query);
      if(kind!=='target'||!targetLogin||cursor!==undefined)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke=ctx=>readTwitchShoutoutTarget({...ctx,targetLogin});
    }else{
      if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed:_confirmed,...input}=body!;
      const action=normalizeTwitchShoutoutTarget(input);
      if(!expectedBroadcasterId||!action)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      intent='chat.shoutout';
      invoke=ctx=>sendTwitchConfirmedShoutout({...ctx,...action});
    }
  } else if(route === 'raid'){
    if(!twitchTenantManagementExtraReadAllowed(env,access.siteId)||!twitchTenantManagementMediaWriteAllowed(env,access.siteId))return error('SITE_FEATURE_UNAVAILABLE',403);
    scopes=[TWITCH_RAID_SCOPE];
    if(method==='GET'){
      const targetLogin=normalizeTwitchShoutoutLogin(query);
      if(kind!=='target'||!targetLogin||cursor!==undefined)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke=ctx=>readTwitchShoutoutTarget({...ctx,targetLogin});
    }else{
      if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed:_confirmed,...input}=body!;
      const action=normalizeTwitchConfirmedRaidAction(input);
      if(!expectedBroadcasterId||!action)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      intent='account.'+action.action;
      invoke=ctx=>executeTwitchConfirmedRaid({...ctx,action});
    }
  } else if (route === 'chat-delete') {
    // Separate tenant operation: never admit broad legacy chat-action writes.
    const stage=()=>twitchTenantManagementExtraReadAllowed(env,access.siteId)&&twitchTenantManagementChatWriteAllowed(env,access.siteId);
    if(!stage())return error('SITE_FEATURE_UNAVAILABLE',403);
    if(method!=='POST')return error('METHOD_NOT_ALLOWED',405);
    if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
    const {confirmed:_confirmed,...input}=body!;
    const action=normalizeTwitchChatAction(input);
    if(!expectedBroadcasterId||!action||(action.action!=='delete-message'&&action.action!=='clear-chat'))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=[TWITCH_CHAT_ACTIONS_MANAGE_SCOPE];
    intent='chat.'+action.action;
    const requireStage=()=>{if(!stage())throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
    invoke=async ctx=>{
      const guarded={...ctx,beforeProviderRead:async()=>{requireStage();await ctx.beforeProviderRead?.();requireStage();},
        beforeProviderWrite:async()=>{requireStage();await ctx.beforeProviderWrite?.();requireStage();}};
      requireStage();
      if(await readTwitchSharedChatSession(guarded))throw Error('TWITCH_CHAT_DELETE_PRECONDITION_FAILED');
      requireStage();
      // No atomic shared-session precondition exists in Helix: refuse an active
      // or unverified session, dispatch once using only our confirmed source.
      const result=await executeTwitchChatAction({...guarded,action});
      if(!stage())throw Error("TWITCH_CHAT_ACTIONS_RESULT_UNCONFIRMED");
      return result;
    };
  } else if (route === 'pinned-chat-actions') {
    // Separate exact route: legacy broad chat actions remain closed to tenants.
    if (!twitchTenantManagementPinnedWriteAllowed(env,access.siteId)) return error('SITE_FEATURE_UNAVAILABLE',403);
    if (method !== 'POST') return error('METHOD_NOT_ALLOWED',405);
    if (body!.confirmed !== true) return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
    const {confirmed: _confirmed, expectedPinnedStartsAt, expectedPinnedEndsAt, ...input}=body!;
    const action=normalizeTwitchChatAction(input);
    if (!expectedBroadcasterId || !twitchChatTimestamp(expectedPinnedStartsAt) ||
        (expectedPinnedEndsAt !== null && !twitchChatTimestamp(expectedPinnedEndsAt)) ||
        !action || !('messageId' in action) || !['update-pin','unpin','delete-message'].includes(action.action) ||
        (action.action === 'update-pin' && action.durationSeconds === undefined))
      return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=[TWITCH_CHAT_ACTIONS_MANAGE_SCOPE];
    intent=`chat.pinned_${action.action}`;
    invoke=async ctx=>{
      // Shared chat may span other broadcasters, so refuse any active session.
      if(await readTwitchSharedChatSession(ctx))throw Error('TWITCH_PINNED_CHAT_PRECONDITION_FAILED');
      const current=await readTwitchPinnedChatMessage(ctx);
      if(!current||current.messageId!==action.messageId||current.startsAt!==expectedPinnedStartsAt||current.endsAt!==expectedPinnedEndsAt)
        throw Error('TWITCH_PINNED_CHAT_PRECONDITION_FAILED');
      // Both reads are fenced, and the final provider write has an independent
      // exact actor/credential fence + audited intent. Helix does not expose
      // an atomic pin-version precondition; we dispatch only the confirmed ID.
      return executeTwitchChatAction({...ctx,action});
    };
  } else if (route === 'chat-actions') {
    if (method === 'GET') {
      if (query !== undefined || cursor !== undefined) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      if (kind === 'pinned') { scopes = [TWITCH_CHAT_ACTIONS_READ_SCOPE,TWITCH_CHAT_ACTIONS_MANAGE_SCOPE]; invoke = readTwitchPinnedChatMessage; }
      else if (kind === 'shared-session') invoke = readTwitchSharedChatSession;
      else return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
    } else {
      if (body!.confirmed !== true) return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED', 400);
      const {confirmed: _confirmed, ...input} = body!;
      const action = normalizeTwitchChatAction(input);
      if (!action) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      scopes = [action.action === 'shoutout' ? TWITCH_SHOUTOUT_SCOPE : TWITCH_CHAT_ACTIONS_MANAGE_SCOPE];
      intent = `chat.${action.action}`;
      invoke = ctx => executeTwitchChatAction({...ctx,action});
    }
  } else if (route === 'moderation-extra') {
    if (method === 'GET') {
      if (kind !== 'moderated-channels' || query !== undefined || normalizeTwitchModeratedChannelsCursor(cursor) === undefined) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      scopes = [TWITCH_MODERATED_CHANNELS_READ_SCOPE];
      invoke = ctx => readTwitchModeratedChannels({...ctx,cursor});
    } else if (body!.action === 'check-automod') {
      if (!only(body!, ['action','message']) || !normalizeTwitchAutoModMessage(body!.message)) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      scopes = [TWITCH_AUTOMOD_CHECK_SCOPE];
      invoke = ctx => checkTwitchAutoModStatus({...ctx,message:body!.message});
    } else if (body!.action === 'suspicious-status') {
      if (body!.confirmed !== true) return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED', 400);
      if (!only(body!, ['action','userId','status','confirmed']) || !normalizeTwitchSuspiciousUserId(body!.userId) || !normalizeTwitchSuspiciousStatus(body!.status)) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      scopes = [TWITCH_SUSPICIOUS_USERS_MANAGE_SCOPE]; intent = 'moderation.suspicious_status';
      invoke = ctx => setTwitchSuspiciousStatus({...ctx,moderatorId:ctx.broadcasterId,userId:body!.userId,status:body!.status});
    } else return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
  } else if (route === 'community-insights') {
    if(!twitchTenantManagementExtraReadAllowed(env,access.siteId))return error('SITE_FEATURE_UNAVAILABLE',403);
    if(method!=='GET')return error('METHOD_NOT_ALLOWED',405);
    if(query!==undefined)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    const selected=normalizeTwitchCommunityInsightQuery(kind,cursor);
    if(!selected)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=selected.kind==='custom-power-ups'?[TWITCH_COMMUNITY_INSIGHTS_SCOPES[selected.kind],TWITCH_POWER_UP_MANAGE_SCOPE]:[TWITCH_COMMUNITY_INSIGHTS_SCOPES[selected.kind]];
    invoke=ctx=>readTwitchCommunityInsight({...ctx,...selected});
  } else if (route === 'discovery') {
    if (method !== 'GET') return error('METHOD_NOT_ALLOWED', 405);
    if (kind === 'public-media') {
      const filters = Object.fromEntries(TWITCH_PUBLIC_MEDIA_KEYS.filter(key=>url.searchParams.has(key)).map(key=>[key,url.searchParams.get(key)]));
      if (!normalizeTwitchPublicMediaQuery(filters)) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke = ctx => readTwitchPublicMedia({...ctx,filters});
    } else if (kind === 'public-catalog') {
      const filters = Object.fromEntries(publicCatalogFilterKeys.filter(key=>url.searchParams.has(key)).map(key=>[key,url.searchParams.get(key)]));
      if (!normalizeTwitchPublicCatalogQuery(filters)) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke = ctx => readTwitchPublicCatalog({...ctx,filters});
    } else if (kind === 'chat-catalog') {
      const filters = Object.fromEntries(chatCatalogFilterKeys.filter(key=>url.searchParams.has(key)).map(key=>[key,url.searchParams.get(key)]));
      const normalized = normalizeTwitchChatCatalogQuery(filters);
      if (!normalized) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      scopes = normalized.resource === 'user-emotes' ? ['user:read:emotes'] : [];
      invoke = ctx => readTwitchChatCatalog({...ctx,filters});
    } else if (kind === 'live-directory') {
      const filters = Object.fromEntries(liveFilterKeys.filter(key=>url.searchParams.has(key)).map(key=>[key,url.searchParams.get(key)]));
      if (!normalizeTwitchLiveDirectoryQuery(filters)) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke = ctx => readTwitchLiveDirectory({...ctx,filters});
    } else {
      if (!hasOwn(TWITCH_DISCOVERY_SCOPES, kind)) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      const selected = kind as keyof typeof TWITCH_DISCOVERY_SCOPES;
      scopes = selected==='custom-power-ups'?['bits:read',TWITCH_POWER_UP_MANAGE_SCOPE]:required(TWITCH_DISCOVERY_SCOPES[selected]);
      if (selected === 'bits-leaderboard' && leaderboardFilterKeys.some(key=>url.searchParams.has(key))) {
        const leaderboard = normalizeTwitchLeaderboardQuery(Object.fromEntries(leaderboardFilterKeys.filter(key=>url.searchParams.has(key)).map(key=>[key,url.searchParams.get(key)])));
        if (!leaderboard) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
        invoke = ctx => readTwitchDiscovery({...ctx,kind:selected,leaderboard});
      } else invoke = ctx => readTwitchDiscovery({...ctx,kind:selected,query,cursor});
    }
  } else if (route === 'content-library') {
    if(method !== 'GET') return error('METHOD_NOT_ALLOWED',405);
    const selected = normalizeTwitchContentLibraryQuery({kind,query,cursor,...Object.fromEntries(['type','period','sort','featured','start','end'].map(key=>[key,url.searchParams.get(key)??undefined]))});
    if(!selected) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    invoke = ctx => readTwitchContentLibrary({...ctx,...selected});
  } else if (route === 'developer-analytics') {
    if (method !== 'GET') return error('METHOD_NOT_ALLOWED', 405);
    const selected = normalizeTwitchDeveloperAnalyticsQuery({kind,query,cursor,start:url.searchParams.get('start')??undefined,end:url.searchParams.get('end')??undefined});
    if (!selected) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
    scopes = [TWITCH_DEVELOPER_ANALYTICS_SCOPES[selected.kind]];
    invoke = ctx => readTwitchDeveloperAnalytics({...ctx,...selected});
  } else if (route === 'audience') {
    if (method !== 'GET') return error('METHOD_NOT_ALLOWED', 405);
    const selected = normalizeTwitchAudienceQuery({kind,query,cursor});
    if (!selected) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
    scopes = [TWITCH_AUDIENCE_SCOPES[selected.kind]];
    invoke = ctx => readTwitchAudience({...ctx,...selected});
  } else if (route === 'moderated-channels') {
    if(!twitchTenantManagementExtraReadAllowed(env,access.siteId))return error('SITE_FEATURE_UNAVAILABLE',403);
    if(method!=='GET')return error('METHOD_NOT_ALLOWED',405);
    if(kind!=='directory'||query!==undefined||(cursor!==undefined&&(!cursor.length||normalizeTwitchModeratedChannelsCursor(cursor)===undefined)))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=[TWITCH_MODERATED_CHANNELS_READ_SCOPE];
    const requireStage=()=>{if(!twitchTenantManagementExtraReadAllowed(env,access.siteId))throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
    invoke=async ctx=>{
      const result=await readTwitchModeratedChannels({...ctx,cursor,beforeProviderRead:async()=>{requireStage();await ctx.beforeProviderRead?.();requireStage();}});
      requireStage();
      return result;
    };
  } else if (route === 'catalog-read') {
    // Exact advanced-read stage; only explicit, single public lookup targets
    // and fixed owner-bound reads. No arbitrary actor/filter or mutation.
    if(!twitchTenantManagementExtraReadAllowed(env,access.siteId))return error('SITE_FEATURE_UNAVAILABLE',403);
    if(method!=='GET')return error('METHOD_NOT_ALLOWED',405);
    const selected=normalizeTwitchTenantCatalogQuery(kind,cursor,query);
    if(!selected)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=required(TWITCH_TENANT_CATALOG_SCOPES[selected.kind]);
    const requireStage=()=>{if(!twitchTenantManagementExtraReadAllowed(env,access.siteId))throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
    invoke=async ctx=>{
      const result=await readTwitchTenantCatalog({...ctx,...selected,beforeProviderRead:async()=>{
        requireStage();await ctx.beforeProviderRead?.();requireStage();
      }});
      requireStage();
      return result;
    };
  } else if (route === 'account-read') {
    // Secondary tenant read stage. One exact own clip ID is independently
    // checked at Helix before temporary URLs are issued. Calendar identity is
    // always derived server-side. No arbitrary filters/batch/write admission.
    if (!twitchTenantManagementExtraReadAllowed(env,access.siteId)) return error('SITE_FEATURE_UNAVAILABLE',403);
    if (method !== 'GET') return error('METHOD_NOT_ALLOWED',405);
    const requireStage=()=>{if(!twitchTenantManagementExtraReadAllowed(env,access.siteId))throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
    if(kind==='icalendar'){
      if(query!==undefined||cursor!==undefined)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke=async ctx=>{
        const calendar=await readTwitchChannelICalendar({broadcasterId:ctx.broadcasterId,beforeProviderRead:async()=>{requireStage();await ctx.beforeProviderRead?.();requireStage();}});
        requireStage();return {items:[calendar],nextCursor:null};
      };
    }else{
      if(kind==='clip-download'){
        if(cursor!==undefined||!normalizeTwitchClipDownloadIds(kind,query))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      }else if((kind!=='markers'&&kind!=='blocked-users')||query!==undefined||
        (cursor!==undefined&&(!cursor.length||cursor.length>4096||/[\u0000-\u001f\u007f]/u.test(cursor))))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      scopes=TWITCH_ACCOUNT_READ_SCOPES[kind];
      invoke=async ctx=>{
        const result=await readTwitchAccountTools({...ctx,kind,query,cursor,beforeProviderRead:async()=>{requireStage();await ctx.beforeProviderRead?.();requireStage();}});
        requireStage();return result;
      };
    }
  } else if (route==='authorization-read') {
    // App-wide provider authorization is diagnostic, not permission to
    // impersonate another tenant or use an app token for user effects.
    if(!twitchTenantManagementExtraReadAllowed(env,access.siteId))return error('SITE_FEATURE_UNAVAILABLE',403);
    if(method!=='GET')return error('METHOD_NOT_ALLOWED',405);
    if(kind!=='own'||url.searchParams.size!==1)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    invoke=async ctx=>{
      const local=[...new Set(ctx.siteScopes)].sort();
      if(local.length>256||local.some(s=>typeof s!=='string'||s.length>128||!/^[a-z0-9_]+(?::[a-z0-9_]+){1,3}$/u.test(s)))throw Error('TWITCH_USER_EXTRAS_INVALID_RESPONSE');
      const checked=await readTwitchUserAuthorization({clientId:ctx.clientId,clientSecret:ctx.clientSecret,broadcasterId:ctx.broadcasterId,siteScopes:local,beforeProviderRead:async()=>{requireOwnReadStage();await ctx.beforeProviderRead?.();requireOwnReadStage();}});
      requireOwnReadStage();
      const confirmed=local.filter(s=>checked.scopes.includes(s));
      return {scope:'site-local-app-grant',hasAuthorized:checked.hasAuthorized,confirmedScopes:confirmed,unconfirmedScopes:local.filter(s=>!confirmed.includes(s)),broadcasterId:ctx.broadcasterId,connectionId:ctx.connectionId,capabilityReview:describeTwitchNativeCapabilityReview(env,access.siteId,checked.hasAuthorized,local,confirmed)};
    };
  } else if (route === 'vod-delete') {
    // Destructive capability is single exact owned VOD, separate media
    // write stage, typed confirmation, never an editor-owned/bulk action.
    if(!ownWriteStage())return error('SITE_FEATURE_UNAVAILABLE',403);
    scopes=['channel:manage:videos'];
    if(method==='GET'){
      if(kind!=='target'||typeof query!=='string'||!/^[1-9][0-9]{0,31}$/u.test(query)||url.searchParams.size!==2||cursor!==undefined)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke=async ctx=>{
        const target=await readTwitchVideoDeletionTarget({...ctx,id:query});
        requireOwnReadStage();return {target,broadcasterId:ctx.broadcasterId,connectionId:ctx.connectionId};
      };
    }else{
      if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed:_confirmed,expectedConnectionId:expectedConnection,confirmation,expectedVideo,action,...extra}=body!;
      const expected=normalizeTwitchVideoDeletionTarget(expectedVideo);
      if(!expectedBroadcasterId||typeof expectedConnection!=='string'||!/^[A-Za-z0-9_-]{1,120}$/u.test(expectedConnection)||action!=='delete-video'||Object.keys(extra).length||!expected)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      if(confirmation!=='TÖRLÉS '+expected.id)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      expectedConnectionId=expectedConnection;intent='account.delete-video';auditMetadata={videoId:expected.id};
      invoke=ctx=>executeTwitchConfirmedVideoDeletion({...ctx,expected});
    }
  } else if (route === 'whisper-send') {
    // One manually confirmed personal message. Never use bot credentials,
    // persist the message/recipient in the audit, retry, or claim delivery.
    if(!ownWriteStage())return error('SITE_FEATURE_UNAVAILABLE',403);
    scopes=[TWITCH_WHISPERS_SCOPE];
    if(method==='GET'){
      const login=normalizeTwitchShoutoutLogin(query);
      if(kind!=='target'||!login||cursor!==undefined||url.searchParams.size!==2)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke=async ctx=>{
        const target=await readTwitchShoutoutTarget({...ctx,targetLogin:login});
        if(target&&!/^[1-9][0-9]{0,31}$/u.test(target.id))throw Error('TWITCH_USER_EXTRAS_INVALID_RESPONSE');
        requireOwnReadStage();return {target,broadcasterId:ctx.broadcasterId,connectionId:ctx.connectionId};
      };
    }else{
      if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed:_confirmed,expectedConnectionId:expectedConnection,targetLogin,...input}=body!;
      const action=normalizeTwitchUserExtraAction(input),login=normalizeTwitchShoutoutLogin(targetLogin);
      if(!expectedBroadcasterId||typeof expectedConnection!=='string'||!/^[A-Za-z0-9_-]{1,120}$/u.test(expectedConnection)||!login||!action||action.action!=='whisper'||!/^[1-9][0-9]{0,31}$/u.test(action.targetUserId)||action.message!==input.message||/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(action.message))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      expectedConnectionId=expectedConnection;intent='user.whisper';
      invoke=async ctx=>{
        const target=await readTwitchShoutoutTarget({...ctx,targetLogin:login});
        if(!target||target.id!==action.targetUserId||target.id===ctx.broadcasterId)throw Error('TWITCH_WHISPER_PRECONDITION_FAILED');
        return sendTwitchWhisper({...ctx,targetUserId:target.id,message:action.message});
      };
    }
  } else if (route === 'account-blocks') {
    // Exact personal account relationship, never channel moderation. Both
    // preview and a later write require the existing native settings stage.
    if(!ownWriteStage())return error('SITE_FEATURE_UNAVAILABLE',403);
    scopes=['user:manage:blocked_users'];
    if(method==='GET'){
      const login=normalizeTwitchShoutoutLogin(query);
      if(kind!=='target'||!login||cursor!==undefined||url.searchParams.size!==2)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke=async ctx=>{
        const target=await readTwitchShoutoutTarget({...ctx,targetLogin:login});
        if(!target)return {target:null,broadcasterId:ctx.broadcasterId,connectionId:ctx.connectionId};
        if(!/^[1-9][0-9]{0,31}$/u.test(target.id))throw Error('TWITCH_ACCOUNT_TOOLS_INVALID_RESPONSE');
        const blocked=await readTwitchAccountBlockState({...ctx,targetUserId:target.id});
        requireOwnReadStage();return {target,blocked,broadcasterId:ctx.broadcasterId,connectionId:ctx.connectionId};
      };
    }else{
      if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed:_confirmed,expectedConnectionId:expectedConnection,targetLogin,expectedBlocked,...input}=body!;
      const action=normalizeTwitchAccountAction(input),login=normalizeTwitchShoutoutLogin(targetLogin);
      if(!expectedBroadcasterId||typeof expectedConnection!=='string'||!/^[A-Za-z0-9_-]{1,120}$/u.test(expectedConnection)||!login||!action||(action.action!=='block-user'&&action.action!=='unblock-user')||!/^[1-9][0-9]{0,31}$/u.test(action.userId)||typeof expectedBlocked!=='boolean'||expectedBlocked===(action.action==='block-user'))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      expectedConnectionId=expectedConnection;intent='account.'+action.action;
      invoke=async ctx=>{
        const target=await readTwitchShoutoutTarget({...ctx,targetLogin:login});
        if(!target||target.id!==action.userId||target.id===ctx.broadcasterId)throw Error('TWITCH_ACCOUNT_BLOCK_PRECONDITION_FAILED');
        const blocked=await readTwitchAccountBlockState({...ctx,targetUserId:target.id});
        if(blocked!==expectedBlocked)throw Error('TWITCH_ACCOUNT_BLOCK_PRECONDITION_FAILED');
        const desired=action.action==='block-user';
        await executeTwitchAccountAction({...ctx,action});
        // Provider has acknowledged. Verify the exact filtered state; a
        // later read failure cannot be treated as a safe retry.
        try{if(await readTwitchAccountBlockState({...ctx,targetUserId:target.id})!==desired)throw Error();}
        catch{throw Error('TWITCH_ACCOUNT_TOOLS_RESULT_UNCONFIRMED');}
        if(!ownWriteStage())throw Error('TWITCH_ACCOUNT_TOOLS_RESULT_UNCONFIRMED');
        return {ok:true,blocked:desired};
      };
    }
  } else if (route === 'account-update') {
    const stage=()=>twitchTenantManagementExtraReadAllowed(env,access.siteId)&&twitchTenantManagementNativeSettingsWriteAllowed(env,access.siteId);
    if(!stage())return error('SITE_FEATURE_UNAVAILABLE',403);
    if(method!=='POST')return error('METHOD_NOT_ALLOWED',405);
    if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
    const {confirmed:_confirmed,expectedValue,...input}=body!;
    const action=normalizeTwitchAccountAction(input);
    if(!expectedBroadcasterId||!action||(action.action!=='chat-color'&&action.action!=='update-description'))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    if(action.action==='chat-color'?(expectedValue!==null&&(typeof expectedValue!=='string'||!/^#[0-9a-f]{6}$/iu.test(expectedValue))):typeof expectedValue!=='string'||expectedValue.length>1200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(expectedValue))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=[TWITCH_ACCOUNT_WRITE_SCOPES[action.action]];intent=`account.${action.action}`;
    const requireStage=()=>{if(!stage())throw new ExtraWriteDenied(error('SITE_FEATURE_UNAVAILABLE',403));};
    invoke=async ctx=>{
      const guarded={...ctx,beforeProviderRead:async()=>{requireStage();await ctx.beforeProviderRead?.();requireStage();},beforeProviderWrite:async()=>{requireStage();await ctx.beforeProviderWrite?.();requireStage();}};
      const current=await readTwitchTenantCatalog({...guarded,kind:action.action==='chat-color'?'chat-color':'own-profile'});
      const row=current.items[0];if(current.items.length!==1||!row||row.id!==ctx.broadcasterId)throw Error('TWITCH_ACCOUNT_UPDATE_PRECONDITION_FAILED');
      const currentValue=action.action==='chat-color'?row.color:row.description;
      const sameColor=(a:unknown,b:unknown)=>typeof a==='string'&&typeof b==='string'?a.toLowerCase()===b.toLowerCase():a===b;
      if(action.action==='chat-color'){
        const colors:Record<string,string>={blue:'#0000ff',blue_violet:'#8a2be2',cadet_blue:'#5f9ea0',chocolate:'#d2691e',coral:'#ff7f50',dodger_blue:'#1e90ff',firebrick:'#b22222',golden_rod:'#daa520',green:'#008000',hot_pink:'#ff69b4',orange_red:'#ff4500',red:'#ff0000',sea_green:'#2e8b57',spring_green:'#00ff7f',yellow_green:'#9acd32'};
        if(!sameColor(currentValue,expectedValue)||sameColor(currentValue,colors[action.color]??action.color))throw Error('TWITCH_ACCOUNT_UPDATE_PRECONDITION_FAILED');
      }else if(currentValue!==expectedValue||currentValue===action.description||currentValue===action.description.replace(/</g,'&lt;').replace(/>/g,'&gt;'))throw Error('TWITCH_ACCOUNT_UPDATE_PRECONDITION_FAILED');
      const result=await executeTwitchAccountAction({...guarded,action});
      if(action.action==='update-description'&&result.description!==action.description&&result.description!==action.description.replace(/</g,'&lt;').replace(/>/g,'&gt;'))throw Error('TWITCH_ACCOUNT_TOOLS_RESULT_UNCONFIRMED');
      if(!stage())throw Error('TWITCH_ACCOUNT_TOOLS_RESULT_UNCONFIRMED');return {ok:true};
    };
  } else if (route === 'account-tools') {
    if (method === 'GET') {
      if (kind === 'icalendar') {
        if (query !== undefined || cursor !== undefined) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
        invoke = async ctx => ({items:[await readTwitchChannelICalendar({broadcasterId:ctx.broadcasterId,beforeProviderRead:ctx.beforeProviderRead})],nextCursor:null});
      } else {
      if (!hasOwn(TWITCH_ACCOUNT_READ_SCOPES,kind)) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      const selected = kind as keyof typeof TWITCH_ACCOUNT_READ_SCOPES;
      scopes = TWITCH_ACCOUNT_READ_SCOPES[selected];
      if ((selected === 'clip-download' || selected === 'clip-download-batch') && (cursor !== undefined || !normalizeTwitchClipDownloadIds(selected, query))) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke = ctx => readTwitchAccountTools({...ctx,kind:selected,query,cursor});
      }
    } else {
      if (body!.confirmed !== true) return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED', 400);
      const {confirmed: _confirmed, ...input} = body!;
      const action = normalizeTwitchAccountAction(input);
      if (!action) return error('TWITCH_EXTRA_INVALID_REQUEST', 400);
      scopes = [TWITCH_ACCOUNT_WRITE_SCOPES[action.action]]; intent = `account.${action.action}`;
      invoke = ctx => executeTwitchAccountAction({...ctx,action});
    }
  } else if (route === 'channel-policy-update') {
    // Exact staged tenant writes, independent from the legacy broad handler.
    if(!twitchTenantManagementExtraReadAllowed(env,access.siteId)||!twitchTenantManagementNativeSettingsWriteAllowed(env,access.siteId))return error('SITE_FEATURE_UNAVAILABLE',403);
    if(method!=='POST')return error('METHOD_NOT_ALLOWED',405);
    if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
    const {confirmed:_confirmed,expectedPolicy,...input}=body!;
    const expected=normalizeTwitchChannelPolicySnapshot(expectedPolicy),action=normalizeTwitchChannelPolicyAction(input);
    if(!expectedBroadcasterId||!expected||!action)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    scopes=['channel:manage:broadcast'];
    intent=`channel_policy.${action.action}`;
    invoke=async ctx=>{
      const current=await readTwitchChannelPolicy(ctx);
      if(!sameTwitchChannelPolicy(current,expected))throw Error('TWITCH_CHANNEL_POLICY_PRECONDITION_FAILED');
      // Avoid no-op writes, including potentially rate-limited branded toggles.
      const unchanged=action.action==='set-language'?action.language===current.language:
        action.action==='set-delay'?action.delaySeconds===current.delaySeconds:
        action.action==='set-label'?current.classificationLabels.includes(action.labelId)===action.enabled:
        action.enabled===current.brandedContent;
      if(unchanged)throw Error('TWITCH_CHANNEL_POLICY_PRECONDITION_FAILED');
      // Provider decides Partner/account eligibility. One exact single-field
      // write, with a separate audited live authorization/credential fence.
      return executeTwitchChannelPolicyAction({...ctx,action});
    };
  } else if (route === 'channel-policy') {
    if (method === 'GET') {
      if (kind !== 'settings' || query !== undefined || cursor !== undefined) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      invoke = readTwitchChannelPolicy;
    } else {
      if (body!.confirmed !== true) return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed: _confirmed, ...input} = body!;
      const action = normalizeTwitchChannelPolicyAction(input);
      if (!action) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      scopes = TWITCH_CHANNEL_POLICY_WRITE_SCOPES; intent = `channel_policy.${action.action}`;
      invoke = ctx => executeTwitchChannelPolicyAction({...ctx,action});
    }
  } else if (route === 'guest-star-read' || route === 'extension-read') {
    // Secondary creators may read only their own connected account. Keep
    // broad legacy read/write handlers entirely outside this exact allowlist.
    if (!twitchTenantManagementExtraReadAllowed(env,access.siteId)) return error('SITE_FEATURE_UNAVAILABLE',403);
    if (url.searchParams.size!==1 || url.searchParams.getAll('kind').length!==1) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    let read: (ctx:Context)=>Promise<unknown>;
    if(route==='extension-read'){
      if(kind==='installed'){scopes=TWITCH_EXTENSIONS_READ_SCOPE_OPTIONS;read=readTwitchInstalledExtensions;}
      else if(kind==='active')read=readTwitchActiveExtensions;
      else return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    }else{
      scopes=[TWITCH_GUEST_STAR_READ_SCOPE,TWITCH_GUEST_STAR_MANAGE_SCOPE];
      if(kind==='settings')read=ctx=>executeTwitchGuestStarAction({...ctx,action:{action:'get-settings'}});
      else if(kind==='session')read=ctx=>executeTwitchGuestStarAction({...ctx,action:{action:'get-session'}});
      else if(kind==='invites')read=readTwitchCurrentGuestStarInvites;
      else return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    }
    invoke=async ctx=>{
      const output=await read({...ctx,beforeProviderRead:async()=>{
        requireOwnReadStage();await ctx.beforeProviderRead?.();requireOwnReadStage();
      }});
      requireOwnReadStage();return output;
    };
  } else if (stagedOwnWrite) {
    // A small manual own-account mutation surface; not a grant to legacy
    // unrestricted Guest Star management or arbitrary extension configuration.
    if(!ownWriteStage())return error('SITE_FEATURE_UNAVAILABLE',403);
    if(body!.confirmed!==true)return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
    if(!expectedBroadcasterId)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    const {confirmed:_confirmed,...input}=body!;
    if(route==='extension-update'){
      const action=normalizeTwitchUserExtraAction(input);
      if(!action||action.action!=='update-extension')return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      scopes=TWITCH_EXTENSIONS_WRITE_SCOPE_OPTIONS;intent='user.update_extension';
      invoke=async ctx=>{
        await updateTwitchUserExtension({...ctx,update:action.update,strictTenantReplacement:true});
        return {ok:true};
      };
    }else{
      scopes=[TWITCH_GUEST_STAR_MANAGE_SCOPE];
      if(input.action==='update-settings'){
        const {expectedSettings,...requested}=input;
        const expected=normalizeTwitchGuestStarSettingsSnapshot(expectedSettings);
        const action=normalizeTwitchGuestStarAction(requested);
        // Browser-source token rotation is explicitly outside this tranche.
        if(!expected||!action||action.action!=='update-settings'||hasOwn(action,'regenerateBrowserSources'))return error('TWITCH_EXTRA_INVALID_REQUEST',400);
        intent='guest_star.update-settings';
        invoke=async ctx=>{
          const current=await executeTwitchGuestStarAction({...ctx,action:{action:'get-settings'}});
          if(!('settings' in current)||TWITCH_GUEST_STAR_SETTINGS_KEYS.some(key=>current.settings[key]!==expected[key]||hasOwn(action,key)&&action[key]===current.settings[key]))throw Error('TWITCH_GUEST_STAR_CONFLICT');
          // Settings, like extension slots, have no Helix conditional mutation.
          // The fresh snapshot limits stale writes, not concurrent off-platform ones.
          await executeTwitchGuestStarAction({...ctx,action});
          return {ok:true};
        };
      }else if(input.action==='delete-invite'||input.action==='delete-slot'){
        const removal=normalizeTwitchGuestStarOwnedRemoval(input);
        if(!removal)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
        intent='guest_star.'+removal.action;
        invoke=ctx=>executeTwitchGuestStarOwnedRemoval({...ctx,removal});
      }else if(['send-invite','assign-slot','move-slot','update-slot-settings'].includes(String(input.action))){
        const placement=normalizeTwitchGuestStarOwnedPlacement(input);
        if(!placement)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
        intent='guest_star.'+placement.action;
        invoke=ctx=>executeTwitchGuestStarOwnedPlacement({...ctx,placement});
      }else if(input.action==='create-session'){
        if(!only(input,['action','expectedSessionId'])||input.expectedSessionId!==null)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
        intent='guest_star.create-session';
        invoke=async ctx=>{
          const current=await executeTwitchGuestStarAction({...ctx,action:{action:'get-session'}});
          if(!('session' in current)||current.session!==null)throw Error('TWITCH_GUEST_STAR_CONFLICT');
          await executeTwitchGuestStarAction({...ctx,action:{action:'create-session'}});
          return {ok:true};
        };
      }else if(input.action==='end-session'){
        const expected=normalizeTwitchGuestStarAction({action:'end-session',sessionId:input.expectedSessionId});
        if(!only(input,['action','expectedSessionId'])||!expected||expected.action!=='end-session')return error('TWITCH_EXTRA_INVALID_REQUEST',400);
        intent='guest_star.end-session';
        invoke=async ctx=>{
          const current=await executeTwitchGuestStarAction({...ctx,action:{action:'get-session'}});
          if(!('session' in current)||current.session?.id!==expected.sessionId)throw Error('TWITCH_GUEST_STAR_CONFLICT');
          // Derive the target from this connection's current session, not a
          // caller-supplied arbitrary guest, session or broadcaster identity.
          await executeTwitchGuestStarAction({...ctx,action:{action:'end-session',sessionId:current.session.id}});
          return {ok:true};
        };
      }else return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    }
  } else if (route === 'guest-star') {
    if (method === 'GET') {
      if (cursor !== undefined || (kind !== 'get-invites' && query !== undefined)) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      const action = normalizeTwitchGuestStarAction(kind === 'get-invites' ? {action:kind,sessionId:query} : {action:kind});
      if (!action || !isTwitchGuestStarReadAction(action)) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      scopes = [TWITCH_GUEST_STAR_READ_SCOPE,TWITCH_GUEST_STAR_MANAGE_SCOPE];
      invoke = ctx => executeTwitchGuestStarAction({...ctx,action});
    } else {
      if (body!.confirmed !== true) return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed: _confirmed, ...input} = body!;
      const action = normalizeTwitchGuestStarAction(input);
      if (!action || isTwitchGuestStarReadAction(action)) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      scopes = [TWITCH_GUEST_STAR_MANAGE_SCOPE]; intent = `guest_star.${action.action}`;
      invoke = ctx => executeTwitchGuestStarAction({...ctx,action});
    }
  } else if (route === 'user-extras') {
    if (method === 'GET') {
      if (query !== undefined || cursor !== undefined) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      if (kind === 'installed-extensions') { scopes = TWITCH_EXTENSIONS_READ_SCOPE_OPTIONS; invoke = readTwitchInstalledExtensions; }
      else if (kind === 'active-extensions') invoke = readTwitchActiveExtensions;
      else if (kind === 'authorization') invoke = ctx => readTwitchUserAuthorization({clientId:ctx.clientId,clientSecret:ctx.clientSecret,broadcasterId:ctx.broadcasterId,beforeProviderRead:ctx.beforeProviderRead,siteScopes:ctx.siteScopes});
      else return error('TWITCH_EXTRA_INVALID_REQUEST',400);
    } else {
      if (body!.confirmed !== true) return error('TWITCH_EXTRA_CONFIRMATION_REQUIRED',400);
      const {confirmed: _confirmed, ...input} = body!;
      const action = normalizeTwitchUserExtraAction(input);
      if (!action) return error('TWITCH_EXTRA_INVALID_REQUEST',400);
      if (action.action === 'whisper') {
        scopes = [TWITCH_WHISPERS_SCOPE]; intent='user.whisper';
        invoke = ctx => sendTwitchWhisper({...ctx,targetUserId:action.targetUserId,message:action.message});
      } else {
        scopes = TWITCH_EXTENSIONS_WRITE_SCOPE_OPTIONS; intent='user.update_extension';
        invoke = ctx => updateTwitchUserExtension({...ctx,update:action.update});
      }
    }
  } else return error('INTEGRATION_ACTION_NOT_FOUND', 404);
  // Match the native management write contract: secondary tenants must
  // confirm the source account they actually saw. Never send a stale page's
  // mutation to a newly attached channel just because the current site owns it.
  if(intent&&access.siteId!==DEFAULT_SITE_ID&&expectedBroadcasterId===undefined)return error('TWITCH_EXTRA_INVALID_REQUEST',400);
  try {
    const {siteId,user} = access;
    const owned = await getOwnedTwitchConnection(env,siteId,user.id);
    if (!owned || owned.status !== 'connected' || !await assertTwitchConnectionOwnership(env,siteId,user.id,owned.id)) return error('INTEGRATION_CONNECTION_NOT_FOUND',404);
    const connection = await getTwitchConnection(env,user.id,siteId);
    if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== 'connected') return error('INTEGRATION_CONNECTION_NOT_FOUND',404);
    if (expectedBroadcasterId !== undefined && connection.broadcasterId !== expectedBroadcasterId || expectedConnectionId !== undefined && connection.id!==expectedConnectionId) return error('TWITCH_EXTRA_CONNECTION_CHANGED',409);
    let granted: unknown;
    try { granted = JSON.parse(connection.scopesJson); } catch { granted = []; }
    if (scopes.length && (!Array.isArray(granted) || !scopes.some(scope => granted.includes(scope)))) return error('TWITCH_EXTRA_SCOPE_REQUIRED',403);
    const clientId=env.TWITCH_CLIENT_ID??'',clientSecret=env.TWITCH_CLIENT_SECRET??'';
    requireOwnReadStage();
    requireOwnWriteStage();
    const accessToken = await getValidTwitchAccessToken(env,siteId,user.id,connection.id);
    requireOwnReadStage();
    requireOwnWriteStage();
    if((env.TWITCH_CLIENT_ID??'')!==clientId||(env.TWITCH_CLIENT_SECRET??'')!==clientSecret)return error('TWITCH_CONNECTION_CHANGED',409);
    const context={clientId,clientSecret,accessToken,broadcasterId:connection.broadcasterId,connectionId:connection.id,siteScopes:strictScopes(connection.scopesJson)??[]};
    if(!intent){
      const response=await fencedTwitchRead(request,env,access,connection,accessToken,beforeProviderRead=>invoke({...context,beforeProviderRead}),undefined,scopes);
      requireOwnReadStage();return response;
    }
    // Capture the exact post-validation grant. Provider helpers must request
    // this capability at their final mutation boundary (after any pre-read),
    // not merely once at HTTP route entry.
    const fence=await captureTwitchExtraEpoch(request,env,access,connection,accessToken,undefined,scopes,expectedBroadcasterId);
    requireOwnWriteStage();
    if(fence instanceof Response)return fence;
    const before=await fence.check();requireOwnWriteStage();if(before)return before;
    let effectStarted=false;
    const beforeProviderWrite=async()=>{
      if(effectStarted)throw new ExtraWriteDenied(error('TWITCH_EXTRA_RESULT_UNCONFIRMED',502));
      requireOwnWriteStage();
      let failure=await fence.check();requireOwnWriteStage();if(failure)throw new ExtraWriteDenied(failure);
      try{await env.DB.batch([auditStatement(env,user.id,`integration.twitch.${intent}_requested`,'twitch_channel',`${siteId}:${connection.broadcasterId}`,auditMetadata)]);}
      catch{throw new ExtraWriteDenied(error('TWITCH_EXTRA_AUDIT_UNAVAILABLE',503));}
      requireOwnWriteStage();
      failure=await fence.check();requireOwnWriteStage();if(failure)throw new ExtraWriteDenied(failure);
      effectStarted=true;
    };
    const beforeProviderRead=async()=>{requireOwnWriteStage();const failure=await fence.check();requireOwnWriteStage();if(failure)throw new ExtraWriteDenied(failure);};
    let result:unknown;
    try{result=await invoke({...context,beforeProviderRead,beforeProviderWrite});}
    catch(cause){
      // A provider helper can throw after dispatch (including rejection or
      // malformed response). If authority moved during the call, never
      // return an old account's outcome or imply that a repeat is safe.
      if(effectStarted){
        try{if(await fence.check()||stagedOwnWrite&&!ownWriteStage())return error('TWITCH_EXTRA_RESULT_UNCONFIRMED',502);}
        catch{return error('TWITCH_EXTRA_RESULT_UNCONFIRMED',502);}
      }else if(!(cause instanceof ExtraWriteDenied)){
        const after=await fence.check();requireOwnWriteStage();if(after)return after;
      }
      throw cause;
    }
    // A provider effect may already have occurred. A changed actor/grant
    // must not receive the old result or be told it is safe to repeat.
    try{if(!effectStarted||await fence.check()||stagedOwnWrite&&!ownWriteStage())return error('TWITCH_EXTRA_RESULT_UNCONFIRMED',502);}
    catch{return error('TWITCH_EXTRA_RESULT_UNCONFIRMED',502);}
    return ok(result);
  } catch (cause) {
    if(cause instanceof ExtraWriteDenied)return cause.response;
    if(stagedOwnRead&&(!twitchTenantManagementExtraReadAllowed(env,access.siteId)||(route==='power-up-read'||route==='account-blocks'||route==='vod-delete'||route==='whisper-send')&&!ownWriteStage()))return error('SITE_FEATURE_UNAVAILABLE',403);
    if(stagedOwnWrite&&!ownWriteStage())return error('SITE_FEATURE_UNAVAILABLE',403);
    const code = cause instanceof Error ? cause.message : '';
    if(code==='TWITCH_CHANNEL_POLICY_PRECONDITION_FAILED')return error(code,409);
    if(code==='TWITCH_ACCOUNT_UPDATE_PRECONDITION_FAILED'||code==='TWITCH_ACCOUNT_BLOCK_PRECONDITION_FAILED'||code==='TWITCH_VOD_DELETE_PRECONDITION_FAILED'||code==='TWITCH_WHISPER_PRECONDITION_FAILED')return error(code,409);
    if(code==='TWITCH_RAID_PRECONDITION_FAILED')return error(code,409);
    if(code==='TWITCH_SHOUTOUT_PRECONDITION_FAILED')return error(code,409);
    if(code==='TWITCH_SUSPICIOUS_STATUS_PRECONDITION_FAILED')return error(code,409);
    if(code==='TWITCH_CHAT_DELETE_PRECONDITION_FAILED')return error(code,409);
    if(code==='TWITCH_PINNED_CHAT_PRECONDITION_FAILED')return error(code,409);
    if(code==='TWITCH_CONNECTION_CHANGED')return error('TWITCH_CONNECTION_CHANGED',409);
    if (['TWITCH_CONNECTION_NOT_FOUND','INTEGRATION_CONNECTION_NOT_FOUND'].includes(code)) return error('INTEGRATION_CONNECTION_NOT_FOUND',404);
    if (['TWITCH_ACCESS_TOKEN_INVALID','TWITCH_REAUTHORIZATION_REQUIRED'].includes(code) || /^TWITCH_[A-Z_]+_AUTHORIZATION_FAILED$/.test(code)) return error('TWITCH_REAUTHORIZATION_REQUIRED',401);
    const normalized = /^TWITCH_(?:CHAT_ACTIONS|MODERATION_EXTRA|DISCOVERY|ACCOUNT_TOOLS|GUEST_STAR|CHANNEL_POLICY|USER_EXTRAS|AUDIENCE|DEVELOPER_ANALYTICS|CONTENT_LIBRARY|POWER_UPS)_([A-Z_]+)$/.exec(code)?.[1];
    const statuses: Record<string,number> = {INVALID_REQUEST:400,PROVIDER_REJECTED:400,FORBIDDEN:403,NOT_FOUND:404,CONFLICT:409,RATE_LIMITED:429,RESULT_UNCONFIRMED:502,INVALID_RESPONSE:502,UNAVAILABLE:502,TIMEOUT:504};
    // Never echo arbitrary provider or database exception strings.
    if (normalized && Object.hasOwn(statuses,normalized)) return error(`TWITCH_EXTRA_${normalized}`,statuses[normalized]);
    return error(intent ? 'TWITCH_EXTRA_RESULT_UNCONFIRMED' : 'TWITCH_EXTRA_UNAVAILABLE',502);
  }
}
