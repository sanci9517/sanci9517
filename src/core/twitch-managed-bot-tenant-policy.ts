import {DEFAULT_SITE_ID,isSiteId} from "./site-context";

/** Independent deployment fence. A second tenant is never admitted before
 * the reviewed global send budget and tenant administration stage are ready. */
export type ManagedTenantFlags={
 SITE_TENANT_ADMIN_ENABLED?:string;
 SITE_MEMBERSHIP_ENFORCEMENT?:string;
 SITE_SCOPED_SETTINGS_ENABLED?:string;
 TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY?:string;
 TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS?:string;
};
export function managedTenantRuntimeAllowed(env:ManagedTenantFlags,siteId:string):boolean{
 return isSiteId(siteId)&&(siteId===DEFAULT_SITE_ID||
  env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&
  env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY==="enabled");
}
/** Only explicitly registered Twitch redirect URIs, never inferred from a
 * verified tenant domain alone. Config holds URLs, not any OAuth secret. */
export function managedTenantOAuthRedirectConfigured(env:ManagedTenantFlags,request:Request):boolean{
 try{
  const uri=new URL("/api/integrations/twitch/callback",request.url);
  if(uri.protocol!=="https:"||uri.username||uri.password)return false;
  const values:unknown=JSON.parse(env.TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS??"[]");
  return Array.isArray(values)&&values.length<=1000&&values.every(v=>typeof v==="string")&&values.includes(uri.href);
 }catch{return false;}
}
