/** Exact owner-authored managed chat capability for risk-free quiz questions
 * and one answer. No correctness or other viewer disclosure and no points. */
import type {Env} from "../types/env";
import type {ChatbotCommand} from "./chatbot-commands";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {readQuizSessionSchemas} from "./community-quiz-sessions";
import type {QuizSchemaObject} from "./community-quiz-drafts";
export type QuizAnswerFlags=Pick<Env,"DB"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY"|"CREATOR_QUIZ_DRAFT_READY"|"CREATOR_QUIZ_SESSION_READY"|"CREATOR_QUIZ_ANSWER_READY">;
export const quizChatFlag=(env:QuizAnswerFlags,siteId:string)=>managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_QUIZ_DRAFT_READY==="enabled"&&env.CREATOR_QUIZ_SESSION_READY==="enabled"&&env.CREATOR_QUIZ_ANSWER_READY==="enabled";
export type QuizOperation="question"|"answer";
const shape={question:["kviz","Kvízkérdés"],answer:["valasz","Kvízválasz rögzítése"]} as const;
export function managedQuizTarget(c:ChatbotCommand):QuizOperation|null{
 if(c.pointsCost!==0||c.availability!=="always"||c.replyMode!=="reply"||c.aliases.length!==0||c.argumentPolicy!==undefined||c.publicListed||c.roles.anyOf.length||c.roles.allOf.length||c.roles.noneOf.length||c.roles.ownerBypass||c.counterBinding||c.counterMutation||c.quoteBinding||c.replyPool||c.timeTarget||c.followAgeDisclosure||c.pointDropStatusDisclosure||c.rewardStatusDisclosure)return null;
 for(const op of ["question","answer"] as const)if(c.actionRef==="community.quiz."+op&&c.trigger===shape[op][0]&&c.template===shape[op][1])return op;
 return null;
}
export function quizAnswerOption(op:QuizOperation,argsText:string):number|null{
 if(op==="question")return argsText===""?-1:null;
 return /^[A-Da-d]$/u.test(argsText)?argsText.toUpperCase().charCodeAt(0)-65:null;
}
const profile=[
 ["trigger","community_quiz_answer_claim","1c589ce570027958cb33a94391f605ceca6d45edf3269925fbb736171652c517"],
 ["trigger","community_quiz_answer_guard","aca06c964407addb6ac859332c6cf60eaa24ceb08aa99d271034b822c3fdda32"],
 ["trigger","community_quiz_answer_immutable_delete","48ee92b18779a7a52798da02afc9ec403859145f9a8736b9fc7a3b13bf5d3543"],
 ["trigger","community_quiz_answer_immutable_update","3a1dc152bb49d1c5f0559e1dc2960798a3accc8337356fd57fb302363c5d1ac2"],
 ["index","community_quiz_answer_session_options","30afaf415387851e64fa5b4cdb073ca45f1c657985da581f49a895dd040e5dc8"],
 ["table","community_quiz_answers","b12edca57a8b8241b464bbfdfb54a6d30ab32f448a1a1954f1cda7d323c9be96"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readQuizAnswerSchemas(env:QuizAnswerFlags){
 try{const base=await readQuizSessionSchemas(env as Env);if(!base)return null;
 const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
export async function quizChatStorageReady(env:QuizAnswerFlags,siteId:string){return quizChatFlag(env,siteId)&&!!await readQuizAnswerSchemas(env);}
const UID=/^[1-9]\d{0,31}$/u,ID=/^[A-Za-z0-9_-]{1,128}$/u,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const integer=(n:unknown,a:number,b:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=a&&n<=b;
type Row={sessionId:string;quizId:string;quizRevision:number;connectionId:string;channelGeneration:string;openedAt:number;closesAt:number;question:string;optionsJson:string};
const keys=["sessionId","quizId","quizRevision","connectionId","channelGeneration","openedAt","closesAt","question","optionsJson"] as const satisfies readonly (keyof Row)[];
type Identity={siteId:string;channelId:string;connectionId:string;channelGeneration:string;viewerId:string;messageId:string;deliveryId:string;occurredAt:number};
export type QuizChatEvidence=Readonly<Identity&{operation:QuizOperation;optionIndex:number;sessionId:string;message:string}>;
const trusted=new WeakMap<QuizChatEvidence,{row:Row;schema:QuizSchemaObject[]}>();
function select(siteId:string,channelId:string,connectionId:string,generation:string,occurredAt:number,now:number){
 return {sql:`SELECT s.session_id AS sessionId,s.quiz_id AS quizId,s.quiz_revision AS quizRevision,s.connection_id AS connectionId,s.channel_generation AS channelGeneration,s.opened_at_ms AS openedAt,s.closes_at_ms AS closesAt,p.question,p.options_json AS optionsJson
 FROM community_quiz_sessions s JOIN community_quiz_draft_revisions p ON p.site_id=s.site_id AND p.quiz_id=s.quiz_id AND p.revision=s.quiz_revision
 WHERE s.site_id=? AND s.channel_id=? AND s.connection_id=? AND s.channel_generation=? AND s.state='open' AND s.opened_at_ms<=? AND s.closes_at_ms>? LIMIT 1`,args:[siteId,channelId,connectionId,generation,occurredAt,now]};
}
function plain(v:unknown,max:number):v is string{return typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=1&&[...v].length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(v);}
export async function readQuizChatEvidence(env:QuizAnswerFlags,identity:Identity,op:QuizOperation,index:number,now=Date.now()):Promise<QuizChatEvidence|null>{
 const {siteId,channelId,connectionId,channelGeneration,viewerId,messageId,deliveryId,occurredAt}=identity;
 if(!quizChatFlag(env,siteId)||!UID.test(channelId)||!UID.test(viewerId)||viewerId===channelId||!ID.test(connectionId)||!ID.test(messageId)||!ID.test(deliveryId)||! /^[a-f0-9]{32}$/u.test(channelGeneration)||!integer(occurredAt,0,now)||now-occurredAt>15000||op==="question"&&index!==-1||op==="answer"&&!integer(index,0,3))return null;
 try{const schema=await readQuizAnswerSchemas(env);if(!schema)return null;const q=select(siteId,channelId,connectionId,channelGeneration,occurredAt,now);
 const r=await env.DB.prepare(q.sql).bind(...q.args).first<Row>();if(!r||!UUID.test(r.sessionId)||!UUID.test(r.quizId)||!integer(r.quizRevision,1,1000)||!plain(r.question,160)||!integer(r.openedAt,0,occurredAt)||!integer(r.closesAt,Math.max(now+1,r.openedAt+15000),r.openedAt+120000))return null;
 const options:unknown=JSON.parse(r.optionsJson);if(!Array.isArray(options)||options.length<2||options.length>4||!options.every(o=>plain(o,80))||op==="answer"&&index>=options.length)return null;
 const message=op==="question"?"Kvíz: "+r.question+" | "+options.map((o,i)=>String.fromCharCode(65+i)+": "+o).join(" | ")+" | !valasz A–"+String.fromCharCode(64+options.length):"A válaszod rögzítve.";
 if([...message].length>450)return null;
 const proof=Object.freeze({...identity,operation:op,optionIndex:index,sessionId:r.sessionId,message});trusted.set(proof,{row:r,schema});return proof;
 }catch{return null;}
}
export function quizEvidenceFence(proof:QuizChatEvidence,now:number){
 const p=trusted.get(proof);if(!p||!integer(now,proof.occurredAt,proof.occurredAt+15000)||now>=p.row.closesAt)return {sql:"0",args:[] as readonly unknown[]};
 const q=select(proof.siteId,proof.channelId,proof.connectionId,proof.channelGeneration,proof.occurredAt,now);
 // Compact exact-object fence keeps the Worker under D1's bound parameter cap.
 return {sql:`EXISTS(SELECT 1 FROM (${q.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")}) AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))`,args:[...q.args,...keys.map(k=>p.row[k]),JSON.stringify(p.schema)]};
}
export function quizEvidenceMatches(p:QuizChatEvidence|undefined,op:QuizOperation,identity:Identity):p is QuizChatEvidence{
 return !!p&&trusted.has(p)&&p.operation===op&&p.siteId===identity.siteId&&p.channelId===identity.channelId&&p.connectionId===identity.connectionId&&p.channelGeneration===identity.channelGeneration&&p.viewerId===identity.viewerId&&p.messageId===identity.messageId&&p.deliveryId===identity.deliveryId&&p.occurredAt===identity.occurredAt;
}
/** A post-claim recheck immediately before the external reply. The canonical
 * answer remains recorded if the reply becomes stale or ambiguous. */
export async function quizEvidenceStillCurrent(env:QuizAnswerFlags,p:QuizChatEvidence,now:number){
 if(!quizChatFlag(env,p.siteId))return false;const f=quizEvidenceFence(p,now);if(f.sql==="0")return false;
 try{return !!await env.DB.prepare("SELECT 1 AS current WHERE "+f.sql).bind(...f.args).first();}catch{return false;}
}
