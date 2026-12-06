import type { Env } from "../types/env.ts";

/** Internal, server-only credential snapshot. Only validated same-grant
 * renewals may preserve the CURRENT epoch; historical registration epochs
 * are never used as input here. No schema change or provider write. */
export type ChannelCredentialSnapshot = {
  id:string; broadcasterId:string; accessCiphertext:string; accessIv:string;
  refreshCiphertext:string; refreshIv:string; scopesJson:string;
  accessTokenExpiresAt:string;
};
export type RenewedChannelCredential = {
  accessCiphertext:string; accessIv:string; refreshCiphertext:string; refreshIv:string;
  expiresAt:string; login:string;
};

function scopes(value:unknown):string[]|null {
  if(!Array.isArray(value)||value.length>256||value.some(s=>typeof s!=="string"||!s||s.length>128))return null;
  const set=new Set<string>(value);
  return set.size===value.length?[...set].sort():null;
}
export function hasManagedChannelGrant(row:ChannelCredentialSnapshot):boolean {
  try{return scopes(JSON.parse(row.scopesJson))?.includes("channel:bot")===true;}catch{return false;}
}
export function sameManagedChannelGrant(row:ChannelCredentialSnapshot,validated:unknown):boolean {
  try{
    const previous=scopes(JSON.parse(row.scopesJson)),next=scopes(validated);
    return !!previous&&!!next&&previous.includes("channel:bot")&&previous.length===next.length&&previous.every((s,i)=>s===next[i]);
  }catch{return false;}
}

const EXACT_CREDENTIAL="id=? AND site_id=? AND broadcaster_id=? AND status='connected' AND access_token_ciphertext=? AND access_token_iv=? AND refresh_token_ciphertext=? AND refresh_token_iv=? AND scopes_json=? AND access_token_expires_at=?";
function exactValues(siteId:string,row:ChannelCredentialSnapshot){
  return [row.id,siteId,row.broadcasterId,row.accessCiphertext,row.accessIv,row.refreshCiphertext,row.refreshIv,row.scopesJson,row.accessTokenExpiresAt];
}

/** Capture the current epoch before provider I/O; no historical epoch is read.
 * Older installations with no managed schema conservatively use the existing
 * invalidating path. Other storage failures must not produce continuity. */
export async function readChannelRenewalGeneration(db:Env["DB"],siteId:string,row:ChannelCredentialSnapshot):Promise<string|null>{
  if(!hasManagedChannelGrant(row))return null;
  try{
    const found=await db.prepare(`SELECT g.generation FROM twitch_managed_channel_generations g
      WHERE g.site_id=? AND g.connection_id=? AND EXISTS(SELECT 1 FROM site_twitch_connections WHERE ${EXACT_CREDENTIAL})`)
      .bind(siteId,row.id,...exactValues(siteId,row)).first<{generation:string}>();
    return found&&/^[0-9a-f]{32}$/u.test(found.generation)?found.generation:null;
  }catch(error){
    if(error instanceof Error&&/no such table:\s*twitch_managed_channel_generations\b/i.test(error.message))return null;
    throw error;
  }
}

/** The existing 0054 trigger conservatively rotates on any credential/expiry
 * update. For a trusted same-grant renewal only, preserve its CURRENT epoch
 * in the same D1 transaction. A unique one-use marker written by the exact
 * credential+epoch CAS prevents a failed CAS from restoring anything.
 * No external reader is able to observe the intermediate epoch or marker.
 * Lock and current status/expiry predicates on all managed live fences remain.
 * Explicit re-consent/revoke/scope change never takes this path. */
export async function persistValidatedChannelRenewal(
  db:Env["DB"],siteId:string,row:ChannelCredentialSnapshot,generation:string,
  renewed:RenewedChannelCredential,validatedScopes:unknown,refreshLock:string|null
):Promise<void>{
  if(!/^[0-9a-f]{32}$/u.test(generation)||!sameManagedChannelGrant(row,validatedScopes)||!db.batch)throw Error("TWITCH_CONNECTION_CHANGED");
  const marker=crypto.randomUUID(),until=new Date(Date.now()+60_000).toISOString();
  const lock=refreshLock===null?"(refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday('now'))":"refresh_lock_token=? AND julianday(refresh_lock_until)>julianday('now')";
  const updated=db.prepare(`UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,access_token_expires_at=?,broadcaster_login=?,last_validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,refresh_lock_token=?,refresh_lock_until=?
    WHERE ${EXACT_CREDENTIAL} AND ${lock}
    AND EXISTS(SELECT 1 FROM twitch_managed_channel_generations WHERE site_id=? AND connection_id=? AND generation=?)
    RETURNING id`).bind(renewed.accessCiphertext,renewed.accessIv,renewed.refreshCiphertext,renewed.refreshIv,renewed.expiresAt,renewed.login,marker,until,
      ...exactValues(siteId,row),...(refreshLock===null?[]:[refreshLock]),siteId,row.id,generation);
  const preserve=db.prepare(`UPDATE twitch_managed_channel_generations SET generation=? WHERE site_id=? AND connection_id=?
    AND EXISTS(SELECT 1 FROM site_twitch_connections WHERE id=? AND site_id=? AND broadcaster_id=? AND status='connected'
    AND refresh_lock_token=? AND access_token_ciphertext=? AND access_token_iv=? AND refresh_token_ciphertext=? AND refresh_token_iv=? AND scopes_json=? AND access_token_expires_at=?)
    RETURNING connection_id AS id`).bind(generation,siteId,row.id,row.id,siteId,row.broadcasterId,marker,renewed.accessCiphertext,renewed.accessIv,renewed.refreshCiphertext,renewed.refreshIv,row.scopesJson,renewed.expiresAt);
  const release=db.prepare("UPDATE site_twitch_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL WHERE id=? AND site_id=? AND refresh_lock_token=? RETURNING id").bind(row.id,siteId,marker);
  const result=await db.batch<{id:string}>([updated,preserve,release]);
  if(result.length!==3||result.some(r=>!r.success||r.results?.length!==1||r.results[0].id!==row.id))throw Error("TWITCH_CONNECTION_CHANGED");
}
