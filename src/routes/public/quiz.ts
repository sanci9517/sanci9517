import type {Env} from "../../types/env";
import {quizPublicReady,readQuizPublic,type QuizPublicProjection} from "../../core/community-quiz-public";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {DEFAULT_SITE_ID} from "../../core/site-context";
type Scope={creatorSlug:string};
const headers={"Cache-Control":"no-store, private, max-age=0","CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>Response.json({ok:false,code:"QUIZ_UNAVAILABLE"},{status:404,headers});
const e=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function page(p:QuizPublicProjection,api:string){
 const html=`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Közösségi kvíz</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111216;color:#fafafa;font:1rem/1.5 system-ui,sans-serif}main{box-sizing:border-box;width:min(94vw,42rem);margin:1rem;padding:clamp(1.25rem,5vw,3rem);background:linear-gradient(145deg,#22222a,#151519);border:1px solid #62523c;border-radius:1.75rem;box-shadow:0 12px 40px #0005}h1{font-size:clamp(1.6rem,6vw,2.7rem);margin:.1rem 0 1rem}h2{font-size:clamp(1.2rem,4vw,1.8rem);overflow-wrap:anywhere}ol{list-style:none;padding:0;display:grid;gap:.7rem}li{padding:.75rem 1rem;background:#272731;border:1px solid #42424a;border-radius:.8rem;overflow-wrap:anywhere}li[data-correct=true]{border-color:#e8bc69;color:#ffdc95}code{color:#ffdc95}section[hidden],p[hidden]{display:none}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}</style><script type="module" src="/assets/community-quiz-public.js?v=1"></script></head><body><main data-quiz-public data-api="${e(api)}" data-valid="${p.validForMs}"><h1>Közösségi kvíz</h1><section data-quiz-content><h2 data-question>${e(p.question)}</h2><ol data-options>${p.options.map((x,i)=>`<li data-correct="${p.mode==="results"&&p.correctIndex===i}">${String.fromCharCode(65+i)}: ${e(x)}${p.mode==="results"?" · "+p.counts![i]+" válasz"+(p.correctIndex===i?" · helyes":""):""}</li>`).join("")}</ol><p data-total>${p.answerCount} rögzített válasz</p><p data-mode>${p.mode==="question"?"Írd be a Twitch-chatbe: !valasz A–"+String.fromCharCode(64+p.options.length):"Lezárt eredmény"}</p><p data-time>${p.mode==="question"?Math.ceil(p.remainingMs/1000)+" mp van hátra":""}</p></section><p role="status" data-quiz-status hidden></p></main></body></html>`;
 return new Response(html,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
export async function publicQuizRoute(request:Request,env:Env,siteId:string,scope?:Scope):Promise<Response>{
 const url=new URL(request.url);if(request.method!=="GET")return Response.json({ok:false,code:"METHOD_NOT_ALLOWED"},{status:405,headers:{...headers,Allow:"GET"}});
 if(url.search||url.protocol!=="https:"||!quizPublicReady(env,siteId))return missing();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);if(!host||resolved?.siteId!==host.siteId)return missing();
 const api=scope?`/creator/${scope.creatorSlug}/published-quiz`:"/api/public/quiz/v1",html=scope?`/creator/${scope.creatorSlug}/quiz`:"/community/quiz";
 if(url.pathname!==api&&url.pathname!==html)return missing();
 if(scope?(host.siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope.creatorSlug)||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"):host.siteId!==siteId)return missing();
 const data=await readQuizPublic(env,siteId,{hostSiteId:host.siteId,hostname:host.hostname,requiresVerifiedDomain:host.requiresVerifiedDomain,...(scope?{creatorSlug:scope.creatorSlug}:{})});
 if(!data)return missing();return url.pathname===html?page(data,api):Response.json({ok:true,data},{headers});
}
