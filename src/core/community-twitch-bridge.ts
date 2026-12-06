import type {Env} from "../types/env";
import {readCommand, receiveParticipant,commands,roleMask,type ChatbotCommunityGuard} from "./community-participation";
import {DEFAULT_SITE_ID} from "./site-context";

// Server-only integration contract. The Twitch adapter MUST verify signature,
// shared-secret subscription, freshness, message type and broadcaster first.
// Never expose this helper directly as an unauthenticated route.
type IngressEnv=Env & {COMMUNITY_PARTICIPATION_ENABLED?:string;COMMUNITY_CHAT_INGRESS_READY?:string;
 COMMUNITY_TWITCH_BROADCASTER_ID?:string;COMMUNITY_GIVEAWAYS_ENABLED?:string};
export type VerifiedCommunityChatEvent={broadcasterId:unknown;chatterId:unknown;chatterLogin:unknown;
 messageId:unknown;text:unknown;occurredAt:unknown;badges?:unknown};

export async function acceptVerifiedCommunityChat(env:IngressEnv,siteId:string,event:VerifiedCommunityChatEvent,now=Date.now(),chatbotGuard?:ChatbotCommunityGuard){
 const {broadcasterId,chatterId,chatterLogin,messageId,text,occurredAt}=event;
 if(siteId!==DEFAULT_SITE_ID||env.COMMUNITY_PARTICIPATION_ENABLED!=="enabled"||
   env.COMMUNITY_CHAT_INGRESS_READY!=="enabled"||typeof broadcasterId!=="string"||!/^\d{1,32}$/.test(broadcasterId)||
   ((!chatbotGuard||env.COMMUNITY_TWITCH_BROADCASTER_ID!==undefined)&&broadcasterId!==env.COMMUNITY_TWITCH_BROADCASTER_ID)||typeof chatterId!=="string"||!/^\d{1,32}$/.test(chatterId)||
   broadcasterId===chatterId||typeof chatterLogin!=="string"||!/^\w{1,25}$/.test(chatterLogin)||
   typeof messageId!=="string"||!/^[-a-zA-Z0-9_]{1,128}$/.test(messageId)||
   typeof occurredAt!=="number"||!Number.isSafeInteger(occurredAt)||occurredAt>now+5000||occurredAt<now-600000)return false;
 if(chatbotGuard&&(chatbotGuard.channelId!==broadcasterId||chatbotGuard.botId===chatterId||chatbotGuard.botId===broadcasterId))return false;
 const command=readCommand(text);if(!command||(commands[command][0]==="giveaway"&&env.COMMUNITY_GIVEAWAYS_ENABLED!=="enabled"))return false;
 return receiveParticipant(env.DB,{site:siteId,command,id:chatterId,login:chatterLogin.toLowerCase(),at:occurredAt,now,
  rehearsal:false,receipt:messageId,chatbotGuard,verifiedBroadcasterId:broadcasterId,
  verifiedRoleMask:chatbotGuard&&Array.isArray(event.badges)&&event.badges.every(b=>typeof b==="string")?roleMask(event.badges):0});
}
