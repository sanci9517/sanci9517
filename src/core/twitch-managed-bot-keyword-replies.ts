import {normalizeChatbotKeywordAliases} from "./chatbot-keywords";
import {decodeManagedStreamRule,type ManagedStreamRule} from "./twitch-managed-bot-stream-rules";
import {CHATBOT_WORKSPACE_FLOW_LIMIT} from "./chatbot-flows";
/** Versioned immutable managed command extension. Literal V1 snapshots stay
 * compatible; V2 can include strictly bounded, signed-event-only graphs. */
import {normalizeChatbotKeyword,chatbotKeywordCandidates} from "./chatbot-keywords";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";
import {compileChatbotConfig,chatbotCommandRoot,type ChatbotConfig} from "./chatbot-commands";
import {normalizeChatbotModerationPolicy,type ChatbotModerationPolicy} from "./chatbot-moderation";
import {managedModerationDeletePolicy,normalizeManagedModerationDeleteActor} from "./twitch-managed-bot-moderation-delete-policy";
import type {ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {decodeManagedKeywordGraph,decodeManagedCommandFlow,type ManagedKeywordRule,type ManagedCommandFlow} from "./twitch-managed-bot-keyword-flow";
import {normalizeChatbotLoyaltyPolicy,type ChatbotLoyaltyPolicy} from "./chatbot-loyalty";
import {CHATBOT_VIEWER_REWARD_TRIGGERS} from "./chatbot-viewer-rewards";
import {managedViewerRewardCommandId} from "./twitch-managed-bot-viewer-rewards-capability";
import {decodeManagedWelcomeRule,MANAGED_WELCOME_RECEIPT_ID,type ManagedWelcomeRule} from "./twitch-managed-bot-welcome";
export const MANAGED_KEYWORD_COOLDOWN_SECONDS=60;
const FLOW_ID=/^[A-Za-z0-9_-]{1,123}$/u;
type RecordValue=Record<string,unknown>;
const obj=(x:unknown):x is RecordValue=>typeof x==="object"&&x!==null&&!Array.isArray(x);
const exact=(x:RecordValue,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export type ManagedKeywordReply=Readonly<{id:string;keyword:string;message:string}>;
export type ManagedKeywordAliasesReply=Readonly<{id:string;keyword:string;aliases:readonly string[];message:string}>;
const literal=(x:unknown):string|null=>{
 if(typeof x!=="string"||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(x))return null;
 const text=normalizeTwitchChatMessage(x);
 return text&&!text.startsWith("/")?text:null;
};
export function managedKeywordReplyFromFlow(raw:unknown):ManagedKeywordReply|null{
 if(!obj(raw)||raw.enabled!==true||typeof raw.id!=="string"||!FLOW_ID.test(raw.id)||
  !obj(raw.trigger)||raw.trigger.kind!=="chat.keyword"||!exact(raw.trigger,["kind","reference"])||
  !Array.isArray(raw.nodes)||raw.nodes.length!==1||!Array.isArray(raw.edges)||raw.edges.length!==0)return null;
 const node=raw.nodes[0];
 if(!obj(node)||node.kind!=="action"||node.id!==raw.entry||!obj(node.action)||node.action.kind!=="chat.reply"||!exact(node.action,["kind","text"]))return null;
 const keyword=normalizeChatbotKeyword(raw.trigger.reference),message=literal(node.action.text);
 return keyword&&message?{id:"flow:"+raw.id,keyword,message}:null;
}
export function managedKeywordAliasesFromFlow(raw:unknown):ManagedKeywordAliasesReply|null{
 if(!obj(raw)||raw.enabled!==true||typeof raw.id!=="string"||!FLOW_ID.test(raw.id)||
  !obj(raw.trigger)||raw.trigger.kind!=="chat.keyword.any"||!exact(raw.trigger,["kind","reference"])||
  !Array.isArray(raw.nodes)||raw.nodes.length!==1||!Array.isArray(raw.edges)||raw.edges.length!==0)return null;
 const node=raw.nodes[0];if(!obj(node)||node.kind!=="action"||node.id!==raw.entry||!obj(node.action)||node.action.kind!=="chat.reply"||!exact(node.action,["kind","text"]))return null;
 const aliases=normalizeChatbotKeywordAliases(raw.trigger.reference),message=literal(node.action.text);
 return aliases&&message?Object.freeze({id:"flow:"+raw.id,keyword:aliases.join(" | "),aliases,message}):null;
}
function decodeAliases(entry:unknown):ManagedKeywordAliasesReply|null{
 if(!obj(entry)||!exact(entry,["id","keyword","aliases","message"])||typeof entry.id!=="string"||!entry.id.startsWith("flow:")||!FLOW_ID.test(entry.id.slice(5))||
  typeof entry.keyword!=="string"||typeof entry.message!=="string"||literal(entry.message)!==entry.message||!Array.isArray(entry.aliases))return null;
 const aliases=normalizeChatbotKeywordAliases(entry.keyword),rawAliases=entry.aliases;
 if(!aliases||aliases.join(" | ")!==entry.keyword||aliases.length!==rawAliases.length||aliases.some((v,i)=>v!==rawAliases[i]))return null;
 return Object.freeze({id:entry.id,keyword:entry.keyword,aliases,message:entry.message});
}
/** Legacy snapshots remain byte-compatible. A versioned top-level extension is used
 * only when a release explicitly contains supported enabled FAQ flows. */
export function serializeManagedCommandConfig(config:ChatbotConfig,replies:readonly ManagedKeywordRule[],moderation:ChatbotModerationPolicy|null=null,loyalty:ChatbotLoyaltyPolicy|null=null,viewerRewards=false,costCommands=false,moderationDeleteActor:ManagedLifecycleActor|null=null,commandFlows:readonly ManagedCommandFlow[]=[],streamRules:readonly ManagedStreamRule[]=[],welcomeRule:ManagedWelcomeRule|null=null):string{
 const keywordExtension=replies.length?replies.some(r=>"aliases" in r)?{managedKeywordRulesV3:replies}:replies.some(r=>"flow" in r)?{managedKeywordRulesV2:replies}:{managedKeywordRepliesV1:replies}:{};
 return JSON.stringify({...config,...keywordExtension,...(commandFlows.length?{managedCommandFlowsV1:commandFlows}:{}),...(streamRules.length?{managedStreamRulesV1:streamRules}:{}),...(welcomeRule?{managedWelcomeV1:welcomeRule}:{}),...(moderation?(moderation.mode==="enforce"?{managedModerationDeleteV2:{policy:moderation,actor:moderationDeleteActor}}:{managedModerationV1:moderation}):{}),...(loyalty?{managedLoyaltyV1:loyalty}:{}),...(viewerRewards?{managedViewerRewardsV1:{enabled:true}}:{}),...(costCommands?{managedCostCommandsV1:{enabled:true}}:{})});
}
function decodeLiteral(entry:unknown):ManagedKeywordReply|null{
 if(!obj(entry)||!exact(entry,["id","keyword","message"])||typeof entry.id!=="string"||!entry.id.startsWith("flow:")||!FLOW_ID.test(entry.id.slice(5))||
  typeof entry.keyword!=="string"||normalizeChatbotKeyword(entry.keyword)!==entry.keyword||typeof entry.message!=="string"||literal(entry.message)!==entry.message)return null;
 return {id:entry.id,keyword:entry.keyword,message:entry.message};
}
export function decodeManagedCommandConfig(raw:unknown):{config:ChatbotConfig;keywordReplies:ManagedKeywordRule[];commandFlows:ManagedCommandFlow[];streamRules:ManagedStreamRule[];welcomeRule?:ManagedWelcomeRule;moderation:ChatbotModerationPolicy|null;moderationDeleteActor:ManagedLifecycleActor|null;loyalty:ChatbotLoyaltyPolicy|null;viewerRewards:boolean;costCommands:boolean}|null{
 let config:unknown=raw,keywordReplies:ManagedKeywordRule[]=[],moderation:ChatbotModerationPolicy|null=null,moderationDeleteActor:ManagedLifecycleActor|null=null,loyalty:ChatbotLoyaltyPolicy|null=null,viewerRewards=false,costCommands=false;
 if(obj(config)&&Object.hasOwn(config,"managedModerationDeleteV2")){
  if(Object.hasOwn(config,"managedModerationV1"))return null;
  const {managedModerationDeleteV2:release,...rest}=config;
  if(!obj(release)||!exact(release,["policy","actor"]))return null;
  moderation=normalizeChatbotModerationPolicy(release.policy);
  if(!moderation||!managedModerationDeletePolicy(moderation))return null;
  moderationDeleteActor=normalizeManagedModerationDeleteActor(release.actor,moderation.siteId);
  if(!moderationDeleteActor)return null;
  config=rest;
 }
 if(obj(config)&&Object.hasOwn(config,"managedModerationV1")){
  const {managedModerationV1:rulePolicy,...rest}=config;
  moderation=normalizeChatbotModerationPolicy(rulePolicy);
  if(!moderation||moderation.mode!=="dry-run"||!moderation.rules.some(r=>r.enabled))return null;
  config=rest;
 }
 if(obj(config)&&Object.hasOwn(config,"managedLoyaltyV1")){
  const {managedLoyaltyV1:policy,...rest}=config;
  loyalty=normalizeChatbotLoyaltyPolicy(policy);
  if(!loyalty?.enabled)return null;
  config=rest;
 }
 if(obj(config)&&Object.hasOwn(config,"managedViewerRewardsV1")){
  const {managedViewerRewardsV1:policy,...rest}=config;
  if(!loyalty||!obj(policy)||!exact(policy,["enabled"])||policy.enabled!==true)return null;
  viewerRewards=true;config=rest;
 }
 if(obj(config)&&Object.hasOwn(config,"managedCostCommandsV1")){
  const {managedCostCommandsV1:policy,...rest}=config;
  if(!loyalty||!obj(policy)||!exact(policy,["enabled"])||policy.enabled!==true)return null;
  costCommands=true;config=rest;
 }
 let welcomeRule:ManagedWelcomeRule|undefined;
 if(obj(config)&&Object.hasOwn(config,"managedWelcomeV1")){
  const {managedWelcomeV1:welcome,...rest}=config;
  const normalized=decodeManagedWelcomeRule(welcome);if(!normalized)return null;
  welcomeRule=normalized;config=rest;
 }
 let rules:unknown=null,keywordVersion=0,commandFlowRaw:unknown=null,streamRaw:unknown=null;
 if(obj(config)&&Object.hasOwn(config,"managedStreamRulesV1")){
  const {managedStreamRulesV1:streams,...rest}=config;
  if(!Array.isArray(streams)||!streams.length||streams.length>2)return null;
  streamRaw=streams;config=rest;
 }
 if(obj(config)&&Object.hasOwn(config,"managedCommandFlowsV1")){
  const {managedCommandFlowsV1:flows,...rest}=config;
  if(!Array.isArray(flows)||!flows.length||flows.length>CHATBOT_WORKSPACE_FLOW_LIMIT)return null;
  commandFlowRaw=flows;config=rest;
 }
 if(obj(config)){
  const keys=["managedKeywordRepliesV1","managedKeywordRulesV2","managedKeywordRulesV3"].filter(k=>Object.hasOwn(config as object,k));
  if(keys.length>1)return null;
  if(keys.length===1){
   const key=keys[0]!;keywordVersion=key==="managedKeywordRepliesV1"?1:key==="managedKeywordRulesV2"?2:3;
   const {[key]:rawRules,...rest}=config;rules=rawRules;
   if(!Array.isArray(rules)||!rules.length||rules.length>CHATBOT_WORKSPACE_FLOW_LIMIT)return null;
   config=rest;
  }
 }
 const compiled=compileChatbotConfig(config);
 if(!compiled.ok||costCommands!==compiled.config.commands.some(c=>c.enabled&&c.pointsCost>0))return null;
 if(viewerRewards&&compiled.config.commands.some(c=>managedViewerRewardCommandId(c.id)||compiled.config.prefix==="!"&&[c.trigger,...c.aliases].some(x=>(CHATBOT_VIEWER_REWARD_TRIGGERS as readonly string[]).includes(chatbotCommandRoot(x)))))return null;
 if(rules!==null){
  const ids=new Set<string>();
  for(const entry of rules as unknown[]){
   const rule=decodeLiteral(entry)??(keywordVersion>=2?decodeManagedKeywordGraph(entry,{...compiled.config,loyaltyEnabled:!!loyalty}):null)??(keywordVersion===3?decodeAliases(entry):null);
   if(!rule||ids.has(rule.id)||compiled.config.commands.some(c=>c.id===rule.id))return null;
   ids.add(rule.id);keywordReplies.push(rule);
  }
  if(keywordVersion===2&&!keywordReplies.some(r=>"flow" in r))return null;
  if(keywordVersion===3&&!keywordReplies.some(r=>"aliases" in r))return null;
 }
 if(moderation&&(moderation.siteId!==compiled.config.siteId||moderation.broadcasterId!==compiled.config.channelId||moderation.revision!==compiled.config.revision))return null;
 const commandFlows:ManagedCommandFlow[]=[];
 if(commandFlowRaw!==null){
  for(const rawFlow of commandFlowRaw as unknown[]){
   const rule=decodeManagedCommandFlow(rawFlow,compiled.config);
   if(!rule||keywordReplies.some(r=>r.id===rule.id)||compiled.config.commands.some(c=>c.id===rule.id)||
      commandFlows.some(r=>r.id===rule.id||r.commandId===rule.commandId))return null;
   commandFlows.push(rule);
  }
  if(commandFlows.length+keywordReplies.length>CHATBOT_WORKSPACE_FLOW_LIMIT)return null;
 }
 const streamRules:ManagedStreamRule[]=[];
 if(streamRaw!==null)for(const item of streamRaw as unknown[]){
  const rule=decodeManagedStreamRule(item);
  if(!rule||keywordReplies.some(r=>r.id===rule.id)||commandFlows.some(r=>r.id===rule.id)||compiled.config.commands.some(c=>c.id===rule.id)||streamRules.some(r=>r.id===rule.id||r.type===rule.type))return null;
  streamRules.push(rule);
 }
 if(welcomeRule&&(keywordReplies.some(r=>r.id===welcomeRule!.id)||commandFlows.some(r=>r.id===welcomeRule!.id)||streamRules.some(r=>r.id===welcomeRule!.id)||compiled.config.commands.some(c=>c.id===welcomeRule!.id||c.id===MANAGED_WELCOME_RECEIPT_ID)))return null;
 if(keywordReplies.length+commandFlows.length+streamRules.length+(welcomeRule?1:0)>CHATBOT_WORKSPACE_FLOW_LIMIT)return null;
 return {config:compiled.config,keywordReplies,commandFlows,streamRules,...(welcomeRule?{welcomeRule}:{}),moderation,moderationDeleteActor,loyalty,viewerRewards,costCommands};
}
/** A prefixed message is never a keyword, even when the command is unknown.
 * Exactly one matching flow in saved order may consume a delivery. */
export function selectManagedKeywordReply(replies:readonly ManagedKeywordReply[],prefix:string,text:string):ManagedKeywordReply|undefined{
 if(typeof text!=="string"||text.trimStart().startsWith(prefix))return;
 const words=chatbotKeywordCandidates(text);
 return replies.find(r=>words.has(r.keyword));
}
