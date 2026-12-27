import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleRequestFence} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";

export const CHAT_DOCK_PAGE="/admin/chat-dock";
export const CHAT_DOCK_API="/api/admin/chatbot/chat-dock";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"};
const reject=(status=404)=>new Response(null,{status,headers});
const loginPattern=/^[a-z0-9_]{1,25}$/u;
type Binding={admin:number;connectionId:string|null;broadcasterId:string|null;login:string|null;status:string|null;updatedAt:string|null};
/** This is a local identity projection, not Twitch OAuth or a bot send grant.
 * No encrypted credentials, message text, viewer data or provider calls. */
export async function chatDockRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const url=new URL(request.url);
  if(![CHAT_DOCK_PAGE,CHAT_DOCK_API].includes(url.pathname)||url.protocol!=="https:"||url.search||url.hash||!managedTenantRuntimeAllowed(env,siteId))return reject();
  if(request.method!=="GET")return reject(405);
  if(![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return reject(403);
  const auth=await requireSiteAdminAccess(request,env,siteId);if(auth instanceof Response)return reject(auth.status);
  const actor=await managedLifecycleActor(request,env,siteId,auth.id,true);if(!actor?.host||actor.host.origin!==url.origin)return reject(403);
  // One protected snapshot of the exact host, current session, admin role
  // and selected connection (never a client-provided channel or tenant).
  const f=managedLifecycleRequestFence(env,siteId,actor,Date.now());
  const row=await env.DB.prepare(`SELECT (${f.sql}) AS admin,c.id AS connectionId,c.broadcaster_id AS broadcasterId,c.broadcaster_login AS login,c.status,c.updated_at AS updatedAt
   FROM (SELECT 1) snapshot LEFT JOIN site_twitch_connections c ON c.site_id=? LIMIT 1`).bind(...f.values,siteId).first<Binding>();
  if(!row||row.admin!==1)return reject(403);
  if(url.pathname===CHAT_DOCK_PAGE)return new Response(PAGE,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src https://www.twitch.tv; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"}});
  const login=row.login?.toLowerCase();
  if(row.status!=="connected"||!login||!loginPattern.test(login)||!row.connectionId||!row.broadcasterId||!/^\d{1,32}$/u.test(row.broadcasterId)||!row.updatedAt)
   return Response.json({state:"not_connected"},{headers});
  // Opaque local comparison only. Any change of connection, provider
  // identity, session, host or observed local state requires a new open.
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["chat-dock-v1",siteId,actor.host.origin,actor.userId,actor.sessionHash,row.connectionId,row.broadcasterId,login,row.updatedAt])));
  const context=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
  // Do not serialize a stale snapshot after async digest: repeat the
  // exact bound local identity/authorization fence in the last statement.
  const last=managedLifecycleRequestFence(env,siteId,actor,Date.now());
  const current=await env.DB.prepare(`SELECT 1 AS current FROM site_twitch_connections c WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND lower(c.broadcaster_login)=? AND c.status='connected' AND c.updated_at=? AND (${last.sql})`).bind(siteId,row.connectionId,row.broadcasterId,login,row.updatedAt,...last.values).first<{current:number}>();
  if(current?.current!==1)return reject(409);
  return Response.json({state:"connected",platform:"twitch",login,context},{headers});
 }catch{return reject(503);}
}
const PAGE=`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Chat-dokk · Youfreely</title><link rel="stylesheet" href="/assets/admin-chat-dock.css?v=1"><script defer src="/assets/admin-chat-dock.js?v=1"></script></head><body><main data-chat-dock><header><a href="/admin/chatbot">← Chatbot Studio</a><h1>Chat-dokk</h1><p>Az adás chatje egy önálló, könnyen megnyitható munkafelületen.</p></header><nav aria-label="Chathely"><button type="button" aria-current="true">Twitch</button><span aria-disabled="true">YouTube · később</span><span aria-disabled="true">Kick · később</span><span aria-disabled="true">TikTok · később</span></nav><section aria-labelledby="dock-title"><div class="toolbar"><h2 id="dock-title">Saját Twitch-chat</h2><button type="button" data-open>Megnyitás</button><button type="button" data-close disabled>Bezárás</button><a data-popout hidden target="_blank" rel="noopener noreferrer">Megnyitás Twitch-en ↗</a></div><p role="status" data-status>A megnyitás előtt a saját csatornakapcsolatot ellenőrizzük.</p><div data-frame></div><details><summary>Hogyan működik?</summary><p>A Twitch saját, sötét chatfelülete jelenik meg. A Twitch saját bejelentkezése és jogosultsága szabályozza, hogy írni vagy moderálni tudsz-e. A Youfreely nem küld üzenetet a nevedben, és nem olvassa, menti vagy továbbítja a chat tartalmát. A többi platform nincs csatlakoztatva ehhez a dokkhoz.</p></details></section></main></body></html>`;
