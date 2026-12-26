import {prepareManagedNativeStreamReply} from "../../core/twitch-managed-bot-stream-runtime.ts";
import { error } from "../../core/response.ts";
import { requestHostSiteBinding } from "../../core/site-domain.ts";
import { projectTwitchEventSubNotification, verifyTwitchEventSubMessage } from "../../core/twitch-eventsub-webhook.ts";
import {normalizeTwitchEventSubCallbackUrl,normalizeTwitchEventSubType,TWITCH_EVENTSUB_VERSIONS} from "../../core/twitch-eventsub.ts";
import {deriveNativeEventSubSecret,nativeAttemptIdentity,nativeEventSubCorrelationReady,readNativeEventSubAttempt,readyNativeEventSubAttempt,observeNativeEventSubProof,markNativeEventSubTerminal,NATIVE_EVENTSUB_ATTEMPT_LEASE,type NativeEventSubAttempt} from "../../core/twitch-native-eventsub-correlation.ts";
import type { Env } from "../../types/env.ts";

const SITE_ID = /^[a-zA-Z0-9_-]{1,80}$/u;
const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
// Native events have no additional Twitch user-scope requirement, but a
// tenant's persisted grant must still be usable. Compare the exact opaque
// grant epoch at admission; a refresh/re-consent/revoke with the same row
// ID and broadcaster must not win an in-flight notification write.
type GrantEpoch={id:string;broadcaster_id:string;scopes_json:string;access_token_ciphertext:string;access_token_iv:string;refresh_token_ciphertext:string;refresh_token_iv:string;access_token_expires_at:string};
const GRANT_FIELDS=["id","broadcaster_id","scopes_json","access_token_ciphertext","access_token_iv","refresh_token_ciphertext","refresh_token_iv","access_token_expires_at"] as const;
const GRANT_COLUMNS=GRANT_FIELDS.map(k=>"c."+k).join(",");
const GRANT_EXACT=GRANT_FIELDS.map(k=>"c."+k+"=?").join(" AND ");
const GRANT_CURRENT=`c.status='connected' AND c.refresh_lock_token IS NULL
 AND julianday(c.access_token_expires_at)>julianday(?)
 AND length(c.scopes_json) BETWEEN 2 AND 32768
 AND json_type(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE 'null' END)='array'
 AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type<>'text')
 AND length(c.access_token_ciphertext) BETWEEN 1 AND 8192 AND length(c.access_token_iv) BETWEEN 1 AND 128
 AND length(c.refresh_token_ciphertext) BETWEEN 1 AND 8192 AND length(c.refresh_token_iv) BETWEEN 1 AND 128`;
const validEpoch=(r:GrantEpoch|null):r is GrantEpoch=>!!r&&/^\d{1,32}$/u.test(r.broadcaster_id)&&GRANT_FIELDS.every(k=>typeof r[k]==="string"&&r[k].length>0);


export async function twitchEventSubWebhookRoute(request: Request, env: Env, siteId: string, now = Date.now(),ctx?:Pick<ExecutionContext,"waitUntil">): Promise<Response> {
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  if (!SITE_ID.test(siteId)) return error("TWITCH_EVENTSUB_INVALID_MESSAGE", 400);
  if (env.TWITCH_EVENTSUB_DELIVERY_READY !== "enabled") return error("TWITCH_EVENTSUB_NOT_CONFIGURED", 503);
  const secret=env.TWITCH_EVENTSUB_SECRET??"",started=Date.now(),correlation=nativeEventSubCorrelationReady(env),clientId=env.TWITCH_CLIENT_ID;
  const currentTime=()=>now+Math.max(0,Date.now()-started);
  let attempt:NativeEventSubAttempt|null=null,webhookSecret=secret;
  // The unsigned type header is just a bounded lookup hint. Only the exact
  // tenant's one submitted attempt provides a key; HMAC and signed body
  // metadata are verified before any effect. No legacy-secret fallback.
  if(correlation){
    const type=normalizeTwitchEventSubType(request.headers.get("Twitch-Eventsub-Subscription-Type"));
    const host=requestHostSiteBinding(request,env),callback=normalizeTwitchEventSubCallbackUrl(request.url);
    if(!type||!host||host.siteId!==siteId||!callback)return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    try{
      attempt=await readNativeEventSubAttempt(env,siteId,type);
      if(!attempt||attempt.callbackUrl!==callback||attempt.clientId!==clientId||!["submitted","delete_pending","revoked"].includes(attempt.state))
        return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
      webhookSecret=await deriveNativeEventSubSecret(secret,attempt);
    }catch(cause){return error(cause instanceof Error&&cause.message==="TWITCH_EVENTSUB_NOT_CONFIGURED"?"TWITCH_EVENTSUB_NOT_CONFIGURED":"TWITCH_EVENTSUB_STORAGE_UNAVAILABLE",503);}
  }
  let message;
  try { message = await verifyTwitchEventSubMessage(request, webhookSecret, now); }
  catch (cause) {
    const code = cause instanceof Error ? cause.message : "TWITCH_EVENTSUB_INVALID_MESSAGE";
    if (code === "TWITCH_EVENTSUB_BODY_TOO_LARGE") return error(code, 413);
    if (code === "TWITCH_EVENTSUB_NOT_CONFIGURED") return error(code, 503);
    if (code === "TWITCH_EVENTSUB_STALE_MESSAGE") return error(code, 403);
    if (code === "TWITCH_EVENTSUB_SIGNATURE_INVALID") return error(code, 403);
    return error("TWITCH_EVENTSUB_INVALID_MESSAGE", 400);
  }
  try {
    // The signed provider callback includes the exact host; host routing
    // must still match the deployment binding and active verified domain.
    // In particular, a host reassigned/deactivated after Worker ingress
    // resolution must not admit another event into its former tenant.
    const host=requestHostSiteBinding(request,env);
    if(!host||host.siteId!==siteId)return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    const currentBinding=()=>{
      const bound=requestHostSiteBinding(request,env);
      return env.TWITCH_EVENTSUB_DELIVERY_READY==="enabled"&&env.TWITCH_EVENTSUB_SECRET===secret&&nativeEventSubCorrelationReady(env)===correlation&&(!correlation||env.TWITCH_CLIENT_ID===clientId)&&!!bound&&
        bound.siteId===siteId&&bound.hostname===host.hostname&&bound.requiresVerifiedDomain===host.requiresVerifiedDomain;
    };
    if(!currentBinding())return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    // A verified, callback-bound revocation remains advisory under 0042.
    // The existing schema has no durable subscription/epoch binding, so
    // never modify the tenant grant, receipts, or a peer's registrations.
    if(message.messageType==="revocation"&&!correlation)return new Response(null,{status:204,headers:NO_STORE});
    const hostFence = `s.status='active' AND (?=0 OR EXISTS (
      SELECT 1 FROM site_domains d WHERE d.site_id=s.id AND d.hostname=? AND d.status='verified' AND d.verified_at IS NOT NULL))`;
    const hostParams = [host.requiresVerifiedDomain?1:0,host.hostname] as const;
    const connection = await env.DB.prepare(`SELECT ${GRANT_COLUMNS} FROM site_twitch_connections c
      JOIN sites s ON s.id=c.site_id WHERE c.site_id=? AND ${GRANT_CURRENT} AND ${hostFence} LIMIT 1`)
      .bind(siteId,new Date(currentTime()).toISOString(),...hostParams).first<GrantEpoch>();
    if(!validEpoch(connection))return error("TWITCH_EVENTSUB_CONNECTION_NOT_FOUND",404);
    const epochValues=GRANT_FIELDS.map(k=>connection[k]);
    const exactGrant=`${GRANT_EXACT} AND ${GRANT_CURRENT} AND ${hostFence}`;
    const grantValues=()=>[...epochValues,new Date(currentTime()).toISOString(),...hostParams];
    if(!currentBinding())return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    const envelope = message.body.subscription as Record<string, unknown>;
    const condition = envelope.condition && typeof envelope.condition === "object" && !Array.isArray(envelope.condition)
      ? envelope.condition as Record<string, unknown> : null;
    if (!condition || condition.broadcaster_user_id !== connection.broadcaster_id) return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH", 403);
    const subscriptionId=String(envelope.id);
    if(attempt&&(attempt.connectionId!==connection.id||attempt.broadcasterId!==connection.broadcaster_id||message.subscriptionType!==attempt.eventType||
      envelope.version!==TWITCH_EVENTSUB_VERSIONS[attempt.eventType]||Date.parse(message.sentAt)<attempt.submittedAtMs))
      return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    const correlationFence=()=>({sql:`EXISTS(SELECT 1 FROM site_twitch_connections c JOIN sites s ON s.id=c.site_id WHERE c.site_id=? AND ${exactGrant})`,
      values:[siteId,...grantValues()]});
    if(message.messageType==="revocation"){
      if(!attempt||!currentBinding()||!await markNativeEventSubTerminal(env,attempt,"revoked",subscriptionId,correlationFence()))
        return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
      return new Response(null,{status:204,headers:NO_STORE});
    }
    if (message.messageType === "webhook_callback_verification") {
      const challenge = message.body.challenge;
      if (typeof challenge !== "string" || challenge.length < 1 || challenge.length > 2048 || /[\r\n\u0000]/u.test(challenge)) return error("TWITCH_EVENTSUB_INVALID_MESSAGE", 400);
      // Recheck the exact grant and persisted host before returning proof;
      // a challenge must not certify a connection superseded during HMAC.
      if(attempt){
        if(!currentBinding()||currentTime()>=attempt.submittedAtMs+NATIVE_EVENTSUB_ATTEMPT_LEASE||
          !await observeNativeEventSubProof(env,attempt,"challenge",subscriptionId,message.messageId,correlationFence())||!currentBinding())
          return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
      }else{
        const current=await env.DB.prepare(`SELECT 1 AS accepted FROM site_twitch_connections c
          JOIN sites s ON s.id=c.site_id WHERE c.site_id=? AND ${exactGrant} LIMIT 1`)
          .bind(siteId,...grantValues()).first<{accepted:number}>();
        if(current?.accepted!==1||!currentBinding())return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
      }
      return new Response(challenge, { status: 200, headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8", "Content-Length": String(new TextEncoder().encode(challenge).byteLength) } });
    }
    const projection = projectTwitchEventSubNotification(message, connection.broadcaster_id);
    // The local broadcaster may be replaced during HMAC/SQL admission. Make
    // exact current ownership part of the insertion predicate, rather than a
    // separate precheck. Suppress only the unique message-ID collision, not
    // other invalid constraints/errors a generic INSERT OR IGNORE can hide.
    const eventJson=JSON.stringify(projection.event);
    if(attempt&&(!readyNativeEventSubAttempt(attempt)||attempt.createSubscriptionId!==subscriptionId))
      return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    const identity=attempt?nativeAttemptIdentity(attempt,"a."):null;
    const registrySql=identity?` AND EXISTS(SELECT 1 FROM twitch_native_eventsub_attempts a WHERE ${identity.sql}
      AND a.state='submitted' AND a.create_subscription_id=? AND a.challenge_subscription_id=? AND a.challenge_delivery_id IS NOT NULL)`:"";
    const provenance=attempt?[attempt.attemptId,attempt.connectionId,subscriptionId]:[];
    const registryValues=identity?[...identity.values,subscriptionId,subscriptionId]:[];
    if(!currentBinding())return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    const insert = await env.DB.prepare(`INSERT INTO twitch_eventsub_events
      (site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json${attempt?",correlation_attempt_id,correlation_connection_id,correlation_subscription_id":""})
      SELECT ?,?,?,?,?,?,?,?${attempt?",?, ?,?":""} WHERE EXISTS(SELECT 1 FROM site_twitch_connections c JOIN sites s ON s.id=c.site_id
        WHERE c.site_id=? AND ${exactGrant})${registrySql}
      ON CONFLICT(site_id,message_id) DO NOTHING`)
      .bind(siteId, message.messageId, projection.eventType, projection.broadcasterId, projection.occurredAt,
        new Date(now).toISOString(), now + 30 * 24 * 60 * 60 * 1000, eventJson,...provenance,
        siteId,...grantValues(),...registryValues).run();
    const changes = insert.meta?.changes;
    if (changes === 1) {
      // Only a freshly inserted, attempt-HMAC-verified native receipt may
      // start a managed flow. Do not retry on a replay or legacy global secret.
      if(attempt&&ctx){const dispatch=await prepareManagedNativeStreamReply(env,attempt,message.messageId,projection,currentTime());if(dispatch)ctx.waitUntil(dispatch());}
      return new Response(null, { status: 204, headers: NO_STORE });
    }
    if (changes === 0) {
      const existing = await env.DB.prepare(`SELECT 1 AS accepted FROM twitch_eventsub_events e
        JOIN site_twitch_connections c ON c.site_id=e.site_id AND c.broadcaster_id=e.broadcaster_id
        JOIN sites s ON s.id=c.site_id
        WHERE e.site_id=? AND e.message_id=? AND e.event_type=? AND e.broadcaster_id=? AND e.occurred_at=? AND e.event_json=?
          AND ${exactGrant}${attempt?" AND e.correlation_attempt_id=? AND e.correlation_connection_id=? AND e.correlation_subscription_id=?":""}${registrySql} LIMIT 1`)
        .bind(siteId, message.messageId, projection.eventType, projection.broadcasterId, projection.occurredAt,eventJson,
          ...grantValues(),...provenance,...registryValues).first<{ accepted: number }>();
      if (existing?.accepted === 1&&currentBinding()) return new Response(null, { status: 204, headers: NO_STORE });
      return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH", 403);
    }
    return error("TWITCH_EVENTSUB_STORAGE_UNAVAILABLE", 503);
  } catch (cause) {
    const code = cause instanceof Error ? cause.message : "";
    if (code === "TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE" || code === "TWITCH_EVENTSUB_INVALID_MESSAGE") return error(code, 400);
    if (code === "TWITCH_EVENTSUB_BROADCASTER_MISMATCH") return error(code, 403);
    return error("TWITCH_EVENTSUB_STORAGE_UNAVAILABLE", 503);
  }
}

export async function purgeExpiredTwitchEventSubEvents(env: Env, now = Date.now()): Promise<number> {
  const result = await env.DB.prepare("DELETE FROM twitch_eventsub_events WHERE expires_at <= ?").bind(now).run();
  return Number(result.meta?.changes ?? 0);
}
