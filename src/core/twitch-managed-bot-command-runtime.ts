import {ttsCandidateReady,maybeQueueSignedTtsCommand} from "./community-tts-candidates";
import {managedMediaRequestTarget,mediaRequestAlias,mediaRequestFlag,readMediaRequestEvidence,mediaRequestStillCurrent} from "./community-media-request-chat";
import {managedPollTarget,pollVoteOption,pollChatFlag,readPollChatEvidence,pollEvidenceStillCurrent} from "./community-poll-chat";
import {managedQuizTarget,quizAnswerOption,quizChatFlag,readQuizChatEvidence,quizEvidenceStillCurrent} from "./community-quiz-chat";
import {maybeClaimPointDrop} from "./community-point-drop-runtime";
import {maybeHandlePointDropChatControl} from "./community-point-drop-chat-controls";
import {quoteCommandReady,quoteCommandTarget,readQuoteCommandEvidence,quoteCommandEvidenceValid} from "./chatbot-quote-command-context";
import {rewardStatusTarget,rewardStatusReady,readRewardStatusEvidence,rewardStatusEvidenceValid} from "./chatbot-reward-status-context";
import {pointDropStatusTarget,pointDropStatusReady,readPointDropStatusEvidence,pointDropStatusEvidenceValid} from "./chatbot-point-drop-status-context";
import {counterMutationTarget,namedCounterMutationFlag,readCounterMutationProof} from "./chatbot-counter-command-mutation";
import {namedCounterCommandReady,namedCounterCommandTarget,namedCounterCommandEvidenceValid,readNamedCounterCommandEvidence} from "./chatbot-counter-command-context";
import {readChatbotPublicAggregates,chatbotPublicAggregateEvidenceFresh} from "./chatbot-public-aggregate-context";
import {chatbotPublicAggregateVariables} from "./chatbot-commands";
/** Gated, command-only managed chatbot runtime.
 * Admission authenticates the exact managed EventSub notification and
 * reserves deduplication/budget/cooldown durably before returning a callback
 * suitable for waitUntil. No provider requests occur on the webhook ACK path.
 * At-most-once deliberately means a crash before or during dispatch may
 * lose a reply; no raw message inbox, private bot row or automatic replay.
 */
import {readManagedSelfFollowAge,selfFollowAgeLocalReady,selfFollowAgeEvidenceValid} from "./twitch-managed-bot-followage";
import {readManagedFollowerProof} from "./twitch-managed-bot-registration-preflight";
import {resolveManagedWelcome,MANAGED_WELCOME_RECEIPT_ID,MANAGED_WELCOME_GLOBAL_COOLDOWN_SECONDS,MANAGED_WELCOME_USER_COOLDOWN_SECONDS} from "./twitch-managed-bot-welcome";
import {managedCommunityQueueFlag,managedCommunityQueueTarget,formatManagedCommunityQueue,type ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";
import {readTargetedCommunityQueue} from "./community-participation";
import {managedCostCommandsReady,managedCostCommandFlag} from "./twitch-managed-bot-cost-command-capability";
import {parseChatbotViewerRewardCommand,formatCatalog,type ViewerCommand} from "./chatbot-viewer-rewards";
import {listChatbotPublicRewards} from "./chatbot-rewards";
import {managedViewerRewardsReady,managedViewerRewardFlag,MANAGED_VIEWER_REWARD_COMMANDS,MANAGED_VIEWER_REWARD_GLOBAL_COOLDOWN,MANAGED_VIEWER_REWARD_USER_COOLDOWN} from "./twitch-managed-bot-viewer-rewards-capability";
import {reserveManagedViewerReward} from "./twitch-managed-bot-viewer-rewards";
import {observeManagedModeration} from "./twitch-managed-bot-moderation-observer";
import {prepareManagedModerationDelete} from "./twitch-managed-bot-moderation-delete";
import {recordManagedTimerActivity} from "./twitch-managed-bot-timer-store.ts";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import type { Env } from "../types/env.ts";
import { managedRegistrationAvailability } from "./twitch-managed-bot-registration-service.ts";
import { readCurrentManagedRegistration } from "./twitch-managed-bot-registration-store.ts";
import { deriveManagedTwitchEventSubSecret } from "./twitch-managed-bot-eventsub-correlation.ts";
import { verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub } from "./twitch-chatbot-eventsub.ts";
import {MANAGED_KEYWORD_COOLDOWN_SECONDS} from "./twitch-managed-bot-keyword-replies";
import {resolveManagedKeywordRule,matchManagedKeywordRule,managedKeywordRuleNeedsBalance,managedCommandFlowTarget,resolveManagedCommandFlow,type ManagedKeywordRule} from "./twitch-managed-bot-keyword-flow";
import {awardManagedBotLoyaltyActivity,readManagedLoyaltyBalance,managedLoyaltyReady} from "./twitch-managed-bot-loyalty";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import type { ManagedRegistrationRecord } from "./twitch-managed-bot-registration.ts";
import { verifyManagedRegistrationCurrentGrant } from "./twitch-managed-bot-registration-recovery.ts";
import { compileChatbotConfig,resolveChatbotCommand,evaluateChatbotCommand,checkChatbotCommandArgumentPolicy } from "./chatbot-commands.ts";
import { readChatbotCommandContext } from "./chatbot-runtime.ts";
import {requestHostSiteBinding} from "./site-domain";
import type { SubscriptionRow } from "./chatbot-runtime.ts";
import { readManagedRegistrationPreflight } from "./twitch-managed-bot-registration-preflight.ts";
import { getTwitchBotAppToken,readTwitchBotChatSubscription } from "./twitch-chatbot-oauth.ts";
import { sendTwitchChatbotMessage } from "./twitch-chatbot-sender.ts";
import {
  type ManagedCommandActivation,managedCostCommandEpochOriginal,managedCommandBindingMatches,managedCommandSupported,managedCommandNeedsStream,readManagedCommandActivation,readManagedCommandCount,reserveManagedCommandSend,confirmManagedCommandSendCurrent,confirmManagedCounterMutationSendCurrent,confirmManagedCommunityMutationSendCurrent,confirmManagedQuizSendCurrent,confirmManagedPollSendCurrent,confirmManagedMediaRequestSendCurrent,finalizeManagedCommandSend
} from "./twitch-managed-bot-command-activation.ts";

export type ManagedCommandAdmissionCode="disabled"|"inactive"|"invalid"|"ignored"|"duplicate_or_capped"|"storage_unavailable";
export type ManagedCommandAdmission=Readonly<{code:ManagedCommandAdmissionCode}>|Readonly<{code:"reserved";dispatch:()=>Promise<void>}>;
const blocked=(code:ManagedCommandAdmissionCode):ManagedCommandAdmission=>Object.freeze({code});
const SITE=/^[A-Za-z0-9_-]{1,128}$/u;
const DISPATCH_WINDOW_MS=30000;
const clock=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-86400000;
function enabled(env:Env):boolean {
  return env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY==="enabled"&&managedRegistrationAvailability(env)==="ready";
}
function exactRegistration(a:ManagedRegistrationRecord,b:ManagedRegistrationRecord):boolean {
  return a.schema===b.schema&&a.attemptId===b.attemptId&&a.siteId===b.siteId&&a.channelConnectionId===b.channelConnectionId&&a.channelUserId===b.channelUserId&&a.channelGeneration===b.channelGeneration&&
    a.operatorGeneration===b.operatorGeneration&&a.botUserId===b.botUserId&&a.clientId===b.clientId&&a.callback===b.callback&&a.createdAtMs===b.createdAtMs&&a.expiresAtMs===b.expiresAtMs&&
    a.version===b.version&&a.state===b.state&&a.subscriptionId===b.subscriptionId&&a.updatedAtMs===b.updatedAtMs;
}
/** Prepare one managed command dispatch after authenticating the unconsumed
 * request. Even an inactive activation returns inactive only after HMAC and
 * exact subscription/site/channel/bot projection. Caller must acknowledge
 * reserved/ignored/inactive valid notifications promptly, then waitUntil the
 * one-shot callback. Never serialize the callback or event to an API.
 */
/** Use one wall-clock sample for the production admission baseline and its
 * elapsed-time anchor. Two independent initial Date.now() calls can make the
 * admission clock trail a legitimate same-process live snapshot by 1ms.
 * Explicit fixture time remains a separate, elapsed-time-relative clock. */
export function createManagedCommandAdmissionClock(now?:number,wallClock:()=>number=Date.now){
 const anchor=wallClock(),initialNow=now??anchor;
 return {initialNow,current:()=>initialNow+Math.max(0,wallClock()-anchor)};
}
export async function prepareManagedBotCommandNotification(env:Env,siteId:string,request:Request,now?:number):Promise<ManagedCommandAdmission>{
  const {initialNow,current:actualNow}=createManagedCommandAdmissionClock(now);
  if(!enabled(env))return blocked("disabled");
  if(typeof siteId!=="string"||!SITE.test(siteId)||!clock(initialNow)||request.method!=="POST"||request.url!==env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL)return blocked("invalid");
  if(!managedTenantRuntimeAllowed(env,siteId))return blocked("disabled");
  const current=await readCurrentManagedRegistration(env.DB,siteId);
  if(!current.ok)return blocked("storage_unavailable");
  const registration=current.record;
  if(!registration||!registration.subscriptionId||registration.siteId!==siteId||registration.callback!==request.url)return blocked("invalid");
  let projected:ReturnType<typeof projectTwitchChatbotEventSub>;
  try{
    const secret=await deriveManagedTwitchEventSubSecret(env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET!,registration);
    const signed=await verifyTwitchChatbotEventSub(request,secret,actualNow());
    if(signed.kind!=="notification")return blocked("invalid");
    projected=projectTwitchChatbotEventSub(signed,{siteId,subscriptionId:registration.subscriptionId,broadcasterId:registration.channelUserId,botId:registration.botUserId,callback:registration.callback});
  }catch{return blocked("invalid");}
  if(projected.kind==="ignored")return blocked("ignored");
  if(projected.kind!=="event")return blocked("invalid");
  if(registration.state!=="verified"||!managedCommandBindingMatches(env,registration))return blocked("inactive");
  const event=projected.event,deliveryId=projected.deliveryId;
  let activation:Awaited<ReturnType<typeof readManagedCommandActivation>>;
  try{activation=await readManagedCommandActivation(env.DB,siteId,actualNow());}catch{return blocked("storage_unavailable");}
  if(!activation||!exactRegistration(registration,activation.registration))return blocked("inactive");
  const active=activation;
  if(!clock(active.activatedAtMs)||event.occurredAtMs<active.activatedAtMs||event.occurredAtMs>actualNow())return blocked("ignored");
  const compiled=compileChatbotConfig(active.config);
  if(!compiled.ok)return blocked("inactive");
  const config=compiled.config;
  if(!config.enabled||config.siteId!==siteId||config.platform!=="twitch"||config.channelId!==registration.channelUserId||config.botUserId!==registration.botUserId||config.revision!==active.draftRevision)return blocked("inactive");
  if(event.userId===registration.botUserId||config.automationUserIds.includes(event.userId))return blocked("ignored");
  // The explicitly opted-in reviewed delete release matches before any other
  // event-side writes or rewards. A reserved occurrence returns the same
  // post-ACK waitUntil shape as a managed chat command; never dispatch inline.
  if(active.moderation?.mode==="enforce"){
    try{const moderated=await prepareManagedModerationDelete(env,active,event,deliveryId,actualNow);if(moderated)return moderated;}catch{return blocked("storage_unavailable");}
  }
  if(env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY==="enabled"){
    try{await recordManagedTimerActivity(env,active,event,deliveryId,actualNow());}catch{/* Activity observation must never block command handling. */}
  }
  if(env.TWITCH_MANAGED_BOT_POINT_DROP_READY==="enabled"){try{const drop=await maybeClaimPointDrop(env,active,event,deliveryId,actualNow());if(drop.handled)return blocked("ignored");}catch{return blocked("storage_unavailable");}}
  if(env.TWITCH_MANAGED_BOT_POINT_DROP_CHAT_CONTROL_READY==="enabled"){try{if(await maybeHandlePointDropChatControl(env,active,event,deliveryId,actualNow()))return blocked("ignored");}catch{return blocked("storage_unavailable");}}
  const resolved=resolveChatbotCommand(config,event.text);
  // Explicit !tts request has no provider reply or passive points. Existing
  // authored commands always win; arbitrary viewer chat is never collected.
  if(ttsCandidateReady(env,siteId)&&config.prefix==="!"&&resolved?.parsed.trigger==="tts"&&!resolved.command){try{await maybeQueueSignedTtsCommand(env,active,event,deliveryId,resolved.parsed.argsText,actualNow);}catch{}return blocked("ignored");}
  if(active.loyalty&&managedLoyaltyReady(env)&&!resolved?.command?.pointDropStatusDisclosure&&!resolved?.command?.rewardStatusDisclosure&&(!resolved?.command||managedCommunityQueueTarget(resolved.command)?.kind!=="giveaway"&&!managedQuizTarget(resolved.command)&&!managedPollTarget(resolved.command)&&!managedMediaRequestTarget(resolved.command))){
    try{await awardManagedBotLoyaltyActivity(env,active,event,deliveryId,actualNow());}catch{/* Point earning must never block command handling. */}
  }
  if(active.moderation){
    try{await observeManagedModeration(env,active,event,deliveryId,actualNow);}catch{/* Advisory moderation must never block command handling. */}
  }
  if(active.viewerRewards){
    const viewerCommand=parseChatbotViewerRewardCommand(event.text);
    if(viewerCommand){
      if(viewerCommand.kind==="invalid"||!await managedViewerRewardsReady(env))return blocked("ignored");
      return prepareViewerRewardReply(env,active,event,deliveryId,viewerCommand,actualNow);
    }
  }
  if(!resolved){
    const binding={...config,loyaltyEnabled:!!active.loyalty&&managedLoyaltyReady(env)};
    const matched=matchManagedKeywordRule(active.keywordReplies,config.prefix,event,binding,actualNow());
    if(matched&&managedKeywordRuleNeedsBalance(matched)){
      // Reserve the first matching rule before account reads. Missing/blocked
      // branches consume that bounded occurrence; they never fall through.
      if(!binding.loyaltyEnabled)return blocked("ignored");
      return prepareFlowReply(env,active,event,deliveryId,{kind:"keyword",rule:matched},actualNow);
    }
    const reply=resolveManagedKeywordRule(active.keywordReplies,config.prefix,event,binding,actualNow());
    if(reply)return prepareFlowReply(env,active,event,deliveryId,{kind:"keyword",rule:reply},actualNow);
    // A matched but blocked conditional keyword must not fall through. The
    // welcome is lower priority than commands, rewards and keyword replies.
    if(matched)return blocked("ignored");
    const welcome=resolveManagedWelcome(active.welcomeRule,config,event,actualNow());
    return welcome?prepareFlowReply(env,active,event,deliveryId,{kind:"command",commandId:MANAGED_WELCOME_RECEIPT_ID,globalCooldownSeconds:MANAGED_WELCOME_GLOBAL_COOLDOWN_SECONDS,userCooldownSeconds:MANAGED_WELCOME_USER_COOLDOWN_SECONDS,message:welcome},actualNow):blocked("ignored");
  }
  const {parsed,command}=resolved;
  if(!command||!command.enabled||!checkChatbotCommandArgumentPolicy(command,parsed))return blocked("ignored");
  const graph=managedCommandFlowTarget(command,active.commandFlows);
  if(graph){
    const decision=evaluateChatbotCommand(config,event,{nowMs:actualNow(),liveStatus:"unknown",variables:{},remainingMessageBudget:1});
    if(decision.status!=="ready"||decision.intent.actionRef!==graph.id||decision.intent.replyMode!=="none"||decision.intent.message!==undefined||decision.intent.pointsCost!==0)return blocked("ignored");
    const text=resolveManagedCommandFlow(graph,config,event,actualNow());
    if(!text)return blocked("ignored");
    return prepareFlowReply(env,active,event,deliveryId,{kind:"command",commandId:command.id,globalCooldownSeconds:command.globalCooldownSeconds,userCooldownSeconds:command.userCooldownSeconds,message:text},actualNow);
  }
  const queue=managedCommunityQueueTarget(command),communityEnv=env as Env&ManagedCommunityFlags;
  if(queue&&(!managedCommunityQueueFlag(communityEnv,queue.operation,queue.kind)||queue.channelId!==event.channelId||queue.kind==="giveaway"&&event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId||parsed.argsText!==""||event.userId===registration.channelUserId||queue.operation!=="position"&&!event.login))return blocked("ignored");
  const quiz=managedQuizTarget(command),quizIndex=quiz?quizAnswerOption(quiz,parsed.argsText):null;
  const poll=managedPollTarget(command),pollIndex=poll?pollVoteOption(poll,parsed.argsText):null;
  const mediaRequest=managedMediaRequestTarget(command),requestedAlias=mediaRequest?mediaRequestAlias(parsed.argsText):null;
  if(quiz&&(!quizChatFlag(env,siteId)||config.prefix!=="!"||quizIndex===null||event.userId===registration.channelUserId||(event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||actualNow()-event.occurredAtMs>15000))return blocked("ignored");
  if(poll&&(!pollChatFlag(env,siteId)||config.prefix!=="!"||pollIndex===null||event.userId===registration.channelUserId||(event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||actualNow()-event.occurredAtMs>15000))return blocked("ignored");
  if(mediaRequest&&(!mediaRequestFlag(env,siteId)||config.prefix!=="!"||requestedAlias===null||event.userId===registration.channelUserId||(event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||actualNow()-event.occurredAtMs>15000))return blocked("ignored");
  const mutationTarget=counterMutationTarget(command);
  if(command.counterMutation&&(!mutationTarget||!namedCounterMutationFlag(env,siteId)||event.userId!==event.channelId||parsed.argsText!==""))return blocked("ignored");
  const paid=command.pointsCost>0;
  const needsNamedCounter=!!command.counterBinding;
  const needsQuote=!!command.quoteBinding;if(needsQuote&&(!quoteCommandReady(env,siteId)||!quoteCommandTarget(command)||parsed.argsText!==""))return blocked("ignored");
  const needsRewardStatus=command.rewardStatusDisclosure===true;
  if(needsRewardStatus&&(!rewardStatusReady(env,siteId)||!rewardStatusTarget(command)||!active.loyalty||!active.viewerRewards||!managedCostCommandEpochOriginal(active)||parsed.argsText!==""||(event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||actualNow()-event.occurredAtMs>15000))return blocked("ignored");
  const needsPointDropStatus=command.pointDropStatusDisclosure===true;
  if(needsPointDropStatus&&(!pointDropStatusReady(env,siteId)||!pointDropStatusTarget(command)||!active.loyalty||!managedCostCommandEpochOriginal(active)||parsed.argsText!==""||(event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||(event.userId!==event.channelId&&(!command.roles.anyOf.includes("moderator")||!event.badges.includes("moderator")))||actualNow()-event.occurredAtMs>15000))return blocked("ignored");
  const needsFollowAge=command.followAgeDisclosure===true;
  if(needsFollowAge&&(parsed.argsText!==""||!await selfFollowAgeLocalReady(env,siteId,event.channelId,registration.channelConnectionId,actualNow())))return blocked("ignored");
  if(needsNamedCounter&&(!namedCounterCommandReady(env,siteId)||!namedCounterCommandTarget(command)))return blocked("ignored");
  if(!managedCommandSupported(command,!!active.loyalty&&managedLoyaltyReady(env),active.costCommands)||paid&&(!active.costCommands||!managedCostCommandEpochOriginal(active)||!await managedCostCommandsReady(env)))return blocked("ignored");
  // This adapter is only the existing read-only context function's identity
  // input; it is derived from the verified managed binding, not a private
  // bot_connections/chatbot_subscriptions record, and is never persisted.
  const contextBinding:SubscriptionRow={subscription_id:registration.subscriptionId,broadcaster_id:registration.channelUserId,bot_id:registration.botUserId,callback:registration.callback,status:"enabled",updated_at:registration.updatedAtMs};
  // Before ACK, validate the role and local variables without any provider
  // I/O. Stream placeholders are an admission-only structural check, never
  // passed into dispatch. Live-dependent candidates use durable cooldown/
  // budget admission before reading the bounded stream provider.
  const needsStream=managedCommandNeedsStream(command);
  let context:Awaited<ReturnType<typeof readChatbotCommandContext>>;
  try{
    context=await readChatbotCommandContext(env,event,contextBinding,command,active.draftRevision,{parsed,now:actualNow,commandCount:async()=>0,managedSiteUrl:true,deferStream:needsStream,deferPublicAggregates:true});
    if(needsNamedCounter)context.variables["counter.value"]=0;
    if(needsQuote)context.variables["random.choice"]="Minta idézet";
    if(needsRewardStatus)context.variables["reward.status"]="Minta saját beváltás: 1 függőben.";
    if(needsPointDropStatus)context.variables["pointdrop.status"]="Minta ponteső: !ponteso, 3 pont/fő, 1/5, kb. 40 mp.";
    if(needsFollowAge)context.variables["user.follow_age"]=0;
    const preliminary=evaluateChatbotCommand(config,event,{nowMs:actualNow(),liveStatus:needsStream?(command.availability==="offline"?"offline":"live"):context.liveStatus,variables:needsStream?{...context.variables,"stream.game":"x","stream.title":"x","stream.category_id":"1","stream.uptime":0}:context.variables,remainingMessageBudget:1,...(paid||context.names.has("points.balance")?{pointsBalance:command.pointsCost}:{})});
    if(preliminary.status!=="ready"||!preliminary.intent.message||(queue||mutationTarget||quiz||poll||mediaRequest?preliminary.intent.actionRef!==command.actionRef:!!preliminary.intent.actionRef)||preliminary.intent.pointsCost!==command.pointsCost)return blocked("ignored");
  }catch{return blocked("ignored");}
  const reservedAt=actualNow();
  let reserved:Awaited<ReturnType<typeof reserveManagedCommandSend>>;
  try{
    reserved=await reserveManagedCommandSend(env.DB,active,{messageId:event.messageId,deliveryId,userId:event.userId,occurredAtMs:event.occurredAtMs},
      {commandId:command.id,globalCooldownSeconds:command.globalCooldownSeconds,userCooldownSeconds:command.userCooldownSeconds},reservedAt);
  }catch{return blocked("storage_unavailable");}
  if(!reserved.ok)return blocked(reserved.code==="storage_unavailable"?"storage_unavailable":"duplicate_or_capped");
  const reservation=reserved.reservation;
  let used=false;
  const dispatch=async():Promise<void>=>{
    // Defense in depth if an internal caller invokes this closure twice.
    // The durable receipt already excludes any second webhook/admission.
    if(used)return;used=true;
    let status:"sent"|"dropped"|"rejected"|"rate_limited"|"uncertain"|"cancelled"="cancelled";
    try{
      const fresh=()=>enabled(env)&&managedTenantRuntimeAllowed(env,registration.siteId)&&managedCommandBindingMatches(env,registration)&&(!context.names.has("points.balance")||managedLoyaltyReady(env))&&(!paid||managedCostCommandFlag(env))&&(!queue||managedCommunityQueueFlag(communityEnv,queue.operation,queue.kind))&&(!quiz||quizChatFlag(env,siteId)&&actualNow()-event.occurredAtMs<=15000)&&(!poll||pollChatFlag(env,siteId)&&actualNow()-event.occurredAtMs<=15000)&&(!mediaRequest||mediaRequestFlag(env,siteId)&&actualNow()-event.occurredAtMs<=15000)&&(!mutationTarget||namedCounterMutationFlag(env,siteId))&&(!needsQuote||quoteCommandReady(env,siteId))&&(!needsRewardStatus||rewardStatusReady(env,siteId)&&actualNow()-event.occurredAtMs<=15000)&&(!needsPointDropStatus||pointDropStatusReady(env,siteId)&&actualNow()-event.occurredAtMs<=15000)&&actualNow()<reservedAt+DISPATCH_WINDOW_MS;
      if(!fresh()||paid&&!await managedCostCommandsReady(env))return;
      // Re-evaluate the exact in-memory local context after admission.
      // A placeholder of zero at admission only validates template structure.
      // Resolve the actual counted receipts after durable quota/cooldown
      // admission, so arbitrary chat spam cannot repeatedly scan receipts.
      const verifiedContext=needsStream?await readChatbotCommandContext(env,event,contextBinding,command,active.draftRevision,{parsed,now:actualNow,commandCount:async()=>0,managedSiteUrl:true,deferPublicAggregates:true}):context;
      if(!fresh())return;
      const variables={...verifiedContext.variables};
      const mutationProof=mutationTarget?await readCounterMutationProof(env,siteId,event.channelId,command):undefined;
      if(mutationTarget&&(!mutationProof||!fresh()))return;
      const namedCounterEvidence=needsNamedCounter?await readNamedCounterCommandEvidence(env,siteId,command):undefined;
      if(needsNamedCounter){if(!namedCounterEvidence||!fresh())return;variables["counter.value"]=namedCounterEvidence.value;}
      const quoteEvidence=needsQuote?await readQuoteCommandEvidence(env,siteId,command):undefined;
      if(needsQuote){if(!quoteEvidence||!fresh())return;variables["random.choice"]=quoteEvidence.text;}
      const rewardEvidence=needsRewardStatus?await readRewardStatusEvidence(env,active,command,event.userId,event.messageId,actualNow()):undefined;
      if(needsRewardStatus){if(!rewardEvidence||!fresh())return;variables["reward.status"]=rewardEvidence.text;}
      const pointDropEvidence=needsPointDropStatus?await readPointDropStatusEvidence(env,active,command,actualNow()):undefined;
      if(needsPointDropStatus){if(!pointDropEvidence||!fresh())return;variables["pointdrop.status"]=pointDropEvidence.text;}
      const followAgeProof=needsFollowAge?await readManagedFollowerProof(env,siteId,fetch,actualNow()):undefined;
      if(needsFollowAge&&(!followAgeProof?.ok||!await verifyManagedRegistrationCurrentGrant(env.DB,registration,followAgeProof.preflight.snapshot,followAgeProof.preflight.grant,actualNow())||!fresh()))return;
      const followAgeEvidence=followAgeProof?.ok?await readManagedSelfFollowAge(followAgeProof.proof,event,command,fresh):undefined;
      if(needsFollowAge){if(!selfFollowAgeEvidenceValid(followAgeEvidence,siteId,event.channelId,event.userId,event.messageId,registration.channelConnectionId)||!fresh())return;variables["user.follow_age"]=followAgeEvidence.seconds;}
      const needsPublicAggregates=chatbotPublicAggregateVariables(context.names).length>0;
      const publicAggregateEvidence=needsPublicAggregates?await readChatbotPublicAggregates(env,siteId,event.channelId,context.names,actualNow()):undefined;
      if(needsPublicAggregates){if(!publicAggregateEvidence||!fresh())return;Object.assign(variables,publicAggregateEvidence.values);}
      // Preserve the single sample from the admission check.
      if(needsStream){
        if(context.names.has("random.choice"))variables["random.choice"]=context.variables["random.choice"];
        if(context.names.has("random.dice"))variables["random.dice"]=context.variables["random.dice"];
        if(context.names.has("random.number"))variables["random.number"]=context.variables["random.number"];
      }
      if(context.names.has("command.count")){
        const count=await readManagedCommandCount(env.DB,active,command.id,actualNow());
        if(count===undefined||!fresh())return;
        variables["command.count"]=count;
      }
      const needsBalance=paid||context.names.has("points.balance");
      const pointsBalance=needsBalance?await readManagedLoyaltyBalance(env,active,event,actualNow()):undefined;
      if(needsBalance&&(pointsBalance===undefined||!fresh()))return;
      const decision=evaluateChatbotCommand(config,event,{nowMs:actualNow(),liveStatus:verifiedContext.liveStatus,variables,remainingMessageBudget:1,pointsBalance});
      if(decision.status!=="ready"||!decision.intent.message||(queue||mutationTarget||quiz||poll||mediaRequest?decision.intent.actionRef!==command.actionRef:!!decision.intent.actionRef)||decision.intent.pointsCost!==command.pointsCost||decision.intent.commandId!==command.id)return;
      const intent=decision.intent;let message=decision.intent.message;
      // No app token, provider validation or chat send on admission. The
      // exact current operator and tenant grants are checked after ACK.
      const proof=followAgeProof?.ok?followAgeProof.preflight:await readManagedRegistrationPreflight(env,siteId,fetch,actualNow());
      if(!proof.ok||!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!fresh())return;
      const appToken=await getTwitchBotAppToken(env);
      if(!fresh())return;
      const provider=await readTwitchBotChatSubscription({env,broadcasterId:registration.channelUserId,botUserId:registration.botUserId,callback:registration.callback,subscriptionId:registration.subscriptionId!,beforeProviderRequest:async()=>fresh()});
      if(provider?.status!=="enabled"||!fresh())return;
      if(verifiedContext.stillValid&&!await verifiedContext.stillValid())return;
      if(needsBalance&&await readManagedLoyaltyBalance(env,active,event,actualNow())!==pointsBalance)return;
      const needsSite=context.names.has("site.url"),siteUrl=variables["site.url"];
      const host=needsSite&&typeof siteUrl==="string"?new URL(siteUrl).hostname:undefined;
      const siteBindingCurrent=()=>!needsSite||!!host&&requestHostSiteBinding(new Request("https://"+host+"/"),env)?.siteId===siteId;
      // Exact target only, from the activation; signed viewer identity and
      // current canonical round proof. A join/leave is atomic with the
      // durable send claim, never coupled to an ambiguous Twitch reply.
      const queueProof=queue?await readTargetedCommunityQueue(env.DB,siteId,event.channelId,queue.roundId,event.userId,event.badges,actualNow(),queue.operation,queue.kind):undefined;
      if(queue&&!queueProof)return;
      const quizProof=quiz&&quizIndex!==null?await readQuizChatEvidence(env,{siteId,channelId:event.channelId,connectionId:registration.channelConnectionId,channelGeneration:registration.channelGeneration,viewerId:event.userId,messageId:event.messageId,deliveryId,occurredAt:event.occurredAtMs},quiz,quizIndex,actualNow()):undefined;
      const pollProof=poll&&pollIndex!==null?await readPollChatEvidence(env,{siteId,channelId:event.channelId,connectionId:registration.channelConnectionId,channelGeneration:registration.channelGeneration,viewerId:event.userId,messageId:event.messageId,deliveryId,occurredAt:event.occurredAtMs},poll,pollIndex,actualNow()):undefined;
      const mediaProof=mediaRequest&&requestedAlias!==null?await readMediaRequestEvidence(env,{siteId,channelId:event.channelId,connectionId:registration.channelConnectionId,channelGeneration:registration.channelGeneration,viewerId:event.userId,messageId:event.messageId,deliveryId,occurredAt:event.occurredAtMs},requestedAlias,actualNow()):undefined;
      if(quiz&&!quizProof)return;
      if(poll&&!pollProof)return;
      if(mediaRequest&&!mediaProof)return;
      if(!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!fresh())return;
      if(quiz){
        if(!quizProof)return;
        const value=await confirmManagedQuizSendCurrent(env,active,reservation,quizProof,actualNow());if(value===null)return;message=value;
      }else if(poll){
        if(!pollProof)return;
        const value=await confirmManagedPollSendCurrent(env,active,reservation,pollProof,actualNow());if(value===null)return;message=value;
      }else if(mediaRequest){
        if(!mediaProof)return;const value=await confirmManagedMediaRequestSendCurrent(env,active,reservation,mediaProof,actualNow());if(value===null)return;message=value;
      }else if(mutationTarget){
        if(!mutationProof)return;
        const value=await confirmManagedCounterMutationSendCurrent(env,active,reservation,mutationProof,actualNow());
        if(value===null)return;
        message="Számláló módosítva: "+value;
      }else if(queue&&queue.operation!=="position"){
        if(!queueProof||!event.login)return;
        const state=await confirmManagedCommunityMutationSendCurrent(communityEnv,active,reservation,queueProof,event.login,event.occurredAtMs,actualNow());
        if(!state)return;
        message=formatManagedCommunityQueue({operation:queue.operation,state,kind:queue.kind});
      }else{
        if(queueProof)message=formatManagedCommunityQueue(queueProof);
        if(!await confirmManagedCommandSendCurrent(env.DB,active,reservation,actualNow(),verifiedContext.streamEvidence,host,pointsBalance,paid||queue?communityEnv:undefined,queueProof??undefined,publicAggregateEvidence,namedCounterEvidence,followAgeEvidence,quoteEvidence,pointDropEvidence,rewardEvidence))return;
      }
      if(quiz&&(!quizProof||!await quizEvidenceStillCurrent(env,quizProof,actualNow())))return;
      if(poll&&(!pollProof||!await pollEvidenceStillCurrent(env,pollProof,actualNow())))return;
      if(mediaRequest&&(!mediaProof||!await mediaRequestStillCurrent(env,mediaProof,actualNow())))return;
      if(needsFollowAge&&(!followAgeEvidence||!await followAgeEvidence.stillCurrent()))return;
      if(needsQuote&&(!quoteCommandReady(env,siteId)||!quoteCommandEvidenceValid(quoteEvidence,siteId,command)))return;
      if(needsRewardStatus&&(!rewardStatusReady(env,siteId)||!rewardStatusEvidenceValid(rewardEvidence,active,command,event.userId,event.messageId,actualNow())))return;
      if(needsPointDropStatus&&(!pointDropStatusReady(env,siteId)||!pointDropStatusEvidenceValid(pointDropEvidence,active,command,actualNow())))return;
      if(needsNamedCounter&&(!namedCounterCommandReady(env,siteId)||!namedCounterCommandEvidenceValid(namedCounterEvidence,siteId,command)))return;
      if(!siteBindingCurrent()||!fresh()||!env.TWITCH_CLIENT_ID||(verifiedContext.readyFresh&&!verifiedContext.readyFresh())||!chatbotPublicAggregateEvidenceFresh(publicAggregateEvidence,context.names,siteId,event.channelId,actualNow()))return;
      status="uncertain";
      const sent=await sendTwitchChatbotMessage({clientId:registration.clientId,accessToken:appToken,broadcasterId:registration.channelUserId,botId:registration.botUserId,
        botScopes:proof.grant.botScopes,broadcasterScopes:proof.grant.channelScopes,message,...(intent.replyMode==="reply"?{replyParentMessageId:event.messageId}:{})});
      status=sent.status;
      // Sender projects only a fixed allowlist; never include provider text or chat content.
      if(sent.status==="dropped")console.warn("Managed chatbot send dropped: "+sent.dropCode);
    }catch{
      // An exception before POST remains cancelled, after POST uncertain.
      // No raw provider response, token, message text or args are logged.
    }finally{
      try{await finalizeManagedCommandSend(env.DB,reservation,status,actualNow());}catch{/* reserved remains an irreversible dedup blocker */}
    }
  };
  return Object.freeze({code:"reserved",dispatch});
}


/** Literal FAQ reply uses exactly the same durable command receipt, quota,
 * cooldown, verified OAuth/EventSub and one-shot final activation fence.
 * No general-purpose flow executor or retained raw input is involved. */
type ManagedFlowReply={kind:"keyword";rule:ManagedKeywordRule}|{kind:"command";commandId:string;globalCooldownSeconds:number;userCooldownSeconds:number;message:string};
async function prepareFlowReply(env:Env,active:ManagedCommandActivation,event:TwitchChatbotInboundEvent,deliveryId:string,source:ManagedFlowReply,actualNow:()=>number):Promise<ManagedCommandAdmission>{
 const registration=active.registration,reservedAt=actualNow(),rule=source.kind==="keyword"?source.rule:undefined,needsBalance=!!rule&&managedKeywordRuleNeedsBalance(rule);
 const receipt=source.kind==="command"?{commandId:source.commandId,globalCooldownSeconds:source.globalCooldownSeconds,userCooldownSeconds:source.userCooldownSeconds}:{commandId:source.rule.id,globalCooldownSeconds:MANAGED_KEYWORD_COOLDOWN_SECONDS,userCooldownSeconds:MANAGED_KEYWORD_COOLDOWN_SECONDS};
 let r:Awaited<ReturnType<typeof reserveManagedCommandSend>>;
 try{r=await reserveManagedCommandSend(env.DB,active,{messageId:event.messageId,deliveryId,userId:event.userId,occurredAtMs:event.occurredAtMs},
  receipt,reservedAt);}
 catch{return blocked("storage_unavailable");}
 if(!r.ok)return blocked(r.code==="storage_unavailable"?"storage_unavailable":"duplicate_or_capped");
 const reservation=r.reservation;
 let used=false;
 return Object.freeze({code:"reserved",dispatch:async()=>{
  if(used)return;used=true;
  const fresh=()=>enabled(env)&&managedTenantRuntimeAllowed(env,registration.siteId)&&managedCommandBindingMatches(env,registration)&&(!needsBalance||managedLoyaltyReady(env))&&actualNow()<reservation.leaseUntilMs;
  let status:"sent"|"dropped"|"rejected"|"rate_limited"|"uncertain"|"cancelled"="cancelled";
  try{
   if(!fresh())return;
   const pointsBalance=needsBalance?await readManagedLoyaltyBalance(env,active,event,actualNow()):undefined;
   if(needsBalance&&(pointsBalance===undefined||!fresh()))return;
   const reply=source.kind==="command"?{message:source.message}:needsBalance?resolveManagedKeywordRule([source.rule],active.config.prefix,event,{...active.config,loyaltyEnabled:!!active.loyalty&&managedLoyaltyReady(env)},actualNow(),pointsBalance):"flow" in source.rule?undefined:source.rule;
   if(!reply||!fresh())return;
   const proof=await readManagedRegistrationPreflight(env,registration.siteId,fetch,actualNow());
   if(!proof.ok||!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!fresh())return;
   const appToken=await getTwitchBotAppToken(env);
   if(!fresh())return;
   const provider=await readTwitchBotChatSubscription({env,broadcasterId:registration.channelUserId,botUserId:registration.botUserId,callback:registration.callback,subscriptionId:registration.subscriptionId!,beforeProviderRequest:async()=>fresh()});
   if(provider?.status!=="enabled"||!fresh()||!env.TWITCH_CLIENT_ID)return;
   if(!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!await confirmManagedCommandSendCurrent(env.DB,active,reservation,actualNow(),undefined,undefined,pointsBalance)||!fresh())return;
   status="uncertain";
   const sent=await sendTwitchChatbotMessage({clientId:registration.clientId,accessToken:appToken,broadcasterId:registration.channelUserId,botId:registration.botUserId,
    botScopes:proof.grant.botScopes,broadcasterScopes:proof.grant.channelScopes,message:reply.message});
   status=sent.status;
   if(sent.status==="dropped")console.warn("Managed chatbot keyword reply dropped: "+sent.dropCode);
  }catch{/* no replay or logging of private provider data */}
  finally{try{await finalizeManagedCommandSend(env.DB,reservation,status,actualNow());}catch{/* durable one-shot receipt remains */}}
 }});
}

/** A signed viewer's manual reward request is a canonical local reservation,
 * not Twitch Channel Points or provider fulfillment. Receipt admitted before
 * ACK, grant/current policy verified before the one-shot debit, chat reply
 * independent of fulfillment; unknown persistence/send never replays/refunds. */
async function prepareViewerRewardReply(env:Env,active:ManagedCommandActivation,event:TwitchChatbotInboundEvent,deliveryId:string,command:Exclude<ViewerCommand,{kind:"invalid"}>,actualNow:()=>number):Promise<ManagedCommandAdmission>{
 const registration=active.registration;
 const admitted=await reserveManagedCommandSend(env.DB,active,{messageId:event.messageId,deliveryId,userId:event.userId,occurredAtMs:event.occurredAtMs},{commandId:MANAGED_VIEWER_REWARD_COMMANDS[command.kind],globalCooldownSeconds:MANAGED_VIEWER_REWARD_GLOBAL_COOLDOWN,userCooldownSeconds:MANAGED_VIEWER_REWARD_USER_COOLDOWN},actualNow());
 if(!admitted.ok)return blocked(admitted.code==="storage_unavailable"?"storage_unavailable":"duplicate_or_capped");
 const reservation=admitted.reservation;let used=false;
 return Object.freeze({code:"reserved",dispatch:async()=>{
  if(used)return;used=true;
  const fresh=()=>enabled(env)&&managedTenantRuntimeAllowed(env,registration.siteId)&&managedCommandBindingMatches(env,registration)&&managedViewerRewardFlag(env)&&actualNow()<reservation.leaseUntilMs;
  let status:"sent"|"dropped"|"rejected"|"rate_limited"|"uncertain"|"cancelled"="cancelled";
  try{
   if(!fresh()||!await managedViewerRewardsReady(env))return;
   const proof=await readManagedRegistrationPreflight(env,registration.siteId,fetch,actualNow());
   if(!proof.ok||!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!fresh())return;
   const appToken=await getTwitchBotAppToken(env);if(!fresh())return;
   const provider=await readTwitchBotChatSubscription({env,broadcasterId:registration.channelUserId,botUserId:registration.botUserId,callback:registration.callback,subscriptionId:registration.subscriptionId!,beforeProviderRequest:async()=>fresh()});
   if(provider?.status!=="enabled"||!fresh()||!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!fresh())return;
   let message:string,pointsBalance:number|undefined;
   if(command.kind==="balance"){
    pointsBalance=await readManagedLoyaltyBalance(env,active,event,actualNow());if(pointsBalance===undefined)return;
    message=`SANCI virtuális pontjaid: ${pointsBalance}. Ez nem Twitch csatornapont.`;
   }else if(command.kind==="catalog"){
    const rows=await listChatbotPublicRewards(env.DB,{siteId:registration.siteId},actualNow());if(!rows)return;
    message=formatCatalog(rows);
   }else{
    const result=await reserveManagedViewerReward(env,active,reservation,event,command.rewardId,actualNow);
    message=result.status==="reserved"?`SANCI jutalom lefoglalva: ${result.rewardId} (${result.cost} pont). Kézi teljesítésre vár.`:"A SANCI jutalom most nem váltható be (elérhetőség, készlet, cooldown vagy egyenleg).";
   }
   if(!fresh()||!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!fresh()||
    !await confirmManagedCommandSendCurrent(env.DB,active,reservation,actualNow(),undefined,undefined,pointsBalance)||!fresh())return;
   status="uncertain";
   const sent=await sendTwitchChatbotMessage({clientId:registration.clientId,accessToken:appToken,broadcasterId:registration.channelUserId,botId:registration.botUserId,botScopes:proof.grant.botScopes,broadcasterScopes:proof.grant.channelScopes,message,replyParentMessageId:event.messageId});
   status=sent.status;
  }catch{/* No ambiguous local debit or chat acknowledgement is retried. */}
  finally{try{await finalizeManagedCommandSend(env.DB,reservation,status,actualNow());}catch{/* durable one-shot receipt remains */}}
 }});
}
