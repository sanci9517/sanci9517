import type {Env} from "../../types/env";
import {rewardWebReady,readRewardWebPublic,type RewardWebPublicItem} from "../../core/community-reward-web";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {DEFAULT_SITE_ID} from "../../core/site-context";
type Scope={creatorSlug:string};
const headers={"Cache-Control":"no-store, private, max-age=0","CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>Response.json({ok:false,code:"REWARD_SHOP_UNAVAILABLE"},{status:404,headers});
const e=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function page(items:RewardWebPublicItem[]){
 const cards=items.map(r=>`<article><h2>${e(r.title)}</h2>${r.description===null?"":`<p>${e(r.description)}</p>`}<strong>${r.cost} virtuális pont</strong><p>${r.remaining===null?"Korlátlan készlet":r.remaining+" elérhető"} · egyéni várakozás: ${r.cooldownSeconds} mp</p>${r.available?`<p>A Twitch-chatben: <code>!bevalt ${e(r.rewardId)}</code></p>`:"<p>Jelenleg elfogyott.</p>"}</article>`).join("");
 return new Response(`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Jutalombolt</title><style>body{margin:0;background:#111216;color:#fafafa;font:1rem/1.5 system-ui,sans-serif}main{max-width:70rem;margin:auto;padding:clamp(1rem,4vw,3rem)}h1{font-size:clamp(2rem,6vw,3.2rem)}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1rem}article{padding:1.25rem;border:1px solid #554b3b;border-radius:1rem;background:#1a1b22;overflow-wrap:anywhere}h2{font-size:1.25rem;margin:0}strong,code{color:#ffdc95}</style></head><body><main><h1>Jutalombolt</h1><p>Virtuális közösségi pontok, kézi teljesítés. Nem vásárlás, nem pénz és nem Twitch Channel Points. A bot beváltáskor ellenőrzi az aktuális egyenleget, készletet és jogosultságot.</p><section>${cards}</section></main></body></html>`,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
export async function rewardWebPublicRoute(request:Request,env:Env,siteId:string,scope?:Scope):Promise<Response>{
 const url=new URL(request.url);if(request.method!=="GET")return Response.json({ok:false,code:"METHOD_NOT_ALLOWED"},{status:405,headers:{...headers,Allow:"GET"}});
 if(url.search||url.protocol!=="https:"||!rewardWebReady(env,siteId))return missing();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);if(!host||resolved?.siteId!==host.siteId)return missing();
 const api=scope?`/creator/${scope.creatorSlug}/published-reward-shop`:"/api/public/reward-shop/v1",html=scope?`/creator/${scope.creatorSlug}/reward-shop`:"/community/rewards";if(url.pathname!==api&&url.pathname!==html)return missing();
 if(scope?(host.siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope.creatorSlug)||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"):host.siteId!==siteId)return missing();
 try{
  const allowed=()=>env.DB.prepare(`SELECT 1 AS allowed FROM sites s WHERE s.id=? AND s.status='active'${scope?" AND s.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register')":""}${host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":""}`).bind(siteId,...(scope?[scope.creatorSlug]:[]),...(host.requiresVerifiedDomain?[host.hostname,host.siteId]:[])).first<{allowed:number}>();
  if((await allowed())?.allowed!==1)return missing();const items=await readRewardWebPublic(env,siteId);if(!items?.length||(await allowed())?.allowed!==1)return missing();
  return url.pathname===html?page(items):Response.json({ok:true,data:{pointsKind:"sanci_virtual",items}},{headers});
 }catch{return missing();}
}
