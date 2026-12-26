/** Review-only signed owner counter effect. Never invokes a provider and never
 * mutates from chat-supplied values. 0083 is separately reviewed and gated. */
import type {Env} from "../types/env";
import {namedCounterCapability,validNamedCounterId} from "./chatbot-named-counters";
import type {ChatbotCommand} from "./chatbot-commands";
type MutationEnv=Pick<Env,"DB"|"TWITCH_MANAGED_BOT_NAMED_COUNTER_READY"|"TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY">;
export type CounterMutationTarget=Readonly<NonNullable<ChatbotCommand["counterMutation"]>>;
const bounded=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export function counterMutationTarget(command:ChatbotCommand|undefined):CounterMutationTarget|null{
 const m=command?.counterMutation;
 if(!command||!m||m.confirmed!==true||!validNamedCounterId(m.counterId)||!["add","sub","set","reset"].includes(m.operation)||
  !(m.operation==="reset"?m.argument===null:m.operation==="set"?bounded(m.argument,-1000000000,1000000000):bounded(m.argument,1,1000000))||
  command.actionRef!=="named-counter:mutate"||command.template!=="Számláló módosítva."||command.replyMode!=="chat"||command.availability!=="always"||command.pointsCost!==0||command.argumentPolicy||command.counterBinding||command.publicListed||command.aliases.length!==0||command.trigger.includes(" ")||
  command.roles.ownerBypass||command.roles.anyOf.length!==1||command.roles.anyOf[0]!=="owner"||command.roles.allOf.length||command.roles.noneOf.length)return null;
 return Object.freeze({...m});
}
export function namedCounterMutationFlag(env:MutationEnv,siteId:string):boolean{
 return env.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY==="enabled"&&namedCounterCapability(env,siteId);
}
const objects=["chatbot_named_counter_command_effects","chatbot_named_counter_command_effect_insert_guard","chatbot_named_counter_command_effect_no_update","chatbot_named_counter_command_effect_apply"] as const;
export async function namedCounterMutationReady(env:MutationEnv,siteId:string):Promise<boolean>{
 if(!namedCounterMutationFlag(env,siteId))return false;
 try{const r=await env.DB.prepare("SELECT name FROM sqlite_master WHERE name IN (?,?,?,?)").bind(...objects).all<{name:string}>();return r.results.length===4&&objects.every(n=>r.results.some(x=>x.name===n));}catch{return false;}
}
export type CounterMutationProof=Readonly<{siteId:string;channelId:string;commandId:string;target:CounterMutationTarget;previousRevision:number;previousValue:number;resultRevision:number;resultValue:number}>;
const issued=new WeakSet<object>();
export async function readCounterMutationProof(env:MutationEnv,siteId:string,channelId:string,command:ChatbotCommand):Promise<CounterMutationProof|undefined>{
 const target=counterMutationTarget(command);if(!target||!command.enabled||!/^\d{1,32}$/.test(channelId)||!await namedCounterMutationReady(env,siteId))return;
 try{
  const row=await env.DB.prepare("SELECT h.revision,h.value,h.archived FROM chatbot_named_counter_history h JOIN sites s ON s.id=h.site_id AND s.status='active' WHERE h.site_id=? AND h.counter_id=? ORDER BY h.revision DESC LIMIT 1").bind(siteId,target.counterId).first<{revision:number;value:number;archived:number}>();
  if(!row||row.archived!==0||!bounded(row.revision,1,2147483646)||!bounded(row.value,-1000000000,1000000000))return;
  const resultValue=target.operation==="reset"?0:target.operation==="set"?target.argument!:target.operation==="add"?row.value+target.argument!:row.value-target.argument!;
  if(!bounded(resultValue,-1000000000,1000000000))return;
  const p=Object.freeze({siteId,channelId,commandId:command.id,target,previousRevision:row.revision,previousValue:row.value,resultRevision:row.revision+1,resultValue});issued.add(p);return p;
 }catch{return;}
}
export function counterMutationProofMatches(p:CounterMutationProof|undefined,siteId:string,channelId:string,command:ChatbotCommand|undefined):p is CounterMutationProof{
 const target=counterMutationTarget(command);
 return !!p&&issued.has(p)&&p.siteId===siteId&&p.channelId===channelId&&p.commandId===command?.id&&!!target&&p.target.counterId===target.counterId&&p.target.operation===target.operation&&p.target.argument===target.argument;
}
export function counterMutationFence(p:CounterMutationProof):{sql:string;args:(string|number)[]}{
 if(!issued.has(p))return {sql:"0",args:[]};
 return {sql:"(SELECT count(*) FROM sqlite_master WHERE name IN (?,?,?,?))=4 AND EXISTS(SELECT 1 FROM chatbot_named_counter_history h WHERE h.site_id=? AND h.counter_id=? AND h.revision=? AND h.value=? AND h.archived=0 AND h.revision=(SELECT max(x.revision) FROM chatbot_named_counter_history x WHERE x.site_id=h.site_id AND x.counter_id=h.counter_id))",args:[...objects,p.siteId,p.target.counterId,p.previousRevision,p.previousValue]};
}
export const counterMutationHistoryRequestId=(nonce:string)=>nonce.slice(0,8)+"-"+nonce.slice(8,12)+"-"+nonce.slice(12,16)+"-"+nonce.slice(16,20)+"-"+nonce.slice(20,32);
