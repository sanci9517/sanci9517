import type {Env} from '../../types/env';
import {DEFAULT_SITE_ID,isSiteId} from '../site-context';
import {resolvedRequestSite,resolveRequestSite} from '../site-domain';
/** The Worker has already resolved this exact site by verified host. Only
 * audited noncanonical routes opt in, never a body/query/header tenant ID. */
export async function authSiteAllowed(request:Request,env:Env,siteId:string):Promise<boolean>{
 if(!isSiteId(siteId)||siteId!==DEFAULT_SITE_ID&&(env.SITE_MEMBERSHIP_ENFORCEMENT!=='enabled'||env.SITE_TENANT_ADMIN_ENABLED!=='enabled'))return false;
 try{const trusted=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);return trusted?.siteId===siteId;}catch{return false;}
}
/** Browser-origin and Fetch Metadata check. CLI clients can omit these
 * browser-maintained headers, but same-site subdomains are not same origin. */
export function sameOriginAuthMutation(request:Request):boolean{
 try{
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  return (origin===null||origin===new URL(request.url).origin)&&(site===null||site==='same-origin'||site==='none');
 }catch{return false;}
}
export async function readAuthJson(request:Request,max=8192):Promise<Record<string,unknown>|null>{
 if(!/^application\/json(?:\s*;|\s*$)/iu.test(request.headers.get('Content-Type')??'')||!request.body)return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(max);let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>max-size){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,size);size+=value.length;}
  const value:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,size)));
  return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
 }catch{return null;}finally{reader.releaseLock();}
}
