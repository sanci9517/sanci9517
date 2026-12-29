import {managedOBSTestReceiptReady,managedOBSTestReceiptStorageReady} from "./core/managed-obs-test-receipt";
import {managedOBSTestReceiptAdminRoute,managedOBSTestReceiptPublicRoute,MANAGED_OBS_TEST_RECEIPT_ADMIN_PATH,MANAGED_OBS_TEST_RECEIPT_PUBLIC_PATH} from "./routes/admin/managed-obs-test-receipt";
import {managedOBSTestReady} from "./core/managed-obs-test";
import {expandPrivateAdminReadyPack} from "./core/private-admin-ready-pack.mjs";
import {readGiveawayOverlay} from "./core/community-giveaway-public";
import {communityGiveawayOverlayRoute,GIVEAWAY_OVERLAY_ADMIN_PATH} from "./routes/admin/community-giveaway-overlay";
import {publicGiveawayRoute} from "./routes/public/giveaway";
import {communityGiveawayPublicRoute,GIVEAWAY_PUBLIC_ADMIN_PATH} from "./routes/admin/community-giveaway-public";
import {communityGiveawayDrawRoute,GIVEAWAY_DRAW_ADMIN_PATH} from "./routes/admin/community-giveaway-draw";
import {communityRoundAuthoringRoute,ROUND_AUTHORING_ADMIN_PATH} from "./routes/admin/community-round-authoring";
import {readQuizOverlay} from "./core/community-quiz-public";
import {readPollOverlay} from "./core/community-poll-public";
import {communityQuizOverlayRoute,QUIZ_OVERLAY_ADMIN_PATH} from "./routes/admin/community-quiz-overlay";
import {communityPollOverlayRoute,POLL_OVERLAY_ADMIN_PATH} from "./routes/admin/community-poll-overlay";
import {publicChatbotCommands} from "./routes/public/chatbot-commands";
import {tiktokProfileWidget} from "./core/tiktok-profile-widget";
import { pageLifecycleAccess } from "./core/auth/page-lifecycle-access";
import {isYoutubeStudioStatic,youtubeStudioReadAllowed,isManagedChatbotStatic,tenantAdministrationAllowed,isTenantAdministrationSurface,twitchTenantManagementWriteAllowed,twitchTenantManagementExtraReadAllowed,twitchTenantManagementPinnedWriteAllowed,twitchTenantManagementNativeSettingsWriteAllowed,twitchTenantManagementInteractionsWriteAllowed,twitchTenantManagementPointsWriteAllowed,twitchTenantManagementModerationWriteAllowed,twitchTenantManagementChatWriteAllowed,twitchTenantManagementMediaWriteAllowed,twitchTenantManagementOAuthAllowed,twitchTenantAutoModReviewAllowed} from "./core/tenant-admin-boundary";
import {requireSiteGrant} from "./core/auth/site-access";
import {runManagedTenantTimers,maintainManagedTenantRetention} from "./core/twitch-managed-bot-tenant-cron";
import {tenantTwitchOAuthSelectionAllowed} from "./core/twitch-tenant-oauth-policy";
import {managedTenantOAuthRedirectConfigured} from "./core/twitch-managed-bot-tenant-policy";
import { managedTimerFeatureReady } from "./core/twitch-managed-bot-timer-capability";
import { runScheduledManagedOperatorMaintenance } from "./core/twitch-managed-bot-maintenance-runner";
import { adminChatbotHistoryRoute } from "./routes/admin/chatbot-history";
import { managedBotCommandRuntimeRoute, MANAGED_COMMAND_RUNTIME_ADMIN_PATH } from "./routes/admin/managed-bot-command-runtime";
import { managedBotCommandDiagnosticsRoute, MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH } from "./routes/admin/managed-bot-command-diagnostics";
import {communityPointDropSessionRoute,POINT_DROP_SESSION_ADMIN_PATH} from "./routes/admin/community-point-drop-sessions";
import {communityPointDropChatControlRoute,POINT_DROP_CHAT_CONTROL_ADMIN_PATH} from "./routes/admin/community-point-drop-chat-controls";
import {communityPointDropDraftRoute,POINT_DROP_DRAFT_ADMIN_PATH} from "./routes/admin/community-point-drop-drafts";
import {communityQuizDraftRoute,QUIZ_DRAFT_ADMIN_PATH} from "./routes/admin/community-quiz-drafts";
import {communityPollDraftRoute,POLL_DRAFT_ADMIN_PATH} from "./routes/admin/community-poll-drafts";
import {communitySubathonClockRoute,communitySubathonHistoryRoute,SUBATHON_CLOCK_ADMIN_PATH,SUBATHON_HISTORY_ADMIN_PATH} from "./routes/admin/community-subathon-clock";
import {communitySubathonOBSRoute,SUBATHON_OBS_ADMIN_PATH} from "./routes/admin/community-subathon-obs";
import {communitySubathonEventRoute,SUBATHON_EVENT_ADMIN_PATH,SUBATHON_EVENT_HISTORY_PATH} from "./routes/admin/community-subathon-event";
import {subathonEventReady} from "./core/community-subathon-event-store";
import {SUBATHON_EVENT_SCOPE} from "./core/community-subathon-event-policy";
import {readSubathonOBSProjection,subathonOBSReady} from "./core/community-subathon-obs-store";
import {communityVisualChoiceRoute,VISUAL_CHOICE_ADMIN_PATH} from "./routes/admin/community-visual-choice";
import {communityMediaCatalogueRoute,MEDIA_REQUEST_CATALOG_ADMIN_PATH} from "./routes/admin/community-media-request-catalog";
import {communityMediaReviewRoute,MEDIA_REQUEST_REVIEW_ADMIN_PATH} from "./routes/admin/community-media-request-review";
import {communityMediaPlaybackRoute,MEDIA_PLAYBACK_ADMIN_PATH} from "./routes/admin/community-media-playback";
import {communityMediaOBSRoute,MEDIA_OBS_ADMIN_PATH} from "./routes/admin/community-media-obs-grant";
import {communityMediaTransportRoute,MEDIA_TRANSPORT_ADMIN_PATH} from "./routes/admin/community-media-obs-transport";
import {communityMediaPriorityRoute,MEDIA_PRIORITY_ADMIN_PATH} from "./routes/admin/community-media-queue-priority";
import {communityMediaQueuePublicRoute,MEDIA_QUEUE_PUBLIC_ADMIN_PATH} from "./routes/admin/community-media-queue-public";
import {communityMediaNowPlayingRoute,MEDIA_NOW_PLAYING_ADMIN_PATH} from "./routes/admin/community-media-now-playing";
import {communityTtsDraftRoute,TTS_DRAFT_ADMIN_PATH} from "./routes/admin/community-tts-draft";
import {communityTtsAdmissionRoute,TTS_ADMISSION_ADMIN_PATH} from "./routes/admin/community-tts-admission";
import {communityTtsCandidatesRoute,TTS_CANDIDATES_ADMIN_PATH} from "./routes/admin/community-tts-candidates";
import {communityTtsReviewRoute,TTS_REVIEW_ADMIN_PATH} from "./routes/admin/community-tts-review";
import {communityTtsTransportRoute,TTS_TRANSPORT_ADMIN_PATH} from "./routes/admin/community-tts-speech-transport";
import {communityTtsSpeechGrantRoute,TTS_SPEECH_ADMIN_PATH} from "./routes/admin/community-tts-speech-grant";
import {MEDIA_OBS_STREAM_PATH,mediaOBSStreamRoute} from "./core/community-media-obs-stream";
import {MEDIA_OBS_REPORT_PATH,mediaOBSReportRoute,readMediaOBSReportProjection} from "./core/community-media-obs-report";
import {TTS_SPEECH_CLAIM_PATH,ttsSpeechClaimRoute,readTtsSpeechClaimProjection} from "./core/community-tts-speech-claim";
import {communityMediaPlaybackStreamRoute,MEDIA_PLAYBACK_STREAM_ADMIN_PATH} from "./routes/admin/community-media-playback-stream";
import {communityQuizSessionRoute,QUIZ_SESSION_ADMIN_PATH} from "./routes/admin/community-quiz-sessions";
import {communityPollSessionRoute,POLL_SESSION_ADMIN_PATH} from "./routes/admin/community-poll-sessions";
import {communityQuizResultsRoute,QUIZ_RESULTS_ADMIN_PATH} from "./routes/admin/community-quiz-results";
import {communityPollResultsRoute,POLL_RESULTS_ADMIN_PATH} from "./routes/admin/community-poll-results";
import {communityQuizPublicRoute,QUIZ_PUBLIC_ADMIN_PATH} from "./routes/admin/community-quiz-public";
import {communityPollPublicRoute,POLL_PUBLIC_ADMIN_PATH} from "./routes/admin/community-poll-public";
import {publicQuizRoute} from "./routes/public/quiz";
import {publicPollRoute} from "./routes/public/poll";
import {publicMediaQueueRoute} from "./routes/public/media-queue";
import {publicMediaNowPlayingRoute} from "./routes/public/media-now-playing";
import {communityQuotesRoute,QUOTE_LIBRARY_ADMIN_PATH} from "./routes/admin/community-quotes";
import { namedCounterRoute, NAMED_COUNTER_ADMIN_PATH } from "./routes/admin/chatbot-named-counters";
import { managedBotModerationDiagnosticsRoute, MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH } from "./routes/admin/managed-bot-moderation-diagnostics";
import { managedBotTimerRuntimeRoute, MANAGED_TIMER_RUNTIME_ADMIN_PATH } from "./routes/admin/managed-bot-timer-runtime";
import { managedBotRegistrationRoute, MANAGED_REGISTRATION_ADMIN_PATH } from "./routes/admin/managed-bot-registration";
import { managedBotModeratorRoute, MANAGED_MODERATOR_ADMIN_PATH } from "./routes/admin/managed-bot-moderator";
import { managedBotOperatorRoute } from "./routes/admin/managed-bot-operator";
import { MANAGED_OPERATOR_CONNECT, MANAGED_OPERATOR_CALLBACK } from "./core/twitch-managed-bot-operator-oauth";
import { sanciBrandEdition, publishedSanciShellSnapshot } from "./routes/public/sanci-brand";
import {renderSanciInitialMarkup} from "./routes/public/sanci-initial-markup";
import {adminPresentationRoute,presentationAccess} from "./routes/admin/presentation";
import {publicPresentationRoute} from "./routes/public/presentation";
import { adminLinkReportRoute } from "./routes/admin/link-report";
import { sitemapRoute, robotsRoute } from "./routes/public/seo";
import { dbHealthRoute } from "./routes/db-health";
import { healthRoute } from "./routes/health";
import { authBootstrapRoute } from "./routes/auth/bootstrap";
import { ownerSummary, platformPage } from "./routes/admin/platform";
import { publishedStarter } from './routes/auth/creator-starter';
import { primarySecurity, primarySecurityReady } from "./routes/auth/account-security";
import { creatorPage } from "./routes/auth/creator-page";
import { creatorEntryReady, creatorReturn, creatorWorkspace, handle as creatorHandle } from "./routes/auth/creator-workspace";
import { creatorInviteRoute } from "./routes/auth/creator-invite";
import { authLoginRoute } from "./routes/auth/login";
import { authLogoutRoute } from "./routes/auth/logout";
import { authSessionRoute } from "./routes/auth/session";
import {adminYoutubePublicCounter} from "./routes/admin/youtube-public-counter";
import {runYoutubeCounterCron,purgeExpiredYoutubeCounterSamples} from "./core/youtube-counter-storage";
import {adminTwitchPublicCountersRoute} from "./routes/admin/twitch-public-counters";
import {runPublicTwitchCounterRefresh} from "./core/twitch-public-counter-cron";
import {twitchPublicCountersAllowed} from "./core/tenant-admin-boundary";
import { adminSettingsRoute } from "./routes/admin/settings";
import { adminScheduleRoute } from "./routes/admin/schedule";
import { adminScheduleMediaRoute } from "./routes/admin/schedule-media";
import { runDueChatbotFlows } from "./core/chatbot-flow-dispatch";
import { purgeExpiredChatbotFlowRuns } from "./core/chatbot-flow-runtime";
import { maintainChatbotInbox,purgeChatbotInbox } from "./core/chatbot-ingress";
import { chatbotInboxProcessor } from "./routes/integrations/twitch-chatbot";
import { runDueChatbotTimers,purgeChatbotTimerData } from "./core/chatbot-timer-runtime";
import { purgeChatbotModerationData } from "./core/chatbot-moderation-runtime";
import { readChatbotCommunityOverlay } from "./core/chatbot-community";
import { readChatbotOverlay } from "./core/chatbot-overlay";
import {readPointDropOverlay} from "./core/community-point-drop-runtime";
import {publicPointDropRoute} from "./routes/public/point-drop";
import {purgeExpiredViewerSessions} from "./core/twitch-viewer-session";
import {viewerAuthRoute,viewerAuthCallback,VIEWER_CALLBACK_PATH} from "./routes/public/viewer-auth";
import {viewerRedeemGrantAdminRoute,VIEWER_REDEEM_ADMIN_PATH} from "./routes/admin/viewer-redeem";
import {viewerHistoryAdminRoute,VIEWER_HISTORY_ADMIN_PATH} from "./routes/admin/viewer-history";
import {viewerGrantAdminRoute,VIEWER_GRANT_ADMIN_PATH} from "./routes/admin/viewer-auth";
import {rewardWebPublicRoute} from "./routes/public/reward-web";
import {communityRewardWebRoute,REWARD_WEB_ADMIN_PATH} from "./routes/admin/community-reward-web";
import {communityRewardCoverRoute,REWARD_COVER_ADMIN_PATH} from "./routes/admin/community-reward-web-cover";
import { twitchChatbotCallback,twitchChatbotWebhook } from "./routes/integrations/twitch-chatbot";
import {routeManagedTwitchChatbotWebhook} from "./routes/integrations/twitch-managed-bot-webhook";
import { validateDueTwitchBotConnections } from "./core/twitch-chatbot-oauth";
import { validateDueTwitchChannelConnections } from "./core/twitch-oauth";
import { purgeChatbotData } from "./core/chatbot-runtime";
import {CHATBOT_PROVIDER_EVENT_CALLBACK_PATH,chatbotProviderEventsWebhook,purgeChatbotProviderEventReceipts} from "./core/chatbot-provider-events";
import {MANAGED_PROVIDER_SOURCE_CALLBACK_PATH} from "./core/twitch-managed-provider-source-model";
import {purgeManagedProviderOverlayReceipts} from "./core/managed-provider-overlay-alerts";
import {managedProviderSourceWebhook} from "./core/twitch-managed-provider-source-store";
import {managedProviderSourceAdminRoute,MANAGED_PROVIDER_SOURCE_ADMIN_PATH} from "./routes/admin/managed-provider-source";
import {managedStreamReadinessRoute,MANAGED_STREAM_READINESS_PATH} from "./routes/admin/managed-stream-readiness";
import {chatDockRoute,CHAT_DOCK_PAGE,CHAT_DOCK_API} from "./routes/admin/chat-dock";
import {managedOBSTokenAdminRoute,MANAGED_OBS_TOKEN_ADMIN_PATH} from "./routes/admin/managed-obs-token";
import {managedOBSSettingsAdminRoute,MANAGED_OBS_SETTINGS_ADMIN_PATH} from "./routes/admin/managed-obs-settings";
import {managedOBSVisualAdminRoute,MANAGED_OBS_VISUAL_ADMIN_PATH} from "./routes/admin/managed-obs-visual";
import {managedOBSVisualReady,readManagedOBSVisualProjection} from "./core/managed-obs-visual";
import {managedOBSTestAdminRoute,MANAGED_OBS_TEST_ADMIN_PATH} from "./routes/admin/managed-obs-test";
import {adminTwitchAutoModReviewRoute,twitchAutoModReviewWebhookRoute,purgeTwitchAutoModReview} from "./routes/integrations/twitch-automod-review";
import {TWITCH_EXTRA_ROUTES} from "./routes/integrations/twitch-extra";
import { adminChatbotRoute } from "./routes/admin/chatbot";
import { adminTwitchScheduleSyncRoute } from "./routes/admin/twitch-schedule-sync";
import { adminCommunityRoute, communityAdminAccess, communityEnabled, publicCommunityRoute } from "./routes/admin/community-participation";
import { maintainCommunityRetention } from "./core/community-participation";
import { adminPagesRoute } from "./routes/admin/pages";
import { adminEditorRoute } from "./routes/admin/editor";
import { editorPreferencesRoute } from "./routes/admin/editor-preferences";
import { adminUiPreferencesRoute } from "./routes/admin/ui-preferences";
import { adminEditorComponentsRoute } from "./routes/admin/editor-components";
import { adminEditorTemplatesRoute } from "./routes/admin/editor-templates";
import { adminMediaRoute, publishedMediaRoute } from "./routes/admin/media";
import { publicSiteSettingsRoute } from "./routes/public/site-settings";
import { adminFormsRoute } from "./routes/admin/forms";
import { adminFormUploadRoute } from "./routes/admin/form-uploads";
import { publicFormRoute } from "./routes/public/forms";
import { publicFormUploadRoute } from "./routes/public/form-uploads";
import { purgeExpiredFormData } from "./core/forms-retention";
import { creatorLiveRoute } from "./routes/public/creator-live";
import { publicTwitchClips } from "./routes/public/twitch-clips";
import { publicTwitchVideos } from "./routes/public/twitch-videos";
import { publicYoutubeFeed } from "./routes/public/youtube-feed";
import { publicScheduleRoute } from "./routes/public/schedule";
import {
  twitchConfigDiagnosticRoute,
  twitchConnectRoute,
  twitchCallbackRoute,
  twitchConnectionRoute,
  twitchValidationRoute,
  twitchDisconnectRoute
} from "./routes/integrations/twitch";
import { integrationsOverviewRoute, socialProviderRoute } from "./routes/integrations/social";
import { purgeExpiredTwitchEventSubEvents, twitchEventSubWebhookRoute } from "./routes/integrations/twitch-eventsub-webhook.ts";
import { requireScheduleEditorAccess, requireSiteAdminAccess } from "./core/auth/schedule-editor-access";
import { publicPagesRoute } from "./routes/public/pages";
import {draftPreviewErrorHtml,isDraftPreviewRequested,withDraftPreviewHeaders,DRAFT_BINDING_PATTERN,DRAFT_PAGE_ID_PATTERN} from "./core/draft-preview";
import { adminNavigationRoute } from "./routes/admin/navigation";
import { publicNavigationRoute } from "./routes/public/navigation";
import { getAuthenticatedUser, hasRole } from "./core/auth/require-auth";
import { resolvePublishedPageRedirect } from "./core/page-redirects";
import { getCanonicalSiteContext } from "./core/site-context";
import { resolveRequestSite } from "./core/site-domain";
import { enforceAdminTenantGate } from "./core/auth/admin-tenant-gate";
import type { Env } from "./types/env";

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    env = expandPrivateAdminReadyPack(env);
    if(env.TWITCH_VIEWER_AUTH_READY==="enabled")ctx.waitUntil(purgeExpiredViewerSessions(env));
    if(_controller.cron==="* * * * *"){if(env.YOUTUBE_PUBLIC_COUNTER_READY==="enabled")ctx.waitUntil(runYoutubeCounterCron(env,_controller.scheduledTime).catch(()=>console.error("Public YouTube counter refresh unavailable")));if(env.TWITCH_PUBLIC_COUNTER_AUTO_REFRESH_READY==="enabled")ctx.waitUntil(runPublicTwitchCounterRefresh(env,_controller.scheduledTime).catch(()=>console.error("Public Twitch counter refresh unavailable")));if(managedTimerFeatureReady(env))ctx.waitUntil(runManagedTenantTimers(env,_controller.scheduledTime).catch(()=>console.error("Managed timer runner unavailable")));ctx.waitUntil((async()=>{const recovered=await maintainChatbotInbox(env,getCanonicalSiteContext().siteId,chatbotInboxProcessor(env)).catch(()=>false);if(!recovered)await runDueChatbotTimers(env);})().catch(()=>console.error("Chatbot minute runner unavailable")));if(Math.floor(_controller.scheduledTime/60000)%5===0){ctx.waitUntil(purgeChatbotModerationData(env).catch(()=>console.error("Chatbot moderation retention unavailable")));if(env.TWITCH_MANAGED_BOT_MAINTENANCE_READY==="enabled"&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE==="d1")ctx.waitUntil(runScheduledManagedOperatorMaintenance(env,_controller.scheduledTime).then(code=>{if(["storage_uncertain","storage_unavailable","provider_uncertain","reauthorization_required","operator_recovery_required"].includes(code))console.warn("Managed operator maintenance requires attention:",code);}).catch(()=>console.error("Managed operator maintenance unavailable")));}return;}
    if(_controller.cron==="*/2 * * * *"){ctx.waitUntil(runDueChatbotFlows(env).catch(()=>console.error("Chatbot flow runner unavailable")));return;}
    if(_controller.cron==="*/30 * * * *"){
      if(env.TWITCH_MANAGED_PROVIDER_OVERLAY_READY==="enabled")ctx.waitUntil(purgeManagedProviderOverlayReceipts(env,_controller.scheduledTime));
      if([env.TWITCH_MANAGED_BOT_SCHEMA_READY,env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY,env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY,env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY].includes("enabled"))ctx.waitUntil(maintainManagedTenantRetention(env,_controller.scheduledTime).catch(()=>console.error("Managed retention unavailable")));
      ctx.waitUntil(validateDueTwitchBotConnections(env).catch(()=>console.error("Chatbot token maintenance unavailable")));
      ctx.waitUntil(validateDueTwitchChannelConnections(env,_controller.scheduledTime).then(result=>{if(result.failed||result.remaining)console.warn("Twitch channel maintenance needs attention",result.failed,result.remaining);}).catch(()=>console.error("Twitch channel maintenance unavailable")));return;}
    if(_controller.cron==="19 3 * * *"){
    ctx.waitUntil(purgeExpiredYoutubeCounterSamples(env,_controller.scheduledTime).catch(()=>console.error("Public YouTube counter retention unavailable")));
    ctx.waitUntil(purgeExpiredChatbotFlowRuns(env.DB).catch(()=>console.error("Chatbot flow retention unavailable")));
    ctx.waitUntil(purgeChatbotTimerData(env).catch(()=>console.error("Chatbot timer retention unavailable")));
    ctx.waitUntil(purgeChatbotModerationData(env).catch(()=>console.error("Chatbot moderation retention unavailable")));
    ctx.waitUntil(purgeChatbotInbox(env).catch(()=>console.error("Chatbot inbox retention unavailable")));
    ctx.waitUntil(purgeChatbotData(env).catch(()=>console.error("Chatbot retention unavailable")));
    ctx.waitUntil(purgeTwitchAutoModReview(env).catch(()=>console.error("Twitch AutoMod review retention unavailable")));
    ctx.waitUntil(purgeChatbotProviderEventReceipts(env).catch(()=>console.error("Chatbot provider event retention unavailable")));
    return;
    }
    ctx.waitUntil(purgeExpiredFormData(env).then((summary) => {
      console.log("Forms retention purge completed", JSON.stringify(summary));
    }).catch((cause: unknown) => {
      console.error("Forms retention purge failed", cause instanceof Error ? cause.message : "unknown error");
    }));
    const communityEnv=env as Env & {COMMUNITY_RETENTION_ENABLED?:string};
    const communitySite=getCanonicalSiteContext().siteId;
    if(communityEnv.COMMUNITY_RETENTION_ENABLED==="enabled"&&communityEnabled(env,communitySite)){
      ctx.waitUntil(maintainCommunityRetention(env.DB,communitySite,Date.now()).catch(()=>{
        console.error("Community retention purge failed");
      }));
    }
    if(env.TWITCH_EVENTSUB_DELIVERY_READY === "enabled" && env.TWITCH_EVENTSUB_SECRET){ctx.waitUntil(purgeExpiredTwitchEventSubEvents(env).then(count=>{if(count)console.log("Expired Twitch EventSub events purged",count);}).catch(()=>{console.error("Twitch EventSub retention purge failed");}));}
  },
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    env = expandPrivateAdminReadyPack(env);
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    if (pathname === "/api/health") return healthRoute();
    // The operator's registered callback is platform ingress: the first
    // tenant's active site/session is not a prerequisite for another
    // tenant's signed EventSub delivery. Only the exact configured URL can
    // bypass ordinary host resolution, and only authenticated managed
    // routing may select a target. Private fallback still resolves its host.
    let managedWebhookChecked=false;
    if(pathname==="/api/integrations/twitch/chatbot/webhook"&&request.url===env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"){
      const managed=await routeManagedTwitchChatbotWebhook(request,env,getCanonicalSiteContext().siteId,ctx);
      if(managed instanceof Response)return managed;
      if(managed instanceof Request)request=managed;
      managedWebhookChecked=true;
    }
    const preview=isDraftPreviewRequested(url),previewHtml=preview&&(pathname==="/"||pathname==="/index.html"||pathname.startsWith("/p/")||pathname==="/visual-page.html"),previewApi=preview&&(pathname==="/api/public/pages"||pathname==="/api/public/presentation");
    const previewSurface=previewHtml||previewApi;
    const previewFailure=(response:Response)=>previewHtml?draftPreviewErrorHtml(response.status):previewApi?withDraftPreviewHeaders(response):response;
    let site:Awaited<ReturnType<typeof resolveRequestSite>>;
    try{site=await resolveRequestSite(request,env);}catch(cause){if(previewSurface)return previewFailure(new Response("Preview unavailable",{status:503,headers:{"Cache-Control":"no-store"}}));throw cause;}
    if (!site) return previewFailure(new Response("Unknown site", { status: 421, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } }));
    const { siteId } = site;
    if(pathname==="/widgets/tiktok-profile")return tiktokProfileWidget(request);
    if (env.CREATOR_SIGNUP_ORIGIN && (pathname === "/creator" || pathname.startsWith("/creator/"))) return creatorWorkspace(request,env,siteId);
    if (pathname === "/api/public/chatbot-commands/v1" || pathname === "/chatbot/commands") return publicChatbotCommands(request,env,siteId);
    if(pathname==="/api/public/point-drop/v1"||pathname==="/community/point-drop")return publicPointDropRoute(request,env,siteId);
    if(pathname==="/api/public/giveaway-result/v1"||pathname==="/community/giveaway-result")return publicGiveawayRoute(request,env,siteId);
    if(pathname==="/api/public/quiz/v1"||pathname==="/community/quiz")return publicQuizRoute(request,env,siteId);
    if(pathname==="/api/public/poll/v1"||pathname==="/community/poll")return publicPollRoute(request,env,siteId);
    if(pathname==="/api/public/media-queue/v1"||pathname==="/community/media-queue")return publicMediaQueueRoute(request,env,siteId);
    if(pathname==="/api/public/media-now-playing/v1"||pathname==="/community/now-playing")return publicMediaNowPlayingRoute(request,env,siteId);
    if(pathname===VIEWER_CALLBACK_PATH)return viewerAuthCallback(request,env);
    if(["/api/public/viewer/twitch/start","/api/public/viewer/twitch/session","/api/public/viewer/twitch/logout","/api/public/viewer/twitch/rewards","/api/public/viewer/twitch/redeem"].includes(pathname))return viewerAuthRoute(request,env,siteId);
    if(pathname==="/api/public/reward-shop/v1"||pathname==="/community/rewards")return rewardWebPublicRoute(request,env,siteId);
    if(pathname.startsWith("/api/public/reward-shop/v1/cover/"))return rewardWebPublicRoute(request,env,siteId);
    if (pathname === MEDIA_OBS_STREAM_PATH) return mediaOBSStreamRoute(request,env,siteId);
    if (pathname === MEDIA_OBS_REPORT_PATH) return mediaOBSReportRoute(request,env,siteId);
    if (pathname === TTS_SPEECH_CLAIM_PATH) return ttsSpeechClaimRoute(request,env,siteId);
    if(pathname===MANAGED_OBS_TEST_RECEIPT_PUBLIC_PATH)return managedOBSTestReceiptPublicRoute(request,env,siteId);
    if (pathname === "/api/public/chatbot-overlay") return readChatbotOverlay(request,env.DB,siteId,"main",Date.now(),()=>readChatbotCommunityOverlay(env,siteId),env.SITE_SCOPED_SETTINGS_ENABLED==='enabled'?'scoped':'legacy',env.TWITCH_MANAGED_BOT_POINT_DROP_OVERLAY_READY==='enabled'?()=>readPointDropOverlay(env,siteId):undefined,env.CREATOR_QUIZ_OVERLAY_READY==="enabled"?()=>readQuizOverlay(env,siteId):undefined,env.CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY==="enabled"?()=>readGiveawayOverlay(env,siteId):undefined,env.CREATOR_POLL_OVERLAY_READY==="enabled"?()=>readPollOverlay(env,siteId):undefined,env.CREATOR_MEDIA_OBS_GRANT_READY==="enabled"?()=>readMediaOBSReportProjection(env,siteId,request):undefined,env.CREATOR_MEDIA_OBS_TRANSPORT_READY==="enabled",env.CREATOR_TTS_SPEECH_CLAIM_READY==="enabled"?()=>readTtsSpeechClaimProjection(env,siteId,request):undefined,subathonOBSReady(env,siteId)?()=>readSubathonOBSProjection(env,siteId,request):undefined,managedOBSTestReady(env,siteId),managedOBSTestReceiptReady(env,siteId)?()=>managedOBSTestReceiptStorageReady(env,siteId):undefined,managedOBSVisualReady(env,siteId)?(hash,at)=>readManagedOBSVisualProjection(env,siteId,hash,at):undefined);
    if (pathname === "/overlay/chatbot") {const page=await env.ASSETS.fetch(assetRequest("/chatbot-overlay.html",request));const headers=new Headers(page.headers);headers.set("Cache-Control","no-store");headers.set("Referrer-Policy","no-referrer");headers.set("X-Robots-Tag","noindex, nofollow");headers.set("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src blob:; frame-ancestors 'none'");return new Response(page.body,{status:page.status,headers});}
    // The registered provider callback lives on the platform host; signed managed routing selects the actual registered tenant.
    if (pathname === "/api/integrations/twitch/chatbot/webhook" && siteId===getCanonicalSiteContext().siteId) return twitchChatbotWebhook(request,env,siteId,ctx,managedWebhookChecked);
    if(pathname==="/api/integrations/twitch/automod-review/webhook")return twitchTenantAutoModReviewAllowed(env,siteId)?twitchAutoModReviewWebhookRoute(request,env,siteId):new Response(null,{status:404});
    if(pathname===MANAGED_PROVIDER_SOURCE_CALLBACK_PATH)return managedProviderSourceWebhook(request,env,siteId);
    if(pathname===CHATBOT_PROVIDER_EVENT_CALLBACK_PATH){
      if(siteId===getCanonicalSiteContext().siteId)return chatbotProviderEventsWebhook(request,env,siteId);
      return subathonEventReady(env,siteId)&&Object.hasOwn(SUBATHON_EVENT_SCOPE,request.headers.get("Twitch-Eventsub-Subscription-Type")??"")?chatbotProviderEventsWebhook(request,env,siteId,Date.now(),true):new Response(null,{status:404});
    }
    if (pathname === "/api/integrations/twitch/eventsub/webhook") return twitchEventSubWebhookRoute(request, env, siteId,Date.now(),ctx);
    if(!tenantAdministrationAllowed(env,siteId,pathname,request.method,previewSurface,url.searchParams)){
      return previewFailure(new Response("Site feature not yet available", {status:403,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}}));
    }
    // A verified secondary host is not a CSRF trust relationship with any
    // other host, including sibling subdomains of the same workspace.
    if(siteId!==getCanonicalSiteContext().siteId&&isTenantAdministrationSurface(pathname,previewSurface)&&!["GET","HEAD"].includes(request.method)&&
      (request.headers.get("Origin")!==url.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))))return new Response("Invalid origin",{status:403,headers:{"Cache-Control":"no-store"}});
    let tenantDenial:Response|null;
    try{tenantDenial=await enforceAdminTenantGate(request, env, siteId, pathname);}catch(cause){if(previewSurface)return previewFailure(new Response("Preview unavailable",{status:503}));throw cause;}
    if (tenantDenial?.status===302&&pathname==='/admin'&&request.method==='GET'){
      try{
        const resume=await creatorReturn(request,env,siteId);
        if(resume)return resume;
      }catch{ /* Keep the original login redirect when the session cannot be checked. */ }
    }
    if (tenantDenial) return previewFailure(tenantDenial);
    if(siteId!==getCanonicalSiteContext().siteId&&isManagedChatbotStatic(pathname,request.method))return env.ASSETS.fetch(request);
    if(isYoutubeStudioStatic(pathname,request.method)&&youtubeStudioReadAllowed(env,siteId))return env.ASSETS.fetch(request);
    if (pathname === "/sitemap.xml") return sitemapRoute(request, env, siteId);
    if (pathname === "/robots.txt") return robotsRoute(request);
    if (pathname === "/api/db-health") return dbHealthRoute(env);
    if (pathname === "/api/auth/bootstrap") return authBootstrapRoute(request, env, siteId);
    if (pathname === "/admin/creator-invite" || pathname === "/api/auth/creator-invite") return creatorInviteRoute(request,env,siteId);
    if (pathname === "/api/auth/login") return authLoginRoute(request, env, siteId);
    if (pathname === "/api/auth/logout") return authLogoutRoute(request, env, siteId);
    if (pathname === "/api/auth/session") return authSessionRoute(request, env, siteId,
      request.headers.get("X-SANCI-Admin-Navigation")==="1"?async role=>{
        const firstSite=siteId===getCanonicalSiteContext().siteId;
        const admin=role==="admin";
        const basePaths=["/admin","/admin/design","/admin/editor","/admin/forms","/admin/integrations","/admin/media","/admin/pages","/admin/schedule"];
        const paths=basePaths.filter(path=>tenantAdministrationAllowed(env,siteId,path,"GET"));
        return {firstSite,siteName:site.siteName,paths,community:admin&&firstSite&&await homeCommunityAllowed(request,env,siteId),
          youtube:admin&&await homeYoutubeAllowed(request,env,siteId),
          twitch:admin&&tenantAdministrationAllowed(env,siteId,"/admin/twitch","GET"),
          chatbot:admin&&tenantAdministrationAllowed(env,siteId,"/admin/chatbot","GET")};
      }:undefined);
    if (pathname === "/api/admin/presentation") return adminPresentationRoute(request, env, siteId);
    if (pathname === "/api/public/presentation") return publicPresentationRoute(request, env, siteId);
    if (pathname === "/admin/design") { const user=await presentationAccess(request,env,siteId);if(user instanceof Response)return user.status===401?Response.redirect(new URL("/admin/login",request.url).toString(),302):user;return env.ASSETS.fetch(assetRequest("/admin-design.html",request)); }
    if(pathname==="/api/admin/youtube-public-counter")return adminYoutubePublicCounter(request,env,siteId);
    if(pathname==="/api/admin/twitch-public-counters")return twitchPublicCountersAllowed(env,siteId)?adminTwitchPublicCountersRoute(request,env,siteId):new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
    if (pathname === "/api/admin/settings") return adminSettingsRoute(request, env, siteId, site.siteName);
    if (pathname === "/api/admin/ui-preferences") return adminUiPreferencesRoute(request, env, siteId);
    if (pathname === "/api/admin/forms") return adminFormsRoute(request, env, siteId);
    if (pathname === "/api/admin/form-uploads") return adminFormUploadRoute(request, env, siteId);
    if (pathname === "/api/admin/schedule") return adminScheduleRoute(request, env, siteId);
    if (pathname === "/api/admin/schedule/media") return adminScheduleMediaRoute(request, env, siteId);
    if(pathname==="/api/integrations/twitch/automod-review")return twitchTenantAutoModReviewAllowed(env,siteId)?adminTwitchAutoModReviewRoute(request,env,siteId):new Response(null,{status:404});
    if(pathname===MANAGED_OPERATOR_CONNECT||pathname===MANAGED_OPERATOR_CALLBACK)return managedBotOperatorRoute(request,env,siteId);
    if(pathname==="/api/admin/chatbot/config-diff"||pathname==="/api/admin/chatbot/restore-active")return adminChatbotHistoryRoute(request,env,siteId,pathname.slice("/api/admin/chatbot/".length));
    if(pathname===CHAT_DOCK_PAGE||pathname===CHAT_DOCK_API)return chatDockRoute(request,env,siteId);
    if(pathname===MANAGED_OBS_TOKEN_ADMIN_PATH)return managedOBSTokenAdminRoute(request,env,siteId);
    if(pathname===MANAGED_OBS_SETTINGS_ADMIN_PATH)return managedOBSSettingsAdminRoute(request,env,siteId);
    if(pathname===MANAGED_OBS_VISUAL_ADMIN_PATH)return managedOBSVisualAdminRoute(request,env,siteId);
    if(pathname===MANAGED_OBS_TEST_ADMIN_PATH)return managedOBSTestAdminRoute(request,env,siteId);
    if(pathname===MANAGED_OBS_TEST_RECEIPT_ADMIN_PATH)return managedOBSTestReceiptAdminRoute(request,env,siteId);
    if(pathname===MANAGED_COMMAND_RUNTIME_ADMIN_PATH)return managedBotCommandRuntimeRoute(request,env,siteId);
    if(pathname===MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH)return managedBotCommandDiagnosticsRoute(request,env,siteId);
    if(pathname===POINT_DROP_SESSION_ADMIN_PATH)return communityPointDropSessionRoute(request,env,siteId);
    if(pathname===POINT_DROP_CHAT_CONTROL_ADMIN_PATH)return communityPointDropChatControlRoute(request,env,siteId);
    if(pathname===REWARD_WEB_ADMIN_PATH)return communityRewardWebRoute(request,env,siteId);
    if(pathname===VIEWER_REDEEM_ADMIN_PATH)return viewerRedeemGrantAdminRoute(request,env,siteId);
    if(pathname===VIEWER_HISTORY_ADMIN_PATH)return viewerHistoryAdminRoute(request,env,siteId);
    if(pathname===VIEWER_GRANT_ADMIN_PATH)return viewerGrantAdminRoute(request,env,siteId);
    if(pathname===REWARD_COVER_ADMIN_PATH)return communityRewardCoverRoute(request,env,siteId);
    if(pathname===POINT_DROP_DRAFT_ADMIN_PATH)return communityPointDropDraftRoute(request,env,siteId);
    if(pathname===QUIZ_DRAFT_ADMIN_PATH)return communityQuizDraftRoute(request,env,siteId);
    if(pathname===POLL_DRAFT_ADMIN_PATH)return communityPollDraftRoute(request,env,siteId);
    if(pathname===VISUAL_CHOICE_ADMIN_PATH)return communityVisualChoiceRoute(request,env,siteId);
    if(pathname===SUBATHON_CLOCK_ADMIN_PATH)return communitySubathonClockRoute(request,env,siteId);
    if(pathname===SUBATHON_HISTORY_ADMIN_PATH)return communitySubathonHistoryRoute(request,env,siteId);
    if(pathname===SUBATHON_OBS_ADMIN_PATH)return communitySubathonOBSRoute(request,env,siteId);
    if(pathname===SUBATHON_EVENT_ADMIN_PATH||pathname===SUBATHON_EVENT_HISTORY_PATH)return communitySubathonEventRoute(request,env,siteId);
    if(pathname===MANAGED_PROVIDER_SOURCE_ADMIN_PATH)return managedProviderSourceAdminRoute(request,env,siteId);
    if(pathname===MANAGED_STREAM_READINESS_PATH)return managedStreamReadinessRoute(request,env,siteId);
    if(pathname===MEDIA_REQUEST_CATALOG_ADMIN_PATH)return communityMediaCatalogueRoute(request,env,siteId);
    if(pathname===MEDIA_REQUEST_REVIEW_ADMIN_PATH)return communityMediaReviewRoute(request,env,siteId);
    if(pathname===MEDIA_PLAYBACK_ADMIN_PATH)return communityMediaPlaybackRoute(request,env,siteId);
    if(pathname===MEDIA_OBS_ADMIN_PATH)return communityMediaOBSRoute(request,env,siteId);
    if(pathname===MEDIA_TRANSPORT_ADMIN_PATH)return communityMediaTransportRoute(request,env,siteId);
    if(pathname===MEDIA_PRIORITY_ADMIN_PATH)return communityMediaPriorityRoute(request,env,siteId);
    if(pathname===MEDIA_QUEUE_PUBLIC_ADMIN_PATH)return communityMediaQueuePublicRoute(request,env,siteId);
    if(pathname===MEDIA_NOW_PLAYING_ADMIN_PATH)return communityMediaNowPlayingRoute(request,env,siteId);
    if(pathname===TTS_DRAFT_ADMIN_PATH)return communityTtsDraftRoute(request,env,siteId);
    if(pathname===TTS_ADMISSION_ADMIN_PATH)return communityTtsAdmissionRoute(request,env,siteId);
    if(pathname===TTS_CANDIDATES_ADMIN_PATH)return communityTtsCandidatesRoute(request,env,siteId);
    if(pathname===TTS_REVIEW_ADMIN_PATH)return communityTtsReviewRoute(request,env,siteId);
    if(pathname===TTS_SPEECH_ADMIN_PATH)return communityTtsSpeechGrantRoute(request,env,siteId);
    if(pathname===TTS_TRANSPORT_ADMIN_PATH)return communityTtsTransportRoute(request,env,siteId);
    if(pathname===MEDIA_PLAYBACK_STREAM_ADMIN_PATH)return communityMediaPlaybackStreamRoute(request,env,siteId);
    if(pathname===QUIZ_SESSION_ADMIN_PATH)return communityQuizSessionRoute(request,env,siteId);
    if(pathname===POLL_SESSION_ADMIN_PATH)return communityPollSessionRoute(request,env,siteId);
    if(pathname===QUIZ_RESULTS_ADMIN_PATH)return communityQuizResultsRoute(request,env,siteId);
    if(pathname===POLL_RESULTS_ADMIN_PATH)return communityPollResultsRoute(request,env,siteId);
    if(pathname===GIVEAWAY_OVERLAY_ADMIN_PATH)return communityGiveawayOverlayRoute(request,env,siteId);
    if(pathname===GIVEAWAY_PUBLIC_ADMIN_PATH)return communityGiveawayPublicRoute(request,env,siteId);
    if(pathname===GIVEAWAY_DRAW_ADMIN_PATH)return communityGiveawayDrawRoute(request,env,siteId);
    if(pathname===ROUND_AUTHORING_ADMIN_PATH)return communityRoundAuthoringRoute(request,env,siteId);
    if(pathname===QUIZ_OVERLAY_ADMIN_PATH)return communityQuizOverlayRoute(request,env,siteId);
    if(pathname===POLL_OVERLAY_ADMIN_PATH)return communityPollOverlayRoute(request,env,siteId);
    if(pathname===QUIZ_PUBLIC_ADMIN_PATH)return communityQuizPublicRoute(request,env,siteId);
    if(pathname===POLL_PUBLIC_ADMIN_PATH)return communityPollPublicRoute(request,env,siteId);
    if(pathname===QUOTE_LIBRARY_ADMIN_PATH)return communityQuotesRoute(request,env,siteId);
    if(pathname===NAMED_COUNTER_ADMIN_PATH)return namedCounterRoute(request,env,siteId);
    if(pathname===MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH)return managedBotModerationDiagnosticsRoute(request,env,siteId);
    if(pathname===MANAGED_TIMER_RUNTIME_ADMIN_PATH)return managedBotTimerRuntimeRoute(request,env,siteId);
    if(pathname===MANAGED_REGISTRATION_ADMIN_PATH)return managedBotRegistrationRoute(request,env,siteId);
    if(pathname===MANAGED_MODERATOR_ADMIN_PATH)return managedBotModeratorRoute(request,env,siteId);
    if (pathname.startsWith("/api/admin/chatbot/")) return adminChatbotRoute(request, env, siteId, pathname.slice("/api/admin/chatbot/".length));
    if (pathname === "/api/admin/twitch/schedule-sync") return adminTwitchScheduleSyncRoute(request, env, siteId);
    if (pathname === "/api/admin/community-participation") return adminCommunityRoute(request, env, siteId);
    if (pathname === "/api/admin/link-report") return adminLinkReportRoute(request, env, siteId);
    if (pathname === "/api/admin/pages") return adminPagesRoute(request, env, siteId);
    if (pathname === "/api/admin/navigation") return adminNavigationRoute(request, env, siteId);
    if (pathname === "/api/admin/editor-components") return adminEditorComponentsRoute(request, env, siteId);
    if (pathname === "/api/admin/editor-templates") return adminEditorTemplatesRoute(request, env, siteId);
    if (pathname === "/api/admin/editor/preferences") return editorPreferencesRoute(request, env, siteId);
    if (pathname === "/api/admin/editor") return adminEditorRoute(request, env, siteId);
    if (pathname === "/api/admin/media") return adminMediaRoute(request, env, siteId);
    if (pathname.startsWith("/media/")) return publishedMediaRoute(request, env, siteId, pathname.slice("/media/".length));
    if (pathname === "/api/public/site-settings") return publicSiteSettingsRoute(env, siteId, site.siteName);
    if (pathname === "/api/public/forms") return publicFormRoute(request, env, siteId);
    if (pathname === "/api/public/forms/uploads") return publicFormUploadRoute(request, env, siteId);
    if (pathname === "/api/public/creator-live") return creatorLiveRoute(request, env, siteId);
    if (pathname === "/api/public/twitch-clips") return publicTwitchClips(request, env, siteId);
    if (pathname === "/api/public/twitch-videos") return publicTwitchVideos(request, env, siteId);
    if (pathname === "/api/public/youtube-feed") return publicYoutubeFeed(request, env, siteId);
    if (pathname === "/api/public/community-participation") return publicCommunityRoute(request, env, siteId);
    if (pathname === "/api/public/schedule") return publicScheduleRoute(request, env, siteId);
    if (pathname === "/api/integrations/twitch/chatbot/callback") return twitchChatbotCallback(request,env,siteId);
    if(siteId!==getCanonicalSiteContext().siteId&&(pathname==="/api/integrations/twitch/connect"||pathname==="/api/integrations/twitch/callback")){
      if(!managedTenantOAuthRedirectConfigured(env,request))return new Response("Twitch redirect not configured for this site",{status:403,headers:{"Cache-Control":"no-store"}});
      if(pathname.endsWith("/connect")){
        if(!tenantTwitchOAuthSelectionAllowed(env,siteId,url))return new Response("Twitch scope selection not available for this site",{status:400,headers:{"Cache-Control":"no-store"}});
        return twitchConnectRoute(request,env,siteId);
      }
      return twitchCallbackRoute(request,env,siteId);
    }
    if (pathname === "/api/integrations/twitch/diagnostic") return twitchConfigDiagnosticRoute(request, env, siteId);
    if (pathname === "/api/integrations") return integrationsOverviewRoute(request, env, siteId);
    // Keep the extra-action inventory single-source: route additions still
    // require exact tenant admission and action-specific auth in socialProviderRoute.
    const integrationRoute = pathname.match(/^\/api\/integrations\/(twitch|youtube|tiktok)\/([a-z-]+)$/);
    if (integrationRoute && ((integrationRoute[1] === "youtube" && integrationRoute[2] === "studio") || (integrationRoute[1] === "tiktok" && integrationRoute[2] === "videos") || /^(?:connect|callback|connection|validation|disconnect|disconnect-reconcile|insights|broadcast|categories|markers|commercial|ads|clips|vod-clips|schedule|schedule-vacation|polls|predictions|channel-points|chat-settings|chatters|chat-message|chat-announcement|moderation-bans|moderation-controls|moderation-blocked-terms|unban-requests|channel-roles|eventsub)$/.test(integrationRoute[2]) ||
        (TWITCH_EXTRA_ROUTES as readonly string[]).includes(integrationRoute[2]))) return socialProviderRoute(request, env, integrationRoute[1], integrationRoute[2],siteId);
    if (pathname === "/api/public/pages") return publicPagesRoute(request, env, siteId);
    if (pathname === "/api/public/navigation") return url.searchParams.get("placement")==="footer"?publicNavigationRoute(env, siteId,undefined,"footer"):publicNavigationRoute(env, siteId);
    if (pathname === "/admin/security") return primarySecurity(request,env,siteId);
    if (pathname === "/admin/login") {
      if(creatorEntryReady(url,env,siteId)){
        const limit=Number(env.CREATOR_SIGNUP_LIMIT);
        return creatorPage(env.CREATOR_TURNSTILE_KEY!,undefined,true,Number.isSafeInteger(limit)&&limit>0);
      }
      const page=siteId===getCanonicalSiteContext().siteId?await env.ASSETS.fetch(assetRequest("/admin-login.html",request)):await tenantAdminAsset(request,env,"/admin-login.html");
      if(siteId===getCanonicalSiteContext().siteId)return page;
      return tenantAdminHtml(page,html=>html.replace(/<title>(?:Sanci9517|Youfreely) — Admin belépés<\/title>/,"<title>Youfreely — Belépés</title>").replace(/<p>(?:Sanci9517|Youfreely) vezérlőfelület<\/p>/,"<p>Belépés a saját webhelyedhez</p>"));
    }
    if (pathname === "/admin/platform") return platformPage(request,env,siteId);
    if (pathname === "/admin") {
      if(siteId!==getCanonicalSiteContext().siteId){
        const grant=await requireSiteGrant(request,env,siteId,"viewer");
        if(grant instanceof Response)return grant.status===401?Response.redirect(new URL("/admin/login",request.url).toString(),302):grant;
        // A separate minimal, honest tenant landing exposes only audited
        // modules. Never render the first creator's content or integrations.
        const page=await tenantAdminAsset(request,env,"/admin-tenant-home.html");
        return tenantAdminHtml(page,html=>html.replace("__TENANT_SITE_NAME__",escapeHtml(site.siteName)).replace("__TENANT_ROLE__",escapeHtml(grant.role)).replace('data-managed-chatbot="disabled"',tenantAdministrationAllowed(env,siteId,"/admin/chatbot","GET")&&grant.role==="admin"?'data-managed-chatbot="enabled"':'data-managed-chatbot="disabled"').replace('data-twitch-management="disabled"',tenantAdministrationAllowed(env,siteId,"/admin/twitch","GET")&&grant.role==="admin"?'data-twitch-management="enabled"':'data-twitch-management="disabled"').replace('hidden data-youtube-studio="disabled"',youtubeStudioReadAllowed(env,siteId)&&grant.role==="admin"?'data-youtube-studio="enabled"':'hidden data-youtube-studio="disabled"'));
      }
      const user = await getAuthenticatedUser(request, env);
      if (!user) return Response.redirect(new URL("/admin/login", request.url).toString(), 302);
      const showCommunity=await homeCommunityAllowed(request,env,siteId);
      const showYoutube=await homeYoutubeAllowed(request,env,siteId);
      const page = await env.ASSETS.fetch(assetRequest("/admin-home.html", request));
      const owner=await ownerSummary(request,env,siteId,user.id);
      const security=primarySecurityReady(url,env,siteId);
      if(!showCommunity&&!showYoutube&&!owner&&!security)return page;
      const rewrite=new HTMLRewriter();
      if(security)rewrite.on('#pageTitle',{
        element(element){
          element.after('<a class="small-btn" href="/admin/security">Fiókbiztonság</a>',{html:true});
        }
      });
      if(owner)rewrite.on('#pageTitle',{
        element(element){
          element.after('<a class="small-btn" href="/admin/platform">Platform áttekintése</a>',{html:true});
        }
      });
      if(showCommunity){
        rewrite.on('[data-community-module]', {
          element(element) {
            element.replace('<a class="nav-item" href="/admin/community" data-nav-label="Közösség közös játék várólista" hidden><span class="nav-text">Közös játék</span></a>',{html:true});
          }
        });
        rewrite.on('[data-giveaway-module]', {
          element(element) {
            element.replace('<a class="nav-item" href="/admin/community#nyeremenyjatek" data-nav-label="Közösség nyereményjáték sorsolás" hidden><span class="nav-text">Nyereményjáték</span></a>',{html:true});
          }
        });
      }
      if(showYoutube)rewrite.on('[data-youtube-module]',{
        element(element){
          element.replace('<a class="nav-item" href="/admin/youtube" data-nav-label="YouTube Management videók csatorna lejátszási listák megjelenés" hidden><span class="nav-text">YouTube-kezelés</span></a>',{html:true});
        }
      });
      const transformed=rewrite.transform(page);
      const privatePage=new Response(transformed.body,transformed);
      privatePage.headers.set('Cache-Control','private, no-store');
      privatePage.headers.delete('ETag');
      return privatePage;
    }
    if (pathname === "/admin/community") {
      const access=await communityAdminAccess(request,env,siteId);
      if(access instanceof Response)return access.status===401?Response.redirect(new URL("/admin/login",request.url).toString(),302):access;
      const page=await env.ASSETS.fetch(assetRequest("/admin-community.html",request));
      const headers=new Headers(page.headers);headers.set("Cache-Control","private, no-store");headers.set("X-Robots-Tag","noindex, nofollow");
      return new Response(page.body,{status:page.status,headers});
    }
    if (pathname === "/admin/schedule") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return Response.redirect(new URL("/admin/login", request.url).toString(), 302);
      // When tenant enforcement is enabled, the central Worker ingress has
      // already required an active editor grant for the resolved site. The
      // global legacy role is valid only when that feature is disabled.
      if (env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled" && !hasRole(user, "editor")) {
        return new Response("Forbidden", { status: 403 });
      }
      return env.ASSETS.fetch(assetRequest("/admin-schedule.html", request));
    }
    if (pathname === "/admin/media") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return Response.redirect(new URL("/admin/login", request.url).toString(), 302);
      if (env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled" && !hasRole(user, "editor")) {
        return new Response("Forbidden", { status: 403 });
      }
      return env.ASSETS.fetch(assetRequest("/admin-media.html", request));
    }
    if (pathname === "/admin/chatbot") {
      const access = await requireSiteAdminAccess(request, env, siteId);
      if (access instanceof Response) return access.status === 401 ? Response.redirect(new URL("/admin/login", request.url).toString(), 302) : access;
      if(siteId!==getCanonicalSiteContext().siteId){
        const page=await tenantAdminAsset(request,env,"/admin-tenant-chatbot.html");
        return tenantAdminHtml(page,html=>html.replace("__TENANT_SITE_NAME__",escapeHtml(site.siteName)));
      }
      const page = await env.ASSETS.fetch(assetRequest("/admin-chatbot.html", request));
      const headers = new Headers(page.headers);headers.set("Cache-Control", "private, no-store");headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(page.body, {status:page.status,headers});
    }
    if(pathname==="/admin/youtube"){
      if(request.method!=="GET")return new Response(null,{status:405});
      if(!youtubeStudioReadAllowed(env,siteId))return new Response("YouTube Management is not yet available",{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
      const access=await requireSiteAdminAccess(request,env,siteId);
      if(access instanceof Response)return access.status===401?Response.redirect(new URL("/admin/login",request.url).toString(),302):access;
      const page=await tenantAdminAsset(request,env,"/admin-youtube-studio.html");
      return tenantAdminHtml(page,html=>html);
    }
    if (pathname === "/admin/integrations" || pathname === "/admin/twitch") {
      const access = await requireSiteAdminAccess(request, env, siteId);
      if (access instanceof Response) return access.status === 401 ? Response.redirect(new URL("/admin/login", request.url).toString(), 302) : access;
      if(siteId!==getCanonicalSiteContext().siteId){
        const page=await tenantAdminAsset(request,env,"/admin-tenant-twitch.html");
        return tenantAdminHtml(page,html=>html.replace("__TENANT_SITE_NAME__",escapeHtml(site.siteName)).replace('data-managed-chatbot="disabled"',tenantAdministrationAllowed(env,siteId,"/admin/chatbot","GET")?'data-managed-chatbot="enabled"':'data-managed-chatbot="disabled"').replace('data-twitch-public-counters-ready="disabled"',twitchPublicCountersAllowed(env,siteId)?'data-twitch-public-counters-ready="enabled"':'data-twitch-public-counters-ready="disabled"').replace('data-twitch-extra-read-ready="disabled"',twitchTenantManagementExtraReadAllowed(env,siteId)?'data-twitch-extra-read-ready="enabled"':'data-twitch-extra-read-ready="disabled"').replace('data-twitch-pinned-write-ready="disabled"',twitchTenantManagementPinnedWriteAllowed(env,siteId)?'data-twitch-pinned-write-ready="enabled"':'data-twitch-pinned-write-ready="disabled"').replace('data-twitch-write-ready="disabled"',twitchTenantManagementWriteAllowed(env,siteId)?'data-twitch-write-ready="enabled"':'data-twitch-write-ready="disabled"').replace('data-twitch-native-settings-write-ready="disabled"',twitchTenantManagementNativeSettingsWriteAllowed(env,siteId)?'data-twitch-native-settings-write-ready="enabled"':'data-twitch-native-settings-write-ready="disabled"').replace('data-twitch-interactions-write-ready="disabled"',twitchTenantManagementInteractionsWriteAllowed(env,siteId)?'data-twitch-interactions-write-ready="enabled"':'data-twitch-interactions-write-ready="disabled"').replace('data-twitch-points-write-ready="disabled"',twitchTenantManagementPointsWriteAllowed(env,siteId)?'data-twitch-points-write-ready="enabled"':'data-twitch-points-write-ready="disabled"').replace('data-twitch-automod-review-ready="disabled"',twitchTenantAutoModReviewAllowed(env,siteId)?'data-twitch-automod-review-ready="enabled"':'data-twitch-automod-review-ready="disabled"').replace('data-twitch-moderation-write-ready="disabled"',twitchTenantManagementModerationWriteAllowed(env,siteId)?'data-twitch-moderation-write-ready="enabled"':'data-twitch-moderation-write-ready="disabled"').replace('data-twitch-chat-write-ready="disabled"',twitchTenantManagementChatWriteAllowed(env,siteId)?'data-twitch-chat-write-ready="enabled"':'data-twitch-chat-write-ready="disabled"').replace('data-twitch-media-write-ready="disabled"',twitchTenantManagementMediaWriteAllowed(env,siteId)?'data-twitch-media-write-ready="enabled"':'data-twitch-media-write-ready="disabled"').replace('data-twitch-oauth-ready="disabled"',twitchTenantManagementOAuthAllowed(env,siteId)&&managedTenantOAuthRedirectConfigured(env,request)?'data-twitch-oauth-ready="enabled"':'data-twitch-oauth-ready="disabled"'));
      }
      const page = await tenantAdminAsset(request,env,"/admin-integrations.html");
      return tenantAdminHtml(page,html=>html.replace('data-twitch-public-counters-ready="disabled"',twitchPublicCountersAllowed(env,siteId)?'data-twitch-public-counters-ready="enabled"':'data-twitch-public-counters-ready="disabled"').replace('data-youtube-studio-ready="disabled"',youtubeStudioReadAllowed(env,siteId)?'data-youtube-studio-ready="enabled"':'data-youtube-studio-ready="disabled"'));
    }
    if (pathname === "/admin/forms") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return Response.redirect(new URL("/admin/login", request.url).toString(), 302);
      if (env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled" && !hasRole(user, "editor")) {
        return new Response("Forbidden", { status: 403 });
      }
      return env.ASSETS.fetch(assetRequest("/admin-forms.html", request));
    }
    if (pathname === "/admin/pages") {
      if (request.method !== "GET") return new Response(null,{status:405,headers:{"Cache-Control":"no-store",Allow:"GET"}});
      const access=await pageLifecycleAccess(request,env,siteId);
      if(access instanceof Response)return access.status===401?Response.redirect(new URL("/admin/login",request.url).toString(),302):access;
      const asset=await tenantAdminAsset(request,env,"/admin-pages.html");
      return tenantAdminHtml(asset,html=>html);
    }
    if (pathname === "/admin/editor") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return Response.redirect(new URL("/admin/login", request.url).toString(), 302);
      return env.ASSETS.fetch(assetRequest("/editor-v2/index.html", request));
    }
    // Static Assets also resolves extensionless and slash variants. Do not
    // let the new tenant admin backing template bypass its authenticated route.
    let decodedBackingPath=pathname;
    try{decodedBackingPath=decodeURIComponent(pathname);}catch{/* invalid encodings cannot match */}
    if(/^\/admin-pages(?:\.html)?\/?$/u.test(decodedBackingPath))return new Response("Gone",{status:410,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
    if(/^\/admin-youtube-studio(?:\.html)?\/?$/u.test(decodedBackingPath))return new Response("Gone",{status:410,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
    if(/^\/admin-tenant-(?:home|chatbot|twitch)(?:\.html)?\/?$/u.test(decodedBackingPath))return new Response("Gone",{status:410,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
    // Retired entry points must not expose the backing HTML assets directly.
    if (["/admin-media", "/admin-schedule", "/admin-design", "/admin-login", "/admin-home", "/admin-integrations", "/admin-media.html", "/admin-schedule.html", "/admin-forms.html", "/admin-design.html", "/admin-login.html", "/admin-home.html", "/admin-tenant-home.html", "/admin-integrations.html", "/admin.html", "/admin/home", "/editor-v2", "/editor-v2/index.html", "/about.html", "/community.html", "/contact.html", "/schedule.html", "/tiktok.html", "/twitch.html", "/vod.html", "/youtube.html"].includes(pathname)) {
      return new Response("Gone", { status: 410 });
    }
    if (pathname === "/admin-chatbot.html" || pathname === "/admin-chatbot") return new Response("Gone",{status:410});
    if (pathname === "/admin-community.html" || pathname === "/admin-community") return new Response("Gone",{status:410});
    const brandEdition=await sanciBrandEdition(request,env,siteId,preview,projection=>
      publicPageHtml(request,env,projection.path,false,projection,siteId,projection.slug,projection.snapshot));
    if(brandEdition)return brandEdition;
    // Legacy SANCI-only sections were consolidated into single-purpose pages.
    // Keep historical external links alive after reversible Editor archiving.
    if (siteId === getCanonicalSiteContext().siteId && !preview) {
      const archivedAliases: Record<string,string> = {
        "/p/videok": "/p/youtube",
        "/p/alkotasok": "/p/about"
      };
      const destination = archivedAliases[pathname];
      if (destination) return new Response(null, {
        status: 308,
        headers: { "Location": destination, "Cache-Control": "private, no-store, max-age=0" }
      });
    }
    const home=pathname==="/"||pathname==="/index.html";
    if(home&&!preview)return publicPageHtml(request,env,"/",false,{title:site.siteName},siteId);
    if (pathname.startsWith("/p/") && pathname.length > 3 || home&&preview) {
      let slug: string;
      try {
        slug = home?'home':decodeURIComponent(pathname.slice(3));
      } catch {
        return preview?draftPreviewErrorHtml(404):publicPageWithStatus(request, env, 404, siteId);
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return preview?draftPreviewErrorHtml(404):publicPageWithStatus(request, env, 404, siteId);
      if(preview&&request.method!=="GET"&&request.method!=="HEAD")return draftPreviewErrorHtml(405);
      const pageUrl = new URL("/api/public/pages", request.url);
      pageUrl.searchParams.set("slug", slug);
      if (preview) {
        // Forward all binding values, including duplicates, to the strict API.
        for(const key of ["preview","binding","pageId","revision","shellDraft","shellBinding"])for(const value of url.searchParams.getAll(key))pageUrl.searchParams.append(key,value);
      }
      if(preview&&url.searchParams.get('embed')==='1'&&url.searchParams.has('shellDraft')&&
        (!DRAFT_BINDING_PATTERN.test(url.searchParams.get('binding')||'')||!DRAFT_BINDING_PATTERN.test(url.searchParams.get('shellBinding')||'')))
        return draftPreviewErrorHtml(400);
      const pageResponse = await publicPagesRoute(new Request(pageUrl, { method: "GET", headers: request.headers }), env, siteId);
      if(preview&&!pageResponse.ok)return draftPreviewErrorHtml(pageResponse.status);
      if (pageResponse.status === 404) {
        if (!preview) {
          const targetSlug = await resolvePublishedPageRedirect(env, slug, siteId);
          if (targetSlug) return new Response(null, {
            status: 308,
            headers: {
              Location: `/p/${encodeURIComponent(targetSlug)}${url.search}`,
              "Cache-Control": "private, no-store, max-age=0"
            }
          });
        }
        return publicPageWithStatus(request, env, 404, siteId);
      }
      if (pageResponse.status === 401 || pageResponse.status === 403) {
        return publicPageWithStatus(request, env, pageResponse.status, siteId);
      }
      if (!pageResponse.ok) {
        return new Response("A közzétett oldal jelenleg nem érhető el.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
        });
      }
      const payload = await pageResponse.json() as { data?: PublicPageSeo & {preview?:DraftPreviewMeta} };
      if(preview&&(!payload.data?.preview||!DRAFT_BINDING_PATTERN.test(payload.data.preview.binding)||!DRAFT_PAGE_ID_PATTERN.test(payload.data.preview.pageId)))return draftPreviewErrorHtml(503);
      try{return await publicPageHtml(request, env, preview ? null : `/p/${encodeURIComponent(slug)}`, preview, payload.data, siteId);}catch(cause){if(preview)return draftPreviewErrorHtml(503);throw cause;}
    }
    // The raw backing asset is not an authenticated preview entry point.
    if(previewHtml)return draftPreviewErrorHtml(404);
    const [slug,subpage,...rest]=pathname.slice(1).split('/');
    const validPath=!rest.length&&(subpage===undefined||(subpage!=='kezdolap'&&subpage.length<=48&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(subpage)));
    if(validPath&&!preview&&env.CREATOR_SIGNUP_ORIGIN===url.origin&&slug&&creatorHandle(slug)===slug){
      const published=await publishedStarter(request,env,siteId,slug,subpage);
      if(published)return published;
    }
    return env.ASSETS.fetch(request);
  }
};
function assetRequest(pathname: string, request: Request): Request { const url = new URL(pathname, request.url); url.search = new URL(request.url).search; return new Request(url.toString(), { method: "GET", headers: request.headers }); }

type DraftPreviewMeta={pageId:string;revision:number|null;binding:string;shellBinding?:string};
type PublicPageSeo = { title?: string; description?: string;openGraphTitle?:string;openGraphDescription?:string;preview?:DraftPreviewMeta };
const escapeHtml = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// The hand-drawn SANCI mark is decorative; it adds no second link or accessible name.
const SANCI_HEADER_SIGNATURE = `<span class="sanci-public-signature" aria-hidden="true">
<svg viewBox="0 0 307 113" width="307" height="113" fill="none" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <path class="ink-letter ink-s" pathLength="1" d="M75 26C72 12 50 10 34 15C17 20 9 31 16 41C24 53 60 51 59 65C58 78 35 89 18 86C5 84 1 77 9 70C13 66 22 64 28 64"/>
  <path class="ink-letter ink-anci" pathLength="1" d="M52 76C63 73 70 66 76 60C84 50 93 47 101 51C106 53 108 57 104 63C98 73 85 81 79 74C73 67 83 55 94 52C101 50 107 52 108 55M112 48C108 57 103 64 104 72C106 84 119 75 128 65C133 59 140 49 144 47C147 45 148 47 146 52L134 75C144 61 158 50 167 49C174 48 174 53 169 62C165 70 164 76 171 76C180 77 187 68 194 59C200 51 210 45 218 48C223 50 222 54 218 57M218 48C211 46 199 52 194 62C189 72 196 80 206 76C218 72 226 64 234 53C229 63 225 72 231 75C241 80 257 66 273 54"/>
  <path class="ink-letter ink-dot" pathLength="1" d="M238 40l2-3"/>
  <path class="ink-swash" pathLength="1" d="M29 103C77 89 130 90 181 94C218 97 257 94 295 81"/>
 </svg>
</span>`;

const homeCommunityAllowed=async(request:Request,env:Env,siteId:string)=>communityEnabled(env,siteId)&&!(await communityAdminAccess(request,env,siteId) instanceof Response);
const homeYoutubeAllowed=async(request:Request,env:Env,siteId:string)=>youtubeStudioReadAllowed(env,siteId)&&!(await requireSiteAdminAccess(request,env,siteId) instanceof Response);

async function tenantAdminAsset(request:Request,env:Env,path:string):Promise<Response>{
  const asset=assetRequest(path,request),headers=new Headers(asset.headers);
  for(const field of ['If-None-Match','If-Modified-Since','If-Match','If-Unmodified-Since','If-Range','Range','Cookie','Authorization'])headers.delete(field);
  return env.ASSETS.fetch(new Request(asset,{headers}));
}

async function tenantAdminHtml(asset:Response,transform:(html:string)=>string):Promise<Response>{
  if(!asset.ok)return asset;
  const html=transform(await asset.text()),headers=new Headers(asset.headers);
  for(const key of ["Content-Length","Content-Encoding","ETag","Last-Modified","Age","Expires","Content-Range","Accept-Ranges"])headers.delete(key);
  headers.set("Content-Type","text/html; charset=utf-8");headers.set("Cache-Control","private, no-store");
  headers.set("X-Robots-Tag","noindex, nofollow");headers.set("Referrer-Policy","same-origin");
  return new Response(html,{status:asset.status,headers});
}

async function publicPageHtml(request: Request, env: Env, canonicalPath: string | null, noIndex = false, seo?: PublicPageSeo, siteId = getCanonicalSiteContext().siteId, canonicalPageSlug?:string, initialSnapshot?:Record<string,any>): Promise<Response> {
  const draft=isDraftPreviewRequested(new URL(request.url));
  const staticRequest=assetRequest("/visual-page.html",request),staticHeaders=new Headers(staticRequest.headers);
  // The dynamic shell cannot be conditionally validated against the byte hash
  // of the backing asset, or served as a partial/static response.
  for(const field of ['If-None-Match','If-Modified-Since','If-Match','If-Unmodified-Since','If-Range','Range','Cookie','Authorization'])staticHeaders.delete(field);
  const asset = await env.ASSETS.fetch(new Request(staticRequest,{headers:staticHeaders}));
  if (!asset.ok) return draft?draftPreviewErrorHtml(503):asset;
  const canonicalUrl = canonicalPath && !noIndex ? new URL(canonicalPath, request.url).toString() : null;
  const title = seo?.title?.trim() || (siteId===getCanonicalSiteContext().siteId?"Sanci9517":"Webhely");
  const description = seo?.description?.trim() || "";
  const openGraphTitle=seo?.openGraphTitle?.trim()||title;
  const openGraphDescription=seo?.openGraphDescription?.trim()||description;
  let html = (await asset.text()).replace("<title>Sanci9517</title>", `<title>${escapeHtml(title)}</title>`)
    .replace('<meta name="robots" content="index,follow">', noIndex ? '<meta name="robots" content="noindex,nofollow">' : '<meta name="robots" content="index,follow">');
  const headTags = [
    description ? `<meta name="description" content="${escapeHtml(description)}">` : "",
    canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">` : "",
    canonicalUrl && canonicalPageSlug && !draft ? `<meta name="sanci-page-slug" content="${escapeHtml(canonicalPageSlug)}">` : "",
    canonicalUrl && seo ? `<meta property="og:title" content="${escapeHtml(openGraphTitle)}"><meta property="og:url" content="${escapeHtml(canonicalUrl)}">` : "",
    canonicalUrl && openGraphDescription ? `<meta property="og:description" content="${escapeHtml(openGraphDescription)}">` : "",
    draft&&seo?.preview ? `<meta name="sanci-draft-binding" content="${escapeHtml(seo.preview.binding)}"><meta name="sanci-draft-page-id" content="${escapeHtml(seo.preview.pageId)}">${seo.preview.revision===null?'':`<meta name="sanci-draft-revision" content="${seo.preview.revision}">`}` : "",
    draft&&seo?.preview?.shellBinding&&DRAFT_BINDING_PATTERN.test(seo.preview.shellBinding)?`<meta name="sanci-draft-shell-binding" content="${escapeHtml(seo.preview.shellBinding)}">`:""
  ].join("");
  // Brand imagery is explicitly canonical-site scoped. Future creator tenants receive
  // their own site-name fallback, never the SANCI logo or contact details by accident.
  const canonicalBrand = siteId === getCanonicalSiteContext().siteId;
  const brandImage = canonicalBrand
    ? '<img class="brand-logo" src="/media/67045b51-9df7-45b0-a426-6b015ab985f1" alt="SANCI" width="196" height="65" decoding="async">'
    : '<span class="brand-generic-mark" aria-hidden="true">✦</span>';
  const showSignature = canonicalBrand && !noIndex && !draft;
  html = html.replaceAll('<span data-sanci-brand-slot></span>', brandImage)
    .replace('<span data-sanci-header-signature-slot></span>', showSignature ? SANCI_HEADER_SIGNATURE : '')
    .replace('data-sanci-shell="__SANCI_SHELL__"', 'data-sanci-shell="' + (canonicalBrand ? '1' : '0') + '"');
  if (!canonicalBrand) {
    // The shared public template must not display SANCI channels or legal
    // claims on future independent creator sites, even while nav is loading.
    html = html.replace('Sanci9517 • Tartalom', 'Tartalom').replace('<span data-site-name class="brand-fallback">Sanci9517</span>','<span data-site-name class="brand-fallback">Webhely</span>')
      .replace('<small>SANCI DARK DEPTH</small>', '')
      .replace(/<nav class="desktop-primary-nav"[\s\S]*?<\/nav>/, '')
      .replace('<span class="public-header-status">JÁTÉK <span aria-hidden="true">·</span> KÖZÖSSÉG</span>', '')
      .replace('<a class="header-cta" href="/p/twitch">Élő adás</a>', '')
      .replace(/<div class="menu-grid" data-canonical-menu>[\s\S]*?<\/div>/, '<div class="menu-grid" data-canonical-menu></div>')
      .replace(/<div class="menu-panel-foot">[\s\S]*?<\/div>/, '')
      .replace(/<footer class="footer public-footer">[\s\S]*?<\/footer>/,
        '<footer class="footer"><div class="wrap footer-row"><span>© <span data-year></span> <span data-site-name></span></span></div></footer>');
  }
  let initialTag="",hasInitialSnapshot=false;
  if(initialSnapshot&&canonicalPageSlug&&canonicalPath&&canonicalBrand&&!draft&&!noIndex&&request.method==="GET")try{
    const [shell,presentation]=await Promise.all([
      publishedSanciShellSnapshot(env,siteId),
      publicPresentationRoute(new Request(new URL('/api/public/presentation',request.url)),env,siteId)
    ]);
    const data=(await presentation.json() as any)?.data;
    if(shell&&presentation.ok&&data?.siteId===siteId&&data.status==='published'&&data.tokens&&
       !Object.keys(shell.nodes).some(id=>Object.hasOwn(initialSnapshot.content.nodes,id))){
      const json=JSON.stringify({...initialSnapshot,siteShell:shell,tokens:data.tokens}).replace(/[<>&\u2028\u2029]/g,character=>'\\u'+character.charCodeAt(0).toString(16).padStart(4,'0'));
      if(new TextEncoder().encode(json).length<=2160000){
        initialTag='<script type="application/json" id="sanci-canonical-snapshot" data-route="'+escapeHtml(canonicalPath)+'">'+json+'</script>';
        hasInitialSnapshot=true;
        const intro=renderSanciInitialMarkup(initialSnapshot.content,shell,canonicalPath);
        const marker='<body data-sanci-shell="1" data-page-hydration="pending">';
        if(intro&&html.split(marker).length===2){
          // Send the readable markup before the potentially large inert data.
          // The module is still preloaded in head and runs only after parsing.
          html=html.replace(marker,()=>marker.slice(0,-1)+' data-sanci-document-intro="1">'+intro+initialTag);
          initialTag='';
        }
      }
    }
  }catch{/* Existing validated dynamic route remains available without the optional initial projection. */}
  // Start loading the same deferred module as soon as the validated snapshot
  // is parsed. Do not render-block: the terminal recovery screen must paint
  // even when a module fetch never finishes.
  if(hasInitialSnapshot){
    const modules=[...html.matchAll(/<script type="module" src="(\/assets\/page-renderer\.js\?[^"]+)"><\/script>/g)];
    if(modules.length===1)initialTag+='<link rel="modulepreload" href="'+modules[0][1]+'">';
  }
  html = html.replace("</head>", `${headTags}${initialTag}${showSignature ? '<link rel="stylesheet" href="/assets/sanci-signature.css?v=1">' : ""}</head>`);
  const headers = new Headers(asset.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  if (noIndex) headers.set("X-Robots-Tag", "noindex, nofollow");
  for(const field of ['Content-Length','Content-Encoding','ETag','Last-Modified','Age','Expires','Content-Range','Accept-Ranges'])headers.delete(field);
  const response=new Response(html,{status:asset.status,headers});
  return draft?withDraftPreviewHeaders(response):response;
}

async function publicPageWithStatus(request: Request, env: Env, status: number, siteId = getCanonicalSiteContext().siteId): Promise<Response> {
  const page = await publicPageHtml(request, env, null, true, undefined, siteId);
  const headers = new Headers(page.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(page.body, { status, headers });
}
