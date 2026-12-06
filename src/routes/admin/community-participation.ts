import {error, ok} from "../../core/response";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {DEFAULT_SITE_ID} from "../../core/site-context";
import {closeRound, drawWinner, fetchAdminState, fetchPublicState, fetchRound, currentRoundStreamState,
 insertRound, isKind, isRequiredRole, roleMask, roundLimit, nextPlayer, openRound, reopenGameRound, publishWinner, readCommand,
 receiveParticipant, retentionMs} from "../../core/community-participation";
import type {Env} from "../../types/env";

type CommunityEnv=Env & {
 COMMUNITY_PARTICIPATION_ENABLED?:string; COMMUNITY_CHAT_INGRESS_READY?:string;
 COMMUNITY_TWITCH_BROADCASTER_ID?:string; COMMUNITY_GIVEAWAYS_ENABLED?:string;
};
export function communityEnabled(env:CommunityEnv,siteId:string){
 return siteId===DEFAULT_SITE_ID && env.COMMUNITY_PARTICIPATION_ENABLED==="enabled";
}
async function boundChatChannel(env:CommunityEnv,siteId:string):Promise<string|null>{
 if(env.COMMUNITY_CHAT_INGRESS_READY!=="enabled"||!(env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET))return null;
 // Normal chatbot activation derives the channel from the currently connected
 // site owner, separate bot identity, active revision and enabled subscription.
 const row=await env.DB.prepare(`SELECT s.broadcaster_id AS channelId,s.bot_id AS botId
   FROM chatbot_subscriptions s JOIN chatbot_configs c ON c.site_id=s.site_id
   JOIN bot_connections b ON b.site_id=s.site_id
   JOIN site_twitch_connections t ON t.site_id=s.site_id AND t.broadcaster_id=s.broadcaster_id
   WHERE s.site_id=? AND s.status='enabled' AND c.paused=0 AND c.active_revision>=1 AND c.active_json IS NOT NULL AND s.subscription_id IS NOT NULL
   AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND b.status='connected' AND t.status='connected'
   AND s.broadcaster_id<>s.bot_id LIMIT 1`).bind(siteId).first<{channelId:string;botId:string}>();
 return !!row&&/^\d{1,32}$/.test(row.channelId)&&/^\d{1,32}$/.test(row.botId)&&
   (env.COMMUNITY_TWITCH_BROADCASTER_ID===undefined||env.COMMUNITY_TWITCH_BROADCASTER_ID===row.channelId)?row.channelId:null;
}
export async function communityAdminAccess(request:Request,env:CommunityEnv,siteId:string){
 if(!communityEnabled(env,siteId))return error("COMMUNITY_DISABLED",404);
 return requireSiteAdminAccess(request,env,siteId);
}
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function plainText(value:unknown,max:number){
 return typeof value==="string"&&value.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)?value.trim():null;
}
export async function limitedJson(req:Request,max:number):Promise<unknown>{
 const reader=req.body?.getReader();if(!reader)throw new Error("body");
 const decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false});let text="",size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;
 if(size>max){await reader.cancel();throw new Error("too_large");}text+=decoder.decode(value,{stream:true});}}
 finally{reader.releaseLock();}
 return JSON.parse(text+decoder.decode());
}
export async function adminCommunityRoute(request:Request,env:CommunityEnv,siteId:string){
 const user=await communityAdminAccess(request,env,siteId);if(user instanceof Response)return user;
 const url=new URL(request.url),kind=url.searchParams.get("kind"),mode=url.searchParams.get("mode");
 if(!isKind(kind)||(mode!=="test"&&mode!=="live"))return error("INVALID_COMMUNITY_SELECTION",400);
 const rehearsal=mode==="test",now=Date.now();
 try{
  const channelId=await boundChatChannel(env,siteId),providerReady=!!channelId,canActivate=rehearsal||(providerReady&&(kind==="game"||env.COMMUNITY_GIVEAWAYS_ENABLED==="enabled"));
  if(request.method==="GET"){
   const state=await fetchAdminState(env.DB,siteId,kind,rehearsal,now);
   const streamState=!rehearsal&&kind==="game"&&channelId&&state.round?
    await currentRoundStreamState(env.DB,siteId,state.round.id,channelId,now):null;
   return ok({...state,providerReady,canActivate,streamState});
  }
  if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
  if(request.headers.get("Origin")!==url.origin || !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))
   return error("COMMUNITY_ORIGIN_DENIED",403);
  let payload:Record<string,unknown>;
  try {
   const value=await limitedJson(request,8192);
   if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("body");
   payload=value as Record<string,unknown>;
  }catch{return error("INVALID_COMMUNITY_INPUT",400);}
  if(payload.action==="create"){
   const title=plainText(payload.title,100),rules=plainText(payload.rules??"",2000);
   const deadline=typeof payload.deadline==="string" && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(payload.deadline)?Date.parse(payload.deadline):null;
   if(!title||rules===null||(kind==="giveaway"&&(!rules||deadline===null))||
    (payload.deadline!==null&&payload.deadline!==undefined&&deadline===null)||
    (deadline!==null&&(!Number.isFinite(deadline)||deadline<=now||deadline>now+retentionMs)))
    return error("COMMUNITY_RULES_OR_DEADLINE_INVALID",400);
   const capacity=payload.capacity??roundLimit,requiredRole=payload.requiredRole??"all";
   if(typeof capacity!=="number"||!Number.isSafeInteger(capacity)||capacity<1||capacity>roundLimit||
    (kind==="giveaway"&&capacity!==roundLimit)||!isRequiredRole(requiredRole))return error("COMMUNITY_OPTIONS_INVALID",400);
   const existing=await fetchAdminState(env.DB,siteId,kind,rehearsal,now);
   if(existing.round?.status==="open"&&(!existing.round.deadline_at||existing.round.deadline_at>now))return error("COMMUNITY_ROUND_OPEN",409);
   const id=crypto.randomUUID();
   await insertRound(env.DB,siteId,id,user.id,kind,rehearsal,title,rules,deadline??now+6*60*60*1000,now,{capacity,required_role:requiredRole});
   return ok({id});
  }
  if(typeof payload.roundId!=="string"||!uuid.test(payload.roundId))return error("INVALID_COMMUNITY_ROUND",400);
  const round=await fetchRound(env.DB,siteId,payload.roundId);
  if(!round||round.created_at<now-retentionMs||round.kind!==kind||round.rehearsal!==+rehearsal)
   return error("COMMUNITY_ROUND_NOT_FOUND",404);
  const id=round.id;
  switch(payload.action){
   case "open":
    if(!canActivate)return error("COMMUNITY_LIVE_LOCKED",409);
    return await openRound(env.DB,siteId,id,now)?ok({opened:true}):error("COMMUNITY_CANNOT_OPEN",409);
   case "close":
    return await closeRound(env.DB,siteId,id,now)?ok({closed:true}):error("COMMUNITY_CANNOT_CLOSE",409);
   case "reopen": {
    if(kind!=="game")return error("COMMUNITY_WRONG_KIND",400);
    if(!canActivate||(!rehearsal&&payload.confirmed!==true))return error("COMMUNITY_LIVE_LOCKED",409);
    const deadline=payload.deadline==null?now+6*60*60*1000:
      typeof payload.deadline==="string"&&/^\d{4}-\d{2}-\d{2}T.*Z$/.test(payload.deadline)?Date.parse(payload.deadline):NaN;
    if(!Number.isSafeInteger(deadline)||deadline<=now||deadline>now+retentionMs)return error("COMMUNITY_RULES_OR_DEADLINE_INVALID",400);
    return await reopenGameRound(env.DB,siteId,id,now,deadline)?ok({opened:true}):error("COMMUNITY_CANNOT_OPEN",409);
   }
   case "next": {
    if(kind!=="game")return error("COMMUNITY_WRONG_KIND",400);
    if(typeof payload.expectedNextLogin!=="string"||!/^\w{1,25}$/.test(payload.expectedNextLogin)||
       typeof payload.expectedNextJoinedAt!=="number"||!Number.isSafeInteger(payload.expectedNextJoinedAt))
      return error("COMMUNITY_NEXT_EXPECTATION_INVALID",400);
    const login=await nextPlayer(env.DB,siteId,id,{login:payload.expectedNextLogin,joinedAt:payload.expectedNextJoinedAt});
    return login?ok({login}):error("COMMUNITY_NO_WAITING_PLAYER",409);
   }
   case "draw":
    if(!rehearsal&&env.COMMUNITY_GIVEAWAYS_ENABLED!=="enabled")return error("COMMUNITY_LIVE_LOCKED",409);
    if(kind!=="giveaway"||typeof payload.expectedDraws!=="number"||!Number.isInteger(payload.expectedDraws)||
      payload.expectedDraws<0||payload.expectedDraws>500)return error("INVALID_COMMUNITY_DRAW",400);
    return await drawWinner(env.DB,siteId,id,user.id,now,payload.expectedDraws)?ok({drawn:true}):error("COMMUNITY_NO_ELIGIBLE_DRAW",409);
   case "publish":
    if(kind!=="giveaway"||rehearsal||env.COMMUNITY_GIVEAWAYS_ENABLED!=="enabled")
     return error("COMMUNITY_LIVE_LOCKED",409);
    if(typeof payload.expectedDrawId!=="string"||!uuid.test(payload.expectedDrawId))return error("INVALID_COMMUNITY_DRAW",400);
    return await publishWinner(env.DB,siteId,id,now,payload.expectedDrawId,user.id)?ok({published:true}):error("COMMUNITY_NO_PENDING_WINNER",409);
   case "rehearse": {
    if(!rehearsal)return error("COMMUNITY_TEST_ONLY",403);
    const command=readCommand(payload.command);
    if(!command || (kind==="game"?!["!kor","!kilep"].includes(command):!["!nyeremeny","!visszavon"].includes(command))
      ||typeof payload.slot!=="number"||!Number.isInteger(payload.slot)||payload.slot<1||payload.slot>8)
     return error("INVALID_COMMUNITY_REHEARSAL",400);
    const role=payload.role??"all";
    if(!isRequiredRole(role))return error("INVALID_COMMUNITY_REHEARSAL",400);
    const idValue="probe-"+payload.slot;
    return ok({applied:await receiveParticipant(env.DB,{site:siteId,command,id:idValue,login:"proba_"+payload.slot,
      at:now,now,rehearsal:true,receipt:crypto.randomUUID(),roundId:id,verifiedRoleMask:roleMask(role==="all"?[]:[role])})});
   }
   default:return error("INVALID_COMMUNITY_ACTION",400);
  }
 }catch{return error("COMMUNITY_STORAGE_UNAVAILABLE",503);}
}
export async function publicCommunityRoute(request:Request,env:CommunityEnv,siteId:string){
 if(!communityEnabled(env,siteId))return error("COMMUNITY_DISABLED",404);
 if(request.method!=="GET")return error("METHOD_NOT_ALLOWED",405);
 const kind=new URL(request.url).searchParams.get("kind");if(!isKind(kind))return error("INVALID_COMMUNITY_SELECTION",400);
 if(kind==="giveaway"&&env.COMMUNITY_GIVEAWAYS_ENABLED!=="enabled")return ok(null);
 try{
  const channelId=await boundChatChannel(env,siteId);
  const result=await fetchPublicState(env.DB,siteId,kind,Date.now(),channelId??undefined);
  // If chat readiness is switched off, never advertise a working join command.
  return ok(!channelId&&result?.state==="open"?{...result,state:"paused"}:result);
 }catch{return error("COMMUNITY_STORAGE_UNAVAILABLE",503);}
}
