import {DEFAULT_SITE_ID,isSiteId} from "./site-context";
import {managedTenantRuntimeAllowed,type ManagedTenantFlags} from "./twitch-managed-bot-tenant-policy";

/**
 * Migration-stage route eligibility, NOT authorization. The Worker resolves
 * the site from a verified domain, then this allowlist and the tenant grant
 * gate both apply. No wildcard API/prefix grants; a new route is denied to a
 * non-default site until its storage, UI, auth and negative tests are proven.
 * SITE_TENANT_ADMIN_ENABLED is independent from provisioning a tenant.
 */
export type TenantManagementFlags=ManagedTenantFlags & {TWITCH_MANAGED_BOT_SCHEMA_READY?:string; TWITCH_MANAGED_BOT_NAMED_COUNTER_READY?:string; TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY?:string; TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY?:string; TWITCH_AUTOMOD_REVIEW_ENABLED?:string; TWITCH_TENANT_MANAGEMENT_READ_READY?:string; TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY?:string; TWITCH_TENANT_MANAGEMENT_PINNED_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY?:string; TWITCH_TENANT_MANAGEMENT_OAUTH_READY?:string};
type Flags=TenantManagementFlags & {TWITCH_MANAGED_BOT_POINT_DROP_READY?:string;CREATOR_POINT_DROP_DRAFT_READY?:string;CREATOR_QUIZ_DRAFT_READY?:string;CREATOR_POLL_DRAFT_READY?:string;CREATOR_VISUAL_CHOICE_READY?:string;CREATOR_SUBATHON_CLOCK_READY?:string;CREATOR_SUBATHON_OBS_READY?:string;CREATOR_SUBATHON_EVENT_READY?:string;TWITCH_MANAGED_PROVIDER_SOURCE_READY?:string;TWITCH_MANAGED_PROVIDER_RAID_READY?:string;TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY?:string;TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY?:string;TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY?:string;TWITCH_MANAGED_BOT_OVERLAY_TEST_READY?:string;CREATOR_MEDIA_REQUEST_CATALOG_READY?:string;CREATOR_MEDIA_REQUEST_REVIEW_READY?:string;CREATOR_MEDIA_PLAYBACK_GRANT_READY?:string;CREATOR_MEDIA_OBS_GRANT_READY?:string;CREATOR_MEDIA_OBS_TRANSPORT_READY?:string;CREATOR_MEDIA_QUEUE_PRIORITY_READY?:string;CREATOR_MEDIA_QUEUE_PUBLIC_READY?:string;CREATOR_MEDIA_NOW_PLAYING_READY?:string;CREATOR_TTS_DRAFT_READY?:string;CREATOR_TTS_ADMISSION_READY?:string;CREATOR_TTS_COMMAND_CANDIDATE_READY?:string;CREATOR_TTS_REVIEW_READY?:string;CREATOR_TTS_SPEECH_GRANT_READY?:string;CREATOR_TTS_SPEECH_TRANSPORT_READY?:string;CREATOR_MEDIA_PLAYBACK_STREAM_READY?:string;CREATOR_QUIZ_SESSION_READY?:string;CREATOR_POLL_SESSION_READY?:string;CREATOR_QUIZ_PUBLIC_READY?:string;CREATOR_POLL_PUBLIC_READY?:string;CREATOR_QUIZ_OVERLAY_READY?:string;CREATOR_POLL_OVERLAY_READY?:string;CREATOR_COMMUNITY_ROUND_AUTHORING_READY?:string;CREATOR_COMMUNITY_GIVEAWAY_DRAW_READY?:string;CREATOR_COMMUNITY_GIVEAWAY_PUBLIC_READY?:string;CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY?:string;CREATOR_QUOTE_LIBRARY_READY?:string;YOUTUBE_PUBLIC_COUNTER_READY?:string;YOUTUBE_STUDIO_READY?:string;YOUTUBE_STUDIO_WRITE_READY?:string;YOUTUBE_TENANT_STUDIO_READY?:string;YOUTUBE_TENANT_STUDIO_WRITE_READY?:string};
export function youtubeStudioReadAllowed(env:Flags,siteId:string):boolean{
 return isSiteId(siteId)&&env.YOUTUBE_STUDIO_READY==="enabled"&&(siteId===DEFAULT_SITE_ID||
 env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.YOUTUBE_TENANT_STUDIO_READY==="enabled");
}
export function youtubeStudioWriteAllowed(env:Flags,siteId:string):boolean{
 return youtubeStudioReadAllowed(env,siteId)&&env.YOUTUBE_STUDIO_WRITE_READY==="enabled"&&(siteId===DEFAULT_SITE_ID||env.YOUTUBE_TENANT_STUDIO_WRITE_READY==="enabled");
}
export const isYoutubeStudioStatic=(pathname:string,method:string):boolean=>
 ["/admin-youtube-studio.js","/admin-youtube-studio.css"].includes(pathname)&&["GET","HEAD"].includes(method);
export function youtubeStudioQueryAllowed(query?:URLSearchParams):boolean{
 if(!query)return false;
 const kind=query.get("kind"),allowed=kind==="videos"||kind==="playlists"?["kind","cursor"]:kind==="video"||kind==="playlist"?["kind","id"]:kind==="playlist-items"?["kind","id","cursor"]:kind==="channel"||kind==="channel-sections"?["kind"]:kind==="comments"?["kind","status","cursor","videoId"]:kind==="comment-replies"?["kind","id","cursor"]:kind==="playlist-images"||kind==="captions"?["kind","id"]:kind==="caption-download"?["kind","id","videoId","format"]:kind==="analytics"?["kind","days","report"]:kind==="broadcasts"||kind==="streams"?["kind","cursor"]:kind==="broadcast"?["kind","id"]:[];
 return allowed.length>0&&Array.from(query.keys()).every(k=>allowed.includes(k)&&query.getAll(k).length===1)&&(!allowed.includes("id")||!!query.get("id"))&&
  (kind!=="analytics"||["7","28","90"].includes(query.get("days")||"")&&(!query.has("report")||["daily","videos","countries","traffic","devices","subscribed"].includes(query.get("report")||"")))&&
  (kind!=="caption-download"||/^[A-Za-z0-9_-]{11}$/.test(query.get("videoId")||"")&&["srt","vtt"].includes(query.get("format")||""))&&
  (kind!=="comments"||(!query.has("status")||["published","heldForReview"].includes(query.get("status")||""))&&(!query.has("videoId")||/^[A-Za-z0-9_-]{11}$/.test(query.get("videoId")||"")));
}
// Independent from managed bot execution. Read-only Twitch management never
// grants OAuth, provider mutations, other providers, or platform operation.
export function twitchTenantManagementReadAllowed(env:Flags,siteId:string):boolean{
 return isSiteId(siteId)&&(siteId===DEFAULT_SITE_ID||
  env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&
  env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.TWITCH_TENANT_MANAGEMENT_READ_READY==="enabled");
}
// Separate local data-publication action, not provider mutation permission.
// First-site legacy global roles are not sufficient for opt-in either.
export function twitchPublicCountersAllowed(env:Flags,siteId:string):boolean{
 return env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'&&env.SITE_SCOPED_SETTINGS_ENABLED==='enabled'&&twitchTenantManagementReadAllowed(env,siteId);
}
const TWITCH_MANAGEMENT_READ=new Set([
 "/admin/twitch",
 "/api/integrations/twitch/connection",
 "/api/integrations/twitch/broadcast",
 "/api/integrations/twitch/schedule",
 "/api/integrations/twitch/insights",
 ...["polls","predictions","channel-points","chat-settings","chatters","ads","moderation-bans","moderation-controls","moderation-blocked-terms","unban-requests","channel-roles","categories"].map(action=>`/api/integrations/twitch/${action}`)
]);
// Advanced reads are an independent stage. The path alone is insufficient:
// these endpoints also serve other read kinds and provider mutations for
// the existing first-site UI. Only the exact reviewed query is admitted.
export function twitchTenantManagementExtraReadAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementReadAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY==="enabled";
}
const TWITCH_MANAGEMENT_EXTRA_READ_KINDS=new Map<string,ReadonlyMap<string,boolean>>([
 ["/api/integrations/twitch/authorization-read",new Map([["own",false]])],
 ["/api/integrations/twitch/chat-actions",new Map([["pinned",false],["shared-session",false]])],
 ["/api/integrations/twitch/channel-policy",new Map([["settings",false]])],
 ["/api/integrations/twitch/audience",new Map([["followers",true],["subscribers",true]])],
 ["/api/integrations/twitch/content-library",new Map([["videos",true],["clips",true]])],
 ["/api/integrations/twitch/account-read",new Map([["markers",true],["blocked-users",true],["icalendar",false]])],
 ["/api/integrations/twitch/extension-read",new Map([["installed",false],["active",false]])],
 ["/api/integrations/twitch/guest-star-read",new Map([["settings",false],["session",false],["invites",false]])],
 ["/api/integrations/twitch/moderated-channels",new Map([["directory",true]])],
 ["/api/integrations/twitch/catalog-read",new Map([["content-labels",false],["cheermotes",false],["followed-channels",true],["followed-streams",true],["global-emotes",false],["global-badges",false],["chat-color",false],["channel-teams",false],["own-profile",false],["top-games",true]])],
 ["/api/integrations/twitch/community-insights",new Map([["bits-leaderboard",false],["custom-power-ups",false],["charity",false],["charity-donations",true],["hype-train",false]])],
 ["/api/integrations/twitch/discovery",new Map([["channel-editors",false],["channel-emotes",false],["channel-badges",false],["user-emotes",true]])]
]);
function twitchExtraReadQueryAllowed(path:string,query:URLSearchParams|undefined):boolean{
 if(!query||query.getAll("kind").length!==1)return false;
 if(path==="/api/integrations/twitch/account-read"&&query.get("kind")==="clip-download")return query.size===2&&query.getAll("query").length===1&&/^[A-Za-z0-9_-]{1,120}$/.test(query.get("query")??"");
 if(path==="/api/integrations/twitch/catalog-read"){
  const kind=query.get("kind"),value=query.get("query")??"";
  if(kind==="emote-sets"||kind==="games"||kind==="team"||kind==="check-subscription"){
   return query.size===2&&query.getAll("query").length===1&&(kind==="emote-sets"?/^[A-Za-z0-9._:-]{1,128}$/.test(value):/^\d{1,32}$/.test(value));
  }
  if(kind==="released-extension"||kind==="extension-live-channels"){
   if(query.getAll("query").length!==1||!/^[A-Za-z0-9_-]{1,128}$/u.test(value)||query.size!==(query.has("after")?3:2))return false;
   const after=query.get("after");return after===null||kind==="extension-live-channels"&&query.getAll("after").length===1&&after.length>0&&after.length<=4096&&!/[\u0000-\u001f\u007f]/u.test(after);
  }
  if(kind==="search-channels"){
   if(query.getAll("query").length!==1||value!==value.trim()||value.length<2||value.length>80||/[\u0000-\u001f\u007f]/u.test(value)||query.size!==(query.has("after")?3:2))return false;
   const after=query.get("after");return after===null||query.getAll("after").length===1&&after.length>0&&after.length<=4096&&!/[\u0000-\u001f\u007f]/u.test(after);
  }
 }
 const paginated=TWITCH_MANAGEMENT_EXTRA_READ_KINDS.get(path)?.get(query.get("kind")!);
 if(paginated===undefined)return false;
 // No ad hoc actor, target, ID list or query injection; only an opaque
 // cursor returned by the permitted, own-channel/account list operation.
 for(const name of query.keys())if(name!=="kind"&&(name!=="after"||!paginated||query.getAll(name).length!==1))return false;
 const after=query.get("after");
 return after===null||after.length>0&&after.length<=4096&&!/[\u0000-\u001f\u007f]/u.test(after);
}
export function twitchTenantManagementWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementReadAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_WRITE_READY==="enabled";
}
export function twitchTenantManagementNativeSettingsWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementWriteAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY==="enabled";
}
export function twitchTenantManagementInteractionsWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementWriteAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY==="enabled";
}
export function twitchTenantManagementPointsWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementWriteAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY==="enabled";
}
export function twitchTenantManagementModerationWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementWriteAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY==="enabled";
}
export function twitchTenantManagementChatWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementWriteAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY==="enabled";
}
export function twitchTenantManagementPinnedWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementChatWriteAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_PINNED_WRITE_READY==="enabled";
}
export function twitchTenantManagementMediaWriteAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementWriteAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY==="enabled";
}
export function twitchTenantManagementOAuthAllowed(env:Flags,siteId:string):boolean{
 return twitchTenantManagementReadAllowed(env,siteId)&&env.TWITCH_TENANT_MANAGEMENT_OAUTH_READY==="enabled";
}
const TWITCH_MANAGEMENT_WRITE=new Map<string,readonly string[]>([
 ["/api/integrations/twitch/broadcast",["POST"]]
]);
// Separate stage for native settings. Scope consent and unrelated write methods
// remain independently gated; no path prefix or wildcard expansion.
const TWITCH_MANAGEMENT_NATIVE_SETTINGS_WRITE=new Map<string,readonly string[]>([
 ["/api/integrations/twitch/schedule",["POST","PATCH","DELETE"]],
 ["/api/integrations/twitch/schedule-vacation",["POST"]],
 ["/api/integrations/twitch/chat-settings",["PATCH"]]
]);
// Only the audited POST command contracts are exposed. These gates are
// independent, so reward/redemption management can be disabled separately.
const TWITCH_MANAGEMENT_INTERACTIONS_WRITE=new Set(["/api/integrations/twitch/polls","/api/integrations/twitch/predictions"]);
const TWITCH_MANAGEMENT_POINTS_WRITE=new Set(["/api/integrations/twitch/channel-points"]);
// Only exact native moderation and channel-role mutation methods.
// Held plaintext and confirmed decisions share the exact same stage. The
// independently signed callback is routed separately before browser auth.
export function twitchTenantAutoModReviewAllowed(env:Flags,siteId:string):boolean{
 return isSiteId(siteId)&&(siteId===DEFAULT_SITE_ID||env.TWITCH_AUTOMOD_REVIEW_ENABLED==="enabled"&&
 twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementModerationWriteAllowed(env,siteId));
}
const TWITCH_MANAGEMENT_MODERATION_WRITE=new Map<string,readonly string[]>([
 ["/api/integrations/twitch/moderation-bans",["POST"]],
 ["/api/integrations/twitch/moderation-controls",["POST"]],
 ["/api/integrations/twitch/moderation-blocked-terms",["POST","DELETE"]],
 ["/api/integrations/twitch/unban-requests",["PATCH"]],
 ["/api/integrations/twitch/channel-roles",["POST","DELETE"]]
]);
// Only explicitly tested, confirmed POST contracts. Pin is a bounded option
// on chat-message; arbitrary message deletion, shared chat reads and broader
// content/account/guest actions remain closed to secondary tenants.
const TWITCH_MANAGEMENT_CHAT_WRITE=new Set(["chat-message","chat-announcement"].map(action=>`/api/integrations/twitch/${action}`));
const COST_HOLD_REVIEW_PATHS=new Set(['managed-cost-holds','managed-cost-availability','managed-cost-review'].map(action=>`/api/admin/chatbot/${action}`));
function exactTargetQueryAllowed(method:string,query:URLSearchParams|undefined):boolean{
 if(method==='POST')return !query||query.size===0;
 return method==='GET'&&!!query&&query.size===2&&query.getAll('kind').length===1&&query.get('kind')==='target'&&query.getAll('query').length===1&&/^[a-z0-9_]{1,25}$/.test(query.get('query')??'');
}
const TWITCH_MANAGEMENT_MEDIA_WRITE=new Set(["ads","commercial","markers","clips","vod-clips"].map(action=>`/api/integrations/twitch/${action}`));
const TWITCH_MANAGEMENT_OAUTH=new Set(["/api/integrations/twitch/connect","/api/integrations/twitch/callback"]);
const BOOTSTRAP_SAFE=new Map<string,readonly string[]>([
 ["/admin/login",["GET"]],["/admin",["GET"]],
 ["/admin/creator-invite",["GET"]],["/api/auth/creator-invite",["POST"]],
 ["/api/auth/login",["POST"]],["/api/auth/logout",["POST"]],["/api/auth/session",["GET"]],
 ["/api/admin/settings",["GET","PUT"]],
 ["/api/admin/schedule",["GET","POST","PUT","DELETE"]],
 ["/api/admin/schedule/media",["PUT"]],
 ["/api/admin/link-report",["GET"]]
]);
// Managed-only slice; private bot OAuth, legacy live sends, provider-event
// registration, and platform operator controls remain explicitly unavailable.
// Shared immutable presentation/code assets have no tenant data. The
// backing HTML and operator assets are deliberately not included.
const MANAGED_CHATBOT_ASSETS=new Set(["/admin-chatbot.css","/admin-chatbot-simulator.js","/admin-managed-bot-registration.js","/admin-chatbot-health.js","/admin-chatbot-moderation-review.js","/admin-chatbot-moderation-review.css","/admin-chatbot-import.js","/assets/admin-chatbot-points-rank.js","/assets/admin-chatbot-points-account.js","/assets/admin-chatbot-reward-review.js","/assets/admin-chatbot-timer-preview.js","/admin-chatbot-timer-authoring.js","/admin-chatbot-faq-batch.js","/admin-chatbot-presets.js","/admin-chatbot-arguments.js","/admin-chatbot-community.js","/assets/admin-chatbot-moderation-preview.js","/assets/admin-chatbot-command-flow.js","/assets/admin-chatbot-public-catalogue.js","/assets/admin-chatbot-named-counters.js","/assets/admin-chatbot-named-counters.css","/assets/admin-community-quote-library.js","/assets/admin-community-quote-sample.js","/assets/admin-community-quote-library.css","/assets/admin-chatbot-quote-command.js","/assets/admin-chatbot-point-drop-status.js","/assets/admin-chatbot-reward-status.js","/assets/admin-community-point-drop-drafts.js","/assets/admin-community-quiz-drafts.js","/assets/admin-community-game-drafts.js","/assets/admin-community-poll-drafts.js","/assets/admin-community-poll-sessions.js","/assets/admin-community-quiz-sessions.js","/assets/admin-community-quiz-public.js","/assets/admin-community-poll-public.js","/assets/admin-community-visual-choice.js","/assets/admin-community-subathon-clock.js","/assets/admin-community-subathon-obs.js","/assets/admin-community-subathon-event.js","/assets/admin-managed-provider-source.js","/assets/admin-chatbot-stream-readiness.js","/assets/admin-chat-dock.js","/assets/admin-chat-dock.css","/assets/admin-overlay-alert-preview.js","/assets/admin-overlay-alert-preview.css","/assets/admin-managed-obs-token.js","/assets/admin-managed-obs-settings.js","/assets/admin-managed-obs-visual.js","/assets/admin-managed-obs-test.js","/assets/admin-managed-obs-settings.css","/assets/admin-community-media-request-catalog.js","/assets/admin-community-media-request-review.js","/assets/admin-community-media-playback.js","/assets/admin-community-media-obs.js","/assets/admin-community-media-transport.js","/assets/admin-community-round-authoring.js","/assets/admin-community-giveaway-draw.js","/assets/admin-community-giveaway-public.js","/assets/admin-community-point-drop-sessions.js","/assets/admin-community-point-drop-chat-controls.js","/assets/admin-chatbot-reward-web.js","/assets/admin-chatbot-reward-cover.js","/assets/admin-chatbot-viewer-auth.js","/assets/admin-chatbot-viewer-history.js","/assets/admin-chatbot-viewer-redeem.js"]);
export const isManagedChatbotStatic=(pathname:string,method:string):boolean=>MANAGED_CHATBOT_ASSETS.has(pathname)&&["GET","HEAD"].includes(method);
const MANAGED_CHATBOT_SAFE=new Map<string,readonly string[]>([
 ["/admin/chatbot",["GET"]],
 ["/api/admin/chatbot/status",["GET"]],["/api/admin/chatbot/health",["GET"]],
 ["/api/admin/chatbot/save",["POST"]],["/api/admin/chatbot/simulate",["POST"]],
 ["/api/admin/chatbot/managed-bot-verify",["POST"]],
 ["/api/admin/chatbot/managed-registration",["GET","POST"]],
 ["/api/admin/chatbot/managed-moderator",["POST"]],
 ["/api/admin/chatbot/managed-command-runtime",["GET","POST"]],
 ["/api/admin/chatbot/managed-command-diagnostics",["GET"]],
 ["/api/admin/chatbot/managed-moderation-diagnostics",["GET"]],
 ["/api/admin/chatbot/managed-timer-runtime",["GET","POST"]],
 ["/api/admin/chatbot/managed-config-diff",["GET"]],
 ["/api/admin/chatbot/managed-points-read",["POST"]],
 ["/api/admin/chatbot/points-adjust",["POST"]],["/api/admin/chatbot/points-leaderboard",["POST"]],
 ["/api/admin/chatbot/restore-managed-commands",["POST"]],
 ["/api/admin/chatbot/reward-list",["POST"]],["/api/admin/chatbot/reward-history",["POST"]],["/api/admin/chatbot/reward-save",["POST"]],["/api/admin/chatbot/reward-resolve",["POST"]],
 ["/api/integrations/twitch/connect",["GET"]],
 ["/api/integrations/twitch/callback",["GET"]]
]);
export function isTenantAdministrationSurface(pathname:string,previewSurface=false):boolean{
 return pathname.startsWith("/api/admin/")||pathname.startsWith("/api/auth/")||
  pathname==="/api/integrations"||pathname.startsWith("/api/integrations/")||
  pathname.startsWith("/admin")||MANAGED_CHATBOT_ASSETS.has(pathname)||previewSurface;
}
export function tenantAdministrationAllowed(env:Flags,siteId:string,pathname:string,method:string,previewSurface=false,query?:URLSearchParams):boolean{
 if(siteId===DEFAULT_SITE_ID)return true;
 if(!isTenantAdministrationSurface(pathname,previewSurface))return true;
 if(env.SITE_TENANT_ADMIN_ENABLED!=="enabled"||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled")return false;
 // Draft preview and broader editor/provider routes are independently gated;
 // no alternate path, query parameter or client role can enable them.
 return !previewSurface&&(!!BOOTSTRAP_SAFE.get(pathname)?.includes(method)||
  youtubeStudioReadAllowed(env,siteId)&&(pathname==="/admin/youtube"&&method==="GET"&&(!query||query.size===0)||isYoutubeStudioStatic(pathname,method)||pathname==="/api/integrations/youtube/studio"&&method==="GET"&&youtubeStudioQueryAllowed(query))||
  pathname==="/api/admin/youtube-public-counter"&&["GET","PUT"].includes(method)&&(!query||query.size===0)||
  youtubeStudioWriteAllowed(env,siteId)&&pathname==="/api/integrations/youtube/studio"&&method==="POST"&&(!query||query.size===0)||
  managedTenantRuntimeAllowed(env,siteId)&&(!!MANAGED_CHATBOT_SAFE.get(pathname)?.includes(method)||isManagedChatbotStatic(pathname,method))||
  managedTenantRuntimeAllowed(env,siteId)&&(pathname==="/api/admin/community/reward-web"||pathname==="/api/admin/community/reward-web-cover"||pathname==="/api/admin/community/viewer-auth"||pathname==="/api/admin/community/viewer-history"||pathname==="/api/admin/community/viewer-redeem")&&(!query||query.size===0)&&(method==="GET"||method==="POST")||
  managedTenantRuntimeAllowed(env,siteId)&&(pathname==="/api/admin/community/point-drop-sessions"||pathname==="/api/admin/community/point-drop-chat-controls")&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_POINT_DROP_DRAFT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/quiz-public"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_QUIZ_PUBLIC_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/poll-public"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_POLL_PUBLIC_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/quiz-overlay"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_QUIZ_OVERLAY_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/poll-overlay"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_POLL_OVERLAY_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/round-authoring"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_COMMUNITY_ROUND_AUTHORING_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/giveaway-draw"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_COMMUNITY_GIVEAWAY_DRAW_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/giveaway-public"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_COMMUNITY_GIVEAWAY_PUBLIC_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/giveaway-overlay"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/quiz-results"&&method==="GET"&&query?.size===1&&query.getAll("sessionId").length===1&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(query.get("sessionId")??"")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/poll-results"&&method==="GET"&&query?.size===1&&query.getAll("sessionId").length===1&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(query.get("sessionId")??"")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/quiz-sessions"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_QUIZ_DRAFT_READY==="enabled"&&env.CREATOR_QUIZ_SESSION_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/poll-sessions"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_POLL_DRAFT_READY==="enabled"&&env.CREATOR_POLL_SESSION_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/quiz-drafts"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_QUIZ_DRAFT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/poll-drafts"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_POLL_DRAFT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/visual-choice"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_VISUAL_CHOICE_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/subathon-clock"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_SUBATHON_CLOCK_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/subathon-clock-history"&&(!query||query.size===0)&&method==="GET"||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/subathon-obs"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_SUBATHON_CLOCK_READY==="enabled"&&env.CREATOR_SUBATHON_OBS_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/subathon-event"&&query?.size===1&&query.getAll("type").length===1&&["channel.follow","channel.subscribe","channel.subscription.gift","channel.cheer"].includes(query.get("type")??"")&&(method==="GET"||method==="POST"&&env.CREATOR_SUBATHON_CLOCK_READY==="enabled"&&env.CREATOR_SUBATHON_EVENT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/subathon-event-history"&&method==="GET"&&query?.size===1&&query.getAll("type").length===1&&["channel.follow","channel.subscribe","channel.subscription.gift","channel.cheer"].includes(query.get("type")??"")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/managed-obs-test-receipt"&&(!query||query.size===0)&&method==="GET"||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/managed-obs-test"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.TWITCH_MANAGED_BOT_OVERLAY_TEST_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/managed-obs-settings"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/managed-obs-visual"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY==="enabled"&&env.TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/managed-obs-token"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&(pathname==="/admin/chat-dock"||pathname==="/api/admin/chatbot/chat-dock")&&method==="GET"&&(!query||query.size===0)||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/managed-provider-source"&&query?.size===1&&query.getAll("type").length===1&&(["channel.follow","channel.subscribe","channel.subscription.gift","channel.cheer"].includes(query.get("type")??"")||query.get("type")==="channel.raid"&&env.TWITCH_MANAGED_PROVIDER_RAID_READY==="enabled"&&env.TWITCH_MANAGED_PROVIDER_SOURCE_READY==="enabled")&&(method==="GET"||method==="POST"&&env.TWITCH_MANAGED_PROVIDER_SOURCE_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/managed-stream-readiness"&&(!query||query.size===0)&&method==="GET"||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-request-catalog"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_REQUEST_CATALOG_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-request-review"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_REQUEST_REVIEW_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-playback"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_PLAYBACK_GRANT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-obs"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_OBS_GRANT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-obs-transport"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_OBS_TRANSPORT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-queue-priority"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_QUEUE_PRIORITY_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-queue-public"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_QUEUE_PUBLIC_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-now-playing"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_MEDIA_NOW_PLAYING_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/tts-draft"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_TTS_DRAFT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/tts-admission"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_TTS_ADMISSION_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/tts-review"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_TTS_REVIEW_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/tts-speech-transport"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_TTS_SPEECH_TRANSPORT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/tts-speech-grant"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_TTS_SPEECH_GRANT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/tts-candidates"&&(!query||query.size===0)&&method==="GET"||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/media-playback-file"&&["GET","HEAD"].includes(method)&&env.CREATOR_MEDIA_PLAYBACK_STREAM_READY==="enabled"&&query?.size===1&&query.getAll("version").length===1&&/^([1-9]\d{0,2}|1000)$/u.test(query.get("version")??"")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/point-drop-drafts"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_POINT_DROP_DRAFT_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/community/quotes"&&(!query||query.size===0)&&(method==="GET"||method==="POST"&&env.CREATOR_QUOTE_LIBRARY_READY==="enabled")||
  managedTenantRuntimeAllowed(env,siteId)&&pathname==="/api/admin/chatbot/named-counters"&&((method==="GET"&&(!query||query.size===0||query.size===1&&/^[a-z][a-z0-9_-]{0,39}$/u.test(query.get("counter")??"")))||(method==="POST"&&env.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY==="enabled"&&(!query||query.size===0)))||
  managedTenantRuntimeAllowed(env,siteId)&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&(pathname==="/api/admin/chatbot/community-queue-targets"||pathname==="/api/admin/chatbot/community-giveaway-targets")&&method==="GET"&&(!query||query.size===0)||
  managedTenantRuntimeAllowed(env,siteId)&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&(pathname==="/api/admin/chatbot/community-queue-lifecycle"||pathname==="/api/admin/chatbot/community-queue-maintenance")&&["GET","POST"].includes(method)&&(!query||query.size===0)||
  managedTenantRuntimeAllowed(env,siteId)&&env.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY==="enabled"&&COST_HOLD_REVIEW_PATHS.has(pathname)&&method==="POST"&&(!query||query.size===0)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementChatWriteAllowed(env,siteId)&&pathname==="/api/integrations/twitch/shoutout"&&exactTargetQueryAllowed(method,query)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementChatWriteAllowed(env,siteId)&&pathname==="/api/integrations/twitch/whisper-send"&&exactTargetQueryAllowed(method,query)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementMediaWriteAllowed(env,siteId)&&pathname==="/api/integrations/twitch/raid"&&exactTargetQueryAllowed(method,query)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementModerationWriteAllowed(env,siteId)&&pathname==="/api/integrations/twitch/suspicious-status"&&exactTargetQueryAllowed(method,query)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementMediaWriteAllowed(env,siteId)&&pathname==="/api/integrations/twitch/vod-delete"&&(method==="POST"&&(!query||query.size===0)||method==="GET"&&query?.size===2&&query.get("kind")==="target"&&query.getAll("kind").length===1&&query.getAll("query").length===1&&/^[1-9][0-9]{0,31}$/u.test(query.get("query")??""))||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)&&pathname==="/api/integrations/twitch/account-blocks"&&exactTargetQueryAllowed(method,query)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)&&pathname==="/api/integrations/twitch/power-up-read"&&method==="GET"&&query?.size===1&&query.get("kind")==="manageable"||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)&&["/api/integrations/twitch/account-update","/api/integrations/twitch/extension-update","/api/integrations/twitch/guest-star-update","/api/integrations/twitch/power-up-update"].includes(pathname)&&method==="POST"&&(!query||query.size===0)||
  twitchPublicCountersAllowed(env,siteId)&&pathname==="/api/admin/twitch-public-counters"&&["GET","PUT"].includes(method)&&(!query||query.size===0)||
  twitchTenantAutoModReviewAllowed(env,siteId)&&["GET","POST"].includes(method)&&pathname==="/api/integrations/twitch/automod-review"&&(!query||query.size===0)||
  twitchTenantManagementReadAllowed(env,siteId)&&method==="GET"&&pathname==="/api/integrations/twitch/eventsub"&&(!query||query.size===0)||
  twitchTenantManagementReadAllowed(env,siteId)&&method==="GET"&&TWITCH_MANAGEMENT_READ.has(pathname)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&method==="GET"&&twitchExtraReadQueryAllowed(pathname,query)||
  (twitchTenantManagementExtraReadAllowed(env,siteId)&&method==="POST"&&pathname==="/api/integrations/twitch/automod-check"&&(!query||query.size===0))||
  (twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)&&method==="POST"&&pathname==="/api/integrations/twitch/channel-policy-update"&&(!query||query.size===0))||
  twitchTenantManagementWriteAllowed(env,siteId)&&!!TWITCH_MANAGEMENT_WRITE.get(pathname)?.includes(method)||
  twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)&&!!TWITCH_MANAGEMENT_NATIVE_SETTINGS_WRITE.get(pathname)?.includes(method)||
  twitchTenantManagementInteractionsWriteAllowed(env,siteId)&&method==="POST"&&TWITCH_MANAGEMENT_INTERACTIONS_WRITE.has(pathname)||
  twitchTenantManagementPointsWriteAllowed(env,siteId)&&method==="POST"&&TWITCH_MANAGEMENT_POINTS_WRITE.has(pathname)||
  twitchTenantManagementModerationWriteAllowed(env,siteId)&&!!TWITCH_MANAGEMENT_MODERATION_WRITE.get(pathname)?.includes(method)||
  twitchTenantManagementChatWriteAllowed(env,siteId)&&method==="POST"&&TWITCH_MANAGEMENT_CHAT_WRITE.has(pathname)||
  twitchTenantManagementExtraReadAllowed(env,siteId)&&twitchTenantManagementChatWriteAllowed(env,siteId)&&method==="POST"&&pathname==="/api/integrations/twitch/chat-delete"&&(!query||query.size===0)||
  twitchTenantManagementPinnedWriteAllowed(env,siteId)&&method==="POST"&&pathname==="/api/integrations/twitch/pinned-chat-actions"&&(!query||query.size===0)||
  twitchTenantManagementMediaWriteAllowed(env,siteId)&&method==="POST"&&TWITCH_MANAGEMENT_MEDIA_WRITE.has(pathname)||
  twitchTenantManagementOAuthAllowed(env,siteId)&&method==="GET"&&TWITCH_MANAGEMENT_OAUTH.has(pathname));
}
