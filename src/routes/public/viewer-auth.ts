/** Identity-only web session routes. OAuth, viewer session and creator grant
 * are independent from admin auth and from any reward redemption. */
import type {Env} from "../../types/env";
import {DEFAULT_SITE_ID} from "../../core/site-context";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {beginViewerOAuth,completeViewerOAuth,abortViewerOAuth,lookupViewerOAuthSite,readVerifiedViewerSession,readVerifiedViewerSessionEvidence,closeViewerSession,type ViewerSessionScope} from "../../core/twitch-viewer-session";
import {currentViewerWebRedeemGrant,reserveViewerWebReward} from "../../core/twitch-viewer-web-redeem";
import {readPrivateViewerRewardHistory} from "../../core/twitch-viewer-reward-history";
import {currentViewerHistoryGrant,viewerPrivateHistoryReady} from "../../core/twitch-viewer-history-grant";
import {currentViewerGrant} from "../../core/twitch-viewer-auth-grant";
const ATTEMPT="__Host-yf-viewer-attempt",SESSION="__Host-yf-viewer-session",opaque=/^[A-Za-z0-9_-]{43}$/u,slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
export const VIEWER_CALLBACK_PATH="/api/public/viewer/twitch/callback";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"};
const unavailable=(status=404)=>Response.json({ok:false,code:"VIEWER_AUTH_UNAVAILABLE"},{status,headers});
const cookie=(name:string,value:string,ttl:number)=>name+"="+value+"; Max-Age="+ttl+"; Path=/; Secure; HttpOnly; SameSite=Lax";
function getCookie(request:Request,name:string){
 const raw=request.headers.get("Cookie")??"";if(raw.length>16000)return;
 const items=raw.split(";").map(s=>s.trim()).filter(s=>s.startsWith(name+"="));if(items.length!==1)return;
 const value=items[0].slice(name.length+1);return opaque.test(value)?value:undefined;
}
const postAllowed=(r:Request,u:URL)=>r.method==="POST"&&!u.search&&r.headers.get("Origin")===u.origin&&[null,"same-origin","none"].includes(r.headers.get("Sec-Fetch-Site"))&&/^application\/x-www-form-urlencoded(?:;|$)/i.test(r.headers.get("Content-Type")??"");
const redeemPostAllowed=(r:Request,u:URL)=>r.method==="POST"&&!u.search&&r.headers.get("Origin")===u.origin&&[null,"same-origin","none"].includes(r.headers.get("Sec-Fetch-Site"))&&/^application\/json(?:;|$)/i.test(r.headers.get("Content-Type")??"");
async function redeemInput(r:Request):Promise<{rewardId:string;offerKey:string;requestId:string}|undefined>{
 if(!r.body)return;const reader=r.body.getReader(),data=new Uint8Array(1024);let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>data.length-n){void reader.cancel().catch(()=>undefined);return;}data.set(value,n);n+=value.length;}
  const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(data.subarray(0,n)),v=JSON.parse(raw);
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==4||!Object.keys(v).every(k=>["confirm","rewardId","offerKey","requestId"].includes(k))||raw!==JSON.stringify(v)||v.confirm!==true||typeof v.rewardId!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u.test(v.rewardId)||typeof v.offerKey!=="string"||!/^[a-f0-9]{64}$/u.test(v.offerKey)||typeof v.requestId!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(v.requestId))return;
  return {rewardId:v.rewardId,offerKey:v.offerKey,requestId:v.requestId};
 }catch{return;}finally{reader.releaseLock();}
}
async function confirmed(r:Request){if(!r.body)return false;const reader=r.body.getReader(),data=new Uint8Array(64);let n=0;try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>data.length-n){void reader.cancel().catch(()=>undefined);return false;}data.set(value,n);n+=value.length;}return new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(data.subarray(0,n))==="confirm=true";}catch{return false;}finally{reader.releaseLock();}}
type HostScope={siteId:string;origin:string;creatorSlug?:string;returnPath:string;startPath:string;sessionPath:string;logoutPath:string;rewardsPath:string;redeemPath:string};
export async function resolveViewerHostScope(request:Request,env:Env,siteId:string,creatorSlug?:string):Promise<HostScope|undefined>{
 if(env.TWITCH_VIEWER_AUTH_READY!=="enabled")return;
 const u=new URL(request.url),host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
 if(u.protocol!=="https:"||!host||resolved?.siteId!==host.siteId)return;
 const hosted=creatorSlug!==undefined;if(hosted?(host.siteId!==DEFAULT_SITE_ID||u.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!slugPattern.test(creatorSlug!)):host.siteId!==siteId)return;
 try{
  const row=await env.DB.prepare("SELECT 1 AS allowed FROM sites s WHERE s.id=? AND s.status='active'"+(hosted?" AND s.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register')":"")+(host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":"")).bind(siteId,...(hosted?[creatorSlug!]:[]),...(host.requiresVerifiedDomain?[host.hostname,host.siteId]:[])).first<{allowed:number}>();
  if(row?.allowed!==1)return;
  const prefix=hosted?"/creator/"+creatorSlug+"/viewer-twitch-":"/api/public/viewer/twitch/";
  return {siteId,origin:u.origin,...(hosted?{creatorSlug}:{}),returnPath:hosted?"/creator/"+creatorSlug+"/reward-shop":"/community/rewards",startPath:prefix+"start",sessionPath:prefix+"session",logoutPath:prefix+"logout",rewardsPath:prefix+"rewards",redeemPath:prefix+"redeem"};
 }catch{return;}
}
async function scopeFromCallback(request:Request,env:Env,siteId:string):Promise<HostScope|undefined>{
 const host=requestHostSiteBinding(request,env);if(!host)return;
 if(host.siteId===siteId)return resolveViewerHostScope(request,env,siteId);
 if(host.siteId!==DEFAULT_SITE_ID||!siteId.startsWith("creator_"))return;
 try{const row=await env.DB.prepare("SELECT slug FROM sites WHERE id=? AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(siteId).first<{slug:string}>();return row?.slug?resolveViewerHostScope(request,env,siteId,row.slug):undefined;}catch{return;}
}
const choose=(s:HostScope,grantVersion:number):ViewerSessionScope=>({siteId:s.siteId,origin:s.origin,grantVersion});
const redirect=(location:string,cookies:string[])=>{const h=new Headers({...headers,Location:location});for(const c of cookies)h.append("Set-Cookie",c);return new Response(null,{status:303,headers:h});};
export async function viewerAuthRoute(request:Request,env:Env,siteId:string,creatorSlug?:string):Promise<Response>{
 const u=new URL(request.url),s=await resolveViewerHostScope(request,env,siteId,creatorSlug);if(!s)return unavailable();
 try{
  const allowed=async(version:number)=>!!await resolveViewerHostScope(request,env,siteId,creatorSlug)&&await currentViewerGrant(env,siteId,s.origin)===version;
  if(u.pathname===s.logoutPath){
   if(!postAllowed(request,u)||!await confirmed(request))return unavailable(403);
   const token=getCookie(request,SESSION);if(token)await closeViewerSession(env,choose(s,1),token);
   return redirect(s.returnPath,[cookie(SESSION,"",0),cookie(ATTEMPT,"",0)]);
  }
  if(u.pathname===s.startPath){
   if(!postAllowed(request,u)||!await confirmed(request))return unavailable(403);
   const version=await currentViewerGrant(env,siteId,s.origin);if(!version||!await allowed(version))return unavailable();
   const attempt=await beginViewerOAuth(env,choose(s,version));if(!attempt||!await allowed(version))return unavailable();
   return redirect(attempt.authorizeUrl,[cookie(ATTEMPT,attempt.browserProof,300),cookie(SESSION,"",0)]);
  }
  if(u.pathname===s.redeemPath){
   if(!redeemPostAllowed(request,u))return unavailable(403);
   const input=await redeemInput(request),token=getCookie(request,SESSION);if(!input||!token)return unavailable(400);
   const version=await currentViewerGrant(env,siteId,s.origin);if(!version)return unavailable();
   const own=choose(s,version),cur=await currentViewerWebRedeemGrant(env,own);if(!cur)return unavailable();
   const redeemAllowed=async()=>{if(!await allowed(version))return false;const live=await currentViewerWebRedeemGrant(env,own);return !!live&&live.historyVersion===cur.historyVersion&&live.redeemVersion===cur.redeemVersion&&live.activation.activationVersion===cur.activation.activationVersion;};
   const proof=await readVerifiedViewerSessionEvidence(env,own,token,redeemAllowed);if(!proof||!await redeemAllowed())return unavailable(403);
   // Final atomic claim independently fences session, grants, current reward
   // revision, stock, cooldown, spendable points and one-use idempotency.
   const result=await reserveViewerWebReward(env,own,proof,input);
   return result.status==="unavailable"?Response.json({ok:false,code:"VIEWER_REDEEM_UNCONFIRMED"},{status:409,headers}):Response.json({ok:true,status:result.status,rewardId:result.rewardId,cost:result.cost},{headers});
  }
  if(u.pathname===s.rewardsPath&&request.method==="GET"&&!u.search&&[null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))){
   if(!await viewerPrivateHistoryReady(env))return unavailable();
   const token=getCookie(request,SESSION);if(!token)return Response.json({ok:true,authenticated:false},{headers});
   const version=await currentViewerGrant(env,siteId,s.origin);if(!version)return unavailable();
   const own=choose(s,version),historyVersion=await currentViewerHistoryGrant(env,own);if(!historyVersion)return unavailable();
   const historyAllowed=async()=>await allowed(version)&&await currentViewerHistoryGrant(env,own)===historyVersion;
   const proof=await readVerifiedViewerSessionEvidence(env,own,token,historyAllowed);
   if(!proof)return Response.json({ok:true,authenticated:false},{headers});
   const history=await readPrivateViewerRewardHistory(env,own,proof);
   if(!history||!await historyAllowed())return unavailable();
   return Response.json({ok:true,authenticated:true,balance:history.balance,items:history.items},{headers});
  }
  if(u.pathname===s.sessionPath&&request.method==="GET"&&!u.search&&[null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))){
   const token=getCookie(request,SESSION);if(!token)return Response.json({ok:true,authenticated:false},{headers});
   const version=await currentViewerGrant(env,siteId,s.origin);if(!version)return unavailable();
   const proof=await readVerifiedViewerSession(env,choose(s,version),token,()=>allowed(version));
   return Response.json({ok:true,authenticated:!!proof},{headers});
  }
  return unavailable();
 }catch{return unavailable(503);}
}
export async function viewerAuthCallback(request:Request,env:Env):Promise<Response>{
 const u=new URL(request.url);if(request.method!=="GET"||u.protocol!=="https:"||u.pathname!==VIEWER_CALLBACK_PATH||u.search.length>5000)return unavailable();
 const state=u.searchParams.get("state"),browserProof=getCookie(request,ATTEMPT);if(!state||!browserProof||u.searchParams.getAll("state").length!==1)return unavailable(400);
 try{
  const recovered=await lookupViewerOAuthSite(env,u.origin,state,browserProof);if(!recovered)return unavailable(400);
  const scope=await scopeFromCallback(request,env,recovered.siteId);if(!scope)return unavailable();
  const allowed=async()=>!!await scopeFromCallback(request,env,recovered.siteId)&&await currentViewerGrant(env,recovered.siteId,u.origin)===recovered.grantVersion;
  const fail=()=>redirect(scope.returnPath,[cookie(ATTEMPT,"",0),cookie(SESSION,"",0)]);
  const code=u.searchParams.get("code");
  if(u.searchParams.has("error")||!code||u.searchParams.getAll("code").length!==1||!await allowed()){await abortViewerOAuth(env,choose(scope,recovered.grantVersion),state,browserProof);return fail();}
  const result=await completeViewerOAuth(env,choose(scope,recovered.grantVersion),state,browserProof,code,allowed);
  if(!result||!await allowed())return fail();
  const seconds=Math.min(900,Math.floor((result.expiresAtMs-Date.now())/1000));if(seconds<1)return fail();
  return redirect(scope.returnPath,[cookie(ATTEMPT,"",0),cookie(SESSION,result.sessionToken,seconds)]);
 }catch{return unavailable(503);}
}
