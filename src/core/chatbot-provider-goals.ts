/** Signed Twitch Creator Goal begin/progress/end v1 observed snapshots.
 * https://dev.twitch.tv/docs/eventsub/reference/goal/
 * Progress may decrease or repeat after description/target updates. Retain
 * bounded aggregate metadata only; never infer a donation, payment or user.
 */
import type {Env} from "../types/env";
export const TWITCH_GOAL_BEGIN="channel.goal.begin" as const,TWITCH_GOAL_PROGRESS="channel.goal.progress" as const,TWITCH_GOAL_END="channel.goal.end" as const;
export const CHATBOT_GOAL_EVENT_TYPES=[TWITCH_GOAL_BEGIN,TWITCH_GOAL_PROGRESS,TWITCH_GOAL_END] as const;
export type GoalEventType=typeof CHATBOT_GOAL_EVENT_TYPES[number];
export const goalEventType=(type:unknown):type is GoalEventType=>typeof type==="string"&&(CHATBOT_GOAL_EVENT_TYPES as readonly string[]).includes(type);
export const GOAL_KINDS=["follow","subscription","subscription_count","new_subscription","new_subscription_count","new_bit","new_cheerer"] as const;
export type GoalKind=typeof GOAL_KINDS[number];
export type GoalProjection=Readonly<{occurrenceId:string;goalKey:string;kind:GoalKind;current:number;target:number;achieved:boolean|null}>;
const ID=/^[A-Za-z0-9_-]{1,128}$/u;
const count=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
async function hash(values:unknown[]):Promise<string>{const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(values)));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}
export async function projectGoal(site:string,channel:string,type:GoalEventType,event:Record<string,unknown>,startedAtMs:number,occurredAtMs:number,deliveryId:string):Promise<GoalProjection>{
 const {id,type:kind,current_amount:current,target_amount:target}=event;
 const achieved=type===TWITCH_GOAL_END?event.is_achieved:null;
 if(!goalEventType(type)||event.broadcaster_user_id!==channel||typeof id!=="string"||!ID.test(id)||!ID.test(deliveryId)||typeof kind!=="string"||!(GOAL_KINDS as readonly string[]).includes(kind)||!count(current,0,1_000_000_000)||!count(target,1,1_000_000_000)||!Number.isSafeInteger(startedAtMs)||startedAtMs<0||!Number.isSafeInteger(occurredAtMs)||occurredAtMs<startedAtMs||
  (type===TWITCH_GOAL_END?(typeof achieved!=="boolean"||achieved!==(current>=target)):Object.hasOwn(event,"is_achieved")||Object.hasOwn(event,"ended_at")))throw Error("CHATBOT_PROVIDER_EVENT_INVALID_PAYLOAD");
 const goalKey="ggv1_"+await hash(["youfreely/provider-goal/v1",site,channel,id,startedAtMs]);
 // Twitch documents the signed message ID as the progress notification identity;
 // repeated numeric values can be legitimate edits or decreases. Start/end are
 // unique lifecycle transitions for the goal, independent of delivery retries.
 const occurrenceId="gov1_"+await hash(["youfreely/provider-goal-event/v1",goalKey,type,type===TWITCH_GOAL_PROGRESS?deliveryId:null]);
 return Object.freeze({occurrenceId,goalKey,kind:kind as GoalKind,current,target,achieved:achieved as boolean|null});
}
export function goalVariables(p:GoalProjection){return Object.freeze({"event.goal_type":p.kind,"event.goal_current":p.current,"event.goal_target":p.target,...(p.achieved!==null?{"event.goal_achieved":p.achieved}:{})});}
export const GOAL_SCHEMA_OBJECTS="(type='table' AND name IN ('chatbot_provider_goal_subscriptions','chatbot_provider_goal_receipts')) OR (type='trigger' AND name IN ('chatbot_provider_goal_flow_guard','chatbot_provider_goal_flow_disable','chatbot_provider_goal_flow_delete','chatbot_provider_goal_receipt_immutable'))";
export async function goalSchemaState(env:Pick<Env,"DB">):Promise<"ready"|"absent"|"partial">{
 try{const row=await env.DB.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE ${GOAL_SCHEMA_OBJECTS}`).first<{n:number}>();return row?.n===6?"ready":row?.n===0?"absent":"partial";}catch{return "partial";}
}
export async function goalSchemaReady(env:Pick<Env,"DB">):Promise<boolean>{return await goalSchemaState(env)==="ready";}
