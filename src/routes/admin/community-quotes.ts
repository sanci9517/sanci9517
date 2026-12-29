import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {quoteCommandReady} from "../../core/chatbot-quote-command-context";
import {isSiteId} from "../../core/site-context";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {readQuoteLibrary,mutateQuoteLibrary,validQuoteMutation,type QuoteMutation} from "../../core/community-quote-library";
export const QUOTE_LIBRARY_ADMIN_PATH="/api/admin/community/quotes";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request):Promise<{action:QuoteMutation;context:string}|null>{
 if(!request.body)return null;
 const r=request.body.getReader(),bytes=new Uint8Array(2048);let offset=0;
 try{for(;;){const {done,value}=await r.read();if(done)break;if(value.length>bytes.length-offset){void r.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{r.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset));
 const data=JSON.parse(raw);
 if(!data||typeof data!=="object"||Array.isArray(data)||data.confirm!==true||raw!==JSON.stringify(data))return null;
 const {confirm,context,...action}=data;
 return typeof context==="string"&&/^[a-f0-9]{64}$/u.test(context)&&validQuoteMutation(action)?{action,context}:null;
}
export async function communityQuotesRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const url=new URL(request.url);
  if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||url.protocol!=="https:"||url.pathname!==QUOTE_LIBRARY_ADMIN_PATH)return reject();
  const user=await requireSiteAdminAccess(request,env,siteId);
  if(user instanceof Response)return reject(user.status);
  const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof)return reject(403);
  const fingerprint=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["creator-quote-library-v1",siteId,proof.userId,proof.sessionHash,url.origin])));
  const context=Array.from(new Uint8Array(fingerprint),b=>b.toString(16).padStart(2,"0")).join("");
  let result;
  if(request.method==="GET"){
   if(url.search)return reject(400);
   result=await readQuoteLibrary(env,siteId,proof);
  }else if(request.method==="POST"){
   if(url.search||request.headers.get("Origin")!==url.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
   let parsed:Awaited<ReturnType<typeof parse>>;try{parsed=await parse(request);}catch{return reject(400);}if(!parsed)return reject(400);if(parsed.context!==context)return reject(403);
   result=await mutateQuoteLibrary(env,siteId,proof,parsed.action);
  }else return reject(405);
  if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  const status=result.code==="ok"?200:result.code==="invalid"?400:result.code==="conflict"?409:result.code==="limit_reached"?429:result.code==="authorization_changed"?403:503;
  return Response.json(result.code==="ok"?{...result,context,...(request.method==="GET"?{runtimeReadiness:{managed:quoteCommandReady(env,siteId,"managed"),private:quoteCommandReady(env,siteId,"private")}}:{})}:result,{status,headers});
 }catch{return reject(503);}
}
