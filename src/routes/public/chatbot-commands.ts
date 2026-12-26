import {managedCommandBindingMatches,managedCommandRuntimeAvailability,readManagedCommandActivation} from "../../core/twitch-managed-bot-command-activation";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {requestHostSiteBinding,resolvedRequestSite} from "../../core/site-domain";
import {DEFAULT_SITE_ID} from "../../core/site-context";
import {error,ok} from "../../core/response";
import type {ChatbotConfig} from "../../core/chatbot-commands";
import type {Env} from "../../types/env";

/** Anonymous metadata only. In particular no reply templates, internal IDs,
 * tags, action bindings, roles, points data, provider credentials or drafts. */
export function projectPublicChatbotCommands(config:ChatbotConfig){
 if(!config.enabled)return [];
 return config.commands.filter(c=>c.publicListed===true&&c.enabled&&c.pointsCost===0&&c.actionRef===null&&
  c.template!==null&&(c.replyMode==="chat"||c.replyMode==="reply")&&!c.roles.ownerBypass&&
  !c.roles.anyOf.length&&!c.roles.allOf.length&&!c.roles.noneOf.length)
  .map(c=>({name:config.prefix+c.trigger,aliases:c.aliases.map(a=>config.prefix+a),
   availability:c.availability,globalCooldownSeconds:c.globalCooldownSeconds,userCooldownSeconds:c.userCooldownSeconds}))
  .sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
}
type PublicCommand=ReturnType<typeof projectPublicChatbotCommands>[number];
type SiteScope={creatorSlug:string};
const unavailable=()=>error("PUBLIC_CHATBOT_COMMANDS_UNAVAILABLE",404);
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function htmlList(commands:PublicCommand[]):Response{
 const availability={always:"Mindig",live:"Élő adásban",offline:"Offline"};
 const items=commands.map(c=>`<li><h2><code>${escape(c.name)}</code></h2>${c.aliases.length?`<p>Aliasok: ${c.aliases.map(a=>`<code>${escape(a)}</code>`).join(", ")}</p>`:""}<p>${availability[c.availability]} · várakozás: ${c.globalCooldownSeconds} mp / nézőnként ${c.userCooldownSeconds} mp</p></li>`).join("");
 return new Response(`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Chatparancsok</title><style>body{margin:0;background:#111216;color:#f6f7fa;font:1rem/1.5 system-ui,sans-serif}main{max-width:60rem;margin:auto;padding:clamp(1rem,4vw,3rem)}ul{padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1rem}li{padding:1rem;border:1px solid #474950;border-radius:1rem;background:#1a1c22;overflow-wrap:anywhere}h2{font-size:1.15rem;margin:0}p{margin:.5rem 0}code{color:#f5d6ff}</style></head><body><main><h1>Chatparancsok</h1><p>A közzétett nézői parancsok listája. A chatben a teljes parancsnevet használd.</p><ul>${items}</ul></main></body></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
/** Exact host or canonical registered creator public path, exclusively current
 * locally verified managed activation. Never causes a Twitch request or write.
 * No opt-in (including all existing releases) = indistinguishable 404. */
export async function publicChatbotCommands(request:Request,env:Env,siteId:string,scope?:SiteScope){
 const url=new URL(request.url);
 if(request.method!=="GET")return error("METHOD_NOT_ALLOWED",405);
 if(url.search||url.protocol!=="https:"||!managedTenantRuntimeAllowed(env,siteId)||managedCommandRuntimeAvailability(env)!=="ready")return unavailable();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
 if(!host||resolved?.siteId!==host.siteId)return unavailable();
 const path=scope?`/creator/${scope.creatorSlug}/published-chatbot-commands`:"/api/public/chatbot-commands/v1";
 const page=scope?`/creator/${scope.creatorSlug}/chatbot-commands`:"/chatbot/commands";
 if(url.pathname!==path&&url.pathname!==page)return unavailable();
 if(scope?(host.siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||!siteId.startsWith("creator_")||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope.creatorSlug)||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"):host.siteId!==siteId)return unavailable();
 try{
  // Recheck active site, registered slug and verified host against persisted
  // state. No request parameter or cookie is used to select a tenant.
  const allowed=()=>env.DB.prepare(`SELECT 1 AS allowed FROM sites s WHERE s.id=? AND s.status='active'${scope?" AND s.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register')":""}${host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":""}`).bind(siteId,...(scope?[scope.creatorSlug]:[]),...(host.requiresVerifiedDomain?[host.hostname,host.siteId]:[])).first<{allowed:number}>();
  if((await allowed())?.allowed!==1)return unavailable();
  const active=await readManagedCommandActivation(env.DB,siteId);
  if(!active||active.config.siteId!==siteId||!managedCommandBindingMatches(env,active.registration))return unavailable();
  const commands=projectPublicChatbotCommands(active.config);
  if(!commands.length||(await allowed())?.allowed!==1)return unavailable();
  // Fail closed on concurrent pause, activation, registration or epoch change.
  const current=await readManagedCommandActivation(env.DB,siteId);
  if(!current||current.activationVersion!==active.activationVersion||current.draftRevision!==active.draftRevision||
   current.registration.attemptId!==active.registration.attemptId||!managedCommandBindingMatches(env,current.registration)||
   JSON.stringify(projectPublicChatbotCommands(current.config))!==JSON.stringify(commands))return unavailable();
  return url.pathname===page?htmlList(commands):ok({version:1,commands});
 }catch{return unavailable();}
}
