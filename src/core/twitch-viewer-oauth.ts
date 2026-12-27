/** Identity-only Twitch adapter for future viewer reward sessions.
 * Separate app and explicit registered same-origin callback; never reuses a
 * creator, operator, or moderator token. No admin session or scope grants.
 * Callers must reserve and consume a browser-bound single-use attempt before
 * exchange, then bind the result to the same current creator and browser.
 * This module alone is not a public route or permission to enable OAuth. */
import {hashTwitchOAuthState} from "./twitch-crypto";
const TOKEN="https://id.twitch.tv/oauth2/token",VALIDATE="https://id.twitch.tv/oauth2/validate",AUTH="https://id.twitch.tv/oauth2/authorize";
const PATH="/api/public/viewer/twitch/callback",RANDOM=/^[A-Za-z0-9_-]{43,128}$/u,CODE=/^[A-Za-z0-9._~-]{1,2048}$/u,CLIENT=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^[1-9]\d{0,31}$/u;
export type ViewerOAuthEnv={TWITCH_VIEWER_AUTH_READY?:string;TWITCH_VIEWER_CLIENT_ID?:string;TWITCH_VIEWER_CLIENT_SECRET?:string;TWITCH_VIEWER_REDIRECTS?:string;TWITCH_CLIENT_ID?:string;TWITCH_MANAGED_BOT_USER_ID?:string};
type Config=Readonly<{clientId:string;clientSecret:string;redirect:string}>;
const issued=new WeakSet<object>();
export function viewerOAuthConfig(env:ViewerOAuthEnv,origin:string):Config|undefined{
 if(env.TWITCH_VIEWER_AUTH_READY!=="enabled"||!env.TWITCH_VIEWER_CLIENT_ID||!CLIENT.test(env.TWITCH_VIEWER_CLIENT_ID)||env.TWITCH_VIEWER_CLIENT_ID===env.TWITCH_CLIENT_ID||typeof env.TWITCH_VIEWER_CLIENT_SECRET!=="string"||env.TWITCH_VIEWER_CLIENT_SECRET.length<20||env.TWITCH_VIEWER_CLIENT_SECRET.length>512)return;
 try{
  const url=new URL(origin);if(url.protocol!=="https:"||url.origin!==origin||url.username||url.password||url.port||!url.hostname.includes("."))return;
  const redirect=origin+PATH,allowed=JSON.parse(env.TWITCH_VIEWER_REDIRECTS??"[]");if(!Array.isArray(allowed)||allowed.length>200||!allowed.every(x=>typeof x==="string"&&x.length<=512)||!allowed.includes(redirect))return;
  const cfg=Object.freeze({clientId:env.TWITCH_VIEWER_CLIENT_ID,clientSecret:env.TWITCH_VIEWER_CLIENT_SECRET,redirect});issued.add(cfg);return cfg;
 }catch{return;}
}
export async function makeViewerOAuthAuthorizeUrl(c:Config,state:string,nonce:string,verifier:string):Promise<string|undefined>{
 if(!issued.has(c)||!RANDOM.test(state)||!RANDOM.test(nonce)||!RANDOM.test(verifier)||new Set([state,nonce,verifier]).size!==3)return;
 const q=new URLSearchParams({response_type:"code",client_id:c.clientId,redirect_uri:c.redirect,scope:"openid",state,nonce,code_challenge:await hashTwitchOAuthState(verifier),code_challenge_method:"S256"});
 return AUTH+"?"+q;
}
async function boundedJSON(r:Response):Promise<Record<string,unknown>|undefined>{
 if(r.status!==200||!r.body){void r.body?.cancel().catch(()=>undefined);return;}
 const reader=r.body.getReader(),data=new Uint8Array(16384);let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>data.length-n){void reader.cancel().catch(()=>undefined);return;}data.set(value,n);n+=value.length;}const v=JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(data.subarray(0,n)));return v&&typeof v==="object"&&!Array.isArray(v)?v:undefined;}catch{return;}finally{reader.releaseLock();}
}
const validToken=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_.-]{1,2048}$/u.test(v);
const validExpiry=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<=86400000;
export type ViewerTokenIdentity=Readonly<{userId:string;expiresIn:number}>;
/** For every protected session operation, revalidate the token with the fixed
 * provider URL (no redirects). No email, login or ID token is projected;
 * identity comes from Twitch's access-token validation, not browser claims. */
export async function validateViewerAccess(c:Config,accessToken:string,fetcher:typeof fetch=fetch):Promise<ViewerTokenIdentity|undefined>{
 if(!issued.has(c)||!validToken(accessToken))return;
 try{const r=await fetcher(VALIDATE,{method:"GET",redirect:"manual",headers:{Authorization:"OAuth "+accessToken},signal:AbortSignal.timeout(4000)}),v=await boundedJSON(r);if(!v||v.client_id!==c.clientId||typeof v.user_id!=="string"||!USER.test(v.user_id)||!Array.isArray(v.scopes)||v.scopes.length!==1||v.scopes[0]!=="openid"||!validExpiry(v.expires_in))return;return Object.freeze({userId:v.user_id,expiresIn:v.expires_in});}catch{return;}
}
/** The refresh token and ID token, if returned, are deliberately ignored.
 * Caller must encrypt the access token with dedicated viewer key and expire
 * no later than its validated provider TTL (maximum 15 minute web session). */
export async function exchangeViewerOAuthCode(c:Config,code:string,verifier:string,fetcher:typeof fetch=fetch,beforeProviderRequest:()=>Promise<boolean>=async()=>true):Promise<Readonly<{identity:ViewerTokenIdentity;accessToken:string;maxSessionSeconds:number}>|undefined>{
 if(!issued.has(c)||!CODE.test(code)||!RANDOM.test(verifier))return;
 try{
  if(!await beforeProviderRequest())return;
  const r=await fetcher(TOKEN,{method:"POST",redirect:"manual",body:new URLSearchParams({client_id:c.clientId,client_secret:c.clientSecret,redirect_uri:c.redirect,grant_type:"authorization_code",code,code_verifier:verifier}),signal:AbortSignal.timeout(4000)});
  const v=await boundedJSON(r);if(!v||!validToken(v.access_token)||typeof v.token_type!=="string"||v.token_type.toLowerCase()!=="bearer"||!validExpiry(v.expires_in))return;
  if(!await beforeProviderRequest())return;
  const identity=await validateViewerAccess(c,v.access_token,fetcher);if(!identity||!await beforeProviderRequest())return;
  return Object.freeze({identity,accessToken:v.access_token,maxSessionSeconds:Math.min(900,v.expires_in,identity.expiresIn)});
 }catch{return;}
}
