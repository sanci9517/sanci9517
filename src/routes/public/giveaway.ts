import type {Env} from "../../types/env";
import {giveawayPublicReady,readGiveawayPublic,type GiveawayPublicProjection} from "../../core/community-giveaway-public";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {DEFAULT_SITE_ID} from "../../core/site-context";
type Scope={creatorSlug:string};
const headers={"Cache-Control":"no-store, private, max-age=0","CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>Response.json({ok:false,code:"GIVEAWAY_UNAVAILABLE"},{status:404,headers});
const e=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function page(p:GiveawayPublicProjection,api:string){
 const html=`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Nyereményjáték eredménye</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111216;color:#fafafa;font:1rem/1.5 system-ui,sans-serif}main{box-sizing:border-box;width:min(94vw,42rem);margin:1rem;padding:clamp(1.25rem,5vw,3rem);background:linear-gradient(145deg,#22222a,#151519);border:1px solid #62523c;border-radius:1.75rem;box-shadow:0 12px 40px #0005}h1{font-size:clamp(1.6rem,6vw,2.7rem);margin:.1rem 0 1rem}h2{font-size:clamp(1.2rem,4vw,1.8rem);overflow-wrap:anywhere}dl{display:grid;grid-template-columns:1fr auto;gap:.8rem}dt,dd{margin:0}dd{font-weight:700;color:#ffdc95}section[hidden],p[hidden]{display:none}</style><script type="module" src="/assets/community-giveaway-public.js?v=1"></script></head><body><main data-giveaway-public data-api="${e(api)}" data-valid="${p.validForMs}"><h1>Sorsolás megtörtént</h1><section data-content><h2 data-title>${e(p.title)}</h2><dl><dt>Jogosult jelentkező</dt><dd data-eligible>${p.eligibleCount}</dd><dt>Húzás</dt><dd data-draw>${p.drawNumber}</dd><dt>Még nem kiválasztott</dt><dd data-remaining>${p.remainingCount}</dd></dl><p>A nyertes személyazonossága nem nyilvános.</p></section><p role="status" data-status hidden></p></main></body></html>`;
 return new Response(html,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
export async function publicGiveawayRoute(request:Request,env:Env,siteId:string,scope?:Scope):Promise<Response>{
 const url=new URL(request.url);if(request.method!=="GET")return Response.json({ok:false,code:"METHOD_NOT_ALLOWED"},{status:405,headers:{...headers,Allow:"GET"}});
 if(url.search||url.protocol!=="https:"||!giveawayPublicReady(env,siteId))return missing();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);if(!host||resolved?.siteId!==host.siteId)return missing();
 const api=scope?`/creator/${scope.creatorSlug}/published-giveaway-result`:"/api/public/giveaway-result/v1",html=scope?`/creator/${scope.creatorSlug}/giveaway-result`:"/community/giveaway-result";
 if(url.pathname!==api&&url.pathname!==html)return missing();
 if(scope?(host.siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope.creatorSlug)||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"):host.siteId!==siteId)return missing();
 const data=await readGiveawayPublic(env,siteId,{hostSiteId:host.siteId,hostname:host.hostname,requiresVerifiedDomain:host.requiresVerifiedDomain,...(scope?{creatorSlug:scope.creatorSlug}:{})});
 if(!data)return missing();return url.pathname===html?page(data,api):Response.json({ok:true,data},{headers});
}
