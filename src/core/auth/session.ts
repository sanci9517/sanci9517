const encoder = new TextEncoder();

export const SESSION_COOKIE = "sanci9517_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const TOKEN=/^[A-Za-z0-9._~-]{1,256}$/u;
const TENANT_SESSION=/^v2\.[A-Za-z0-9_-]{43}$/u;

export function generateSessionToken(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export function generateTenantSessionToken(): string {return `v2.${generateSessionToken()}`;}
export function isTenantSessionToken(token:string):boolean{return TENANT_SESSION.test(token);}
export function isVersionedSessionToken(token:string):boolean{return token.startsWith('v2.');}

export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return bytesToBase64Url(new Uint8Array(digest));
}

/** No new schema: hash the random bearer together with the trusted resolved
 * site and exact URL origin, using a distinct namespace. A copied cookie is
 * unusable on another origin, even another domain of the same tenant; a
 * formerly valid host binding cannot transfer a session to a different site.
 * Only local loopback allows HTTP (existing local Worker development). */
export async function hashTenantSessionToken(token:string,siteId:string,request:Request):Promise<string|null>{
  if(!isTenantSessionToken(token)||typeof siteId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/u.test(siteId))return null;
  try{
    const url=new URL(request.url);
    if(url.username||url.password||url.origin==='null'||!(url.protocol==='https:'||siteId==='site-default'&&url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))return null;
    return hashSessionToken(JSON.stringify(['tenant-auth-session/v2',siteId,url.origin,token]));
  }catch{return null;}
}

export function sessionCookie(token: string, maxAge = SESSION_TTL_SECONDS): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${maxAge}`
  ].join("; ");
}

export function clearSessionCookie(): string {
  return sessionCookie("", 0);
}

export function getSessionToken(request: Request): string | null {
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader||cookieHeader.length>16384) return null;

  // Multiple same-name cookies are ambiguous (including cookie tossing from
  // another path/subdomain). Never authenticate whichever happens to be first.
  let token:string|null=null,found=false;
  for (const part of cookieHeader.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name !== SESSION_COOKIE)continue;
    if(found)return null;
    found=true;
    const value=valueParts.join("=");
    if(!TOKEN.test(value))return null;
    token=value;
  }
  return token;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
