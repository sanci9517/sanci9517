/** WIP source only. No public route or permission to redeem until exact
 * independent creator consent, schema and runtime acceptance are wired. */
import type {Env} from "../types/env";
import {currentViewerGrantActivation} from "./twitch-viewer-auth-grant";
import {currentViewerHistoryGrant} from "./twitch-viewer-history-grant";
import {viewerSessionEvidenceFence,type ViewerSessionEvidence,type ViewerSessionScope} from "./twitch-viewer-session";
import {managedModerationActivationCTEs,managedCostCommandEpochOriginal} from "./twitch-managed-bot-command-activation";
import {managedCostHoldStoragePresent} from "./twitch-managed-bot-cost-command-capability";
const REWARD=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,HEX=/^[a-f0-9]{64}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
async function sha(v:unknown){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v)));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");}
const objects=["twitch_viewer_web_redeem_grants","twitch_viewer_web_redeem_grants_insert_guard","twitch_viewer_web_redeem_grants_immutable_update","twitch_viewer_web_redeem_grants_immutable_delete","twitch_viewer_web_reward_claims","twitch_viewer_web_reward_claims_site_time","twitch_viewer_web_reward_claims_immutable_update","twitch_viewer_web_reward_claims_immutable_delete","twitch_viewer_web_reward_eligible","twitch_viewer_web_reward_claim_apply","chatbot_reward_reservation_guard_v3"];
export async function viewerWebRedeemReady(env:Env){
 if(env.TWITCH_VIEWER_AUTH_READY!=="enabled"||env.TWITCH_VIEWER_REWARD_HISTORY_READY!=="enabled"||env.TWITCH_VIEWER_WEB_REDEEM_READY!=="enabled")return false;
 try{const row=await env.DB.prepare("SELECT (SELECT count(*) FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?,?,?,?,?)) AS n,(SELECT count(*) FROM sqlite_master WHERE name='chatbot_reward_reservation_guard_v2') AS old").bind(...objects).first<{n:number;old:number}>();return row?.n===objects.length&&row.old===0&&await managedCostHoldStoragePresent(env.DB)===true;}catch{return false;}
}
export async function currentViewerWebRedeemGrant(env:Env,scope:ViewerSessionScope,now=Date.now()){
 if(!await viewerWebRedeemReady(env))return;
 const [a,historyVersion]=await Promise.all([currentViewerGrantActivation(env,scope.siteId,scope.origin,now),currentViewerHistoryGrant(env,scope,now)]);
 if(!a||a.grantVersion!==scope.grantVersion||!historyVersion||!managedCostCommandEpochOriginal(a.activation))return;
 const row=await env.DB.prepare("SELECT redeem_version,state,created_at_ms FROM twitch_viewer_web_redeem_grants WHERE site_id=? AND viewer_grant_version=? AND history_version=? ORDER BY redeem_version DESC LIMIT 1").bind(scope.siteId,scope.grantVersion,historyVersion).first<{redeem_version:number;state:string;created_at_ms:number}>();
 if(!row||row.state!=="enabled"||!integer(row.redeem_version,1,19)||row.created_at_ms>now)return;
 return {activation:a.activation,historyVersion,redeemVersion:row.redeem_version};
}
export type ViewerRedeemOffer=Readonly<{rewardId:string;cost:number;offerKey:string}>;
type Raw={reward_id:string;revision:number;cost:number;grant_version:number};
async function offer(env:Env,scope:ViewerSessionScope,historyVersion:number,redeemVersion:number,rewardId:string,channelConnectionId:string,broadcasterId:string,now:number){
 if(!REWARD.test(rewardId))return;
 const row=await env.DB.prepare("SELECT r.reward_id,r.revision,r.cost,g.grant_version FROM chatbot_reward_catalog r JOIN community_reward_web_grants g ON g.site_id=r.site_id AND g.reward_id=r.reward_id AND g.reward_revision=r.revision AND g.state='visible' AND g.grant_version=(SELECT max(h.grant_version) FROM community_reward_web_grants h WHERE h.site_id=r.site_id AND h.reward_id=r.reward_id AND h.reward_revision=r.revision) WHERE r.site_id=? AND r.reward_id=? AND g.channel_connection_id=? AND g.broadcaster_id=? AND r.enabled=1 AND (r.stock IS NULL OR r.stock BETWEEN 1 AND 1000) AND (r.starts_at_ms IS NULL OR r.starts_at_ms<=?) AND (r.ends_at_ms IS NULL OR r.ends_at_ms>?)").bind(scope.siteId,rewardId,channelConnectionId,broadcasterId,now,now).first<Raw>();
 if(!row||row.reward_id!==rewardId||!integer(row.revision,1,Number.MAX_SAFE_INTEGER)||!integer(row.cost,1,1000000)||!integer(row.grant_version,1,20))return;
 const offerKey=await sha(["viewer-redeem-v1",scope.siteId,scope.grantVersion,historyVersion,redeemVersion,rewardId,row.revision,row.grant_version,row.cost]);
 return {...row,offerKey};
}
type ClaimResult={status:"reserved"|"already_reserved";cost:number;rewardId:string}|{status:"unavailable"};
/** Idempotency is scoped to verified own site/user/request. Same offer retry
 * never debits twice; a different offer using same request ID is denied. */
export async function reserveViewerWebReward(env:Env,scope:ViewerSessionScope,proof:ViewerSessionEvidence,input:{rewardId:string;offerKey:string;requestId:string},now=Date.now()):Promise<ClaimResult>{
 const denied={status:"unavailable"} as const;if(!REWARD.test(input.rewardId)||!HEX.test(input.offerKey)||!UUID.test(input.requestId))return denied;
 const started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started);
 try{
  const cur=await currentViewerWebRedeemGrant(env,scope,clock());if(!cur||viewerSessionEvidenceFence(proof,scope,clock()).sql==="0")return denied;
  const redemptionId="webviewer-"+await sha([scope.siteId,proof.viewerId,input.requestId]);
  const ownFence=viewerSessionEvidenceFence(proof,scope,clock());if(ownFence.sql==="0")return denied;
  const prior=await env.DB.prepare("SELECT q.reward_id,q.offer_key,q.expected_cost,r.status FROM twitch_viewer_web_reward_claims q JOIN chatbot_reward_redemptions r ON r.site_id=q.site_id AND r.redemption_id=q.redemption_id AND r.user_id=q.user_id WHERE q.site_id=? AND q.redemption_id=? AND q.user_id=? AND q.request_id=? AND "+ownFence.sql).bind(scope.siteId,redemptionId,proof.viewerId,input.requestId,...ownFence.args).first<{reward_id:string;offer_key:string;expected_cost:number;status:string}>();
  if(prior){const recheck=await currentViewerWebRedeemGrant(env,scope,clock());if(!recheck||recheck.historyVersion!==cur.historyVersion||recheck.redeemVersion!==cur.redeemVersion||prior.reward_id!==input.rewardId||prior.offer_key!==input.offerKey||!integer(prior.expected_cost,1,1000000)||viewerSessionEvidenceFence(proof,scope,clock()).sql==="0")return denied;return {status:"already_reserved",rewardId:prior.reward_id,cost:prior.expected_cost};}
  const item=await offer(env,scope,cur.historyVersion,cur.redeemVersion,input.rewardId,cur.activation.registration.channelConnectionId,cur.activation.registration.channelUserId,clock());if(!item||item.offerKey!==input.offerKey)return denied;
  const at=clock(),fence=viewerSessionEvidenceFence(proof,scope,at),af=managedModerationActivationCTEs(cur.activation,at);if(fence.sql==="0"||!af)return denied;
  const sql="WITH "+af.ctes+", viewer_ok AS MATERIALIZED(SELECT 1 WHERE "+fence.sql+" AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live)) INSERT INTO twitch_viewer_web_reward_claims(site_id,redemption_id,request_id,session_hash,validation_count,user_id,origin,viewer_grant_version,history_version,redeem_version,reward_id,reward_revision,reward_grant_version,expected_cost,offer_key,created_at_ms) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM viewer_ok) ON CONFLICT DO NOTHING RETURNING reward_id";
  const row=await env.DB.prepare(sql).bind(...af.values,...fence.args,scope.siteId,redemptionId,input.requestId,proof.sessionHash,proof.validationCount,proof.viewerId,scope.origin,scope.grantVersion,cur.historyVersion,cur.redeemVersion,item.reward_id,item.revision,item.grant_version,item.cost,item.offerKey,at).first<{reward_id:string}>();
  if(row?.reward_id!==item.reward_id)return denied;
  return {status:"reserved",rewardId:item.reward_id,cost:item.cost};
 }catch{return denied;}
}
/** Bounded catalogue projection: one current grant read and one site query;
 * safe quote metadata only, no viewer/account data. */
export async function readViewerWebOffers(env:Env,scope:ViewerSessionScope,now=Date.now()):Promise<Map<string,ViewerRedeemOffer>>{
 const c=await currentViewerWebRedeemGrant(env,scope,now);if(!c)return new Map();
 try{
  const a=c.activation.registration;
  const rows=await env.DB.prepare("SELECT r.reward_id,r.revision,r.cost,g.grant_version FROM chatbot_reward_catalog r JOIN community_reward_web_grants g ON g.site_id=r.site_id AND g.reward_id=r.reward_id AND g.reward_revision=r.revision AND g.state='visible' AND g.grant_version=(SELECT max(h.grant_version) FROM community_reward_web_grants h WHERE h.site_id=r.site_id AND h.reward_id=r.reward_id AND h.reward_revision=r.revision) WHERE r.site_id=? AND g.channel_connection_id=? AND g.broadcaster_id=? AND r.enabled=1 AND (r.stock IS NULL OR r.stock BETWEEN 1 AND 1000) AND (r.starts_at_ms IS NULL OR r.starts_at_ms<=?) AND (r.ends_at_ms IS NULL OR r.ends_at_ms>?) ORDER BY r.reward_id LIMIT 51").bind(scope.siteId,a.channelConnectionId,a.channelUserId,now,now).all<Raw>();
  if(rows.results.length>50||!rows.results.every(x=>REWARD.test(x.reward_id)&&integer(x.revision,1,Number.MAX_SAFE_INTEGER)&&integer(x.cost,1,1000000)&&integer(x.grant_version,1,20)))return new Map();
  const map=new Map<string,ViewerRedeemOffer>();for(const x of rows.results){const offerKey=await sha(["viewer-redeem-v1",scope.siteId,scope.grantVersion,c.historyVersion,c.redeemVersion,x.reward_id,x.revision,x.grant_version,x.cost]);map.set(x.reward_id,{rewardId:x.reward_id,cost:x.cost,offerKey});}
  return map;
 }catch{return new Map();}
}
