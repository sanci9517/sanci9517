/** Read-only, command-scoped disclosure of one local named integer counter.
 * Admission/activation, provider grants and durable send eligibility remain the
 * managed bot's responsibility. No admin actor identity, history or mutation. */
import type {Env} from "../types/env";
import {namedCounterCapability,validNamedCounterId} from "./chatbot-named-counters";
import {chatbotTemplateVariableNames,type ChatbotCommand} from "./chatbot-commands";
type CounterEnv=Pick<Env,"DB"|"TWITCH_MANAGED_BOT_NAMED_COUNTER_READY"|"TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY">;
export type NamedCounterCommandEvidence=Readonly<{siteId:string;commandId:string;counterId:string;revision:number;value:number}>;
const issued=new WeakSet<object>();
export function namedCounterCommandReady(env:CounterEnv,siteId:string):boolean{
 return env.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY==="enabled"&&namedCounterCapability(env,siteId);
}
const bounded=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export function namedCounterCommandTarget(command:ChatbotCommand|undefined):string|null{
 if(!command||!command.counterBinding||command.counterBinding.discloseToChat!==true||!validNamedCounterId(command.counterBinding.counterId))return null;
 const names=chatbotTemplateVariableNames(command.template);
 return names.size===1&&names.has("counter.value")&&command.pointsCost===0&&command.actionRef===null&&command.availability==="always"&&command.replyMode!=="none"&&!command.publicListed&&!command.argumentPolicy&&!command.trigger.includes(" ") ? command.counterBinding.counterId:null;
}
export async function readNamedCounterCommandEvidence(env:CounterEnv,siteId:string,command:ChatbotCommand):Promise<NamedCounterCommandEvidence|undefined>{
 const counterId=namedCounterCommandTarget(command);if(!counterId||!command.enabled||!namedCounterCommandReady(env,siteId))return;
 try{
  // One indexed latest-row lookup. Archived or missing is unavailable, not zero.
  const row=await env.DB.prepare("SELECT h.revision,h.value,h.archived FROM chatbot_named_counter_history h JOIN sites s ON s.id=h.site_id AND s.status='active' WHERE h.site_id=? AND h.counter_id=? ORDER BY h.revision DESC LIMIT 1").bind(siteId,counterId).first<{revision:number;value:number;archived:number}>();
  if(!row||row.archived!==0||!bounded(row.revision,1,2147483647)||!bounded(row.value,-1000000000,1000000000))return;
  const evidence=Object.freeze({siteId,commandId:command.id,counterId,revision:row.revision,value:row.value});issued.add(evidence);return evidence;
 }catch{return;}
}
export function namedCounterCommandEvidenceValid(evidence:NamedCounterCommandEvidence|undefined,siteId:string,command:ChatbotCommand|undefined):boolean{
 const target=namedCounterCommandTarget(command);
 if(!target)return evidence===undefined&&!command?.counterBinding&&!chatbotTemplateVariableNames(command?.template??null).has("counter.value");
 return !!evidence&&issued.has(evidence)&&evidence.siteId===siteId&&evidence.commandId===command?.id&&evidence.counterId===target;
}
export function namedCounterCommandFinalFence(evidence:NamedCounterCommandEvidence|undefined,siteId:string,command:ChatbotCommand|undefined):{sql:string;args:(string|number)[]}{
 if(!namedCounterCommandEvidenceValid(evidence,siteId,command))return {sql:"0",args:[]};
 if(!evidence)return {sql:"1",args:[]};
 // Exact latest revision and value: concurrent edit/archive/restore cancels,
 // even if the latest integer is the same. Never disclose a stale history row.
 return {sql:"EXISTS(SELECT 1 FROM chatbot_named_counter_history h JOIN sites s ON s.id=h.site_id AND s.status='active' WHERE h.site_id=? AND h.counter_id=? AND h.revision=? AND h.value=? AND h.archived=0 AND h.revision=(SELECT max(x.revision) FROM chatbot_named_counter_history x WHERE x.site_id=h.site_id AND x.counter_id=h.counter_id))",args:[siteId,evidence.counterId,evidence.revision,evidence.value]};
}
