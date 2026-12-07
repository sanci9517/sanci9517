/** Bounded managed-only activity evidence. Domain-separated HMAC pseudonyms
 * can't correlate contributors across sites, registrations or activations.
 * The root secret is never stored, and this namespace is distinct from the
 * EventSub signature key derivation. */
import type {ChatbotTimer} from "./chatbot-timers";
export const MANAGED_TIMER_ACTIVITY_RETENTION_MS=90_000_000;
export const MANAGED_TIMER_ACTIVITY_MAX_ROWS=4000;
export type ManagedActivityBinding=Readonly<{siteId:string;attemptId:string;commandActivationVersion:number;timerActivationVersion:number;draftRevision:number}>;
const encoder=new TextEncoder();
const hex=(input:ArrayBuffer)=>Array.from(new Uint8Array(input),b=>b.toString(16).padStart(2,"0")).join("");
async function activityKey(root:string|undefined,b:ManagedActivityBinding):Promise<CryptoKey>{
 if(typeof root!=="string"||root.length<32)throw Error("MANAGED_TIMER_ACTIVITY_KEY_UNAVAILABLE");
 const master=await crypto.subtle.importKey("raw",encoder.encode(root),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const keyBytes=await crypto.subtle.sign("HMAC",master,encoder.encode(JSON.stringify(["managed-timer-activity-v1",b.siteId,b.attemptId,b.commandActivationVersion,b.timerActivationVersion,b.draftRevision])));
 return crypto.subtle.importKey("raw",keyBytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
}
const digest=async(key:CryptoKey,kind:string,value:string)=>hex(await crypto.subtle.sign("HMAC",key,encoder.encode(JSON.stringify([kind,value]))));
export async function managedActivityScope(root:string|undefined,b:ManagedActivityBinding):Promise<string>{return digest(await activityKey(root,b),"scope","");}
export async function managedActivityHashes(root:string|undefined,b:ManagedActivityBinding,messageId:string,deliveryId:string,contributorId:string){
 const key=await activityKey(root,b);
 const [scope,message,delivery,contributor]=await Promise.all([digest(key,"scope",""),digest(key,"message",messageId),digest(key,"delivery",deliveryId),digest(key,"contributor",contributorId)]);
 return {scope,message,delivery,contributor};
}
/** Exact scoped bounded aggregate. `horizon` may exceed the observation clock
 * only at final send admission, so qualifying evidence cannot expire between
 * the last awaited D1 transition and the provider POST. */
export function managedActivityStats(binding:ManagedActivityBinding,scope:string,activity:NonNullable<ChatbotTimer["activity"]>,now:number,horizon=now){
 return {sql:`SELECT count(*) AS messages,count(DISTINCT contributor_hash) AS contributors FROM twitch_managed_chatbot_timer_activity_v2
  WHERE site_id=? AND scope_hash=? AND attempt_id=? AND command_activation_version=? AND timer_activation_version=? AND draft_revision=?
  AND occurred_at_ms>? AND occurred_at_ms<=? AND received_at_ms<=?`,args:[binding.siteId,scope,binding.attemptId,binding.commandActivationVersion,binding.timerActivationVersion,binding.draftRevision,horizon-activity.windowSeconds*1000,now,now]};
}
