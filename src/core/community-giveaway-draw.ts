/** Private, no-stakes selection from an exactly frozen Creator giveaway.
 * Separate result publication is not part of this capability. */
import type {Env as BaseEnv} from "../types/env";
import type {ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";
import {roundAuthoringReady} from "./community-round-authoring";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {auditedDrawIndex,retentionMs,roundLimit} from "./community-participation";
type Env=BaseEnv&ManagedCommunityFlags;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u,uid=/^[1-9]\d{0,31}$/u;
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export type ManagedGiveawayDrawAction={action:"draw";roundId:string;expectedVersion:string;requestId:string};
export function validManagedGiveawayDrawAction(v:unknown):v is ManagedGiveawayDrawAction{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).sort().join(",")!=="action,expectedVersion,requestId,roundId")return false;
 const a=v as ManagedGiveawayDrawAction;return a.action==="draw"&&typeof a.roundId==="string"&&uuid.test(a.roundId)&&typeof a.requestId==="string"&&uuid.test(a.requestId)&&typeof a.expectedVersion==="string"&&hex.test(a.expectedVersion);
}
const profile=[
 ["table","community_draws","2c53e8ca47eeef1cb53f1f5020310e5d23c88c916d758364d7e41f608376ead2"],
 ["table","community_entries","13454cf288355121836c6dc8bf9fa8a3cf367b3d36513a8ef1a59475d17cd5be"],
 ["table","community_giveaway_draw_audit","adbc7d725537fddefac00ef3901b89918f38f8b58615f551c058dfdf9af1a81b"],
 ["table","community_giveaway_managed_draws","b857086dfa3fc5a759a68b7a9db661f1ba48120cee62aca849719f4a95efe831"],
 ["trigger","community_giveaway_managed_draws_apply","ece64ffffbdcedf9bf93441dd495166b036e7397c8ced8364c43fe96fdc58f47"],
 ["trigger","community_giveaway_managed_draws_immutable_delete","659e5f1df8bb92e61e47818141bd7a092396eef58bffc4e92e136723e200cf72"],
 ["trigger","community_giveaway_managed_draws_immutable_update","681764b036db891c2e0b8dd2200af1e6ce2c853f4d7709ad765e86ab755e4638"],
 ["index","community_giveaway_managed_draws_round","9a9945b69d0302366d83e2c0ac6c616fbb3c680f6d229c439793565aa47f293a"],
 ["table","community_giveaway_snapshot_entries","c69da73a7c35d34e8f4d9f32e05e6d66fc6d300d994c3fcf959baa06d2063d5d"],
 ["table","community_giveaway_snapshots","05e83afbcf6acb4661b4329f4a2a89d3519f3f4fd18e3114eabc511057e6d479"],
 ["trigger","community_round_authoring_apply","d4b660ba39696d619899df0c2186cea13ff2914e566f60cf528d56eefe4b6082"],
 ["table","community_round_authoring_audit","4218cb1f1f20d0d827460085c28bcdfe9a84d34dc571a1d3e3e9b371eaa3b98b"],
 ["index","community_round_authoring_audit_round","eca1c1517adb301eae40c20b625fedfb8a18de0b73a879ebaa060ddc03913430"],
 ["trigger","community_round_authoring_immutable_delete","78f23da4ab3b72d25b72b554aa90d95500cbb1ada0bdea2b5d69920b4457b2c9"],
 ["trigger","community_round_authoring_immutable_update","2daff8a6dae3cbcb4b83493e279dc342de382b2180d7c524ddc37f673124a754"],
 ["table","community_round_options","2cf25f5de67e69607664c3af2d92a95b83d8b1540866a421b548615ae73eaab1"],
 ["table","community_rounds","3eccf926cd72eaf7812a18f0cc97c7dadd75278111ee908fc69f630a6c7dc37c"],
] as const;
type Schema={type:string;name:string;sql:string};
const toHex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const hashText=async(v:string)=>toHex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))));
const hash=(v:unknown)=>hashText(JSON.stringify(v));
export async function readManagedGiveawayDrawSchemas(env:Env){
 try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN ("+profile.map(()=>"?").join(",")+") ORDER BY name").bind(...profile.map(x=>x[1])).all<Schema>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}
}
const schemaFence=(s:Schema[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
export const managedGiveawayDrawReady=(env:Env,site:string)=>roundAuthoringReady(env,site,"giveaway")&&env.CREATOR_COMMUNITY_GIVEAWAY_DRAW_READY==="enabled";
type Row={connectionId:string;generation:string;channelId:string;grantExpiresAt:string;roundId:string;title:string;closedAt:number;snapshotId:string;eligibleCount:number;entriesJson:string;drawsJson:string;drawCount:number;managedCount:number};
const keys=["connectionId","generation","channelId","grantExpiresAt","roundId","title","closedAt","snapshotId","eligibleCount","entriesJson","drawsJson","drawCount","managedCount"] as const satisfies readonly(keyof Row)[];
function query(env:Env,site:string,actor:ManagedLifecycleActor,now:number,s:Schema[]){
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(s);
 return {sql:`SELECT t.id AS connectionId,g.generation AS generation,t.broadcaster_id AS channelId,t.access_token_expires_at AS grantExpiresAt,r.id AS roundId,r.title,r.closed_at AS closedAt,s.snapshot_id AS snapshotId,s.eligible_count AS eligibleCount,
 (SELECT json_group_array(json_array(e.participant_id,e.login,e.joined_at)) FROM (SELECT participant_id,login,joined_at FROM community_giveaway_snapshot_entries WHERE round_id=r.id ORDER BY participant_id LIMIT 501) e) AS entriesJson,
 (SELECT json_group_array(json_array(d.participant_id,d.draw_number,d.seed,d.snapshot_digest,d.candidate_digest,d.candidate_count,d.selected_index,d.drawn_at,d.published_at)) FROM
  (SELECT m.participant_id,m.draw_number,m.seed,m.snapshot_digest,m.candidate_digest,m.candidate_count,m.selected_index,m.drawn_at,d.published_at FROM community_giveaway_managed_draws m JOIN community_draws d ON d.id=m.draw_id AND d.round_id=m.round_id AND d.participant_id=m.participant_id AND d.drawn_at=m.drawn_at JOIN community_giveaway_draw_audit a ON a.draw_id=m.draw_id AND a.round_id=m.round_id AND a.draw_number=m.draw_number AND a.algorithm='sha256-rejection-v1' AND a.seed=m.seed AND a.snapshot_digest=m.snapshot_digest AND a.candidate_digest=m.candidate_digest AND a.candidate_count=m.candidate_count AND a.selected_index=m.selected_index WHERE m.site_id=r.site_id AND m.round_id=r.id ORDER BY m.draw_number LIMIT 501) d) AS drawsJson,
 (SELECT count(*) FROM community_draws d WHERE d.round_id=r.id) AS drawCount,
 (SELECT count(*) FROM community_giveaway_managed_draws d WHERE d.site_id=r.site_id AND d.round_id=r.id) AS managedCount
 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN community_rounds r ON r.id=(SELECT x.id FROM community_rounds x JOIN community_round_authoring_audit a ON a.site_id=x.site_id AND a.round_id=x.id AND a.action='close' WHERE x.site_id=t.site_id AND x.kind='giveaway' AND x.rehearsal=0 AND x.status='closed' AND a.connection_id=t.id AND a.channel_id=t.broadcaster_id AND a.channel_generation=g.generation ORDER BY x.closed_at DESC,x.rowid DESC LIMIT 1)
 JOIN community_round_options o ON o.round_id=r.id AND o.capacity=500 AND o.required_role='all'
 JOIN community_giveaway_snapshots s ON s.round_id=r.id AND s.closed_at=r.closed_at
 JOIN community_round_authoring_audit a ON a.site_id=r.site_id AND a.round_id=r.id AND a.action='close' AND a.effect_id=s.snapshot_id AND a.connection_id=t.id AND a.channel_id=t.broadcaster_id AND a.channel_generation=g.generation
 WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot') AND r.opened_at IS NOT NULL AND r.closed_at>=? AND r.closed_at<=? AND ${f.sql} AND ${sf.sql} LIMIT 1`,args:[site,Math.ceil(now/1000),now-retentionMs,now,...f.values,...sf.args]};
}
type Entry=[id:string,login:string,joinedAt:number];type Draw=[id:string,n:number,seed:string,snapshotDigest:string,candidateDigest:string,candidateCount:number,selectedIndex:number,drawnAt:number,publishedAt:number|null];
function parse(r:Row,now:number){
 if(typeof r.connectionId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/u.test(r.connectionId)||! /^[a-f0-9]{32}$/u.test(r.generation)||!uid.test(r.channelId)||!Number.isFinite(Date.parse(r.grantExpiresAt))||Date.parse(r.grantExpiresAt)<=now||!uuid.test(r.roundId)||!uuid.test(r.snapshotId)||typeof r.title!=="string"||r.title.length<1||r.title.length>100||!int(r.closedAt,0,now)||!int(r.eligibleCount,0,roundLimit)||!int(r.drawCount,0,r.eligibleCount)||r.managedCount!==r.drawCount)return null;
 try{const entries=JSON.parse(r.entriesJson) as Entry[],draws=JSON.parse(r.drawsJson) as Draw[];
 if(!Array.isArray(entries)||entries.length!==r.eligibleCount||!entries.every((e,i)=>Array.isArray(e)&&e.length===3&&uid.test(e[0])&&typeof e[1]==="string"&&/^[A-Za-z0-9_]{1,25}$/u.test(e[1])&&int(e[2],0,r.closedAt)&&(i===0||entries[i-1][0]<e[0]))||!Array.isArray(draws)||draws.length!==r.drawCount)return null;
 const ids=new Set<string>();for(let i=0;i<draws.length;i++){const d=draws[i];if(!Array.isArray(d)||d.length!==9||!entries.some(e=>e[0]===d[0])||ids.has(d[0])||d[1]!==i+1||!hex.test(d[2])||!hex.test(d[3])||!hex.test(d[4])||d[5]!==r.eligibleCount-i||!int(d[6],0,d[5]-1)||!int(d[7],r.closedAt,now)||(d[8]!==null&&!int(d[8],d[7],now)))return null;ids.add(d[0]);}
 return {entries,draws,candidates:entries.filter(e=>!ids.has(e[0]))};}catch{return null;}
}
async function current(env:Env,site:string,actor:ManagedLifecycleActor,now:number,s:Schema[]){const q=query(env,site,actor,now,s),r=await env.DB.prepare(q.sql).bind(...q.args).first<Row>();if(!r)return null;const p=parse(r,now);if(!p)throw Error("draw_projection");return {r,...p,version:await hash([site,actor.userId,actor.sessionHash,actor.host?.origin,...keys.map(k=>r[k])])};}
function project(c:NonNullable<Awaited<ReturnType<typeof current>>>){
 const d=c.draws.at(-1),e=d?c.entries.find(x=>x[0]===d[0]):null;
 return {roundId:c.r.roundId,title:c.r.title,eligibleCount:c.r.eligibleCount,drawnCount:c.r.drawCount,availableCount:c.candidates.length,version:c.version,latest:d&&e?{login:e[1],drawNumber:d[1],seed:d[2],snapshotDigest:d[3],candidateDigest:d[4],candidateCount:d[5],selectedIndex:d[6],drawnAtMs:d[7],published:d[8]!==null}:null};
}
export async function readManagedGiveawayDraw(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!managedGiveawayDrawReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash||!int(now,0,Number.MAX_SAFE_INTEGER))return {code:"authorization_changed"};
 try{const s=await readManagedGiveawayDrawSchemas(env);if(!s)return {code:"schema_unavailable"};const c=await current(env,site,actor,now,s);return {code:"ok",target:c?project(c):null};}catch{return {code:"storage_unavailable"};}
}
export async function mutateManagedGiveawayDraw(env:Env,site:string,actor:ManagedLifecycleActor,a:ManagedGiveawayDrawAction,now=Date.now()){
 if(!validManagedGiveawayDrawAction(a)||!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!int(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};if(!managedGiveawayDrawReady(env,site))return {code:"disabled"};
 try{const s=await readManagedGiveawayDrawSchemas(env);if(!s)return {code:"schema_unavailable"};const c=await current(env,site,actor,now,s);if(!c||c.r.roundId!==a.roundId||c.version!==a.expectedVersion||!c.candidates.length)return {code:"conflict"};
 const seed=toHex(crypto.getRandomValues(new Uint8Array(32))),snapshotDigest=await hash(c.entries),candidateDigest=await hash(c.candidates.map(e=>e[0])),number=c.draws.length+1,index=await auditedDrawIndex(seed,snapshotDigest,candidateDigest,number,c.candidates.length),selected=c.candidates[index],id=crypto.randomUUID(),commit=Date.now();if(!selected||!int(commit,now,Number.MAX_SAFE_INTEGER)||!managedGiveawayDrawReady(env,site))return {code:"conflict"};
 const q=query(env,site,actor,commit,s),r=c.r,out=await env.DB.prepare(`INSERT INTO community_giveaway_managed_draws(site_id,request_id,draw_id,round_id,snapshot_id,actor_id,connection_id,channel_id,channel_generation,participant_id,draw_number,candidate_count,selected_index,seed,snapshot_digest,candidate_digest,binding_hash,drawn_at)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM (${q.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")}) AND (SELECT count(*) FROM community_giveaway_managed_draws WHERE site_id=? AND drawn_at>=?)<5 AND (SELECT count(*) FROM community_giveaway_managed_draws WHERE site_id=? AND drawn_at>=?)<100
 ON CONFLICT DO NOTHING RETURNING draw_id`).bind(site,a.requestId,id,r.roundId,r.snapshotId,actor.userId,r.connectionId,r.channelId,r.generation,selected[0],number,c.candidates.length,index,seed,snapshotDigest,candidateDigest,c.version,commit,...q.args,...keys.map(k=>r[k]),site,commit-60000,site,commit-86400000).first<{draw_id:string}>();
 if(out?.draw_id!==id)return {code:"conflict"};return {code:"ok",result:{roundId:r.roundId,login:selected[1],drawNumber:number,published:false}};}catch{return {code:"storage_unavailable"};}
}
