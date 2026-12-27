/** Low-level, separate viewer session storage. Not wired to any public route.
 * All callers must first resolve and reverify the exact current creator host
 * (including hosted slug) and current explicit viewer login consent. */
import type {Env} from "../types/env";
import {hashTwitchOAuthState,encryptTwitchToken,decryptTwitchToken} from "./twitch-crypto";
import {viewerOAuthConfig,makeViewerOAuthAuthorizeUrl,exchangeViewerOAuthCode,validateViewerAccess,type ViewerOAuthEnv} from "./twitch-viewer-oauth";
type ViewerEnv=ViewerOAuthEnv&Pick<Env,"DB">&{TWITCH_VIEWER_SESSION_KEY?:string};
export type ViewerSessionScope=Readonly<{siteId:string;origin:string;grantVersion:number}>;
type Scope=ViewerSessionScope;
const RANDOM=/^[A-Za-z0-9_-]{43}$/u,USER=/^[1-9]\d{0,31}$/u,SITE=/^[A-Za-z0-9_-]{1,180}$/u;
const nowValid=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER-900000;
const random=()=>{const a=crypto.getRandomValues(new Uint8Array(32));return btoa(String.fromCharCode(...a)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");};
const hash=(v:string)=>hashTwitchOAuthState(v);
const verifier=(state:string,browser:string)=>hash("viewer-oauth-pkce:"+state+":"+browser);
const nonce=(state:string,browser:string)=>hash("viewer-oauth-nonce:"+state+":"+browser);
const key=(env:ViewerEnv,scope:Scope,s:string)=>JSON.stringify(["viewer-session-v1",env.TWITCH_VIEWER_SESSION_KEY,scope.siteId,scope.origin,scope.grantVersion,s]);
const configured=(env:ViewerEnv,scope:Scope)=>SITE.test(scope.siteId)&&Number.isSafeInteger(scope.grantVersion)&&scope.grantVersion>=1&&scope.grantVersion<=100&&typeof env.TWITCH_VIEWER_SESSION_KEY==="string"&&env.TWITCH_VIEWER_SESSION_KEY.length>=32&&env.TWITCH_VIEWER_SESSION_KEY.length<=512?viewerOAuthConfig(env,scope.origin):undefined;
const tables="(SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('twitch_viewer_oauth_attempts','twitch_viewer_web_sessions'))=2";
const active="EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active')";
const grantCurrent="EXISTS(SELECT 1 FROM twitch_viewer_auth_grants g WHERE g.site_id=? AND g.grant_version=? AND g.state='enabled' AND g.grant_version=(SELECT max(h.grant_version) FROM twitch_viewer_auth_grants h WHERE h.site_id=g.site_id))";
export async function beginViewerOAuth(env:ViewerEnv,scope:Scope,now=Date.now()):Promise<Readonly<{authorizeUrl:string;browserProof:string;state:string}>|undefined>{
 const c=configured(env,scope);if(!c||!nowValid(now))return;
 try{
  const state=random(),browser=random(),stateHash=await hash(state),browserHash=await hash(browser),authorizeUrl=await makeViewerOAuthAuthorizeUrl(c,state,await nonce(state,browser),await verifier(state,browser));if(!authorizeUrl)return;
  // Bounded per-site/global attempts in five minutes and a bounded retained
  // storage ceiling. Future maintenance may remove only expired state after
  // associated sessions have expired, not during source deployment.
  const row=await env.DB.prepare("INSERT INTO twitch_viewer_oauth_attempts(state_hash,browser_hash,site_id,grant_version,origin,client_id,issued_at_ms,expires_at_ms) SELECT ?,?,?,?,?,?,?,? WHERE "+tables+" AND "+active+" AND "+grantCurrent+" AND (SELECT count(*) FROM twitch_viewer_oauth_attempts WHERE site_id=? AND issued_at_ms>=?)<30 AND (SELECT count(*) FROM twitch_viewer_oauth_attempts WHERE issued_at_ms>=?)<200 AND (SELECT count(*) FROM twitch_viewer_oauth_attempts WHERE site_id=? AND issued_at_ms>=?)<200 AND (SELECT count(*) FROM twitch_viewer_oauth_attempts WHERE issued_at_ms>=?)<1000 AND (SELECT count(*) FROM (SELECT 1 FROM twitch_viewer_oauth_attempts LIMIT 10000))<10000 RETURNING state_hash").bind(stateHash,browserHash,scope.siteId,scope.grantVersion,scope.origin,c.clientId,now,now+300000,scope.siteId,scope.siteId,scope.grantVersion,scope.siteId,now-300000,now-300000,scope.siteId,now-now%86400000,now-now%86400000).first<{state_hash:string}>();
  if(row?.state_hash!==stateHash)return;
  return Object.freeze({authorizeUrl,browserProof:browser,state});
 }catch{return;}
}
/** Claim exact browser state atomically before provider exchange; never retry
 * a consumed code. The route must supply a fresh same-host authorization
 * fence before exchange and after identity verification. */
export async function completeViewerOAuth(env:ViewerEnv,scope:Scope,state:string,browserProof:string,code:string,stillAllowed:()=>Promise<boolean>,fetcher:typeof fetch=fetch,now=Date.now()):Promise<Readonly<{viewerId:string;sessionToken:string;expiresAtMs:number}>|undefined>{
 const c=configured(env,scope);if(!c||!nowValid(now)||!RANDOM.test(state)||!RANDOM.test(browserProof))return;
 const initial=Date.now(),clock=()=>now+Math.max(0,Date.now()-initial);
 try{
  if(!await stillAllowed())return;
  const stateHash=await hash(state),browserHash=await hash(browserProof),claimed=clock();
  const row=await env.DB.prepare("UPDATE twitch_viewer_oauth_attempts SET consumed_at_ms=? WHERE state_hash=? AND browser_hash=? AND site_id=? AND grant_version=? AND origin=? AND client_id=? AND consumed_at_ms IS NULL AND issued_at_ms<=? AND expires_at_ms>? AND "+active+" AND "+grantCurrent+" RETURNING state_hash").bind(claimed,stateHash,browserHash,scope.siteId,scope.grantVersion,scope.origin,c.clientId,claimed,claimed,scope.siteId,scope.siteId,scope.grantVersion).first<{state_hash:string}>();
  if(row?.state_hash!==stateHash||!await stillAllowed())return;
  const exchange=await exchangeViewerOAuthCode(c,code,await verifier(state,browserProof),fetcher,stillAllowed);if(!exchange||!await stillAllowed()||!USER.test(exchange.identity.userId))return;
  const sessionToken=random(),sessionHash=await hash(sessionToken),stamp=clock(),expiresAtMs=stamp+Math.min(exchange.maxSessionSeconds,900)*1000;
  const secret=await encryptTwitchToken(key(env,scope,sessionHash),exchange.accessToken);
  if(!await stillAllowed()||clock()>=expiresAtMs)return;
  const inserted=await env.DB.prepare("INSERT INTO twitch_viewer_web_sessions(session_hash,state_hash,site_id,grant_version,origin,client_id,viewer_id,access_ciphertext,access_iv,created_at_ms,expires_at_ms) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE "+active+" AND "+grantCurrent+" AND EXISTS(SELECT 1 FROM twitch_viewer_oauth_attempts WHERE state_hash=? AND browser_hash=? AND site_id=? AND grant_version=? AND origin=? AND client_id=? AND consumed_at_ms=? AND expires_at_ms>?) RETURNING session_hash").bind(sessionHash,stateHash,scope.siteId,scope.grantVersion,scope.origin,c.clientId,exchange.identity.userId,secret.ciphertext,secret.iv,stamp,expiresAtMs,scope.siteId,scope.siteId,scope.grantVersion,stateHash,browserHash,scope.siteId,scope.grantVersion,scope.origin,c.clientId,claimed,stamp).first<{session_hash:string}>();
  if(inserted?.session_hash!==sessionHash||!await stillAllowed())return;
  return Object.freeze({viewerId:exchange.identity.userId,sessionToken,expiresAtMs});
 }catch{return;}
}
type SessionRow={session_hash:string;viewer_id:string;access_ciphertext:string;access_iv:string;expires_at_ms:number};
export type ViewerSessionEvidence=Readonly<{siteId:string;origin:string;grantVersion:number;clientId:string;viewerId:string;sessionHash:string;ciphertext:string;iv:string;expiresAtMs:number;observedAtMs:number;validationCount:number;validationAtMs:number}>;
const verifiedSessions=new WeakSet<object>();
export function viewerSessionEvidenceFence(proof:ViewerSessionEvidence|undefined,scope:Scope,now:number):{sql:string;args:(string|number)[]}{
 if(!proof||!verifiedSessions.has(proof)||proof.siteId!==scope.siteId||proof.origin!==scope.origin||proof.grantVersion!==scope.grantVersion||!nowValid(now)||now<proof.observedAtMs||now-proof.observedAtMs>5000||now>=proof.expiresAtMs)return {sql:"0",args:[]};
 return {sql:"EXISTS(SELECT 1 FROM twitch_viewer_web_sessions WHERE session_hash=? AND site_id=? AND grant_version=? AND origin=? AND client_id=? AND viewer_id=? AND access_ciphertext=? AND access_iv=? AND expires_at_ms=? AND expires_at_ms>? AND validation_count=? AND last_validation_at_ms=?) AND "+grantCurrent,args:[proof.sessionHash,proof.siteId,proof.grantVersion,proof.origin,proof.clientId,proof.viewerId,proof.ciphertext,proof.iv,proof.expiresAtMs,now,proof.validationCount,proof.validationAtMs,proof.siteId,proof.grantVersion]};
}

export async function readVerifiedViewerSessionEvidence(env:ViewerEnv,scope:Scope,sessionToken:string,stillAllowed:()=>Promise<boolean>,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ViewerSessionEvidence|undefined>{
 const c=configured(env,scope);if(!c||!nowValid(now)||!RANDOM.test(sessionToken))return;
 const initial=Date.now(),clock=()=>now+Math.max(0,Date.now()-initial);
 try{
  if(!await stillAllowed())return;
  const sessionHash=await hash(sessionToken);
  const read=()=>env.DB.prepare("SELECT session_hash,viewer_id,access_ciphertext,access_iv,expires_at_ms FROM twitch_viewer_web_sessions WHERE session_hash=? AND site_id=? AND grant_version=? AND origin=? AND client_id=? AND created_at_ms<=? AND expires_at_ms>? AND "+active+" AND "+grantCurrent).bind(sessionHash,scope.siteId,scope.grantVersion,scope.origin,c.clientId,clock(),clock(),scope.siteId,scope.siteId,scope.grantVersion).first<SessionRow>();
  const row=await read();if(!row||!USER.test(row.viewer_id))return;
  // Claim a bounded validation slot before any provider I/O. No automatic
  // retry, and concurrent calls cannot amplify the provider request.
  const at=clock();
  const slot=await env.DB.prepare("UPDATE twitch_viewer_web_sessions SET validation_count=validation_count+1,last_validation_at_ms=? WHERE session_hash=? AND site_id=? AND grant_version=? AND origin=? AND client_id=? AND created_at_ms<=? AND expires_at_ms>? AND validation_count<10 AND (last_validation_at_ms IS NULL OR last_validation_at_ms<=?) AND "+active+" AND "+grantCurrent+" RETURNING validation_count").bind(at,sessionHash,scope.siteId,scope.grantVersion,scope.origin,c.clientId,at,at,at-10000,scope.siteId,scope.siteId,scope.grantVersion).first<{validation_count:number}>();
  if(!slot||!await stillAllowed())return;
  const accessToken=await decryptTwitchToken(key(env,scope,sessionHash),row.access_ciphertext,row.access_iv);
  const checked=await validateViewerAccess(c,accessToken,fetcher);if(!checked||checked.userId!==row.viewer_id||!await stillAllowed())return;
  const latest=await read();if(!latest||Object.keys(row).some(k=>row[k as keyof SessionRow]!==latest[k as keyof SessionRow])||!await stillAllowed()||clock()>=latest.expires_at_ms)return;
  const proof=Object.freeze({siteId:scope.siteId,origin:scope.origin,grantVersion:scope.grantVersion,clientId:c.clientId,viewerId:row.viewer_id,sessionHash,ciphertext:row.access_ciphertext,iv:row.access_iv,expiresAtMs:row.expires_at_ms,observedAtMs:clock(),validationCount:slot.validation_count,validationAtMs:at});verifiedSessions.add(proof);return proof;
 }catch{return;}
}
/** Boolean/session UI compatibility: never return proof details to browser. */
export async function readVerifiedViewerSession(env:ViewerEnv,scope:Scope,sessionToken:string,stillAllowed:()=>Promise<boolean>,fetcher:typeof fetch=fetch,now=Date.now()):Promise<Readonly<{viewerId:string;expiresAtMs:number}>|undefined>{
 const proof=await readVerifiedViewerSessionEvidence(env,scope,sessionToken,stillAllowed,fetcher,now);
 return proof?Object.freeze({viewerId:proof.viewerId,expiresAtMs:proof.expiresAtMs}):undefined;
}
/** Route must enforce same-origin POST and CSRF before calling. Logout is
 * local only and never revokes the creator/other viewer OAuth grants. */
export async function closeViewerSession(env:ViewerEnv,scope:Scope,sessionToken:string):Promise<boolean>{
 const c=configured(env,scope);if(!c||!RANDOM.test(sessionToken))return false;
 try{const sessionHash=await hash(sessionToken);const row=await env.DB.prepare("DELETE FROM twitch_viewer_web_sessions WHERE session_hash=? AND site_id=? AND origin=? AND client_id=? RETURNING session_hash").bind(sessionHash,scope.siteId,scope.origin,c.clientId).first<{session_hash:string}>();return row?.session_hash===sessionHash;}catch{return false;}
}
/** Callback may recover its exact stored site only from the same origin,
 * opaque state and initiating HttpOnly browser proof. Never take site/slug
 * from a callback query string. The public route must independently verify
 * that the stored site remains authorized on the current host/hosted slug. */
export async function lookupViewerOAuthSite(env:ViewerEnv,origin:string,state:string,browserProof:string,now=Date.now()):Promise<{siteId:string;grantVersion:number}|undefined>{
 if(!nowValid(now)||!RANDOM.test(state)||!RANDOM.test(browserProof))return;
 const c=viewerOAuthConfig(env,origin);if(!c)return;
 try{
  const row=await env.DB.prepare("SELECT a.site_id,a.grant_version FROM twitch_viewer_oauth_attempts a JOIN sites s ON s.id=a.site_id AND s.status='active' WHERE a.state_hash=? AND a.browser_hash=? AND a.origin=? AND a.client_id=? AND a.consumed_at_ms IS NULL AND a.issued_at_ms<=? AND a.expires_at_ms>? AND EXISTS(SELECT 1 FROM twitch_viewer_auth_grants g WHERE g.site_id=a.site_id AND g.grant_version=a.grant_version AND g.state='enabled' AND g.grant_version=(SELECT max(h.grant_version) FROM twitch_viewer_auth_grants h WHERE h.site_id=g.site_id))").bind(await hash(state),await hash(browserProof),origin,c.clientId,now,now).first<{site_id:string;grant_version:number}>();
  return row&&SITE.test(row.site_id)&&Number.isSafeInteger(row.grant_version)?{siteId:row.site_id,grantVersion:row.grant_version}:undefined;
 }catch{return;}
}
/** Bounded scheduled privacy cleanup, only when independent viewer identity
 * readiness is explicitly enabled. Never removes a current session. */
export async function purgeExpiredViewerSessions(env:ViewerEnv,now=Date.now()):Promise<boolean>{
 if(env.TWITCH_VIEWER_AUTH_READY!=="enabled"||!nowValid(now))return false;
 try{
  const ready=await env.DB.prepare("SELECT 1 AS ready WHERE "+tables).first();if(!ready)return false;
  await env.DB.prepare("DELETE FROM twitch_viewer_web_sessions WHERE expires_at_ms<=? AND session_hash IN (SELECT session_hash FROM twitch_viewer_web_sessions WHERE expires_at_ms<=? ORDER BY expires_at_ms LIMIT 100)").bind(now,now).run();
  await env.DB.prepare("DELETE FROM twitch_viewer_oauth_attempts WHERE expires_at_ms<=? AND NOT EXISTS(SELECT 1 FROM twitch_viewer_web_sessions s WHERE s.state_hash=twitch_viewer_oauth_attempts.state_hash) AND state_hash IN (SELECT a.state_hash FROM twitch_viewer_oauth_attempts a WHERE a.expires_at_ms<=? AND NOT EXISTS(SELECT 1 FROM twitch_viewer_web_sessions s WHERE s.state_hash=a.state_hash) ORDER BY a.issued_at_ms LIMIT 100)").bind(now,now).run();
  return true;
 }catch{return false;}
}
/** A denied/malformed callback consumes only its verified own pending state.
 * No token exchange or provider write; never affects another browser. */
export async function abortViewerOAuth(env:ViewerEnv,scope:Scope,state:string,browserProof:string,now=Date.now()):Promise<boolean>{
 const c=configured(env,scope);if(!c||!nowValid(now)||!RANDOM.test(state)||!RANDOM.test(browserProof))return false;
 try{const row=await env.DB.prepare("UPDATE twitch_viewer_oauth_attempts SET consumed_at_ms=? WHERE state_hash=? AND browser_hash=? AND site_id=? AND grant_version=? AND origin=? AND client_id=? AND consumed_at_ms IS NULL AND issued_at_ms<=? AND expires_at_ms>? RETURNING state_hash").bind(now,await hash(state),await hash(browserProof),scope.siteId,scope.grantVersion,scope.origin,c.clientId,now,now).first();return !!row;}catch{return false;}
}
