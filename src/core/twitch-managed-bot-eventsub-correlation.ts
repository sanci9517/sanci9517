/**
 * Standalone transport correlation preparation. The existing Twitch callback
 * has no attempt nonce in its URL. Instead each managed registration obtains
 * a distinct 64-character webhook secret from an operator-only root secret.
 * Only the exact submitted attempt can authenticate an early challenge.
 * No live route or store transition uses this helper yet. Persisting an early
 * correlated challenge requires a reviewed CAS and migration transition.
 */
import type {ManagedRegistrationRecord} from "./twitch-managed-bot-registration.ts";
import {TWITCH_BOT_EVENTSUB_CALLBACK_PATH} from "./twitch-chatbot-oauth.ts";
import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub} from "./twitch-chatbot-eventsub.ts";

const ID=/^[A-Za-z0-9_-]{1,128}$/u, USER=/^\d{1,32}$/u, ATTEMPT=/^[A-Za-z0-9_-]{32,128}$/u;
const ROOT=/^[\x21-\x7e]{32,2048}$/u;
const safeId=(v:unknown,re=ID):v is string=>typeof v==="string"&&re.test(v);
const time=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
function tuple(r:ManagedRegistrationRecord):readonly unknown[]{
 if(!r||r.schema!==1||!safeId(r.siteId)||!safeId(r.channelConnectionId)||!safeId(r.channelGeneration)||!safeId(r.operatorGeneration)||!safeId(r.botUserId,USER)||!safeId(r.channelUserId,USER)||r.channelUserId===r.botUserId||!safeId(r.clientId)||!safeId(r.attemptId,ATTEMPT)||!time(r.createdAtMs)||!time(r.expiresAtMs)||r.expiresAtMs-r.createdAtMs!==120000||typeof r.callback!=="string"||r.callback.length>2048)throw Error("INVALID_MANAGED_EVENTSUB_ATTEMPT");
 let u:URL;try{u=new URL(r.callback);}catch{throw Error("INVALID_MANAGED_EVENTSUB_ATTEMPT");}
 if(u.protocol!=="https:"||u.pathname!==TWITCH_BOT_EVENTSUB_CALLBACK_PATH||u.username||u.password||u.port||u.search||u.hash||u.toString()!==r.callback)throw Error("INVALID_MANAGED_EVENTSUB_ATTEMPT");
 return ["sanci-managed-twitch-eventsub-secret-v1",r.siteId,r.clientId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.botUserId,r.operatorGeneration,r.callback,r.attemptId,r.createdAtMs,r.expiresAtMs];
}
/** Server-side only: use a dedicated operator-generated high-entropy secret.
 * The derived hex string is a provider webhook credential, never an API/UI
 * field, diagnostic or stored registration value. Preserve old roots until
 * every provider subscription signed under them has been resolved. */
export async function deriveManagedTwitchEventSubSecret(root:string,r:ManagedRegistrationRecord):Promise<string>{
 if(typeof root!=="string"||!ROOT.test(root))throw Error("MANAGED_EVENTSUB_ROOT_UNCONFIGURED");
 const encoder=new TextEncoder(),payload=encoder.encode(JSON.stringify(tuple(r)));
 const key=await crypto.subtle.importKey("raw",encoder.encode(root),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const bits=new Uint8Array(await crypto.subtle.sign("HMAC",key,payload));
 return Array.from(bits,b=>b.toString(16).padStart(2,"0")).join("");
}
export type CorrelatedManagedChallenge=Readonly<{
 attemptId:string;subscriptionId:string;deliveryId:string;occurredAtMs:number;
}>;
const verifiedChallenges=new WeakMap<CorrelatedManagedChallenge,{tuple:string;version:number;challenge:string}>();
/** Verify against the one trusted, current server-side registration record.
 * Never choose a key by unsigned header/body or the subscription ID supplied
 * by an attacker. No private/shared-secret fallback. */
export async function verifyManagedTwitchRegistrationChallenge(request:Request,root:string,r:ManagedRegistrationRecord,now=Date.now()):Promise<CorrelatedManagedChallenge>{
 const identity=JSON.stringify(tuple(r));
 if(!time(now)||!time(r.updatedAtMs)||!Number.isSafeInteger(r.version)||r.version<1||now<r.updatedAtMs||now>=r.expiresAtMs||!["submitted","pending_verification","verified"].includes(r.state)||(r.subscriptionId!==null&&!safeId(r.subscriptionId))||(r.state==="submitted"?r.subscriptionId!==null:r.subscriptionId===null))throw Error("MANAGED_EVENTSUB_ATTEMPT_NOT_PENDING");
 const secret=await deriveManagedTwitchEventSubSecret(root,r);
 const message=await verifyTwitchChatbotEventSub(request,secret,now);
 if(message.kind!=="challenge"||message.occurredAtMs<r.createdAtMs||message.occurredAtMs>now||(r.state==="submitted"&&message.occurredAtMs<r.updatedAtMs)||(r.subscriptionId!==null&&message.subscriptionId!==r.subscriptionId))throw Error("MANAGED_EVENTSUB_CHALLENGE_MISMATCH");
 const projection=projectTwitchChatbotEventSub(message,{siteId:r.siteId,subscriptionId:r.subscriptionId??message.subscriptionId,broadcasterId:r.channelUserId,botId:r.botUserId,callback:r.callback});
 if(projection.kind!=="challenge")throw Error("MANAGED_EVENTSUB_CHALLENGE_MISMATCH");
 const result=Object.freeze({attemptId:r.attemptId,subscriptionId:projection.subscriptionId,deliveryId:projection.deliveryId,occurredAtMs:projection.occurredAtMs});
 verifiedChallenges.set(result,{tuple:identity,version:r.version,challenge:projection.challenge});
 return result;
}
/** Only call after successful exact-version CAS that binds this subscription
 * ID to the verified attempt. This does not itself persist or activate
 * anything. Fake/cloned/other-generation proofs do not reveal a challenge. */
export function managedTwitchChallengeResponse(proof:CorrelatedManagedChallenge,previous:ManagedRegistrationRecord):string{
 const verified=verifiedChallenges.get(proof);
 if(!verified||verified.tuple!==JSON.stringify(tuple(previous))||verified.version!==previous.version||proof.attemptId!==previous.attemptId||(previous.subscriptionId!==null&&previous.subscriptionId!==proof.subscriptionId))throw Error("MANAGED_EVENTSUB_CHALLENGE_UNVERIFIED");
 return verified.challenge;
}
