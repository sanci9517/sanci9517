/** Own private virtual reward summary. Never a public catalogue or admin
 * query; no supplied user or site target, raw IDs, actor or reason. */
import type {Env} from "../types/env";
import {CHATBOT_POINTS_BALANCE_LIMIT} from "./chatbot-loyalty";
import {managedCostHoldStoragePresent,managedSpendableBalanceSql,managedSpendableBalanceArgs} from "./twitch-managed-bot-cost-command-capability";
import {managedModerationActivationCTEs} from "./twitch-managed-bot-command-activation";
import {currentViewerGrantActivation} from "./twitch-viewer-auth-grant";
import {viewerSessionEvidenceFence,type ViewerSessionEvidence,type ViewerSessionScope} from "./twitch-viewer-session";
import {VIEWER_HISTORY_INDEX,viewerPrivateHistoryReady,currentViewerHistoryGrant} from "./twitch-viewer-history-grant";
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const safeTitle=(v:unknown):v is string=>typeof v==="string"&&[...v].length>=1&&[...v].length<=100&&v===v.normalize("NFC").trim()&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
const states=["reserved","review_required","fulfilled","refunded"] as const;
type State=typeof states[number];
type Item={title:string;cost:number;status:State;createdAtMs:number;updatedAtMs:number};
export async function readPrivateViewerRewardHistory(env:Env,scope:ViewerSessionScope,proof:ViewerSessionEvidence,now=Date.now()):Promise<{balance:number;items:Item[]}|undefined>{
 const start=Date.now(),clock=()=>now+Math.max(0,Date.now()-start);
 const historyVersion=await currentViewerHistoryGrant(env,scope,now);if(!historyVersion)return;
 try{
  const cur=await currentViewerGrantActivation(env,scope.siteId,scope.origin,now);if(!cur||cur.grantVersion!==scope.grantVersion)return;
  const a=cur.activation,r=a.registration;
  const holds=await managedCostHoldStoragePresent(env.DB);if(holds===undefined)return;
  const at=clock(),af=managedModerationActivationCTEs(a,at),session=viewerSessionEvidenceFence(proof,scope,at);if(!af||session.sql==="0")return;
  const grant="EXISTS(SELECT 1 FROM twitch_viewer_auth_grants g WHERE g.site_id=? AND g.grant_version=? AND g.state='enabled' AND g.channel_connection_id=? AND g.broadcaster_id=? AND g.registration_attempt_id=? AND g.registration_version=? AND g.activation_version=? AND g.activation_draft_revision=?)";
  const sql="WITH "+af.ctes+", viewer_ok AS MATERIALIZED(SELECT 1 WHERE "+session.sql+" AND "+grant+" AND "+VIEWER_HISTORY_INDEX+" AND EXISTS(SELECT 1 FROM twitch_viewer_history_grants hg WHERE hg.site_id=? AND hg.viewer_grant_version=? AND hg.history_version=? AND hg.state='enabled' AND hg.history_version=(SELECT max(h.history_version) FROM twitch_viewer_history_grants h WHERE h.site_id=hg.site_id AND h.viewer_grant_version=hg.viewer_grant_version)) AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live)) SELECT ("+managedSpendableBalanceSql(holds)+") AS balance,(SELECT json_group_array(json_array(reward_title,cost,status,created_at_ms,updated_at_ms)) FROM (SELECT reward_title,cost,status,created_at_ms,updated_at_ms FROM chatbot_reward_redemptions INDEXED BY chatbot_reward_self_status_recent WHERE site_id=? AND platform='twitch' AND user_id=? ORDER BY created_at_ms DESC,redemption_id DESC LIMIT 20)) AS items WHERE EXISTS(SELECT 1 FROM viewer_ok)";
  const row=await env.DB.prepare(sql).bind(...af.values,...session.args,scope.siteId,scope.grantVersion,r.channelConnectionId,r.channelUserId,r.attemptId,r.version,a.activationVersion,a.draftRevision,scope.siteId,scope.grantVersion,historyVersion,...managedSpendableBalanceArgs(holds,scope.siteId,proof.viewerId),scope.siteId,proof.viewerId).first<{balance:number;items:string}>();
  if(!row||!integer(row.balance,0,CHATBOT_POINTS_BALANCE_LIMIT)||typeof row.items!=="string"||row.items.length>20000)return;
  const raw=JSON.parse(row.items);if(!Array.isArray(raw)||raw.length>20)return;const items:Item[]=[];
  for(const x of raw){if(!Array.isArray(x)||x.length!==5||!safeTitle(x[0])||!integer(x[1],1,CHATBOT_POINTS_BALANCE_LIMIT)||!states.includes(x[2])||!integer(x[3],0,at)||!integer(x[4],x[3],at))return;items.push({title:x[0],cost:x[1],status:x[2],createdAtMs:x[3],updatedAtMs:x[4]});}
  if(viewerSessionEvidenceFence(proof,scope,clock()).sql==="0"||await currentViewerHistoryGrant(env,scope,clock())!==historyVersion)return;
  return {balance:row.balance,items};
 }catch{return;}
}
