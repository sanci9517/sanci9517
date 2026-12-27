import { privateExecutionFence, type PrivateChatbotExecutionBinding } from "./chatbot-private-execution-fence.ts";
export type Kind = "game" | "giveaway";
export type RequiredRole = "all"|"subscriber"|"vip"|"moderator";
export const isRequiredRole=(v:unknown):v is RequiredRole=>v==="all"||v==="subscriber"||v==="vip"||v==="moderator";
export function roleMask(badges:readonly string[]):number {
  return (+badges.some(b=>b==="subscriber"||b==="founder")) |
    (+badges.includes("vip") << 1) | (+badges.includes("moderator") << 2);
}
export type RoundOptions={capacity:number;required_role:RequiredRole};
type AdminEntry={login:string;status:"waiting"|"left"|"called";joined_at:number};
export type Round = {
  id:string; kind:Kind; rehearsal:number; status:"draft"|"open"|"closed";
  title:string; rules:string; created_at:number; opened_at:number|null;
  deadline_at:number|null; closed_at:number|null;
};
export const commands = { "!kor":["game",true], "!kilep":["game",false],
  "!nyeremeny":["giveaway",true], "!visszavon":["giveaway",false] } as const;
export type Command = keyof typeof commands;
export const readCommand=(value:unknown):Command|null=>{
  if(typeof value!=="string"||value.length>30)return null;
  const command=value.trim().toLowerCase();
  return Object.hasOwn(commands,command)?command as Command:null;
};
export const isKind=(val:unknown):val is Kind=>val==="game"||val==="giveaway";
export const roundLimit=500;
export const retentionMs=30*24*60*60*1000;

const defaultOptions:RoundOptions={capacity:roundLimit,required_role:"all"};
const queueCounts=(waiting:number,capacity:number)=>({
  capacity,seatedCount:Math.min(waiting,capacity),waitlistCount:Math.max(0,waiting-capacity),
  availableSlots:Math.max(0,capacity-waiting)
});
// Signed native EventSub projection (0042), confined to this tenant/channel
// and the current open epoch. A newer online event supersedes an offline one.
// Unknown stream status is not inferred to be offline: the admin-open round controls it.
const latestStreamSql=`SELECT e.event_type FROM twitch_eventsub_events e
  WHERE e.site_id=r.site_id AND e.broadcaster_id=? AND e.event_type IN ('stream.online','stream.offline')
    AND e.occurred_at>=strftime('%Y-%m-%dT%H:%M:%fZ',r.opened_at/1000.0,'unixepoch')
    AND e.occurred_at<=? AND e.received_at<=?
  ORDER BY e.occurred_at DESC,CASE e.event_type WHEN 'stream.offline' THEN 0 ELSE 1 END,e.received_at DESC LIMIT 1`;
const streamArgs=(channelId:string,now:number,occurredAt=now)=>[channelId,new Date(occurredAt).toISOString(),new Date(now).toISOString()];
export async function currentRoundStreamState(db:D1Database,site:string,id:string,channelId:string,now:number){
  const row=await db.prepare(`SELECT (${latestStreamSql}) AS event_type FROM community_rounds r
    WHERE r.site_id=? AND r.id=? AND r.kind='game' AND r.rehearsal=0 AND r.status='open'`)
    .bind(...streamArgs(channelId,now),site,id).first<{event_type:string|null}>();
  return row?.event_type==="stream.offline"?"offline":row?.event_type==="stream.online"?"online":"unknown";
}
export async function fetchRound(db:D1Database,site:string,id:string){
  return db.prepare("SELECT * FROM community_rounds WHERE site_id=? AND id=?").bind(site,id).first<Round>();
}
export async function fetchAdminState(db:D1Database,site:string,kind:Kind,rehearsal:boolean,now:number){
  const round=await db.prepare(`SELECT * FROM community_rounds WHERE site_id=? AND kind=? AND rehearsal=?
    AND created_at>=? ORDER BY (status='open' AND (deadline_at IS NULL OR deadline_at>?)) DESC,
    created_at DESC, rowid DESC LIMIT 1`)
    .bind(site,kind,+rehearsal,now-retentionMs,now).first<Round>();
  if(!round)return {round:null,entries:[],draws:[]};
  const [entries,draws,options,snapshot]=await db.batch([
    db.prepare(`SELECT login,status,joined_at FROM community_entries
      WHERE round_id=? ORDER BY joined_at,participant_id LIMIT 500`).bind(round.id),
    db.prepare(`SELECT d.id,COALESCE(se.login,e.login) AS login,d.drawn_at,d.published_at,d.drawn_by,
      a.algorithm,a.seed,a.snapshot_digest,a.candidate_digest,a.candidate_count,a.selected_index,a.draw_number,a.published_by
      FROM community_draws d JOIN community_entries e ON e.round_id=d.round_id AND e.participant_id=d.participant_id
      LEFT JOIN community_giveaway_snapshot_entries se ON se.round_id=d.round_id AND se.participant_id=d.participant_id
      LEFT JOIN community_giveaway_draw_audit a ON a.draw_id=d.id
      WHERE d.round_id=? ORDER BY d.rowid DESC LIMIT 500`).bind(round.id),
    db.prepare("SELECT capacity,required_role FROM community_round_options WHERE round_id=?").bind(round.id),
    db.prepare("SELECT snapshot_id,closed_at,eligible_count FROM community_giveaway_snapshots WHERE round_id=?").bind(round.id)
  ]);
  const opt=(options.results[0] as RoundOptions|undefined)??defaultOptions;
  let waiting=0;
  const list=(entries.results as AdminEntry[]).map(entry=>{
    if(entry.status!=="waiting")return entry;
    waiting++;
    return kind==="game"?{...entry,queuePosition:waiting,placement:waiting<=opt.capacity?"seat":"waitlist"}:entry;
  });
  return {round,options:opt,entries:list,draws:draws.results,snapshot:snapshot.results[0]??null,
    ...(kind==="game"?{queue:queueCounts(waiting,opt.capacity)}:{})};
}
export function insertRound(db:D1Database,site:string,id:string,by:string,kind:Kind,rehearsal:boolean,title:string,rules:string,deadline:number|null,now:number,options:RoundOptions=defaultOptions){
  if(!Number.isSafeInteger(options.capacity)||options.capacity<1||options.capacity>roundLimit||
    !isRequiredRole(options.required_role)||kind==="giveaway"&&options.capacity!==roundLimit)throw Error("COMMUNITY_OPTIONS_INVALID");
  return db.batch([
    db.prepare(`INSERT INTO community_rounds
      (id,site_id,kind,rehearsal,title,rules,status,created_at,created_by,deadline_at)
      VALUES(?,?,?,?,?,?,'draft',?,?,?)`).bind(id,site,kind,+rehearsal,title,rules,now,by,deadline),
    db.prepare("INSERT INTO community_round_options(round_id,capacity,required_role) VALUES(?,?,?)")
      .bind(id,options.capacity,options.required_role)
  ]);
}
export async function openRound(db:D1Database,site:string,id:string,now:number){
  const [,r]=await db.batch([
    db.prepare(`UPDATE community_rounds SET status='closed',closed_at=deadline_at WHERE site_id=? AND status='open' AND deadline_at<=?`).bind(site,now),
    db.prepare(`UPDATE community_rounds SET status='open',opened_at=? WHERE site_id=? AND id=? AND status='draft'
      AND (deadline_at IS NULL OR deadline_at>?) AND NOT EXISTS (
       SELECT 1 FROM community_rounds c WHERE c.site_id=community_rounds.site_id AND c.kind=community_rounds.kind
       AND c.rehearsal=community_rounds.rehearsal AND c.status='open')`).bind(now,site,id,now)
  ]);
  return r.meta.changes===1;
}
// A closed giveaway can never reopen. Create the header and its eligible set
// in the same transaction, using the newly inserted snapshot ID as the only insert guard.
function snapshotStatements(db:D1Database,site:string,id:string,snapshotId:string):D1PreparedStatement[]{
  return [
    db.prepare(`INSERT INTO community_giveaway_snapshots(round_id,snapshot_id,closed_at,eligible_count)
      SELECT r.id,?,r.closed_at,(SELECT COUNT(*) FROM community_entries e WHERE e.round_id=r.id AND e.status='waiting')
      FROM community_rounds r WHERE r.site_id=? AND r.id=? AND r.kind='giveaway' AND r.status='closed'
      ON CONFLICT(round_id) DO NOTHING`).bind(snapshotId,site,id),
    db.prepare(`INSERT INTO community_giveaway_snapshot_entries(round_id,participant_id,login,joined_at)
      SELECT e.round_id,e.participant_id,e.login,e.joined_at FROM community_entries e
      JOIN community_giveaway_snapshots s ON s.round_id=e.round_id
      WHERE s.round_id=? AND s.snapshot_id=? AND e.status='waiting'`).bind(id,snapshotId)
  ];
}
export async function closeRound(db:D1Database,site:string,id:string,now:number){
  const [result]=await db.batch([
    db.prepare(`UPDATE community_rounds SET status='closed',closed_at=CASE WHEN deadline_at<=? THEN deadline_at ELSE ? END
      WHERE site_id=? AND id=? AND status='open'`).bind(now,now,site,id),
    ...snapshotStatements(db,site,id,crypto.randomUUID())
  ]);
  return result.meta.changes===1;
}
export async function reopenGameRound(db:D1Database,site:string,id:string,now:number,deadline:number){
  if(!Number.isSafeInteger(deadline)||deadline<=now||deadline>now+retentionMs)return false;
  const [,r]=await db.batch([
    db.prepare(`UPDATE community_rounds SET status='closed',closed_at=deadline_at
      WHERE site_id=? AND status='open' AND deadline_at<=?`).bind(site,now),
    db.prepare(`UPDATE community_rounds SET status='open',opened_at=?,deadline_at=?,closed_at=NULL
      WHERE site_id=? AND id=? AND kind='game' AND status='closed' AND opened_at IS NOT NULL AND created_at>=?
      AND NOT EXISTS(SELECT 1 FROM community_rounds c WHERE c.site_id=community_rounds.site_id
      AND c.kind='game' AND c.rehearsal=community_rounds.rehearsal AND c.status='open')`).bind(now,deadline,site,id,now-retentionMs)
  ]);
  return r.meta.changes===1;
}
export async function nextPlayer(db:D1Database,site:string,id:string,expected?:{login:string;joinedAt:number}){
  const r=await db.prepare(`UPDATE community_entries SET status='called' WHERE rowid=(
    SELECT e.rowid FROM community_entries e JOIN community_rounds r ON r.id=e.round_id
    WHERE r.site_id=? AND r.id=? AND r.kind='game' AND r.opened_at IS NOT NULL AND e.status='waiting'
    ORDER BY e.joined_at,e.participant_id LIMIT 1)
    AND (? IS NULL OR (login=? AND joined_at=?)) RETURNING login`).bind(site,id,expected?.login??null,expected?.login??null,expected?.joinedAt??null).first<{login:string}>();
  return r?.login??null;
}
/** Managed admin's exact round transition. The caller constructs the internal
 * observation/authorization SQL fence; no browser field is interpolated as SQL.
 * These are the canonical game states used by open/close/reopen/next above.
 * Unlike legacy maintenance helpers, this path never sweeps other rounds. */
export type ManagedCommunityQueueTransition="next"|"pause"|"resume";
export async function applyManagedCommunityQueueTransition(db:D1Database,site:string,id:string,action:ManagedCommunityQueueTransition,now:number,headId:string|null,fence:{sql:string;values:readonly (string|number|null)[]}){
  if(action==="next"){
    if(headId===null)return false;
    const result=await db.prepare(`UPDATE community_entries SET status='called' WHERE round_id=? AND participant_id=? AND status='waiting'
      AND EXISTS(SELECT 1 FROM community_rounds r WHERE r.id=community_entries.round_id AND r.site_id=? AND r.kind='game' AND r.rehearsal=0 AND r.status='open'
      AND r.opened_at<=? AND (r.deadline_at IS NULL OR r.deadline_at>?) AND community_entries.participant_id=(SELECT e.participant_id FROM community_entries e WHERE e.round_id=r.id AND e.status='waiting' ORDER BY e.joined_at,e.participant_id LIMIT 1)) AND (${fence.sql}) RETURNING 1 AS changed`)
      .bind(id,headId,site,now,now,...fence.values).first<{changed:number}>();
    return result?.changed===1;
  }
  if(action==="pause"){
    const result=await db.prepare(`UPDATE community_rounds SET status='closed',closed_at=CASE WHEN deadline_at<=? THEN deadline_at ELSE ? END
      WHERE site_id=? AND id=? AND kind='game' AND rehearsal=0 AND status='open' AND opened_at<=? AND (${fence.sql}) RETURNING 1 AS changed`)
      .bind(now,now,site,id,now,...fence.values).first<{changed:number}>();
    return result?.changed===1;
  }
  if(action!=="resume")return false;
  // Reopening retains every entry, including previously called/left viewers;
  // no resetting, snapshot or public publication is implied. A newer open
  // round, even expired, is never swept to make this operation succeed.
  const result=await db.prepare(`UPDATE community_rounds SET status='open',opened_at=?,deadline_at=?,closed_at=NULL
    WHERE site_id=? AND id=? AND kind='game' AND rehearsal=0 AND status='closed' AND opened_at<? AND created_at>=?
    AND NOT EXISTS(SELECT 1 FROM community_rounds r WHERE r.site_id=community_rounds.site_id AND r.kind='game' AND r.rehearsal=0 AND r.status='open')
    AND (${fence.sql}) RETURNING 1 AS changed`)
    .bind(now,now+6*60*60*1000,site,id,now,now-retentionMs,...fence.values).first<{changed:number}>();
  return result?.changed===1;
}
const toHex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const hash=async (value:unknown)=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value))));
type FrozenEntry={participant_id:string;login:string;joined_at:number};
type Snapshot={snapshot_id:string;eligible_count:number};
/** Reproducible, unbiased selection over the frozen, sorted eligible list.
 * Seed is generated only by the server; stored with the result for replayable audits.
 * This is transparency after the draw, not a public precommitment/randomness beacon. */
export async function auditedDrawIndex(seed:string,snapshotDigest:string,candidateDigest:string,drawNumber:number,count:number){
  if(count<1||count>roundLimit||!Number.isSafeInteger(count))throw Error("COMMUNITY_DRAW_COUNT_INVALID");
  const limit=Math.floor(2**32/count)*count;
  for(let counter=0;counter<32;counter++){
    const bytes=await hash([seed,snapshotDigest,candidateDigest,drawNumber,counter]);
    const n=new DataView(bytes.buffer).getUint32(0);
    if(n<limit)return n%count;
  }
  throw Error("COMMUNITY_DRAW_ENTROPY_UNAVAILABLE");
}
export async function drawWinner(db:D1Database,site:string,id:string,by:string,now:number,expectedDraws:number){
  if(!Number.isSafeInteger(expectedDraws)||expectedDraws<0||expectedDraws>=roundLimit)return false;
  await db.batch([
    db.prepare(`UPDATE community_rounds SET status='closed',closed_at=deadline_at
      WHERE site_id=? AND id=? AND status='open' AND deadline_at<=?`).bind(site,id,now),
    ...snapshotStatements(db,site,id,crypto.randomUUID())
  ]);
  const [head,entries,draws]=await db.batch([
    db.prepare(`SELECT s.snapshot_id,s.eligible_count FROM community_giveaway_snapshots s
      JOIN community_rounds r ON r.id=s.round_id WHERE s.round_id=? AND r.site_id=? AND r.kind='giveaway' AND r.status='closed'`).bind(id,site),
    db.prepare(`SELECT e.participant_id,e.login,e.joined_at FROM community_giveaway_snapshot_entries e
      JOIN community_rounds r ON r.id=e.round_id WHERE r.id=? AND r.site_id=? ORDER BY e.participant_id LIMIT 501`).bind(id,site),
    db.prepare(`SELECT d.participant_id FROM community_draws d JOIN community_rounds r ON r.id=d.round_id
      WHERE r.id=? AND r.site_id=? LIMIT 501`).bind(id,site)
  ]);
  const snapshot=head.results[0] as Snapshot|undefined;
  const frozen=entries.results as FrozenEntry[];
  if(!snapshot||frozen.length!==snapshot.eligible_count||frozen.length>roundLimit||draws.results.length!==expectedDraws)return false;
  const previous=new Set((draws.results as {participant_id:string}[]).map(d=>d.participant_id));
  const candidates=frozen.filter(e=>!previous.has(e.participant_id));
  if(!candidates.length)return false;
  const snapshotDigest=toHex(await hash(frozen.map(e=>[e.participant_id,e.login,e.joined_at])));
  const candidateDigest=toHex(await hash(candidates.map(e=>e.participant_id)));
  const seed=toHex(crypto.getRandomValues(new Uint8Array(32))),drawNumber=expectedDraws+1;
  const selectedIndex=await auditedDrawIndex(seed,snapshotDigest,candidateDigest,drawNumber,candidates.length);
  const drawId=crypto.randomUUID();
  const [r]=await db.batch([
    db.prepare(`INSERT INTO community_draws(id,round_id,participant_id,drawn_at,drawn_by)
      SELECT ?,s.round_id,e.participant_id,?,? FROM community_giveaway_snapshots s
      JOIN community_rounds r ON r.id=s.round_id JOIN community_giveaway_snapshot_entries e ON e.round_id=s.round_id
      WHERE r.site_id=? AND r.id=? AND r.kind='giveaway' AND r.status='closed' AND s.snapshot_id=?
        AND e.participant_id=? AND (SELECT COUNT(*) FROM community_draws d WHERE d.round_id=r.id)=?
        AND NOT EXISTS(SELECT 1 FROM community_draws d WHERE d.round_id=r.id AND d.participant_id=e.participant_id)`)
      .bind(drawId,now,by,site,id,snapshot.snapshot_id,candidates[selectedIndex]!.participant_id,expectedDraws),
    db.prepare(`INSERT INTO community_giveaway_draw_audit(draw_id,round_id,draw_number,algorithm,seed,snapshot_digest,candidate_digest,candidate_count,selected_index)
      SELECT id,round_id,?,'sha256-rejection-v1',?,?,?,?,? FROM community_draws WHERE id=?`)
      .bind(drawNumber,seed,snapshotDigest,candidateDigest,candidates.length,selectedIndex,drawId)
  ]);
  return r.meta.changes===1;
}
export async function publishWinner(db:D1Database,site:string,id:string,now:number,expectedDrawId:string,by:string){
  const [,r]=await db.batch([
    db.prepare(`UPDATE community_giveaway_draw_audit SET published_by=? WHERE draw_id=?
      AND published_by IS NULL AND EXISTS(SELECT 1 FROM community_draws d JOIN community_rounds r ON r.id=d.round_id
      WHERE d.id=community_giveaway_draw_audit.draw_id AND d.published_at IS NULL AND r.site_id=? AND r.id=? AND r.kind='giveaway' AND r.rehearsal=0
      AND r.status='closed' AND d.rowid=(SELECT MAX(rowid) FROM community_draws WHERE round_id=r.id))`).bind(by,expectedDrawId,site,id),
    db.prepare(`UPDATE community_draws SET published_at=? WHERE rowid=(
      SELECT d.rowid FROM community_draws d JOIN community_rounds r ON r.id=d.round_id
       WHERE r.site_id=? AND r.id=? AND r.kind='giveaway' AND r.rehearsal=0 AND r.status='closed'
       ORDER BY d.rowid DESC LIMIT 1) AND published_at IS NULL AND id=?
       AND EXISTS(SELECT 1 FROM community_giveaway_draw_audit a WHERE a.draw_id=community_draws.id AND a.published_by=?)`)
      .bind(now,site,id,expectedDrawId,by)
  ]);
  return r.meta.changes===1;
}
export async function fetchPublicState(db:D1Database,site:string,kind:Kind,now:number,channelId?:string){
  const round=await db.prepare(`SELECT id,title,rules,deadline_at,status,opened_at
   FROM community_rounds WHERE site_id=? AND kind=? AND rehearsal=0 AND opened_at IS NOT NULL
   AND opened_at>=? ORDER BY (status='open') DESC, opened_at DESC, rowid DESC LIMIT 1`)
   .bind(site,kind,now-retentionMs).first<Round>();
  if(!round)return null;
  const [count,winner,options,snapshot]=await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM community_entries WHERE round_id=? AND status='waiting'`).bind(round.id),
    db.prepare(`SELECT COALESCE(se.login,e.login) AS login FROM community_draws d JOIN community_entries e
      ON e.round_id=d.round_id AND e.participant_id=d.participant_id
      LEFT JOIN community_giveaway_snapshot_entries se ON se.round_id=d.round_id AND se.participant_id=d.participant_id
      WHERE d.round_id=? AND d.published_at IS NOT NULL ORDER BY d.rowid DESC LIMIT 1`).bind(round.id),
    db.prepare("SELECT capacity,required_role FROM community_round_options WHERE round_id=?").bind(round.id),
    db.prepare("SELECT eligible_count FROM community_giveaway_snapshots WHERE round_id=?").bind(round.id)
  ]);
  const opt=(options.results[0] as RoundOptions|undefined)??defaultOptions;
  const waiting=Number((count.results[0] as {n?:number}|undefined)?.n??0);
  const streamState=channelId&&kind==="game"?await currentRoundStreamState(db,site,round.id,channelId,now):undefined;
  return {title:round.title,rules:round.rules,deadline:round.deadline_at,
    state:round.status==="open"&&(!round.deadline_at||round.deadline_at>now)?streamState==="offline"?"paused":"open":"closed",
    ...(streamState?{streamState}:{}),
    count:kind==="giveaway"?Number((snapshot.results[0] as {eligible_count:number}|undefined)?.eligible_count??waiting):waiting,
    requiredRole:opt.required_role,...(kind==="game"?queueCounts(waiting,opt.capacity):{}),
    winner:kind==="giveaway"?(winner.results[0] as {login?:string}|undefined)?.login??null:null};
}
type ParticipationState="open"|"closed"|"paused";
type ViewerStatus="not_joined"|"waiting"|"left"|"called";
type QueueCounts=ReturnType<typeof queueCounts>;
type ViewerState={state:ParticipationState;status:ViewerStatus;position:number|null;roleAllowed:boolean;count:number;queue:QueueCounts|null};
type ViewerRow={status:string;opened_at:number;deadline_at:number|null;capacity:number;required_role:RequiredRole;participant_status:ViewerStatus|null;
  position:number|null;waiting_count:number;eligible_count:number|null;stream_type:string|null;participant_event_at:number|null};
const roleBit=(role:RequiredRole)=>({all:0,subscriber:1,vip:2,moderator:4}[role]);
function projectedPhase(row:{status:string;deadline_at:number|null;stream_type:string|null},now:number,channelReady:boolean):ParticipationState{
  return row.status!=="open"||(row.deadline_at!==null&&row.deadline_at<=now)?"closed":
    !channelReady||row.stream_type==="stream.offline"?"paused":"open";
}
const boundedCount=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=roundLimit;
const latestRoundSql=`SELECT r.id FROM community_rounds r WHERE r.site_id=? AND r.kind=? AND r.rehearsal=0
  AND r.opened_at IS NOT NULL AND r.opened_at>=? ORDER BY (r.status='open') DESC,r.opened_at DESC,r.rowid DESC LIMIT 1`;
/** Private, viewer-scoped query. Only aggregate counts and the requester's own
 * rank/status survive; no other participants' IDs/logins ever leave the SQL. */
export async function readCommunityViewerState(db:D1Database,site:string,kind:Kind,userId:string,channelId:string,badges:readonly string[],now:number):Promise<ViewerState|null>{
  const query=viewerStateQuery(site,kind,userId,channelId,now);
  const row=await db.prepare(query.sql).bind(...query.args).first<ViewerRow>();
  return projectViewerState(row,kind,badges,now);
}
function viewerStateQuery(site:string,kind:Kind,userId:string,channelId:string,now:number,target?:string){
  const sql=`SELECT r.status,r.opened_at,r.deadline_at,COALESCE(o.capacity,${roundLimit}) AS capacity,
    COALESCE(o.required_role,'all') AS required_role,e.status AS participant_status,e.event_at AS participant_event_at,
    CASE WHEN e.status='waiting' THEN 1+(SELECT COUNT(*) FROM community_entries q
      WHERE q.round_id=r.id AND q.status='waiting' AND (q.joined_at<e.joined_at OR (q.joined_at=e.joined_at AND q.participant_id<e.participant_id))) ELSE NULL END AS position,
    (SELECT COUNT(*) FROM community_entries q WHERE q.round_id=r.id AND q.status='waiting') AS waiting_count,
    gs.eligible_count,CASE WHEN r.kind='game' THEN (${latestStreamSql}) ELSE NULL END AS stream_type
    FROM community_rounds r LEFT JOIN community_round_options o ON o.round_id=r.id
    LEFT JOIN community_entries e ON e.round_id=r.id AND e.participant_id=?
    LEFT JOIN community_giveaway_snapshots gs ON gs.round_id=r.id
    WHERE r.id=(${latestRoundSql})${target===undefined?"":" AND r.id=? AND r.status='open' AND r.opened_at<=? AND (r.deadline_at IS NULL OR r.deadline_at>?)"}`;
  return {sql,args:[...streamArgs(channelId,now),userId,site,kind,now-retentionMs,...(target===undefined?[]:[target,now,now])]};
}
function projectViewerState(row:ViewerRow|null,kind:Kind,badges:readonly string[],now:number):ViewerState|null{
  if(!row||!boundedCount(row.capacity)||row.capacity<1||!boundedCount(row.waiting_count)||
      !isRequiredRole(row.required_role)||row.position!==null&&(!boundedCount(row.position)||row.position<1||row.position>row.waiting_count)||
      row.eligible_count!==null&&!boundedCount(row.eligible_count))return null;
  const status=row.participant_status;
  if(status!==null&&status!=="waiting"&&status!=="left"&&status!=="called")return null;
  const bit=roleBit(row.required_role);
  return {state:projectedPhase(row,now,true),status:status??"not_joined",position:row.position,
    roleAllowed:(roleMask(badges)&bit)===bit,count:kind==="giveaway"?row.eligible_count??row.waiting_count:row.waiting_count,
    queue:kind==="game"?queueCounts(row.waiting_count,row.capacity):null};
}
/** Exact, current live-round read only; never falls back to another round.
 * The managed caller binds the opaque proof to its own signed viewer and
 * activation; the final claim compares the same canonical projection in SQL. */
export type QueueOperation="position"|"join"|"leave";
export type TargetedCommunityQueueProof=Readonly<{siteId:string;channelId:string;roundId:string;userId:string;operation:QueueOperation;state:ViewerState;kind?:"giveaway"}>;
const queueProofs=new WeakMap<TargetedCommunityQueueProof,{row:ViewerRow;badges:readonly string[]}>();
export async function readTargetedCommunityQueue(db:D1Database,siteId:string,channelId:string,roundId:string,userId:string,badges:readonly string[],now:number,operation:QueueOperation="position",kind:Kind="game"):Promise<TargetedCommunityQueueProof|null>{
  const query=viewerStateQuery(siteId,kind,userId,channelId,now,roundId);
  const row=await db.prepare(query.sql).bind(...query.args).first<ViewerRow>();
  const state=projectViewerState(row,kind,badges,now);
  if(!row||!state||(operation!=="leave"&&!state.roleAllowed)||state.state==="closed"||operation==="join"&&state.state!=="open"||kind==="game"&&!state.queue||kind==="giveaway"&&(row.required_role!=="all"||row.capacity!==roundLimit||row.deadline_at===null||row.eligible_count!==null))return null;
  if(state.queue)Object.freeze(state.queue);Object.freeze(state);
  const proof=Object.freeze({siteId,channelId,roundId,userId,operation,state,...(kind==="giveaway"?{kind:"giveaway" as const}:{})});
  queueProofs.set(proof,{row,badges:Object.freeze([...badges])});return proof;
}
export function targetedCommunityQueueFence(proof:TargetedCommunityQueueProof,now:number){
  const row=queueProofs.get(proof)?.row;
  if(!row)return {sql:"0",args:[] as readonly unknown[]};
  const query=viewerStateQuery(proof.siteId,proof.kind??"game",proof.userId,proof.channelId,now,proof.roundId);
  // Compare only the bounded projection, not names, rules, winner or a list
  // of participants. NULL-safe equality handles absent viewers/deadlines.
  const columns=["status","opened_at","deadline_at","capacity","required_role","participant_status","position","waiting_count","eligible_count","stream_type","participant_event_at"] as const;
  return {sql:`EXISTS(WITH queue_state AS MATERIALIZED(${query.sql}) SELECT 1 FROM queue_state WHERE ${columns.map(c=>c+" IS ?").join(" AND ")})`,
    args:[...query.args,...columns.map(c=>row[c])]};
}
export type CommunitySlotProjection={
  game:({state:ParticipationState;count:number}&QueueCounts)|null;
  giveaway:{state:ParticipationState;count:number}|null;
};
/** Compact OBS projection: a single, bounded aggregate query, no titles,
 * rules, participant/winner identities, draw data, IDs or unapproved rounds. */
export async function readCommunitySlotProjection(db:D1Database,site:string,channelId:string|null,giveawaysEnabled:boolean,now:number):Promise<CommunitySlotProjection>{
  const rows=await db.prepare(`SELECT r.kind,r.status,r.deadline_at,COALESCE(o.capacity,${roundLimit}) AS capacity,
    (SELECT COUNT(*) FROM community_entries q WHERE q.round_id=r.id AND q.status='waiting') AS waiting_count,
    gs.eligible_count,CASE WHEN r.kind='game' THEN (${latestStreamSql}) ELSE NULL END AS stream_type
    FROM community_rounds r LEFT JOIN community_round_options o ON o.round_id=r.id
    LEFT JOIN community_giveaway_snapshots gs ON gs.round_id=r.id
    WHERE r.id=(${latestRoundSql}) OR (?=1 AND r.id=(${latestRoundSql}))`).bind(...streamArgs(channelId??"",now),site,"game",now-retentionMs,+giveawaysEnabled,site,"giveaway",now-retentionMs)
    .all<{kind:Kind;status:string;deadline_at:number|null;capacity:number;waiting_count:number;eligible_count:number|null;stream_type:string|null}>();
  const out:CommunitySlotProjection={game:null,giveaway:null};
  for(const row of rows.results){
    if(!boundedCount(row.capacity)||row.capacity<1||!boundedCount(row.waiting_count)||row.eligible_count!==null&&!boundedCount(row.eligible_count))continue;
    const state=projectedPhase(row,now,channelId!==null);
    if(row.kind==="game")out.game={state,count:row.waiting_count,...queueCounts(row.waiting_count,row.capacity)};
    else if(row.kind==="giveaway"&&giveawaysEnabled)out.giveaway={state,count:row.eligible_count??row.waiting_count};
  }
  return out;
}
/** Optional chatbot guard is used only by the verified chatbot adapter. It keeps
 * the existing round/receipt transaction atomic with the active bot revision. */
export type ChatbotCommunityGuard = { subscriptionId:string; channelId:string; botId:string; activeRevision:number; deliveryId:string; callback:string; workspaceUpdatedAt?:number; botConnectionId?:string; channelConnectionId?:string; execution?:PrivateChatbotExecutionBinding };
type EntryEvent={ site:string; command:Command; id:string; login:string; at:number; now:number; rehearsal:boolean; receipt:string; roundId?:string; chatbotGuard?:ChatbotCommunityGuard; verifiedRoleMask?:number; verifiedBroadcasterId?:string };
// Single canonical join/leave mutation used by the private bridge and the
// exact managed claim batch. The caller supplies only server-built predicates.
function prepareParticipantApply(db:D1Database,v:Pick<EntryEvent,"id"|"login"|"at"|"now">,join:boolean,gate:string,args:readonly unknown[],liveChannel:string|undefined,verifiedRoleMask:number){
  const streamGate=liveChannel?`AND COALESCE((${latestStreamSql}),'unknown')<>'stream.offline'
    AND COALESCE((${latestStreamSql}),'unknown')<>'stream.offline'`:"";
  return join?db.prepare(`INSERT INTO community_entries(round_id,participant_id,login,status,joined_at,event_at)
    SELECT r.id,?,?,'waiting',?,? FROM community_rounds r WHERE ${gate}
    AND ((SELECT COUNT(*) FROM community_entries WHERE round_id=r.id)<${roundLimit}
      OR EXISTS(SELECT 1 FROM community_entries WHERE round_id=r.id AND participant_id=?))
    AND (COALESCE((SELECT CASE required_role WHEN 'all' THEN 0 WHEN 'subscriber' THEN 1 WHEN 'vip' THEN 2
      WHEN 'moderator' THEN 4 ELSE 8 END FROM community_round_options WHERE round_id=r.id),0) & ?)
      =COALESCE((SELECT CASE required_role WHEN 'all' THEN 0 WHEN 'subscriber' THEN 1 WHEN 'vip' THEN 2
      WHEN 'moderator' THEN 4 ELSE 8 END FROM community_round_options WHERE round_id=r.id),0)
    ${streamGate}
    ON CONFLICT(round_id,participant_id) DO UPDATE SET status='waiting',login=excluded.login,
      joined_at=excluded.joined_at,event_at=excluded.event_at
    WHERE community_entries.status='left' AND community_entries.event_at < excluded.event_at`)
    .bind(v.id,v.login,v.at,v.at,...args,v.id,verifiedRoleMask&7,...(liveChannel?[...streamArgs(liveChannel,v.now),...streamArgs(liveChannel,v.now,Math.min(v.at,v.now))]:[])):
    db.prepare(`INSERT INTO community_entries(round_id,participant_id,login,status,joined_at,event_at)
      SELECT r.id,?,?,'left',?,? FROM community_rounds r WHERE ${gate}
      AND ((SELECT COUNT(*) FROM community_entries WHERE round_id=r.id)<${roundLimit}
        OR EXISTS(SELECT 1 FROM community_entries WHERE round_id=r.id AND participant_id=?))
      ON CONFLICT(round_id,participant_id) DO UPDATE SET status='left',event_at=excluded.event_at
      WHERE community_entries.status<>'called' AND community_entries.event_at < excluded.event_at`)
      .bind(v.id,v.login,v.at,v.at,...args,v.id);
}
// Managed queue mutations reuse the canonical participant transition, but
// only after a one-shot managed send claim in the SAME atomic D1 batch.
// No arbitrary query/guard is accepted from callers.
type ClaimedQueueReservation={siteId:string;channelUserId:string;userId:string;messageId:string;deliveryId:string;nonce:string;commandId:string;attemptId:string;activationVersion:number;draftRevision:number;reservedAtMs:number;leaseUntilMs:number};
export function managedCommunityMutationBatch(db:D1Database,proof:TargetedCommunityQueueProof,r:ClaimedQueueReservation,login:string,occurredAt:number,now:number){
  const trusted=queueProofs.get(proof),row=trusted?.row;
  if(!trusted||!row||proof.operation==="position"||proof.siteId!==r.siteId||proof.channelId!==r.channelUserId||proof.userId!==r.userId||
    !/^[A-Za-z0-9_]{1,25}$/u.test(login)||!Number.isSafeInteger(occurredAt)||occurredAt<row.opened_at||occurredAt>now||
    !Number.isSafeInteger(now)||now<r.reservedAtMs||now>=r.leaseUntilMs||
    !/^[-a-zA-Z0-9_]{1,128}$/u.test(r.messageId)||!/^[-a-zA-Z0-9_]{1,128}$/u.test(r.deliveryId))return null;
  const deliveryReceipt="delivery:"+r.deliveryId;
  // Also recognize the private bridge receipt namespaces during migration.
  const dedup="NOT EXISTS(SELECT 1 FROM community_chat_receipts WHERE site_id=? AND message_id IN (?,?))";
  const dedupArgs=[r.siteId,r.messageId,deliveryReceipt];
  const claim=`EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND channel_user_id=? AND message_id=? AND delivery_id=? AND nonce=? AND command_id=? AND attempt_id=? AND activation_version=? AND draft_revision=? AND user_id=? AND reserved_at_ms=? AND lease_until_ms=? AND occurred_at_ms=? AND state='sending' AND lease_until_ms>?)`;
  const claimArgs=[r.siteId,r.channelUserId,r.messageId,r.deliveryId,r.nonce,r.commandId,r.attemptId,r.activationVersion,r.draftRevision,r.userId,r.reservedAtMs,r.leaseUntilMs,occurredAt,now];
  const kind=proof.kind??"game";
  if(kind==="giveaway"&&(row.required_role!=="all"||row.capacity!==roundLimit||row.deadline_at===null||row.eligible_count!==null))return null;
  const freeGiveaway=kind==="giveaway"?" AND r.deadline_at IS NOT NULL AND COALESCE((SELECT required_role FROM community_round_options WHERE round_id=r.id),'all')='all' AND COALESCE((SELECT capacity FROM community_round_options WHERE round_id=r.id),500)=500 AND NOT EXISTS(SELECT 1 FROM community_giveaway_snapshots WHERE round_id=r.id)":"";
  const gate=`r.site_id=? AND r.kind=? AND r.rehearsal=0 AND r.id=? AND r.status='open' AND r.opened_at=? AND r.opened_at<=? AND (r.deadline_at IS NULL OR r.deadline_at>?)${freeGiveaway} AND ${dedup} AND ${claim}`;
  const args=[r.siteId,kind,proof.roundId,row.opened_at,occurredAt,now,...dedupArgs,...claimArgs];
  const apply=prepareParticipantApply(db,{id:r.userId,login:login.toLowerCase(),at:occurredAt,now},proof.operation==="join",gate,args,kind==="game"?r.channelUserId:undefined,roleMask(trusted.badges));
  const consume=db.prepare(`INSERT INTO community_chat_receipts(site_id,message_id,expires_at)
      SELECT ?,ids.id,? FROM (SELECT ? AS id UNION ALL SELECT ?) ids
      WHERE EXISTS(SELECT 1 FROM community_rounds r WHERE ${gate}) RETURNING message_id`)
    .bind(r.siteId,now+60*60*1000,r.messageId,deliveryReceipt,...args);
  const post=viewerStateQuery(proof.siteId,proof.kind??"game",proof.userId,proof.channelId,now,proof.roundId);
  const read=db.prepare(post.sql).bind(...post.args);
  return {dedup,dedupArgs,statements:[apply,consume,read],project(result:D1Result<unknown>):ViewerState|null{
    const value=(result.results?.[0]??null) as ViewerRow|null;
    return projectViewerState(value,kind,trusted.badges,now);
  }};
}
export async function receiveParticipant(db:D1Database,v:EntryEvent){
  const [kind,join]=commands[v.command];
  // The target round, deadline and idempotence predicates are evaluated by D1, not the client.
  // Legacy chat message IDs exclude ':', so the namespaced signed delivery receipt cannot collide.
  const deliveryReceipt=v.chatbotGuard ? `delivery:${v.chatbotGuard.deliveryId}` : null;
  const execution=v.chatbotGuard?.execution;
  if(execution&&(execution.siteId!==v.site||execution.subscriptionId!==v.chatbotGuard?.subscriptionId||execution.broadcasterId!==v.chatbotGuard?.channelId||execution.botId!==v.chatbotGuard?.botId||execution.revision!==v.chatbotGuard?.activeRevision))return false;
  const fence=execution?privateExecutionFence(execution):null;
  const gate=`r.site_id=? AND r.kind=? AND r.rehearsal=? AND r.status='open'
    AND r.opened_at<=? AND (r.deadline_at IS NULL OR r.deadline_at>?) AND (? IS NULL OR r.id=?)
    AND NOT EXISTS(SELECT 1 FROM community_chat_receipts WHERE site_id=? AND message_id=?)${v.chatbotGuard ? `
    AND NOT EXISTS(SELECT 1 FROM community_chat_receipts WHERE site_id=? AND message_id=?)
    AND EXISTS(SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s ON s.site_id=c.site_id
      JOIN bot_connections b ON b.site_id=s.site_id
      JOIN site_twitch_connections t ON t.site_id=s.site_id AND t.broadcaster_id=s.broadcaster_id
      WHERE c.site_id=r.site_id AND c.paused=0 AND c.active_revision=? AND c.active_json IS NOT NULL
      AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND s.status='enabled'
      AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND b.status='connected'
      AND t.status='connected'${v.chatbotGuard.workspaceUpdatedAt!==undefined?" AND c.updated_at=? AND b.id=? AND t.id=?":""})${fence?" AND "+fence.sql:""}` : ""}`;
  const args=[v.site,kind,+v.rehearsal,v.at,v.now,v.roundId??null,v.roundId??null,v.site,v.receipt,
    ...(v.chatbotGuard ? [v.site,deliveryReceipt,v.chatbotGuard.activeRevision,v.chatbotGuard.subscriptionId,v.chatbotGuard.channelId,v.chatbotGuard.botId,v.chatbotGuard.callback,
      ...(v.chatbotGuard.workspaceUpdatedAt!==undefined?[v.chatbotGuard.workspaceUpdatedAt,v.chatbotGuard.botConnectionId??null,v.chatbotGuard.channelConnectionId??null]:[]),...(fence?.args??[])] : [])];
  const liveChannel=!v.rehearsal&&kind==="game"?(v.chatbotGuard?.channelId??v.verifiedBroadcasterId):undefined;
  const apply=prepareParticipantApply(db,v,join,gate,args,liveChannel,(v.chatbotGuard||v.rehearsal)?v.verifiedRoleMask??0:0);
  const receiptStatement=deliveryReceipt===null ? db.prepare(`INSERT OR IGNORE INTO community_chat_receipts (site_id,message_id,expires_at)
      SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM community_rounds r WHERE ${gate})`)
      .bind(v.site,v.receipt,v.now+60*60*1000,...args) :
    db.prepare(`INSERT OR IGNORE INTO community_chat_receipts (site_id,message_id,expires_at)
      SELECT ?,ids.id,? FROM (SELECT ? AS id UNION ALL SELECT ?) ids
      WHERE EXISTS(SELECT 1 FROM community_rounds r WHERE ${gate})`)
      .bind(v.site,v.now+60*60*1000,v.receipt,deliveryReceipt,...args);
  const [r]=await db.batch([apply,receiptStatement]);
  return r.meta.changes===1;
}

// Only invoked when retention has separately been approved and activated.
export async function maintainCommunityRetention(db:D1Database,site:string,now:number){
  await db.prepare(`UPDATE community_rounds SET status='closed',closed_at=deadline_at
    WHERE site_id=? AND status='open' AND deadline_at<=?`).bind(site,now).run();
  const rows=await db.prepare(`SELECT id FROM community_rounds WHERE site_id=? AND status<>'open'
    AND COALESCE(closed_at,created_at)<? ORDER BY created_at LIMIT 24`).bind(site,now-retentionMs).all<{id:string}>();
  const ids=rows.results.map(row=>row.id),ops:D1PreparedStatement[]=[];
  if(ids.length){
    const list=ids.map(()=>"?").join(",");
    for (const table of ["community_giveaway_draw_audit","community_giveaway_snapshot_entries","community_giveaway_snapshots","community_round_options","community_draws","community_entries"] as const){
      ops.push(db.prepare(`DELETE FROM ${table} WHERE round_id IN (${list})`).bind(...ids));
    }
    ops.push(db.prepare(`DELETE FROM community_rounds WHERE site_id=? AND id IN (${list})`).bind(site,...ids));
  }
  ops.push(db.prepare(`DELETE FROM community_chat_receipts WHERE rowid IN (SELECT rowid FROM community_chat_receipts
    WHERE site_id=? AND expires_at<? ORDER BY expires_at LIMIT 2000)`).bind(site,now));
  await db.batch(ops);
}
