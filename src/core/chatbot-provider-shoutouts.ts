/** Signed Twitch Shoutout Create/Received v1 observation, never a send action.
 * https://dev.twitch.tv/docs/eventsub/reference/channel/#shoutout-create
 * Only public counterpart broadcaster ID and observed viewer count are projected.
 * Moderator identity, display names, raw payload and provider secrets are discarded.
 */
import type {Env} from "../types/env";
export const TWITCH_SHOUTOUT_CREATE="channel.shoutout.create" as const;
export const TWITCH_SHOUTOUT_RECEIVE="channel.shoutout.receive" as const;
export const CHATBOT_SHOUTOUT_EVENT_TYPES=[TWITCH_SHOUTOUT_CREATE,TWITCH_SHOUTOUT_RECEIVE] as const;
export type ShoutoutEventType=typeof CHATBOT_SHOUTOUT_EVENT_TYPES[number];
export const shoutoutEventType=(type:unknown):type is ShoutoutEventType=>type===TWITCH_SHOUTOUT_CREATE||type===TWITCH_SHOUTOUT_RECEIVE;
export type ShoutoutProjection=Readonly<{occurrenceId:string;counterpartId:string;viewerCount:number}>;
const CHANNEL=/^[1-9][0-9]{0,31}$/;
export async function projectShoutout(site:string,channel:string,type:ShoutoutEventType,event:Record<string,unknown>,startedAtMs:number):Promise<ShoutoutProjection>{
 const counterpartId=type===TWITCH_SHOUTOUT_CREATE?event.to_broadcaster_user_id:event.from_broadcaster_user_id,viewerCount=event.viewer_count;
 if(!shoutoutEventType(type)||event.broadcaster_user_id!==channel||typeof counterpartId!=="string"||!CHANNEL.test(counterpartId)||counterpartId===channel||
  typeof viewerCount!=="number"||!Number.isSafeInteger(viewerCount)||viewerCount<0||viewerCount>1_000_000_000||!Number.isSafeInteger(startedAtMs)||startedAtMs<0)throw Error("CHATBOT_PROVIDER_EVENT_INVALID_PAYLOAD");
 const data=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["youfreely/provider-shoutout/v1",site,channel,type,counterpartId,startedAtMs])));
 return Object.freeze({occurrenceId:"sov1_"+Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,"0")).join(""),counterpartId,viewerCount});
}
export function shoutoutVariables(p:ShoutoutProjection){return Object.freeze({"event.shoutout_channel_id":p.counterpartId,"event.viewer_count":p.viewerCount});}
export const SHOUTOUT_SCHEMA_OBJECTS="(type='table' AND name IN ('chatbot_provider_shoutout_subscriptions','chatbot_provider_shoutout_receipts')) OR (type='trigger' AND name IN ('chatbot_provider_shoutout_flow_guard','chatbot_provider_shoutout_flow_disable','chatbot_provider_shoutout_flow_delete','chatbot_provider_shoutout_receipt_immutable'))";
export async function shoutoutSchemaState(env:Pick<Env,"DB">):Promise<"ready"|"absent"|"partial">{
 try{
  const row=await env.DB.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE ${SHOUTOUT_SCHEMA_OBJECTS}`).first<{n:number}>();
  return row?.n===6?"ready":row?.n===0?"absent":"partial";
 }catch{return "partial";}
}
export async function shoutoutSchemaReady(env:Pick<Env,"DB">):Promise<boolean>{return await shoutoutSchemaState(env)==="ready";}
