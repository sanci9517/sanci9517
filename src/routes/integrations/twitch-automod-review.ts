import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access";
import { error, ok } from "../../core/response";
import { managedLifecycleActor } from "../../core/twitch-managed-bot-admin-authorization";
import { requestHostSiteBinding } from "../../core/site-domain";
import { twitchTenantAutoModReviewAllowed } from "../../core/tenant-admin-boundary";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { autoModReviewEnabled, acceptVerifiedAutoModReview, readAutoModReview, mutateAutoModReviewSubscription,
 decideAutoModReview, type AutoModReviewEnv, type AutoModReviewPorts } from "../../core/twitch-automod-review";
import { eventType, USER_ID, GENERATION, boundedReviewBytes, parseReviewJson, verifyTwitchAutoModReviewEvent } from "../../core/twitch-automod-review-eventsub";
export { purgeTwitchAutoModReview } from "../../core/twitch-automod-review";

const PATH="/api/integrations/twitch/automod-review";
const PREFIX="TWITCH_AUTOMOD_REVIEW_";
const fail=(code:string,status:number)=>error(PREFIX+code,status);
function staticError(cause:unknown){
 const code=cause instanceof Error?cause.message:"";
 const statuses:Record<string,number>={INVALID_REQUEST:400,INVALID_EVENT:400,BODY_TOO_LARGE:413,SCOPE_REQUIRED:403,
 AUTHORIZATION_FAILED:403,NOT_CONFIGURED:503,CONFLICT:409,SUBSCRIPTION_EXISTS:409,SUBSCRIPTION_NOT_FOUND:404,RECONCILE_LATER:409,
 PROVIDER_UNCONFIRMED:502};
 const suffix=code.startsWith(PREFIX)?code.slice(PREFIX.length):"";
 return Object.hasOwn(statuses,suffix)?fail(suffix,statuses[suffix]):fail("UNAVAILABLE",503);
}
export async function adminTwitchAutoModReviewRoute(request:Request,env:AutoModReviewEnv,siteId:string,ports:AutoModReviewPorts={}):Promise<Response>{
 const url=new URL(request.url);
 if(url.pathname!==PATH||url.search||url.hash)return fail("INVALID_REQUEST",400);
 if(request.method!=="GET"&&request.method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
 // This read exposes short-lived private moderation content; the same
 // existing site-admin gate protects every operation, not just mutations.
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return user;
 if(!twitchTenantAutoModReviewAllowed(env,siteId))return fail("NOT_CONFIGURED",503);
 try{
  const identity=await managedLifecycleActor(request,env,siteId,user.id),host=requestHostSiteBinding(request,env);
  if(!identity||host&&host.siteId!==siteId||siteId!==DEFAULT_SITE_ID&&!host)return fail("AUTHORIZATION_FAILED",403);
  const actor={...identity,...(host?.requiresVerifiedDomain?{verifiedHostname:host.hostname}:{})};
  if(request.method==="GET"){const clock=ports.now??Date.now;return ok(await readAutoModReview(env,siteId,actor,clock(),clock));}
  if(!autoModReviewEnabled(env))return fail("NOT_CONFIGURED",503);
  if(url.protocol!=="https:"||request.headers.get("Origin")!==url.origin||
    request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin")return fail("ORIGIN_FORBIDDEN",403);
  if(request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!=="application/json")return fail("INVALID_REQUEST",400);
  const body=parseReviewJson(await boundedReviewBytes(request,8192));
  const expected=body.expectedBroadcasterId;
  if((expected!==undefined||siteId!==DEFAULT_SITE_ID)&&(typeof expected!=="string"||!USER_ID.test(expected)))return fail("INVALID_REQUEST",400);
  if(body.confirmed!==true||Object.keys(body).length!==(body.action==="decide"?4:3)+(expected===undefined?0:1))return fail("INVALID_REQUEST",400);
  if(body.action==="decide"){
   if(typeof body.reviewId!=="string"||!GENERATION.test(body.reviewId)||(body.decision!=="ALLOW"&&body.decision!=="DENY"))return fail("INVALID_REQUEST",400);
   return ok(await decideAutoModReview(env,siteId,actor,body.reviewId,body.decision,ports,expected as string|undefined));
  }
  if((body.action==="subscribe"||body.action==="reconcile"||body.action==="unsubscribe")&&eventType(body.type)){
   return ok(await mutateAutoModReviewSubscription(env,siteId,actor,url.origin,body.action,body.type,ports,expected as string|undefined));
  }
  return fail("INVALID_REQUEST",400);
 }catch(cause){return staticError(cause);}
}

export async function twitchAutoModReviewWebhookRoute(request:Request,env:AutoModReviewEnv,siteId:string,now=Date.now()):Promise<Response>{
 if(!autoModReviewEnabled(env)||!twitchTenantAutoModReviewAllowed(env,siteId))return fail("NOT_CONFIGURED",503);
 const host=requestHostSiteBinding(request,env);
 if(host&&host.siteId!==siteId||siteId!==DEFAULT_SITE_ID&&!host)return fail("INVALID_EVENT",403);
 if(request.method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
 let event;
 try{event=await verifyTwitchAutoModReviewEvent(request,env,siteId,now);}
 catch(cause){
  const code=cause instanceof Error?cause.message:"";
  return code===PREFIX+"BODY_TOO_LARGE"?fail("BODY_TOO_LARGE",413):fail("INVALID_EVENT",403);
 }
 try{
  const result=await acceptVerifiedAutoModReview(env,event,now,host?.requiresVerifiedDomain?host.hostname:undefined);
  return new Response(result.challenge??null,{status:result.challenge===undefined?204:200,headers:{"Cache-Control":"no-store",...(result.challenge===undefined?{}:{"Content-Type":"text/plain; charset=utf-8"})}});
 }catch(cause){return cause instanceof Error&&cause.message===PREFIX+"INVALID_EVENT"?fail("INVALID_EVENT",403):fail("UNAVAILABLE",503);}
}
