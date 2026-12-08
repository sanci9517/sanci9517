// Explicit, synthetic draft-only moderation lab. No persistence, provider I/O,
// actor enumeration, real viewer identifiers, or enforcement capability.
import {evaluateChatbotModeration,normalizeChatbotModerationText, type ChatbotModerationPolicy,type ChatbotModerationEvent,type ChatbotModerationRole,type ChatbotModerationDecision} from "./chatbot-moderation";

const ROLES=["viewer","subscriber","vip","regular","moderator","broadcaster"] as const;
const ORIGINS=["local","foreign-shared-chat","self","bot","allowlisted"] as const;
const EXPECTED=["no-action","warn","delete","timeout","ban"] as const;
const SCENARIO_KEYS=["text","role","origin","expected","historyCount","historyKind","spacingSeconds","priorConfirmedViolations","emoteCount"] as const;
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const oneOf=<T extends string>(x:unknown,values:readonly T[]):x is T=>typeof x==="string"&&values.includes(x as T);
export type ModerationScenarioPreview=
 | {ok:false;reason:"invalid-scenario"|"invalid-policy"}
 | {ok:true;simulationOnly:true;policyRevision:number;configuredMode:"dry-run"|"enforce";expected:typeof EXPECTED[number];
    comparison:"as-expected"|"possible-false-positive"|"missed-detection"|"action-mismatch";
    status:ChatbotModerationDecision["status"];reason:ChatbotModerationDecision["reason"];selectedRuleId:string|null;
    proposedAction:ChatbotModerationDecision["proposedAction"];eligibleAction:null;
    ruleChecks:{ruleId:string;kind:ChatbotModerationPolicy["rules"][number]["kind"];state:"disabled"|"exempt"|"protected"|"matched"|"no-match";count:number|null;threshold:number|null}[];
    historyCount:number;emoteCount:number|null;priorConfirmedViolations:number;};

export function previewChatbotModerationScenario(policy:ChatbotModerationPolicy,raw:unknown,now=Date.now()):ModerationScenarioPreview{
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length!==SCENARIO_KEYS.length||!SCENARIO_KEYS.every(k=>Object.hasOwn(raw,k))||
    Object.keys(raw).some(k=>!SCENARIO_KEYS.includes(k as typeof SCENARIO_KEYS[number]))||!integer(now,6_000_000,Number.MAX_SAFE_INTEGER))return {ok:false,reason:"invalid-scenario"};
 const s=raw as Record<string,unknown>,normalized=normalizeChatbotModerationText(s.text);
 if(!normalized||!oneOf(s.role,ROLES)||!oneOf(s.origin,ORIGINS)||!oneOf(s.expected,EXPECTED)||!integer(s.historyCount,0,20)||
    !oneOf(s.historyKind,["same","different"] as const)||!integer(s.spacingSeconds,1,300)||!integer(s.priorConfirmedViolations,0,1000)||
    !(s.emoteCount===null||integer(s.emoteCount,0,500)))return {ok:false,reason:"invalid-scenario"};
 if(!policy||typeof policy!=="object"||!Array.isArray(policy.rules)||!integer(policy.revision,1,Number.MAX_SAFE_INTEGER)||
    !oneOf(policy.mode,["dry-run","enforce"] as const))return {ok:false,reason:"invalid-policy"};
 // All identities are synthetic and fixed, even for the first creator.
 // Strip actual allow/regular lists before testing, so existing viewer IDs
 // cannot influence a synthetic scenario. The explicit role/origin controls
 // model those exemptions without reading or echoing private identities.
 const simPolicy:ChatbotModerationPolicy={siteId:policy.siteId,broadcasterId:"100",revision:policy.revision,
   mode:policy.mode,rules:policy.rules,allowUserIds:s.origin==="allowlisted"?["102"]:[],regularUserIds:[]};
 const roles:ChatbotModerationRole[]=s.role==="viewer"?[]:[s.role];
 const event:ChatbotModerationEvent={siteId:policy.siteId,broadcasterId:"100",botUserId:"101",
   userId:s.origin==="self"?"100":s.origin==="bot"?"101":"102",messageId:"preview-current",text:s.text as string,receivedAt:now,roles,
   ...(s.origin==="foreign-shared-chat"?{sourceBroadcasterId:"103"}:{}),...(s.emoteCount!==null?{emoteCount:s.emoteCount}:{})};
 const other=normalized.toLowerCase()==="másik próbaüzenet"?"Eltérő próbaüzenet":"Másik próbaüzenet";
 const history=Array.from({length:s.historyCount},(_,i)=>({...event,messageId:"preview-history-"+i,
   receivedAt:now-(i+1)*(s.spacingSeconds as number)*1000,text:s.historyKind==="same"?event.text:other}));
 const decision=evaluateChatbotModeration({policy:simPolicy,event,history,priorConfirmedViolations:s.priorConfirmedViolations,enforcementEnabled:false,grantedActions:[]});
 if(decision.revision!==policy.revision||decision.eligibleAction!==null||
    !["no_match","dry_run","enforcement_paused","shared_chat","self_or_bot","protected_role","allowlisted_user"].includes(decision.reason))return {ok:false,reason:"invalid-policy"};
 const proposed=decision.proposedAction?.kind??"no-action";
 const comparison=proposed===s.expected?"as-expected":s.expected==="no-action"?"possible-false-positive":proposed==="no-action"?"missed-detection":"action-mismatch";
 const matches=new Map(decision.matches.map(m=>[m.ruleId,m]));
 const ruleChecks=policy.rules.map(rule=>{
  const m=matches.get(rule.id),state=!rule.enabled?"disabled":decision.status==="skip"?"protected":rule.exemptRoles.some(r=>roles.includes(r))?"exempt":m?"matched":"no-match";
  return {ruleId:rule.id,kind:rule.kind,state:state as "disabled"|"exempt"|"protected"|"matched"|"no-match",count:m?.count??null,threshold:m?.threshold??null};
 });
 return {ok:true,simulationOnly:true,policyRevision:policy.revision,configuredMode:policy.mode,expected:s.expected,comparison,
   status:decision.status,reason:decision.reason,selectedRuleId:decision.selectedRuleId,proposedAction:decision.proposedAction,eligibleAction:null,
   ruleChecks,historyCount:s.historyCount,emoteCount:s.emoteCount,priorConfirmedViolations:s.priorConfirmedViolations};
}
