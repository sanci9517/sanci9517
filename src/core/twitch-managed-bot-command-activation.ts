import {managedMediaRequestTarget,mediaRequestFlag,mediaRequestStorageReady,mediaRequestEvidenceMatches,mediaRequestFence,type MediaRequestEvidence,type MediaRequestFlags} from "./community-media-request-chat";
import {managedPollTarget,pollChatFlag,pollChatStorageReady,pollEvidenceMatches,pollEvidenceFence,type PollChatEvidence,type PollVoteFlags} from "./community-poll-chat";
import {managedQuizTarget,quizChatFlag,quizChatStorageReady,quizEvidenceMatches,quizEvidenceFence,type QuizChatEvidence,type QuizAnswerFlags} from "./community-quiz-chat";
import {quoteCommandReady,quoteCommandTarget,readQuoteCommandEvidence,quoteCommandFinalFence,type QuoteCommandEvidence} from "./chatbot-quote-command-context";
import {rewardStatusTarget,rewardStatusStorageReady,rewardStatusFinalFence,type RewardStatusEvidence,type RewardStatusFlags} from "./chatbot-reward-status-context";
import {pointDropStatusTarget,pointDropStatusStorageReady,pointDropStatusFinalFence,type PointDropStatusEvidence,type PointDropStatusFlags} from "./chatbot-point-drop-status-context";
import {counterMutationTarget,namedCounterMutationFlag,namedCounterMutationReady,readCounterMutationProof,counterMutationProofMatches,counterMutationFence,counterMutationHistoryRequestId,type CounterMutationProof} from "./chatbot-counter-command-mutation";
import {namedCounterCommandReady,namedCounterCommandTarget,readNamedCounterCommandEvidence,namedCounterCommandFinalFence,type NamedCounterCommandEvidence} from "./chatbot-counter-command-context";
import {chatbotPublicAggregateFinalFence,type PublicAggregateEvidence} from "./chatbot-public-aggregate-context";
import {CHATBOT_PUBLIC_AGGREGATE_VARIABLES,chatbotPublicAggregateVariables} from "./chatbot-commands";
import {CHATBOT_CALCULATION_VARIABLES} from "./chatbot-calculations";
import {compileManagedStreamRule,managedStreamRuleReady,type ManagedStreamFlags,type ManagedStreamRule} from "./twitch-managed-bot-stream-rules";
import {managedKeywordReplyFromFlow,managedKeywordAliasesFromFlow,serializeManagedCommandConfig,decodeManagedCommandConfig,MANAGED_KEYWORD_COOLDOWN_SECONDS} from "./twitch-managed-bot-keyword-replies";
import { MANAGED_VERIFIED_EPOCH_MATCH,type ManagedRegistrationEpochPair } from "./twitch-managed-bot-registration-recovery.ts";
/** Review-only 0058 managed command-mode activation and durable send fence.
 * No private active fields, Twitch chat writes, provider retries or runtime
 * dispatch here. Server-internal calls must already be site-authorized. */
import type {Env} from "../types/env";
import {isSiteId} from "./site-context";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {compileDraft} from "./chatbot-workspace";
import {CHATBOT_COMMAND_CLOCK_VARIABLES} from "./chatbot-command-clock";
import {chatbotTemplateVariableNames,type ChatbotConfig,type ChatbotCommand} from "./chatbot-commands";
import {managedRegistrationAvailability,reconcileManagedBotRegistration,managedReconciledEpoch,type ManagedRegistrationServiceEnv} from "./twitch-managed-bot-registration-service.ts";
import {readCurrentManagedRegistration,isManagedRegistrationCorrelationComplete} from "./twitch-managed-bot-registration-store.ts";
import type {ManagedRegistrationRecord} from "./twitch-managed-bot-registration.ts";
import {managedTimerFeatureReady,managedTimerActivityReady,managedTimerSupported,type ManagedTimerFlags} from "./twitch-managed-bot-timer-capability";
import {chatbotCommandStreamFinalFence,type ChatbotStreamContext} from "./chatbot-stream-context";
import {compileManagedKeywordGraph,compileManagedCommandFlow,managedCommandFlowTarget,managedKeywordRuleNeedsBalance,type ManagedKeywordRule,type ManagedCommandFlow} from "./twitch-managed-bot-keyword-flow";
import {CHATBOT_POINTS_BALANCE_LIMIT,type ChatbotLoyaltyPolicy} from "./chatbot-loyalty";
import {managedLoyaltyReady,type ManagedLoyaltyFlags} from "./twitch-managed-bot-loyalty-capability";
import {managedViewerRewardCommandId,managedViewerRewardsReady,MANAGED_VIEWER_REWARD_COMMANDS,MANAGED_VIEWER_REWARD_GLOBAL_COOLDOWN,MANAGED_VIEWER_REWARD_USER_COOLDOWN,type ManagedViewerRewardFlags} from "./twitch-managed-bot-viewer-rewards-capability";
import {managedCostCommandsReady,managedCostCommandFlag,managedCostHoldStoragePresent,managedSpendableBalanceSql,managedSpendableBalanceArgs,type ManagedCostCommandFlags} from "./twitch-managed-bot-cost-command-capability";
import {managedCommunityQueueFlag,managedCommunityQueueReady,managedCommunityQueueTarget,type ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";
import {targetedCommunityQueueFence,managedCommunityMutationBatch,type TargetedCommunityQueueProof} from "./community-participation";
import type {ChatbotModerationPolicy} from "./chatbot-moderation";
import {managedModerationDeleteAllowed,managedModerationDeletePolicy,normalizeManagedModerationDeleteActor,type ManagedModerationDeleteFlags} from "./twitch-managed-bot-moderation-delete-policy";
import {inspectManagedBotGrantProfile} from "./twitch-managed-bot-renewal";
import {createManagedBotOperatorGrantStore} from "./twitch-managed-bot-operator-store";
type DB=Env["DB"];
export type ManagedCommandEnv=MediaRequestFlags & PollVoteFlags & QuizAnswerFlags & RewardStatusFlags & PointDropStatusFlags & ManagedRegistrationServiceEnv & ManagedTimerFlags & ManagedLoyaltyFlags & ManagedViewerRewardFlags & ManagedCostCommandFlags & ManagedCommunityFlags & ManagedModerationDeleteFlags & ManagedStreamFlags & Pick<Env,"CREATOR_QUOTE_LIBRARY_READY"|"TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY"|"TWITCH_MANAGED_BOT_NAMED_COUNTER_READY"|"TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY"|"TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY"|"SITE_HOST_BINDINGS"|"SITE_TENANT_ADMIN_ENABLED"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY">;
const ID=/^[A-Za-z0-9_-]{1,128}$/u, USER=/^\d{1,32}$/u;
const MINUTE=60000,DAY=86400000,RETENTION=2*DAY,LEASE=30000;
const id=(value:unknown,re=ID):value is string=>typeof value==="string"&&re.test(value);
const clock=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-RETENTION;
const version=(value:unknown,minimum=1):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=minimum&&value<Number.MAX_SAFE_INTEGER;
export function managedCommandRuntimeAvailability(env:ManagedCommandEnv):"ready"|"disabled"|"configuration_invalid" {
 return env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY!=="enabled"?"disabled":managedRegistrationAvailability(env);
}
/** A retired platform app/bot must never be shown as eligible or dispatched
 * from an otherwise valid historical local provider binding. */
export function managedCommandBindingMatches(env:ManagedCommandEnv,r:Pick<ManagedRegistrationRecord,"clientId"|"botUserId"|"callback">):boolean{
 return r.clientId===env.TWITCH_CLIENT_ID&&r.botUserId===env.TWITCH_MANAGED_BOT_USER_ID&&r.callback===env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL;
}
/** One allowlist for activation, durable decoding and dispatch. Stream
 * evidence is resolved only after durable admission and fenced before send. */
const MANAGED_COMMAND_VARIABLES=new Set(["reward.status","pointdrop.status","user.follow_age","time.until","time.since",...CHATBOT_COMMAND_CLOCK_VARIABLES,...CHATBOT_CALCULATION_VARIABLES,...CHATBOT_PUBLIC_AGGREGATE_VARIABLES,"counter.value","user.display_name","user.roles","user.login","user.id","channel.id","command.invoked","commands.public","args.text","args.count","args.mention","random.dice","random.choice","channel.name","site.url","schedule.next","command.count","stream.game","stream.title","stream.category_id","stream.uptime","stream.uptime_human","stream.uptime_human_en"]);
import {selfFollowAgeLocalReady,selfFollowAgeEvidenceValid,type SelfFollowAgeEvidence} from "./twitch-managed-bot-followage";
import {compileManagedWelcomeRule,MANAGED_WELCOME_RECEIPT_ID,MANAGED_WELCOME_GLOBAL_COOLDOWN_SECONDS,MANAGED_WELCOME_USER_COOLDOWN_SECONDS,type ManagedWelcomeRule} from "./twitch-managed-bot-welcome";
export type ManagedDraftIssue=Readonly<{kind:"command"|"timer"|"flow"|"configuration";id?:string;reasons:readonly string[]}>;
function commandReasons(command:ChatbotCommand,loyaltyEnabled=false,costCommands=false):string[]{
 if(!command.enabled)return [];
 const reasons:string[]=[];
 if(command.pointsCost!==0&&(!costCommands||!loyaltyEnabled||chatbotTemplateVariableNames(command.template).has("points.balance")))reasons.push("points_cost");
 if(command.actionRef!==null&&!managedCommunityQueueTarget(command)&&!counterMutationTarget(command)&&!managedQuizTarget(command)&&!managedPollTarget(command)&&!managedMediaRequestTarget(command))reasons.push("special_action");
 if(chatbotPublicAggregateVariables(chatbotTemplateVariableNames(command.template)).length&&(command.pointsCost!==0||command.actionRef!==null))reasons.push("unsupported_variable");
 if(chatbotTemplateVariableNames(command.template).has("counter.value")&&!namedCounterCommandTarget(command))reasons.push("unsupported_variable");
 if(command.quoteBinding&&!quoteCommandTarget(command))reasons.push("unsupported_variable");
 if(command.rewardStatusDisclosure&&!rewardStatusTarget(command))reasons.push("unsupported_variable");
 if(command.pointDropStatusDisclosure&&!pointDropStatusTarget(command))reasons.push("unsupported_variable");
 if(command.replyMode!=="chat"&&command.replyMode!=="reply")reasons.push("reply_mode");
 if(command.template===null)reasons.push("missing_template");
 else if([...chatbotTemplateVariableNames(command.template)].some(name=>!MANAGED_COMMAND_VARIABLES.has(name)&&!(loyaltyEnabled&&name==="points.balance")&&!/^args\[[0-9]\]$/u.test(name)))reasons.push("unsupported_variable");
 return reasons;
}
export function managedCommandSupported(command:ChatbotCommand,loyaltyEnabled=false,costCommands=false):boolean{return commandReasons(command,loyaltyEnabled,costCommands).length===0;}
export function managedCommandNeedsStream(command:ChatbotCommand):boolean{
 const names=chatbotTemplateVariableNames(command.template);
 return command.availability!=="always"||names.has("stream.game")||names.has("stream.title")||names.has("stream.category_id")||names.has("stream.uptime")||names.has("stream.uptime_human")||names.has("stream.uptime_human_en");
}
/** One shared policy for the read-only compatibility report and the write gate.
 * Return only draft item IDs and fixed reason codes, never response text, tokens
 * or provider payloads. Disabled draft features do not block activation. */
async function inspectCommandConfig(raw:unknown,r:ManagedRegistrationRecord,revision:number,env:ManagedCommandEnv,now=Date.now()):Promise<{config:ChatbotConfig|null;keywordReplies:ManagedKeywordRule[];commandFlows:ManagedCommandFlow[];streamRules:ManagedStreamRule[];welcomeRule:ManagedWelcomeRule|null;moderation:ChatbotModerationPolicy|null;loyalty:ChatbotLoyaltyPolicy|null;viewerRewards:boolean;costCommands:boolean;issues:ManagedDraftIssue[]}>{
 const compiled=compileDraft(raw,{siteId:r.siteId,channelId:r.channelUserId,botUserId:r.botUserId},revision);
 if(!compiled.ok)return {config:null,keywordReplies:[],commandFlows:[],streamRules:[],welcomeRule:null,moderation:null,loyalty:null,viewerRewards:false,costCommands:false,issues:[{kind:"configuration",reasons:["invalid_draft"]}]};
 const d=compiled.draft,issues:ManagedDraftIssue[]=[];
 const costCommands=compiled.commands.commands.some(c=>c.enabled&&c.pointsCost>0)&&d.loyalty.enabled&&await managedCostCommandsReady(env);

 for(const t of d.timers)if(t.enabled&&(!managedTimerFeatureReady(env)||!managedTimerSupported(t,compiled.commands,managedTimerActivityReady(env))))issues.push({kind:"timer",id:t.id,reasons:[!managedTimerFeatureReady(env)?"timer_not_ready":t.activity&&!managedTimerActivityReady(env)?"timer_activity_not_ready":"unsupported_timer"]});
 const keywordReplies:ManagedKeywordRule[]=[],commandFlows:ManagedCommandFlow[]=[],streamRules:ManagedStreamRule[]=[];let welcomeRule:ManagedWelcomeRule|null=null;
 for(const f of d.flows){if(!f||typeof f!=="object"||(f as {enabled?:boolean}).enabled===true){
  const flowId=(f as {id?:unknown}|null)?.id,reply=managedKeywordReplyFromFlow(f)??managedKeywordAliasesFromFlow(f)??compileManagedKeywordGraph(f,{...compiled.commands,loyaltyEnabled:d.loyalty.enabled&&managedLoyaltyReady(env)});
  const graph=reply?null:compileManagedCommandFlow(f,compiled.commands);
  const stream=reply||graph?null:compileManagedStreamRule(f,compiled.commands);
  const welcome=reply||graph||stream?null:compileManagedWelcomeRule(f,compiled.commands);
  const rule=reply??graph??stream??welcome;
  if(!rule||welcomeRule&&(welcomeRule.id===rule.id||!!welcome)||welcome&&compiled.commands.commands.some(c=>c.id===MANAGED_WELCOME_RECEIPT_ID)||keywordReplies.some(x=>x.id===rule.id)||commandFlows.some(x=>x.id===rule.id||graph&&x.commandId===graph.commandId)||streamRules.some(x=>x.id===rule.id||stream&&x.type===stream.type)||compiled.commands.commands.some(x=>x.id===rule.id))
   issues.push({kind:"flow",...(id(flowId)?{id:flowId}:{}),reasons:["flow_not_supported"]});
  else if(graph)commandFlows.push(graph);else if(reply)keywordReplies.push(reply);else if(stream){
   if(await managedStreamRuleReady(env,r.siteId,r.channelUserId,r.channelConnectionId,stream.type))streamRules.push(stream);else issues.push({kind:"flow",...(id(flowId)?{id:flowId}:{}),reasons:["stream_flow_not_ready"]});
  }else if(welcome)welcomeRule=welcome;
 }}
 for(const c of compiled.commands.commands){const reasons=managedCommandFlowTarget(c,commandFlows)?[]:commandReasons(c,d.loyalty.enabled&&managedLoyaltyReady(env),costCommands);const queue=c.enabled?managedCommunityQueueTarget(c):null;
  if(queue&&(compiled.commands.prefix!=="!"||queue.channelId!==r.channelUserId||!await managedCommunityQueueReady(env,r.siteId,queue.channelId,queue.roundId,now,queue.operation,queue.kind)))reasons.push("community_queue_not_ready");
  if(c.enabled&&managedQuizTarget(c)&&(compiled.commands.prefix!=="!"||!await quizChatStorageReady(env,r.siteId)))reasons.push("quiz_chat_not_ready");
  if(c.enabled&&managedPollTarget(c)&&(compiled.commands.prefix!=="!"||!await pollChatStorageReady(env,r.siteId)))reasons.push("poll_chat_not_ready");
  if(c.enabled&&managedMediaRequestTarget(c)&&(compiled.commands.prefix!=="!"||!await mediaRequestStorageReady(env,r.siteId)))reasons.push("media_request_not_ready");
  if(c.enabled&&c.counterMutation&&(!namedCounterMutationFlag(env,r.siteId)||!await readCounterMutationProof(env,r.siteId,r.channelUserId,c)))reasons.push("named_counter_mutation_not_ready");
  if(c.enabled&&c.followAgeDisclosure&&!await selfFollowAgeLocalReady(env,r.siteId,r.channelUserId,r.channelConnectionId,now))reasons.push("self_followage_scope_not_ready");
  if(c.enabled&&c.counterBinding&&(!namedCounterCommandReady(env,r.siteId)||!await readNamedCounterCommandEvidence(env,r.siteId,c)))reasons.push("named_counter_not_ready");
  if(c.enabled&&c.quoteBinding&&(!quoteCommandReady(env,r.siteId)||!await readQuoteCommandEvidence(env,r.siteId,c)))reasons.push("quote_library_not_ready");
  if(c.enabled&&c.rewardStatusDisclosure&&(!d.loyalty.enabled||!d.viewerRewards.enabled||!await rewardStatusStorageReady(env,r.siteId)))reasons.push("reward_status_not_ready");
  if(c.enabled&&c.pointDropStatusDisclosure&&(!d.loyalty.enabled||!await pointDropStatusStorageReady(env,r.siteId)))reasons.push("point_drop_status_not_ready");
  if(reasons.length)issues.push({kind:"command",id:c.id,reasons});}
 let moderation=compiled.moderation.mode==="dry-run"&&compiled.moderation.rules.some(r=>r.enabled)?compiled.moderation:null;
 if(d.moderation.mode==="enforce"){
  let ready=false;
  if(managedModerationDeleteAllowed(env,r.siteId)&&managedModerationDeletePolicy(compiled.moderation)&&env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE==="d1"){
   try{const profile=await inspectManagedBotGrantProfile(env,await createManagedBotOperatorGrantStore(env.DB).read(),now);ready=profile.ready&&profile.profile==="moderation";}catch{/* disabled */}
  }
  if(ready)moderation=compiled.moderation;else issues.push({kind:"configuration",reasons:["moderation_enforce"]});
 }
 const loyalty=d.loyalty.enabled?d.loyalty:null;
 if(loyalty&&!managedLoyaltyReady(env))issues.push({kind:"configuration",reasons:["loyalty_not_ready"]});
 const viewerRewards=d.viewerRewards.enabled;
 if(viewerRewards&&(!await managedViewerRewardsReady(env)||compiled.commands.commands.some(c=>managedViewerRewardCommandId(c.id))))issues.push({kind:"configuration",reasons:["viewer_rewards_enabled"]});
 if(serializeManagedCommandConfig(compiled.commands,keywordReplies,moderation,loyalty,viewerRewards,costCommands,null,commandFlows,streamRules,welcomeRule).length>65536)issues.push({kind:"configuration",reasons:["config_too_large"]});
 return {config:issues.length?null:compiled.commands,keywordReplies,commandFlows,streamRules,welcomeRule,moderation,loyalty,viewerRewards,costCommands,issues};
}
/** Identical durable registration identity, grants, correlation and lease-
 * independent verified state; verified records can outlive setup lease.
 * Every execution read/reserve/claim re-evaluates this same SQL predicate. */
const LIVE=`r.state='verified' AND r.subscription_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 JOIN sites s ON s.id=t.site_id AND s.status='active'
 WHERE t.site_id=r.site_id AND t.broadcaster_id=r.channel_user_id AND ${MANAGED_VERIFIED_EPOCH_MATCH}
 AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>?
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=t.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=t.site_id)
 AND o.status='ready' AND o.verified_at<=? AND o.next_validation_due_at>? AND o.expires_at>?)`;
const live=(now:number)=>[now,now,now,Math.ceil((now+60000)/1000),now,now,now+60000] as const;
// Exact current pair, used in the activation write after reconciled GET and
// every subsequent runtime fence against the epoch pair read with the release.
const EXACT_CURRENT_PAIR=`EXISTS(SELECT 1 FROM twitch_managed_channel_generations g JOIN twitch_managed_bot_operator_grant o ON o.id=1
 WHERE g.site_id=r.site_id AND g.generation=? AND o.generation=?
 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id)`;
const pairValues=(p:ManagedRegistrationEpochPair)=>[p.channelGeneration,Number(p.operatorGeneration)] as const;
// D1 enforces SQLITE_LIMIT_EXPR_DEPTH=100. Combining all immutable fields,
// nested grant proofs and current pair into one correlated EXISTS exceeded
// that production limit after 0067. Keep two independent checks in the SAME
// atomic statement, joined by the exact unique registration/site identity.
// MATERIALIZED isolates the live query from the outer expression tree, even
// when the fence is embedded inside timer/moderation/loyalty statements.
// This changes query shape, not the live or compare-and-swap predicates.
const LIVE_REGISTRATION_CHECK=`EXISTS(WITH live_ready AS MATERIALIZED(SELECT r.attempt_id FROM twitch_managed_bot_registrations r WHERE r.site_id=? AND r.attempt_id=? AND ${LIVE}) SELECT 1 FROM live_ready)`;
const liveRegistrationValues=(r:ManagedRegistrationRecord,now:number)=>[r.siteId,r.attemptId,...live(now)] as const;

const EXACT_REG=`r.site_id=? AND r.attempt_id=? AND r.subscription_id=? AND r.version=? AND r.channel_connection_id=? AND r.channel_user_id=?
 AND r.channel_generation=? AND r.operator_generation=? AND r.bot_user_id=? AND r.client_id=? AND r.callback=? AND r.created_at_ms=? AND r.expires_at_ms=? AND r.updated_at_ms=?`;
const registrationValues=(r:ManagedRegistrationRecord)=>[r.siteId,r.attemptId,r.subscriptionId,r.version,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,r.updatedAtMs] as const;
function sameRegistration(a:ManagedRegistrationRecord,b:ManagedRegistrationRecord){return a.state===b.state&&JSON.stringify(registrationValues(a))===JSON.stringify(registrationValues(b));}
const JOIN=`JOIN twitch_managed_bot_registrations r ON r.site_id=a.site_id AND r.attempt_id=a.attempt_id AND r.subscription_id=a.subscription_id
 AND r.version=a.registration_version AND r.channel_connection_id=a.channel_connection_id AND r.channel_user_id=a.channel_user_id
 AND r.channel_generation=a.channel_generation AND r.operator_generation=a.operator_generation AND r.bot_user_id=a.bot_user_id AND r.client_id=a.client_id AND r.callback=a.callback`;
type ActivationRow={siteId:string;attemptId:string;subscriptionId:string;channelConnectionId:string;channelUserId:string;channelGeneration:string;operatorGeneration:string;botUserId:string;clientId:string;callback:string;registrationVersion:number;activationVersion:number;draftRevision:number;configJson:string;paused:number;activatedAtMs:number;updatedAtMs:number};
const COLS=`a.site_id AS siteId,a.attempt_id AS attemptId,a.subscription_id AS subscriptionId,a.channel_connection_id AS channelConnectionId,a.channel_user_id AS channelUserId,
 a.channel_generation AS channelGeneration,a.operator_generation AS operatorGeneration,a.bot_user_id AS botUserId,a.client_id AS clientId,a.callback,a.registration_version AS registrationVersion,
 a.activation_version AS activationVersion,a.draft_revision AS draftRevision,a.compiled_commands_json AS configJson,a.paused,a.activated_at_ms AS activatedAtMs,a.updated_at_ms AS updatedAtMs`;
type ActiveRow=ActivationRow&{createdAtMs:number;expiresAtMs:number;registrationUpdatedAtMs:number;currentChannelGeneration:string;currentOperatorGeneration:string};
export type ManagedCommandActivation=Readonly<{registration:ManagedRegistrationRecord;activationVersion:number;draftRevision:number;config:ChatbotConfig;keywordReplies:readonly ManagedKeywordRule[];commandFlows:readonly ManagedCommandFlow[];streamRules:readonly ManagedStreamRule[];welcomeRule?:ManagedWelcomeRule;moderation:ChatbotModerationPolicy|null;moderationDeleteActor:ManagedLifecycleActor|null;loyalty:ChatbotLoyaltyPolicy|null;viewerRewards:boolean;costCommands:boolean;activatedAtMs:number;updatedAtMs:number}>;
const trusted=new WeakMap<ManagedCommandActivation,{json:string;pair:ManagedRegistrationEpochPair}>();
/** 0071 escrow deliberately supports original verified grant epochs only. */
export function managedCostCommandEpochOriginal(a:ManagedCommandActivation):boolean{
 const p=trusted.get(a)?.pair;
 return !!p&&p.channelGeneration===a.registration.channelGeneration&&p.operatorGeneration===a.registration.operatorGeneration;
}

function deepFreeze<T>(value:T):T{
 if(value&&typeof value==="object"){for(const child of Object.values(value))deepFreeze(child);Object.freeze(value);}return value;
}
function decodeActive(a:ActiveRow):ManagedCommandActivation|null{
 try{
  if(a.paused!==0||!version(a.activationVersion)||!version(a.draftRevision)||!version(a.registrationVersion)||!clock(a.activatedAtMs)||a.activatedAtMs!==a.updatedAtMs||typeof a.configJson!=="string"||a.configJson.length>65536)return null;
  const compiled=decodeManagedCommandConfig(JSON.parse(a.configJson));
  if(!compiled||compiled.config.siteId!==a.siteId||compiled.config.channelId!==a.channelUserId||compiled.config.botUserId!==a.botUserId||compiled.config.revision!==a.draftRevision||!compiled.config.enabled||compiled.config.commands.some(c=>!managedCommandSupported(c,!!compiled.loyalty,compiled.costCommands)&&!managedCommandFlowTarget(c,compiled.commandFlows))||compiled.config.automationUserIds.length!==0||compiled.config.commands.some(c=>{const target=c.enabled?managedCommunityQueueTarget(c):null;return !!target&&(compiled.config.prefix!=="!"||target.channelId!==a.channelUserId)||c.enabled&&(!!managedQuizTarget(c)||!!managedPollTarget(c)||managedMediaRequestTarget(c))&&compiled.config.prefix!=="!";} ))return null;
  const registration:ManagedRegistrationRecord=Object.freeze({schema:1,siteId:a.siteId,attemptId:a.attemptId,subscriptionId:a.subscriptionId,channelConnectionId:a.channelConnectionId,channelUserId:a.channelUserId,channelGeneration:a.channelGeneration,operatorGeneration:a.operatorGeneration,botUserId:a.botUserId,clientId:a.clientId,callback:a.callback,version:a.registrationVersion,state:"verified",createdAtMs:a.createdAtMs,expiresAtMs:a.expiresAtMs,updatedAtMs:a.registrationUpdatedAtMs});
  const result=Object.freeze({registration,activationVersion:a.activationVersion,draftRevision:a.draftRevision,config:deepFreeze(compiled.config),keywordReplies:deepFreeze(compiled.keywordReplies),commandFlows:deepFreeze(compiled.commandFlows),streamRules:deepFreeze(compiled.streamRules),...(compiled.welcomeRule?{welcomeRule:deepFreeze(compiled.welcomeRule)}:{}),moderation:deepFreeze(compiled.moderation),moderationDeleteActor:deepFreeze(compiled.moderationDeleteActor),loyalty:deepFreeze(compiled.loyalty),viewerRewards:compiled.viewerRewards,costCommands:compiled.costCommands,activatedAtMs:a.activatedAtMs,updatedAtMs:a.updatedAtMs});
  const currentPair={channelGeneration:a.currentChannelGeneration,operatorGeneration:a.currentOperatorGeneration};
  if(!/^[0-9a-f]{32}$/u.test(currentPair.channelGeneration)||!(/^[1-9]\d{0,15}$/u.test(currentPair.operatorGeneration)&&Number.isSafeInteger(Number(currentPair.operatorGeneration))))return null;
  trusted.set(result,{json:a.configJson,pair:Object.freeze(currentPair)});return result;
 }catch{return null;}
}
/** Only the explicitly resolved site and its current active registration
 * can enter the runtime. No API/provider calls or writes in lookup. */
async function lookupManagedCommandActivation(db:DB,siteId:string,now:number):Promise<ManagedCommandActivation|null>{
 const row=await db.prepare(`SELECT ${COLS},r.created_at_ms AS createdAtMs,r.expires_at_ms AS expiresAtMs,r.updated_at_ms AS registrationUpdatedAtMs,
   (SELECT g.generation FROM twitch_managed_channel_generations g WHERE g.site_id=r.site_id) AS currentChannelGeneration,
   (SELECT CAST(o.generation AS TEXT) FROM twitch_managed_bot_operator_grant o WHERE o.id=1) AS currentOperatorGeneration
   FROM twitch_managed_chatbot_command_activations a ${JOIN} WHERE a.site_id=? AND a.paused=0 AND a.activated_at_ms<=? AND ${LIVE}`)
   .bind(siteId,now,...live(now)).first<ActiveRow>();
 return row?decodeActive(row):null;
}
export async function readManagedCommandActivation(db:DB,siteId:string,now=Date.now()):Promise<ManagedCommandActivation|null>{
 if(!isSiteId(siteId)||!clock(now))return null;
 try{return await lookupManagedCommandActivation(db,siteId,now);}catch{return null;}
}
// The HTTP membership gate supplies the verified session hash, never a
// caller-selected actor or another session for the same user. A logout,
// expiry, role change or site/member revocation racing provider reconciliation
// must prevent the resulting CAS, including on the first site.
export type ManagedCommandActor=ManagedLifecycleActor;
function adminFence(env:ManagedCommandEnv,siteId:string,actor:ManagedCommandActor|undefined,now:number){
 // Internal fixture/compatibility callers without an HTTP actor are
 // accepted only when membership enforcement is off; the route always
 // supplies an actor and the same fence also checks the verified domain.
 return actor===undefined?{sql:"1",values:[]}:managedLifecycleRequestFence(env,siteId,actor,now);
}
async function adminStillAllowed(env:ManagedCommandEnv,siteId:string,actor:ManagedCommandActor|undefined,now:number):Promise<boolean>{
 if(actor===undefined)return env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled";
 if(!actor||typeof actor.userId!=="string"||!actor.userId||typeof actor.sessionHash!=="string"||!actor.sessionHash)return false;
 const authorization=adminFence(env,siteId,actor,now);
 return !!await env.DB.prepare("SELECT 1 AS authorized WHERE "+authorization.sql).bind(...authorization.values).first();
}
async function siteActive(db:DB,siteId:string):Promise<boolean>{
 return !!await db.prepare("SELECT 1 AS active FROM sites WHERE id=? AND status='active'").bind(siteId).first();
}
async function rawRead(db:DB,siteId:string):Promise<ActivationRow|null>{
 return db.prepare("SELECT "+COLS+" FROM twitch_managed_chatbot_command_activations a JOIN sites s ON s.id=a.site_id AND s.status='active' WHERE a.site_id=?").bind(siteId).first<ActivationRow>();
}
// Emergency control is independent from draft/config decoding, credentials,
// provider evidence, and correlation tables. Keep the SELECT minimal: no
// command text or grant proofs are required to stop this tenant's release.
type ControlRow=Pick<ActivationRow,"siteId"|"activationVersion"|"draftRevision"|"paused"|"updatedAtMs"|"clientId"|"botUserId"|"callback">;
async function rawControlRead(db:DB,siteId:string):Promise<ControlRow|null>{
 const row=await db.prepare(`SELECT a.site_id AS siteId,a.activation_version AS activationVersion,a.draft_revision AS draftRevision,a.paused,a.updated_at_ms AS updatedAtMs,
 a.client_id AS clientId,a.bot_user_id AS botUserId,a.callback FROM twitch_managed_chatbot_command_activations a JOIN sites s ON s.id=a.site_id AND s.status='active' WHERE a.site_id=?`).bind(siteId).first<ControlRow>();
 if(row&&(row.siteId!==siteId||!version(row.activationVersion)||!version(row.draftRevision)||(row.paused!==0&&row.paused!==1)||!clock(row.updatedAtMs)))throw Error("INVALID_MANAGED_CONTROL_ROW");
 return row;
}
type DraftRow={draftRevision:number;draftJson:string};
async function draftRead(db:DB,siteId:string):Promise<DraftRow|null>{
 return db.prepare("SELECT c.draft_revision AS draftRevision,c.draft_json AS draftJson FROM chatbot_configs c JOIN sites s ON s.id=c.site_id AND s.status='active' WHERE c.site_id=?").bind(siteId).first<DraftRow>();
}
export type ManagedCommandStatus=Readonly<{status:"active"|"paused"|"unavailable";active:boolean;paused:boolean;activationVersion:number;draftRevision:number;activeRevision:number|null;code:string;canActivate:boolean;eligibilityCode:string;issues:readonly ManagedDraftIssue[]}>;
const status=(code:string,d:DraftRow|null=null,a:Pick<ActivationRow,"activationVersion"|"draftRevision"|"paused">|null=null,active=false,canActivate=false,eligibilityCode=code,issues:readonly ManagedDraftIssue[]=[]):ManagedCommandStatus=>Object.freeze({code,canActivate,eligibilityCode,issues,status:active?"active":a?.paused===1?"paused":"unavailable",active,paused:a?.paused!==0,activationVersion:a?.activationVersion??0,draftRevision:d?.draftRevision??0,activeRevision:a?.draftRevision??null});
/** Stored unpaused is NOT proof of eligibility; stale bindings report active
 * false, while pause remains possible against the persisted version. */
export async function readManagedCommandActivationStatus(env:ManagedCommandEnv,siteId:string,now=Date.now()):Promise<ManagedCommandStatus>{
 if(!isSiteId(siteId)||!clock(now))return status("invalid");
 if(!managedTenantRuntimeAllowed(env,siteId))return status("disabled");
 let a:ControlRow|null=null,d:DraftRow|null=null;
 try{
  if(!await siteActive(env.DB,siteId))return status("invalid");
  if(env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled")a=await rawControlRead(env.DB,siteId);
  d=await draftRead(env.DB,siteId);
  if(env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY!=="enabled")return status("disabled",d,a);
  const gate=managedCommandRuntimeAvailability(env);if(gate!=="ready")return status(gate,d,a);
  const current=await readCurrentManagedRegistration(env.DB,siteId);if(!current.ok)return status("storage_unavailable",d,a);
  // Probe the actual correlation tables on the local status path; missing
  // review-only schema is unavailable, rather than a misleading inactive.
  await env.DB.prepare("SELECT (SELECT count(*) FROM twitch_managed_registration_challenge_proofs WHERE site_id=?) AS challengeCount,(SELECT count(*) FROM twitch_managed_registration_revocation_proofs WHERE site_id=?) AS revocationCount,(SELECT count(*) FROM twitch_managed_registration_conflicts WHERE site_id=?) AS conflictCount").bind(siteId,siteId,siteId).first();
  // Strict lookup compiles the full SQL LIVE fence even if no activation
  // row exists, exposing missing tables/columns as storage_unavailable.
  const exact=await lookupManagedCommandActivation(env.DB,siteId,now);
  const r=current.record;
  let reason="registration_not_ready",issues:ManagedDraftIssue[]=[];
  if(!d||!version(d.draftRevision))reason="no_draft";
  else if(r?.state==="verified"&&managedCommandBindingMatches(env,r)&&await isManagedRegistrationCorrelationComplete(env.DB,r,now)){
   try{const inspected=await inspectCommandConfig(JSON.parse(d.draftJson),r,d.draftRevision,env,now);issues=inspected.issues;reason=inspected.config!==null?"ready":"unsupported_draft";}catch{reason="unsupported_draft";issues=[{kind:"configuration",reasons:["invalid_draft"]}];}
  }
  if(exact?.costCommands&&!managedCostCommandEpochOriginal(exact)){reason="unsupported_draft";issues=[...issues,{kind:"configuration",reasons:["points_cost"]}];}
  const eligible=reason==="ready";
  if(!a)return status(eligible?"not_activated":reason,d,null,false,eligible,reason,issues);
  if(a.paused===1)return status(eligible?"paused":reason,d,a,false,eligible,reason,issues);
  if(!managedCommandBindingMatches(env,a))return status("connection_changed",d,a,false,eligible,reason,issues);
  const deleteCurrent=exact?.moderation?.mode!=="enforce"||!!exact.moderationDeleteActor&&managedModerationDeleteAllowed(env,siteId)&&await adminStillAllowed(env,siteId,exact.moderationDeleteActor,now);
  const active=!!exact&&deleteCurrent&&exact.activationVersion===a.activationVersion&&exact.draftRevision===a.draftRevision;
  return status(active?"active":"connection_changed",d,a,active,eligible&&(!active||a.draftRevision!==d?.draftRevision),active&&a.draftRevision===d?.draftRevision&&eligible?"already_active":reason,issues);
 // The local control tuple was already verified by its independent SELECT.
 // A broken eligibility read does not prove a running connection, but must
 // not erase the only version against which the unsafe release can be paused.
 }catch{return status("storage_unavailable",d,a);}
}
export async function activateManagedCommands(env:ManagedCommandEnv,siteId:string,expectedDraftRevision:number,expectedActivationVersion:number,now=Date.now(),actor?:ManagedCommandActor,confirmedModerationDelete=false):Promise<ManagedCommandStatus>{
 if(!isSiteId(siteId)||!clock(now)||!version(expectedDraftRevision)||!version(expectedActivationVersion,0))return status("invalid");
 if(!managedTenantRuntimeAllowed(env,siteId))return status("disabled");
 const gate=managedCommandRuntimeAvailability(env);if(gate!=="ready")return status(gate);
 const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
 try{
  if(!await siteActive(env.DB,siteId))return status("invalid");
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  const d=await draftRead(env.DB,siteId),previous=await rawRead(env.DB,siteId);
  if(!d||d.draftRevision!==expectedDraftRevision||(previous?.activationVersion??0)!==expectedActivationVersion)return status("revision_conflict",d,previous);
  const current=await readCurrentManagedRegistration(env.DB,siteId);
  if(!current.ok)return status("storage_unavailable",d,previous);
  const r=current.record;
  if(!r||r.state!=="verified"||!r.subscriptionId||!managedCommandBindingMatches(env,r))return status("registration_not_ready",d,previous);
  let raw:unknown;try{raw=JSON.parse(d.draftJson);}catch{return status("unsupported_draft",d,previous);}
  const inspected=await inspectCommandConfig(raw,r,d.draftRevision,env,actualNow()),config=inspected.config;
  if(!config)return status("unsupported_draft",d,previous,false,false,"unsupported_draft",inspected.issues);
  const deleteActor=inspected.moderation?.mode==="enforce"&&confirmedModerationDelete===true?normalizeManagedModerationDeleteActor(actor,siteId):null;
  if(inspected.moderation?.mode==="enforce"&&!deleteActor||confirmedModerationDelete===true&&!deleteActor)return status("unsupported_draft",d,previous,false,false,"unsupported_draft",[{kind:"configuration",reasons:["moderation_enforce"]}]);
  const configJson=serializeManagedCommandConfig(config,inspected.keywordReplies,inspected.moderation,inspected.loyalty,inspected.viewerRewards,inspected.costCommands,deleteActor,inspected.commandFlows,inspected.streamRules,inspected.welcomeRule);
  if(configJson.length>65536)return status("unsupported_draft",d,previous);
  // Repeating the exact already-active revision is an idempotent no-op.
  // Advancing its version without a change would invalidate live timers
  // and pending commands for the same draft even though nothing was edited.
  if(previous?.paused===0&&previous.draftRevision===expectedDraftRevision&&(!deleteActor||previous.configJson===configJson)){
   const current=await readManagedCommandActivationStatus(env,siteId,actualNow());
   if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
   if(current.activationVersion!==expectedActivationVersion||current.draftRevision!==expectedDraftRevision)
    return status("revision_conflict",await draftRead(env.DB,siteId),await rawRead(env.DB,siteId));
   if(current.active&&current.activeRevision===expectedDraftRevision&&current.eligibilityCode==="already_active")
    return Object.freeze({...current,code:"already_active"});
  }
  // No provider subscription mutation: exact fresh provider GET and both
  // validated grants are independently checked by the registration service.
  const stillAuthorized=actor?()=>adminStillAllowed(env,siteId,actor,actualNow()):undefined;
  const verified=await reconcileManagedBotRegistration(env,siteId,actualNow(),stillAuthorized,actor);
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  if(verified.code!=="provider_enabled")return status(verified.code,d,previous);
  const verifiedEpoch=managedReconciledEpoch(verified);if(!verifiedEpoch)return status("connection_changed",d,previous);
  const latest=await readCurrentManagedRegistration(env.DB,siteId);
  if(!latest.ok)return status("storage_unavailable",d,previous);
  if(!latest.record||!sameRegistration(r,latest.record))return status("connection_changed",d,previous);
  const at=actualNow();if(!clock(at))return status("invalid",d,previous);
  if(!managedTenantRuntimeAllowed(env,siteId)||managedCommandRuntimeAvailability(env)!=="ready"||!managedCommandBindingMatches(env,r))return status("connection_changed",d,previous);
  if(deleteActor&&(!managedModerationDeleteAllowed(env,siteId)||verifiedEpoch.channelGeneration!==r.channelGeneration||verifiedEpoch.operatorGeneration!==r.operatorGeneration))return status("unsupported_draft",d,previous);
  if(inspected.costCommands&&(!await managedCostCommandsReady(env)||verifiedEpoch.channelGeneration!==r.channelGeneration||verifiedEpoch.operatorGeneration!==r.operatorGeneration))return status("unsupported_draft",d,previous);
  if(inspected.viewerRewards&&!await managedViewerRewardsReady(env))return status("unsupported_draft",d,previous);
  for(const c of config.commands){const target=c.enabled?managedCommunityQueueTarget(c):null;if(target&&!await managedCommunityQueueReady(env,siteId,target.channelId,target.roundId,at,target.operation,target.kind))return status("unsupported_draft",d,previous);}
  if(config.commands.some(c=>c.enabled&&managedQuizTarget(c))&&!await quizChatStorageReady(env,siteId))return status("unsupported_draft",d,previous);
  if(config.commands.some(c=>c.enabled&&managedPollTarget(c))&&!await pollChatStorageReady(env,siteId))return status("unsupported_draft",d,previous);
  if(config.commands.some(c=>c.enabled&&managedMediaRequestTarget(c))&&!await mediaRequestStorageReady(env,siteId))return status("unsupported_draft",d,previous);
  const authorization=adminFence(env,siteId,actor,at),newVersion=expectedActivationVersion+1;
  const insert=await env.DB.prepare(`INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,? WHERE EXISTS(SELECT 1 FROM twitch_managed_bot_registrations r WHERE ${EXACT_REG} AND ${EXACT_CURRENT_PAIR}) AND ${LIVE_REGISTRATION_CHECK}
   AND ${authorization.sql}
   AND EXISTS(SELECT 1 FROM chatbot_configs WHERE site_id=? AND draft_revision=? AND draft_json=?)
   AND ((?=0 AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations WHERE site_id=?))
    OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations WHERE site_id=? AND activation_version=?))
   ON CONFLICT(site_id) DO UPDATE SET attempt_id=excluded.attempt_id,subscription_id=excluded.subscription_id,registration_version=excluded.registration_version,
   activation_version=excluded.activation_version,draft_revision=excluded.draft_revision,channel_connection_id=excluded.channel_connection_id,channel_user_id=excluded.channel_user_id,
   channel_generation=excluded.channel_generation,operator_generation=excluded.operator_generation,bot_user_id=excluded.bot_user_id,client_id=excluded.client_id,callback=excluded.callback,
   compiled_commands_json=excluded.compiled_commands_json,paused=0,activated_at_ms=excluded.activated_at_ms,updated_at_ms=excluded.updated_at_ms
   WHERE twitch_managed_chatbot_command_activations.activation_version=?`)
   .bind(siteId,r.attemptId,r.subscriptionId,r.version,newVersion,d.draftRevision,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,configJson,at,at,
    ...registrationValues(r),...pairValues(verifiedEpoch),...liveRegistrationValues(r,at),...authorization.values,siteId,d.draftRevision,d.draftJson,expectedActivationVersion,siteId,siteId,expectedActivationVersion,expectedActivationVersion).run();
  if(insert.meta.changes!==1)return await adminStillAllowed(env,siteId,actor,actualNow())?status("revision_conflict",await draftRead(env.DB,siteId),await rawRead(env.DB,siteId)):status("authorization_changed");
  const read=await readManagedCommandActivationStatus(env,siteId,actualNow());
  // A concurrent newer activation may already be visible. Never report that
  // different snapshot as success for this request's exact CAS.
  if(read.active&&(read.activationVersion!==newVersion||read.activeRevision!==expectedDraftRevision))return status("revision_conflict",await draftRead(env.DB,siteId),await rawRead(env.DB,siteId));
  return read;
 }catch{return status("storage_unavailable");}
}
export async function pauseManagedCommands(env:ManagedCommandEnv,siteId:string,expectedActivationVersion:number,now=Date.now(),actor?:ManagedCommandActor):Promise<ManagedCommandStatus>{
 if(!isSiteId(siteId)||!clock(now)||!version(expectedActivationVersion))return status("invalid");
 if(!managedTenantRuntimeAllowed(env,siteId))return status("disabled");
 if(env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return status("disabled");
 const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
 try{
  if(!await siteActive(env.DB,siteId))return status("invalid");
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  const a=await rawControlRead(env.DB,siteId);
  if(!a||a.activationVersion!==expectedActivationVersion||now<a.updatedAtMs)return status("revision_conflict",null,a);
  const pausedVersion=a.paused===1?expectedActivationVersion:expectedActivationVersion+1;
  if(a.paused===0){
   const authorization=adminFence(env,siteId,actor,actualNow());
   const changed=await env.DB.prepare("UPDATE twitch_managed_chatbot_command_activations SET paused=1,activation_version=activation_version+1,updated_at_ms=? WHERE site_id=? AND activation_version=? AND paused=0 AND updated_at_ms=? AND EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active') AND "+authorization.sql)
    .bind(now,siteId,expectedActivationVersion,a.updatedAtMs,siteId,...authorization.values).run();
   if(changed.meta.changes!==1)return await adminStillAllowed(env,siteId,actor,actualNow())?status("revision_conflict",null,await rawControlRead(env.DB,siteId)):status("authorization_changed");
  }
  // Optional local eligibility is informative only; it cannot undo the
  // pause or hide its durable control state if a correlation/draft read fails.
  const read=await readManagedCommandActivationStatus(env,siteId,actualNow());
  const persisted=await rawControlRead(env.DB,siteId);
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  if(!persisted||persisted.paused!==1||persisted.activationVersion!==pausedVersion||persisted.draftRevision!==a.draftRevision||persisted.updatedAtMs!==(a.paused===1?a.updatedAtMs:now))return status("revision_conflict",null,persisted);
  // A concurrent newer release is never presented as this request's paused
  // state. If the optional projection is unavailable, the exact control
  // tuple alone proves local pause, not provider readiness or reactivation.
  if(read.paused&&read.activationVersion===pausedVersion&&read.activeRevision===persisted.draftRevision)return Object.freeze({...read,code:"paused",status:"paused",active:false,paused:true});
  return status("paused",null,persisted,false,false,"storage_unavailable");
 }catch{return status("storage_unavailable");}
}

/** Number of prior confirmed managed sends for this command and active
 * draft/channel lineage within the known two-day receipt retention.
 * Missing storage, overflow or unauthenticated activation returns unknown. */
export async function readManagedCommandCount(db:DB,a:ManagedCommandActivation,commandId:string,now:number):Promise<number|undefined>{
 if(!trusted.has(a)||!clock(now)||!a.config.commands.some(c=>c.id===commandId&&c.enabled))return;
 try{
  const result=await db.prepare(`SELECT count(*) AS total FROM (
   SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND channel_user_id=? AND attempt_id=? AND draft_revision=? AND command_id=?
   AND state='sent' AND reserved_at_ms>=? AND reserved_at_ms<=? AND finalized_at_ms<=? LIMIT 4001
  )`).bind(a.registration.siteId,a.registration.channelUserId,a.registration.attemptId,a.draftRevision,commandId,now-RETENTION,now,now).first<{total:number}>();
  if(result&&Number.isSafeInteger(result.total)&&result.total>=0&&result.total<=4000)return result.total;
 }catch{return;}
}
// Durable admission and one-shot provider-send reservation. Never persist
// user text, rendered replies, credentials or provider response bodies.
type EventMeta=Readonly<{messageId:string;deliveryId:string;userId:string;occurredAtMs:number}>;
type CommandMeta=Readonly<{commandId:string;globalCooldownSeconds:number;userCooldownSeconds:number}>;
export type ManagedCommandSendReservation=Readonly<{siteId:string;channelUserId:string;messageId:string;deliveryId:string;attemptId:string;activationVersion:number;draftRevision:number;commandId:string;userId:string;nonce:string;reservedAtMs:number;leaseUntilMs:number}>;
type ReserveResult=Readonly<{ok:true;reservation:ManagedCommandSendReservation}>|Readonly<{ok:false;code:string}>;
const reservations=new WeakMap<ManagedCommandSendReservation,ManagedCommandActivation>();
const deny=(code:string):ReserveResult=>Object.freeze({ok:false,code});
const exactActivation=`(EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations a ${JOIN} WHERE a.site_id=? AND a.activation_version=? AND a.draft_revision=? AND a.paused=0
 AND a.activated_at_ms=? AND a.updated_at_ms=? AND a.compiled_commands_json=? AND ${EXACT_REG} AND ${EXACT_CURRENT_PAIR}) AND ${LIVE_REGISTRATION_CHECK})`;
function exactActivationValues(a:ManagedCommandActivation,now:number){
 const proof=trusted.get(a)!;
 return [a.registration.siteId,a.activationVersion,a.draftRevision,a.activatedAtMs,a.updatedAtMs,proof.json,...registrationValues(a.registration),...pairValues(proof.pair),...liveRegistrationValues(a.registration,now)] as const;
}
/** Site-internal exact parent activation fence shared by independent managed
 * timer storage. Only an immutable verified snapshot from our own reader may
 * build this predicate; a fabricated caller object always fails closed. */
export function managedCommandActivationFence(a:ManagedCommandActivation,now:number){
 if(!trusted.has(a)||!clock(now)||!isSiteId(a.registration.siteId))return {sql:"0",values:[] as readonly unknown[]};
 return {sql:exactActivation,values:exactActivationValues(a,now)};
}

/** Standalone MATERIALIZED checks for the reviewed moderation envelope.
 * Do not nest the long verified epoch predicate under an extra EXISTS: D1
 * enforces SQLITE_LIMIT_EXPR_DEPTH=100. Both CTEs remain in the same SQL CAS. */
export function managedModerationActivationCTEs(a:ManagedCommandActivation,now:number):{ctes:string;values:readonly unknown[]}|null{
 const proof=trusted.get(a);if(!proof||!clock(now)||!isSiteId(a.registration.siteId))return null;
 const r=a.registration;
 return {ctes:`moderation_exact AS MATERIALIZED(SELECT 1 FROM twitch_managed_chatbot_command_activations a ${JOIN}
 WHERE a.site_id=? AND a.activation_version=? AND a.draft_revision=? AND a.paused=0 AND a.activated_at_ms=? AND a.updated_at_ms=? AND a.compiled_commands_json=? AND ${EXACT_REG} AND ${EXACT_CURRENT_PAIR}),
 moderation_live AS MATERIALIZED(SELECT 1 FROM twitch_managed_bot_registrations r WHERE r.site_id=? AND r.attempt_id=? AND ${LIVE})`,
 values:[r.siteId,a.activationVersion,a.draftRevision,a.activatedAtMs,a.updatedAtMs,proof.json,...registrationValues(r),...pairValues(proof.pair),...liveRegistrationValues(r,now)]};
}

function eventValid(a:ManagedCommandActivation,e:EventMeta,now:number){
 return trusted.has(a)&&clock(now)&&!!e&&id(e.messageId)&&id(e.deliveryId)&&id(e.userId,USER)&&e.userId!==a.registration.botUserId&&clock(e.occurredAtMs)&&e.occurredAtMs>=a.activatedAtMs&&e.occurredAtMs<=now&&now-e.occurredAtMs<=MINUTE;
}
function nonce(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");}
const RECEIPT_LIMIT=`(SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND reserved_at_ms>=?)<2000`;
/** Store the decision not to send; duplicate, unavailable or excess activity
 * cannot create a provider effect. Accepted ignored rows retain no command. */
export async function recordManagedCommandReceipt(db:DB,a:ManagedCommandActivation,e:EventMeta,now=Date.now()):Promise<boolean>{
 if(!eventValid(a,e,now))return false;
 const r=a.registration,key=nonce();
 try{
  const result=await db.prepare(`INSERT INTO twitch_managed_chatbot_command_receipts(site_id,channel_user_id,message_id,delivery_id,attempt_id,activation_version,draft_revision,nonce,user_id,command_id,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms)
   SELECT ?,?,?,?,?,?,?,?,?,NULL,'ignored',?,?,?,?,? WHERE ${exactActivation} AND ${RECEIPT_LIMIT} ON CONFLICT DO NOTHING RETURNING nonce,state`)
   .bind(r.siteId,r.channelUserId,e.messageId,e.deliveryId,r.attemptId,a.activationVersion,a.draftRevision,key,e.userId,e.occurredAtMs,now,now+LEASE,now+RETENTION,now,...exactActivationValues(a,now),r.siteId,now-DAY).first<{nonce:string;state:string}>();
  return result?.nonce===key&&result.state==="ignored";
 }catch{return false;}
}
export async function reserveManagedCommandSend(db:DB,a:ManagedCommandActivation,e:EventMeta,c:CommandMeta,now=Date.now()):Promise<ReserveResult>{
 if(!eventValid(a,e,now)||!c)return deny("invalid");
 const native=a.config.commands.find(x=>x.id===c.commandId&&x.enabled);
 const keyword=a.keywordReplies.find(x=>x.id===c.commandId);
 const builtin=a.viewerRewards&&!!a.loyalty&&managedViewerRewardCommandId(c.commandId);
 const welcome=a.welcomeRule&&c.commandId===MANAGED_WELCOME_RECEIPT_ID&&e.userId!==a.registration.channelUserId;
 const command=welcome?{id:MANAGED_WELCOME_RECEIPT_ID,globalCooldownSeconds:MANAGED_WELCOME_GLOBAL_COOLDOWN_SECONDS,userCooldownSeconds:MANAGED_WELCOME_USER_COOLDOWN_SECONDS}:builtin?{id:c.commandId,globalCooldownSeconds:MANAGED_VIEWER_REWARD_GLOBAL_COOLDOWN,userCooldownSeconds:MANAGED_VIEWER_REWARD_USER_COOLDOWN}:native&&(managedCommandSupported(native,!!a.loyalty,a.costCommands)||managedCommandFlowTarget(native,a.commandFlows))?native:keyword?{id:keyword.id,globalCooldownSeconds:MANAGED_KEYWORD_COOLDOWN_SECONDS,userCooldownSeconds:MANAGED_KEYWORD_COOLDOWN_SECONDS}:null;
 if(!command||command.globalCooldownSeconds!==c.globalCooldownSeconds||command.userCooldownSeconds!==c.userCooldownSeconds)return deny("invalid");
 const r=a.registration,key=nonce();
 try{
  // Atomic reservation serializes every cooldown/budget/dedup check across
  // isolates. A denied command is durably ignored in the same statement.
  // Welcome observes normal chat, not only explicit command occurrences:
  // a known ineligible welcome creates no ignored receipt, otherwise a busy
  // room could exhaust the shared daily receipt quota with ordinary messages.
  // Any reserved/sending/uncertain/sent welcome still consumes its stable
  // durable receipt; a duplicate can never replay a provider effect.
  // Indexed per-rule and viewer cooldown checks precede aggregate counts.
  const result=await db.prepare(`WITH allowed AS MATERIALIZED(SELECT CASE WHEN
   NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND channel_user_id=? AND command_id=? AND reserved_at_ms>?)
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND channel_user_id=? AND command_id=? AND user_id=? AND reserved_at_ms>?)
   AND (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND command_id IS NOT NULL AND reserved_at_ms>=?)<10
   AND (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND command_id IS NOT NULL AND reserved_at_ms>=?)<500
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND state='rate_limited' AND finalized_at_ms>=?)
   ${builtin?`AND (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND command_id IN ('builtin-viewer-reward-pont','builtin-viewer-reward-catalog','builtin-viewer-reward-redeem') AND reserved_at_ms>=?)<100
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND user_id=? AND command_id IN ('builtin-viewer-reward-pont','builtin-viewer-reward-catalog','builtin-viewer-reward-redeem') AND reserved_at_ms>?)`:""}
   THEN 1 ELSE 0 END AS send)
   INSERT INTO twitch_managed_chatbot_command_receipts(site_id,channel_user_id,message_id,delivery_id,attempt_id,activation_version,draft_revision,nonce,user_id,command_id,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms)
   SELECT ?,?,?,?,?,?,?,?,?,CASE WHEN send=1 THEN ? ELSE NULL END,CASE WHEN send=1 THEN 'reserved' ELSE 'ignored' END,?,?,?,?,CASE WHEN send=1 THEN NULL ELSE ? END FROM allowed
   WHERE ${exactActivation} AND ${RECEIPT_LIMIT}${welcome?" AND send=1":""} ON CONFLICT DO NOTHING RETURNING nonce,state`)
   .bind(r.siteId,r.channelUserId,command.id,now-command.globalCooldownSeconds*1000,
    r.siteId,r.channelUserId,command.id,e.userId,now-command.userCooldownSeconds*1000,r.siteId,now-MINUTE,r.siteId,now-DAY,r.siteId,now-MINUTE,...(builtin?[r.siteId,now-DAY,r.siteId,e.userId,now-MANAGED_VIEWER_REWARD_USER_COOLDOWN*1000]:[]),
    r.siteId,r.channelUserId,e.messageId,e.deliveryId,r.attemptId,a.activationVersion,a.draftRevision,key,e.userId,command.id,e.occurredAtMs,now,now+LEASE,now+RETENTION,now,
    ...exactActivationValues(a,now),r.siteId,now-DAY).first<{nonce:string;state:string}>();
  // D1 meta.changes includes nested trigger writes. A global-budget trigger
  // can instead insert an ignored receipt; it cannot return our reserved row.
  if(result?.nonce!==key||result.state!=="reserved")return deny("blocked");
  const reservation=Object.freeze({siteId:r.siteId,channelUserId:r.channelUserId,messageId:e.messageId,deliveryId:e.deliveryId,attemptId:r.attemptId,activationVersion:a.activationVersion,draftRevision:a.draftRevision,commandId:command.id,userId:e.userId,nonce:key,reservedAtMs:now,leaseUntilMs:now+LEASE});
  reservations.set(reservation,a);return Object.freeze({ok:true,reservation});
 }catch{return deny("storage_unavailable");}
}
const exactReservation=`site_id=? AND channel_user_id=? AND message_id=? AND delivery_id=? AND attempt_id=? AND activation_version=? AND draft_revision=? AND command_id=? AND user_id=? AND nonce=? AND reserved_at_ms=? AND lease_until_ms=?`;
const reservationValues=(r:ManagedCommandSendReservation)=>[r.siteId,r.channelUserId,r.messageId,r.deliveryId,r.attemptId,r.activationVersion,r.draftRevision,r.commandId,r.userId,r.nonce,r.reservedAtMs,r.leaseUntilMs] as const;
/** Claim exactly once, immediately before dispatch. A crash after claim
 * leaves a terminally ambiguous receipt; no lease takeover/retry. */
export async function confirmManagedCommandSendCurrent(db:DB,a:ManagedCommandActivation,r:ManagedCommandSendReservation,now=Date.now(),stream?:ChatbotStreamContext,siteHostname?:string,pointsBalance?:number,paidEnv?:ManagedCommandEnv,queueProof?:TargetedCommunityQueueProof,publicAggregateEvidence?:PublicAggregateEvidence,namedCounterEvidence?:NamedCounterCommandEvidence,followAgeEvidence?:SelfFollowAgeEvidence,quoteEvidence?:QuoteCommandEvidence,pointDropEvidence?:PointDropStatusEvidence,rewardEvidence?:RewardStatusEvidence):Promise<boolean>{
 if(!trusted.has(a)||reservations.get(r)!==a||!clock(now)||now<r.reservedAtMs||now>=r.leaseUntilMs)return false;
 try{
  const command=a.config.commands.find(c=>c.id===r.commandId);
  const keyword=a.keywordReplies.find(k=>k.id===r.commandId);
  const builtin=a.viewerRewards&&!!a.loyalty&&managedViewerRewardCommandId(r.commandId);
  const welcome=a.welcomeRule&&r.commandId===MANAGED_WELCOME_RECEIPT_ID&&r.userId!==a.registration.channelUserId;
  if(!command&&!keyword&&!builtin&&!welcome)return false;
  if(command?.counterMutation||command&&(managedQuizTarget(command)||managedPollTarget(command)||managedMediaRequestTarget(command)))return false; // only the dedicated atomic effect path may claim this command
  const needsFollowAge=command?.followAgeDisclosure===true;
  if(needsFollowAge?(!selfFollowAgeEvidenceValid(followAgeEvidence,r.siteId,r.channelUserId,r.userId,r.messageId,a.registration.channelConnectionId)||!await followAgeEvidence.stillCurrent()):followAgeEvidence!==undefined)return false;
  const followAgeFence=needsFollowAge?{sql:" AND EXISTS(SELECT 1 FROM site_twitch_connections tf WHERE tf.site_id=? AND tf.id=? AND tf.broadcaster_id=? AND tf.status='connected' AND tf.refresh_lock_token IS NULL AND json_valid(tf.scopes_json) AND EXISTS(SELECT 1 FROM json_each(tf.scopes_json) WHERE value='moderator:read:followers'))",args:[r.siteId,a.registration.channelConnectionId,r.channelUserId]}:{sql:"",args:[]};
  const queue=command?managedCommunityQueueTarget(command):null;
  if(queue?(queue.operation!=="position"||!queueProof||queueProof.operation!=="position"||!paidEnv||paidEnv.DB!==db||!managedCommunityQueueFlag(paidEnv,queue.operation,queue.kind)||!managedTenantRuntimeAllowed(paidEnv,r.siteId)||!managedCommandBindingMatches(paidEnv,a.registration)||
     queueProof.siteId!==r.siteId||queueProof.channelId!==r.channelUserId||queue.channelId!==r.channelUserId||queueProof.userId!==r.userId||queueProof.roundId!==queue.roundId||queueProof.kind!==queue.kind):queueProof!==undefined)return false;
  const queueFence=queueProof?targetedCommunityQueueFence(queueProof,now):{sql:"1",args:[]};
  const paid=!!command&&command.pointsCost>0;
  if(paid){
   if(!a.costCommands||!a.loyalty||!paidEnv||paidEnv.DB!==db||!managedTenantRuntimeAllowed(paidEnv,r.siteId)||!managedCommandBindingMatches(paidEnv,a.registration)||
     !managedCostCommandEpochOriginal(a)||!await managedCostCommandsReady(paidEnv))return false;
  }

  const fence=command&&managedCommandNeedsStream(command)?chatbotCommandStreamFinalFence(stream,command,a.registration.siteId,a.registration.channelUserId,now):{sql:"1",args:[]};
  const publicAggregateNames=command?chatbotTemplateVariableNames(command.template):new Set<string>();
  const needsPublicAggregate=chatbotPublicAggregateVariables(publicAggregateNames).length>0;
  if(!needsPublicAggregate&&publicAggregateEvidence!==undefined||needsPublicAggregate&&(paid||queue||command?.actionRef!==null))return false;
  const publicAggregateFence=chatbotPublicAggregateFinalFence(publicAggregateEvidence,publicAggregateNames,r.siteId,r.channelUserId,now);
  const counterFence=namedCounterCommandFinalFence(namedCounterEvidence,r.siteId,command);
  const needsCounter=!!command&&chatbotTemplateVariableNames(command.template).has("counter.value");
  if(counterFence.sql==="0"||needsCounter&&(paid||queue||!command?.counterBinding))return false;
  const quoteFence=quoteCommandFinalFence(quoteEvidence,r.siteId,command);
  if(quoteFence.sql==="0"||command?.quoteBinding&&(paid||queue||command.actionRef!==null))return false;
  const rewardFence=rewardStatusFinalFence(rewardEvidence,a,command,r.userId,r.messageId,now);
  if(rewardFence.sql==="0"||command?.rewardStatusDisclosure&&(paid||queue||command.actionRef!==null))return false;
  const pointDropFence=pointDropStatusFinalFence(pointDropEvidence,a,command,now);
  if(pointDropFence.sql==="0"||command?.pointDropStatusDisclosure&&(paid||queue||command.actionRef!==null))return false;
  const needsSite=!!command&&chatbotTemplateVariableNames(command.template).has("site.url");
  if(needsSite&&(!siteHostname||typeof siteHostname!=="string"))return false;
  const siteFence=needsSite?" AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)":"";
  const needsBalance=!!(command&&chatbotTemplateVariableNames(command.template).has("points.balance")||keyword&&managedKeywordRuleNeedsBalance(keyword)||builtin&&r.commandId===MANAGED_VIEWER_REWARD_COMMANDS.balance);
  if(needsBalance&&(!a.loyalty||typeof pointsBalance!=="number"||!Number.isSafeInteger(pointsBalance)||pointsBalance<0||pointsBalance>CHATBOT_POINTS_BALANCE_LIMIT))return false;
  // A concurrent point adjustment/earn cannot authorize a stale self-balance
  // command or graph branch. This is read-only and the exact receipt's scope
  // supplies the account; never debit or refund uncertain chat sends.
  const holds=needsBalance?await managedCostHoldStoragePresent(db):false;
  if(holds===undefined)return false;
  const balanceCte=needsBalance?"WITH balanceEligibility AS MATERIALIZED(SELECT 1 WHERE ("+managedSpendableBalanceSql(holds)+")=?) ":"";
  const result=await db.prepare(balanceCte+"UPDATE twitch_managed_chatbot_command_receipts SET state='sending'"+(needsBalance?" FROM balanceEligibility":"")+" WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>? AND "+exactActivation+" AND "+fence.sql+(needsPublicAggregate?" AND ("+publicAggregateFence.sql+")":"")+(needsCounter?" AND ("+counterFence.sql+")":"")+(quoteEvidence?" AND ("+quoteFence.sql+")":"")+(pointDropEvidence?" AND ("+pointDropFence.sql+")":"")+(rewardEvidence?" AND ("+rewardFence.sql+")":"")+siteFence+followAgeFence.sql+(queueProof?" AND "+queueFence.sql:"")+" RETURNING nonce,state")
   .bind(...(needsBalance?[...managedSpendableBalanceArgs(holds,r.siteId,r.userId),pointsBalance!]:[]),...reservationValues(r),now,...exactActivationValues(a,now),...fence.args,...publicAggregateFence.args,...counterFence.args,...quoteFence.args,...pointDropFence.args,...rewardFence.args,...(needsSite?[siteHostname!,a.registration.siteId]:[]),...followAgeFence.args,...queueFence.args).first<{nonce:string;state:string}>();
  // A paid hold is a trigger write; use the exact primary claim row rather
  // than D1 total_changes (which differs from SQLite stmt.run().changes).
  if(result?.nonce!==r.nonce||result.state!=="sending")return false;
  if(!paid)return true;
  // Atomic claim must have created the exact hold. A partially installed or
  // tampered trigger may never yield a paid POST even if the receipt changed.
  if(!paidEnv||!managedCostCommandFlag(paidEnv))return false;
  const hold=await db.prepare("SELECT 1 AS held FROM twitch_managed_chatbot_cost_holds WHERE site_id=? AND receipt_nonce=? AND user_id=? AND command_id=? AND cost=? AND state='held' AND created_at_ms=? AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='sending' AND lease_until_ms>?) AND "+exactActivation+" AND "+fence.sql+siteFence)
   .bind(r.siteId,r.nonce,r.userId,r.commandId,command!.pointsCost,r.reservedAtMs,...reservationValues(r),now,...exactActivationValues(a,now),...fence.args,...(needsSite?[siteHostname!,a.registration.siteId]:[])).first();
  return !!hold&&managedCostCommandFlag(paidEnv);
 }catch{return false;}
}
/** Atomically claim the managed receipt, perform the exact canonical
 * join/leave transition and consume both domain receipt IDs. The post-state
 * projection is acquired inside that same transaction; an uncertain provider
 * reply never rolls back the queue operation or retries it. */
export async function confirmManagedCommunityMutationSendCurrent(env:ManagedCommandEnv,a:ManagedCommandActivation,r:ManagedCommandSendReservation,proof:TargetedCommunityQueueProof,login:string,occurredAt:number,now=Date.now()):Promise<TargetedCommunityQueueProof["state"]|null>{
 const db=env.DB;
 if(!trusted.has(a)||reservations.get(r)!==a||!clock(now)||now<r.reservedAtMs||now>=r.leaseUntilMs||
   !managedTenantRuntimeAllowed(env,r.siteId)||!managedCommandBindingMatches(env,a.registration))return null;
 const command=a.config.commands.find(c=>c.id===r.commandId&&c.enabled);
 const target=command?managedCommunityQueueTarget(command):null;
 if(!target||target.operation==="position"||target.operation!==proof.operation||!managedCommunityQueueFlag(env,target.operation,target.kind)||target.kind!==proof.kind||
   target.channelId!==r.channelUserId||proof.channelId!==r.channelUserId||proof.siteId!==r.siteId||proof.userId!==r.userId||
   proof.roundId!==target.roundId||r.userId===r.channelUserId||r.userId===a.registration.botUserId)return null;
 const mutation=managedCommunityMutationBatch(db,proof,r,login,occurredAt,now);
 if(!mutation)return null;
 try{
  const queueFence=targetedCommunityQueueFence(proof,now);
  const claim=db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>? AND occurred_at_ms=? AND "+exactActivation+" AND "+queueFence.sql+" AND "+mutation.dedup+" RETURNING nonce,state")
   .bind(...reservationValues(r),now,occurredAt,...exactActivationValues(a,now),...queueFence.args,...mutation.dedupArgs);
  const result=await db.batch([claim,...mutation.statements]);
  const claimed=result[0].results?.[0] as {nonce:string;state:string}|undefined;
  const consumed=result[2].results as {message_id:string}[];
  if(claimed?.nonce!==r.nonce||claimed.state!=="sending"||consumed.length!==2||
    !consumed.some(x=>x.message_id===r.messageId)||!consumed.some(x=>x.message_id==="delivery:"+r.deliveryId))return null;
  return mutation.project(result[3]);
 }catch{return null;}
}
/** Exact local quiz question/send claim or atomic one-answer receipt claim.
 * The reviewed answer trigger moves the same reserved receipt to sending.
 * No prize, correctness, score or balance change; no retry on ambiguity. */
export async function confirmManagedQuizSendCurrent(env:ManagedCommandEnv,a:ManagedCommandActivation,r:ManagedCommandSendReservation,proof:QuizChatEvidence,now=Date.now()):Promise<string|null>{
 const db=env.DB;
 if(!trusted.has(a)||reservations.get(r)!==a||!clock(now)||now<r.reservedAtMs||now>=r.leaseUntilMs||r.userId===r.channelUserId||r.userId===a.registration.botUserId||!quizChatFlag(env,r.siteId)||!managedTenantRuntimeAllowed(env,r.siteId)||!managedCommandBindingMatches(env,a.registration))return null;
 const command=a.config.commands.find(c=>c.id===r.commandId&&c.enabled),op=command?managedQuizTarget(command):null;
 if(!op||!quizEvidenceMatches(proof,op,{siteId:r.siteId,channelId:r.channelUserId,connectionId:a.registration.channelConnectionId,channelGeneration:a.registration.channelGeneration,viewerId:r.userId,messageId:r.messageId,deliveryId:r.deliveryId,occurredAt:proof.occurredAt}))return null;
 try{const f=quizEvidenceFence(proof,now);if(f.sql==="0")return null;
 if(op==="question"){
 const result=await db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>? AND occurred_at_ms=? AND "+exactActivation+" AND ("+f.sql+") RETURNING nonce,state").bind(...reservationValues(r),now,proof.occurredAt,...exactActivationValues(a,now),...f.args).first<{nonce:string;state:string}>();
 return result?.nonce===r.nonce&&result.state==="sending"?proof.message:null;
 }
 const result=await db.prepare("INSERT INTO community_quiz_answers(site_id,session_id,viewer_id,option_index,message_id,delivery_id,receipt_nonce,channel_id,attempt_id,activation_version,draft_revision,command_id,occurred_at_ms,recorded_at_ms) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+exactActivation+" AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>? AND occurred_at_ms=?) AND ("+f.sql+") AND NOT EXISTS(SELECT 1 FROM community_quiz_answers WHERE site_id=? AND session_id=? AND viewer_id=?) ON CONFLICT DO NOTHING RETURNING receipt_nonce").bind(r.siteId,proof.sessionId,r.userId,proof.optionIndex,r.messageId,r.deliveryId,r.nonce,r.channelUserId,r.attemptId,r.activationVersion,r.draftRevision,r.commandId,proof.occurredAt,now,...exactActivationValues(a,now),...reservationValues(r),now,proof.occurredAt,...f.args,r.siteId,proof.sessionId,r.userId).first<{receipt_nonce:string}>();
 if(result?.receipt_nonce!==r.nonce)return null;
 const claimed=await db.prepare("SELECT nonce,state FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='sending'").bind(...reservationValues(r)).first<{nonce:string;state:string}>();
 return claimed?.nonce===r.nonce&&claimed.state==="sending"?proof.message:null;
 }catch{return null;}
}
/** Exact local poll question/send claim or atomic one-vote receipt claim.
 * The reviewed vote trigger moves the same reserved receipt to sending.
 * No prize, correctness, score or balance change; no retry on ambiguity. */
export async function confirmManagedPollSendCurrent(env:ManagedCommandEnv,a:ManagedCommandActivation,r:ManagedCommandSendReservation,proof:PollChatEvidence,now=Date.now()):Promise<string|null>{
 const db=env.DB;
 if(!trusted.has(a)||reservations.get(r)!==a||!clock(now)||now<r.reservedAtMs||now>=r.leaseUntilMs||r.userId===r.channelUserId||r.userId===a.registration.botUserId||!pollChatFlag(env,r.siteId)||!managedTenantRuntimeAllowed(env,r.siteId)||!managedCommandBindingMatches(env,a.registration))return null;
 const command=a.config.commands.find(c=>c.id===r.commandId&&c.enabled),op=command?managedPollTarget(command):null;
 if(!op||!pollEvidenceMatches(proof,op,{siteId:r.siteId,channelId:r.channelUserId,connectionId:a.registration.channelConnectionId,channelGeneration:a.registration.channelGeneration,viewerId:r.userId,messageId:r.messageId,deliveryId:r.deliveryId,occurredAt:proof.occurredAt}))return null;
 try{const f=pollEvidenceFence(proof,now);if(f.sql==="0")return null;
 if(op==="question"){
 const result=await db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>? AND occurred_at_ms=? AND "+exactActivation+" AND ("+f.sql+") RETURNING nonce,state").bind(...reservationValues(r),now,proof.occurredAt,...exactActivationValues(a,now),...f.args).first<{nonce:string;state:string}>();
 return result?.nonce===r.nonce&&result.state==="sending"?proof.message:null;
 }
 const result=await db.prepare("INSERT INTO community_poll_votes(site_id,session_id,viewer_id,option_index,message_id,delivery_id,receipt_nonce,channel_id,attempt_id,activation_version,draft_revision,command_id,occurred_at_ms,recorded_at_ms) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+exactActivation+" AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>? AND occurred_at_ms=?) AND ("+f.sql+") AND NOT EXISTS(SELECT 1 FROM community_poll_votes WHERE site_id=? AND session_id=? AND viewer_id=?) ON CONFLICT DO NOTHING RETURNING receipt_nonce").bind(r.siteId,proof.sessionId,r.userId,proof.optionIndex,r.messageId,r.deliveryId,r.nonce,r.channelUserId,r.attemptId,r.activationVersion,r.draftRevision,r.commandId,proof.occurredAt,now,...exactActivationValues(a,now),...reservationValues(r),now,proof.occurredAt,...f.args,r.siteId,proof.sessionId,r.userId).first<{receipt_nonce:string}>();
 if(result?.receipt_nonce!==r.nonce)return null;
 const claimed=await db.prepare("SELECT nonce,state FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='sending'").bind(...reservationValues(r)).first<{nonce:string;state:string}>();
 return claimed?.nonce===r.nonce&&claimed.state==="sending"?proof.message:null;
 }catch{return null;}
}
/** One exact signed media request receipt. No playable content is retrieved. */
export async function confirmManagedMediaRequestSendCurrent(env:ManagedCommandEnv,a:ManagedCommandActivation,r:ManagedCommandSendReservation,proof:MediaRequestEvidence,now=Date.now()):Promise<string|null>{
 const db=env.DB;
 if(!trusted.has(a)||reservations.get(r)!==a||!clock(now)||now<r.reservedAtMs||now>=r.leaseUntilMs||r.userId===r.channelUserId||r.userId===a.registration.botUserId||!mediaRequestFlag(env,r.siteId)||!managedTenantRuntimeAllowed(env,r.siteId)||!managedCommandBindingMatches(env,a.registration))return null;
 const command=a.config.commands.find(c=>c.id===r.commandId&&c.enabled);if(!command||!managedMediaRequestTarget(command)||!mediaRequestEvidenceMatches(proof,{siteId:r.siteId,channelId:r.channelUserId,connectionId:a.registration.channelConnectionId,channelGeneration:a.registration.channelGeneration,viewerId:r.userId,messageId:r.messageId,deliveryId:r.deliveryId,occurredAt:proof.occurredAt}))return null;
 try{const f=mediaRequestFence(proof,now);if(f.sql==="0")return null;
 const result=await db.prepare("INSERT INTO community_media_requests(site_id,request_id,asset_id,catalog_version,viewer_id,message_id,delivery_id,receipt_nonce,channel_id,attempt_id,activation_version,draft_revision,command_id,occurred_at_ms,recorded_at_ms,expires_at_ms) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+exactActivation+" AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>? AND occurred_at_ms=?) AND ("+f.sql+") AND NOT EXISTS(SELECT 1 FROM community_media_requests WHERE site_id=? AND asset_id=? AND viewer_id=? AND expires_at_ms>?) ON CONFLICT DO NOTHING RETURNING receipt_nonce").bind(r.siteId,crypto.randomUUID(),proof.assetId,proof.catalogVersion,r.userId,r.messageId,r.deliveryId,r.nonce,r.channelUserId,r.attemptId,r.activationVersion,r.draftRevision,r.commandId,proof.occurredAt,now,now+3600000,...exactActivationValues(a,now),...reservationValues(r),now,proof.occurredAt,...f.args,r.siteId,proof.assetId,r.userId,now).first<{receipt_nonce:string}>();
 if(result?.receipt_nonce!==r.nonce)return null;
 const claimed=await db.prepare("SELECT nonce,state FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='sending'").bind(...reservationValues(r)).first<{nonce:string;state:string}>();return claimed?.nonce===r.nonce&&claimed.state==="sending"?proof.message:null;
 }catch{return null;}
}
/** One exact reviewed effect INSERT. The 0083 trigger owns the receipt
 * transition and history write; a partial/failed statement never sends. */
export async function confirmManagedCounterMutationSendCurrent(env:ManagedCommandEnv,a:ManagedCommandActivation,r:ManagedCommandSendReservation,proof:CounterMutationProof,now=Date.now()):Promise<number|null>{
 const db=env.DB;
 if(!trusted.has(a)||reservations.get(r)!==a||!clock(now)||now<r.reservedAtMs||now>=r.leaseUntilMs||r.userId!==r.channelUserId||!managedTenantRuntimeAllowed(env,r.siteId)||!managedCommandBindingMatches(env,a.registration)||!namedCounterMutationFlag(env,r.siteId))return null;
 const command=a.config.commands.find(c=>c.id===r.commandId&&c.enabled);
 if(!counterMutationProofMatches(proof,r.siteId,r.channelUserId,command))return null;
 try{
  const fence=counterMutationFence(proof);
  const fields="receipt_nonce,site_id,channel_user_id,attempt_id,activation_version,draft_revision,command_id,counter_id,operation,argument,previous_revision,previous_value,result_revision,result_value,applied_at_ms";
  const result=await db.prepare("INSERT INTO chatbot_named_counter_command_effects("+fields+") SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+exactActivation+" AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='reserved' AND lease_until_ms>?) AND ("+fence.sql+") RETURNING receipt_nonce,result_revision,result_value")
   .bind(r.nonce,r.siteId,r.channelUserId,r.attemptId,r.activationVersion,r.draftRevision,r.commandId,proof.target.counterId,proof.target.operation,proof.target.argument,proof.previousRevision,proof.previousValue,proof.resultRevision,proof.resultValue,now,...exactActivationValues(a,now),...reservationValues(r),now,...fence.args).first<{receipt_nonce:string;result_revision:number;result_value:number}>();
  if(!result||result.receipt_nonce!==r.nonce||result.result_revision!==proof.resultRevision||result.result_value!==proof.resultValue)return null;
  // Independently verify the exact trigger-derived history and receipt state.
  // A malformed partial schema cannot present a successful reply.
  const verified=await db.prepare("SELECT 1 AS verified WHERE EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE "+exactReservation+" AND state='sending') AND EXISTS(SELECT 1 FROM chatbot_named_counter_history WHERE site_id=? AND counter_id=? AND request_id=? AND revision=? AND value=? AND archived=0 AND operation=? AND argument IS ? AND previous_value=? AND actor_id=?)")
   .bind(...reservationValues(r),r.siteId,proof.target.counterId,counterMutationHistoryRequestId(r.nonce),proof.resultRevision,proof.resultValue,proof.target.operation,proof.target.argument,proof.previousValue,"twitch_owner:"+r.channelUserId).first<{verified:number}>();
  return verified?.verified===1?proof.resultValue:null;
 }catch{return null;}
}

export async function finalizeManagedCommandSend(db:DB,r:ManagedCommandSendReservation,state:"sent"|"dropped"|"rejected"|"rate_limited"|"uncertain"|"cancelled",now=Date.now()):Promise<boolean>{
 if(!reservations.has(r)||!clock(now)||now<r.reservedAtMs||!["sent","dropped","rejected","rate_limited","uncertain","cancelled"].includes(state))return false;
 try{
  const result=await db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state=?,finalized_at_ms=? WHERE "+exactReservation+" AND "+(state==="cancelled"||state==="uncertain"?"state IN ('reserved','sending')":"state='sending'")+" RETURNING nonce,state")
   .bind(state,now,...reservationValues(r)).first<{nonce:string;state:string}>();
  return result?.nonce===r.nonce&&result.state===state;
 }catch{return false;}
}
/** Bounded, site-scoped retention; every deleted event is >48h stale and can
 * never be admitted again. No provider-effect retry or lease transfer. */
export async function purgeManagedCommandReceipts(db:DB,siteId:string,now=Date.now()):Promise<number>{
 if(!isSiteId(siteId)||!clock(now))return 0;
 try{
  const result=await db.prepare("DELETE FROM twitch_managed_chatbot_command_receipts WHERE rowid IN (SELECT rowid FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND expires_at_ms<=? ORDER BY expires_at_ms LIMIT 200) RETURNING nonce").bind(siteId,now).all<{nonce:string}>();
  return result.results.length;
 }catch{return 0;}
}

/** No generic SQL authorization escape hatch: only an actual in-process,
 * active redeem receipt is allowed to create the durable manual request. */
export function managedRewardReservationFence(a:ManagedCommandActivation,r:ManagedCommandSendReservation,now:number){
 if(!a.viewerRewards||!a.loyalty||r.commandId!==MANAGED_VIEWER_REWARD_COMMANDS.redeem||!trusted.has(a)||reservations.get(r)!==a||!clock(now)||now<r.reservedAtMs||now>=r.leaseUntilMs)return {sql:"0",values:[] as readonly unknown[]};
 return {sql:`(${exactActivation}) AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE ${exactReservation} AND state='reserved' AND lease_until_ms>?)`,values:[...exactActivationValues(a,now),...reservationValues(r),now]};
}
