import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {getOwnedTwitchConnection} from "../../core/twitch-site-ownership";
import {ok,error,json} from "../../core/response";
import {compileDraft,emptyDraft,readWorkspace,saveDraft,simulateDraft,syntheticIdentity} from "../../core/chatbot-workspace";
import {createTwitchBotAuthorizationUrl,ensureValidTwitchBotConnection,createTwitchBotChatSubscription,readTwitchBotChatSubscription,deleteTwitchBotChatSubscription,revokeTwitchBotConnection,TWITCH_BOT_OAUTH_CALLBACK_PATH,TWITCH_BOT_EVENTSUB_CALLBACK_PATH} from "../../core/twitch-chatbot-oauth";
import {broadcasterGrant,readSubscription} from "../../core/chatbot-runtime";
import {createChatbotOverlayToken,createChatbotOverlayEvent} from "../../core/chatbot-overlay";
import {chatbotTimerStateStatements} from "../../core/chatbot-timer-runtime";
import {readChatbotPoints,readChatbotPointsHistory,readChatbotPointsLeaderboard,adjustChatbotPoints} from "../../core/chatbot-loyalty";
import type {Env} from "../../types/env";
export async function readChatbotBody(request:Request):Promise<Record<string,unknown>|null>{
 if(request.headers.get("origin")!==new URL(request.url).origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!request.body)return null;
 const reader=request.body.getReader(),decoder=new TextDecoder();let size=0,body="";
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();return null;}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();const parsed=JSON.parse(body);return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed:null;}catch{return null;}
}
export async function adminChatbotRoute(request:Request,env:Env,siteId:string,action:string):Promise<Response>{
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return user;
 try{
  const row=await readWorkspace(env,siteId);
  if(action==="status"&&request.method==="GET"){
   const broadcaster=await getOwnedTwitchConnection(env,siteId,user.id);
   const bot=await env.DB.prepare("SELECT bot_user_id,bot_login,channel_id,status,last_validated_at FROM bot_connections WHERE site_id=?").bind(siteId).first();
   const subscription=await env.DB.prepare("SELECT status,updated_at FROM chatbot_subscriptions WHERE site_id=?").bind(siteId).first();
   const connectionAvailable=Boolean(env.TWITCH_CLIENT_ID&&env.TWITCH_CLIENT_SECRET&&env.TWITCH_TOKEN_ENCRYPTION_KEY&&(env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET));
   const overlay=await env.DB.prepare("SELECT enabled,expires_at_ms,revoked_at_ms FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main'").bind(siteId).first();
   const timerStates=await env.DB.prepare("SELECT timer_id,revision,next_due_at,last_processed_at,last_success_at,priority FROM chatbot_timer_state WHERE site_id=? ORDER BY timer_id").bind(siteId).all();
   const metrics=await env.DB.prepare("SELECT status,count(*) AS count FROM chatbot_outbox WHERE site_id=? AND created_at>=? GROUP BY status").bind(siteId,Date.now()-86400000).all();
   return ok({overlay,timerStates:timerStates.results,metrics:metrics.results,connectionAvailable,activationAvailable:Boolean(connectionAvailable&&bot&&subscription?.status==="enabled"&&row?.draft_revision),oauthRedirect:new URL(TWITCH_BOT_OAUTH_CALLBACK_PATH,request.url).toString(),draftRevision:row?.draft_revision??0,activeRevision:row?.active_revision??null,paused:row?.paused!==0,draft:row?JSON.parse(row.draft_json):emptyDraft,broadcaster:broadcaster?{id:broadcaster.broadcasterId,login:broadcaster.broadcasterLogin,status:broadcaster.status}:null,bot,subscription,capabilities:{commands:"live-after-activation",timers:"live-text",moderation:"dry-run",flows:"chat-command-text-overlay",loyalty:"virtual-ledger",overlay:"read-only"}});
  }
  if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
  const body=await readChatbotBody(request);if(!body)return error("INVALID_ORIGIN_OR_JSON",400);
  if(action==="pause"){
   await env.DB.batch([env.DB.prepare("UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=?").bind(Date.now(),siteId),env.DB.prepare("UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE site_id=? AND status='active'").bind(siteId)]);return ok({paused:true});
  }
  if(action==="points-read"||action==="points-adjust"||action==="points-leaderboard"){
   if(action==="points-leaderboard")return ok({entries:await readChatbotPointsLeaderboard(env.DB,{siteId,platform:"twitch"},50),pointsKind:"sanci_virtual"});
   if(typeof body.userId!=="string"||!/^\d{1,32}$/.test(body.userId))return error("INVALID_USER_ID",400);
   const account={siteId,platform:"twitch" as const,userId:body.userId};
   if(action==="points-read")return ok({balance:await readChatbotPoints(env.DB,account),history:await readChatbotPointsHistory(env.DB,account,{limit:30}),pointsKind:"sanci_virtual"});
   if(body.confirm!==true||typeof body.delta!=="number"||typeof body.reason!=="string"||typeof body.sourceId!=="string")return error("INVALID_ADJUSTMENT",400);
   const result=await adjustChatbotPoints(env.DB,account,{sourceId:body.sourceId,delta:body.delta,actorId:user.id,reason:body.reason,nowMs:Date.now()});
   return result.status==="blocked"?error(result.reason,409):ok(result);
  }
  if(action==="overlay-create"){
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   const grant=await createChatbotOverlayToken();
   // Only one overlay per site; rotate immediately and return the new token once.
   await env.DB.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?) ON CONFLICT(site_id,overlay_id) DO UPDATE SET token_hash=excluded.token_hash,enabled=1,expires_at_ms=excluded.expires_at_ms,revoked_at_ms=NULL,rate_window_start_ms=0,rate_count=0").bind(siteId,grant.tokenHash,grant.expiresAtMs).run();
   return ok({url:new URL("/overlay/chatbot#"+grant.token,request.url).toString(),expiresAtMs:grant.expiresAtMs});
  }
  if(action==="overlay-revoke"){
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   await env.DB.prepare("UPDATE chatbot_overlay_tokens SET enabled=0,revoked_at_ms=? WHERE site_id=? AND overlay_id='main'").bind(Date.now(),siteId).run();
   return ok({revoked:true});
  }
  if(action==="overlay-test"){
   const event=createChatbotOverlayEvent("custom");
   if(!event)return error("OVERLAY_UNAVAILABLE",503);
   const result=await env.DB.prepare("INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms) SELECT ?,'main',?,?,?,? WHERE EXISTS(SELECT 1 FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main' AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?) AND (SELECT count(*) FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND occurred_at_ms>?)<10").bind(siteId,event.id,event.kind,event.occurredAtMs,event.expiresAtMs,siteId,event.occurredAtMs,siteId,event.occurredAtMs-60000).run();
   return result.meta.changes===1?ok({test:true}):error("OVERLAY_DISABLED_OR_RATE_LIMIT",409);
  }
  if(action==="connect"){
   const owner=await getOwnedTwitchConnection(env,siteId,user.id);
   if(!owner||owner.status!=="connected"||await readSubscription(env,siteId))return error("CHATBOT_CONNECTION_NOT_READY",409);
   const authorizationUrl=await createTwitchBotAuthorizationUrl({env,siteId,userId:user.id,redirectUri:new URL(TWITCH_BOT_OAUTH_CALLBACK_PATH,request.url).toString()});
   return ok({authorizationUrl});
  }
  if(action==="subscribe"){
   const bot=await ensureValidTwitchBotConnection(env,siteId);
   const owner=await getOwnedTwitchConnection(env,siteId,user.id);
   const secret=env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET;
   if(!owner||owner.status!=="connected"||owner.broadcasterId!==bot.channelId||!secret)return error("CHATBOT_CONNECTION_NOT_READY",409);
   await broadcasterGrant(env,siteId,bot.channelId,bot.botUserId);
   const callback=new URL(TWITCH_BOT_EVENTSUB_CALLBACK_PATH,request.url).toString();
   const existing=await readSubscription(env,siteId);
   if(existing)return error("CHATBOT_SUBSCRIPTION_EXISTS",409,"Ellenőrizd vagy válaszd le a meglévő EventSub kapcsolatot.");
   const inserted=await env.DB.prepare("INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES(?,?,?,?,'registering',?) ON CONFLICT DO NOTHING").bind(siteId,bot.channelId,bot.botUserId,callback,Date.now()).run();
   if(inserted.meta.changes!==1)return error("CHATBOT_SUBSCRIPTION_EXISTS",409);
   const sub=await createTwitchBotChatSubscription({env,broadcasterId:bot.channelId,botUserId:bot.botUserId,callback,secret});
   const saved=await env.DB.prepare("UPDATE chatbot_subscriptions SET subscription_id=?,status=CASE WHEN status='enabled' THEN 'enabled' ELSE ? END,updated_at=? WHERE site_id=? AND broadcaster_id=? AND bot_id=? AND callback=? AND (subscription_id IS NULL OR subscription_id=?) AND status IN ('registering','enabled')").bind(sub.id,sub.status,Date.now(),siteId,bot.channelId,bot.botUserId,callback,sub.id).run();
   if(saved.meta.changes!==1)return error("CHATBOT_SUBSCRIPTION_CONFLICT",409);
   return ok({status:sub.status});
  }
  if(action==="disconnect"){
   if(body.confirm!==true)return error("CONFIRM_REQUIRED",400);
   await env.DB.batch([env.DB.prepare("UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=?").bind(Date.now(),siteId),env.DB.prepare("UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE site_id=? AND status='active'").bind(siteId)]);
   const sub=await readSubscription(env,siteId);
   if(sub){
    if(!sub.subscription_id)return error("CHATBOT_SUBSCRIPTION_UNCERTAIN",409,"A Twitch EventSub állapotát ellenőrizni kell; az automatika szünetel.");
    await deleteTwitchBotChatSubscription({env,subscriptionId:sub.subscription_id,broadcasterId:sub.broadcaster_id,botUserId:sub.bot_id,callback:sub.callback});
    await env.DB.prepare("DELETE FROM chatbot_subscriptions WHERE site_id=? AND subscription_id=?").bind(siteId,sub.subscription_id).run();
   }
   await revokeTwitchBotConnection(env,siteId);
   return ok({paused:true,disconnected:true});
  }
  if(action==="activate"){
   if(body.confirm!==true||!row||body.revision!==row.draft_revision)return error("REVISION_OR_CONFIRM_REQUIRED",409);
   const sub=await readSubscription(env,siteId),bot=await ensureValidTwitchBotConnection(env,siteId,true);
   if(!sub?.subscription_id||sub.status!=="enabled"||sub.bot_id!==bot.botUserId||sub.broadcaster_id!==bot.channelId)return error("CHATBOT_SUBSCRIPTION_NOT_READY",409);
   const compiled=compileDraft(JSON.parse(row.draft_json),{siteId,channelId:bot.channelId,botUserId:bot.botUserId},row.draft_revision);
   if(!compiled.ok)return json(compiled,400);
   if(compiled.commands.commands.some(c=>c.enabled&&((c.pointsCost>0&&!compiled.draft.loyalty.enabled)||c.actionRef||!c.template||c.replyMode==="none")))return error("CHATBOT_COMMAND_FEATURE_NOT_ACTIVE",409,"Az éles futtató csak szöveges parancsokat támogat; pontköltséghez engedélyezd a saját hűségpontokat.");
   if(compiled.draft.timers.some(t=>t.enabled&&t.rotation.items.some(i=>i.kind!=="text"||i.value.startsWith("/"))))return error("CHATBOT_TIMER_UNSUPPORTED_ACTION",409);
   const provider=await readTwitchBotChatSubscription({env,subscriptionId:sub.subscription_id,broadcasterId:sub.broadcaster_id,botUserId:sub.bot_id,callback:sub.callback});
   if(provider?.status!=="enabled")return error("CHATBOT_SUBSCRIPTION_NOT_READY",409);
   await broadcasterGrant(env,siteId,bot.channelId,bot.botUserId);
   const activatedAt=Date.now();
   const saved=await env.DB.batch([env.DB.prepare("UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0,updated_at=? WHERE site_id=? AND draft_revision=? AND EXISTS(SELECT 1 FROM chatbot_subscriptions WHERE site_id=? AND subscription_id=? AND status='enabled') AND EXISTS(SELECT 1 FROM bot_connections WHERE site_id=? AND bot_user_id=? AND status='connected')").bind(activatedAt,siteId,row.draft_revision,siteId,sub.subscription_id,siteId,bot.botUserId),...chatbotTimerStateStatements(env,siteId,row.draft_revision,compiled.draft.timers,activatedAt)]);
   return saved[0].meta.changes===1?ok({activeRevision:row.draft_revision,paused:false}):error("REVISION_CONFLICT",409);
  }
  if(action==="save"||action==="simulate"){
   const rev=body.revision;if(typeof rev!=="number"||!Number.isSafeInteger(rev)||rev<0)return error("INVALID_REVISION",400);
   const result=compileDraft(body.draft,syntheticIdentity(siteId),rev+1);
   if(!result.ok)return json(result,400);
   if(action==="simulate"){
    if(typeof body.text!=="string"||body.text.length>2000||!Array.isArray(body.badges)||body.badges.some(x=>typeof x!=="string")||!["live","offline","unknown"].includes(String(body.liveStatus)))return error("INVALID_SIMULATION",400);
    return ok(simulateDraft(result.draft,siteId,rev+1,body.text,body.badges as string[],body.liveStatus as "live"|"offline"|"unknown"));
   }
   if(!await saveDraft(env,siteId,rev,result.draft))return error("REVISION_CONFLICT",409,"Reload the saved draft before editing");
   return ok({revision:rev+1,draft:result.draft});
  }
  return error("NOT_FOUND",404);
 }catch(cause){const code=cause instanceof Error?cause.message:"";return /^(TWITCH_BOT_|CHATBOT_)[A-Z_]+$/.test(code)?error(code,409):error("CHATBOT_STORAGE_UNAVAILABLE",503,"Chatbot storage or configuration unavailable");}
}
