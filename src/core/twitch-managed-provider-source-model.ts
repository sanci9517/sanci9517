/** Pure lifecycle for one explicitly approved managed Creator source.
 * Separate from legacy chat, existing native stream subscriptions and all
 * subathon effects. A provider ID alone is not consent or enabled state. */
import {MANAGED_PROVIDER_SOURCE_SCOPE,type ManagedProviderEventType,managedProviderTypeReady} from "./managed-provider-source-policy";
const id=(v:unknown,re:RegExp):v is string=>typeof v==="string"&&re.test(v);
const providerID=/^[A-Za-z0-9_-]{1,128}$/u,deliveryID=/^[A-Za-z0-9_-]{1,128}$/u,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,epoch=/^[a-f0-9]{32}$/u;
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const exact=(v:unknown,keys:readonly string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
export const MANAGED_PROVIDER_SOURCE_LEASE_MS=120000;
export const MANAGED_PROVIDER_SOURCE_CALLBACK_PATH="/api/integrations/twitch/chatbot/managed-events/webhook";
export function isManagedProviderSourceCallbackUrl(v:unknown):v is string{if(typeof v!=="string")return false;try{return new URL(v).pathname===MANAGED_PROVIDER_SOURCE_CALLBACK_PATH;}catch{return false;}}
export type ManagedProviderSourceIdentity=Readonly<{siteId:string;eventType:ManagedProviderEventType;attemptId:string;connectionId:string;channelId:string;channelGeneration:string;operatorGeneration:string;managedAttemptId:string;managedVersion:number;managedSubscriptionId:string;botId:string;clientId:string;callback:string;actorId:string;actorSessionHash:string;actorOrigin:string;sourceSecretTag:string;createdAtMs:number;leaseUntilMs:number}>;
export type ManagedProviderSourceState="submitted"|"matched"|"uncertain"|"blocked"|"revoked"|"delete_pending"|"deleted"|"absent";
export type ManagedProviderSourceRecord=ManagedProviderSourceIdentity&Readonly<{version:number;state:ManagedProviderSourceState;createId:string|null;challengeId:string|null;challengeDeliveryId:string|null;updatedAtMs:number}>;
const identityKeys=["siteId","eventType","attemptId","connectionId","channelId","channelGeneration","operatorGeneration","managedAttemptId","managedVersion","managedSubscriptionId","botId","clientId","callback","actorId","actorSessionHash","actorOrigin","sourceSecretTag","createdAtMs","leaseUntilMs"];
function validIdentity(v:unknown,all=false):v is ManagedProviderSourceIdentity{
 if(!v||typeof v!=="object"||Array.isArray(v)||(!all&&!exact(v,identityKeys)))return false;const a=v as ManagedProviderSourceIdentity;
 if(!id(a.siteId,providerID)||typeof a.eventType!=="string"||!Object.hasOwn(MANAGED_PROVIDER_SOURCE_SCOPE,a.eventType)||!id(a.attemptId,UUID)||!id(a.connectionId,providerID)||!id(a.channelId,/^[1-9]\d{0,31}$/u)||!id(a.channelGeneration,epoch)||!id(a.operatorGeneration,/^[1-9]\d{0,15}$/u)||!integer(Number(a.operatorGeneration),1,Number.MAX_SAFE_INTEGER)||!id(a.managedAttemptId,/^[A-Za-z0-9_-]{32,128}$/u)||!integer(a.managedVersion,1,1_000_000)||!id(a.managedSubscriptionId,providerID)||!id(a.botId,/^[1-9]\d{0,31}$/u)||a.botId===a.channelId||!id(a.clientId,providerID)||!id(a.actorId,providerID)||!id(a.actorSessionHash,/^[A-Za-z0-9_-]{1,128}$/u)||!id(a.sourceSecretTag,/^[a-f0-9]{64}$/u)||!integer(a.createdAtMs,0,Number.MAX_SAFE_INTEGER-MANAGED_PROVIDER_SOURCE_LEASE_MS)||a.leaseUntilMs!==a.createdAtMs+MANAGED_PROVIDER_SOURCE_LEASE_MS)return false;
 try{const u=new URL(a.callback);return u.protocol==="https:"&&u.origin===a.actorOrigin&&u.pathname===MANAGED_PROVIDER_SOURCE_CALLBACK_PATH&&u.search===("?generation="+a.attemptId)&&!u.username&&!u.password&&!u.hash&&!u.port&&u.toString()===a.callback;}catch{return false;}
}
export function validManagedProviderSourceRecord(v:unknown):v is ManagedProviderSourceRecord{
 if(!exact(v,[...identityKeys,"version","state","createId","challengeId","challengeDeliveryId","updatedAtMs"])||!validIdentity(v,true))return false;
 const a=v as ManagedProviderSourceRecord;
 if(!integer(a.version,1,100)||!integer(a.updatedAtMs,a.createdAtMs,Number.MAX_SAFE_INTEGER)||!(a.createId===null||id(a.createId,providerID))||!(a.challengeId===null||id(a.challengeId,providerID))||!(a.challengeDeliveryId===null||id(a.challengeDeliveryId,deliveryID))||((a.challengeId===null)!==(a.challengeDeliveryId===null)))return false;
 if(a.state==="matched")return !!a.createId&&a.createId===a.challengeId;
 if(a.state==="delete_pending"||a.state==="deleted")return !!(a.createId||a.challengeId)&&(a.createId===null||a.challengeId===null||a.createId===a.challengeId);
 if(a.state==="submitted")return a.createId===null||a.challengeId===null;
 if(a.state==="uncertain")return a.createId===null||a.challengeId===null;
 if(a.state==="absent")return a.createId===null&&a.challengeId===null;
 if(a.state==="revoked")return !!(a.createId||a.challengeId)&&(a.createId===null||a.challengeId===null||a.createId===a.challengeId);
 return a.state==="blocked";
}
export function prepareManagedProviderSource(identity:unknown):ManagedProviderSourceRecord|null{
 if(!validIdentity(identity))return null;
 return Object.freeze({...identity,version:1,state:"submitted",createId:null,challengeId:null,challengeDeliveryId:null,updatedAtMs:identity.createdAtMs});
}
export type ManagedProviderSourceObservation=
 {kind:"create"|"reconcile";providerId:string;expectedVersion:number}|
 {kind:"challenge";providerId:string;deliveryId:string;expectedVersion:number}|
 {kind:"uncertain";expectedVersion:number}|{kind:"absent";expectedVersion:number}|
 {kind:"revocation"|"begin_delete"|"retry_delete"|"deleted";providerId:string;expectedVersion:number};
export function validManagedProviderSourceObservation(v:unknown):v is ManagedProviderSourceObservation{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as ManagedProviderSourceObservation;
 if(!integer(a.expectedVersion,1,99))return false;
 if(a.kind==="uncertain"||a.kind==="absent")return exact(v,["kind","expectedVersion"]);
 if(a.kind==="challenge")return exact(v,["kind","providerId","deliveryId","expectedVersion"])&&id(a.providerId,providerID)&&id(a.deliveryId,deliveryID);
 return ["create","reconcile","revocation","begin_delete","retry_delete","deleted"].includes(a.kind)&&exact(v,["kind","providerId","expectedVersion"])&&id(a.providerId,providerID);
}
/** Caller must authenticate each proof/action and atomically compare the
 * current tenant, managed generation/registration, provider consent and
 * original actor. A lost provider response is never permission to resend.
 * Reconcile denotes an exact enabled provider GET (not another POST). */
export function observeManagedProviderSource(record:ManagedProviderSourceRecord,observation:unknown,now:number):ManagedProviderSourceRecord|null{
 if(!validManagedProviderSourceRecord(record)||!validManagedProviderSourceObservation(observation)||!integer(now,record.updatedAtMs,Number.MAX_SAFE_INTEGER)||observation.expectedVersion!==record.version)return null;
 const a=observation,r=record;
 const next=(state:ManagedProviderSourceState,createId=r.createId,challengeId=r.challengeId,challengeDeliveryId=r.challengeDeliveryId)=>Object.freeze({...r,state,createId,challengeId,challengeDeliveryId,version:r.version+1,updatedAtMs:now});
 if(a.kind==="uncertain")return r.state==="submitted"?next("uncertain"):null;
 if(a.kind==="absent")return ["submitted","uncertain"].includes(r.state)&&now>=r.leaseUntilMs&&r.createId===null&&r.challengeId===null?next("absent"):null;
 if(a.kind==="revocation"){
  if(!["submitted","matched","uncertain","delete_pending"].includes(r.state)||(!r.createId&&!r.challengeId)||(r.createId!==null&&r.createId!==a.providerId)||(r.challengeId!==null&&r.challengeId!==a.providerId))return null;
  return next("revoked");
 }
 const boundForDelete=(candidate:string)=>!!(r.createId||r.challengeId)&&(r.createId===null||r.createId===candidate)&&(r.challengeId===null||r.challengeId===candidate);
 // Explicit exact provider-GET deletion may clean a non-matched uncertain
 // attempt only AFTER its lease. It is not proof of a functioning source,
 // and must never manufacture the absent create/challenge half.
 if(a.kind==="begin_delete")return (r.state==="matched"||(["submitted","uncertain","revoked"].includes(r.state)&&now>=r.leaseUntilMs))&&boundForDelete(a.providerId)?next("delete_pending"):null;
 if(a.kind==="retry_delete")return r.state==="delete_pending"&&boundForDelete(a.providerId)?next("delete_pending"):null;
 if(a.kind==="deleted")return r.state==="delete_pending"&&boundForDelete(a.providerId)?next("deleted"):null;
 if(!["submitted","uncertain","matched"].includes(r.state))return null;
 if(a.kind==="create"&&now>=r.leaseUntilMs)return null;
 if(a.kind==="challenge"&&now>=r.leaseUntilMs)return null;
 if(a.kind==="reconcile"&&r.state!=="uncertain"&&r.state!=="submitted")return null;
 if(a.kind==="reconcile"&&now<r.leaseUntilMs)return null;
 const observed=a.providerId;
 if((r.createId!==null&&r.createId!==observed)||(r.challengeId!==null&&r.challengeId!==observed)||(a.kind==="challenge"&&r.challengeDeliveryId!==null&&r.challengeDeliveryId!==a.deliveryId))return next("blocked");
 if(a.kind==="challenge"&&r.challengeId===observed&&r.challengeDeliveryId===a.deliveryId||a.kind!=="challenge"&&r.createId===observed)return r;
 const c=a.kind==="challenge"?r.createId:observed,ch=a.kind==="challenge"?observed:r.challengeId,delivery=a.kind==="challenge"?a.deliveryId:r.challengeDeliveryId;
 return next(c!==null&&c===ch?"matched":r.state==="uncertain"?"uncertain":"submitted",c,ch,delivery);
}
