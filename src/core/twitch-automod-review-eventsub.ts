// Official Twitch reference:
// https://dev.twitch.tv/docs/eventsub/reference/automod (hold/update v2)
// https://dev.twitch.tv/docs/eventsub/handling-webhook-events/
import type { Env } from "../types/env";
export const TWITCH_AUTOMOD_REVIEW_CALLBACK_PATH="/api/integrations/twitch/automod-review/webhook";
export const TWITCH_AUTOMOD_REVIEW_TYPES=["automod.message.hold","automod.message.update"] as const;
export type AutoModEventType=typeof TWITCH_AUTOMOD_REVIEW_TYPES[number];
export const REVIEW_TTL_MS=120000;
export const REVIEW_RETENTION_MS=86400000;
export const AUTO_MOD_ID=/^[A-Za-z0-9._:-]{1,128}$/u;
export const SAFE_SITE=/^[A-Za-z0-9_-]{1,80}$/u;
export const USER_ID=/^[1-9]\d{0,31}$/u;
export const GENERATION=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const DELIVERY=/^[A-Za-z0-9_-]{1,128}$/u;
const MAX_BODY=65536,MAX_AGE=600000,MAX_FUTURE=30000;
const encoder=new TextEncoder();
const invalid=()=>new Error("TWITCH_AUTOMOD_REVIEW_INVALID_EVENT");
const unavailable=()=>new Error("TWITCH_AUTOMOD_REVIEW_NOT_CONFIGURED");
export const eventType=(v:unknown):v is AutoModEventType=>typeof v==="string"&&(TWITCH_AUTOMOD_REVIEW_TYPES as readonly string[]).includes(v);
export function obj(v:unknown):Record<string,unknown>{if(!v||typeof v!=="object"||Array.isArray(v))throw invalid();return v as Record<string,unknown>;}
const match=(v:unknown,re:RegExp)=>{if(typeof v!=="string"||!re.test(v))throw invalid();return v;};
type SecretEnv=Pick<Env,"TWITCH_EVENTSUB_SECRET"|"TWITCH_CHATBOT_EVENTSUB_SECRET"|"TWITCH_TOKEN_ENCRYPTION_KEY">;
export function reviewConfigured(env:SecretEnv){
 const secret=env.TWITCH_EVENTSUB_SECRET||env.TWITCH_CHATBOT_EVENTSUB_SECRET;
 return !!secret&&/^[\x21-\x7e]{10,100}$/u.test(secret)&&typeof env.TWITCH_TOKEN_ENCRYPTION_KEY==="string"&&encoder.encode(env.TWITCH_TOKEN_ENCRYPTION_KEY).length>=32;
}
export function reviewCallback(origin:string,generation:string){
 const url=new URL(TWITCH_AUTOMOD_REVIEW_CALLBACK_PATH,origin);
 if(url.protocol!=="https:"||url.port||url.username||url.password||!GENERATION.test(generation))throw invalid();
 url.searchParams.set("generation",generation);return url.toString();
}
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
export async function deriveTwitchAutoModReviewSecret(env:SecretEnv,siteId:string,type:AutoModEventType,generation:string):Promise<string>{
 if(!reviewConfigured(env)||!SAFE_SITE.test(siteId)||!eventType(type)||!GENERATION.test(generation))throw unavailable();
 const secret=env.TWITCH_EVENTSUB_SECRET||env.TWITCH_CHATBOT_EVENTSUB_SECRET!;
 const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return hex(new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(`sanci/twitch-automod-review/v1:${siteId}:${type}:${generation}`))));
}
export async function boundedReviewBytes(message:Request|Response,max=MAX_BODY):Promise<Uint8Array>{
 const header=message.headers.get("content-length");
 if(header!==null&&(!/^\d{1,8}$/u.test(header)||Number(header)>max))throw Error("TWITCH_AUTOMOD_REVIEW_BODY_TOO_LARGE");
 if(!message.body)throw invalid();
 const reader=message.body.getReader(),out=new Uint8Array(max);let n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(n+value.byteLength>max){await reader.cancel();throw Error("TWITCH_AUTOMOD_REVIEW_BODY_TOO_LARGE");}out.set(value,n);n+=value.byteLength;}}
 finally{reader.releaseLock();}
 return out.slice(0,n);
}
export function parseReviewJson(bytes:Uint8Array):Record<string,unknown>{
 try{return obj(JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes)));}catch{throw invalid();}
}
function timeOf(value:unknown):number{
 if(typeof value!=="string")throw invalid();
 const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/u.exec(value);
 if(!m)throw invalid();
 const ms=Date.parse(m[1]+"."+(m[2]??"").padEnd(3,"0").slice(0,3)+"Z");
 if(!Number.isSafeInteger(ms)||ms<0)throw invalid();return ms;
}
const reasonValues=["automod","blocked_term","blocked_link","unknown"] as const;
export type ReviewReason=typeof reasonValues[number];
type ReviewMeta={providerMessageId:string;heldAtMs:number;reason:ReviewReason;category:string|null;level:number|null};
type Identity={siteId:string;type:AutoModEventType;generation:string;deliveryId:string;sentAtMs:number;subscriptionId:string;broadcasterId:string;callback:string};
type Verified=Readonly<Identity&({kind:"challenge";challenge:string}|{kind:"revocation"}|({kind:"hold";messageText:string}&ReviewMeta)|({kind:"update";outcome:"approved"|"denied"}&ReviewMeta))>;
const branded=new WeakSet<Verified>();
export const isVerifiedReviewEnvelope=(v:unknown):v is Verified=>!!v&&typeof v==="object"&&branded.has(v as Verified);
export type VerifiedAutoModReviewEnvelope=Verified;
function validHeldText(raw:unknown):raw is string{
 return typeof raw==="string"&&raw.length>0&&raw.length<=1000&&[...raw].length<=500&&encoder.encode(raw).length<=2000&&
  !/[\uD800-\uDFFF]/u.test(raw); // A lone surrogate is not reviewable. Valid astral code points survive the u flag.
}
function eventMeta(event:Record<string,unknown>,now:number):ReviewMeta{
 const reason=event.reason;
 if(typeof reason!=="string"||!(reasonValues as readonly string[]).includes(reason))throw invalid();
 let category:string|null=null,level:number|null=null;
 if(reason==="automod"){
  const automod=obj(event.automod);
  category=match(automod.category,/^[a-z0-9_]{1,64}$/u);
  if(!Number.isSafeInteger(automod.level)||Number(automod.level)<0||Number(automod.level)>4)throw invalid();
  level=Number(automod.level);
 }
 const heldAtMs=timeOf(event.held_at);if(heldAtMs>now+MAX_FUTURE)throw invalid();
 // Validate, but deliberately never persist the chatter identity, moderator
 // identity, raw fragments, blocked terms, names or provider boundaries.
 match(event.user_id,USER_ID);
 return {providerMessageId:match(event.message_id,AUTO_MOD_ID),heldAtMs,reason:reason as ReviewReason,category,level};
}
export function validateReviewProviderSubscription(raw:unknown,type:AutoModEventType,broadcasterId:string,callback:string){
 const sub=obj(raw),condition=obj(sub.condition),transport=obj(sub.transport);
 if(sub.type!==type||sub.version!=="2"||Object.keys(condition).length!==2||condition.broadcaster_user_id!==broadcasterId||
   condition.moderator_user_id!==broadcasterId||transport.method!=="webhook"||transport.callback!==callback)throw invalid();
 return {id:match(sub.id,DELIVERY),status:match(sub.status,/^[a-z_]{1,80}$/u)};
}
export async function verifyTwitchAutoModReviewEvent(request:Request,env:SecretEnv,siteId:string,now=Date.now()):Promise<Verified>{
 if(request.method!=="POST"||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-REVIEW_RETENTION_MS||!SAFE_SITE.test(siteId))throw invalid();
 const url=new URL(request.url),generation=match(url.searchParams.get("generation"),GENERATION);
 if(url.toString()!==reviewCallback(url.origin,generation))throw invalid();
 const type=request.headers.get("Twitch-Eventsub-Subscription-Type");
 const messageType=request.headers.get("Twitch-Eventsub-Message-Type");
 if(!eventType(type)||request.headers.get("Twitch-Eventsub-Subscription-Version")!=="2"||
   !["webhook_callback_verification","notification","revocation"].includes(messageType??""))throw invalid();
 const deliveryId=match(request.headers.get("Twitch-Eventsub-Message-Id"),DELIVERY);
 const stamp=request.headers.get("Twitch-Eventsub-Message-Timestamp"),sentAtMs=timeOf(stamp);
 if(sentAtMs<now-MAX_AGE||sentAtMs>now+MAX_FUTURE)throw Error("TWITCH_AUTOMOD_REVIEW_STALE");
 const signature=match(request.headers.get("Twitch-Eventsub-Message-Signature"),/^sha256=[0-9a-f]{64}$/iu).slice(7);
 const secret=await deriveTwitchAutoModReviewSecret(env,siteId,type,generation);
 const bytes=await boundedReviewBytes(request),prefix=encoder.encode(deliveryId+stamp),signed=new Uint8Array(prefix.length+bytes.length);
 signed.set(prefix);signed.set(bytes,prefix.length);
 const signatureBytes=Uint8Array.from(signature.match(/../g)!,x=>parseInt(x,16));
 const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 if(!await crypto.subtle.verify("HMAC",key,signatureBytes,signed))throw Error("TWITCH_AUTOMOD_REVIEW_SIGNATURE_INVALID");
 const body=parseReviewJson(bytes),sub=obj(body.subscription),broadcasterId=match(obj(sub.condition).broadcaster_user_id,USER_ID);
 const parsed=validateReviewProviderSubscription(sub,type,broadcasterId,url.toString());
 const identity:Identity={siteId,type,generation,deliveryId,sentAtMs,subscriptionId:parsed.id,broadcasterId,callback:url.toString()};
 let result:Verified;
 if(messageType==="webhook_callback_verification"){
  if(parsed.status!=="webhook_callback_verification_pending"||typeof body.challenge!=="string"||!body.challenge.length||
    body.challenge.length>2048||/[\u0000-\u001f\u007f]/u.test(body.challenge))throw invalid();
  result={...identity,kind:"challenge",challenge:body.challenge};
 }else if(messageType==="revocation"){
  if(parsed.status==="enabled"||parsed.status==="webhook_callback_verification_pending")throw invalid();
  result={...identity,kind:"revocation"};
 }else{
  if(parsed.status!=="enabled")throw invalid();
  const event=obj(body.event);
  if(event.broadcaster_user_id!==broadcasterId)throw invalid();
  const meta=eventMeta(event,now);
  if(meta.heldAtMs>sentAtMs+MAX_FUTURE)throw invalid();
  if(type==="automod.message.hold"){
   const messageText=obj(event.message).text;
   if(!validHeldText(messageText))throw invalid();
   result={...identity,...meta,kind:"hold",messageText};
  }else{
   match(event.moderator_user_id,USER_ID);
   if(event.status!=="approved"&&event.status!=="denied")throw invalid();
   result={...identity,...meta,kind:"update",outcome:event.status};
  }
 }
 Object.freeze(result);branded.add(result);return result;
}
type CipherBinding={siteId:string;reviewId:string;connectionId:string;broadcasterId:string;providerMessageId:string;holdGeneration:string;updateGeneration:string;heldAtMs:number;expiresAtMs:number};
const aad=(b:CipherBinding)=>encoder.encode(JSON.stringify(["sanci/automod-review/v1",b.siteId,b.reviewId,b.connectionId,b.broadcasterId,b.providerMessageId,b.holdGeneration,b.updateGeneration,b.heldAtMs,b.expiresAtMs]));
const toB64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
function fromB64(s:string){if(!/^[A-Za-z0-9_-]+$/u.test(s)||s.length>4096)throw invalid();return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
async function cipherKey(secret:string):Promise<CryptoKey>{
 if(encoder.encode(secret).length<32)throw unavailable();
 const digest=await crypto.subtle.digest("SHA-256",encoder.encode("sanci/twitch-automod-review-text/v1:"+secret));
 return crypto.subtle.importKey("raw",digest,"AES-GCM",false,["encrypt","decrypt"]);
}
export async function sealReviewText(secret:string,binding:CipherBinding,text:string){
 if(!validHeldText(text))throw invalid();
 const iv=crypto.getRandomValues(new Uint8Array(12)),key=await cipherKey(secret);
 const sealed=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(binding)},key,encoder.encode(text));
 return {sealedText:toB64(new Uint8Array(sealed)),sealedIv:toB64(iv)};
}
export async function openReviewText(secret:string,binding:CipherBinding,sealedText:string,sealedIv:string){
 const iv=fromB64(sealedIv);if(iv.byteLength!==12)throw invalid();
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:aad(binding)},await cipherKey(secret),fromB64(sealedText));
 const text=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(plain);if(!validHeldText(text))throw invalid();
 // Render as textContent in the owner UI. Escaping controls/bidi makes the
 // full held message inspectable without invisible spoofing or HTML execution.
 return text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,c=>"\\u{"+c.codePointAt(0)!.toString(16).toUpperCase()+"}");
}
