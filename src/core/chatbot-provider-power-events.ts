/** Data-minimized, signed EventSub power-event projection. Called only after
 * the existing provider webhook signature and broadcaster condition checks.
 * Official https://dev.twitch.tv/docs/eventsub/reference/channel/ (v1).
 * Bits Use overlaps Cheer and Custom Power-up; only built-in Power-ups
 * enter that trigger. The separate redemption event is the single source
 * for custom rewards, with zero Bits for a broadcaster's free redemption.
 */
import type {Env} from "../types/env";
export const TWITCH_BITS_USE="channel.bits.use" as const;
export const TWITCH_CUSTOM_POWER_REDEMPTION="channel.custom_power_up_redemption.add" as const;
export const CHATBOT_POWER_EVENT_TYPES=[TWITCH_BITS_USE,TWITCH_CUSTOM_POWER_REDEMPTION] as const;
export type PowerEventType=typeof CHATBOT_POWER_EVENT_TYPES[number];
export const powerEventType=(type:unknown):type is PowerEventType=>typeof type==="string"&&(CHATBOT_POWER_EVENT_TYPES as readonly string[]).includes(type);
const ID=/^[A-Za-z0-9_-]{1,128}$/u,USER_ID=/^[1-9]\d{0,31}$/u;
const kinds=["message_effect","celebration","gigantify_an_emote"] as const;
type Kind=typeof kinds[number];
type Row=Record<string,unknown>;
export type PowerEventProjection=Readonly<{
 occurrenceId:string; amount:number; rewardId:string|null; powerType:Kind|null; free:boolean; actionable:boolean;
}>;
const invalid=():never=>{throw Error("CHATBOT_PROVIDER_EVENT_INVALID_PAYLOAD");};
function obj(value:unknown):Row{if(!value||typeof value!=="object"||Array.isArray(value))invalid();return value as Row}
function id(value:unknown,pattern=ID):string{if(typeof value!=="string"||!pattern.test(value))return invalid();return value}
function amount(value:unknown):number{if(typeof value!=="number"||!Number.isSafeInteger(value)||value<1||value>1_000_000_000)return invalid();return value}
async function occurrence(site:string,channel:string,type:PowerEventType,identity:string):Promise<string>{
 const data=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["youfreely/provider-power/v1",site,channel,type,identity])));
 return "powv1_"+Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function projectPowerEvent(site:string,channel:string,type:PowerEventType,event:Row,delivery:string):Promise<PowerEventProjection>{
 if(event.broadcaster_user_id!==channel)return invalid();
 if(type===TWITCH_BITS_USE){
  if(event.type==="cheer"||event.type==="custom_power_up"){
   // Separate subscriptions own these events. Acknowledge and suppress them
   // even if both subscriptions are present; no double counter or overlay.
   return Object.freeze({occurrenceId:await occurrence(site,channel,type,delivery),amount:0,rewardId:null,powerType:null,free:false,actionable:false});
  }
  const user=id(event.user_id,USER_ID),bits=amount(event.bits);
  if(event.type!=="power_up"||event.custom_power_up!==null||user===channel)return invalid();
  const power=obj(event.power_up),kind=power.type;
  if(!(kinds as readonly unknown[]).includes(kind))return invalid();
  return Object.freeze({occurrenceId:await occurrence(site,channel,type,delivery),amount:bits,rewardId:null,powerType:kind as Kind,free:false,actionable:true});
 }
 const user=id(event.user_id,USER_ID);
 if(event.status!=="fulfilled")return invalid();
 const power=obj(event.custom_power_up),rewardId=id(power.id),price=amount(power.bits),free=user===channel;
 // Never retain user identity, provider title, prompt, message or raw payload.
 return Object.freeze({occurrenceId:await occurrence(site,channel,type,id(event.id)),amount:free?0:price,rewardId,powerType:null,free,actionable:true});
}
export function powerEventVariables(projected:PowerEventProjection){
 return projected.actionable?Object.freeze({"event.amount":projected.amount,"event.is_free":projected.free,...(projected.rewardId!==null?{"event.reward_id":projected.rewardId}:{"event.power_up_type":projected.powerType!})}):Object.freeze({});
}
/** Mixed versions must not break existing provider events or expose controls
 * on a missing/partially applied candidate schema. Require all exact objects.
 */
export const POWER_SCHEMA_OBJECTS="(type='table' AND name IN ('chatbot_provider_power_subscriptions','chatbot_provider_power_receipts')) OR (type='view' AND name='chatbot_provider_event_subscriptions_v3') OR (type='trigger' AND name IN ('chatbot_provider_power_flow_guard','chatbot_provider_power_flow_disable','chatbot_provider_power_flow_delete','chatbot_provider_power_receipt_immutable'))";
export async function powerEventSchemaState(env:Pick<Env,"DB">):Promise<"ready"|"absent"|"partial">{
 try{
  const row=await env.DB.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE ${POWER_SCHEMA_OBJECTS}`).first<{n:number}>();
  return row?.n===7?"ready":row?.n===0?"absent":"partial";
 }catch{return "partial";}
}

export async function powerEventSchemaReady(env:Pick<Env,"DB">):Promise<boolean>{return await powerEventSchemaState(env)==="ready";}
