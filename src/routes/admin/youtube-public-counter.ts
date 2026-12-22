import {error,ok} from '../../core/response';
import type {Env} from '../../types/env';
import {requireSiteGrant} from '../../core/auth/site-access';
import {getSessionToken} from '../../core/auth/session';
import {sessionLookupHash} from '../../core/auth/require-auth';
import {requestHostSiteBinding,resolvedRequestSite} from '../../core/site-domain';
import {projectYoutubeCounter} from '../../core/youtube-public-counter';
import {YOUTUBE_CHANNEL_ID} from '../../core/youtube-public-feed';
import {allowedYoutubeCounter,youtubeCounterSettingsKey,parseYoutubeCounterRecord,grantFence,andFence,writeRecord,deleteRecord,readonlyScope,type CounterRecord,type ConsentActor,type Fence} from '../../core/youtube-counter-storage';

function adminFence(request:Request,env:Env,siteId:string,userId:string,sessionHash:string):Fence|null{
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);if(!host||host.siteId!==siteId||resolved&&resolved.siteId!==siteId)return null;
 const base:Fence={sql:`EXISTS(SELECT 1 FROM sites s JOIN site_memberships m ON m.site_id=s.id AND m.status='active' AND m.role='admin' JOIN users u ON u.id=m.user_id AND u.is_active=1 JOIN sessions sess ON sess.user_id=u.id WHERE s.id=? AND s.status='active' AND u.id=? AND sess.token_hash=? AND julianday(sess.expires_at)>julianday('now'))`,args:[siteId,userId,sessionHash]};
 return host.requiresVerifiedDomain?andFence(base,{sql:`EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)`,args:[host.hostname,siteId]}):base;
}
async function readIntent(request:Request):Promise<boolean|null>{
 if(!request.body||Number(request.headers.get('Content-Length')||0)>256||!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return null;
 const reader=request.body.getReader(),buffer=new Uint8Array(256);let offset=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>256){await reader.cancel();return null}buffer.set(value,offset);offset+=value.length}const body=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(buffer.subarray(0,offset)));return body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).length===2&&body.confirm===true&&typeof body.enabled==='boolean'?body.enabled:null}catch{return null}finally{reader.releaseLock()}
}
type Context={consentCurrent:number;setting:string|null;connectionId:string|null;connectorUserId:string|null;channelId:string|null;scopes:string|null;connectionStatus:string|null;expiresAt:string|null;userId:string;membershipCreatedAt:string;membershipUpdatedAt:string;userCreatedAt:string;userUpdatedAt:string};
async function readContext(env:Env,siteId:string,userId:string,fence:Fence){return env.DB.prepare(`SELECT CASE WHEN length(t.value_json)<=2048 AND json_valid(t.value_json) THEN EXISTS(SELECT 1 FROM site_memberships am JOIN users au ON au.id=am.user_id AND au.is_active=1 WHERE am.site_id=m.site_id AND am.role='admin' AND am.status='active' AND am.user_id=json_extract(t.value_json,'$.consent.userId') AND am.created_at=json_extract(t.value_json,'$.consent.membershipCreatedAt') AND am.updated_at=json_extract(t.value_json,'$.consent.membershipUpdatedAt') AND au.created_at=json_extract(t.value_json,'$.consent.userCreatedAt') AND au.updated_at=json_extract(t.value_json,'$.consent.userUpdatedAt')) ELSE 0 END AS consentCurrent,t.value_json AS setting,c.id AS connectionId,c.connected_by_user_id AS connectorUserId,c.account_id AS channelId,c.scopes_json AS scopes,c.status AS connectionStatus,c.access_token_expires_at AS expiresAt,m.user_id AS userId,m.created_at AS membershipCreatedAt,m.updated_at AS membershipUpdatedAt,u.created_at AS userCreatedAt,u.updated_at AS userUpdatedAt FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1 LEFT JOIN site_settings t ON t.key=? LEFT JOIN social_provider_connections c ON c.site_id=m.site_id AND c.provider='youtube' WHERE m.site_id=? AND m.user_id=? AND m.status='active' AND m.role='admin' AND ${fence.sql} LIMIT 1`).bind(youtubeCounterSettingsKey(siteId),siteId,userId,...fence.args).first<Context>()}
function actor(row:Context):ConsentActor{return {userId:row.userId,membershipCreatedAt:row.membershipCreatedAt,membershipUpdatedAt:row.membershipUpdatedAt,userCreatedAt:row.userCreatedAt,userUpdatedAt:row.userUpdatedAt}}
function status(row:Context,record:CounterRecord|null,available:boolean){const same=record&&row.consentCurrent===1&&record.consent.userId===row.connectorUserId&&record.connectionId===row.connectionId&&record.channelId===row.channelId&&row.connectionStatus==='connected'&&row.scopes&&readonlyScope(row.scopes);const projection=same&&record?.state==='sample'&&row.scopes&&row.expiresAt?projectYoutubeCounter(record,{...record,status:'connected',scopesJson:row.scopes,expiresAt:row.expiresAt},Date.now()):null;return {available,canEnable:Boolean(available&&row.connectorUserId===row.userId&&row.connectionStatus==='connected'&&row.scopes&&readonlyScope(row.scopes)),storedConsent:row.setting!==null,enabled:Boolean(same),state:projection?.state??(same?'pending':'unavailable'),subscriberCount:projection?.subscriberCount??null,observedAt:projection?.observedAt??null}}
/** Authenticated local permission change only, no API or token read. The opt-in
 * is distinct from OAuth and Editor publishing, and must be renewed after any
 * connection replacement or role/actor change. Revocation deletes samples. */
export async function adminYoutubePublicCounter(request:Request,env:Env,siteId:string):Promise<Response>{
 const url=new URL(request.url);if(!['GET','PUT'].includes(request.method))return error('METHOD_NOT_ALLOWED',405);if(url.search)return error('INVALID_YOUTUBE_COUNTER_REQUEST',400);
 if(request.method==='PUT'&&(request.headers.get('Origin')!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site'))return error('CSRF_ORIGIN_INVALID',403);
 const grant=await requireSiteGrant(request,env,siteId,'admin');if(grant instanceof Response)return grant;
 const token=getSessionToken(request),sessionHash=token?await sessionLookupHash(request,env,token,siteId):null;if(!sessionHash)return error('UNAUTHORIZED',401);
 const fence=adminFence(request,env,siteId,grant.user.id,sessionHash);if(!fence)return error('SITE_ACCESS_DENIED',403);
 try{
  const row=await readContext(env,siteId,grant.user.id,fence);if(!row)return error('SITE_ACCESS_DENIED',403);
  const previous=parseYoutubeCounterRecord(row.setting,siteId),available=allowedYoutubeCounter(env,siteId);if(request.method==='GET')return ok(status(row,previous,available));
  const enable=await readIntent(request);if(enable===null)return error('INVALID_YOUTUBE_COUNTER_REQUEST',400);
  if(!enable){const removed=await env.DB.batch([deleteRecord(env,siteId,fence),env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(),grant.user.id,'youtube.public-counter.disabled','site',siteId,'{}')]);if(!removed.every(r=>r.success))return error('YOUTUBE_COUNTER_CHANGED',409);const after=await readContext(env,siteId,grant.user.id,fence);return after&&after.setting===null?ok(status(after,null,available)):error('YOUTUBE_COUNTER_CHANGED',409);}
  if(row.connectorUserId!==grant.user.id)return error('YOUTUBE_COUNTER_OWNER_REQUIRED',403);
  if(!available||!row.connectionId||!row.channelId||!YOUTUBE_CHANNEL_ID.test(row.channelId)||row.connectionStatus!=='connected'||!row.scopes||!readonlyScope(row.scopes))return error('YOUTUBE_COUNTER_UNAVAILABLE',503);
  const now=Date.now(),record:CounterRecord={version:1,siteId,connectionId:row.connectionId,channelId:row.channelId,consentRevision:crypto.randomUUID(),consentEnabled:true,consent:actor(row),attemptedAt:0,state:'pending'};
  if(!parseYoutubeCounterRecord(JSON.stringify(record),siteId))return error('YOUTUBE_COUNTER_CHANGED',409);
  // Repeated enable does not accelerate the schedule or erase a fresh record.
  if(previous&&row.consentCurrent===1&&previous.connectionId===record.connectionId&&previous.channelId===record.channelId&&JSON.stringify(previous.consent)===JSON.stringify(record.consent))return ok(status(row,previous,available));
  const result=await env.DB.batch<{key:string}>([writeRecord(env,siteId,row.setting,record,andFence(fence,grantFence(record))),env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(),grant.user.id,'youtube.public-counter.enabled','site',siteId,JSON.stringify({consentedAt:now}))]);
  if(result.length!==2||!result.every(r=>r.success)||result[0].results?.[0]?.key!==youtubeCounterSettingsKey(siteId))return error('YOUTUBE_COUNTER_CHANGED',409);
  const after=await readContext(env,siteId,grant.user.id,fence);return after&&after.setting===JSON.stringify(record)?ok(status(after,record,available)):error('YOUTUBE_COUNTER_CHANGED',409);
 }catch{return error('YOUTUBE_COUNTER_UNAVAILABLE',503)}
}
