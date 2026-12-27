/** Signed, channel-bound ad-break observation, not an ad-start action.
 * Twitch EventSub v1: https://dev.twitch.tv/docs/eventsub/reference/channel/#channel-ad-break-begin
 * Only duration and automatic/manual metadata may be persisted or used in a flow.
 * The actual start timestamp provides replay fencing; requester identity is discarded.
 */
import type {Env} from "../types/env";
export const TWITCH_AD_BREAK_BEGIN="channel.ad_break.begin" as const;
export const adBreakEventType=(type:unknown):type is typeof TWITCH_AD_BREAK_BEGIN=>type===TWITCH_AD_BREAK_BEGIN;
export const AD_BREAK_DURATION_MAX=3600;
export type AdBreakProjection=Readonly<{occurrenceId:string;duration:number;automatic:boolean}>;
type Row=Record<string,unknown>;
export async function projectAdBreak(site:string,channel:string,event:Row,startedAtMs:number):Promise<AdBreakProjection>{
 const duration=event.duration_seconds,automatic=event.is_automatic;
 if(event.broadcaster_user_id!==channel||typeof duration!=="number"||!Number.isSafeInteger(duration)||duration<1||duration>AD_BREAK_DURATION_MAX||typeof automatic!=="boolean"||
   !Number.isSafeInteger(startedAtMs)||startedAtMs<0)throw Error("CHATBOT_PROVIDER_EVENT_INVALID_PAYLOAD");
 // The provider exposes no standalone ad-break ID. The channel-bound actual
 // start identifies one midroll; changed transport IDs or ad metadata cannot
 // duplicate an already admitted occurrence.
 const data=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["youfreely/provider-ad-break/v1",site,channel,startedAtMs])));
 return Object.freeze({occurrenceId:"adv1_"+Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,"0")).join(""),duration,automatic});
}
export function adBreakVariables(p:AdBreakProjection){
 return Object.freeze({"event.ad_duration_seconds":p.duration,"event.ad_is_automatic":p.automatic});
}
/** Separate additive candidate; independent of the still-unapplied 0080.
 * A missing or partially applied schema must not expose registration controls.
 */
export const AD_BREAK_SCHEMA_OBJECTS="(type='table' AND name IN ('chatbot_provider_ad_subscriptions','chatbot_provider_ad_receipts')) OR (type='trigger' AND name IN ('chatbot_provider_ad_flow_guard','chatbot_provider_ad_flow_disable','chatbot_provider_ad_flow_delete','chatbot_provider_ad_receipt_immutable'))";
export async function adBreakSchemaState(env:Pick<Env,"DB">):Promise<"ready"|"absent"|"partial">{
 try{
  const row=await env.DB.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE ${AD_BREAK_SCHEMA_OBJECTS}`).first<{n:number}>();
  return row?.n===6?"ready":row?.n===0?"absent":"partial";
 }catch{return "partial";}
}
export async function adBreakSchemaReady(env:Pick<Env,"DB">):Promise<boolean>{return await adBreakSchemaState(env)==="ready";}
