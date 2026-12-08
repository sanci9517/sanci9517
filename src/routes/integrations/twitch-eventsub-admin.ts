import { auditStatement } from "../../core/audit.ts";
import { error, ok } from "../../core/response.ts";
import { DEFAULT_SITE_ID } from "../../core/site-context.ts";
import { twitchTenantManagementReadAllowed } from "../../core/tenant-admin-boundary.ts";
import { requestHostSiteBinding } from "../../core/site-domain.ts";
import { managedLifecycleActor, managedLifecycleActorFence } from "../../core/twitch-managed-bot-admin-authorization.ts";
import { createTwitchEventSubSubscription, deleteTwitchEventSubSubscription, normalizeTwitchEventSubType, normalizeTwitchEventSubCallbackUrl,
  readTwitchEventSubSubscriptions, readOwnedTwitchEventSubSubscription, readExactTwitchEventSubSubscription, parseTwitchEventSubTimestamp, TWITCH_EVENTSUB_CALLBACK_PATH, TWITCH_EVENTSUB_LIVE_STATUSES, TWITCH_EVENTSUB_TYPES, TWITCH_EVENTSUB_VERSIONS,
  type TwitchEventSubSubscription } from "../../core/twitch-eventsub.ts";
import {nativeEventSubCorrelationReady,deriveNativeEventSubSecret,markNativeEventSubTerminal,observeNativeEventSubProof,readNativeEventSubAttempt,readyNativeEventSubAttempt,reserveNativeEventSubAttempt,type NativeEventSubAttempt,type SqlFence} from "../../core/twitch-native-eventsub-correlation.ts";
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
  let recoverySubscriptionId:string|undefined;
  let reconcileDeletion=false;
  const secondary=siteId!==DEFAULT_SITE_ID,secondaryRead=secondary&&method==="GET";
  // This increment opens only Worker-dispatched GET status for secondary
  // tenants. The separate Worker method allowlist still blocks mutation.
  if(secondaryRead&&(!twitchTenantManagementReadAllowed(env,siteId)||url.search||url.protocol!=="https:"||url.pathname!=="/api/integrations/twitch/eventsub"))
    return error("SITE_FEATURE_UNAVAILABLE",403);
  if(method!=="GET"){
    if(request.headers.get("Origin")!==url.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return error("CSRF_ORIGIN_INVALID",403);
    if(secondary&&(url.search||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??"")))return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
    const parsed=await readJson(request);
    if(!parsed.ok)return error(parsed.status===413?"REQUEST_TOO_LARGE":"INVALID_JSON",parsed.status);
    input=parsed.value&&typeof parsed.value==="object"&&!Array.isArray(parsed.value)?parsed.value as Record<string,unknown>:null;
    if(input?.confirmed!==true)return error("TWITCH_EVENTSUB_CONFIRMATION_REQUIRED",400);
    const recovery=method==="POST"&&(Object.hasOwn(input,"recoverCorrelation")||Object.hasOwn(input,"reconcileDeletion")||Object.hasOwn(input,"expectedSubscriptionId"));
    const allowed=["confirmed","expectedBroadcasterId",method==="POST"?"type":"id",...(recovery?["recoverCorrelation","reconcileDeletion","expectedSubscriptionId"]:[])];
    if(!Object.keys(input).every(key=>allowed.includes(key)))return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
    if(recovery){
      // A separate explicit first-site recovery action. It never falls
      // through to the ordinary create path, even if its evidence is stale.
      if(secondary)return error("SITE_FEATURE_UNAVAILABLE",403);
      reconcileDeletion=input.reconcileDeletion===true;
      const validRecovery=reconcileDeletion?!Object.hasOwn(input,"recoverCorrelation"):input.recoverCorrelation===true&&!Object.hasOwn(input,"reconcileDeletion");
      if(!validRecovery||typeof input.expectedSubscriptionId!=="string"||!/^[A-Za-z0-9-]{1,80}$/u.test(input.expectedSubscriptionId)||
        url.protocol!=="https:"||url.pathname!=="/api/integrations/twitch/eventsub"||url.search||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))
        return error("TWITCH_EVENTSUB_INVALID_REQUEST",400);
      recoverySubscriptionId=input.expectedSubscriptionId;
    }
    if(secondary||recovery||Object.hasOwn(input,"expectedBroadcasterId")){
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
      secret:env.TWITCH_EVENTSUB_SECRET,delivery:env.TWITCH_EVENTSUB_DELIVERY_READY,correlation:nativeEventSubCorrelationReady(env)});
    const actorFence=(now:number)=>membership?managedLifecycleActorFence(siteId,actor,now):{
      sql:`EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin'
        JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)`,
      values:[siteId,actor.sessionHash,actor.userId,new Date(now).toISOString()]
    };
    const readEpoch=async():Promise<Epoch>=>{
      const currentHost=requestHostSiteBinding(request,env);
      if(!currentHost||currentHost.hostname!==host.hostname||currentHost.siteId!==siteId||
          currentHost.requiresVerifiedDomain!==host.requiresVerifiedDomain||
          env.TWITCH_CLIENT_ID!==app.TWITCH_CLIENT_ID||env.TWITCH_CLIENT_SECRET!==app.TWITCH_CLIENT_SECRET||
          env.TWITCH_EVENTSUB_SECRET!==app.secret||env.TWITCH_EVENTSUB_DELIVERY_READY!==app.delivery||nativeEventSubCorrelationReady(env)!==app.correlation||
          (env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled")!==membership||
          (secondaryRead&&!twitchTenantManagementReadAllowed(env,siteId)))throw changed();
      const now=Date.now(),expiresAfter=new Date(now).toISOString();
      const grant=actorFence(now);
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
          env.TWITCH_EVENTSUB_SECRET!==app.secret||env.TWITCH_EVENTSUB_DELIVERY_READY!==app.delivery||nativeEventSubCorrelationReady(env)!==app.correlation||
          (secondaryRead&&!twitchTenantManagementReadAllowed(env,siteId)))throw changed();
    };
    // Every correlation mutation uses one SQL predicate with the initiating
    // actor and exact observed grant, not merely a pre-write session check.
    const correlationFence=():SqlFence=>{
      const now=Date.now(),grant=actorFence(now);
      return {sql:`(${grant.sql}) AND EXISTS(SELECT 1 FROM site_twitch_connections c JOIN sites s ON s.id=c.site_id
        WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND c.status='connected' AND c.refresh_lock_token IS NULL
          AND c.scopes_json=? AND c.access_token_ciphertext=? AND c.access_token_iv=? AND c.refresh_token_ciphertext=? AND c.refresh_token_iv=?
          AND c.access_token_expires_at=? AND julianday(c.access_token_expires_at)>julianday(?) AND s.status='active'
          AND (?=0 OR EXISTS(SELECT 1 FROM site_domains d WHERE d.hostname=? AND d.site_id=s.id AND d.status='verified' AND d.verified_at IS NOT NULL)))`,
        values:[...grant.values,siteId,initial.id,initial.broadcasterId,initial.scopesJson,initial.accessCiphertext,initial.accessIv,initial.refreshCiphertext,initial.refreshIv,initial.expiresAt,new Date(now).toISOString(),host.requiresVerifiedDomain?1:0,host.hostname]};
    };
    const belongsToCurrentGrant=(attempt:NativeEventSubAttempt):boolean=>
      attempt.siteId===siteId&&attempt.connectionId===initial.id&&attempt.broadcasterId===initial.broadcasterId&&
      attempt.callbackUrl===callbackUrl&&attempt.clientId===app.TWITCH_CLIENT_ID;
    const exactProofFence=(attempt:NativeEventSubAttempt,id:string,state:NativeEventSubAttempt["state"]):SqlFence=>{
      const fence=correlationFence();
      return {sql:fence.sql+" AND state=? AND create_subscription_id=? AND challenge_subscription_id=? AND challenge_delivery_id=?",
        values:[...fence.values,state,id,id,attempt.challengeDeliveryId]};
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
      if(recoverySubscriptionId!==undefined){
        if(!app.correlation)return error("TWITCH_EVENTSUB_NOT_CONFIGURED",503);
        const attempt=await readNativeEventSubAttempt(env,siteId,type);
        await assertCurrent();
        if(!attempt||!belongsToCurrentGrant(attempt))throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
        if(reconcileDeletion){
          // An unresolved DELETE can only be closed from the exact current
          // signed/create ID in delete_pending. Provider GET must prove
          // absence; an existing or inaccessible row never licenses a retry.
          if(attempt.state!=="delete_pending"||attempt.createSubscriptionId!==recoverySubscriptionId||
            attempt.challengeSubscriptionId!==recoverySubscriptionId||!attempt.challengeDeliveryId)
            throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
          await deriveNativeEventSubSecret(app.secret,attempt);
          const stillPresent=await readExactTwitchEventSubSubscription({...credentials,subscriptionId:recoverySubscriptionId,callbackUrl});
          await assertCurrent();
          if(stillPresent!==null)throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
          await auditWrite("integration.twitch.eventsub.subscription_delete_reconciliation_requested",{type});
          if(!await markNativeEventSubTerminal(env,attempt,"deleted",recoverySubscriptionId,exactProofFence(attempt,recoverySubscriptionId,"delete_pending")))
            throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
          await afterWrite();
          return ok({reconciled:true,subscriptionId:recoverySubscriptionId,providerWrite:false});
        }
        // A provider listing alone, even an exact one, cannot attest a
        // legacy subscription. Only our already stored, separately signed
        // challenge for this current epoch can identify the recoverable ID.
        if(attempt.state!=="submitted"||attempt.challengeSubscriptionId!==recoverySubscriptionId||!attempt.challengeDeliveryId||
          attempt.createSubscriptionId!==null)
          throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
        // Validate that the staged key can still be derived. Never recover
        // with a malformed root secret or fall back to a legacy key.
        await deriveNativeEventSubSecret(app.secret,attempt);
        const subscription=await readOwnedTwitchEventSubSubscription({...credentials,subscriptionId:recoverySubscriptionId,callbackUrl});
        await assertCurrent();
        if(subscription.type!==type||subscription.version!==TWITCH_EVENTSUB_VERSIONS[type]||subscription.status!=="enabled"||!currentType(subscription))
          throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
        // No provider POST/DELETE is needed; the only mutation is a local,
        // auditable proof completion. Freeze the exact challenge in the same
        // statement as the current initiating session/grant/host.
        await auditWrite("integration.twitch.eventsub.subscription_recovery_requested",{type});
        const fence=correlationFence();
        if(!await observeNativeEventSubProof(env,attempt,"create",recoverySubscriptionId,null,{
          sql:fence.sql+" AND challenge_subscription_id=? AND challenge_delivery_id=? AND create_subscription_id IS NULL",
          values:[...fence.values,recoverySubscriptionId,attempt.challengeDeliveryId]
        }))throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
        await afterWrite();
        return ok({recovered:true,subscription,providerWrite:false});
      }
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
      const attempt:NativeEventSubAttempt|null=app.correlation?{siteId,eventType:type,attemptId:crypto.randomUUID(),connectionId:initial.id,broadcasterId:initial.broadcasterId,
        callbackUrl,clientId:app.TWITCH_CLIENT_ID??"",submittedAtMs:Date.now(),state:"submitted",createSubscriptionId:null,challengeSubscriptionId:null,challengeDeliveryId:null}:null;
      const webhookSecret=attempt?await deriveNativeEventSubSecret(app.secret,attempt):app.secret;
      try{
        const subscription=await createTwitchEventSubSubscription({...credentials,type,callback:callbackUrl,secret:webhookSecret,
          beforeWrite:async()=>{
            await auditWrite("integration.twitch.eventsub.subscription_create_requested",{type});
            if(attempt){
              // Never adopt IDs from inventory or dispatch another POST after
              // an unresolved attempt in the same grant generation.
              if(!await reserveNativeEventSubAttempt(env,attempt,correlationFence()))throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
              await assertCurrent();
            }
          }});
        await afterWrite();
        if(attempt){
          if(!await observeNativeEventSubProof(env,attempt,"create",subscription.id,null,correlationFence()))throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
          await afterWrite();
        }
        return ok({created:true,subscription});
      }catch(cause){
        // A definitive 409 permits one read-only inventory reconciliation,
        // never a retry of the provider POST. Recheck before any such read.
        if(app.correlation||!(cause instanceof Error)||cause.message!=="TWITCH_EVENTSUB_ALREADY_EXISTS")throw cause;
        await assertCurrent();
        const matched=await inspect();
        if(!matched)throw cause;
        return ok({created:false,subscription:matched});
      }
    }
    if(method==="DELETE"){
      let deleting:NativeEventSubAttempt|null=null;
      if(app.correlation&&(app.delivery!=="enabled"||!app.secret))return error("TWITCH_EVENTSUB_NOT_CONFIGURED",503);
      const id=input!.id as string;
      await deleteTwitchEventSubSubscription({...credentials,subscriptionId:id,callbackUrl,
        beforeWrite:async target=>{
          await auditWrite("integration.twitch.eventsub.subscription_delete_requested",{});
          if(app.correlation){
            const type=normalizeTwitchEventSubType(target.type)!;
            const candidate=await readNativeEventSubAttempt(env,siteId,type);
            // The staged correlated path deliberately does not adopt
            // legacy or stale-epoch inventory, nor replay a pending DELETE.
            if(!readyNativeEventSubAttempt(candidate)||!belongsToCurrentGrant(candidate)||
              candidate.createSubscriptionId!==id||target.version!==TWITCH_EVENTSUB_VERSIONS[type]||
              !await markNativeEventSubTerminal(env,candidate,"delete_pending",id,exactProofFence(candidate,id,"submitted")))
              throw new Error("TWITCH_EVENTSUB_CORRELATION_BLOCKED");
            deleting=candidate;
            await assertCurrent();
          }
        }});
      await afterWrite();
      if(deleting){
        if(!await markNativeEventSubTerminal(env,deleting,"deleted",id,correlationFence()))throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
        await afterWrite();
      }
      return ok({deleted:true});
    }
    const result=await readTwitchEventSubSubscriptions({...credentials,callbackUrl});
    await assertCurrent();
    const events=app.delivery==="enabled"&&Boolean(app.secret)
      ?await env.DB.prepare(app.correlation?`WITH recent AS MATERIALIZED(SELECT * FROM twitch_eventsub_events WHERE site_id=? ORDER BY received_at DESC,message_id DESC LIMIT 101)
          SELECT e.message_id,e.event_type,e.occurred_at,e.received_at,e.event_json FROM recent e JOIN twitch_native_eventsub_attempts a ON
            a.site_id=e.site_id AND a.event_type=e.event_type AND a.attempt_id=e.correlation_attempt_id AND a.connection_id=e.correlation_connection_id
            AND a.create_subscription_id=e.correlation_subscription_id AND a.challenge_subscription_id=e.correlation_subscription_id
          WHERE e.broadcaster_id=? AND e.expires_at>? AND a.connection_id=? AND a.broadcaster_id=e.broadcaster_id AND a.callback_url=? AND a.client_id=? AND a.state='submitted'
          ORDER BY e.received_at DESC,e.message_id DESC LIMIT 50`:`WITH recent AS MATERIALIZED(SELECT message_id,event_type,occurred_at,received_at,event_json,broadcaster_id,expires_at
          FROM twitch_eventsub_events WHERE site_id=? ORDER BY received_at DESC,message_id DESC LIMIT 101)
          SELECT message_id,event_type,occurred_at,received_at,event_json FROM recent WHERE broadcaster_id=? AND expires_at>?
          ORDER BY received_at DESC,message_id DESC LIMIT 50`)
        .bind(siteId,initial.broadcasterId,Date.now(),...(app.correlation?[initial.id,callbackUrl,app.TWITCH_CLIENT_ID]:[])).all<{message_id:string;event_type:string;occurred_at:string;received_at:string;event_json:string}>()
      :{results:[] as Array<{message_id:string;event_type:string;occurred_at:string;received_at:string;event_json:string}>};
    await assertCurrent();
    // Inventory is app-wide; another site can use the same broadcaster.
    // Return only exact callback-owned IDs and safe supported type conflicts,
    // never private subscription IDs/details from another host or product.
    const subscriptions=result.subscriptions.filter(item=>item.managedByThisSite);
    const blockedByOtherCallbackTypes=TWITCH_EVENTSUB_TYPES.filter(type=>result.subscriptions.some(item=>item.type===type&&currentType(item)&&!item.managedByThisSite)&&
      !subscriptions.some(item=>item.type===type&&currentType(item)));
    // Per-type first-site action projection is advisory. Only the exact
    // current D1 provenance can suggest a recovery or delete, never an
    // arbitrary provider ID or a peer's attempt. Re-fence all actor/grant
    // disclosure after the bounded reads; mutations always recheck in SQL.
    const correlationActions=app.correlation&&!secondary&&app.delivery==="enabled"&&app.secret?await Promise.all(TWITCH_EVENTSUB_TYPES.map(async type=>{
      const attempt=await readNativeEventSubAttempt(env,siteId,type);
      const candidates=result.subscriptions.filter(item=>item.type===type&&currentType(item));
      if(!attempt)return {type,action:candidates.length?"blocked":"create"};
      if(!belongsToCurrentGrant(attempt)){
        // A different connection can reserve a new attempt only after
        // a known (not uncertain) prior registration and empty inventory.
        const newGrant=attempt.connectionId!==initial.id&&
          (["revoked","deleted"].includes(attempt.state)||readyNativeEventSubAttempt(attempt));
        return {type,action:newGrant&&!candidates.length?"create":"blocked"};
      }
      const id=attempt.challengeSubscriptionId;
      if(id&&attempt.challengeDeliveryId){
        if(attempt.state==="submitted"&&attempt.createSubscriptionId===null)return {type,action:"recover_create",subscriptionId:id};
        if(attempt.createSubscriptionId===id){
          if(attempt.state==="delete_pending")return {type,action:"reconcile_delete",subscriptionId:id};
          if(attempt.state==="submitted"&&candidates.length===1&&candidates[0].managedByThisSite&&candidates[0].id===id)
            return {type,action:"delete",subscriptionId:id};
        }
      }
      return {type,action:"blocked"};
    })):undefined;
    await assertCurrent();
    return ok({...result,subscriptions,total:subscriptions.length,totalCost:subscriptions.reduce((sum,item)=>sum+item.cost,0),
      ...(correlationActions?{correlationActions}:{}),
      blockedByOtherCallbackTypes,supportedTypes:[...TWITCH_EVENTSUB_TYPES],webhookConfigured:app.delivery==="enabled"&&Boolean(app.secret),
      // Legacy 0042 history carries no subscription proof. Staged 0074 history
      // is filtered to the exact current stored attempt, not live provider readiness.
      historyScope:app.correlation?"stored_correlated_current_grant_receipts":"stored_site_channel_receipts",historyLimit:50,historyCorrelated:app.correlation,
      events:(events.results??[]).flatMap(row=>{
        const type=normalizeTwitchEventSubType(row.event_type),occurred=parseTwitchEventSubTimestamp(row.occurred_at),received=parseTwitchEventSubTimestamp(row.received_at);
        if(!type||occurred===null||received===null||typeof row.message_id!=="string"||!/^[\x21-\x2b\x2d-\x7e]{1,128}$/u.test(row.message_id))return [];
        if(typeof row.event_json!=="string"||row.event_json.length>4096)return [];
        let raw:unknown;try{raw=JSON.parse(row.event_json);}catch{return [];}
        if(!raw||typeof raw!=="object"||Array.isArray(raw))return [];
        const r=raw as Record<string,unknown>,event:Record<string,string|boolean|string[]>={};
        if(r.broadcasterId!==undefined&&r.broadcasterId!==initial.broadcasterId)return [];
        const common=["broadcasterLogin","broadcasterName"];
        const keys=type==="stream.online"?[...common,"streamId","streamType","startedAt"]:type==="channel.update"?[...common,"title","language","category_id","category_name"]:common;
        for(const key of keys){
          const value=r[key];
          if(typeof value!=="string"||value.length>300||/[\x00-\x1f\x7f]/u.test(value))continue;
          if(key==="broadcasterLogin"&&!/^[A-Za-z0-9_]{0,25}$/u.test(value)||key==="broadcasterName"&&value.length>50||
            key==="streamId"&&!/^[A-Za-z0-9_-]{1,128}$/u.test(value)||
            key==="streamType"&&!["live","playlist","watch_party","premiere","rerun"].includes(value)||
            key==="startedAt"&&parseTwitchEventSubTimestamp(value)===null)continue;
          event[key]=value;
        }
        if(type==="channel.update"&&typeof r.is_branded_content==="boolean")event.is_branded_content=r.is_branded_content;
        if(type==="channel.update"&&Array.isArray(r.content_classification_labels)&&r.content_classification_labels.length<=16&&r.content_classification_labels.every(x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/u.test(x)))event.content_classification_labels=r.content_classification_labels;
        event.broadcasterId=initial.broadcasterId;
        return [{id:row.message_id,type,occurredAt:new Date(occurred).toISOString(),receivedAt:new Date(received).toISOString(),event}];
      })});
  }catch(cause){
    const code=cause instanceof Error?cause.message:"TWITCH_EVENTSUB_UNAVAILABLE";
    if(code==="INTEGRATION_CONNECTION_NOT_FOUND"||code==="TWITCH_CONNECTION_NOT_FOUND")return error("INTEGRATION_CONNECTION_NOT_FOUND",404);
    if(code==="TWITCH_EVENTSUB_INVALID_REQUEST"||code==="TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE")return error(code,400);
    if(code==="TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND")return error(code,404);
    if(["TWITCH_EVENTSUB_CALLBACK_CONFLICT","TWITCH_EVENTSUB_CONNECTION_CHANGED","TWITCH_EVENTSUB_ALREADY_EXISTS","TWITCH_EVENTSUB_CORRELATION_BLOCKED"].includes(code))return error(code,409);
    if(["TWITCH_EVENTSUB_NOT_CONFIGURED","TWITCH_EVENTSUB_LIST_INCOMPLETE","TWITCH_EVENTSUB_AUDIT_UNAVAILABLE","SITE_ACCESS_UNAVAILABLE"].includes(code))return error(code,503);
    if(code==="TWITCH_EVENTSUB_WRITE_UNCERTAIN")return error(code,502);
    if(code==="TWITCH_EVENTSUB_AUTHORIZATION_FAILED")return error(code,401);
    if(code==="TWITCH_EVENTSUB_FORBIDDEN")return error(code,403);
    if(code==="TWITCH_EVENTSUB_RATE_LIMITED")return error(code,429);
    if(code==="TWITCH_EVENTSUB_INVALID_RESPONSE")return error(code,502);
    return error(effectStarted?"TWITCH_EVENTSUB_WRITE_UNCERTAIN":"TWITCH_EVENTSUB_UNAVAILABLE",502);
  }
}
