import {compileChatbotConfig,evaluateChatbotCommand,parseChatbotCommand,simulationChatbotVariables,chatbotChoiceOptions,type ChatbotConfig,type ChatbotCommandEvent} from "./chatbot-commands";
import {normalizeChatbotTimer,decideChatbotTimerRun,type ChatbotTimer} from "./chatbot-timers";
import {normalizeChatbotModerationPolicy,evaluateChatbotModeration,type ChatbotModerationPolicy} from "./chatbot-moderation";
import {compileChatbotFlow,planChatbotFlow} from "./chatbot-flows";
import {normalizeChatbotLoyaltyPolicy,disabledChatbotLoyaltyPolicy,type ChatbotLoyaltyPolicy} from "./chatbot-loyalty";
import {normalizeChatbotViewerRewardsPolicy,disabledChatbotViewerRewardsPolicy,CHATBOT_VIEWER_REWARD_TRIGGERS,type ChatbotViewerRewardsPolicy} from "./chatbot-viewer-rewards";
import type {Env} from "../types/env";
import {DEFAULT_SITE_ID,isSiteId} from "./site-context";
export type BotIdentity={siteId:string;channelId:string;botUserId:string};
export type Draft={prefix:string;commands:ChatbotConfig["commands"];timers:ChatbotTimer[];moderation:Pick<ChatbotModerationPolicy,"mode"|"allowUserIds"|"rules">;flows:unknown[];loyalty:ChatbotLoyaltyPolicy;viewerRewards:ChatbotViewerRewardsPolicy};
export type WorkspaceRow={draft_revision:number;draft_json:string;active_revision:number|null;active_json:string|null;paused:number;updated_at:number};
export const emptyDraft:Draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:disabledChatbotLoyaltyPolicy,viewerRewards:disabledChatbotViewerRewardsPolicy};
export const syntheticIdentity=(siteId:string):BotIdentity=>({siteId,channelId:"100",botUserId:"101"});
export const readWorkspace=(env:Env,siteId:string)=>{if(!isSiteId(siteId))throw Error("SITE_CONTEXT_INVALID");return env.DB.prepare("SELECT draft_revision,draft_json,active_revision,active_json,paused,updated_at FROM chatbot_configs WHERE site_id=?").bind(siteId).first<WorkspaceRow>();};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export function compileDraft(raw:unknown,identity:BotIdentity,revision:number):{ok:true;draft:Draft;commands:ChatbotConfig;moderation:ChatbotModerationPolicy}|{ok:false;errors:unknown[]}{
 if(!record(raw)||Object.keys(raw).some(k=>!["prefix","commands","timers","moderation","flows","loyalty","viewerRewards"].includes(k)))return {ok:false,errors:["INVALID_DRAFT"]};
 const command=compileChatbotConfig({...identity,platform:"twitch",revision,enabled:true,prefix:raw.prefix,commands:raw.commands});
 if(!command.ok)return {ok:false,errors:command.errors};
 if(!Array.isArray(raw.timers)||raw.timers.length>30||!Array.isArray(raw.flows)||raw.flows.length>20||!record(raw.moderation))return {ok:false,errors:["INVALID_MODULES"]};
 const timers=raw.timers.map(t=>record(t)?normalizeChatbotTimer({...t,revision,channelId:identity.channelId}):null);
 if(timers.some(t=>!t)||new Set(timers.map(t=>t?.id)).size!==timers.length)return {ok:false,errors:["INVALID_TIMERS"]};
 const moderation=normalizeChatbotModerationPolicy({...raw.moderation,siteId:identity.siteId,broadcasterId:identity.channelId,revision});
 if(!moderation)return {ok:false,errors:["INVALID_MODERATION"]};
 // Flow definitions remain draft-only until the separately scoped runner is available.
 const compiledFlows=raw.flows.map(f=>record(f)?compileChatbotFlow({...f,siteId:identity.siteId,channelId:identity.channelId,platform:"twitch",revision}):null);
 if(compiledFlows.some(f=>!f||!f.ok))return {ok:false,errors:["INVALID_FLOWS"]};
 const flows=compiledFlows.map(f=>{if(!f?.ok)throw Error("INVALID_FLOW");const {siteId,channelId,platform,...rest}=f.config;return rest;});
 const loyalty=normalizeChatbotLoyaltyPolicy(raw.loyalty??disabledChatbotLoyaltyPolicy);if(!loyalty)return {ok:false,errors:["INVALID_LOYALTY"]};
 const viewerRewards=normalizeChatbotViewerRewardsPolicy(raw.viewerRewards);
 if(!viewerRewards||viewerRewards.enabled&&!loyalty.enabled)return {ok:false,errors:["INVALID_VIEWER_REWARDS"]};
 if(viewerRewards.enabled&&command.config.prefix==="!"&&command.config.commands.some(c=>[c.trigger,...c.aliases].some(x=>(CHATBOT_VIEWER_REWARD_TRIGGERS as readonly string[]).includes(x))))return {ok:false,errors:["VIEWER_REWARD_COMMAND_COLLISION"]};
 const draft:Draft={loyalty,viewerRewards,prefix:command.config.prefix,commands:command.config.commands,timers:timers.map(t=>({...t!,channelId:null})),moderation:{mode:moderation.mode,allowUserIds:moderation.allowUserIds,rules:moderation.rules},flows};
 if(JSON.stringify(draft).length>65536)return {ok:false,errors:["DRAFT_TOO_LARGE"]};
 return {ok:true,draft,commands:command.config,moderation};
}
export function simulateDraft(raw:unknown,siteId:string,revision:number,text:string,badges:string[],liveStatus:"live"|"offline"|"unknown",now=Date.now()){
 const identity=syntheticIdentity(siteId),compiled=compileDraft(raw,identity,revision);
 if(!compiled.ok)return compiled;
 const event:ChatbotCommandEvent={verified:true,siteId,platform:"twitch",channelId:identity.channelId,messageId:"simulation",userId:"102",text,badges,displayName:"TesztNéző",occurredAtMs:now};
 const parsed=parseChatbotCommand(text,compiled.commands.prefix);
 const variables={"user.id":event.userId,"user.display_name":event.displayName,"channel.id":identity.channelId,"role.owner":badges.includes("broadcaster"),"role.moderator":badges.includes("moderator"),"role.vip":badges.includes("vip"),"role.subscriber":badges.includes("subscriber")||badges.includes("founder"),"role.regular":badges.includes("regular"),"platform":"twitch",...(liveStatus==="unknown"?{}:{"stream.live":liveStatus==="live"}),...(parsed?{"message.text":text.slice(0,500),"args.text":parsed.argsText}:{})};
 return {ok:true,simulationOnly:true,command:evaluateChatbotCommand(compiled.commands,event,{nowMs:now,liveStatus,remainingMessageBudget:10,pointsBalance:0,variables:{...simulationChatbotVariables(liveStatus),"random.dice":4,...(parsed&&chatbotChoiceOptions(parsed.argsText)?{"random.choice":chatbotChoiceOptions(parsed.argsText)![0]}:{})}}),moderation:evaluateChatbotModeration({policy:compiled.moderation,event:{siteId,broadcasterId:identity.channelId,botUserId:identity.botUserId,userId:event.userId,messageId:event.messageId,text,receivedAt:now,roles:badges.includes("moderator")?["moderator"]:["regular"]},enforcementEnabled:false}),flows:compiled.draft.flows.map(f=>{const c=compileChatbotFlow({...f as object,siteId,channelId:identity.channelId,platform:"twitch",revision});if(!c.ok)return c;return {id:c.config.id,...planChatbotFlow(c.config,{siteId,channelId:identity.channelId,platform:"twitch",verified:true,activeRevision:revision,paused:false,mode:"dry-run",trigger:c.config.trigger,runId:"simulation",occurrenceId:"simulation",occurredAtMs:now,nowMs:now,expiresAtMs:now+60000,capabilities:c.requiredCapabilities,variables})};}),timers:compiled.draft.timers.map(t=>({id:t.id,...decideChatbotTimerRun({...t,channelId:identity.channelId},{now,activeRevision:revision,killSwitch:false,channelId:identity.channelId,liveState:liveStatus,remainingMessages:10,random:0.5})}))};
}
type DraftActor={userId:string;sessionHash:string};
export async function saveDraft(env:Env,siteId:string,expected:number,compiled:Draft,actor?:DraftActor){
 if(!isSiteId(siteId)||!Number.isSafeInteger(expected)||expected<0)return false;
 const now=Date.now(),json=JSON.stringify(compiled),enforce=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
 // A route precheck is not enough: a concurrent membership revocation or
 // session logout must also prevent the actual CAS write for either tenant.
 if(!enforce&&siteId!==DEFAULT_SITE_ID||enforce&&(!actor?.userId||!actor.sessionHash))return false;
 const fence=enforce?`EXISTS(SELECT 1 FROM site_memberships m JOIN sites st ON st.id=m.site_id JOIN users u ON u.id=m.user_id JOIN sessions sess ON sess.user_id=u.id
  WHERE m.site_id=? AND m.user_id=? AND m.role='admin' AND m.status='active' AND st.status='active' AND u.is_active=1 AND sess.token_hash=? AND sess.expires_at>?)`:"1=1";
 const args=enforce?[siteId,actor!.userId,actor!.sessionHash,new Date(now).toISOString()]:[];
 const result=expected===0?await env.DB.prepare(`INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,paused,updated_at) SELECT ?,1,?,1,? WHERE ${fence} ON CONFLICT(site_id) DO NOTHING`).bind(siteId,json,now,...args).run():await env.DB.prepare(`UPDATE chatbot_configs SET draft_revision=draft_revision+1,draft_json=?,updated_at=? WHERE site_id=? AND draft_revision=? AND ${fence}`).bind(json,now,siteId,expected,...args).run();
 return result.meta.changes===1;
}
