import type {Env} from "../../types/env";
import {publicPointDropReady,readPointDropPublic,type PointDropOverlayProjection} from "../../core/community-point-drop-runtime";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {DEFAULT_SITE_ID} from "../../core/site-context";
type Scope={creatorSlug:string};
const headers={"Cache-Control":"no-store, private, max-age=0","CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>Response.json({ok:false,code:"POINT_DROP_UNAVAILABLE"},{status:404,headers});
const e=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function page(p:PointDropOverlayProjection,api:string){
 const html=`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Ponteső</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111216;color:#fafafa;font:1rem/1.5 system-ui,sans-serif}main{box-sizing:border-box;width:min(92vw,32rem);margin:1rem;padding:clamp(1.25rem,5vw,3rem);background:linear-gradient(145deg,#23232a,#17171d);border:1px solid #62523c;border-radius:1.75rem;text-align:center;box-shadow:0 12px 40px #0005}h1{font-size:clamp(1.7rem,6vw,2.7rem);margin:.1rem 0 1rem}code{display:block;color:#ffdc95;font-size:clamp(1.5rem,6vw,2.4rem);overflow-wrap:anywhere}p{margin:.75rem 0}progress{width:100%;height:.8rem;accent-color:#e8bc69}#remaining{color:#ffdc95;font-variant-numeric:tabular-nums}#point-drop-live[hidden]{display:none}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}</style><script type="module" src="/assets/community-point-drop-public.js?v=1"></script></head><body><main data-point-drop-public data-api="${e(api)}" data-remaining="${p.remainingMs}"><h1>Ponteső</h1><section id="point-drop-live"><p>Írd be a Twitch-chatbe:</p><code id="claim-command">${e(p.command)}</code><p id="claim-amount">${p.amount} virtuális pont / jogosult néző</p><p id="claim-audience">${p.audience==="subscriber"?"Feliratkozóknak":"Minden jogosult nézőnek"}</p><progress id="claim-progress" max="${p.maxClaims}" value="${p.claimed}" aria-label="Igénylések"></progress><p id="claim-total">${p.claimed} / ${p.maxClaims} · kiosztott: ${p.amount*p.claimed} pont</p><p id="remaining">${Math.ceil(p.remainingMs/1000)} mp van hátra</p></section><p id="point-drop-status" role="status" hidden></p></main></body></html>`;
 return new Response(html,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
/** Exact verified hostname or registered creator's canonical hosted path.
 * Explicit public grant independently required; never expose actor/title/IDs,
 * never writes state or contacts Twitch. No opt-in = generic 404. */
export async function publicPointDropRoute(request:Request,env:Env,siteId:string,scope?:Scope):Promise<Response>{
 const url=new URL(request.url);
 if(request.method!=="GET")return Response.json({ok:false,code:"METHOD_NOT_ALLOWED"},{status:405,headers:{...headers,Allow:"GET"}});
 if(url.search||url.protocol!=="https:"||!managedTenantRuntimeAllowed(env,siteId)||!publicPointDropReady(env,siteId))return missing();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
 if(!host||resolved?.siteId!==host.siteId)return missing();
 const api=scope?`/creator/${scope.creatorSlug}/published-point-drop`:"/api/public/point-drop/v1";
 const html=scope?`/creator/${scope.creatorSlug}/point-drop`:"/community/point-drop";
 if(url.pathname!==api&&url.pathname!==html)return missing();
 if(scope?(host.siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope.creatorSlug)||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"):host.siteId!==siteId)return missing();
 try{
  const allowed=()=>env.DB.prepare(`SELECT 1 AS allowed FROM sites s WHERE s.id=? AND s.status='active'${scope?" AND s.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register')":""}${host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":""}`).bind(siteId,...(scope?[scope.creatorSlug]:[]),...(host.requiresVerifiedDomain?[host.hostname,host.siteId]:[])).first<{allowed:number}>();
  if((await allowed())?.allowed!==1)return missing();
  const data=await readPointDropPublic(env,siteId);
  if(!data||(await allowed())?.allowed!==1)return missing();
  return url.pathname===html?page(data,api):Response.json({ok:true,data},{headers});
 }catch{return missing();}
}
