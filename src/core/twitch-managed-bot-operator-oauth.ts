/** Platform-only first authorization, deliberately not an activation or a
 * tenant consent flow. Requires reviewed 0055/0056 and explicit operator setup.
 * https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/
 */
import type { Env } from "../types/env.ts";
import { hashTwitchOAuthState,encryptTwitchToken,decryptTwitchToken } from "./twitch-crypto.ts";
import { TWITCH_BOT_SCOPES } from "./twitch-chatbot-oauth.ts";
import { prepareInitialManagedBotGrant } from "./twitch-managed-bot-renewal.ts";
import { createManagedBotOperatorGrantStore } from "./twitch-managed-bot-operator-store.ts";
export const MANAGED_OPERATOR_CALLBACK="/api/integrations/twitch/managed-bot/operator/callback";
export const MANAGED_OPERATOR_CONNECT="/api/admin/managed-bot-operator/connect";
export type OperatorEnv=Env & {
  TWITCH_MANAGED_BOT_OPERATOR_USER_ID?:string;
  TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI?:string;
  TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY?:string;
};
type Config={actor:string;redirect:string;origin:string;client:string;secret:string;bot:string;key:string};
const ID=/^[A-Za-z0-9_-]{1,128}$/u, STATE=/^[A-Za-z0-9_-]{43}$/u, CODE=/^[A-Za-z0-9_.~-]{1,2048}$/u;
const TTL=600000, TABLE="twitch_managed_bot_operator_oauth";
export function operatorOAuthConfig(env:OperatorEnv):Config|null{
  const actor=env.TWITCH_MANAGED_BOT_OPERATOR_USER_ID, redirect=env.TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI;
  const client=env.TWITCH_CLIENT_ID,secret=env.TWITCH_CLIENT_SECRET,bot=env.TWITCH_MANAGED_BOT_USER_ID,key=env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY;
  if(env.TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY!=="enabled"||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE!=="d1"||
    !actor||!ID.test(actor)||!redirect||redirect.length>2048||!client||!ID.test(client)||!secret||!CODE.test(secret)||!bot||!/^\d{1,32}$/u.test(bot)||!key||key.length<32||key.length>2048)return null;
  try{
    const url=new URL(redirect);
    if(url.protocol!=="https:"||url.username||url.password||url.pathname!==MANAGED_OPERATOR_CALLBACK||redirect!==url.origin+MANAGED_OPERATOR_CALLBACK)return null;
    return {actor,redirect,origin:url.origin,client,secret,bot,key};
  }catch{return null;}
}
const random=()=>{const bytes=crypto.getRandomValues(new Uint8Array(32));return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");};
const stateKey=(c:Config,hash:string)=>JSON.stringify(["managed-twitch-bot-operator-oauth/v1",c.key,c.actor,c.redirect,c.client,c.bot,hash]);
const validNow=(now:number)=>Number.isSafeInteger(now)&&now>=0&&now<=Number.MAX_SAFE_INTEGER-TTL;
export type StartResult={code:"authorization_required";authorizeUrl:string}|{code:"unavailable"|"already_configured"|"attempt_pending"};
export async function beginManagedOperatorOAuth(env:OperatorEnv,actor:string,now=Date.now()):Promise<StartResult>{
  const c=operatorOAuthConfig(env);
  if(!c||actor!==c.actor||!validNow(now))return {code:"unavailable"};
  try{
    if(await createManagedBotOperatorGrantStore(env.DB).read())return {code:"already_configured"};
    const state=random(),verifier=random(),hash=await hashTwitchOAuthState(state),challenge=await hashTwitchOAuthState(verifier);
    const sealed=await encryptTwitchToken(stateKey(c,hash),verifier);
    // Keep an attempt reserved even after consumption, until expiry. A lost
    // provider response must not trigger concurrent repeat token exchanges.
    const r=await env.DB.prepare(`INSERT INTO ${TABLE}(id,state_hash,actor_id,redirect_uri,ciphertext,iv,issued_at,expires_at,consumed_at)
      SELECT 1,?,?,?,?,?,?,?,NULL WHERE NOT EXISTS (SELECT 1 FROM twitch_managed_bot_operator_grant WHERE id=1)
      ON CONFLICT(id) DO UPDATE SET state_hash=excluded.state_hash,actor_id=excluded.actor_id,redirect_uri=excluded.redirect_uri,ciphertext=excluded.ciphertext,iv=excluded.iv,issued_at=excluded.issued_at,expires_at=excluded.expires_at,consumed_at=NULL
      WHERE ${TABLE}.expires_at<=excluded.issued_at`).bind(hash,c.actor,c.redirect,sealed.ciphertext,sealed.iv,now,now+TTL).run();
    if(!r.success)return {code:"unavailable"};
    if(r.meta.changes!==1)return {code:"attempt_pending"};
    const query=new URLSearchParams({client_id:c.client,redirect_uri:c.redirect,response_type:"code",scope:TWITCH_BOT_SCOPES.join(" "),state,code_challenge:challenge,code_challenge_method:"S256",force_verify:"true"});
    return {code:"authorization_required",authorizeUrl:"https://id.twitch.tv/oauth2/authorize?"+query};
  }catch{return {code:"unavailable"};}
}
async function readTokenResponse(r:Response):Promise<{access_token:string;refresh_token:string}|null>{
  if(r.status!==200||!r.body){void r.body?.cancel().catch(()=>undefined);return null;}
  const reader=r.body.getReader(),bytes=new Uint8Array(16384);let len=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-len){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,len);len+=value.length;}
    const v=JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,len)));
    if(!v||typeof v!=="object"||Array.isArray(v)||typeof v.access_token!=="string"||typeof v.refresh_token!=="string"||typeof v.token_type!=="string"||v.token_type.toLowerCase()!=="bearer")return null;
    return v;
  }catch{return null;}finally{reader.releaseLock();}
}
export async function completeManagedOperatorOAuth(env:OperatorEnv,actor:string,state:string,code:string,fetcher:typeof fetch=fetch,now=Date.now()):Promise<"configured"|"failed">{
  const c=operatorOAuthConfig(env);
  if(!c||actor!==c.actor||!validNow(now)||!STATE.test(state)||!CODE.test(code))return "failed";
  try{
    const store=createManagedBotOperatorGrantStore(env.DB);
    if(await store.read())return "failed";
    const hash=await hashTwitchOAuthState(state);
    // Atomic single-use claim, before contacting Twitch. No retry on failure.
    const row=await env.DB.prepare(`UPDATE ${TABLE} SET consumed_at=? WHERE id=1 AND state_hash=? AND actor_id=? AND redirect_uri=? AND consumed_at IS NULL AND issued_at<=? AND expires_at>? RETURNING ciphertext,iv`).bind(now,hash,actor,c.redirect,now,now).first<{ciphertext:string;iv:string}>();
    if(!row)return "failed";
    const verifier=await decryptTwitchToken(stateKey(c,hash),row.ciphertext,row.iv);
    if(!STATE.test(verifier)||await store.read())return "failed";
    const body=new URLSearchParams({client_id:c.client,client_secret:c.secret,code,grant_type:"authorization_code",redirect_uri:c.redirect,code_verifier:verifier});
    const response=await fetcher("https://id.twitch.tv/oauth2/token",{method:"POST",body,redirect:"manual",signal:AbortSignal.timeout(4000)});
    const pair=await readTokenResponse(response);
    if(!pair)return "failed";
    const prepared=await prepareInitialManagedBotGrant(env,pair.access_token,pair.refresh_token,fetcher,now);
    if(prepared.code!=="prepared")return "failed";
    return await store.compareAndSwap(null,prepared.row)?"configured":"failed";
  }catch{return "failed";}
}
