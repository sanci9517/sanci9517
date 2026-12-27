import type {Env} from "../../types/env";
import {rewardWebReady,readRewardWebPublic,type RewardWebPublicItem} from "../../core/community-reward-web";
import {resolveViewerHostScope} from "./viewer-auth";
import {currentViewerHistoryGrant} from "../../core/twitch-viewer-history-grant";
import {currentViewerGrant} from "../../core/twitch-viewer-auth-grant";
import {rewardCoverAvailability,readRewardCoverObject} from "../../core/community-reward-web-cover";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {DEFAULT_SITE_ID} from "../../core/site-context";
type Scope={creatorSlug:string};
type DisplayItem=RewardWebPublicItem&{hasCover?:true;coverVersion?:number;coverKey?:string};
const headers={"Cache-Control":"no-store, private, max-age=0","CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>Response.json({ok:false,code:"REWARD_SHOP_UNAVAILABLE"},{status:404,headers});
const e=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u;
function page(items:DisplayItem[],api:string,coverBase:string,viewer?:{startPath:string;sessionPath:string;logoutPath:string;rewardsPath?:string}){
 const identity=viewer?`<aside data-viewer-login data-session="${e(viewer.sessionPath)}"${viewer.rewardsPath?` data-rewards="${e(viewer.rewardsPath)}"`:""}><h2>Twitch-belépés</h2><p>A belépés önkéntes, csak a Twitch-azonosítódat ellenőrzi. Nem ad hozzáférést a fiókod kezeléséhez.${viewer.rewardsPath?" Belépve a saját virtuális pontjaidat és utolsó 20 saját beváltásodat láthatod.":""}</p><form action="${e(viewer.startPath)}" method="post" data-viewer-start><input type="hidden" name="confirm" value="true"><button type="submit">Belépés Twitch-csel</button></form><button type="button" data-viewer-check>${viewer.rewardsPath?"Saját pontjaim és beváltásaim":"Ellenőrzés"}</button><form hidden action="${e(viewer.logoutPath)}" method="post" data-viewer-logout><input type="hidden" name="confirm" value="true"><button type="submit">Kijelentkezés</button></form><p data-viewer-message role="status"></p>${viewer.rewardsPath?`<section data-viewer-history hidden aria-label="Saját virtuális pontok és beváltások"><div><h2>Saját virtuális pontjaim</h2><strong data-viewer-balance></strong></div><div><h2>Legutóbbi saját beváltásaim</h2><ul data-viewer-items></ul></div></section>`:""}</aside>`:"";
 const cards=items.map(r=>`<article>${r.hasCover?`<img src="${e(coverBase+encodeURIComponent(r.rewardId))}" alt="" loading="lazy">`:""}<h2>${e(r.title)}</h2>${r.description===null?"":`<p>${e(r.description)}</p>`}<strong>${r.cost} virtuális pont</strong><p>${r.remaining===null?"Korlátlan készlet":r.remaining+" elérhető"} · egyéni várakozás: ${r.cooldownSeconds} mp</p>${r.available?`<p>A Twitch-chatben: <code>!bevalt ${e(r.rewardId)}</code></p>`:"<p>Jelenleg elfogyott.</p>"}</article>`).join("");
 return new Response(`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Jutalombolt</title><style>body{margin:0;background:#111216;color:#fafafa;font:1rem/1.5 system-ui,sans-serif}main{max-width:70rem;margin:auto;padding:clamp(1rem,4vw,3rem)}h1{font-size:clamp(2rem,6vw,3.2rem)}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1rem}article{padding:1.25rem;border:1px solid #554b3b;border-radius:1rem;background:#1a1b22;overflow-wrap:anywhere}h2{font-size:1.25rem;margin:0}strong,code{color:#ffdc95}img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:.7rem;margin:0 0 1rem;background:#25262c}img[hidden],section[hidden],p[hidden]{display:none}</style><script type="module" src="/assets/community-reward-web.js?v=3"></script></head><body><main data-reward-web-public data-api="${e(api)}" data-cover-base="${e(coverBase)}"><h1>Jutalombolt</h1><p>Virtuális közösségi pontok, kézi teljesítés. Nem vásárlás, nem pénz és nem Twitch Channel Points. A bot beváltáskor ellenőrzi az aktuális egyenleget, készletet és jogosultságot.</p>${identity}<section data-catalogue-grid>${cards}</section><p role="status" data-catalogue-status hidden></p></main></body></html>`,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action "+(viewer?"'self' https://id.twitch.tv":"'none'")}});
}
export async function rewardWebPublicRoute(request:Request,env:Env,siteId:string,scope?:Scope):Promise<Response>{
 const url=new URL(request.url);if(request.method!=="GET")return Response.json({ok:false,code:"METHOD_NOT_ALLOWED"},{status:405,headers:{...headers,Allow:"GET"}});
 if(url.search||url.protocol!=="https:"||!rewardWebReady(env,siteId))return missing();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);if(!host||resolved?.siteId!==host.siteId)return missing();
 const api=scope?`/creator/${scope.creatorSlug}/published-reward-shop`:"/api/public/reward-shop/v1",html=scope?`/creator/${scope.creatorSlug}/reward-shop`:"/community/rewards",coverBase=scope?`/creator/${scope.creatorSlug}/reward-cover/`:"/api/public/reward-shop/v1/cover/";
 const coverId=url.pathname.startsWith(coverBase)?url.pathname.slice(coverBase.length):null;
 if(url.pathname!==api&&url.pathname!==html&&(!coverId||!ID.test(coverId)))return missing();
 if(scope?(host.siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope.creatorSlug)||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"):host.siteId!==siteId)return missing();
 try{
  const allowed=()=>env.DB.prepare(`SELECT 1 AS allowed FROM sites s WHERE s.id=? AND s.status='active'${scope?" AND s.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register')":""}${host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":""}`).bind(siteId,...(scope?[scope.creatorSlug]:[]),...(host.requiresVerifiedDomain?[host.hostname,host.siteId]:[])).first<{allowed:number}>();
  if((await allowed())?.allowed!==1)return missing();
  if(coverId){
   const asset=await readRewardCoverObject(env,siteId,coverId);if(!asset||!env.MEDIA)return missing();
   const object=await env.MEDIA.get(asset.object_key);if(!object)return missing();
   const current=await readRewardCoverObject(env,siteId,coverId),matches=!!current&&["reward_id","reward_revision","grant_version","cover_version","asset_id","object_key","object_etag","mime_type","size_bytes","rights_hash"].every(k=>current[k as keyof typeof current]===asset[k as keyof typeof asset]);
   let finalAllowed=false;try{finalAllowed=(await allowed())?.allowed===1;}catch{/* fail closed below */}
   if(!matches||object.size!==asset.size_bytes||object.etag!==asset.object_etag||(object.httpMetadata?.contentType&&object.httpMetadata.contentType!==asset.mime_type)||!finalAllowed){void object.body.cancel().catch(()=>undefined);return missing();}
   return new Response(object.body,{headers:{...headers,"Content-Type":asset.mime_type,"Content-Length":String(object.size),"Content-Disposition":"inline","Content-Security-Policy":"default-src 'none'; script-src 'none'; object-src 'none'"}});
  }
  const items=await readRewardWebPublic(env,siteId);if(!items?.length||(await allowed())?.allowed!==1)return missing();
  const covers=await rewardCoverAvailability(env,siteId,items),output:DisplayItem[]=items.map(item=>{const c=covers.get(item.rewardId);return c?{...item,hasCover:true,coverVersion:c.version,coverKey:c.key}:item;});
  if((await allowed())?.allowed!==1)return missing();
  const grantVersion=url.pathname===html?await currentViewerGrant(env,siteId,url.origin):undefined;
  const viewer=grantVersion?await resolveViewerHostScope(request,env,siteId,scope?.creatorSlug):undefined;
  const viewerPanel=viewer?{...viewer,rewardsPath:grantVersion&&await currentViewerHistoryGrant(env,{siteId,origin:url.origin,grantVersion})?viewer.rewardsPath:undefined}:undefined;
  return url.pathname===html?page(output,api,coverBase,viewerPanel):Response.json({ok:true,data:{pointsKind:"sanci_virtual",items:output}},{headers});
 }catch{return missing();}
}
