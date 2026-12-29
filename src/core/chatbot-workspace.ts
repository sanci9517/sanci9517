import {projectChatbotLoyaltyLevel} from "./chatbot-rewards";
import {chatbotRandomRange} from "./chatbot-calculations";
import {compileChatbotConfig,evaluateChatbotCommand,resolveChatbotCommand,chatbotCommandRoot,chatbotSubcommand,simulationChatbotVariables,chatbotChoiceOptions,type ChatbotConfig,type ChatbotCommandEvent} from "./chatbot-commands";
import {normalizeChatbotTimer,decideChatbotTimerRun,type ChatbotTimer} from "./chatbot-timers";
import {normalizeChatbotModerationPolicy,evaluateChatbotModeration,chatbotModerationRolesFromBadges,type ChatbotModerationPolicy} from "./chatbot-moderation";
import {compileChatbotFlow,planChatbotFlow,CHATBOT_WORKSPACE_FLOW_LIMIT,type ChatbotFlowConfig} from "./chatbot-flows";
import {normalizeChatbotLoyaltyPolicy,disabledChatbotLoyaltyPolicy,adjustChatbotPoints,CHATBOT_POINTS_BALANCE_LIMIT,CHATBOT_POINTS_KIND,type ChatbotLoyaltyPolicy} from "./chatbot-loyalty";
import {normalizeChatbotViewerRewardsPolicy,disabledChatbotViewerRewardsPolicy,CHATBOT_VIEWER_REWARD_TRIGGERS,type ChatbotViewerRewardsPolicy} from "./chatbot-viewer-rewards";
import type {Env} from "../types/env";
import {DEFAULT_SITE_ID,isSiteId} from "./site-context";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {decodeManagedCommandConfig} from "./twitch-managed-bot-keyword-replies";
import {resolveManagedTimerRotationItem} from "./twitch-managed-bot-timer-capability";
import {CHATBOT_PROVIDER_EVENT_TYPES} from "./chatbot-provider-events";
import {MANAGED_PROVIDER_SOURCE_SCOPE} from "./managed-provider-source-policy";
import {compileManagedStreamRule} from "./twitch-managed-bot-stream-rules";
import {managedCostHoldStoragePresent} from "./twitch-managed-bot-cost-command-capability";
export type BotIdentity={siteId:string;channelId:string;botUserId:string};
export type Draft={prefix:string;commands:ChatbotConfig["commands"];timers:ChatbotTimer[];moderation:Pick<ChatbotModerationPolicy,"mode"|"allowUserIds"|"regularUserIds"|"rules">;flows:unknown[];loyalty:ChatbotLoyaltyPolicy;viewerRewards:ChatbotViewerRewardsPolicy};
export type WorkspaceRow={draft_revision:number;draft_json:string;active_revision:number|null;active_json:string|null;paused:number;updated_at:number};
export const emptyDraft:Draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:disabledChatbotLoyaltyPolicy,viewerRewards:disabledChatbotViewerRewardsPolicy};
export const syntheticIdentity=(siteId:string):BotIdentity=>({siteId,channelId:"100",botUserId:"101"});
export const readWorkspace=(env:Env,siteId:string)=>{if(!isSiteId(siteId))throw Error("SITE_CONTEXT_INVALID");return env.DB.prepare("SELECT draft_revision,draft_json,active_revision,active_json,paused,updated_at FROM chatbot_configs WHERE site_id=?").bind(siteId).first<WorkspaceRow>();};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export function compileDraft(raw:unknown,identity:BotIdentity,revision:number):{ok:true;draft:Draft;commands:ChatbotConfig;moderation:ChatbotModerationPolicy}|{ok:false;errors:unknown[]}{
 if(!record(raw)||Object.keys(raw).some(k=>!["prefix","commands","timers","moderation","flows","loyalty","viewerRewards"].includes(k)))return {ok:false,errors:["INVALID_DRAFT"]};
 const command=compileChatbotConfig({...identity,platform:"twitch",revision,enabled:true,prefix:raw.prefix,commands:raw.commands});
 if(!command.ok)return {ok:false,errors:command.errors};
 if(!Array.isArray(raw.timers)||raw.timers.length>30||!Array.isArray(raw.flows)||raw.flows.length>CHATBOT_WORKSPACE_FLOW_LIMIT||!record(raw.moderation))return {ok:false,errors:["INVALID_MODULES"]};
 const timers=raw.timers.map(t=>record(t)?normalizeChatbotTimer({...t,revision,channelId:identity.channelId}):null);
 if(timers.some(t=>!t)||new Set(timers.map(t=>t?.id)).size!==timers.length)return {ok:false,errors:["INVALID_TIMERS"]};
 const moderation=normalizeChatbotModerationPolicy({...raw.moderation,siteId:identity.siteId,broadcasterId:identity.channelId,revision});
 if(!moderation)return {ok:false,errors:["INVALID_MODERATION"]};
 // Flow definitions remain draft-only until the separately scoped runner is available.
 const compiledFlows=raw.flows.map(f=>record(f)?compileChatbotFlow({...f,siteId:identity.siteId,channelId:identity.channelId,platform:"twitch",revision}):null);
 if(compiledFlows.some(f=>!f||!f.ok))return {ok:false,errors:["INVALID_FLOWS"]};
 const flows=compiledFlows.map(f=>{if(!f?.ok)throw Error("INVALID_FLOW");const {siteId,channelId,platform,...rest}=f.config;return rest;});
 const loyalty=normalizeChatbotLoyaltyPolicy(raw.loyalty??disabledChatbotLoyaltyPolicy);if(!loyalty)return {ok:false,errors:["INVALID_LOYALTY"]};
 const viewerRewards=normalizeChatbotViewerRewardsPolicy(raw.viewerRewards);
 if(!viewerRewards||viewerRewards.enabled&&!loyalty.enabled)return {ok:false,errors:["INVALID_VIEWER_REWARDS"]};
 if(viewerRewards.enabled&&command.config.prefix==="!"&&command.config.commands.some(c=>[c.trigger,...c.aliases].some(x=>(CHATBOT_VIEWER_REWARD_TRIGGERS as readonly string[]).includes(chatbotCommandRoot(x)))))return {ok:false,errors:["VIEWER_REWARD_COMMAND_COLLISION"]};
 const subcommandIds=new Set(command.config.commands.filter(c=>chatbotSubcommand(c.trigger)).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&subcommandIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&subcommandIds.has(f.config.trigger.reference)))return {ok:false,errors:["SUBCOMMAND_DEPENDENCY_UNSUPPORTED"]};
 const namedCounterIds=new Set(command.config.commands.filter(c=>c.counterBinding||c.counterMutation).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&namedCounterIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&namedCounterIds.has(f.config.trigger.reference)))return {ok:false,errors:["COUNTER_DISCLOSURE_DEPENDENCY_UNSUPPORTED"]};
 const selfFollowAgeIds=new Set(command.config.commands.filter(c=>c.followAgeDisclosure).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&selfFollowAgeIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&selfFollowAgeIds.has(f.config.trigger.reference)))return {ok:false,errors:["SELF_FOLLOWAGE_DEPENDENCY_UNSUPPORTED"]};
 const replyPoolIds=new Set(command.config.commands.filter(c=>c.replyPool).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&replyPoolIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&replyPoolIds.has(f.config.trigger.reference)))return {ok:false,errors:["REPLY_POOL_DEPENDENCY_UNSUPPORTED"]};
 const quoteIds=new Set(command.config.commands.filter(c=>c.quoteBinding).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&quoteIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&quoteIds.has(f.config.trigger.reference)))return {ok:false,errors:["QUOTE_DISCLOSURE_DEPENDENCY_UNSUPPORTED"]};
 const pointDropStatusIds=new Set(command.config.commands.filter(c=>c.pointDropStatusDisclosure).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&pointDropStatusIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&pointDropStatusIds.has(f.config.trigger.reference)))return {ok:false,errors:["POINT_DROP_STATUS_DEPENDENCY_UNSUPPORTED"]};
 const rewardStatusIds=new Set(command.config.commands.filter(c=>c.rewardStatusDisclosure).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&rewardStatusIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&rewardStatusIds.has(f.config.trigger.reference)))return {ok:false,errors:["REWARD_STATUS_DEPENDENCY_UNSUPPORTED"]};
 const temporalCommandIds=new Set(command.config.commands.filter(c=>c.timeTarget||/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(c.template??"")).map(c=>c.id));
 if(timers.some(t=>t?.rotation.items.some(i=>i.kind==="command"&&temporalCommandIds.has(i.value)))||compiledFlows.some(f=>f?.ok&&f.config.trigger.kind==="chat.command"&&!!f.config.trigger.reference&&temporalCommandIds.has(f.config.trigger.reference)))return {ok:false,errors:["TEMPORAL_DEPENDENCY_UNSUPPORTED"]};
 const draft:Draft={loyalty,viewerRewards,prefix:command.config.prefix,commands:command.config.commands,timers:timers.map(t=>({...t!,channelId:null})),moderation:{mode:moderation.mode,allowUserIds:moderation.allowUserIds,...(moderation.regularUserIds?{regularUserIds:moderation.regularUserIds}:{}),rules:moderation.rules},flows};
 if(JSON.stringify(draft).length>65536)return {ok:false,errors:["DRAFT_TOO_LARGE"]};
 return {ok:true,draft,commands:command.config,moderation};
}
/** Synthetic source-family hints only. These are not current grants,
 * subscriptions, activation, moderation role or provider execution proof. */
export function describeSyntheticFlowSource(config:ChatbotFlowConfig,binding:ChatbotConfig){
 const kind=config.trigger.kind,provider=(CHATBOT_PROVIDER_EVENT_TYPES as readonly string[]).includes(kind),native=kind==="stream.online"||kind==="stream.offline";
 return {triggerKind:kind,draftEnabled:config.enabled,
  privatePath:provider?(binding.siteId===DEFAULT_SITE_ID?"first_site_provider":"provider_first_site_only"):kind==="chat.command"||kind==="chat.keyword"?"private_chat":"none",
  managedNativeStream:native?(compileManagedStreamRule({...config,enabled:true},binding)?"literal_shape":"unsupported_shape"):"none",
  managedObsSource:Object.hasOwn(MANAGED_PROVIDER_SOURCE_SCOPE,kind),
  managedChatPath:kind==="chat.command"||kind==="chat.keyword"||kind==="chat.keyword.any"||kind==="chat.welcome"?"bounded_chat_trigger":"none"} as const;
}
export function simulateDraft(raw:unknown,siteId:string,revision:number,text:string,badges:string[],liveStatus:"live"|"offline"|"unknown",now=Date.now()){
 const identity=syntheticIdentity(siteId),compiled=compileDraft(raw,identity,revision);
 if(!compiled.ok)return compiled;
 const event:ChatbotCommandEvent={verified:true,siteId,platform:"twitch",channelId:identity.channelId,messageId:"simulation",userId:"102",text,badges,displayName:"TesztNéző",login:"tesztnezo",occurredAtMs:now};
 const resolved=resolveChatbotCommand(compiled.commands,text),parsed=resolved?.parsed,choiceOptions=resolved?.command?.quoteBinding?["Minta idézet (csak szimuláció)."]:resolved?.command?.replyPool??(parsed?chatbotChoiceOptions(parsed.argsText):null);
 const variables={"user.id":event.userId,"user.display_name":event.displayName,"channel.id":identity.channelId,"role.owner":badges.includes("broadcaster"),"role.moderator":badges.includes("moderator"),"role.vip":badges.includes("vip"),"role.subscriber":badges.includes("subscriber")||badges.includes("founder"),"role.regular":badges.includes("regular"),"platform":"twitch",...(liveStatus==="unknown"?{}:{"stream.live":liveStatus==="live"}),...(parsed?{"message.text":text.slice(0,500),"args.text":parsed.argsText}:{})};
 return {ok:true,simulationOnly:true,command:evaluateChatbotCommand(compiled.commands,event,{nowMs:now,liveStatus,remainingMessageBudget:10,pointsBalance:0,variables:{...simulationChatbotVariables(liveStatus),"random.dice":4,...(resolved?.command?.rewardStatusDisclosure?{"reward.status":"Saját utolsó 2 beváltásod: 1 függőben · 0 ellenőrzés alatt · 1 teljesítve · 0 visszatérítve."}:{}),...(resolved?.command?.pointDropStatusDisclosure?{"pointdrop.status":"Minta ponteső: !ponteso, 3 pont/fő, 1/5, kb. 40 mp."}:{}),...(parsed&&chatbotRandomRange(parsed.argsText)?{"random.number":chatbotRandomRange(parsed.argsText)!.min}:{}),...(choiceOptions?{"random.choice":choiceOptions[0]}:{})}}),moderation:evaluateChatbotModeration({policy:compiled.moderation,event:{siteId,broadcasterId:identity.channelId,botUserId:identity.botUserId,userId:event.userId,messageId:event.messageId,text,receivedAt:now,roles:chatbotModerationRolesFromBadges(badges,true)},enforcementEnabled:false}),flows:compiled.draft.flows.map(f=>{const c=compileChatbotFlow({...f as object,siteId,channelId:identity.channelId,platform:"twitch",revision});if(!c.ok)return c;return {id:c.config.id,source:describeSyntheticFlowSource(c.config,compiled.commands),...planChatbotFlow(c.config,{siteId,channelId:identity.channelId,platform:"twitch",verified:true,activeRevision:revision,paused:false,mode:"dry-run",trigger:c.config.trigger,runId:"simulation",occurrenceId:"simulation",occurredAtMs:now,nowMs:now,expiresAtMs:now+60000,capabilities:c.requiredCapabilities,variables})};}),timers:compiled.draft.timers.map(t=>({id:t.id,...decideChatbotTimerRun({...t,channelId:identity.channelId},{now,activeRevision:revision,killSwitch:false,channelId:identity.channelId,liveState:liveStatus,remainingMessages:10,random:0.5})}))};
}
export type DraftActor=ManagedLifecycleActor;
export async function saveDraft(env:Env,siteId:string,expected:number,compiled:Draft,actor?:DraftActor){
 if(!isSiteId(siteId)||!Number.isSafeInteger(expected)||expected<0)return false;
 const now=Date.now(),json=JSON.stringify(compiled),enforce=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
 // A user-requested CAS is fenced by the initiating session even in legacy
 // first-site mode; the actor-free legacy path is internal-only.
 if(!enforce&&siteId!==DEFAULT_SITE_ID||enforce&&(!actor?.userId||!actor.sessionHash)||actor&&(!actor.userId||!actor.sessionHash))return false;
 const authorization=actor?managedLifecycleRequestFence(env,siteId,actor,now):{sql:"1=1",values:[] as string[]};
 const fence=authorization.sql,args=authorization.values;
 const result=expected===0?await env.DB.prepare(`INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,paused,updated_at) SELECT ?,1,?,1,? WHERE ${fence} ON CONFLICT(site_id) DO NOTHING`).bind(siteId,json,now,...args).run():await env.DB.prepare(`UPDATE chatbot_configs SET draft_revision=draft_revision+1,draft_json=?,updated_at=? WHERE site_id=? AND draft_revision=? AND ${fence}`).bind(json,now,siteId,expected,...args).run();
 return result.meta.changes===1;
}

/** Managed releases intentionally store a runtime projection, NOT a full
 * workspace snapshot. Prefix and normalized commands (including disabled
 * commands) are retained faithfully; old literal keyword graphs, draft-only
 * moderation settings and separate timer releases cannot be reconstructed.
 * A restore may therefore replace ONLY prefix + commands in a new draft.
 * No release, private active snapshot, timer state or provider write. */
type ManagedCommandReleaseRow={
 draftRevision:number|null;draftJson:string|null;
 activationVersion:number|null;releaseDraftRevision:number|null;releaseJson:string|null;
 releaseAttempt:string|null;releaseChannel:string|null;releaseBot:string|null;
 releasePaused:number|null;releaseUpdated:number|null;
};
type ManagedCommandProjection=Pick<ChatbotConfig,"prefix"|"commands">;
const revisionNumber=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=1&&value<=2147483647;
const projection=(config:ManagedCommandProjection):ManagedCommandProjection=>({prefix:config.prefix,commands:config.commands});
const equalNormalized=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const supportedManagedHistory=(env:Env,siteId:string)=>managedTenantRuntimeAllowed(env,siteId)&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled";
function draftAuthorization(env:Env,siteId:string,actor:DraftActor|undefined,at:number){
 if(!actor)return env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"&&siteId===DEFAULT_SITE_ID?{sql:"1",args:[]}:null;
 if(typeof actor.userId!=="string"||!actor.userId||typeof actor.sessionHash!=="string"||!actor.sessionHash)return null;
 const fence=managedLifecycleRequestFence(env,siteId,actor,at);
 return {sql:fence.sql,args:fence.values};
}
async function managedReleaseWorkspace(env:Env,siteId:string,actor?:DraftActor):Promise<ManagedCommandReleaseRow>{
 const gate=draftAuthorization(env,siteId,actor,Date.now());
 if(!supportedManagedHistory(env,siteId)||!gate)throw Error("CHATBOT_MANAGED_HISTORY_DENIED");
 // One atomic bounded site read; no browser-selected release or tenant IDs,
 // no registration/credential reads, and no dependence on live Twitch.
 const row=await env.DB.prepare(`SELECT c.draft_revision AS draftRevision,c.draft_json AS draftJson,
  a.activation_version AS activationVersion,a.draft_revision AS releaseDraftRevision,a.compiled_commands_json AS releaseJson,
  a.attempt_id AS releaseAttempt,a.channel_user_id AS releaseChannel,a.bot_user_id AS releaseBot,a.paused AS releasePaused,a.updated_at_ms AS releaseUpdated
  FROM sites s LEFT JOIN chatbot_configs c ON c.site_id=s.id
  LEFT JOIN twitch_managed_chatbot_command_activations a ON a.site_id=s.id
  WHERE s.id=? AND s.status='active' AND ${gate.sql}`).bind(siteId,...gate.args).first<ManagedCommandReleaseRow>();
 if(!row)throw Error("CHATBOT_MANAGED_HISTORY_DENIED");
 return row;
}
function decodeManagedReleaseWorkspace(row:ManagedCommandReleaseRow,siteId:string){
 if(!revisionNumber(row.draftRevision)||!revisionNumber(row.releaseDraftRevision)||row.releaseDraftRevision>row.draftRevision||
  !revisionNumber(row.activationVersion)||typeof row.releaseJson!=="string"||row.releaseJson.length>65536||
  typeof row.draftJson!=="string"||row.draftJson.length>65536||!row.releaseAttempt||
  (row.releasePaused!==0&&row.releasePaused!==1)||!Number.isSafeInteger(row.releaseUpdated))throw Error("CHATBOT_MANAGED_SNAPSHOT_INVALID");
 try{
  const snapshot=decodeManagedCommandConfig(JSON.parse(row.releaseJson));
  if(!snapshot||!snapshot.config.enabled||snapshot.config.automationUserIds.length||snapshot.config.siteId!==siteId||
   snapshot.config.channelId!==row.releaseChannel||snapshot.config.botUserId!==row.releaseBot||
   snapshot.config.revision!==row.releaseDraftRevision)throw Error();
  // Compile at a common revision. Timer/flow derived revision metadata is
  // not a command difference, and the original source graph is not restored.
  const identity=syntheticIdentity(siteId),raw=JSON.parse(row.draftJson);
  const compiled=compileDraft(raw,identity,row.draftRevision);
  if(!compiled.ok)throw Error();
  return {draft:compiled.draft,release:projection(snapshot.config)};
 }catch{throw Error("CHATBOT_MANAGED_SNAPSHOT_INVALID");}
}
function restoredManagedCommands(draft:Draft,release:ManagedCommandProjection,siteId:string,revision:number):Draft|null{
 const identity=syntheticIdentity(siteId),before=compileDraft(draft,identity,revision);
 const next=compileDraft({...draft,...release},identity,revision);
 if(!before.ok||!next.ok||!equalNormalized(projection(next.draft),release))return null;
 const {prefix:_prefix,commands:_commands,...other}=before.draft;
 const {prefix:_newPrefix,commands:_newCommands,...nextOther}=next.draft;
 if(!equalNormalized(other,nextOther))return null;
 // Preserve existing dependencies instead of leaving a timer/flow dangling
 // or silently removing or disabling it. Unsupported enabled references are
 // rejected; the administrator can edit them explicitly and retry.
 for(const timer of next.draft.timers)for(const item of timer.rotation.items){
  if(item.kind!=="command")continue;
  if(!next.commands.commands.some(c=>c.id===item.value)||timer.enabled&&!resolveManagedTimerRotationItem(timer,item,next.commands))return null;
 }
 const flowIds=new Set<unknown>();
 for(const flow of next.draft.flows){
  if(!record(flow)||flowIds.has(flow.id))return null;
  flowIds.add(flow.id);
  const trigger=flow.trigger;
  if(record(trigger)&&trigger.kind==="chat.command"&&!next.commands.commands.some(c=>c.id===trigger.reference&&(flow.enabled!==true||c.enabled)))return null;
 }
 // Restoring only commands cannot silently create an orphaned action-only
 // flow binding. The separately authored graph remains untouched.
 for(const c of next.commands.commands){
  if(c.replyMode!=="none"||typeof c.actionRef!=="string"||!c.actionRef.startsWith("flow:"))continue;
  const matching=next.draft.flows.filter(f=>record(f)&&"flow:"+f.id===c.actionRef&&record(f.trigger)&&f.trigger.kind==="chat.command"&&f.trigger.reference===c.id&&f.enabled===c.enabled);
  if(matching.length!==1)return null;
 }
 return next.draft;
}
type ManagedReleaseChange={id:string;label:string;kind:"added"|"removed"|"changed";fields:string[]};
function compareManagedProjection(draft:ManagedCommandProjection,release:ManagedCommandProjection){
 const d=new Map(draft.commands.map(c=>[c.id,c])),a=new Map(release.commands.map(c=>[c.id,c])),changes:ManagedReleaseChange[]=[];
 for(const [id,value] of d){
  const was=a.get(id);
  if(!was)changes.push({id,label:value.trigger,kind:"added",fields:[]});
  else if(!equalNormalized(value,was)){
   const fields=([...new Set([...Object.keys(value),...Object.keys(was)])] as (keyof typeof value)[]).filter(key=>!equalNormalized(value[key],was[key])).sort();
   changes.push({id,label:value.trigger,kind:"changed",fields});
  }
 }
 for(const [id,value] of a)if(!d.has(id))changes.push({id,label:value.trigger,kind:"removed",fields:[]});
 const orderChanged=!equalNormalized(draft.commands.filter(c=>a.has(c.id)).map(c=>c.id),release.commands.filter(c=>d.has(c.id)).map(c=>c.id));
 const prefixChanged=draft.prefix!==release.prefix;
 return {identical:!changes.length&&!orderChanged&&!prefixChanged,sections:[{key:"commands",draftCount:d.size,activeCount:a.size,orderChanged,changes}],settings:[{key:"prefix",fields:prefixChanged?["prefix"]:[]}]};
}
/** Read-only explanations for the same saved-draft restore guard. No
 * proposed edits, template contents, platform IDs or provider calls. */
type ManagedRestoreIssue={kind:"timer"|"flow"|"command"|"workspace";id:string|null;commandId:string|null;reason:"missing_command"|"unsupported_dependency"|"disabled_command"|"timer_reply_incompatible"|"flow_binding_incompatible"|"workspace_incompatible"};
function describeManagedRestoreIssues(draft:Draft,release:ManagedCommandProjection,siteId:string,revision:number):{restoreIssues:ManagedRestoreIssue[];restoreIssuesTruncated:boolean}{
 const issues:ManagedRestoreIssue[]=[],seen=new Set<string>();let truncated=false;
 const add=(issue:ManagedRestoreIssue)=>{const key=JSON.stringify(issue);if(seen.has(key))return;seen.add(key);if(issues.length<50)issues.push(issue);else truncated=true;};
 const commands=new Map(release.commands.map(c=>[c.id,c]));
 const config=compileChatbotConfig({...syntheticIdentity(siteId),platform:"twitch",enabled:true,revision,prefix:release.prefix,commands:release.commands});
 const unsupported=(c:ChatbotConfig["commands"][number])=>!!(chatbotSubcommand(c.trigger)||c.counterBinding||c.counterMutation||c.followAgeDisclosure||c.replyPool||c.quoteBinding||c.pointDropStatusDisclosure||c.rewardStatusDisclosure||c.timeTarget||/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(c.template??""));
 for(const timer of draft.timers)for(const item of timer.rotation.items){
  if(item.kind!=="command")continue;
  const c=commands.get(item.value),base={kind:"timer" as const,id:timer.id,commandId:item.value};
  if(!c)add({...base,reason:"missing_command"});
  else if(unsupported(c))add({...base,reason:"unsupported_dependency"});
  else if(timer.enabled&&!c.enabled)add({...base,reason:"disabled_command"});
  else if(timer.enabled&&config.ok&&!resolveManagedTimerRotationItem({...timer,revision},item,config.config))add({...base,reason:"timer_reply_incompatible"});
 }
 for(const flow of draft.flows){
  if(!record(flow)||typeof flow.id!=="string"||!record(flow.trigger)||flow.trigger.kind!=="chat.command"||typeof flow.trigger.reference!=="string")continue;
  const id=flow.trigger.reference,c=commands.get(id),base={kind:"flow" as const,id:flow.id,commandId:id};
  if(!c)add({...base,reason:"missing_command"});
  else if(unsupported(c))add({...base,reason:"unsupported_dependency"});
  else if(flow.enabled===true&&!c.enabled)add({...base,reason:"disabled_command"});
 }
 for(const c of release.commands){
  if(c.replyMode!=="none"||typeof c.actionRef!=="string"||!c.actionRef.startsWith("flow:"))continue;
  const matches=draft.flows.filter(f=>record(f)&&"flow:"+f.id===c.actionRef&&record(f.trigger)&&f.trigger.kind==="chat.command"&&f.trigger.reference===c.id&&f.enabled===c.enabled);
  if(matches.length!==1)add({kind:"command",id:c.id,commandId:c.id,reason:"flow_binding_incompatible"});
 }
 // Other compile/configuration conflicts remain blocked by the authoritative
 // restore guard. Do not invent a specific explanation for an unknown case.
 if(!issues.length)add({kind:"workspace",id:null,commandId:null,reason:"workspace_incompatible"});
 return {restoreIssues:issues,restoreIssuesTruncated:truncated};
}
const managedHistoryScope={scope:"managed-command-release" as const,comparedSections:["prefix","commands"],notComparedSections:["timers","moderation","flows","loyalty","viewerRewards"],fullRestoreAvailable:false as const};
export async function readManagedConfigDiff(env:Env,siteId:string,actor?:DraftActor){
 const row=await managedReleaseWorkspace(env,siteId,actor);
 if(row.activationVersion===null){
  if(row.draftRevision!==null&&!revisionNumber(row.draftRevision))throw Error("CHATBOT_MANAGED_SNAPSHOT_INVALID");
  return {...managedHistoryScope,draftRevision:row.draftRevision??0,activationVersion:null,releaseDraftRevision:null,releasePaused:null,available:false,identical:null,sections:[],settings:[],canRestore:false,restoreBlocker:"no-release",restoreIssues:[],restoreIssuesTruncated:false};
 }
 const {draft,release}=decodeManagedReleaseWorkspace(row,siteId),diff=compareManagedProjection(draft,release);
 const restoreBlocker=diff.identical?"identical":row.draftRevision===2147483647?"revision-limit":restoredManagedCommands(draft,release,siteId,row.draftRevision!+1)===null?"incompatible-draft":null;
 return {...managedHistoryScope,draftRevision:row.draftRevision,activationVersion:row.activationVersion,releaseDraftRevision:row.releaseDraftRevision,releasePaused:row.releasePaused===1,available:true,...diff,canRestore:restoreBlocker===null,restoreBlocker,...(restoreBlocker==="incompatible-draft"?describeManagedRestoreIssues(draft,release,siteId,row.draftRevision!+1):{restoreIssues:[],restoreIssuesTruncated:false})};
}
export function validManagedRestoreSelection(value:unknown):value is {confirm:true;expectedDraftRevision:number;expectedActivationVersion:number;expectedReleaseDraftRevision:number}{
 return record(value)&&Object.keys(value).length===4&&value.confirm===true&&revisionNumber(value.expectedDraftRevision)&&revisionNumber(value.expectedActivationVersion)&&revisionNumber(value.expectedReleaseDraftRevision);
}
export async function restoreManagedCommandsToDraft(env:Env,siteId:string,choice:{expectedDraftRevision:number;expectedActivationVersion:number;expectedReleaseDraftRevision:number},actor?:DraftActor){
 const row=await managedReleaseWorkspace(env,siteId,actor);
 if(!revisionNumber(choice.expectedDraftRevision)||!revisionNumber(choice.expectedActivationVersion)||!revisionNumber(choice.expectedReleaseDraftRevision)||
  row.draftRevision!==choice.expectedDraftRevision||row.activationVersion!==choice.expectedActivationVersion||row.releaseDraftRevision!==choice.expectedReleaseDraftRevision)throw Error("CHATBOT_MANAGED_REVISION_CONFLICT");
 if(choice.expectedDraftRevision===2147483647)throw Error("CHATBOT_REVISION_LIMIT");
 const {draft,release}=decodeManagedReleaseWorkspace(row,siteId);
 if(compareManagedProjection(draft,release).identical)throw Error("CHATBOT_MANAGED_COMMANDS_IDENTICAL");
 const revision=choice.expectedDraftRevision+1,restored=restoredManagedCommands(draft,release,siteId,revision);
 if(!restored)throw Error("CHATBOT_MANAGED_RESTORE_INCOMPATIBLE");
 const now=Date.now(),gate=draftAuthorization(env,siteId,actor,now);
 if(!supportedManagedHistory(env,siteId)||!gate)throw Error("CHATBOT_MANAGED_HISTORY_DENIED");
 // The exact stored release and draft JSON are required even if a future
 // writer accidentally reuses a revision; logout/site revocation also fences
 // the CAS. Only a NEW draft is written; never any active/private state.
 const result=await env.DB.prepare(`UPDATE chatbot_configs SET draft_revision=draft_revision+1,draft_json=?,updated_at=?
  WHERE site_id=? AND draft_revision=? AND draft_json=?
  AND EXISTS(SELECT 1 FROM sites WHERE id=chatbot_configs.site_id AND status='active')
  AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations a
   WHERE a.site_id=chatbot_configs.site_id AND a.activation_version=? AND a.draft_revision=?
   AND a.compiled_commands_json=? AND a.attempt_id=? AND a.channel_user_id=? AND a.bot_user_id=? AND a.paused=? AND a.updated_at_ms=?)
  AND ${gate.sql}`).bind(JSON.stringify(restored),now,siteId,row.draftRevision,row.draftJson,row.activationVersion,row.releaseDraftRevision,row.releaseJson,row.releaseAttempt,row.releaseChannel,row.releaseBot,row.releasePaused,row.releaseUpdated,...gate.args).run();
 if(result.meta.changes!==1)throw Error("CHATBOT_MANAGED_REVISION_CONFLICT");
 return {scope:managedHistoryScope.scope,revision,activationVersion:row.activationVersion,releaseDraftRevision:row.releaseDraftRevision,draft:restored};
}

/** The canonical Community virtual ledger survives bot-mode changes. This
 * read-only administrator lookup is neither a managed-only earning report
 * nor a Twitch viewer directory. Deliberately omit raw source/reversal IDs,
 * actor IDs and adjustment reason text. No write/provider credentials. */
const managedPointsHistoryLimit=20;
export const validManagedPointsViewerId=(value:unknown):value is string=>typeof value==="string"&&/^[1-9]\d{0,31}$/.test(value);
export function managedPointsReadAvailable(env:Env,siteId:string):boolean{
 return supportedManagedHistory(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY==="enabled";
}
type ManagedPointsEntry={kind:"earn"|"spend"|"refund"|"adjust";delta:number;balanceAfter:number;createdAtMs:number};
const pointBalance=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=CHATBOT_POINTS_BALANCE_LIMIT;
function validManagedPointsEntry(value:unknown,now:number):value is ManagedPointsEntry{
 return record(value)&&Object.keys(value).length===4&&["earn","spend","refund","adjust"].includes(String(value.kind))&&
  typeof value.kind==="string"&&typeof value.delta==="number"&&Number.isSafeInteger(value.delta)&&value.delta!==0&&Math.abs(value.delta)<=CHATBOT_POINTS_BALANCE_LIMIT&&
  (value.kind==="earn"?value.delta>=1&&value.delta<=100:value.kind==="spend"?value.delta<0:value.kind==="refund"?value.delta>0:true)&&
  pointBalance(value.balanceAfter)&&pointBalance(value.balanceAfter-value.delta)&&typeof value.createdAtMs==="number"&&Number.isSafeInteger(value.createdAtMs)&&value.createdAtMs>=0&&value.createdAtMs<=now;
}
/** Holds are a property of the canonical ledger, not the current runtime
 * toggle. An unreadable schema is not evidence that no points are held. */
async function hasCostHolds(env:Env){
 const present=await managedCostHoldStoragePresent(env.DB);
 if(typeof present!=="boolean")throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 return present;
}
function heldProjection(balance:unknown,held:unknown){
 if(!pointBalance(balance)||!pointBalance(held)||held>balance)throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 return {held,available:balance-held};
}
/** First-site legacy reads keep their public history/level shape and use the
 * same exact actor/site fence and atomic canonical/spendable balance math. */
export async function readLegacyPointsBalance(env:Env,siteId:string,userId:string,actor:DraftActor){
 const gate=draftAuthorization(env,siteId,actor,Date.now());
 if(siteId!==DEFAULT_SITE_ID||!gate||!/^\d{1,32}$/.test(userId))throw Error("CHATBOT_MANAGED_POINTS_DENIED");
 const withHolds=await hasCostHolds(env);
 const row=await env.DB.prepare(`SELECT COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=s.id AND platform='twitch' AND user_id=?),0) AS balance,
  ${withHolds?"(SELECT COALESCE(sum(h.cost),0) FROM twitch_managed_chatbot_cost_holds h WHERE h.site_id=s.id AND h.user_id=? AND h.state IN ('held','review_required'))":"0"} AS held
  FROM sites s WHERE s.id=? AND s.status='active' AND ${gate.sql}`).bind(userId,...(withHolds?[userId]:[]),siteId,...gate.args).first<{balance:number;held:number}>();
 if(!row)throw Error("CHATBOT_MANAGED_POINTS_DENIED");
 return {balance:row.balance,...heldProjection(row.balance,row.held)};
}
/** UTC calendar days, including today. The existing immutable ledger caps
 * each viewer at 1,000 earned points/day, therefore at most 7,000 earn rows
 * can contribute. A seventh-day boundary is not a rolling watchtime claim. */
const ACTIVITY_DAY_MS=86400000;
function projectManagedActivityWeek(raw:unknown,endDay:number){
 if(typeof raw!=="string"||raw.length>2048)return null;
 let rows:unknown;try{rows=JSON.parse(raw);}catch{return null;}
 if(!Array.isArray(rows)||rows.length>7)return null;
 const startDay=endDay-6,days=Array.from({length:7},(_,i)=>({utcDay:startDay+i,earned:0,events:0})),seen=new Set<number>();
 let priorDay=startDay-1;
 for(const x of rows){
  if(!record(x)||Object.keys(x).length!==3||typeof x.utcDay!=="number"||!Number.isSafeInteger(x.utcDay)||x.utcDay<startDay||x.utcDay>endDay||x.utcDay<=priorDay||seen.has(x.utcDay)||
   typeof x.earned!=="number"||!Number.isSafeInteger(x.earned)||x.earned<1||x.earned>1000||
   typeof x.events!=="number"||!Number.isSafeInteger(x.events)||x.events<1||x.events>x.earned||x.earned>x.events*100)return null;
  seen.add(x.utcDay);priorDay=x.utcDay;days[x.utcDay-startDay]={utcDay:x.utcDay,earned:x.earned,events:x.events};
 }
 return {basis:"verified_activity_earn_only" as const,utcStartDay:startDay,utcEndDay:endDay,days,totalEarned:days.reduce((n,x)=>n+x.earned,0),events:days.reduce((n,x)=>n+x.events,0),activeDays:days.filter(x=>x.events>0).length};
}
export async function readManagedPointsAccount(env:Env,siteId:string,userId:string,actor:DraftActor|undefined){
 const now=Date.now(),gate=draftAuthorization(env,siteId,actor,now),endDay=Math.floor(now/ACTIVITY_DAY_MS);
 if(!managedPointsReadAvailable(env,siteId)||!gate||!actor||!validManagedPointsViewerId(userId))throw Error("CHATBOT_MANAGED_POINTS_DENIED");
 const withHolds=await hasCostHolds(env);
 // The outer SELECT must return an active authorized site row before any
 // private projection. A bounded indexed subquery gives one consistent read
 // of the exact viewer's latest 20 entries plus a truncation sentinel. No
 // other viewer or other site's balance/history is inspected.
 const row=await env.DB.prepare(`SELECT (SELECT b.balance FROM chatbot_loyalty_balances b
    WHERE b.site_id=s.id AND b.platform='twitch' AND b.user_id=?) AS balance,
   ${withHolds?"(SELECT COALESCE(sum(h.cost),0) FROM twitch_managed_chatbot_cost_holds h WHERE h.site_id=s.id AND h.user_id=? AND h.state IN ('held','review_required'))":"0"} AS held,
   (SELECT json_group_array(json_object('kind',h.kind,'delta',h.delta,'balanceAfter',h.balance_after,'createdAtMs',h.created_at_ms))
    FROM (SELECT e.kind,e.delta,e.balance_after,e.created_at_ms FROM chatbot_loyalty_ledger e
      WHERE e.site_id=s.id AND e.platform='twitch' AND e.user_id=? ORDER BY e.created_at_ms DESC,e.source_key DESC LIMIT 21) h) AS recent_json,
   (SELECT COALESCE(sum(earned.delta),0) FROM (SELECT x.delta FROM chatbot_loyalty_ledger x
      WHERE x.site_id=s.id AND x.platform='twitch' AND x.user_id=? AND x.earn_day IS NOT NULL AND x.kind='earn' LIMIT 10000) earned) AS earned,
   (SELECT json_group_array(json_object('utcDay',w.earn_day,'earned',w.earned,'events',w.events)) FROM
     (SELECT a.earn_day,sum(a.delta) AS earned,count(*) AS events FROM
       (SELECT week.earn_day,week.delta FROM chatbot_loyalty_ledger week INDEXED BY chatbot_loyalty_activity
        WHERE week.site_id=s.id AND week.platform='twitch' AND week.user_id=? AND week.earn_day BETWEEN ? AND ? AND week.created_at_ms<=? AND week.kind='earn' LIMIT 7001) a
       GROUP BY a.earn_day ORDER BY a.earn_day) w) AS activity_week_json
   FROM sites s WHERE s.id=? AND s.status='active' AND ${gate.sql}`).bind(userId,...(withHolds?[userId]:[]),userId,userId,userId,endDay-6,endDay,now,siteId,...gate.args).first<{balance:number|null;held:number;recent_json:string;earned:number;activity_week_json:string}>();
 if(!row)throw Error("CHATBOT_MANAGED_POINTS_DENIED");
 const known=row.balance!==null;
 if(known&&!pointBalance(row.balance)||typeof row.recent_json!=="string"||row.recent_json.length>8192)throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 let recent:unknown;try{recent=JSON.parse(row.recent_json);}catch{throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");}
 if(!Array.isArray(recent)||recent.length>managedPointsHistoryLimit+1||!recent.every(x=>validManagedPointsEntry(x,now))||recent.some((x,i)=>i>0&&recent[i-1].createdAtMs<x.createdAtMs)||known!==(recent.length>0))throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 const level=projectChatbotLoyaltyLevel(row.earned),activityWeek=projectManagedActivityWeek(row.activity_week_json,endDay);
 if(!level||!activityWeek||activityWeek.totalEarned>row.earned||!known&&(row.held!==0||row.earned!==0||activityWeek.events!==0))throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 for(const day of activityWeek.days){const sample=recent.filter(x=>x.kind==="earn"&&Math.floor(x.createdAtMs/ACTIVITY_DAY_MS)===day.utcDay);if(sample.length>day.events||sample.reduce((n,x)=>n+x.delta,0)>day.earned)throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");}
 return {scope:"site-community-virtual-ledger",pointsKind:CHATBOT_POINTS_KIND,sampledAt:now,known,balance:row.balance,...(known?{...heldProjection(row.balance,row.held),level,activityWeek}:{held:null,available:null}),recent:recent.slice(0,managedPointsHistoryLimit),hasMore:recent.length>managedPointsHistoryLimit};
}


/** Explicit manager-only leaderboard of the canonical virtual ledger. One
 * bounded indexed query, never a provider viewer directory or watch metric. */
export type ManagedPointsLeaderboardCursor={balance:number;userId:string};
export async function readManagedPointsLeaderboard(env:Env,siteId:string,actor:DraftActor,legacyFirstSite=false,cursor?:ManagedPointsLeaderboardCursor){
 const sampledAt=Date.now(),gate=draftAuthorization(env,siteId,actor,sampledAt);
 if(!(managedPointsReadAvailable(env,siteId)||legacyFirstSite&&siteId===DEFAULT_SITE_ID)||!gate||!actor||cursor&&(!validManagedPointsViewerId(cursor.userId)||!pointBalance(cursor.balance)||cursor.balance<=0))throw Error("CHATBOT_MANAGED_POINTS_DENIED");
 const withHolds=await hasCostHolds(env);
 // The tie and lower-balance branches each seek the existing compound index
 // and are independently bounded before the final 51-row merge. No OFFSET,
 // no unbounded rank scan, no user ID in the URL or provider lookup.
 const candidates=cursor?`SELECT user_id,balance FROM (
   SELECT * FROM (SELECT b.user_id,b.balance FROM chatbot_loyalty_balances b WHERE b.site_id=s.id AND b.platform='twitch' AND b.balance=? AND b.user_id>? ORDER BY b.balance DESC,b.user_id ASC LIMIT 51)
   UNION ALL SELECT * FROM (SELECT b.user_id,b.balance FROM chatbot_loyalty_balances b WHERE b.site_id=s.id AND b.platform='twitch' AND b.balance>0 AND b.balance<? ORDER BY b.balance DESC,b.user_id ASC LIMIT 51)
 ) ORDER BY balance DESC,user_id ASC LIMIT 51`:"SELECT b.user_id,b.balance FROM chatbot_loyalty_balances b WHERE b.site_id=s.id AND b.platform='twitch' AND b.balance>0 ORDER BY b.balance DESC,b.user_id ASC LIMIT 51";
 const anchor=cursor?"EXISTS(SELECT 1 FROM chatbot_loyalty_balances cb WHERE cb.site_id=s.id AND cb.platform='twitch' AND cb.user_id=? AND cb.balance=?)":"1";
 const args=cursor?[cursor.userId,cursor.balance,cursor.balance,cursor.userId,cursor.balance]:[];
 const row=await env.DB.prepare(`SELECT (${anchor}) cursor_valid,(SELECT json_group_array(json_object('user_id',r.user_id,'balance',r.balance,'held',
   ${withHolds?"(SELECT COALESCE(sum(h.cost),0) FROM twitch_managed_chatbot_cost_holds h WHERE h.site_id=s.id AND h.user_id=r.user_id AND h.state IN ('held','review_required'))":"0"}))
   FROM (${candidates}) r) AS entries_json FROM sites s
   WHERE s.id=? AND s.status='active' AND ${gate.sql}`).bind(...args,siteId,...gate.args).first<{entries_json:string;cursor_valid:number}>();
 if(!row)throw Error("CHATBOT_MANAGED_POINTS_DENIED");
 if(row.cursor_valid!==0&&row.cursor_valid!==1||!cursor&&row.cursor_valid!==1)throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 if(cursor&&row.cursor_valid===0)return {scope:"site-community-virtual-ledger",pointsKind:CHATBOT_POINTS_KIND,sampledAt,entries:[],hasMore:false,cursorStale:true as const};
 if(typeof row.entries_json!=="string"||row.entries_json.length>12288)throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 let entries:unknown;try{entries=JSON.parse(row.entries_json);}catch{throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");}
 if(!Array.isArray(entries)||entries.length>51||!entries.every(x=>record(x)&&Object.keys(x).length===3&&(validManagedPointsViewerId(x.user_id)||legacyFirstSite&&typeof x.user_id==="string"&&/^\d{1,32}$/.test(x.user_id))&&pointBalance(x.balance)&&x.balance>0&&pointBalance(x.held)&&x.held<=x.balance))throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 const ordered=(a:{balance:unknown;user_id:unknown},b:{balance:unknown;user_id:unknown})=>Number(a.balance)>Number(b.balance)||a.balance===b.balance&&String(a.user_id)<String(b.user_id);
 if(new Set(entries.map(x=>x.user_id)).size!==entries.length||entries.some((x,i)=>i>0&&!ordered(entries[i-1],x))||cursor&&entries.some(x=>x.user_id===cursor.userId||!ordered({balance:cursor.balance,user_id:cursor.userId},x)))throw Error("CHATBOT_MANAGED_POINTS_UNAVAILABLE");
 return {scope:"site-community-virtual-ledger",pointsKind:CHATBOT_POINTS_KIND,sampledAt,entries:entries.slice(0,50).map(x=>({user_id:x.user_id,balance:x.balance,...heldProjection(x.balance,x.held)})),hasMore:entries.length>50};
}
export async function adjustManagedPointsAccount(env:Env,siteId:string,actor:DraftActor,input:{userId:string;sourceId:string;delta:number;reason:string}){
 const now=Date.now(),gate=draftAuthorization(env,siteId,actor,now);
 if(!managedPointsReadAvailable(env,siteId)||!gate||!actor||!validManagedPointsViewerId(input.userId))throw Error("CHATBOT_MANAGED_POINTS_DENIED");
 // The same append and balance trigger as every other virtual points
 // operation, with site/session/domain authorization IN the INSERT. The
 // source key gives idempotence; no provider request or ledger rewrite.
 const result=await adjustChatbotPoints(env.DB,{siteId,platform:"twitch",userId:input.userId},{sourceId:input.sourceId,delta:input.delta,reason:input.reason,actorId:actor.userId,nowMs:now},gate);
 if(result.status==="blocked")return result;
 const {kind,delta,balance_after,created_at_ms}=result.entry;
 return {status:result.status,pointsKind:result.pointsKind,entry:{kind,delta,balance_after,created_at_ms}};
}
