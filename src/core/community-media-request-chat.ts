/** Signed media request only. No binary read/download, playback, reward or
 * public list. An approved Creator catalogue alias is the only input. */
import type {Env} from "../types/env";
import type {ChatbotCommand} from "./chatbot-commands";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {mediaCatalogueReady,readMediaCatalogueSchemas,mediaCatalogueEligibility,mediaFields,validOwnMedia,mediaRightsHash,type Media} from "./community-media-request-catalog";
import type {QuizSchemaObject} from "./community-quiz-drafts";
export type MediaRequestFlags=Pick<Env,"DB"|"MEDIA"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY"|"CREATOR_MEDIA_REQUEST_CATALOG_READY"|"CREATOR_MEDIA_REQUEST_CHAT_READY">;
export const mediaRequestFlag=(env:MediaRequestFlags,site:string)=>mediaCatalogueReady(env as Env,site)&&env.CREATOR_MEDIA_REQUEST_CHAT_READY==="enabled";
const UID=/^[1-9]\d{0,31}$/u,ID=/^[A-Za-z0-9_-]{1,128}$/u,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,aliasPattern=/^[a-z0-9][a-z0-9_-]{1,39}$/u,hex=/^[a-f0-9]{64}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export function managedMediaRequestTarget(c:ChatbotCommand):boolean{
 return c.actionRef==="community.media.request"&&c.trigger==="media"&&c.template==="Médiakérés rögzítése"&&c.pointsCost===0&&c.availability==="always"&&c.replyMode==="reply"&&c.aliases.length===0&&c.argumentPolicy===undefined&&!c.publicListed&&!c.roles.anyOf.length&&!c.roles.allOf.length&&!c.roles.noneOf.length&&!c.roles.ownerBypass&&!c.counterBinding&&!c.counterMutation&&!c.quoteBinding&&!c.replyPool&&!c.timeTarget&&!c.followAgeDisclosure&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure;
}
export function mediaRequestAlias(s:string){return aliasPattern.test(s)?s:null;}
const profile=[
 ["trigger","community_media_request_claim","0267803f7f23653f60e16e1fca656e8dfac2f62c5fd47e368ad77ca2e32ab4bc"],
 ["trigger","community_media_request_guard","ab4accf01cf71fd915c52e1ec3cf299b3c7b74cb975323d87f00d9d339ba61c0"],
 ["trigger","community_media_request_immutable_delete","2ea2a2a5bde75fe24ff684c5eff3b278b5107aa05d0609c76a26ce314043c896"],
 ["trigger","community_media_request_immutable_update","217105dd9fc22ae48316115bdbed11889dd51a482bdcd1f3e0aa408f97c643a5"],
 ["table","community_media_requests","2c4525fae446d55e9700c1cefdd66170034592a0aa96725a68e998a17bfc05d9"],
 ["index","community_media_requests_global_time","e6284c6929d9b56ce685be97fa45b68d9102c6464a5472a7ca61d512941fb182"],
 ["index","community_media_requests_site_time","3eb8d6de56ca3a03cf83fe9fa515d6164f8d48ba3a7034eba5d6543e529f2e07"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readMediaRequestSchemas(env:MediaRequestFlags){
 try{const base=await readMediaCatalogueSchemas(env as Env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
export const mediaRequestStorageReady=async(env:MediaRequestFlags,site:string)=>mediaRequestFlag(env,site)&&!!await readMediaRequestSchemas(env);
type Row=Media&{catalog_version:number;object_etag:string;request_alias:string;rights_hash:string;bound_at:number};
const keys=["asset_id","object_key","mime_type","size_bytes","original_name","rights_consent_status","rights_expires_on","source_url","license","rights_holder","catalog_version","object_etag","request_alias","rights_hash","bound_at"] as const satisfies readonly(keyof Row)[];
type Identity={siteId:string;channelId:string;connectionId:string;channelGeneration:string;viewerId:string;messageId:string;deliveryId:string;occurredAt:number};
export type MediaRequestEvidence=Readonly<Identity&{assetId:string;catalogVersion:number;alias:string;message:string}>;
const trusted=new WeakMap<MediaRequestEvidence,{row:Row;schema:QuizSchemaObject[]}>();
function select(id:Identity,requestAlias:string,now:number){
 const day=new Date(now).toISOString().slice(0,10);
 return {sql:`SELECT ${mediaFields},c.version AS catalog_version,c.object_etag,c.request_alias,c.rights_hash,c.recorded_at_ms AS bound_at FROM community_media_request_catalog c JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id JOIN site_twitch_connections t ON t.site_id=c.site_id AND t.id=? AND t.broadcaster_id=? JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id AND g.generation=? WHERE c.site_id=? AND c.request_alias=? AND c.state='bound' AND c.recorded_at_ms<=? AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND ${mediaCatalogueEligibility} AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot') LIMIT 1`,args:[id.connectionId,id.channelId,id.channelGeneration,id.siteId,requestAlias,id.occurredAt,day,Math.ceil(now/1000)]};
}
export async function readMediaRequestEvidence(env:MediaRequestFlags,identity:Identity,requestAlias:string,now=Date.now()):Promise<MediaRequestEvidence|null>{
 const {siteId,channelId,connectionId,channelGeneration,viewerId,messageId,deliveryId,occurredAt}=identity;
 if(!mediaRequestFlag(env,siteId)||!mediaRequestAlias(requestAlias)||!UID.test(channelId)||!UID.test(viewerId)||viewerId===channelId||!ID.test(connectionId)||!ID.test(messageId)||!ID.test(deliveryId)||! /^[a-f0-9]{32}$/u.test(channelGeneration)||!integer(occurredAt,0,now)||now-occurredAt>15000)return null;
 try{const schema=await readMediaRequestSchemas(env);if(!schema)return null;const q=select(identity,requestAlias,now),row=await env.DB.prepare(q.sql).bind(...q.args).first<Row>();
 if(!row||!validOwnMedia(row,siteId,now)||!UUID.test(row.asset_id)||!integer(row.catalog_version,1,100)||row.request_alias!==requestAlias||!hex.test(row.rights_hash)||await mediaRightsHash(row)!==row.rights_hash||!integer(row.bound_at,0,occurredAt))return null;
 const obj=await env.MEDIA.head(row.object_key);if(!obj||obj.etag!==row.object_etag||obj.size!==row.size_bytes||obj.httpMetadata?.contentType!==row.mime_type)return null;
 const proof=Object.freeze({...identity,assetId:row.asset_id,catalogVersion:row.catalog_version,alias:requestAlias,message:"Médiakérés rögzítve."});trusted.set(proof,{row,schema});return proof;
 }catch{return null;}
}
export function mediaRequestFence(proof:MediaRequestEvidence,now:number){
 const p=trusted.get(proof);if(!p||!integer(now,proof.occurredAt,proof.occurredAt+15000))return {sql:"0",args:[] as readonly unknown[]};
 const q=select(proof,proof.alias,now);return {sql:`EXISTS(SELECT 1 FROM (${q.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")}) AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))`,args:[...q.args,...keys.map(k=>p.row[k]),JSON.stringify(p.schema)]};
}
export function mediaRequestEvidenceMatches(p:MediaRequestEvidence|undefined,id:Identity):p is MediaRequestEvidence{return !!p&&trusted.has(p)&&p.siteId===id.siteId&&p.channelId===id.channelId&&p.connectionId===id.connectionId&&p.channelGeneration===id.channelGeneration&&p.viewerId===id.viewerId&&p.messageId===id.messageId&&p.deliveryId===id.deliveryId&&p.occurredAt===id.occurredAt;}
export async function mediaRequestStillCurrent(env:MediaRequestFlags,p:MediaRequestEvidence,now:number){if(!mediaRequestFlag(env,p.siteId))return false;const f=mediaRequestFence(p,now);if(f.sql==="0")return false;try{return !!await env.DB.prepare("SELECT 1 AS current WHERE "+f.sql).bind(...f.args).first();}catch{return false;}}
