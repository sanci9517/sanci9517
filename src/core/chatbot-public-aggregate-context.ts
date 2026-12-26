/** Exact public-consented stored Twitch aggregate context. No Helix/token,
 * no refresh, no arbitrary site lookup from chat args and no private viewer data. */
import type {Env} from '../types/env';
import {isSiteId} from './site-context';
import {twitchPublicCountersAllowed} from './tenant-admin-boundary';
import {chatbotPublicAggregateVariables,type ChatbotPublicAggregateVariable,type ChatbotTemplateVariables} from './chatbot-commands';
import {COUNTER_GRANT_COLUMNS,COUNTER_GRANT_JOIN,counterSettingsKey,parseCounterRecord,projectCounter,counterGrantFence,PUBLIC_COUNTER_MAX_AGE_MS,type CounterGrant,type CounterRow} from './twitch-public-counters';
export type PublicAggregateEvidence=Readonly<{siteId:string;channelId:string;grant:Readonly<CounterGrant>;raw:string;observedAt:number;validUntil:number;names:readonly ChatbotPublicAggregateVariable[];values:Readonly<Partial<Record<ChatbotPublicAggregateVariable,number>>>}>;
const issued=new WeakSet<object>();
const clock=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const id=(n:unknown):n is string=>typeof n==='string'&&/^[1-9][0-9]{0,31}$/u.test(n);
const metric=(name:ChatbotPublicAggregateVariable)=>name==='channel.followers'?'followers':'subscriptions';
export async function readChatbotPublicAggregates(env:Env,siteId:string,channelId:string,requested:ReadonlySet<string>,now=Date.now()):Promise<PublicAggregateEvidence|undefined>{
 const names=chatbotPublicAggregateVariables(requested);if(!names.length||!isSiteId(siteId)||!id(channelId)||!clock(now)||!twitchPublicCountersAllowed(env,siteId))return;
 try {
  const row=await env.DB.prepare(`SELECT t.value_json AS valueJson,${COUNTER_GRANT_COLUMNS} FROM sites s ${COUNTER_GRANT_JOIN} JOIN site_settings t ON t.key=? WHERE s.id=? AND s.status='active' AND c.broadcaster_id=? LIMIT 1`).bind(counterSettingsKey(siteId),siteId,channelId).first<CounterRow>();
  if(!row||row.broadcasterId!==channelId||typeof row.valueJson!=='string')return;
  const record=parseCounterRecord(row.valueJson,siteId);if(record?.state!=='sample')return;
  const values:Partial<Record<ChatbotPublicAggregateVariable,number>>={};
  for(const name of names){const p=projectCounter(record,row,metric(name),now);if(p.state==='unavailable')return;values[name]=p.aggregateCount;}
  const grant=Object.freeze({connectionId:row.connectionId,broadcasterId:row.broadcasterId,login:row.login,generation:row.generation,scopesJson:row.scopesJson,expiresAt:row.expiresAt});
  const proof=Object.freeze({siteId,channelId,grant,raw:row.valueJson,observedAt:record.observedAt,validUntil:record.validUntil,names:Object.freeze(names),values:Object.freeze(values)});issued.add(proof);return proof;
 }catch{return;}
}
export function chatbotPublicAggregateEvidenceFresh(evidence:PublicAggregateEvidence|undefined,requested:ReadonlySet<string>,siteId:string,channelId:string,now=Date.now()):boolean{
 const names=chatbotPublicAggregateVariables(requested);if(!names.length)return evidence===undefined;
 return !!evidence&&issued.has(evidence)&&evidence.siteId===siteId&&evidence.channelId===channelId&&clock(now)&&now>=evidence.observedAt&&now<evidence.validUntil&&now-evidence.observedAt<=PUBLIC_COUNTER_MAX_AGE_MS&&Date.parse(evidence.grant.expiresAt)>now&&names.length===evidence.names.length&&names.every((n,i)=>n===evidence.names[i]);
}
export function chatbotPublicAggregateFinalFence(evidence:PublicAggregateEvidence|undefined,requested:ReadonlySet<string>,siteId:string,channelId:string,now=Date.now()):{sql:string;args:string[]}{
 const names=chatbotPublicAggregateVariables(requested);if(!names.length)return {sql:evidence===undefined?'1':'0',args:[]};
 if(!chatbotPublicAggregateEvidenceFresh(evidence,requested,siteId,channelId,now)||!evidence)return {sql:'0',args:[]};
 const grant=counterGrantFence(siteId,evidence.grant);
 return {sql:`(${grant.sql}) AND EXISTS(SELECT 1 FROM site_settings WHERE key=? AND value_json=?)`,args:[...grant.args,counterSettingsKey(siteId),evidence.raw]};
}
export function publicAggregateAdmissionPlaceholders(requested:ReadonlySet<string>):ChatbotTemplateVariables{
 return Object.fromEntries(chatbotPublicAggregateVariables(requested).map(name=>[name,0]));
}
