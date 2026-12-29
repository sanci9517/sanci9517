import {quoteCommandReady,readQuoteCommandEvidence} from "../../core/chatbot-quote-command-context";
import {assertPrivateTwitchBotAllowed,privateTwitchBotFence} from "../../core/twitch-managed-bot-private-fence.ts";
import {readManagedTwitchBotReadiness,verifyManagedTwitchBotReadiness} from "../../core/twitch-managed-bot.ts";
import {validateChatbotTimerRuntimeReferences,previewChatbotTimerSchedule} from "../../core/chatbot-timers";
import {rewardStatusStorageReady,rewardStatusTarget} from "../../core/chatbot-reward-status-context";
import {readChatbotHealth,readManagedChatbotHealth,readManagedChatbotHealthSnapshot} from "../../core/chatbot-health";
import {previewChatbotModerationScenario} from "../../core/chatbot-moderation-preview";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {getOwnedTwitchConnection} from "../../core/twitch-site-ownership";
import {ok,error,json} from "../../core/response";
import {compileDraft,emptyDraft,readWorkspace,saveDraft,simulateDraft,syntheticIdentity,readManagedConfigDiff,restoreManagedCommandsToDraft,validManagedRestoreSelection,validManagedPointsViewerId,managedPointsReadAvailable,readManagedPointsAccount,readManagedPointsLeaderboard,adjustManagedPointsAccount,readLegacyPointsBalance} from "../../core/chatbot-workspace";
import {createTwitchBotAuthorizationUrl,ensureValidTwitchBotConnection,createTwitchBotChatSubscription,readTwitchBotChatSubscription,deleteTwitchBotChatSubscription,revokeTwitchBotConnection,getTwitchBotModerationToken,TWITCH_BOT_MODERATION_SCOPES,TWITCH_BOT_OAUTH_CALLBACK_PATH,TWITCH_BOT_EVENTSUB_CALLBACK_PATH} from "../../core/twitch-chatbot-oauth";
import {verifyChatbotModeratorRole} from "../../core/chatbot-moderation-dispatch";
import {getCanonicalSiteContext} from "../../core/site-context";
import {resolveRequestSite,resolvedRequestSite} from "../../core/site-domain";
import {managedLifecycleActor,managedLifecycleReadAllowed,managedLifecycleRequestFence,type ManagedLifecycleActor} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantOAuthRedirectConfigured,managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {CHATBOT_PROVIDER_EVENT_CALLBACK_PATH,CHATBOT_PROVIDER_EVENT_TYPES,readChatbotProviderEvents,subscribeChatbotProviderEvent,reconcileChatbotProviderEvent,unsubscribeChatbotProviderEvent} from "../../core/chatbot-provider-events";
import {compileChatbotFlow} from "../../core/chatbot-flows";
import {broadcasterGrant,readSubscription} from "../../core/chatbot-runtime";
import {createChatbotOverlayToken,createChatbotOverlayEvent,chatbotOverlayDetailsStatement,readChatbotOverlaySettings,writeChatbotOverlaySettings,normalizeChatbotOverlaySettings,normalizeChatbotOverlayDetails,CHATBOT_OVERLAY_EVENT_KINDS,type ChatbotOverlayEventKind} from "../../core/chatbot-overlay";
import {chatbotTimerStateStatements} from "../../core/chatbot-timer-runtime";
import {readChatbotPointsHistory,adjustChatbotPoints} from "../../core/chatbot-loyalty";
import {listChatbotRewards,saveChatbotReward,reserveChatbotReward,resolveChatbotReward,listChatbotRedemptions,readChatbotRewardHistory,readChatbotLoyaltyLevel,type RewardDecision} from "../../core/chatbot-rewards";
import type {Env} from "../../types/env";
import {managedViewerRewardsReady} from "../../core/twitch-managed-bot-viewer-rewards-capability";
import {managedCommandRuntimeAvailability} from "../../core/twitch-managed-bot-command-activation";
import {decodeManagedCommandConfig} from "../../core/twitch-managed-bot-keyword-replies";
import {managedCostCommandsReady} from "../../core/twitch-managed-bot-cost-command-capability";
import {readManagedCommunityAuthoringTarget} from "../../core/twitch-managed-bot-community-authoring";
import {readManagedQueueMaintenance,mutateManagedQueueMaintenance} from "../../core/twitch-managed-bot-community-maintenance";
import {readManagedCommunityQueueLifecycle,mutateManagedCommunityQueueLifecycle} from "../../core/twitch-managed-bot-community-lifecycle";
import {managedCostHoldReviewReady,listManagedCostHolds,readManagedCostAvailability,resolveManagedCostHold,type ManagedCostHold} from "../../core/twitch-managed-bot-cost-hold-review";
const managedCostActions=["managed-cost-holds","managed-cost-availability","managed-cost-review"];
const managedCostReady=async(env:Env,siteId:string)=>managedPointsReadAvailable(env,siteId)&&await managedCostHoldReviewReady(env);
// Reason and reviewer identity are stored for audit, not exposed to the UI.
function publicCostHold(h:ManagedCostHold){
 return {receiptNonce:h.receiptNonce,userId:h.userId,commandId:h.commandId,cost:h.cost,state:h.state,createdAtMs:h.createdAtMs,updatedAtMs:h.updatedAtMs,...(h.decision?{decision:h.decision}:{})};
}
/** Read-only, redacted projection. A stored release is not proof of live chat
 * delivery or current provider grants; malformed storage is unknown, not off. */
async function readManagedPolicyStatus(env:Env,siteId:string){
 const runtimeReady=managedTenantRuntimeAllowed(env,siteId)&&managedCommandRuntimeAvailability(env)==="ready";
 const viewerReady=runtimeReady&&await managedViewerRewardsReady(env),costReady=runtimeReady&&await managedCostCommandsReady(env);
 const sampledAtMs=Date.now();
 const rewardStage=env.TWITCH_MANAGED_BOT_REWARD_STATUS_READY!=="enabled"?"gate_off":runtimeReady&&viewerReady&&await rewardStatusStorageReady(env,siteId)?"schema_ready":"dependencies_unready";
 const project=(releaseKnown:boolean,release:null|{activationVersion:number;draftRevision:number;paused:boolean;viewer:boolean;cost:boolean;loyalty:boolean;commands:string[];binding:"matched"|"unverified"})=>({
  managedViewerRewards:{ready:viewerReady,releaseKnown,storedActivation:release?{activationVersion:release.activationVersion,draftRevision:release.draftRevision,paused:release.paused,enabled:release.viewer}:null},
  managedCostCommands:{ready:costReady,releaseKnown,storedActivation:release?{activationVersion:release.activationVersion,draftRevision:release.draftRevision,paused:release.paused,enabled:release.cost}:null},
  managedRewardStatus:{source:"stored_managed_reward_status",liveProviderCheck:false,sampledAtMs,stage:rewardStage,releaseKnown,storedActivation:release?{activationVersion:release.activationVersion,draftRevision:release.draftRevision,paused:release.paused,viewerRewards:release.viewer,loyalty:release.loyalty,boundCommandIds:release.commands,binding:release.binding}:null}
 });
 const unknown=project(false,null);
 if(!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return unknown;
 try{
  const row=await env.DB.prepare(`SELECT activation_version AS activationVersion,draft_revision AS draftRevision,paused,
   compiled_commands_json AS json,channel_user_id AS channel,bot_user_id AS bot
   FROM twitch_managed_chatbot_command_activations WHERE site_id=? AND EXISTS(SELECT 1 FROM sites WHERE sites.id=twitch_managed_chatbot_command_activations.site_id AND status='active')`).bind(siteId).first<{activationVersion:number;draftRevision:number;paused:number;json:string;channel:string;bot:string}>();
  if(!row)return project(true,null);
  if(!Number.isSafeInteger(row.activationVersion)||row.activationVersion<1||!Number.isSafeInteger(row.draftRevision)||row.draftRevision<1||(row.paused!==0&&row.paused!==1)||typeof row.json!=="string"||row.json.length>65536)return unknown;
  const decoded=decodeManagedCommandConfig(JSON.parse(row.json));
  if(!decoded||decoded.config.siteId!==siteId||decoded.config.revision!==row.draftRevision||decoded.config.channelId!==row.channel||decoded.config.botUserId!==row.bot||!decoded.config.enabled)return unknown;
  const commands=decoded.config.commands.filter(c=>c.enabled&&rewardStatusTarget(c)).map(c=>c.id);
  if(commands.length>200||new Set(commands).size!==commands.length)return unknown;
  const health=rewardStage==="schema_ready"?await readManagedChatbotHealth(env,siteId,sampledAtMs):null;
  const binding=health&&["active_recorded","older_release_active"].includes(health.reason)&&health.release?.activationVersion===row.activationVersion&&health.release.activeRevision===row.draftRevision&&health.registration?.phase==="verified"&&row.paused===0?"matched":"unverified";
  return project(true,{activationVersion:row.activationVersion,draftRevision:row.draftRevision,paused:row.paused===1,viewer:decoded.viewerRewards,cost:decoded.costCommands,loyalty:decoded.loyalty?.enabled===true,commands,binding});
 }catch{return unknown;}
}
export async function readManagedViewerRewardsPolicy(env:Env,siteId:string){return (await readManagedPolicyStatus(env,siteId)).managedViewerRewards;}
export async function readChatbotBody(request:Request):Promise<Record<string,unknown>|null>{
 if(request.headers.get("origin")!==new URL(request.url).origin||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??"")||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!request.body)return null;
 const reader=request.body.getReader(),decoder=new TextDecoder();let size=0,body="";
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();return null;}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();const parsed=JSON.parse(body);return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed:null;}catch{return null;}
}
/** Strict bounded request bodies; never accept selecting a different site,
 * duplicate keys, provider identity override or arbitrary query payload. */
async function readBoundedManagedJson(request:Request,maxBytes:number){
 if(request.headers.get("Origin")!==new URL(request.url).origin||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??"")||!request.body||
  ![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(maxBytes);let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-size){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,size);size+=value.length;}
  return new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,size));
 }catch{return null;}finally{reader.releaseLock();}
}
async function readManagedRestoreBody(request:Request){
 const raw=await readBoundedManagedJson(request,384);
 if(raw===null)return null;
 const match=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"expectedDraftRevision"\s*:\s*([1-9]\d{0,9})\s*,\s*"expectedActivationVersion"\s*:\s*([1-9]\d{0,9})\s*,\s*"expectedReleaseDraftRevision"\s*:\s*([1-9]\d{0,9})\s*\}\s*$/u.exec(raw);
 if(!match)return null;
 const selection={confirm:true,expectedDraftRevision:Number(match[1]),expectedActivationVersion:Number(match[2]),expectedReleaseDraftRevision:Number(match[3])};
 return validManagedRestoreSelection(selection)?selection:null;
}
async function readManagedPointsBody(request:Request){
 const raw=await readBoundedManagedJson(request,128);
 const id=raw===null?null:/^\s*\{\s*"userId"\s*:\s*"([1-9]\d{0,31})"\s*\}\s*$/u.exec(raw)?.[1];
 return validManagedPointsViewerId(id)?id:null;
}
export async function adminChatbotRoute(request:Request,env:Env,siteId:string,action:string):Promise<Response>{
 const secondary=siteId!==getCanonicalSiteContext().siteId;
 // Only the managed, site-scoped surface is exposed to secondary tenants.
 // Reject legacy/private activation, credentials, overlays and private reward reservation
 // before loading their data, even if a future Worker caller misroutes them.
 if(secondary){
  const allowed=(action==="community-queue-lifecycle"||action==="community-queue-maintenance")?["GET","POST"].includes(request.method):["status","health","managed-config-diff","community-queue-targets","community-giveaway-targets"].includes(action)?request.method==="GET":["save","simulate","managed-bot-verify","restore-managed-commands","managed-points-read","points-adjust","points-leaderboard","reward-list","reward-save","reward-history","reward-resolve",...managedCostActions].includes(action)&&request.method==="POST";
  if(!allowed||!managedTenantRuntimeAllowed(env,siteId))return error("SITE_FEATURE_UNAVAILABLE",403);
  try{const site=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);if(site?.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);}catch{return error("SITE_ACCESS_UNAVAILABLE",503);}
  if(request.method==="POST"&&![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return error("INVALID_ORIGIN_OR_JSON",400);
 }
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return user;
 let proof:ManagedLifecycleActor|null=null;
 const stillAuthorized=async()=>proof!==null&&await managedLifecycleReadAllowed(env,siteId,proof);
 const protectedOk=async(data:unknown)=>await stillAuthorized()?ok(data):error("SITE_ACCESS_DENIED",403);
 try{
  proof=await managedLifecycleActor(request,env,siteId,user.id,true);
  if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
  if(managedCostActions.includes(action)){
   const url=new URL(request.url);
   if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/"+action||url.search||!await managedCostReady(env,siteId))return error("SITE_FEATURE_UNAVAILABLE",403);
   const site=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);if(site?.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);
   const raw=await readBoundedManagedJson(request,2048);
   if(raw===null)return error("INVALID_ORIGIN_OR_JSON",400);
   let body:Record<string,unknown>;try{body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body)||JSON.stringify(body)!==raw.trim())return error("INVALID_REQUEST",400);}catch{return error("INVALID_REQUEST",400);}
   const exact=(keys:string[])=>Object.keys(body).length===keys.length&&keys.every(k=>Object.hasOwn(body,k));
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   if(action==="managed-cost-holds"){
    if(!exact([]))return error("INVALID_REQUEST",400);
    const holds=await listManagedCostHolds(env,siteId,proof!,Date.now(),100);
    if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
    return holds===null?error("COST_HOLDS_UNAVAILABLE",503):await protectedOk({scope:"site-managed-virtual-cost-holds",sampledAtMs:Date.now(),holds:holds.map(publicCostHold)});
   }
   if(action==="managed-cost-availability"){
    if(!exact(["userId"])||!validManagedPointsViewerId(body.userId))return error("INVALID_VIEWER_OR_ORIGIN",400);
    const result=await readManagedCostAvailability(env,siteId,body.userId,proof!,Date.now());
    if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
    return result===null?error("COST_HOLDS_UNAVAILABLE",503):await protectedOk({scope:"site-managed-virtual-cost-holds",sampledAtMs:Date.now(),userId:body.userId,...result});
   }
   if(!exact(["receiptNonce","expectedUpdatedAtMs","decision","reason","confirm"])||body.confirm!==true||typeof body.receiptNonce!=="string"||! /^[0-9a-f]{64}$/.test(body.receiptNonce)||typeof body.expectedUpdatedAtMs!=="number"||!Number.isSafeInteger(body.expectedUpdatedAtMs)||body.expectedUpdatedAtMs<0||body.decision!=="confirmed_sent"&&body.decision!=="confirmed_not_sent"||typeof body.reason!=="string"||!body.reason.trim()||body.reason.length>320||[...body.reason.normalize("NFC").trim()].length>160||/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(body.reason))return error("INVALID_COST_REVIEW",400);
   const result=await resolveManagedCostHold(env,siteId,proof!,{receiptNonce:body.receiptNonce,expectedUpdatedAtMs:body.expectedUpdatedAtMs,decision:body.decision,reason:body.reason},Date.now());
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return result.ok?await protectedOk({scope:"site-managed-virtual-cost-holds",code:result.code,hold:publicCostHold(result.hold)}):error("COST_REVIEW_"+result.code.toUpperCase(),result.code==="invalid"?400:result.code==="not_ready"?403:409);
  }
  if(action==="managed-points-read"){
   const url=new URL(request.url);
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/managed-points-read"||url.search||!managedPointsReadAvailable(env,siteId))return error("SITE_FEATURE_UNAVAILABLE",403);
   if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
   const site=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);if(site?.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);
   const id=await readManagedPointsBody(request);if(!id)return error("INVALID_VIEWER_OR_ORIGIN",400);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return await protectedOk(await readManagedPointsAccount(env,siteId,id,proof!));
  }

  if((action==="points-adjust"||action==="points-leaderboard")&&(secondary||managedPointsReadAvailable(env,siteId))){
   const url=new URL(request.url);
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/"+action||url.search||!managedPointsReadAvailable(env,siteId))return error("SITE_FEATURE_UNAVAILABLE",403);
   if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
   const site=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);if(site?.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);
   const raw=await readBoundedManagedJson(request,2048);
   if(raw===null)return error("INVALID_ORIGIN_OR_JSON",400);
   if(action==="points-leaderboard"){
    if(/^\s*\{\s*\}\s*$/u.test(raw))return await protectedOk(await readManagedPointsLeaderboard(env,siteId,proof!));
    const page=/^\s*\{\s*"afterBalance"\s*:\s*([1-9]\d{0,6})\s*,\s*"afterUserId"\s*:\s*"([1-9]\d{0,31})"\s*\}\s*$/u.exec(raw);
    if(!page||Number(page[1])>1000000)return error("INVALID_REQUEST",400);
    return await protectedOk(await readManagedPointsLeaderboard(env,siteId,proof!,false,{balance:Number(page[1]),userId:page[2]}));
   }
   // Match the exact existing first-site client contract. Disallow duplicate
   // fields, caller-owned actor/site, noninteger deltas and unconfirmed writes.
   const match=/^\s*\{\s*"userId"\s*:\s*"([1-9]\d{0,31})"\s*,\s*"delta"\s*:\s*(-?[1-9]\d{0,6})\s*,\s*"reason"\s*:\s*("(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*")\s*,\s*"sourceId"\s*:\s*"([A-Za-z0-9][A-Za-z0-9_.:-]{0,127})"\s*,\s*"confirm"\s*:\s*true\s*\}\s*$/u.exec(raw);
   if(!match)return error("INVALID_ADJUSTMENT",400);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   const result=await adjustManagedPointsAccount(env,siteId,proof!,{userId:match[1],delta:Number(match[2]),reason:JSON.parse(match[3]),sourceId:match[4]});
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return result.status==="blocked"?error(result.reason,result.reason==="INVALID_INPUT"?400:409):await protectedOk(result);
  }
  // The canonical virtual reward catalog belongs to the site, not to the
  // private bot transport. Legacy reservation remains private-mode only;
  // no new managed debit is possible until its atomic lifecycle is staged.
  const rewardActions=["reward-list","reward-history","reward-save","reward-resolve","reward-reserve"];
  if(rewardActions.includes(action)){
   const managed=managedPointsReadAvailable(env,siteId),url=new URL(request.url);
   if(secondary&&!managed||secondary&&action==="reward-reserve")return error("SITE_FEATURE_UNAVAILABLE",403);
   if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/"+action||url.search)return error("INVALID_REQUEST",400);
   const raw=await readBoundedManagedJson(request,8192);
   if(raw===null)return error("INVALID_ORIGIN_OR_JSON",400);
   let body:Record<string,unknown>;
   try{
    body=JSON.parse(raw);
    // Flat primitive object: exact JSON.stringify representation avoids
    // accepting duplicate keys, nested payloads, actor/site overrides.
    if(!body||typeof body!=="object"||Array.isArray(body)||JSON.stringify(body)!==raw.trim())return error("INVALID_REQUEST",400);
   }catch{return error("INVALID_REQUEST",400);}
   const fields:Record<string,string[]>={"reward-list":[],"reward-history":["redemptionId"],"reward-save":["rewardId","expectedRevision","title","description","cost","enabled","stock","cooldownSeconds","startsAtMs","endsAtMs","confirm"],"reward-reserve":["rewardId","expectedRewardRevision","userId","redemptionId","confirm"],"reward-resolve":["redemptionId","expectedStatus","decision","reason","confirm"]};
   const expected=fields[action],keys=Object.keys(body);
   if(keys.length!==expected.length||keys.some(k=>!expected.includes(k)))return error("INVALID_REQUEST",400);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   const nowMs=Date.now(),actorId=user.id,auth=managedLifecycleRequestFence(env,siteId,proof!,nowMs),f={sql:auth.sql,args:auth.values};
   if(action==="reward-list"){
    const [catalog,redemptions]=await Promise.all([listChatbotRewards(env.DB,{siteId},f),listChatbotRedemptions(env.DB,{siteId},{limit:50},f)]);
    if(!catalog||!redemptions)return error("REWARD_LIST_UNAVAILABLE",503);
    let reservationAvailable=false;
    if(!secondary){try{await assertPrivateTwitchBotAllowed(env,siteId);reservationAvailable=true;}catch{/* managed or unavailable: fail closed */}}
    return await protectedOk({catalog,redemptions,pointsKind:"sanci_virtual",reservationAvailable,sampledAtMs:nowMs});
   }
   if(action==="reward-history"){
    if(typeof body.redemptionId!=="string")return error("INVALID_REDEMPTION",400);
    const history=await readChatbotRewardHistory(env.DB,{siteId},body.redemptionId,f);
    return history?await protectedOk({history,sampledAtMs:nowMs}):error("INVALID_REDEMPTION",400);
   }
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   if(action==="reward-reserve"){
    // Historical private bot support remains, but a managed grant never
    // authorizes this legacy debit. Check current private mode atomically.
    try{await assertPrivateTwitchBotAllowed(env,siteId);}catch{return error("SITE_FEATURE_UNAVAILABLE",403);}
    const privateFence=privateTwitchBotFence(env,siteId);
    if(privateFence.predicate){f.sql+=" AND ("+privateFence.predicate+")";f.args.push(...privateFence.bindings);}
   }
   const result=action==="reward-save"?await saveChatbotReward(env.DB,{siteId},{rewardId:body.rewardId as string,expectedRevision:body.expectedRevision as number,title:body.title as string,description:body.description as string,cost:body.cost as number,enabled:body.enabled as boolean,stock:body.stock as number|null,cooldownSeconds:body.cooldownSeconds as number,startsAtMs:body.startsAtMs as number|null,endsAtMs:body.endsAtMs as number|null,actorId,nowMs},f):action==="reward-reserve"?await reserveChatbotReward(env.DB,{siteId,platform:"twitch",userId:body.userId as string},{rewardId:body.rewardId as string,expectedRewardRevision:body.expectedRewardRevision as number,redemptionId:body.redemptionId as string,actorId,nowMs},f):await resolveChatbotReward(env.DB,{siteId},{redemptionId:body.redemptionId as string,expectedStatus:body.expectedStatus as "reserved"|"review_required",decision:body.decision as RewardDecision,reason:body.reason as string,actorId,nowMs},f);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return result.status==="blocked"?error(result.reason,result.reason.startsWith("INVALID_")?400:409):await protectedOk(result);
  }
  if(action==="managed-config-diff"||action==="restore-managed-commands"){
   const url=new URL(request.url),compare=action==="managed-config-diff";
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/"+action||url.search||!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return error("SITE_FEATURE_UNAVAILABLE",403);
   if(request.method!==(compare?"GET":"POST"))return error("METHOD_NOT_ALLOWED",405);
   if(compare)return await protectedOk(await readManagedConfigDiff(env,siteId,proof!));
   const selection=await readManagedRestoreBody(request);
   if(!selection)return error("INVALID_REVISION_OR_CONFIRM",400);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return await protectedOk(await restoreManagedCommandsToDraft(env,siteId,selection,proof!));
  }
  if(action==="community-queue-targets"||action==="community-giveaway-targets"){
   const url=new URL(request.url);
   if(request.method!=="GET")return error("METHOD_NOT_ALLOWED",405);
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/"+action||url.search||!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return error("SITE_FEATURE_UNAVAILABLE",403);
   const site=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);
   if(site?.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);
   return await protectedOk(await readManagedCommunityAuthoringTarget(env,siteId,proof!,Date.now(),action==="community-giveaway-targets"?"giveaway":"game"));
  }
  if(action==="community-queue-maintenance"){
   const url=new URL(request.url);
   if(!["GET","POST"].includes(request.method))return error("METHOD_NOT_ALLOWED",405);
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/community-queue-maintenance"||url.search||!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return error("SITE_FEATURE_UNAVAILABLE",403);
   const site=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);
   if(site?.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);
   if(request.method==="GET")return await protectedOk(await readManagedQueueMaintenance(env,siteId,proof!));
   const raw=await readBoundedManagedJson(request,2048);
   if(raw===null)return error("INVALID_ORIGIN_OR_JSON",400);
   let body:unknown;try{body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body)||JSON.stringify(body)!==raw.trim())return error("INVALID_REQUEST",400);}catch{return error("INVALID_REQUEST",400);}
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   const result=await mutateManagedQueueMaintenance(env,siteId,proof!,body);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return result.ok?await protectedOk({action:result.action,removedCount:result.removedCount}):error(result.code,result.code==="INVALID_QUEUE_MAINTENANCE"?400:result.code==="QUEUE_MAINTENANCE_UNAVAILABLE"?503:409);
  }
  if(action==="community-queue-lifecycle"){
   const url=new URL(request.url);
   if(!["GET","POST"].includes(request.method))return error("METHOD_NOT_ALLOWED",405);
   if(url.protocol!=="https:"||url.pathname!=="/api/admin/chatbot/community-queue-lifecycle"||url.search||!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return error("SITE_FEATURE_UNAVAILABLE",403);
   const site=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);
   if(site?.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);
   if(request.method==="GET")return await protectedOk(await readManagedCommunityQueueLifecycle(env,siteId,proof!));
   const raw=await readBoundedManagedJson(request,2048);
   if(raw===null)return error("INVALID_ORIGIN_OR_JSON",400);
   let body:unknown;try{body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body)||JSON.stringify(body)!==raw.trim())return error("INVALID_REQUEST",400);}catch{return error("INVALID_REQUEST",400);}
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   const result=await mutateManagedCommunityQueueLifecycle(env,siteId,proof!,body);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return result.ok?await protectedOk({action:result.action}):error(result.code,result.code==="INVALID_COMMUNITY_LIFECYCLE"?400:result.code==="COMMUNITY_STORAGE_UNAVAILABLE"?503:409);
  }
  if(action==="health"&&request.method==="GET")return await protectedOk(await (secondary?readManagedChatbotHealthSnapshot(env,siteId):readChatbotHealth(env,siteId)));
  if(action==="managed-bot-verify"){
   if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
   const body=await readChatbotBody(request);if(!body)return error("INVALID_ORIGIN_OR_JSON",400);
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return await protectedOk(await verifyManagedTwitchBotReadiness(env,siteId));
  }
  const row=await readWorkspace(env,siteId);
  if(action==="status"&&request.method==="GET"){
   const broadcaster=await getOwnedTwitchConnection(env,siteId,user.id);
   if(secondary){
    const connection=await env.DB.prepare("SELECT scopes_json FROM site_twitch_connections WHERE site_id=? AND id=?").bind(siteId,broadcaster?.id??"").first<{scopes_json:string}>();
    const scopes:unknown=connection?JSON.parse(connection.scopes_json):[];
    const known=Array.isArray(scopes)&&scopes.every(x=>typeof x==="string");
    const narrow=known&&scopes.every(x=>["channel:bot","channel:manage:moderators"].includes(x));
    return await protectedOk({managedBot:await readManagedTwitchBotReadiness(env,siteId),draftRevision:row?.draft_revision??0,draft:row?JSON.parse(row.draft_json):emptyDraft,
     broadcaster:broadcaster?{id:broadcaster.broadcasterId,login:broadcaster.broadcasterLogin,status:broadcaster.status}:null,
     tenantOAuthRedirectConfigured:managedTenantOAuthRedirectConfigured(env,request),tenantOAuthRedirect:new URL("/api/integrations/twitch/callback",request.url).toString(),
     managedPointsReadAvailable:managedPointsReadAvailable(env,siteId),managedCostHoldReviewReady:await managedCostReady(env,siteId),...await readManagedPolicyStatus(env,siteId),tenantOAuthScopeExpansionSupported:!connection||narrow,channelBotScopeRecorded:known&&scopes.includes("channel:bot"),moderatorScopeRecorded:known&&scopes.includes("channel:manage:moderators")});
   }
   const bot=await env.DB.prepare("SELECT bot_user_id,bot_login,channel_id,status,last_validated_at,scopes_json FROM bot_connections WHERE site_id=?").bind(siteId).first<{bot_user_id:string;bot_login:string;channel_id:string;status:string;last_validated_at:string|null;scopes_json:string}>();
   const botScopes:unknown=JSON.parse(bot?.scopes_json??"[]");
   const moderationScopes=TWITCH_BOT_MODERATION_SCOPES.filter(scope=>Array.isArray(botScopes)&&botScopes.includes(scope));
   const safeBot=bot?{bot_user_id:bot.bot_user_id,bot_login:bot.bot_login,channel_id:bot.channel_id,status:bot.status,last_validated_at:bot.last_validated_at}:null;
   const subscription=await env.DB.prepare("SELECT status,updated_at FROM chatbot_subscriptions WHERE site_id=?").bind(siteId).first();
   let privateModeBlocked=false;
   try{await assertPrivateTwitchBotAllowed(env,siteId);}catch(err){if(err instanceof Error&&err.message==="TWITCH_BOT_MANAGED_BINDING_EXISTS")privateModeBlocked=true;else throw err;}
   const connectionAvailable=!privateModeBlocked&&Boolean(env.TWITCH_CLIENT_ID&&env.TWITCH_CLIENT_SECRET&&env.TWITCH_TOKEN_ENCRYPTION_KEY&&(env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET));
   const inboxConfigured=new TextEncoder().encode(env.TWITCH_TOKEN_ENCRYPTION_KEY??"").length>=32;
   const overlay=await env.DB.prepare("SELECT enabled,expires_at_ms,revoked_at_ms FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main'").bind(siteId).first();
   const timerStates=await env.DB.prepare("SELECT s.timer_id,s.revision,s.next_due_at,s.last_processed_at,s.last_success_at,s.priority,(SELECT r.reason FROM chatbot_timer_runs r WHERE r.site_id=s.site_id AND r.timer_id=s.timer_id AND r.revision=s.revision ORDER BY r.created_at DESC LIMIT 1) AS last_reason FROM chatbot_timer_state s WHERE s.site_id=? ORDER BY s.timer_id").bind(siteId).all();
   const metrics=await env.DB.prepare("SELECT status,count(*) AS count FROM chatbot_outbox WHERE site_id=? AND created_at>=? GROUP BY status").bind(siteId,Date.now()-86400000).all();
   const moderationMetrics=await env.DB.prepare("SELECT status,count(*) AS count FROM chatbot_moderation_events WHERE site_id=? AND received_at>=? GROUP BY status").bind(siteId,Date.now()-86400000).all();
   return await protectedOk({managedBot:await readManagedTwitchBotReadiness(env,siteId),managedPointsReadAvailable:managedPointsReadAvailable(env,siteId),managedCostHoldReviewReady:await managedCostReady(env,siteId),...await readManagedPolicyStatus(env,siteId),overlay,timerStates:timerStates.results,metrics:metrics.results,moderationMetrics:moderationMetrics.results,moderationScopes,privateModeBlocked,providerEventsAvailable:siteId===getCanonicalSiteContext().siteId,connectionAvailable,inboxConfigured,activationAvailable:Boolean(broadcaster?.status==="connected"&&broadcaster.broadcasterId===bot?.channel_id&&connectionAvailable&&inboxConfigured&&bot?.status==="connected"&&subscription?.status==="enabled"&&row?.draft_revision),oauthRedirect:new URL(TWITCH_BOT_OAUTH_CALLBACK_PATH,request.url).toString(),draftRevision:row?.draft_revision??0,activeRevision:row?.active_revision??null,paused:row?.paused!==0,draft:row?JSON.parse(row.draft_json):emptyDraft,broadcaster:broadcaster?{id:broadcaster.broadcasterId,login:broadcaster.broadcasterLogin,status:broadcaster.status}:null,bot:safeBot,subscription,capabilities:{commands:"live-after-activation",timers:"live-text",moderation:"opt-in-verified-moderator",flows:"chat-command-keyword-provider-events-text-overlay",loyalty:"virtual-ledger",overlay:"read-only-alerts",viewerRewards:"opt-in-virtual"}});
  }
  if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
  const body=await readChatbotBody(request);if(!body)return error("INVALID_ORIGIN_OR_JSON",400);
  if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
  if(action==="pause"){
   await env.DB.batch([env.DB.prepare("UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=?").bind(Date.now(),siteId),env.DB.prepare("UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE site_id=? AND status='active'").bind(siteId),env.DB.prepare("UPDATE chatbot_chat_inbox SET state='cancelled',lease_token=NULL,lease_until_ms=NULL,sealed_text=NULL,sealed_iv=NULL,finalized_at_ms=? WHERE site_id=? AND state IN ('queued','leased')").bind(Date.now(),siteId)]);return await protectedOk({paused:true});
  }
  if(action==="points-read"||action==="points-adjust"||action==="points-leaderboard"){
   if(action==="points-leaderboard"){const result=await readManagedPointsLeaderboard(env,siteId,proof!,true);return await protectedOk({entries:result.entries,pointsKind:"sanci_virtual",hasMore:result.hasMore});}
   if(typeof body.userId!=="string"||!/^\d{1,32}$/.test(body.userId))return error("INVALID_USER_ID",400);
   const account={siteId,platform:"twitch" as const,userId:body.userId};
   if(action==="points-read")return await protectedOk({...await readLegacyPointsBalance(env,siteId,body.userId,proof!),history:await readChatbotPointsHistory(env.DB,account,{limit:30}),level:await readChatbotLoyaltyLevel(env.DB,account),pointsKind:"sanci_virtual"});
   if(body.confirm!==true||typeof body.delta!=="number"||typeof body.reason!=="string"||typeof body.sourceId!=="string")return error("INVALID_ADJUSTMENT",400);
   const at=Date.now(),fence=managedLifecycleRequestFence(env,siteId,proof!,at);
   const result=await adjustChatbotPoints(env.DB,account,{sourceId:body.sourceId,delta:body.delta,actorId:user.id,reason:body.reason,nowMs:at},{sql:fence.sql,args:fence.values});
   if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
   return result.status==="blocked"?error(result.reason,409):await protectedOk(result);
  }
  if(action==="overlay-settings"){
   return await protectedOk({settings:await readChatbotOverlaySettings(env.DB,siteId,"main")});
  }
  if(action==="overlay-settings-save"){
   if(body.confirm!==true||!normalizeChatbotOverlaySettings(body.settings))return error("INVALID_OVERLAY_SETTINGS",400);
   const token=await env.DB.prepare("SELECT 1 FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main' AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?").bind(siteId,Date.now()).first();
   if(!token)return error("OVERLAY_DISABLED",409);
   return await protectedOk({settings:await writeChatbotOverlaySettings(env.DB,siteId,"main",body.settings)});
  }
  if(action==="overlay-create"){
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   const grant=await createChatbotOverlayToken();
   // Only one overlay per site; rotate immediately and return the new token once.
   await env.DB.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?) ON CONFLICT(site_id,overlay_id) DO UPDATE SET token_hash=excluded.token_hash,enabled=1,expires_at_ms=excluded.expires_at_ms,revoked_at_ms=NULL,rate_window_start_ms=0,rate_count=0").bind(siteId,grant.tokenHash,grant.expiresAtMs).run();
   return await protectedOk({url:new URL("/overlay/chatbot#"+grant.token,request.url).toString(),expiresAtMs:grant.expiresAtMs});
  }
  if(action==="overlay-revoke"){
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   await env.DB.prepare("UPDATE chatbot_overlay_tokens SET enabled=0,revoked_at_ms=? WHERE site_id=? AND overlay_id='main'").bind(Date.now(),siteId).run();
   return await protectedOk({revoked:true});
  }
  if(action==="overlay-test"){
   const kind=body.kind??"custom";
   if(typeof kind!=="string"||!(CHATBOT_OVERLAY_EVENT_KINDS as readonly string[]).includes(kind)||((body.text!==undefined||body.amount!==undefined||kind!=="custom")&&body.confirm!==true))return error("INVALID_OVERLAY_EVENT",400);
   if(body.text!==undefined&&typeof body.text!=="string"||body.amount!==undefined&&typeof body.amount!=="number")return error("INVALID_OVERLAY_EVENT",400);
   const event=createChatbotOverlayEvent(kind as ChatbotOverlayEventKind,Date.now(),undefined,body.text!==undefined||body.amount!==undefined?{...(typeof body.text==="string"?{text:body.text}:{}),...(typeof body.amount==="number"?{amount:body.amount}:{})}:undefined);
   if(!event)return error("INVALID_OVERLAY_EVENT",400);
   const insert=env.DB.prepare("INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms) SELECT ?,'main',?,?,?,? WHERE EXISTS(SELECT 1 FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main' AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?) AND (SELECT count(*) FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND occurred_at_ms>?)<10").bind(siteId,event.id,event.kind,event.occurredAtMs,event.expiresAtMs,siteId,event.occurredAtMs,siteId,event.occurredAtMs-60000);
   const detail=chatbotOverlayDetailsStatement(env.DB,siteId,"main",event);
   const result=await env.DB.batch([insert,...(detail?[detail]:[])]);
   return result[0].meta.changes===1&&(!detail||result[1].meta.changes===1)?await protectedOk({test:true}):error("OVERLAY_DISABLED_OR_RATE_LIMIT",409);
  }
  if(action==="provider-events-list"||action==="provider-events-subscribe"||action==="provider-events-reconcile"||action==="provider-events-unsubscribe"){
   if(siteId!==getCanonicalSiteContext().siteId)return error("CHATBOT_PROVIDER_EVENT_SITE_NOT_SUPPORTED",403);
   if(action==="provider-events-list")return await protectedOk({events:await readChatbotProviderEvents(env,siteId)});
   if(body.confirm!==true||typeof body.type!=="string")return error("CONFIRM_REQUIRED",400);
   const owner=await getOwnedTwitchConnection(env,siteId,user.id);if(!owner)return error("CHATBOT_CHANNEL_GRANT_REQUIRED",409);
   const callback=new URL(CHATBOT_PROVIDER_EVENT_CALLBACK_PATH,request.url).toString();
   const fn=action==="provider-events-subscribe"?subscribeChatbotProviderEvent:action==="provider-events-reconcile"?reconcileChatbotProviderEvent:unsubscribeChatbotProviderEvent;
   return await protectedOk(await fn(env,siteId,body.type,callback,owner.id));
  }
  if(action==="connect"||action==="connect-moderation"){
   await assertPrivateTwitchBotAllowed(env,siteId);
   if(action==="connect-moderation"&&body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   const owner=await getOwnedTwitchConnection(env,siteId,user.id);
   const existingBot=await env.DB.prepare("SELECT status FROM bot_connections WHERE site_id=?").bind(siteId).first<{status:string}>();
   if(!owner||owner.status!=="connected"||await readSubscription(env,siteId)||(existingBot&&!['revoked','reauthorization_required'].includes(existingBot.status)))return error("CHATBOT_CONNECTION_NOT_READY",409);
   const authorizationUrl=await createTwitchBotAuthorizationUrl({env,siteId,userId:user.id,redirectUri:new URL(TWITCH_BOT_OAUTH_CALLBACK_PATH,request.url).toString(),moderation:action==="connect-moderation"});
   return await protectedOk({authorizationUrl});
  }
  if(action==="subscribe"){
   await assertPrivateTwitchBotAllowed(env,siteId);
   const fence=privateTwitchBotFence(env,siteId);
   const bot=await ensureValidTwitchBotConnection(env,siteId);
   const owner=await getOwnedTwitchConnection(env,siteId,user.id);
   const secret=env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET;
   if(!owner||owner.status!=="connected"||owner.broadcasterId!==bot.channelId||!secret)return error("CHATBOT_CONNECTION_NOT_READY",409);
   await broadcasterGrant(env,siteId,bot.channelId,bot.botUserId);
   const callback=new URL(TWITCH_BOT_EVENTSUB_CALLBACK_PATH,request.url).toString();
   const existing=await readSubscription(env,siteId);
   if(existing)return error("CHATBOT_SUBSCRIPTION_EXISTS",409,"Ellenőrizd vagy válaszd le a meglévő EventSub kapcsolatot.");
   const inserted=await env.DB.prepare("INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) "+(fence.predicate?"SELECT ?,?,?,?,'registering',? WHERE "+fence.predicate+" ":"VALUES(?,?,?,?,'registering',?) ")+"ON CONFLICT DO NOTHING").bind(siteId,bot.channelId,bot.botUserId,callback,Date.now(),...fence.bindings).run();
   if(inserted.meta.changes!==1){await assertPrivateTwitchBotAllowed(env,siteId);return error("CHATBOT_SUBSCRIPTION_EXISTS",409);}
   const sub=await createTwitchBotChatSubscription({env,broadcasterId:bot.channelId,botUserId:bot.botUserId,callback,secret});
   const saved=await env.DB.prepare("UPDATE chatbot_subscriptions SET subscription_id=?,status=CASE WHEN status='enabled' THEN 'enabled' ELSE ? END,updated_at=? WHERE site_id=? AND broadcaster_id=? AND bot_id=? AND callback=? AND (subscription_id IS NULL OR subscription_id=?) AND status IN ('registering','enabled')").bind(sub.id,sub.status,Date.now(),siteId,bot.channelId,bot.botUserId,callback,sub.id).run();
   if(saved.meta.changes!==1)return error("CHATBOT_SUBSCRIPTION_CONFLICT",409);
   return await protectedOk({status:sub.status});
  }
  if(action==="disconnect"){
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   if(siteId===getCanonicalSiteContext().siteId&&(await readChatbotProviderEvents(env,siteId)).some(e=>e.status!=="not_subscribed"))return error("CHATBOT_PROVIDER_EVENT_UNSUBSCRIBE_FIRST",409,"Először válaszd le az eseménykapcsolatokat; bizonytalan kapcsolat esetén ellenőrizd az állapotot.");
   await env.DB.batch([env.DB.prepare("UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=?").bind(Date.now(),siteId),env.DB.prepare("UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE site_id=? AND status='active'").bind(siteId),env.DB.prepare("UPDATE chatbot_chat_inbox SET state='cancelled',lease_token=NULL,lease_until_ms=NULL,sealed_text=NULL,sealed_iv=NULL,finalized_at_ms=? WHERE site_id=? AND state IN ('queued','leased')").bind(Date.now(),siteId)]);
   const sub=await readSubscription(env,siteId);
   if(sub){
    if(!sub.subscription_id)return error("CHATBOT_SUBSCRIPTION_UNCERTAIN",409,"A Twitch EventSub állapotát ellenőrizni kell; az automatika szünetel.");
    await deleteTwitchBotChatSubscription({env,subscriptionId:sub.subscription_id,broadcasterId:sub.broadcaster_id,botUserId:sub.bot_id,callback:sub.callback});
    await env.DB.prepare("DELETE FROM chatbot_subscriptions WHERE site_id=? AND subscription_id=?").bind(siteId,sub.subscription_id).run();
   }
   await revokeTwitchBotConnection(env,siteId);
   return await protectedOk({paused:true,disconnected:true});
  }
  if(action==="activate"){
   await assertPrivateTwitchBotAllowed(env,siteId);
   const fence=privateTwitchBotFence(env,siteId);
   if(!env.TWITCH_TOKEN_ENCRYPTION_KEY||new TextEncoder().encode(env.TWITCH_TOKEN_ENCRYPTION_KEY).length<32)return error("CHATBOT_INBOX_ENCRYPTION_KEY_REQUIRED",409);
   if(body.confirm!==true||!row||body.revision!==row.draft_revision)return error("REVISION_OR_CONFIRM_REQUIRED",409);
   const sub=await readSubscription(env,siteId),bot=await ensureValidTwitchBotConnection(env,siteId,true);
   if(!sub?.subscription_id||sub.status!=="enabled"||sub.bot_id!==bot.botUserId||sub.broadcaster_id!==bot.channelId)return error("CHATBOT_SUBSCRIPTION_NOT_READY",409);
   const compiled=compileDraft(JSON.parse(row.draft_json),{siteId,channelId:bot.channelId,botUserId:bot.botUserId},row.draft_revision);
   if(!compiled.ok)return json(compiled,400);
   if(compiled.commands.commands.some(c=>c.enabled&&c.pointDropStatusDisclosure))return error("CHATBOT_POINT_DROP_STATUS_MANAGED_ONLY",409,"A ponteső állapotparancs kizárólag a központi botban használható.");
   for(const c of compiled.commands.commands){if(c.enabled&&c.quoteBinding&&(!quoteCommandReady(env,siteId,"private")||!await readQuoteCommandEvidence(env,siteId,c,"private")))return error("CHATBOT_QUOTE_PRIVATE_NOT_READY",409,"A saját bot idézetparancsa vagy a kijelölt verziók nem érhetők el.");}
   if(compiled.moderation.mode==="enforce"&&compiled.moderation.rules.some(r=>r.enabled)){
    if(body.confirmModeration!==true||!env.TWITCH_CLIENT_ID)return error("CHATBOT_MODERATION_CONFIRM_REQUIRED",409,"Az automatikus moderációhoz külön megerősítés kell.");
    const actions=compiled.moderation.rules.filter(r=>r.enabled).flatMap(r=>[r.action,...r.steps.map(s=>s.action)]);
    if(actions.some(a=>a.kind==="ban"||a.kind==="timeout"&&a.durationSeconds>600))return error("CHATBOT_MODERATION_UNSUPPORTED_ACTION",409,"Automatikus kitiltás és 10 percnél hosszabb timeout csak kézi felülvizsgálatként kezelhető.");
    const needed=actions.map(a=>a.kind==="warn"?"moderator:manage:warnings":a.kind==="delete"?"moderator:manage:chat_messages":"moderator:manage:banned_users");
    const grant=await getTwitchBotModerationToken(env,siteId,"user:read:moderated_channels");
    if(grant.connection.id!==bot.id||needed.some(scope=>!grant.connection.scopes.includes(scope)))return error("CHATBOT_MODERATION_SCOPE_REQUIRED",409);
    if(await verifyChatbotModeratorRole({clientId:env.TWITCH_CLIENT_ID,accessToken:grant.accessToken,botId:bot.botUserId,channelId:bot.channelId})!=="verified")return error("CHATBOT_MODERATION_ROLE_REQUIRED",409);
   }
   if(compiled.commands.commands.some(c=>c.enabled&&((c.pointsCost>0&&!compiled.draft.loyalty.enabled)||c.actionRef||!c.template||c.replyMode==="none")))return error("CHATBOT_COMMAND_FEATURE_NOT_ACTIVE",409,"Az éles futtató csak szöveges parancsokat támogat; pontköltséghez engedélyezd a saját hűségpontokat.");
   const timerValidation=validateChatbotTimerRuntimeReferences(compiled.draft.timers,compiled.commands);
   if(!timerValidation.ok)return error("CHATBOT_TIMER_UNSUPPORTED_ACTION",409,"Időzítő: "+timerValidation.timerId+" · "+timerValidation.reason);
   const flowIds=compiled.draft.flows.map(f=>(f as {id?:string}).id);
   if(new Set(flowIds).size!==flowIds.length)return error("CHATBOT_FLOW_DUPLICATE_ID",409);
   const activeFlows=compiled.draft.flows.map(f=>compileChatbotFlow({...f as object,siteId,channelId:bot.channelId,platform:"twitch",revision:row.draft_revision})).flatMap(f=>f.ok&&f.config.enabled?[f.config]:[]);
   const eventTypes=new Set<string>(CHATBOT_PROVIDER_EVENT_TYPES);
   const providerFlows=activeFlows.filter(f=>eventTypes.has(f.trigger.kind));
   if(activeFlows.some(f=>!(f.trigger.kind==="chat.command"||f.trigger.kind==="chat.keyword"||eventTypes.has(f.trigger.kind))||f.nodes.some(n=>n.kind==="action"&&!(n.action.kind==="chat.reply"||n.action.kind==="overlay.emit"&&n.action.overlayId==="main"&&(n.action.text?.length??0)<=120&&(!n.action.text||normalizeChatbotOverlayDetails({text:n.action.text.replace(/\{\{event\.(?:viewer_count|amount|level)\}\}/g,"0")}))))))return error("CHATBOT_FLOW_UNSUPPORTED_ACTION",409,"Csak a támogatott eseményekből indított chatválasz és fő overlay aktiválható; egyéb gráf maradjon piszkozatban.");
   if(activeFlows.some(f=>f.trigger.kind==="chat.command"&&!compiled.commands.commands.some(c=>c.id===f.trigger.reference&&c.enabled))||activeFlows.some(f=>f.nodes.some(n=>n.kind==="condition"&&["message.text","args.text"].includes(n.variable)||n.kind==="action"&&"text" in n.action&&/\{\{(?:message\.text|args\.text)\}\}/.test(n.action.text??""))))return error("CHATBOT_FLOW_UNSUPPORTED_VARIABLE",409,"Éles gráf csak engedélyezett parancshoz kapcsolható, nyers chat nem tárolható.");
   if(providerFlows.length){
    if(siteId!==getCanonicalSiteContext().siteId)return error("CHATBOT_PROVIDER_EVENT_SITE_NOT_SUPPORTED",403);
    const subscriptions=await readChatbotProviderEvents(env,siteId);
    if(providerFlows.some(f=>!subscriptions.some(s=>s.type===f.trigger.kind&&s.status==="enabled"&&s.scopeAvailable))||[...eventTypes].some(kind=>providerFlows.filter(f=>f.trigger.kind===kind).length>4))return error("CHATBOT_PROVIDER_EVENT_NOT_READY",409,"Az eseménykapcsolatnak aktívnak kell lennie; eseménytípusonként legfeljebb 4 engedélyezett gráf.");
   }
   if(activeFlows.filter(f=>f.trigger.kind==="chat.command").some(f=>activeFlows.filter(g=>g.trigger.kind==="chat.command"&&g.trigger.reference===f.trigger.reference).length>2))return error("CHATBOT_FLOW_TOO_MANY_COMMAND_FLOWS",409);
   const provider=await readTwitchBotChatSubscription({env,subscriptionId:sub.subscription_id,broadcasterId:sub.broadcaster_id,botUserId:sub.bot_id,callback:sub.callback});
   if(provider?.status!=="enabled")return error("CHATBOT_SUBSCRIPTION_NOT_READY",409);
   await broadcasterGrant(env,siteId,bot.channelId,bot.botUserId);
   const activatedAt=Date.now();
   const saved=await env.DB.batch([env.DB.prepare("UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0,updated_at=? WHERE site_id=? AND draft_revision=? AND EXISTS(SELECT 1 FROM chatbot_subscriptions WHERE site_id=? AND subscription_id=? AND status='enabled') AND EXISTS(SELECT 1 FROM bot_connections WHERE site_id=? AND bot_user_id=? AND status='connected')"+(fence.predicate?" AND "+fence.predicate:"")).bind(activatedAt,siteId,row.draft_revision,siteId,sub.subscription_id,siteId,bot.botUserId,...fence.bindings),...chatbotTimerStateStatements(env,siteId,row.draft_revision,compiled.draft.timers,activatedAt)]);
   if(saved[0].meta.changes!==1)await assertPrivateTwitchBotAllowed(env,siteId);
   return saved[0].meta.changes===1?await protectedOk({activeRevision:row.draft_revision,paused:false}):error("REVISION_CONFLICT",409);
  }
  if(action==="save"||action==="simulate"){
   const rev=body.revision;if(typeof rev!=="number"||!Number.isSafeInteger(rev)||rev<0)return error("INVALID_REVISION",400);
   const result=compileDraft(body.draft,syntheticIdentity(siteId),rev+1);
   if(!result.ok)return json(result,400);
   if(action==="simulate"){
    if(typeof body.text!=="string"||body.text.length>2000||!Array.isArray(body.badges)||body.badges.some(x=>typeof x!=="string")||!["live","offline","unknown"].includes(String(body.liveStatus)))return error("INVALID_SIMULATION",400);
    if(body.moderationPreview!==undefined){
     if(Object.keys(body).some(k=>!["revision","draft","text","badges","liveStatus","moderationPreview"].includes(k))||body.text!==result.draft.prefix+"moderationpreview"||body.badges.length!==0||body.liveStatus!=="unknown")return error("INVALID_SIMULATION",400);
     const preview=previewChatbotModerationScenario(result.moderation,body.moderationPreview);
     return preview.ok?await protectedOk({ok:true,simulationOnly:true,moderationScenarioPreview:preview}):error("INVALID_SIMULATION",400);
    }
    if(body.timerPreviewPage!==undefined){
     if(body.text!==result.draft.prefix+"timerschedulepreview"||body.badges.length!==0||typeof body.timerPreviewPage!=="number"||!Number.isInteger(body.timerPreviewPage)||body.timerPreviewPage<0||body.timerPreviewPage>2)return error("INVALID_SIMULATION",400);
     const preview=previewChatbotTimerSchedule(result.draft.timers,Date.now(),body.liveStatus as "live"|"offline"|"unknown",body.timerPreviewPage);
     return preview.ok?await protectedOk({ok:true,simulationOnly:true,timerSchedulePreview:preview}):error("INVALID_SIMULATION",400);
    }
    return await protectedOk(simulateDraft(result.draft,siteId,rev+1,body.text,body.badges as string[],body.liveStatus as "live"|"offline"|"unknown"));
   }
   if(!await saveDraft(env,siteId,rev,result.draft,proof!))return !await stillAuthorized()?error("SITE_ACCESS_DENIED",403):error("REVISION_CONFLICT",409,"Reload the saved draft before editing");
   return await protectedOk({revision:rev+1,draft:result.draft});
  }
  return error("NOT_FOUND",404);
 }catch(cause){try{if(proof&&!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);}catch{return error("SITE_ACCESS_UNAVAILABLE",503);}const code=cause instanceof Error?cause.message:"";return ["CHATBOT_MANAGED_HISTORY_DENIED","CHATBOT_MANAGED_POINTS_DENIED"].includes(code)?error(code,403):code==="CHATBOT_MANAGED_POINTS_UNAVAILABLE"?error(code,503):code==="TWITCH_BOT_MANAGED_BINDING_UNAVAILABLE"?error(code,503):/^(TWITCH_BOT_|CHATBOT_)[A-Z_]+$/.test(code)?error(code,409):error("CHATBOT_STORAGE_UNAVAILABLE",503,"Chatbot storage or configuration unavailable");}
}
