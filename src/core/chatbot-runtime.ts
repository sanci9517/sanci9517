import {quoteCommandReady,quoteCommandTarget,readQuoteCommandEvidence,quoteCommandFinalFence,type QuoteCommandEvidence} from "./chatbot-quote-command-context";
import {compileDraft,readWorkspace} from "./chatbot-workspace";
import {chatbotPublicAggregateVariables,chatbotTemplateVariableNames,evaluateChatbotCommand,resolveChatbotCommand,checkChatbotCommandArgumentPolicy,sampleChatbotEntertainmentVariables,type ChatbotCommand,type ChatbotTemplateVariables,type ChatbotDecisionContext,type ChatbotParsedCommand} from "./chatbot-commands";
import {ensureValidTwitchBotConnection,getTwitchBotAppToken,TWITCH_BOT_EVENTSUB_CALLBACK_PATH} from "./twitch-chatbot-oauth";
import {getValidTwitchAccessToken} from "./twitch-oauth";
import {sendTwitchChatbotMessage} from "./twitch-chatbot-sender";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {CHATBOT_POINTS_BALANCE_LIMIT,prepareChatbotCommandSpend,refundChatbotPoints,awardChatbotActivity} from "./chatbot-loyalty";
import {managedCostHoldStoragePresent,managedSpendableBalanceSql,managedSpendableBalanceArgs} from "./twitch-managed-bot-cost-command-capability";
import {creatorLiveReader,type LiveReading} from "./creator-live";
import {readChatbotPublicAggregates,chatbotPublicAggregateEvidenceFresh,chatbotPublicAggregateFinalFence,publicAggregateAdmissionPlaceholders,type PublicAggregateEvidence} from "./chatbot-public-aggregate-context";
import {readChatbotStreamContext,isFreshChatbotStreamContext,chatbotCommandStreamFinalFence,type ChatbotStreamContext} from "./chatbot-stream-context";
import {readManagedCommandSiteUrl,readCommandChannelName,readNextTwitchSchedule} from "./chatbot-tenant-context";
import {resolveRequestSite} from "./site-domain";
import type {Env} from "../types/env";
import {subscriptionMatchesChatEvent,readPrivateChatbotExecutionBinding,privateExecutionFence,type PrivateChatbotExecutionBinding} from "./chatbot-private-execution-fence";
export type SubscriptionRow={site_id?:string;subscription_id:string|null;broadcaster_id:string;bot_id:string;callback:string;status:string;updated_at:number};
export const readSubscription=(env:Env,siteId:string)=>env.DB.prepare("SELECT site_id,subscription_id,broadcaster_id,bot_id,callback,status,updated_at FROM chatbot_subscriptions WHERE site_id=?").bind(siteId).first<SubscriptionRow>();
export async function broadcasterGrant(env:Env,siteId:string,broadcasterId:string,botId:string){
 const row=await env.DB.prepare("SELECT id,scopes_json FROM site_twitch_connections WHERE site_id=? AND broadcaster_id=? AND status='connected'").bind(siteId,broadcasterId).first<{id:string;scopes_json:string}>();
 if(!row||!env.TWITCH_CLIENT_ID)throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 const token=await getValidTwitchAccessToken(env,siteId,"",row.id);
 const fresh=await env.DB.prepare("SELECT scopes_json FROM site_twitch_connections WHERE site_id=? AND id=? AND broadcaster_id=? AND status='connected'").bind(siteId,row.id,broadcasterId).first<{scopes_json:string}>();
 const scopes:unknown=JSON.parse(fresh?.scopes_json??"[]");
 if(!Array.isArray(scopes)||scopes.some(x=>typeof x!=="string"))throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 if(scopes.includes("channel:bot"))return {broadcasterScopes:scopes as string[],botIsModerator:false};
 if(!scopes.includes("moderation:read")&&!scopes.includes("channel:manage:moderators"))throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 const url=new URL("https://api.twitch.tv/helix/moderation/moderators");url.searchParams.set("broadcaster_id",broadcasterId);url.searchParams.set("user_id",botId);
 const response=await fetch(url,{headers:{"Client-Id":env.TWITCH_CLIENT_ID,Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(4000)});
 if(!response.ok)throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 const data=await response.json() as {data?:{user_id?:string}[]};if(!Array.isArray(data.data)||!data.data.some(x=>x.user_id===botId))throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 return {broadcasterScopes:scopes as string[],botIsModerator:true};
}
const COMMAND_COUNT_DAYS=7, COMMAND_COUNT_MAX=4000;
/** The stored subscription is not itself a public-origin proof. Revalidate it
 * against today's deployed host binding and the tenant's verified domain. */
async function readCommandSiteUrl(env:Env,siteId:string,callback:string):Promise<string|undefined>{
 try{
  const url=new URL(callback);
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash||url.pathname!==TWITCH_BOT_EVENTSUB_CALLBACK_PATH||
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(url.hostname))return;
  const resolved=await resolveRequestSite(new Request(url.origin),env);
  if(resolved?.siteId!==siteId)return;
  if(!await env.DB.prepare("SELECT 1 FROM site_domains WHERE site_id=? AND hostname=? AND status='verified' AND verified_at IS NOT NULL").bind(siteId,url.hostname).first())return;
  return url.origin+"/";
 }catch{return;}
}
/** Count actually confirmed prior chat sends in this revision only. Outbox and
 * receipt retention is seven days; a lifetime counter would be misleading.
 * Internal action/flow/timer IDs cannot be attributed to a custom command. */
async function readCommandCount(env:Env,siteId:string,commandId:string,revision:number,now:number):Promise<number|undefined>{
 if(/^(?:builtin-|flow:|timer:)/u.test(commandId))return;
 try{
  const result=await env.DB.prepare(`SELECT count(*) AS total FROM (
    SELECT o.message_id FROM chatbot_outbox o JOIN chatbot_receipts r ON r.site_id=o.site_id AND r.message_id=o.message_id AND r.received_at=o.created_at
    WHERE o.site_id=? AND o.command_id=? AND o.revision=? AND o.status='sent' AND o.created_at>=? AND o.created_at<=?
      AND instr(o.message_id,':')=0 LIMIT ${COMMAND_COUNT_MAX+1})`).bind(siteId,commandId,revision,now-COMMAND_COUNT_DAYS*86400000,now).first<{total:number}>();
  return result&&Number.isSafeInteger(result.total)&&result.total>=0&&result.total<=COMMAND_COUNT_MAX?result.total:undefined;
 }catch{return;}
}
/** Resolve only dependencies present in a compiled response, with the shared
 * bounded live reader and exact-scope stored evidence. No arbitrary URL fetch. */
export async function readChatbotCommandContext(env:Env,evt:TwitchChatbotInboundEvent,sub:SubscriptionRow,command:ChatbotCommand,revision:number,options:{now?:()=>number;read?:typeof creatorLiveReader.read;parsed?:ChatbotParsedCommand;commandCount?:()=>Promise<number|undefined>;deferStream?:boolean;managedSiteUrl?:boolean;deferPublicAggregates?:boolean}={}){
 const clock=options.now??Date.now,read=options.read??creatorLiveReader.read,names=chatbotTemplateVariableNames(command.template);
 const variables:ChatbotTemplateVariables={};
 const readSiteUrl=options.managedSiteUrl?readManagedCommandSiteUrl:readCommandSiteUrl;
 let publicAggregateEvidence:PublicAggregateEvidence|undefined;
 let liveStatus:ChatbotDecisionContext["liveStatus"]="unknown",liveEvidence:ChatbotStreamContext|undefined,sample:LiveReading|undefined;
 if(!subscriptionMatchesChatEvent(evt,sub)||!command.enabled)return {variables,liveStatus,names};
 if(!command.quoteBinding&&options.parsed&&(options.parsed.trigger===command.trigger||command.aliases.includes(options.parsed.trigger)))Object.assign(variables,sampleChatbotEntertainmentVariables(options.parsed,names,undefined,command.replyPool));
 const requiresUptime=names.has("stream.uptime")||names.has("stream.uptime_human")||names.has("stream.uptime_human_en");
 const requiresTitle=names.has("stream.title"),requiresCategoryId=names.has("stream.category_id");
 const requiresStream=command.availability!=="always"||names.has("stream.game")||requiresUptime||requiresTitle||requiresCategoryId;
 if(requiresStream&&!options.deferStream){
  liveEvidence=await readChatbotStreamContext(env,evt.siteId,sub.broadcaster_id,{now:clock,verifyCategory:true,verifyTitle:requiresTitle,read:async(...args)=>{sample=await read(...args);return sample;}});
  liveStatus=liveEvidence.liveState;
  if(liveStatus==="live"&&isFreshChatbotStreamContext(liveEvidence,clock())){
   if(names.has("stream.game")&&liveEvidence.gameName)variables["stream.game"]=liveEvidence.gameName;
   if(requiresTitle&&liveEvidence.titleExact)variables["stream.title"]=liveEvidence.titleExact;
   if(requiresCategoryId&&liveEvidence.gameId)variables["stream.category_id"]=liveEvidence.gameId;
   if(requiresUptime&&liveEvidence.startedAt){const seconds=Math.floor((clock()-Date.parse(liveEvidence.startedAt))/1000);if(Number.isSafeInteger(seconds)&&seconds>=0)variables["stream.uptime"]=seconds;}
  }
 }
 if(names.has("channel.name")){const name=await readCommandChannelName(env,evt.siteId,sub.broadcaster_id,clock());if(name!==undefined)variables["channel.name"]=name;}
 if(names.has("site.url")){const url=await readSiteUrl(env,evt.siteId,sub.callback);if(url!==undefined)variables["site.url"]=url;}
 if(names.has("command.count")){const count=await (options.commandCount?options.commandCount():readCommandCount(env,evt.siteId,command.id,revision,clock()));if(count!==undefined)variables["command.count"]=count;}
 if(names.has("schedule.next")){const next=await readNextTwitchSchedule(env,evt.siteId,clock());if(next!==undefined)variables["schedule.next"]=next;}
 const needsPublicAggregates=chatbotPublicAggregateVariables(names).length>0;
 if(needsPublicAggregates){if(options.deferPublicAggregates)Object.assign(variables,publicAggregateAdmissionPlaceholders(names));else{publicAggregateEvidence=await readChatbotPublicAggregates(env,evt.siteId,sub.broadcaster_id,names,clock());if(publicAggregateEvidence)Object.assign(variables,publicAggregateEvidence.values);}}
 // Before sending, check live evidence again against newly arrived signed
 // events (not another Helix request) and URL/name evidence against D1.
 const stillValid=async()=>{
  if(requiresStream){
   if(!sample||!liveEvidence||!isFreshChatbotStreamContext(liveEvidence,clock()))return false;
   const fresh=await readChatbotStreamContext(env,evt.siteId,sub.broadcaster_id,{now:clock,verifyCategory:true,verifyTitle:requiresTitle,read:async()=>sample!});
   if(fresh.liveState!==liveEvidence.liveState||!isFreshChatbotStreamContext(fresh,clock())||
     (names.has("stream.game")&&fresh.gameName!==liveEvidence.gameName)||
     (requiresCategoryId&&fresh.gameId!==liveEvidence.gameId)||
     (requiresTitle&&fresh.titleExact!==liveEvidence.titleExact)||
     (requiresUptime&&fresh.startedAt!==liveEvidence.startedAt))return false;
  }
  if(names.has("channel.name")&&await readCommandChannelName(env,evt.siteId,sub.broadcaster_id,clock())!==variables["channel.name"])return false;
  if(names.has("schedule.next")&&await readNextTwitchSchedule(env,evt.siteId,clock())!==variables["schedule.next"])return false;
  if(names.has("site.url")&&await readSiteUrl(env,evt.siteId,sub.callback)!==variables["site.url"])return false;
  if(needsPublicAggregates&&!options.deferPublicAggregates&&!chatbotPublicAggregateEvidenceFresh(publicAggregateEvidence,names,evt.siteId,sub.broadcaster_id,clock()))return false;
  return true;
 };
 return {variables,liveStatus,names,streamEvidence:liveEvidence,publicAggregateEvidence,stillValid,readyFresh:()=>(!requiresStream||!!liveEvidence&&isFreshChatbotStreamContext(liveEvidence,clock()))&&(!needsPublicAggregates||options.deferPublicAggregates===true||chatbotPublicAggregateEvidenceFresh(publicAggregateEvidence,names,evt.siteId,sub.broadcaster_id,clock()))};
}
// Protect the gap between optional-schema discovery and the subsequent
// query/claim. A newly installed table is not an authoritative legacy zero.
const holdStorageFence=(present:boolean)=>`${present?"":"NOT "}EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='twitch_managed_chatbot_cost_holds')`;
/** Private signed self-balance. Holds belong to the canonical ledger even
 * after a creator switches bot modes or disables paid runtime/review flags.
 * Do not substitute zero when the schema/read or current binding is unknown. */
export async function readPrivateChatbotSpendableBalance(env:Env,evt:TwitchChatbotInboundEvent,sub:SubscriptionRow,binding:PrivateChatbotExecutionBinding):Promise<{balance:number;holds:boolean}|undefined>{
 if(!subscriptionMatchesChatEvent(evt,sub)||binding.siteId!==evt.siteId||binding.subscriptionId!==sub.subscription_id||binding.broadcasterId!==sub.broadcaster_id||binding.botId!==sub.bot_id||binding.callback!==sub.callback||binding.subscriptionUpdatedAt!==sub.updated_at)return;
 try{
  const holds=await managedCostHoldStoragePresent(env.DB);if(holds===undefined)return;
  const fence=privateExecutionFence(binding);if(fence.sql==="0")return;
  const row=await env.DB.prepare(`SELECT (${managedSpendableBalanceSql(holds)}) AS balance WHERE ${fence.sql} AND ${holdStorageFence(holds)}`).bind(...managedSpendableBalanceArgs(holds,evt.siteId,evt.userId),...fence.args).first<{balance:number}>();
  if(row&&Number.isSafeInteger(row.balance)&&row.balance>=0&&row.balance<=CHATBOT_POINTS_BALANCE_LIMIT)return {balance:row.balance,holds};
 }catch{/* Unreadable balances never produce a chat reply or debit. */}
}
// Receipts and send reservations are atomic, with rolling minute/day budgets.
// No chat text or access token is persisted. An ambiguous send is never retried.
export async function handleChatbotCommand(env:Env,evt:TwitchChatbotInboundEvent,deliveryId:string,sub:SubscriptionRow,expectedRevision?:number){
 if(!subscriptionMatchesChatEvent(evt,sub))return;
 const row=await readWorkspace(env,evt.siteId);
 if(!row||row.paused||!row.active_json||!row.active_revision||sub.status!=="enabled"||(expectedRevision!==undefined&&row.active_revision!==expectedRevision))return;
 const compiled=compileDraft(JSON.parse(row.active_json),{siteId:evt.siteId,channelId:sub.broadcaster_id,botUserId:sub.bot_id},row.active_revision);
 if(!compiled.ok)return;
 const resolved=resolveChatbotCommand(compiled.commands,evt.text);if(!resolved?.command)return;
 const {parsed,command}=resolved;
 if(!checkChatbotCommandArgumentPolicy(command,parsed))return;
 if(command.pointDropStatusDisclosure||command.rewardStatusDisclosure)return; // only the separately gated managed signed reply path
 const needsQuote=!!command.quoteBinding;if(needsQuote&&(!quoteCommandReady(env,evt.siteId,"private")||!quoteCommandTarget(command)))return;
 const binding=await readPrivateChatbotExecutionBinding(env,evt.siteId,sub,row.active_revision,row.updated_at,row.active_json);if(!binding)return;
 const nonce=crypto.randomUUID();
 const account={siteId:evt.siteId,platform:"twitch" as const,userId:evt.userId};
 if(command.pointsCost>0&&!compiled.draft.loyalty.enabled)return;
 // A named points.balance dependency must reflect the actual server balance,
 // even for a free command. Disabled virtual points must remain unavailable.
 const context=await readChatbotCommandContext(env,evt,sub,command,row.active_revision,{parsed});
 if(needsQuote)context.variables["random.choice"]="Minta idézet";
 const showsBalance=context.names.has("points.balance");
 const needsBalance=compiled.draft.loyalty.enabled&&(command.pointsCost>0||showsBalance);
 const points=needsBalance?await readPrivateChatbotSpendableBalance(env,evt,sub,binding):undefined;
 if(needsBalance&&!points)return;
 const balance=points?.balance;
 const now=Date.now();
 const decision=evaluateChatbotCommand(compiled.commands,evt,{nowMs:now,liveStatus:context.liveStatus,variables:context.variables,remainingMessageBudget:1,pointsBalance:balance??undefined});
 if(decision.status!=="ready"||!decision.intent.message||decision.intent.actionRef)return;
 const {intent}=decision;
 const spend=intent.pointsCost>0?prepareChatbotCommandSpend(env.DB,account,{sourceId:evt.messageId,amount:intent.pointsCost,nowMs:now,revision:intent.revision,commandId:intent.commandId}):null;
 if(intent.pointsCost>0&&!spend)return;
 const fence=privateExecutionFence(binding);
 const results=await env.DB.batch([
  env.DB.prepare(`INSERT INTO chatbot_receipts(site_id,message_id,delivery_id,nonce,received_at) SELECT ?,?,?,?,? WHERE ${fence.sql} AND (SELECT count(*) FROM chatbot_receipts WHERE site_id=? AND received_at>=?)<2000 ON CONFLICT DO NOTHING`).bind(evt.siteId,evt.messageId,deliveryId,nonce,now,...fence.args,evt.siteId,now-86400000),
  env.DB.prepare(`INSERT INTO chatbot_outbox(site_id,message_id,revision,command_id,user_id,created_at,status)
    SELECT ?,?,?,?,?,?,'reserved'
    WHERE EXISTS(SELECT 1 FROM chatbot_receipts WHERE site_id=? AND message_id=? AND nonce=?)
      AND ${fence.sql}
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<10
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<500
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND command_id=? AND created_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND command_id=? AND user_id=? AND created_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND status='rate_limited' AND created_at>=?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?)
      AND (${points?`(${managedSpendableBalanceSql(points.holds)})=? AND ${holdStorageFence(points.holds)}`:"1=1"})
    ON CONFLICT DO NOTHING`).bind(evt.siteId,evt.messageId,intent.revision,intent.commandId,evt.userId,now,
    evt.siteId,evt.messageId,nonce,...fence.args,
    evt.siteId,now-60000,evt.siteId,now-86400000,
    evt.siteId,intent.commandId,now-intent.globalCooldownSeconds*1000,
    evt.siteId,intent.commandId,evt.userId,now-intent.userCooldownSeconds*1000,evt.siteId,now-60000,evt.siteId,now,...(points?[...managedSpendableBalanceArgs(points.holds,evt.siteId,evt.userId),points.balance]:[])),
  ...(spend?[spend]:[])
 ]);
 if(results[1].meta.changes!==1)return;
 if(spend&&results[2].results.length!==1){await env.DB.prepare("UPDATE chatbot_outbox SET status='cancelled' WHERE site_id=? AND message_id=? AND status='reserved'").bind(evt.siteId,evt.messageId).run();return;}
 let attempted=false;
 const ready=async(quoteEvidence?:QuoteCommandEvidence,requireQuote=false)=>{
  if(needsQuote&&!quoteCommandReady(env,evt.siteId,"private"))return false;
  const quoteFence=requireQuote?quoteCommandFinalFence(quoteEvidence,evt.siteId,command,"private"):{sql:"1",args:[]};if(quoteFence.sql==="0")return false;
  const f=privateExecutionFence(binding);
  // For the new exact provider variables the latest signed contradiction must
  // be absent in the same final D1 eligibility read, not only an earlier sample.
  const strictStream=context.names.has("stream.title")||context.names.has("stream.category_id")?chatbotCommandStreamFinalFence(context.streamEvidence,command,evt.siteId,sub.broadcaster_id,Date.now()):{sql:"1",args:[]};
  const needsPublicAggregates=chatbotPublicAggregateVariables(context.names).length>0;
  const publicAggregateFence=chatbotPublicAggregateFinalFence(context.publicAggregateEvidence,context.names,evt.siteId,sub.broadcaster_id,Date.now());
  return !!await env.DB.prepare(`SELECT 1 WHERE ${f.sql} AND (${strictStream.sql})${needsPublicAggregates?" AND ("+publicAggregateFence.sql+")":""}${requireQuote?" AND ("+quoteFence.sql+")":""}
   AND EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND message_id=? AND revision=? AND command_id=? AND user_id=? AND created_at=? AND status='reserved')
   AND EXISTS(SELECT 1 FROM chatbot_receipts WHERE site_id=? AND message_id=? AND nonce=? AND received_at=?)`)
    .bind(...f.args,...strictStream.args,...publicAggregateFence.args,...quoteFence.args,evt.siteId,evt.messageId,intent.revision,intent.commandId,evt.userId,now,evt.siteId,evt.messageId,nonce,now).first();
 };
 return async()=>{
 if(attempted)return;attempted=true;
 let status="cancelled";
 try{
  if(!await ready())return;
  let quoteEvidence:QuoteCommandEvidence|undefined,message=intent.message!;
  if(needsQuote){
   quoteEvidence=await readQuoteCommandEvidence(env,evt.siteId,command,"private");if(!quoteEvidence||!await ready(quoteEvidence,true))return;
   const exact=evaluateChatbotCommand(compiled.commands,evt,{nowMs:Date.now(),liveStatus:context.liveStatus,variables:{...context.variables,"random.choice":quoteEvidence.text},remainingMessageBudget:1});
   if(exact.status!=="ready"||exact.intent.commandId!==intent.commandId||exact.intent.actionRef||exact.intent.pointsCost!==0||!exact.intent.message)return;message=exact.intent.message;
  }
  const bot=await ensureValidTwitchBotConnection(env,evt.siteId);
  if(bot.id!==binding.botConnectionId||bot.siteId!==binding.siteId||bot.botUserId!==sub.bot_id||bot.channelId!==sub.broadcaster_id)return;
  const grant=await broadcasterGrant(env,evt.siteId,sub.broadcaster_id,sub.bot_id);
  const appToken=await getTwitchBotAppToken(env);
  if(context.stillValid&&!await context.stillValid())return;
  // The response uses the pre-spend value, so an own debit is expected.
  // A concurrent hold/balance change invalidates a prepared balance reply.
  if(showsBalance&&(!points||(await readPrivateChatbotSpendableBalance(env,evt,sub,binding))?.balance!==points.balance-intent.pointsCost))return;
  if(!await ready(quoteEvidence,needsQuote)||!env.TWITCH_CLIENT_ID||(context.readyFresh&&!context.readyFresh()))return;
  status="uncertain";
  const sent=await sendTwitchChatbotMessage({clientId:env.TWITCH_CLIENT_ID,accessToken:appToken,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,botScopes:bot.scopes,...grant,message,...(intent.replyMode==="reply"?{replyParentMessageId:evt.messageId}:{})});
  status=sent.status;
  if(sent.status==="rate_limited"){const until=Date.now()+Math.min(3600,Math.max(60,sent.retryAfterSeconds??60))*1000;await env.DB.prepare("INSERT INTO chatbot_rate_limits(site_id,until_at) VALUES(?,?) ON CONFLICT(site_id) DO UPDATE SET until_at=max(chatbot_rate_limits.until_at,excluded.until_at)").bind(evt.siteId,until).run();}
 }catch{}finally{
  await env.DB.prepare("UPDATE chatbot_outbox SET status=? WHERE site_id=? AND message_id=? AND revision=? AND command_id=? AND user_id=? AND created_at=? AND status='reserved'").bind(status,evt.siteId,evt.messageId,intent.revision,intent.commandId,evt.userId,now).run();
  if(intent.pointsCost>0&&["cancelled","dropped","rejected","rate_limited"].includes(status))await refundChatbotPoints(env.DB,account,{spendSourceId:evt.messageId,nowMs:Date.now(),confirmedFailure:true});
 }
 };
}
export async function awardVerifiedActivity(env:Env,evt:TwitchChatbotInboundEvent,sub:SubscriptionRow,expectedRevision?:number){
 if(!subscriptionMatchesChatEvent(evt,sub))return;
 const row=await readWorkspace(env,evt.siteId);if(!row||row.paused||!row.active_revision||!row.active_json||sub.status!=="enabled"||(expectedRevision!==undefined&&row.active_revision!==expectedRevision))return;
 const compiled=compileDraft(JSON.parse(row.active_json),{siteId:evt.siteId,channelId:sub.broadcaster_id,botUserId:sub.bot_id},row.active_revision);
 if(!compiled.ok||!compiled.draft.loyalty.enabled)return;
 const binding=await readPrivateChatbotExecutionBinding(env,evt.siteId,sub,row.active_revision,row.updated_at,row.active_json);if(!binding)return;
 await awardChatbotActivity(env.DB,{siteId:evt.siteId,platform:"twitch",channelId:sub.broadcaster_id,botUserId:sub.bot_id,activeRevision:row.active_revision,automationUserIds:compiled.commands.automationUserIds},compiled.draft.loyalty,evt,Date.now(),binding);
}
export async function purgeChatbotData(env:Env,now=Date.now()){
 // Retain only minimal IDs/outcomes for seven days, no content. Limited batches avoid a large daily write spike.
 const deadline=now-7*86400000;
 // Recover only definitely unperformed sends with a matching spend; never refund uncertainty.
 const failed=await env.DB.prepare("SELECT o.site_id,o.message_id,o.user_id FROM chatbot_outbox o JOIN chatbot_loyalty_ledger l ON l.site_id=o.site_id AND l.user_id=o.user_id AND l.platform='twitch' AND l.source_key='spend:'||o.message_id WHERE o.status IN ('cancelled','dropped','rate_limited','rejected') AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger r WHERE r.site_id=l.site_id AND r.platform=l.platform AND r.user_id=l.user_id AND r.reversal_of=l.source_key) LIMIT 10").all<{site_id:string;message_id:string;user_id:string}>();
 for(const o of failed.results)await refundChatbotPoints(env.DB,{siteId:o.site_id,platform:"twitch",userId:o.user_id},{spendSourceId:o.message_id,nowMs:now,confirmedFailure:true});
 await env.DB.batch([
  env.DB.prepare("UPDATE chatbot_outbox SET status='uncertain' WHERE rowid IN (SELECT rowid FROM chatbot_outbox WHERE status='reserved' AND created_at<? LIMIT 1000)").bind(now-1800000),
  env.DB.prepare("DELETE FROM chatbot_overlay_events WHERE rowid IN (SELECT rowid FROM chatbot_overlay_events WHERE expires_at_ms<? LIMIT 1000)").bind(now),
  env.DB.prepare("DELETE FROM chatbot_receipts WHERE rowid IN (SELECT rowid FROM chatbot_receipts WHERE received_at<? LIMIT 3000)").bind(deadline),
  env.DB.prepare("DELETE FROM chatbot_outbox WHERE rowid IN (SELECT o.rowid FROM chatbot_outbox o WHERE o.created_at<? AND o.status<>'reserved' AND NOT (o.status IN ('cancelled','dropped','rate_limited','rejected') AND EXISTS(SELECT 1 FROM chatbot_loyalty_ledger l WHERE l.site_id=o.site_id AND l.user_id=o.user_id AND l.platform='twitch' AND l.source_key='spend:'||o.message_id AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger r WHERE r.site_id=l.site_id AND r.user_id=l.user_id AND r.platform=l.platform AND r.reversal_of=l.source_key))) LIMIT 1000)").bind(deadline),
  env.DB.prepare("DELETE FROM twitch_bot_oauth_states WHERE rowid IN (SELECT rowid FROM twitch_bot_oauth_states WHERE julianday(expires_at)<julianday('now') LIMIT 1000)")
 ]);
}
