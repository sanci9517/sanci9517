/** Signed Twitch Hype Train Progress v2. Aggregate snapshots only; do not
 * expose contributor identities, participant lists or infer paid viewer actions.
 * https://dev.twitch.tv/docs/eventsub/reference/hype-train/#hype-train-progress
 */
import type {Env} from "../types/env";
export const TWITCH_HYPE_PROGRESS="channel.hype_train.progress" as const;
export const hypeProgressType=(type:unknown):type is typeof TWITCH_HYPE_PROGRESS=>type===TWITCH_HYPE_PROGRESS;
export type HypeProgressProjection=Readonly<{occurrenceId:string;trainKey:string;total:number;level:number;progress:number;goal:number;shared:boolean}>;
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const count=(value:unknown,min:number,max:number):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=min&&value<=max;
async function hash(values:unknown[]):Promise<string>{const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(values)));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}
export async function projectHypeProgress(site:string,channel:string,event:Record<string,unknown>,startedAtMs:number,expiresAtMs:number,observedAtMs:number):Promise<HypeProgressProjection>{
 const {id,total,level,progress,goal,is_shared_train:shared}=event;
 if(event.broadcaster_user_id!==channel||typeof id!=="string"||!ID.test(id)||!count(total,1,1_000_000_000)||!count(level,1,1_000_000)||!count(progress,0,total)||!count(goal,1,1_000_000_000)||typeof shared!=="boolean"||
  !Number.isSafeInteger(startedAtMs)||!Number.isSafeInteger(expiresAtMs)||!Number.isSafeInteger(observedAtMs)||startedAtMs<0||startedAtMs>observedAtMs||expiresAtMs<=startedAtMs||observedAtMs>expiresAtMs+30000)throw Error("CHATBOT_PROVIDER_EVENT_INVALID_PAYLOAD");
 const trainKey="htv1_"+await hash(["youfreely/provider-hype-train/v1",site,channel,id,startedAtMs]);
 const occurrenceId="hpv1_"+await hash(["youfreely/provider-hype-progress/v1",trainKey,total]);
 return Object.freeze({occurrenceId,trainKey,total,level,progress,goal,shared});
}
export function hypeProgressVariables(p:HypeProgressProjection){
 return Object.freeze({"event.amount":p.total,"event.level":p.level,"event.hype_progress":p.progress,"event.hype_goal":p.goal,"event.hype_is_shared":p.shared});
}
export const HYPE_PROGRESS_SCHEMA_OBJECTS="(type='table' AND name IN ('chatbot_provider_hype_progress_subscriptions','chatbot_provider_hype_progress_receipts')) OR (type='trigger' AND name IN ('chatbot_provider_hype_progress_flow_guard','chatbot_provider_hype_progress_flow_disable','chatbot_provider_hype_progress_flow_delete','chatbot_provider_hype_progress_receipt_immutable','chatbot_provider_hype_progress_monotonic'))";
export async function hypeProgressSchemaState(env:Pick<Env,"DB">):Promise<"ready"|"absent"|"partial">{
 try{const row=await env.DB.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE ${HYPE_PROGRESS_SCHEMA_OBJECTS}`).first<{n:number}>();return row?.n===7?"ready":row?.n===0?"absent":"partial";}catch{return "partial";}
}
export async function hypeProgressSchemaReady(env:Pick<Env,"DB">):Promise<boolean>{return await hypeProgressSchemaState(env)==="ready";}
