/** Independent review-gated single-message delete release. No warning,
 * timeout, ban, history/escalation, bulk action or implicit opt-in. */
import type {ChatbotModerationPolicy} from './chatbot-moderation';
import type {ManagedLifecycleActor} from './twitch-managed-bot-admin-authorization';
import {isSiteId} from './site-context';
import {managedTenantRuntimeAllowed,type ManagedTenantFlags} from './twitch-managed-bot-tenant-policy';
export type ManagedModerationDeleteFlags=ManagedTenantFlags&{TWITCH_MANAGED_BOT_MODERATION_DELETE_READY?:string;TWITCH_MANAGED_BOT_MODERATION_DELETE_SITE_IDS?:string;};
export function managedModerationDeleteAllowed(env:ManagedModerationDeleteFlags,siteId:string):boolean{
 if(env.TWITCH_MANAGED_BOT_MODERATION_DELETE_READY!=='enabled'||!managedTenantRuntimeAllowed(env,siteId))return false;
 try{const ids:unknown=JSON.parse(env.TWITCH_MANAGED_BOT_MODERATION_DELETE_SITE_IDS??'[]');return Array.isArray(ids)&&ids.length>0&&ids.length<=5&&ids.every(isSiteId)&&new Set(ids).size===ids.length&&ids.includes(siteId);}catch{return false;}
}
export function managedModerationDeletePolicy(p:ChatbotModerationPolicy):boolean{
 const enabled=p.rules.filter(r=>r.enabled);
 // Literal token-boundary phrase rules only, existing exception/allowlist
 // semantics unchanged. No history-dependent or escalating action.
 return p.mode==='enforce'&&enabled.length>0&&enabled.length<=8&&enabled.every(r=>r.kind==='phrase'&&r.action.kind==='delete'&&r.steps.length===0);
}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function normalizeManagedModerationDeleteActor(v:unknown,siteId:string):ManagedLifecycleActor|null{
 if(!obj(v)||!exact(v,['userId','sessionHash','host'])||typeof v.userId!=='string'||!v.userId||v.userId.length>128||/[\u0000-\u0020\u007f]/u.test(v.userId)||typeof v.sessionHash!=='string'||!/^[A-Za-z0-9_-]{43}$/u.test(v.sessionHash)||!obj(v.host)||!exact(v.host,['origin','hostname','siteId','requiresVerifiedDomain'])||v.host.siteId!==siteId||typeof v.host.origin!=='string'||v.host.origin.length>256||typeof v.host.hostname!=='string'||typeof v.host.requiresVerifiedDomain!=='boolean')return null;
 try{const u=new URL(v.host.origin);if(u.protocol!=='https:'||u.origin!==v.host.origin||u.hostname!==v.host.hostname||u.port||u.username||u.password)return null;}catch{return null;}
 // Only the existing one-way session lookup hash, never the bearer or chat
 // content, is bound to the immutable server release. A new login cannot
 // silently continue this action; re-activation needs explicit consent.
 return Object.freeze({userId:v.userId,sessionHash:v.sessionHash,host:Object.freeze({origin:v.host.origin,hostname:v.host.hostname,siteId,requiresVerifiedDomain:v.host.requiresVerifiedDomain})});
}
