/** Common bot dry-run moderation. No provider writes, token use, or raw chat
 * retention. The existing diagnostic ledger is shared with the private bot,
 * but keyed history is scoped to the exact managed activation and registration.
 * Incomplete or unavailable data is never a sanction or a command blocker. */
import type {Env} from "../types/env";
import {evaluateChatbotModeration,normalizeChatbotModerationText,type ChatbotModerationEvent,type ChatbotModerationRole} from "./chatbot-moderation";
import {managedCommandActivationFence,type ManagedCommandActivation} from "./twitch-managed-bot-command-activation";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {managedModerationReceiptNonce,MANAGED_MODERATION_SAMPLE_MINUTE,MANAGED_MODERATION_SAMPLE_DAY} from "./twitch-managed-bot-moderation-receipts";
const WINDOW=300_000,DAY=86_400_000,ID=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^[1-9]\d{0,31}$/u,HEX=/^[a-f0-9]{64}$/u;
type Digest={userKey:string;bodyDigest:string|null};
type HistoryRow={message_id:string;user_key:string;body_digest:string|null;received_at:number};
function roles(badges:readonly string[]):ChatbotModerationRole[]{
 return [...(badges.includes("broadcaster")?["broadcaster" as const]:[]),...(badges.includes("moderator")?["moderator" as const]:[]),
 ...(badges.includes("vip")?["vip" as const]:[]),...(badges.includes("subscriber")||badges.includes("founder")?["subscriber" as const]:[])];
}
async function digests(secret:string,a:ManagedCommandActivation,e:ChatbotModerationEvent,text:string,duplicate:boolean):Promise<[Digest,Digest]>{
 const encoder=new TextEncoder(),key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const hash=async(parts:unknown[])=>Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(JSON.stringify(parts)))),x=>x.toString(16).padStart(2,"0")).join("");
 const bucket=Math.floor(e.receivedAt/WINDOW);
 async function forBucket(n:number){
  const c=["san-ci:managed-moderation:v1",e.siteId,e.broadcasterId,e.botUserId,a.registration.attemptId,a.activationVersion,a.activatedAtMs,e.userId,n];
  return {userKey:await hash([...c,"user"]),bodyDigest:duplicate?await hash([...c,"body",text.toLowerCase()]):null};
 }
 return Promise.all([forBucket(bucket),forBucket(bucket-1)]);
}
export async function observeManagedModeration(env:Env,a:ManagedCommandActivation,evt:TwitchChatbotInboundEvent,deliveryId:string,actualNow:()=>number):Promise<void>{
 const p=a.moderation,r=a.registration,now=actualNow();
 if(!p||p.mode!=="dry-run"||!evt.verified||evt.siteId!==r.siteId||evt.channelId!==r.channelUserId||evt.platform!=="twitch"||
 (evt.sourceChannelId!==null&&evt.sourceChannelId!==r.channelUserId)||!ID.test(evt.messageId)||!USER.test(evt.userId)||
 evt.userId===r.botUserId||evt.userId===r.channelUserId||!Number.isSafeInteger(now)||evt.occurredAtMs<a.activatedAtMs||evt.occurredAtMs>now||now-evt.occurredAtMs>60_000)return;
 // Delivery IDs are already authenticated by the signed projection. Bound the
 // same base64/padded identifier vocabulary; never store the signature/body.
 if(typeof deliveryId!=="string"||deliveryId.length>128||!/^[A-Za-z0-9_+=\/-]+$/u.test(deliveryId))return;
 const normalized=normalizeChatbotModerationText(evt.text);if(!normalized)return;
 const e:ChatbotModerationEvent={siteId:r.siteId,broadcasterId:r.channelUserId,sourceBroadcasterId:evt.sourceChannelId??undefined,botUserId:r.botUserId,
 userId:evt.userId,messageId:evt.messageId,text:evt.text,receivedAt:now,roles:roles(evt.badges),...(evt.emoteCount===undefined?{}:{emoteCount:evt.emoteCount})};
 const preliminary=evaluateChatbotModeration({policy:p,event:e});if(preliminary.status==="skip")return;
 // History is a bounded sample. A quota miss is never reported as a complete
 // chat stream or used for actual enforcement. Existing retention scrubs
 // hashes after 5 minutes, removes observations after 7 days.
 const duplicate=p.rules.some(x=>x.enabled&&x.kind==="duplicate"),historyEnabled=duplicate||p.rules.some(x=>x.enabled&&x.kind==="flood");
 let nonce:string|null=null,finalized=false;
 try{
 const secret=env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET;
 if(historyEnabled&&(!secret||secret.length>2048))return;
 const keys=historyEnabled?await digests(secret!,a,e,normalized,duplicate):null;
 const fence=managedCommandActivationFence(a,actualNow());if(fence.sql==="0")return;
 nonce=managedModerationReceiptNonce(a.activationVersion);
 const result=await env.DB.prepare(`INSERT INTO chatbot_moderation_events(site_id,message_id,delivery_id,revision,user_key,body_digest,received_at,rule_id,match_count,proposed_action,status,nonce)
 SELECT ?,?,?,?,?,?,?,NULL,0,NULL,'pending',? WHERE ${fence.sql}
 AND (SELECT count(*) FROM chatbot_moderation_events WHERE site_id=? AND received_at>=?)<${MANAGED_MODERATION_SAMPLE_MINUTE}
 AND (SELECT count(*) FROM chatbot_moderation_events WHERE site_id=? AND received_at>=?)<${MANAGED_MODERATION_SAMPLE_DAY}
 ON CONFLICT DO NOTHING`).bind(r.siteId,evt.messageId,deliveryId,p.revision,keys?.[0].userKey??null,keys?.[0].bodyDigest??null,now,nonce,...fence.values,r.siteId,now-60_000,r.siteId,now-DAY).run();
 if(result.meta.changes!==1){nonce=null;return;}
 const history:ChatbotModerationEvent[]=[];
 if(keys){
  const rows=await env.DB.prepare(`SELECT h.message_id,h.user_key,h.body_digest,h.received_at FROM chatbot_moderation_events h
 JOIN chatbot_moderation_events current ON current.site_id=h.site_id
 WHERE current.site_id=? AND current.message_id=? AND current.nonce=? AND h.rowid<current.rowid AND h.revision=current.revision
 AND h.status IN ('allow','dry_run') AND h.user_key IN (?,?) AND h.received_at BETWEEN ? AND ? ORDER BY h.received_at DESC,h.rowid DESC LIMIT 100`)
  .bind(r.siteId,evt.messageId,nonce,keys[0].userKey,keys[1].userKey,now-WINDOW,now).all<HistoryRow>();
  const different=normalized.toLowerCase()==="•"?"x":"•";
  for(const row of rows.results??[]){
   const k=keys.find(k=>k.userKey===row.user_key);
   if(!k||!ID.test(row.message_id)||!HEX.test(row.user_key)||(row.body_digest!==null&&!HEX.test(row.body_digest))||
     !Number.isSafeInteger(row.received_at)||row.received_at<now-WINDOW||row.received_at>now)continue;
   history.push({...e,messageId:row.message_id,receivedAt:row.received_at,text:k.bodyDigest!==null&&row.body_digest===k.bodyDigest?evt.text:different,roles:[]});
  }
 }
 const decision=evaluateChatbotModeration({policy:p,event:e,history,priorConfirmedViolations:0,enforcementEnabled:false});
 const finish=managedCommandActivationFence(a,actualNow());
 const status=decision.status==="skip"?"cancelled":decision.proposedAction?"dry_run":"allow";
 const committed=await env.DB.prepare(`UPDATE chatbot_moderation_events SET status=?,rule_id=?,match_count=?,proposed_action=?,
 user_key=CASE WHEN ?='cancelled' THEN NULL ELSE user_key END,body_digest=CASE WHEN ?='cancelled' THEN NULL ELSE body_digest END
 WHERE site_id=? AND message_id=? AND nonce=? AND status='pending' AND ${finish.sql}`)
 .bind(status,decision.selectedRuleId,decision.matches.length,decision.proposedAction?.kind??null,status,status,r.siteId,evt.messageId,nonce,...finish.values).run();
 finalized=committed.meta.changes===1;
 }catch{/* No content or provider effect; observation may be lost. */}
 finally{
  // An activation race or failed history/finalization must not leave the
  // event as usable history. This cancellation touches only our exact claim
  // and cannot overwrite a successful (even ambiguously committed) decision.
  if(nonce!==null&&!finalized){
   try{await env.DB.prepare(`UPDATE chatbot_moderation_events SET status='cancelled',user_key=NULL,body_digest=NULL
    WHERE site_id=? AND message_id=? AND nonce=? AND status='pending'`).bind(r.siteId,evt.messageId,nonce).run();}catch{/* Unknown/pending receipt stays diagnostic only. */}
  }
 }
}
