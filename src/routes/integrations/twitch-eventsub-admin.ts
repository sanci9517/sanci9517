import { auditStatement } from "../../core/audit.ts";
import { error, ok } from "../../core/response.ts";
import { DEFAULT_SITE_ID } from "../../core/site-context.ts";
import { requestHostSiteBinding } from "../../core/site-domain.ts";
import { managedLifecycleActor, managedLifecycleActorFence } from "../../core/twitch-managed-bot-admin-authorization.ts";
import { createTwitchEventSubSubscription, deleteTwitchEventSubSubscription, normalizeTwitchEventSubType, normalizeTwitchEventSubCallbackUrl,
  readTwitchEventSubSubscriptions, TWITCH_EVENTSUB_CALLBACK_PATH, TWITCH_EVENTSUB_LIVE_STATUSES, TWITCH_EVENTSUB_TYPES, TWITCH_EVENTSUB_VERSIONS,
  type TwitchEventSubSubscription } from "../../core/twitch-eventsub.ts";
import type { Env } from "../../types/env.ts";

type Access={siteId:string;user:{id:string}};
type ReadJson=(request:Request)=>Promise<{ok:true;value:unknown}|{ok:false;status:400|413}>;
type Epoch={
  sessionValid:number;grantValid:number;hostValid:number;id:string;broadcasterId:string;status:string;scopesJson:string;
  accessCiphertext:string;accessIv:string;refreshCiphertext:string;refreshIv:string;expiresAt:string;refreshLock:string|null;
};
const exactScopes=(value:string):string|null=>{
  try{const parsed:unknown=JSON.parse(value);return Array.isArray(parsed)&&parsed.every(x=>typeof x==="string")?JSON.stringify([...new Set(parsed)].sort()):null;}
  catch{return null;}
};
const changed=()=>new Error("TWITCH_EVENTSUB_CONNECTION_CHANGED");
const validEpoch=(value:Epoch):boolean=>value.status==="connected"&&typeof value.id==="string"&&!!value.id&&
  /^\d{1,32}$/u.test(value.broadcasterId)&&exactScopes(value.scopesJson)!==null&&
  !!value.accessCiphertext&&!!value.accessIv&&!!value.refreshCiphertext&&!!value.refreshIv&&value.refreshLock===null&&
  Number.isFinite(Date.parse(value.expiresAt))&&Date.parse(value.expiresAt)>Date.now();
function sameEpoch(a:Epoch,b:Epoch):boolean {
  return a.id===b.id&&a.broadcasterId===b.broadcasterId&&exactScopes(a.scopesJson)===exactScopes(b.scopesJson)&&
    a.accessCiphertext===b.accessCiphertext&&a.accessIv===b.accessIv&&a.refreshCiphertext===b.refreshCiphertext&&a.refreshIv===b.refreshIv&&
    a.expiresAt===b.expiresAt;
}
function currentType(subscription:TwitchEventSubSubscription):boolean {
  const type=normalizeTwitchEventSubType(subscription.type);
  return type!==null&&subscription.version===TWITCH_EVENTSUB_VERSIONS[type]&&subscription.transportMethod==="webhook"&&TWITCH_EVENTSUB_LIVE_STATUSES.has(subscription.status);
}

/** Native subscriptions use Twitch app authorization for these three supported
 * channel-only event types; no extra user scope is invented. The site-owned
 * connected grant, exact browser session and verified callback host still
 * fence every app inventory page, provider mutation and response disclosure. */
export async function twitchEventSubAdminRoute(request:Request,env:Env,access:Access,readJson:ReadJson):Promise<Response>{
  const {siteId,user}=access,method=request.method,url=new URL(request.url);
  if(!["GET","POST","DELETE"].includes(method))return error("METHOD_NOT_ALLOWED",405);
  let input:Record<string,unknown>|null=null;
  let expectedBroadcasterId:string|undefined;
  const secondary=siteId!==DEFAULT_SITE_ID;
  if(method!=="GET"){
    if(request.headers.get("Origin")!==url.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return error("CSRF_ORIGIN_INVALID",403);
    if(secondary&&(url.search||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??"")))return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
    const parsed=await readJson(request);
    if(!parsed.ok)return error(parsed.status===413?"REQUEST_TOO_LARGE":"INVALID_JSON",parsed.status);
    input=parsed.value&&typeof parsed.value==="object"&&!Array.isArray(parsed.value)?parsed.value as Record<string,unknown>:null;
    if(input?.confirmed!==true)return error("TWITCH_EVENTSUB_CONFIRMATION_REQUIRED",400);
    const allowed=["confirmed","expectedBroadcasterId",method==="POST"?"type":"id"];
    if(!Object.keys(input).every(key=>allowed.includes(key)))return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
    if(secondary||Object.hasOwn(input,"expectedBroadcasterId")){
      if(typeof input.expectedBroadcasterId!=="string"||!/^\d{1,32}$/u.test(input.expectedBroadcasterId))return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
      expectedBroadcasterId=input.expectedBroadcasterId;
    }
    if(method==="POST"&&!normalizeTwitchEventSubType(input.type))return error("TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE",400);
    if(method==="DELETE"&&(typeof input.id!=="string"||!/^[A-Za-z0-9-]{1,80}$/u.test(input.id)))return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
  }
  let effectStarted=false;
  try {
    const membership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
    if(!membership&&secondary)return error("SITE_ACCESS_DENIED",403);
    const actor=await managedLifecycleActor(request,env,siteId,user.id),host=requestHostSiteBinding(request,env);
    if(!actor)return error("UNAUTHORIZED",401);
    if(!host||host.siteId!==siteId)return error("SITE_ACCESS_DENIED",403);
    const callbackUrl=normalizeTwitchEventSubCallbackUrl(new URL(TWITCH_EVENTSUB_CALLBACK_PATH,url.origin).toString());
    if(!callbackUrl)return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
    // App credential identity and webhook configuration cannot silently switch
    // mid-operation. Secret values remain in the isolate, never returned/audited.
    const app=Object.freeze({TWITCH_CLIENT_ID:env.TWITCH_CLIENT_ID,TWITCH_CLIENT_SECRET:env.TWITCH_CLIENT_SECRET,
      secret:env.TWITCH_EVENTSUB_SECRET,delivery:env.TWITCH_EVENTSUB_DELIVERY_READY});
    const readEpoch=async():Promise<Epoch>=>{
      const currentHost=requestHostSiteBinding(request,env);
      if(!currentHost||currentHost.hostname!==host.hostname||currentHost.siteId!==siteId||
          currentHost.requiresVerifiedDomain!==host.requiresVerifiedDomain||
          env.TWITCH_CLIENT_ID!==app.TWITCH_CLIENT_ID||env.TWITCH_CLIENT_SECRET!==app.TWITCH_CLIENT_SECRET||
          env.TWITCH_EVENTSUB_SECRET!==app.secret||env.TWITCH_EVENTSUB_DELIVERY_READY!==app.delivery||
          (env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled")!==membership)throw changed();
      const now=Date.now(),expiresAfter=new Date(now).toISOString();
      const grant=membership?managedLifecycleActorFence(siteId,actor,now):{
        sql:`EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin'
          JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)`,
        values:[siteId,actor.sessionHash,actor.userId,expiresAfter]
      };
      // The exact active tenant, callback host, initiating session/admin role,
      // and credential epoch must be measured in the same SQLite snapshot.
      let current:Epoch|null;
      try{current=await env.DB.prepare(`SELECT c.id,c.broadcaster_id AS broadcasterId,c.status,c.scopes_json AS scopesJson,
          c.access_token_ciphertext AS accessCiphertext,c.access_token_iv AS accessIv,c.refresh_token_ciphertext AS refreshCiphertext,
          c.refresh_token_iv AS refreshIv,c.access_token_expires_at AS expiresAt,c.refresh_lock_token AS refreshLock,
          EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1
            WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?) AS sessionValid,
          (${grant.sql}) AS grantValid,
          EXISTS(SELECT 1 FROM sites s WHERE s.id=? AND s.status='active' AND (?=0 OR EXISTS(
            SELECT 1 FROM site_domains d WHERE d.hostname=? AND d.site_id=s.id AND d.status='verified' AND d.verified_at IS NOT NULL))) AS hostValid
          FROM (SELECT 1) AS snapshot LEFT JOIN site_twitch_connections c ON c.site_id=? LIMIT 1`)
          .bind(actor.sessionHash,actor.userId,expiresAfter,...grant.values,siteId,host.requiresVerifiedDomain?1:0,host.hostname,siteId).first<Epoch>();}
      catch{throw new Error("SITE_ACCESS_UNAVAILABLE");}
      if(!current||current.sessionValid!==1||current.grantValid!==1||current.hostValid!==1)throw changed();
      return current;
    };
    const initial=await readEpoch();
    if(!initial.id||initial.status!=="connected")return error("INTEGRATION_CONNECTION_NOT_FOUND",404);
    if(!validEpoch(initial)||expectedBroadcasterId!==undefined&&expectedBroadcasterId!==initial.broadcasterId)throw changed();
    const assertCurrent=async()=>{
      const current=await readEpoch();
      if(!validEpoch(current)||!sameEpoch(initial,current))throw changed();
      // Environment could change while the SQL result is in flight.
      if(env.TWITCH_CLIENT_ID!==app.TWITCH_CLIENT_ID||env.TWITCH_CLIENT_SECRET!==app.TWITCH_CLIENT_SECRET||
          env.TWITCH_EVENTSUB_SECRET!==app.secret||env.TWITCH_EVENTSUB_DELIVERY_READY!==app.delivery)throw changed();
    };
    const credentials={TWITCH_CLIENT_ID:app.TWITCH_CLIENT_ID,TWITCH_CLIENT_SECRET:app.TWITCH_CLIENT_SECRET,broadcasterId:initial.broadcasterId,
      beforeRead:assertCurrent};
    const auditWrite=async(action:string,metadata:Record<string,unknown>)=>{
      if(effectStarted)throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
      await assertCurrent();
      try{await env.DB.batch([auditStatement(env,user.id,action,"twitch_channel",`${siteId}:${initial.broadcasterId}`,metadata)]);}
      catch{throw new Error("TWITCH_EVENTSUB_AUDIT_UNAVAILABLE");}
      await assertCurrent();
      effectStarted=true;
    };
    const afterWrite=async()=>{
      try{await assertCurrent();}catch{throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");}
    };
    if(method==="POST"){
      const type=normalizeTwitchEventSubType(input?.type)!;
      if(app.delivery!=="enabled"||!app.secret)return error("TWITCH_EVENTSUB_NOT_CONFIGURED",503);
      const inspect=async()=>{
        const result=await readTwitchEventSubSubscriptions({...credentials,callbackUrl});
        await assertCurrent();
        if(result.truncated)throw new Error("TWITCH_EVENTSUB_LIST_INCOMPLETE");
        const candidates=result.subscriptions.filter(item=>item.type===type&&currentType(item));
        const owned=candidates.filter(item=>item.managedByThisSite);
        if(owned.length>1)throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
        if(!owned.length&&candidates.length)throw new Error("TWITCH_EVENTSUB_CALLBACK_CONFLICT");
        return owned[0]??null;
      };
      const existing=await inspect();
      if(existing)return ok({created:false,subscription:existing});
      try{
        const subscription=await createTwitchEventSubSubscription({...credentials,type,callback:callbackUrl,secret:app.secret,
          beforeWrite:()=>auditWrite("integration.twitch.eventsub.subscription_create_requested",{type})});
        await afterWrite();
        return ok({created:true,subscription});
      }catch(cause){
        // A definitive 409 permits one read-only inventory reconciliation,
        // never a retry of the provider POST. Recheck before any such read.
        if(!(cause instanceof Error)||cause.message!=="TWITCH_EVENTSUB_ALREADY_EXISTS")throw cause;
        await assertCurrent();
        const matched=await inspect();
        if(!matched)throw cause;
        return ok({created:false,subscription:matched});
      }
    }
    if(method==="DELETE"){
      await deleteTwitchEventSubSubscription({...credentials,subscriptionId:input!.id as string,callbackUrl,
        beforeWrite:()=>auditWrite("integration.twitch.eventsub.subscription_delete_requested",{})});
      await afterWrite();
      return ok({deleted:true});
    }
    const result=await readTwitchEventSubSubscriptions({...credentials,callbackUrl});
    await assertCurrent();
    const events=app.delivery==="enabled"&&Boolean(app.secret)
      ?await env.DB.prepare(`SELECT message_id,event_type,occurred_at,received_at,event_json
          FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND expires_at>? ORDER BY received_at DESC,message_id DESC LIMIT 50`)
        .bind(siteId,initial.broadcasterId,Date.now()).all<{message_id:string;event_type:string;occurred_at:string;received_at:string;event_json:string}>()
      :{results:[] as Array<{message_id:string;event_type:string;occurred_at:string;received_at:string;event_json:string}>};
    await assertCurrent();
    // Inventory is app-wide; another site can use the same broadcaster.
    // Return only exact callback-owned IDs and safe supported type conflicts,
    // never private subscription IDs/details from another host or product.
    const subscriptions=result.subscriptions.filter(item=>item.managedByThisSite);
    const blockedByOtherCallbackTypes=TWITCH_EVENTSUB_TYPES.filter(type=>result.subscriptions.some(item=>item.type===type&&currentType(item)&&!item.managedByThisSite)&&
      !subscriptions.some(item=>item.type===type&&currentType(item)));
    return ok({...result,subscriptions,total:subscriptions.length,totalCost:subscriptions.reduce((sum,item)=>sum+item.cost,0),
      blockedByOtherCallbackTypes,supportedTypes:[...TWITCH_EVENTSUB_TYPES],webhookConfigured:app.delivery==="enabled"&&Boolean(app.secret),
      events:(events.results??[]).map(row=>{
        let event:unknown={};try{event=JSON.parse(row.event_json);}catch{/* corrupt stored projection omitted */}
        return {id:row.message_id,type:row.event_type,occurredAt:row.occurred_at,receivedAt:row.received_at,event};
      })});
  }catch(cause){
    const code=cause instanceof Error?cause.message:"TWITCH_EVENTSUB_UNAVAILABLE";
    if(code==="INTEGRATION_CONNECTION_NOT_FOUND"||code==="TWITCH_CONNECTION_NOT_FOUND")return error("INTEGRATION_CONNECTION_NOT_FOUND",404);
    if(code==="TWITCH_EVENTSUB_INVALID_REQUEST"||code==="TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE")return error(code,400);
    if(code==="TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND")return error(code,404);
    if(["TWITCH_EVENTSUB_CALLBACK_CONFLICT","TWITCH_EVENTSUB_CONNECTION_CHANGED","TWITCH_EVENTSUB_ALREADY_EXISTS"].includes(code))return error(code,409);
    if(["TWITCH_EVENTSUB_NOT_CONFIGURED","TWITCH_EVENTSUB_LIST_INCOMPLETE","TWITCH_EVENTSUB_AUDIT_UNAVAILABLE","SITE_ACCESS_UNAVAILABLE"].includes(code))return error(code,503);
    if(code==="TWITCH_EVENTSUB_WRITE_UNCERTAIN")return error(code,502);
    if(code==="TWITCH_EVENTSUB_AUTHORIZATION_FAILED")return error(code,401);
    if(code==="TWITCH_EVENTSUB_FORBIDDEN")return error(code,403);
    if(code==="TWITCH_EVENTSUB_RATE_LIMITED")return error(code,429);
    if(code==="TWITCH_EVENTSUB_INVALID_RESPONSE")return error(code,502);
    return error(effectStarted?"TWITCH_EVENTSUB_WRITE_UNCERTAIN":"TWITCH_EVENTSUB_UNAVAILABLE",502);
  }
}
