import {twitchTenantManagementExtraReadAllowed,twitchTenantManagementNativeSettingsWriteAllowed,twitchTenantManagementInteractionsWriteAllowed,twitchTenantManagementPointsWriteAllowed,twitchTenantManagementModerationWriteAllowed,twitchTenantManagementChatWriteAllowed,twitchTenantManagementMediaWriteAllowed,twitchTenantManagementOAuthAllowed,twitchTenantAutoModReviewAllowed,type TenantManagementFlags} from "./tenant-admin-boundary";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {readTwitchPermissionQuery} from "./twitch-permission-state";

// Only permissions needed by the audited tenant management surface. Twitch
// requires manage:broadcast for the read endpoint; it does not enable writes
// through this application unless the separate native-mutation stage is on.
const MANAGEMENT_SCOPES=new Set(["channel:manage:broadcast","moderator:read:followers","channel:read:subscriptions","channel:read:goals","channel:read:ads","channel:read:polls","channel:read:predictions","channel:read:redemptions","moderator:read:chat_settings","moderator:read:chatters","moderator:read:automod_settings","moderator:read:shield_mode","moderation:read","moderator:read:blocked_terms","moderator:read:unban_requests","channel:read:vips"]);
const EXTRA_READ_SCOPES=new Set(["moderator:read:chat_messages","channel:read:editors","user:read:emotes","bits:read","channel:read:charity","channel:read:hype_train","user:read:broadcast","user:read:blocked_users","user:read:follows","user:read:moderated_channels","user:read:subscriptions","channel:read:guest_star"]);
const NATIVE_SETTINGS_SCOPES=new Set(["channel:manage:schedule","moderator:manage:chat_settings"]);
const INTERACTION_SCOPES=new Set(["channel:manage:polls","channel:manage:predictions"]);
const POINTS_SCOPES=new Set(["channel:manage:redemptions"]);
const MODERATION_SCOPES=new Set(["moderator:manage:banned_users","moderator:manage:automod_settings","moderator:manage:shield_mode","moderator:manage:warnings","moderator:manage:blocked_terms","moderator:manage:unban_requests","channel:manage:moderators","channel:manage:vips"]);
const CHAT_SCOPES=new Set(["user:write:chat","moderator:manage:chat_messages","moderator:manage:announcements"]);
const MEDIA_SCOPES=new Set(["channel:manage:ads","channel:edit:commercial","clips:edit","channel:manage:clips"]);
const MANAGED_SCOPES=new Set(["channel:bot","channel:manage:moderators"]);
export function tenantTwitchOAuthScopesAllowed(env:TenantManagementFlags,siteId:string,scopes:readonly string[],management:boolean):boolean{
 if(!scopes.length||new Set(scopes).size!==scopes.length)return false;
 const managed=managedTenantRuntimeAllowed(env,siteId);
 if(!management)return managed&&scopes.includes("channel:bot")&&scopes.every(scope=>MANAGED_SCOPES.has(scope));
 return twitchTenantManagementOAuthAllowed(env,siteId)&&(isManagementOAuthScopeSelection(scopes)||scopes.includes("channel:bot"))&&scopes.every(scope=>MANAGEMENT_SCOPES.has(scope)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&EXTRA_READ_SCOPES.has(scope)||
  twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)&&NATIVE_SETTINGS_SCOPES.has(scope)||
  twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)&&twitchTenantManagementExtraReadAllowed(env,siteId)&&["user:manage:chat_color","user:manage:blocked_users","user:edit","channel:manage:extensions","channel:manage:guest_star","channel:manage:power_ups"].includes(scope)||
  twitchTenantManagementInteractionsWriteAllowed(env,siteId)&&INTERACTION_SCOPES.has(scope)||
  twitchTenantManagementPointsWriteAllowed(env,siteId)&&POINTS_SCOPES.has(scope)||
  twitchTenantManagementModerationWriteAllowed(env,siteId)&&MODERATION_SCOPES.has(scope)||
  twitchTenantManagementModerationWriteAllowed(env,siteId)&&twitchTenantManagementExtraReadAllowed(env,siteId)&&scope==="moderator:manage:suspicious_users"||
  twitchTenantAutoModReviewAllowed(env,siteId)&&scope==="moderator:manage:automod"||
  twitchTenantManagementChatWriteAllowed(env,siteId)&&CHAT_SCOPES.has(scope)||
  twitchTenantManagementChatWriteAllowed(env,siteId)&&twitchTenantManagementExtraReadAllowed(env,siteId)&&["moderator:manage:shoutouts","user:manage:whispers"].includes(scope)||
  twitchTenantManagementMediaWriteAllowed(env,siteId)&&MEDIA_SCOPES.has(scope)||
  twitchTenantManagementMediaWriteAllowed(env,siteId)&&twitchTenantManagementExtraReadAllowed(env,siteId)&&["channel:manage:raids","channel:manage:videos"].includes(scope)||
  managed&&scopes.includes("channel:bot")&&MANAGED_SCOPES.has(scope));
}
export function tenantTwitchOAuthSelectionAllowed(env:TenantManagementFlags,siteId:string,url:URL):boolean{
 try{
  const purpose=url.searchParams.getAll("purpose");
  if(purpose.length>1||purpose.length===1&&purpose[0]!=="management"||url.searchParams.getAll("preset").length!==1||url.searchParams.get("preset")!=="custom")return false;
  const scopes=readTwitchPermissionQuery(url);
  return !!scopes&&url.searchParams.getAll("scope").length===scopes.length&&tenantTwitchOAuthScopesAllowed(env,siteId,scopes,purpose.length===1);
 }catch{return false;}
}
// Moderator-management alone is native management, whereas the old managed
// bot consent remains unambiguously identified by channel:bot.
export function isManagementOAuthScopeSelection(scopes:readonly string[]):boolean{return scopes.some(scope=>!MANAGED_SCOPES.has(scope))||scopes.includes("channel:manage:moderators")&&!scopes.includes("channel:bot");}
