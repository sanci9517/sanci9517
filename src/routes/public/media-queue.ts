import type {Env} from "../../types/env";
import {mediaQueuePublicReady,readMediaQueuePublicMetadata} from "../../core/community-media-queue-public";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {DEFAULT_SITE_ID} from "../../core/site-context";
type Scope={creatorSlug:string};
const headers={"Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>Response.json({ok:false,code:"MEDIA_QUEUE_UNAVAILABLE"},{status:404,headers});
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function page(data:{titles:string[];validForMs:number},api:string){
 const html=`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Médiakérések</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101116;color:#fafafa;font:1rem/1.5 system-ui,sans-serif}main{box-sizing:border-box;width:min(94vw,42rem);margin:1rem;padding:clamp(1.25rem,5vw,3rem);background:linear-gradient(145deg,#27232b,#151519);border:1px solid #62523c;border-radius:1.75rem}h1{font-size:clamp(1.6rem,6vw,2.7rem);margin:0 0 1rem}ol{padding-left:1.5rem;display:grid;gap:.7rem}li{padding:.75rem 1rem;background:#272731;border:1px solid #42424a;border-radius:.8rem;overflow-wrap:anywhere}[hidden]{display:none}</style><script type="module" src="/assets/community-media-queue-public.js?v=1"></script></head><body><main data-media-queue data-api="${escape(api)}" data-valid="${data.validForMs}"><h1>Jóváhagyott médiakérések</h1><ol data-titles>${data.titles.map(t=>`<li>${escape(t)}</li>`).join("")}</ol><p role="status" data-status hidden></p></main></body></html>`;
 return new Response(html,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}

export async function publicMediaQueueRoute(request:Request,env:Env,siteId:string,scope?:Scope):Promise<Response>{
 try{const u=new URL(request.url);if(request.method!=="GET"||u.search||u.protocol!=="https:"||!mediaQueuePublicReady(env,siteId))return missing();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);if(!host||resolved?.siteId!==host.siteId)return missing();
 const api=scope?`/creator/${scope.creatorSlug}/published-media-queue`:"/api/public/media-queue/v1";
 const html=scope?`/creator/${scope.creatorSlug}/media-queue`:"/community/media-queue";if(u.pathname!==api&&u.pathname!==html)return missing();
 if(scope?(host.siteId!==DEFAULT_SITE_ID||u.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope.creatorSlug)||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"):host.siteId!==siteId)return missing();
 const began=Date.now(),data=await readMediaQueuePublicMetadata(env,siteId);if(!data)return missing();
 // The public scope must still be valid after the private metadata read.
 const q=await env.DB.prepare(`SELECT 1 AS ok FROM sites s WHERE s.id=? AND s.status='active'${scope?" AND s.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register')":""}${host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":""}`).bind(siteId,...(scope?[scope.creatorSlug]:[]),...(host.requiresVerifiedDomain?[host.hostname,host.siteId]:[])).first();
 if(!q||!mediaQueuePublicReady(env,siteId))return missing();const validForMs=data.validForMs-Math.max(0,Date.now()-began);if(validForMs<=0)return missing();const final={titles:data.titles,validForMs};return u.pathname===html?page(final,api):Response.json({ok:true,data:final},{headers});
 }catch{return missing();}
}
