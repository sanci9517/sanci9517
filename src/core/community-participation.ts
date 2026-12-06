export type Kind = "game" | "giveaway";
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

export async function fetchRound(db:D1Database,site:string,id:string){
  return db.prepare("SELECT * FROM community_rounds WHERE site_id=? AND id=?").bind(site,id).first<Round>();
}
export async function fetchAdminState(db:D1Database,site:string,kind:Kind,rehearsal:boolean,now:number){
  const round=await db.prepare(`SELECT * FROM community_rounds WHERE site_id=? AND kind=? AND rehearsal=?
    AND created_at>=? ORDER BY (status='open' AND (deadline_at IS NULL OR deadline_at>?)) DESC,
    created_at DESC, rowid DESC LIMIT 1`)
    .bind(site,kind,+rehearsal,now-retentionMs,now).first<Round>();
  if(!round)return {round:null,entries:[],draws:[]};
  const [entries,draws]=await db.batch([
    db.prepare(`SELECT login,status,joined_at FROM community_entries
      WHERE round_id=? ORDER BY joined_at,participant_id LIMIT 500`).bind(round.id),
    db.prepare(`SELECT d.id,e.login,d.drawn_at,d.published_at FROM community_draws d
      JOIN community_entries e ON e.round_id=d.round_id AND e.participant_id=d.participant_id
      WHERE d.round_id=? ORDER BY d.rowid DESC LIMIT 500`).bind(round.id)
  ]);
  return {round,entries:entries.results,draws:draws.results};
}
export function insertRound(db:D1Database,site:string,id:string,by:string,kind:Kind,rehearsal:boolean,title:string,rules:string,deadline:number|null,now:number){
  return db.prepare(`INSERT INTO community_rounds
    (id,site_id,kind,rehearsal,title,rules,status,created_at,created_by,deadline_at)
    VALUES(?,?,?,?,?,?,'draft',?,?,?)`).bind(id,site,kind,+rehearsal,title,rules,now,by,deadline).run();
}
export async function openRound(db:D1Database,site:string,id:string,now:number){
  const [,r]=await db.batch([
    db.prepare(`UPDATE community_rounds SET status='closed',closed_at=? WHERE site_id=? AND status='open' AND deadline_at<=?`).bind(now,site,now),
    db.prepare(`UPDATE community_rounds SET status='open',opened_at=? WHERE site_id=? AND id=? AND status='draft'
      AND (deadline_at IS NULL OR deadline_at>?) AND NOT EXISTS (
       SELECT 1 FROM community_rounds c WHERE c.site_id=community_rounds.site_id AND c.kind=community_rounds.kind
       AND c.rehearsal=community_rounds.rehearsal AND c.status='open')`).bind(now,site,id,now)
  ]);
  return r.meta.changes===1;
}
export async function closeRound(db:D1Database,site:string,id:string,now:number){
  return (await db.prepare(`UPDATE community_rounds SET status='closed',closed_at=?
    WHERE site_id=? AND id=? AND status='open'`).bind(now,site,id).run()).meta.changes===1;
}
export async function nextPlayer(db:D1Database,site:string,id:string){
  const r=await db.prepare(`UPDATE community_entries SET status='called' WHERE rowid=(
    SELECT e.rowid FROM community_entries e JOIN community_rounds r ON r.id=e.round_id
    WHERE r.site_id=? AND r.id=? AND r.kind='game' AND r.opened_at IS NOT NULL AND e.status='waiting'
    ORDER BY e.joined_at,e.participant_id LIMIT 1) RETURNING login`).bind(site,id).first<{login:string}>();
  return r?.login??null;
}
// Serialized in a single D1 statement. Every redraw uses the original eligible entrants,
// excluding all already drawn people. No edit/delete occurs here.
export async function drawWinner(db:D1Database,site:string,id:string,by:string,now:number,expectedDraws:number){
  const [,r]=await db.batch([
    db.prepare(`UPDATE community_rounds SET status='closed',closed_at=? WHERE site_id=? AND id=? AND status='open' AND deadline_at<=?`).bind(now,site,id,now),
    db.prepare(`INSERT INTO community_draws (id,round_id,participant_id,drawn_at,drawn_by)
     SELECT ?,e.round_id,e.participant_id,?,? FROM community_entries e JOIN community_rounds r ON r.id=e.round_id
     WHERE r.site_id=? AND r.id=? AND r.kind='giveaway' AND r.status='closed' AND e.status='waiting'
     AND (SELECT COUNT(*) FROM community_draws d WHERE d.round_id=r.id)=?
     AND NOT EXISTS (SELECT 1 FROM community_draws d WHERE d.round_id=r.id AND d.participant_id=e.participant_id)
     ORDER BY random() LIMIT 1 RETURNING id`).bind(crypto.randomUUID(),now,by,site,id,expectedDraws)
  ]);
  return r.meta.changes===1;
}
export async function publishWinner(db:D1Database,site:string,id:string,now:number,expectedDrawId:string){
  const r=await db.prepare(`UPDATE community_draws SET published_at=? WHERE rowid=(
    SELECT d.rowid FROM community_draws d JOIN community_rounds r ON r.id=d.round_id
     WHERE r.site_id=? AND r.id=? AND r.kind='giveaway' AND r.rehearsal=0 AND r.status='closed'
     ORDER BY d.rowid DESC LIMIT 1) AND published_at IS NULL AND id=?`).bind(now,site,id,expectedDrawId).run();
  return r.meta.changes===1;
}
export async function fetchPublicState(db:D1Database,site:string,kind:Kind,now:number){
  const round=await db.prepare(`SELECT id,title,rules,deadline_at,status
   FROM community_rounds WHERE site_id=? AND kind=? AND rehearsal=0 AND opened_at IS NOT NULL
   AND opened_at>=? ORDER BY (status='open') DESC, opened_at DESC, rowid DESC LIMIT 1`)
   .bind(site,kind,now-retentionMs).first<Round>();
  if(!round)return null;
  const [count,winner]=await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM community_entries WHERE round_id=? AND status='waiting'`).bind(round.id),
    db.prepare(`SELECT e.login FROM community_draws d JOIN community_entries e
      ON e.round_id=d.round_id AND e.participant_id=d.participant_id
      WHERE d.round_id=? AND d.published_at IS NOT NULL ORDER BY d.rowid DESC LIMIT 1`).bind(round.id)
  ]);
  return {title:round.title,rules:round.rules,deadline:round.deadline_at,
    state:round.status==="open"&&(!round.deadline_at||round.deadline_at>now)?"open":"closed",
    count:Number((count.results[0] as {n?:number}|undefined)?.n??0),
    winner:kind==="giveaway"?(winner.results[0] as {login?:string}|undefined)?.login??null:null};
}
/** Optional chatbot guard is used only by the verified chatbot adapter. It keeps
 * the existing round/receipt transaction atomic with the active bot revision. */
export type ChatbotCommunityGuard = { subscriptionId:string; channelId:string; botId:string; activeRevision:number; deliveryId:string };
type EntryEvent={ site:string; command:Command; id:string; login:string; at:number; now:number; rehearsal:boolean; receipt:string; roundId?:string; chatbotGuard?:ChatbotCommunityGuard };
export async function receiveParticipant(db:D1Database,v:EntryEvent){
  const [kind,join]=commands[v.command];
  // The target round, deadline and idempotence predicates are evaluated by D1, not the client.
  // Legacy chat message IDs exclude ':', so the namespaced signed delivery receipt cannot collide.
  const deliveryReceipt=v.chatbotGuard ? `delivery:${v.chatbotGuard.deliveryId}` : null;
  const gate=`r.site_id=? AND r.kind=? AND r.rehearsal=? AND r.status='open'
    AND r.opened_at<=? AND (r.deadline_at IS NULL OR r.deadline_at>?) AND (? IS NULL OR r.id=?)
    AND NOT EXISTS(SELECT 1 FROM community_chat_receipts WHERE site_id=? AND message_id=?)${v.chatbotGuard ? `
    AND NOT EXISTS(SELECT 1 FROM community_chat_receipts WHERE site_id=? AND message_id=?)
    AND EXISTS(SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s ON s.site_id=c.site_id
      JOIN bot_connections b ON b.site_id=s.site_id
      JOIN site_twitch_connections t ON t.site_id=s.site_id AND t.broadcaster_id=s.broadcaster_id
      WHERE c.site_id=r.site_id AND c.paused=0 AND c.active_revision=? AND c.active_json IS NOT NULL
      AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.status='enabled'
      AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND b.status='connected'
      AND t.status='connected')` : ""}`;
  const args=[v.site,kind,+v.rehearsal,v.at,v.now,v.roundId??null,v.roundId??null,v.site,v.receipt,
    ...(v.chatbotGuard ? [v.site,deliveryReceipt,v.chatbotGuard.activeRevision,v.chatbotGuard.subscriptionId,v.chatbotGuard.channelId,v.chatbotGuard.botId] : [])];
  const apply=join?db.prepare(`INSERT INTO community_entries(round_id,participant_id,login,status,joined_at,event_at)
    SELECT r.id,?,?,'waiting',?,? FROM community_rounds r WHERE ${gate}
    AND (SELECT COUNT(*) FROM community_entries WHERE round_id=r.id)<${roundLimit}
    ON CONFLICT(round_id,participant_id) DO UPDATE SET status='waiting',login=excluded.login,
      joined_at=excluded.joined_at,event_at=excluded.event_at
    WHERE community_entries.status='left' AND community_entries.event_at < excluded.event_at`)
    .bind(v.id,v.login,v.at,v.at,...args):
    db.prepare(`INSERT INTO community_entries(round_id,participant_id,login,status,joined_at,event_at)
      SELECT r.id,?,?,'left',?,? FROM community_rounds r WHERE ${gate}
      AND ((SELECT COUNT(*) FROM community_entries WHERE round_id=r.id)<${roundLimit}
        OR EXISTS(SELECT 1 FROM community_entries WHERE round_id=r.id AND participant_id=?))
      ON CONFLICT(round_id,participant_id) DO UPDATE SET status='left',event_at=excluded.event_at
      WHERE community_entries.status<>'called' AND community_entries.event_at < excluded.event_at`)
      .bind(v.id,v.login,v.at,v.at,...args,v.id);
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
    for (const table of ["community_draws","community_entries"] as const){
      ops.push(db.prepare(`DELETE FROM ${table} WHERE round_id IN (${list})`).bind(...ids));
    }
    ops.push(db.prepare(`DELETE FROM community_rounds WHERE site_id=? AND id IN (${list})`).bind(site,...ids));
  }
  ops.push(db.prepare(`DELETE FROM community_chat_receipts WHERE rowid IN (SELECT rowid FROM community_chat_receipts
    WHERE site_id=? AND expires_at<? ORDER BY expires_at LIMIT 2000)`).bind(site,now));
  await db.batch(ops);
}
