/** Exact owner-authored managed chat capability for risk-free poll questions
 * and one vote. No correctness or other viewer disclosure and no points. */
import type {Env} from "../types/env";
import type {ChatbotCommand} from "./chatbot-commands";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {readPollSessionSchemas} from "./community-poll-sessions";
import type {PollSchemaObject} from "./community-poll-drafts";
export type PollVoteFlags=Pick<Env,"DB"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY"|"CREATOR_POLL_DRAFT_READY"|"CREATOR_POLL_SESSION_READY"|"CREATOR_POLL_VOTE_READY">;
export const pollChatFlag=(env:PollVoteFlags,siteId:string)=>managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_POLL_DRAFT_READY==="enabled"&&env.CREATOR_POLL_SESSION_READY==="enabled"&&env.CREATOR_POLL_VOTE_READY==="enabled";
export type PollOperation="question"|"vote";
const shape={question:["szavazas","Szavazási kérdés"],vote:["szavaz","Szavazat rögzítése"]} as const;
export function managedPollTarget(c:ChatbotCommand):PollOperation|null{
 if(c.pointsCost!==0||c.availability!=="always"||c.replyMode!=="reply"||c.aliases.length!==0||c.argumentPolicy!==undefined||c.publicListed||c.roles.anyOf.length||c.roles.allOf.length||c.roles.noneOf.length||c.roles.ownerBypass||c.counterBinding||c.counterMutation||c.quoteBinding||c.replyPool||c.timeTarget||c.followAgeDisclosure||c.pointDropStatusDisclosure||c.rewardStatusDisclosure)return null;
 for(const op of ["question","vote"] as const)if(c.actionRef==="community.poll."+op&&c.trigger===shape[op][0]&&c.template===shape[op][1])return op;
 return null;
}
export function pollVoteOption(op:PollOperation,argsText:string):number|null{
 if(op==="question")return argsText===""?-1:null;
 return /^[A-Da-d]$/u.test(argsText)?argsText.toUpperCase().charCodeAt(0)-65:null;
}
const profile=[
 ["trigger","community_poll_vote_claim","432956a67bc28fd85a80c7a8bbe435d592b48570b763165bc97888e2924536a3"],
 ["trigger","community_poll_vote_guard","40a5219ecd805237906f71102af8111363eb583f0cd95394abf190800d703a94"],
 ["trigger","community_poll_vote_immutable_delete","aa04695ad42d3716962d36a57ba4c7514a789161a7bafbe6495e24ced2fae623"],
 ["trigger","community_poll_vote_immutable_update","0815142726c549bd855d27b648b8f0bac6ef806c0ad673bf642e89d188adfe71"],
 ["index","community_poll_vote_session_options","b85f8b1247610c7e1665f440f99f6637419f29921c63ad915cb0d10748a31c34"],
 ["table","community_poll_votes","266ec2a14a821eedd1e6d14eae6aaa8ebb5dde4b59f7489110cf4f15b2a94156"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readPollVoteSchemas(env:PollVoteFlags){
 try{const base=await readPollSessionSchemas(env as Env);if(!base)return null;
 const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<PollSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
export async function pollChatStorageReady(env:PollVoteFlags,siteId:string){return pollChatFlag(env,siteId)&&!!await readPollVoteSchemas(env);}
const UID=/^[1-9]\d{0,31}$/u,ID=/^[A-Za-z0-9_-]{1,128}$/u,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const integer=(n:unknown,a:number,b:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=a&&n<=b;
type Row={sessionId:string;pollId:string;pollRevision:number;connectionId:string;channelGeneration:string;openedAt:number;closesAt:number;question:string;optionsJson:string};
const keys=["sessionId","pollId","pollRevision","connectionId","channelGeneration","openedAt","closesAt","question","optionsJson"] as const satisfies readonly (keyof Row)[];
type Identity={siteId:string;channelId:string;connectionId:string;channelGeneration:string;viewerId:string;messageId:string;deliveryId:string;occurredAt:number};
export type PollChatEvidence=Readonly<Identity&{operation:PollOperation;optionIndex:number;sessionId:string;message:string}>;
const trusted=new WeakMap<PollChatEvidence,{row:Row;schema:PollSchemaObject[]}>();
function select(siteId:string,channelId:string,connectionId:string,generation:string,occurredAt:number,now:number){
 return {sql:`SELECT s.session_id AS sessionId,s.poll_id AS pollId,s.poll_revision AS pollRevision,s.connection_id AS connectionId,s.channel_generation AS channelGeneration,s.opened_at_ms AS openedAt,s.closes_at_ms AS closesAt,p.question,p.options_json AS optionsJson
 FROM community_poll_sessions s JOIN community_poll_draft_revisions p ON p.site_id=s.site_id AND p.poll_id=s.poll_id AND p.revision=s.poll_revision
 WHERE s.site_id=? AND s.channel_id=? AND s.connection_id=? AND s.channel_generation=? AND s.state='open' AND s.opened_at_ms<=? AND s.closes_at_ms>? LIMIT 1`,args:[siteId,channelId,connectionId,generation,occurredAt,now]};
}
function plain(v:unknown,max:number):v is string{return typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=1&&[...v].length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(v);}
export async function readPollChatEvidence(env:PollVoteFlags,identity:Identity,op:PollOperation,index:number,now=Date.now()):Promise<PollChatEvidence|null>{
 const {siteId,channelId,connectionId,channelGeneration,viewerId,messageId,deliveryId,occurredAt}=identity;
 if(!pollChatFlag(env,siteId)||!UID.test(channelId)||!UID.test(viewerId)||viewerId===channelId||!ID.test(connectionId)||!ID.test(messageId)||!ID.test(deliveryId)||! /^[a-f0-9]{32}$/u.test(channelGeneration)||!integer(occurredAt,0,now)||now-occurredAt>15000||op==="question"&&index!==-1||op==="vote"&&!integer(index,0,3))return null;
 try{const schema=await readPollVoteSchemas(env);if(!schema)return null;const q=select(siteId,channelId,connectionId,channelGeneration,occurredAt,now);
 const r=await env.DB.prepare(q.sql).bind(...q.args).first<Row>();if(!r||!UUID.test(r.sessionId)||!UUID.test(r.pollId)||!integer(r.pollRevision,1,1000)||!plain(r.question,160)||!integer(r.openedAt,0,occurredAt)||!integer(r.closesAt,Math.max(now+1,r.openedAt+15000),r.openedAt+600000))return null;
 const options:unknown=JSON.parse(r.optionsJson);if(!Array.isArray(options)||options.length<2||options.length>4||!options.every(o=>plain(o,80))||op==="vote"&&index>=options.length)return null;
 const message=op==="question"?"Szavazás: "+r.question+" | "+options.map((o,i)=>String.fromCharCode(65+i)+": "+o).join(" | ")+" | !szavaz A–"+String.fromCharCode(64+options.length):"A szavazatod rögzítve.";
 if([...message].length>450)return null;
 const proof=Object.freeze({...identity,operation:op,optionIndex:index,sessionId:r.sessionId,message});trusted.set(proof,{row:r,schema});return proof;
 }catch{return null;}
}
export function pollEvidenceFence(proof:PollChatEvidence,now:number){
 const p=trusted.get(proof);if(!p||!integer(now,proof.occurredAt,proof.occurredAt+15000)||now>=p.row.closesAt)return {sql:"0",args:[] as readonly unknown[]};
 const q=select(proof.siteId,proof.channelId,proof.connectionId,proof.channelGeneration,proof.occurredAt,now);
 // Compact exact-object fence keeps the Worker under D1's bound parameter cap.
 return {sql:`EXISTS(SELECT 1 FROM (${q.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")}) AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))`,args:[...q.args,...keys.map(k=>p.row[k]),JSON.stringify(p.schema)]};
}
export function pollEvidenceMatches(p:PollChatEvidence|undefined,op:PollOperation,identity:Identity):p is PollChatEvidence{
 return !!p&&trusted.has(p)&&p.operation===op&&p.siteId===identity.siteId&&p.channelId===identity.channelId&&p.connectionId===identity.connectionId&&p.channelGeneration===identity.channelGeneration&&p.viewerId===identity.viewerId&&p.messageId===identity.messageId&&p.deliveryId===identity.deliveryId&&p.occurredAt===identity.occurredAt;
}
/** A post-claim recheck immediately before the external reply. The canonical
 * vote remains recorded if the reply becomes stale or ambiguous. */
export async function pollEvidenceStillCurrent(env:PollVoteFlags,p:PollChatEvidence,now:number){
 if(!pollChatFlag(env,p.siteId))return false;const f=pollEvidenceFence(p,now);if(f.sql==="0")return false;
 try{return !!await env.DB.prepare("SELECT 1 AS current WHERE "+f.sql).bind(...f.args).first();}catch{return false;}
}
