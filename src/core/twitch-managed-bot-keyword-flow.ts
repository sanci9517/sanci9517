/** One-message managed keyword graph adapter. This is not a delayed effect
 * executor: the existing pure flow compiler/planner resolves at most ONE
 * terminal chat reply from the signed EventSub event, synchronously/in-memory.
 * The caller must pass the existing managed command receipt/final-send fence
 * before any provider effect. No private bot runs, outbox, provider grant,
 * arbitrary message text, viewer ID template, or state mutation is added. */
import {compileChatbotFlow,planChatbotFlow,CHATBOT_WORKSPACE_FLOW_LIMIT,type ChatbotFlowConfig,type FlowVariable} from "./chatbot-flows";
import {chatbotKeywordCandidates} from "./chatbot-keywords";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";
import {CHATBOT_POINTS_BALANCE_LIMIT} from "./chatbot-loyalty";
import {resolveChatbotCommand,type ChatbotConfig,type ChatbotCommand} from "./chatbot-commands";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import type {ManagedKeywordReply,ManagedKeywordAliasesReply} from "./twitch-managed-bot-keyword-replies";

export const MANAGED_KEYWORD_GRAPH_LIMITS=Object.freeze({nodes:16,edges:16,actions:8});
const FLOW_ID=/^[A-Za-z0-9_-]{1,123}$/u;
const EVENT_ID=/^[A-Za-z0-9_-]{1,128}$/u;
const USER_ID=/^[1-9][0-9]{0,31}$/u;
const UNSAFE_TEXT=/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const DISPLAY_NAME_TOKEN="{{user.display_name}}";
const NUMERIC_OPERATORS=new Set(["eq","neq","lt","lte","gt","gte"]);
const ROLE_VARIABLES:ReadonlySet<FlowVariable>=new Set(["role.owner","role.moderator","role.vip","role.subscriber"]);
type Binding=Pick<ChatbotConfig,"siteId"|"channelId"|"revision">&{loyaltyEnabled?:boolean};
type RuntimeBinding=Binding&Pick<ChatbotConfig,"botUserId"|"automationUserIds">;
type Row=Record<string,unknown>;
export type ManagedKeywordGraph=Readonly<{id:string;keyword:string;flow:ChatbotFlowConfig}>;
export type ManagedKeywordRule=ManagedKeywordReply|ManagedKeywordGraph|ManagedKeywordAliasesReply;
export type ManagedCommandFlow=Readonly<{id:string;commandId:string;flow:ChatbotFlowConfig}>;

function jsonObject(value:unknown):value is Row{
 if(typeof value!=="object"||value===null||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return false;
 return Reflect.ownKeys(value).every(key=>typeof key==="string"&&!!Object.getOwnPropertyDescriptor(value,key)?.enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key)!,"value"));
}
const exact=(value:Row,keys:readonly string[])=>Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
function freeze<T>(value:T):T{
 if(value&&typeof value==="object"&&!Object.isFrozen(value)){
  for(const child of Object.values(value))freeze(child);
  Object.freeze(value);
 }
 return value;
}
function replyTemplate(raw:string):string|null{
 // Explicit allowlist, not expression evaluation. A slash or control marker
 // is rejected both before activation and after display-name substitution.
 if(UNSAFE_TEXT.test(raw.replaceAll(DISPLAY_NAME_TOKEN,"")))return null;
 const normalized=normalizeTwitchChatMessage(raw);
 return normalized&&!normalized.startsWith("/")?normalized:null;
}
function resolvedText(value:unknown):string|null{
 if(typeof value!=="string"||UNSAFE_TEXT.test(value))return null;
 const text=normalizeTwitchChatMessage(value);
 return text&&!text.startsWith("/")?text:null;
}

/** Validate every reachable branch, not merely the currently selected path.
 * A transition label is functional (≤1 edge). An action is terminal. Thus a
 * deterministic traversal can reach at most one action for each occurrence;
 * neither a successful nor a failed send may unlock a later effect. */
function checkedGraph(raw:unknown,binding:Binding,requireCanonical:boolean,kind:"chat.keyword"|"chat.command"="chat.keyword"):ChatbotFlowConfig|null{
 const compiled=compileChatbotFlow(raw);
 if(!compiled.ok)return null;
 const flow=compiled.config;
 if(flow.siteId!==binding.siteId||flow.channelId!==binding.channelId||flow.revision!==binding.revision||flow.platform!=="twitch"||
  !flow.enabled||flow.trigger.kind!==kind||!flow.trigger.reference||!FLOW_ID.test(flow.id)||
  flow.nodes.length>MANAGED_KEYWORD_GRAPH_LIMITS.nodes||flow.edges.length>MANAGED_KEYWORD_GRAPH_LIMITS.edges||
  compiled.requiredCapabilities.length!==1||compiled.requiredCapabilities[0]!=="twitch.chat.send")return null;
 if(requireCanonical&&(!jsonObject(raw)||!jsonObject(raw.trigger)||raw.trigger.reference!==flow.trigger.reference))return null;
 const source=new Map(flow.nodes.map(node=>[node.id,node])),labels=new Set<string>();
 let actions=0;
 for(const edge of flow.edges){
  const node=source.get(edge.from);
  if(!node||!(node.kind==="condition"||node.kind==="chance")||!(edge.when==="true"||edge.when==="false"))return null;
  const label=edge.from+":"+edge.when;
  if(labels.has(label))return null;
  labels.add(label);
 }
 for(const node of flow.nodes){
  switch(node.kind){
   case "condition":
    if(ROLE_VARIABLES.has(node.variable)){
     if(typeof node.value!=="boolean"||!(node.operator==="eq"||node.operator==="neq"))return null;
    }else if(node.variable==="clock.minute"||node.variable==="points.balance"){
     if(node.variable==="points.balance"&&(kind==="chat.command"||binding.loyaltyEnabled!==true))return null;
     const max=node.variable==="clock.minute"?1439:CHATBOT_POINTS_BALANCE_LIMIT;
     if(typeof node.value!=="number"||!Number.isSafeInteger(node.value)||node.value<0||node.value>max||!NUMERIC_OPERATORS.has(node.operator))return null;
    }else return null;
    break;
   case "chance":case "stop":break;
   case "action":{
    if(++actions>MANAGED_KEYWORD_GRAPH_LIMITS.actions||node.action.kind!=="chat.reply")return null;
    const normalized=replyTemplate(node.action.text);
    if(!normalized||(requireCanonical&&normalized!==node.action.text))return null;
    node.action.text=normalized;
    break;
   }
   default:return null;
  }
 }
 if(!actions)return null;
 return freeze(flow);
}

/** Draft workspace has already compiled graph shape and stripped site/channel
 * fields; nevertheless bind it here, and reject contradictory explicit scope
 * fields instead of letting stale/foreign input overwrite identity. */
export function compileManagedKeywordGraph(raw:unknown,binding:Binding):ManagedKeywordGraph|null{
 try{
  if(!jsonObject(raw))return null;
  for(const [key,value] of [["siteId",binding.siteId],["channelId",binding.channelId],["platform","twitch"],["revision",binding.revision]] as const)
   if(Object.hasOwn(raw,key)&&raw[key]!==value)return null;
  const flow=checkedGraph({...raw,siteId:binding.siteId,channelId:binding.channelId,platform:"twitch",revision:binding.revision},binding,false);
  return flow?freeze({id:"flow:"+flow.id,keyword:flow.trigger.reference!,flow}):null;
 }catch{return null;}
}

/** Persisted V2 config must contain exact normalized graph, rule ID/keyword
 * and tenant/channel/revision. Never rebind or repair a corrupt release. */
export function decodeManagedKeywordGraph(raw:unknown,binding:Binding):ManagedKeywordGraph|null{
 try{
  if(!jsonObject(raw)||!exact(raw,["id","keyword","flow"]))return null;
  const decoded=checkedGraph(raw.flow,binding,true);
  return decoded&&"flow:"+decoded.id===raw.id&&decoded.trigger.reference===raw.keyword?freeze({id:raw.id as string,keyword:raw.keyword as string,flow:decoded}):null;
 }catch{return null;}
}

/** The condition uses only the signed event's UTC minute of day, not the
 * Worker clock at a later dispatch; no extra provider query or time-zone guess. */
function signedVariables(evt:TwitchChatbotInboundEvent,pointsBalance?:number):Partial<Record<FlowVariable,string|boolean|number>>{
 const vars:Partial<Record<FlowVariable,string|boolean|number>>={
  "clock.minute":Math.floor(evt.occurredAtMs/60000)%1440,
  ...(pointsBalance!==undefined?{"points.balance":pointsBalance}:{}),
  "role.owner":evt.userId===evt.channelId,
  "role.moderator":evt.badges.includes("moderator"),
  "role.vip":evt.badges.includes("vip"),
  "role.subscriber":evt.badges.includes("subscriber")||evt.badges.includes("founder")
 };
 // A display name is still user-controlled despite being signed by Twitch.
 // Do not infer it from login/ID and never carry raw chat input to a template.
 if(typeof evt.displayName==="string"&&evt.displayName.length<=160&&[...evt.displayName].length<=80&&evt.displayName.trim()&&!UNSAFE_TEXT.test(evt.displayName))
  vars["user.display_name"]=evt.displayName.normalize("NFC").trim();
 return vars;
}

/** Select exactly the first matching saved rule, then resolve one eligible
 * terminal reply. A blocked/stopped graph never falls through to another
 * rule; prefix commands (even unknown) retain precedence. This accepts the
 * short-lived projection from the already authenticated managed notification,
 * not user-supplied preview/identity data. */
export function matchManagedKeywordRule(rules:readonly ManagedKeywordRule[],prefix:string,event:TwitchChatbotInboundEvent,binding:RuntimeBinding,now:number):ManagedKeywordRule|undefined{
 try{
  if(!Array.isArray(rules)||rules.length>CHATBOT_WORKSPACE_FLOW_LIMIT||typeof prefix!=="string"||!prefix||!event||event.verified!==true||event.platform!=="twitch"||
   event.siteId!==binding.siteId||event.channelId!==binding.channelId||!USER_ID.test(event.userId)||event.userId===binding.botUserId||binding.automationUserIds.includes(event.userId)||
   (event.sourceChannelId!==null&&event.sourceChannelId!==binding.channelId)||!EVENT_ID.test(event.messageId)||
   !Number.isSafeInteger(now)||!Number.isSafeInteger(event.occurredAtMs)||event.occurredAtMs<0||event.occurredAtMs>now||now-event.occurredAtMs>=60000||
   !Array.isArray(event.badges)||event.badges.length>64||event.badges.some(b=>typeof b!=="string"||!EVENT_ID.test(b))||
   typeof event.text!=="string"||event.text.trimStart().startsWith(prefix))return undefined;
  const words=chatbotKeywordCandidates(event.text);
  return rules.find((rule:ManagedKeywordRule)=>"aliases" in rule?rule.aliases.some((alias:string)=>words.has(alias)):words.has(rule.keyword));
 }catch{return undefined;}
}
/** Balance-dependent branches require a verified self-balance sample.
 * The value is condition-only, never rendered into the flow reply. */
export function managedKeywordRuleNeedsBalance(rule:ManagedKeywordRule):boolean{
 return "flow" in rule&&rule.flow.nodes.some(node=>node.kind==="condition"&&node.variable==="points.balance");
}
export function resolveManagedKeywordRule(rules:readonly ManagedKeywordRule[],prefix:string,event:TwitchChatbotInboundEvent,binding:RuntimeBinding,now:number,pointsBalance?:number):ManagedKeywordReply|undefined{
 try{
  const selected=matchManagedKeywordRule(rules,prefix,event,binding,now);
  if(!selected)return undefined;
  if(!("flow" in selected)){
   const message=resolvedText(selected.message);
   return message===selected.message?selected:undefined;
  }
  // Revalidate the exact graph capability and binding even if an internal
  // helper caller accidentally supplies a raw draft instead of a release.
  const graph=decodeManagedKeywordGraph(selected,binding);
  if(!graph)return undefined;
  const needsBalance=managedKeywordRuleNeedsBalance(graph);
  if(needsBalance&&(binding.loyaltyEnabled!==true||typeof pointsBalance!=="number"||!Number.isSafeInteger(pointsBalance)||pointsBalance<0||pointsBalance>CHATBOT_POINTS_BALANCE_LIMIT))return undefined;
  const plan=planChatbotFlow(graph.flow,{
   siteId:binding.siteId,platform:"twitch",channelId:binding.channelId,verified:true,activeRevision:binding.revision,paused:false,
   mode:"plan",trigger:graph.flow.trigger,runId:event.messageId,occurrenceId:event.messageId,occurredAtMs:event.occurredAtMs,nowMs:now,expiresAtMs:event.occurredAtMs+60000,
   capabilities:["twitch.chat.send"],variables:signedVariables(event,needsBalance?pointsBalance:undefined)
  });
  if(plan.status!=="ready"||plan.intents.length!==1)return undefined;
  const intent=plan.intents[0];
  if(intent.kind!=="action"||intent.capability!=="twitch.chat.send"||intent.action.kind!=="chat.reply")return undefined;
  const message=resolvedText(intent.action.text);
  return message?Object.freeze({id:graph.id,keyword:graph.keyword,message}):undefined;
 }catch{return undefined;}
}

/** Explicit action-only command binding. A regular text reply can never be
 * silently replaced or followed by a second send. No paid, timed, queue,
 * provider-state or balance-dependent flow is accepted in this release. */
export function managedCommandFlowTarget(command:ChatbotCommand,flows:readonly ManagedCommandFlow[]):ManagedCommandFlow|undefined{
 if(!command.enabled||command.replyMode!=="none"||command.template!==null||command.pointsCost!==0||command.availability!=="always"||
    command.argumentPolicy!==undefined||typeof command.actionRef!=="string"||command.trigger.includes(" "))return;
 const matching=flows.filter(f=>f.id===command.actionRef&&f.commandId===command.id);
 return matching.length===1?matching[0]:undefined;
}
function commandFlow(raw:unknown,binding:ChatbotConfig,canonical:boolean):ManagedCommandFlow|null{
 try{
  if(!jsonObject(raw))return null;
  let source:unknown=raw;
  if(canonical){if(!exact(raw,["id","commandId","flow"]))return null;source=raw.flow;}
  else {
   for(const [key,value] of [["siteId",binding.siteId],["channelId",binding.channelId],["platform","twitch"],["revision",binding.revision]] as const)
    if(Object.hasOwn(raw,key)&&raw[key]!==value)return null;
   source={...raw,siteId:binding.siteId,channelId:binding.channelId,platform:"twitch",revision:binding.revision};
  }
  const graph=checkedGraph(source,binding,canonical,"chat.command");
  if(!graph)return null;
  const result=freeze({id:"flow:"+graph.id,commandId:graph.trigger.reference!,flow:graph});
  if(canonical&&(result.id!==raw.id||result.commandId!==raw.commandId))return null;
  const command=binding.commands.find(c=>c.id===result.commandId);
  return command&&managedCommandFlowTarget(command,[result])?result:null;
 }catch{return null;}
}
export function compileManagedCommandFlow(raw:unknown,binding:ChatbotConfig):ManagedCommandFlow|null{return commandFlow(raw,binding,false);}
export function decodeManagedCommandFlow(raw:unknown,binding:ChatbotConfig):ManagedCommandFlow|null{return commandFlow(raw,binding,true);}
/** Evaluate only the exact signed invocation of the bound native command.
 * Runtime admission still independently checks its roles and cooldown,
 * and dispatch uses the existing native-command receipt. */
export function resolveManagedCommandFlow(rule:ManagedCommandFlow,binding:ChatbotConfig,event:TwitchChatbotInboundEvent,now:number):string|undefined{
 try{
  const verified=decodeManagedCommandFlow(rule,binding),resolved=resolveChatbotCommand(binding,event.text);
  if(!verified||resolved?.command?.id!==verified.commandId||!event.verified||event.platform!=="twitch"||event.siteId!==binding.siteId||event.channelId!==binding.channelId||
   event.userId===binding.botUserId||binding.automationUserIds.includes(event.userId)||!USER_ID.test(event.userId)||
   event.sourceChannelId!==null&&event.sourceChannelId!==binding.channelId||!EVENT_ID.test(event.messageId)||
   !Number.isSafeInteger(now)||!Number.isSafeInteger(event.occurredAtMs)||event.occurredAtMs<0||event.occurredAtMs>now||now-event.occurredAtMs>=60000||
   !Array.isArray(event.badges)||event.badges.length>50||event.badges.some(b=>typeof b!=="string"||!EVENT_ID.test(b)))return;
  const plan=planChatbotFlow(verified.flow,{
   siteId:binding.siteId,platform:"twitch",channelId:binding.channelId,verified:true,activeRevision:binding.revision,paused:false,
   mode:"plan",trigger:verified.flow.trigger,runId:event.messageId,occurrenceId:event.messageId,occurredAtMs:event.occurredAtMs,nowMs:now,expiresAtMs:event.occurredAtMs+60000,
   capabilities:["twitch.chat.send"],variables:signedVariables(event)
  });
  const intent=plan.intents[0];
  return plan.status==="ready"&&plan.intents.length===1&&intent.kind==="action"&&intent.capability==="twitch.chat.send"&&intent.action.kind==="chat.reply"?resolvedText(intent.action.text)??undefined:undefined;
 }catch{return undefined;}
}
