/** Shared command/timer context. Resolve only bounded, public tenant-owned
 * values; never trust the shared managed webhook origin as the tenant link.
 * Timer snapshots can be compared atomically with the final receipt claim. */
import type {Env} from "../types/env";
type TenantContextEnv=Pick<Env,"DB"|"SITE_HOST_BINDINGS">;
import {requestHostSiteBinding} from "./site-domain";
import {scheduleStartEpoch} from "../../public/editor-v2/core/schedule-time.js";
import {chatbotTemplateVariableNames,type ChatbotTemplateVariables} from "./chatbot-commands";
const LOGIN_VALIDATION_MS=3600000;
const PUBLIC_SITE_HOST=/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u;
const DOMAIN_QUERY="SELECT d.hostname FROM site_domains d JOIN sites s ON s.id=d.site_id WHERE d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND s.status='active' ORDER BY d.hostname LIMIT 33";
const SCHEDULE_QUERY="SELECT id,title,starts_at FROM schedule_items WHERE site_id=? AND lower(trim(platform))='twitch' AND status='scheduled' AND substr(starts_at,1,10)>=? ORDER BY starts_at,id LIMIT 101";
type Fence={sql:string;args:string[]};
type Sample={value:string;fence:Fence;validUntil?:number;bindings?:string};
async function readManagedSiteSample(env:TenantContextEnv,siteId:string,callback:string):Promise<Sample|undefined>{
 try{
  const callbackHost=new URL(callback).hostname,bindings=env.SITE_HOST_BINDINGS;
  const rows=await env.DB.prepare(DOMAIN_QUERY).bind(siteId).all<{hostname:string}>();
  if(!Array.isArray(rows.results)||rows.results.length>32)return;
  const hosts=rows.results.map(row=>row.hostname).filter(host=>{
   if(typeof host!=="string"||!PUBLIC_SITE_HOST.test(host))return false;
   const binding=requestHostSiteBinding(new Request("https://"+host+"/"),env);
   return binding?.siteId===siteId&&binding.hostname===host;
  });
  const host=hosts.includes(callbackHost)?callbackHost:hosts[0];
  if(!host||bindings!==env.SITE_HOST_BINDINGS)return;
  return {value:"https://"+host+"/",bindings:bindings??"",fence:{sql:"(SELECT json_group_array(hostname) FROM ("+DOMAIN_QUERY+"))=?",args:[siteId,JSON.stringify(rows.results.map(row=>row.hostname))]}};
 }catch{return;}
}
async function readChannelSample(env:TenantContextEnv,siteId:string,broadcasterId:string,now:number):Promise<Sample|undefined>{
 try{
  const row=await env.DB.prepare("SELECT broadcaster_login,last_validated_at FROM site_twitch_connections WHERE site_id=? AND broadcaster_id=? AND status='connected'").bind(siteId,broadcasterId).first<{broadcaster_login:string;last_validated_at:string|null}>();
  if(!row||!row.last_validated_at||!(/^[a-z0-9_]{1,25}$/u.test(row.broadcaster_login)))return;
  // SQLite CURRENT_TIMESTAMP is UTC, but lacks the zone designator.
  const validated=Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(row.last_validated_at)?row.last_validated_at.replace(" ","T")+"Z":row.last_validated_at);
  if(!Number.isFinite(validated)||validated>now||now-validated>=LOGIN_VALIDATION_MS)return;
  return {value:row.broadcaster_login,validUntil:validated+LOGIN_VALIDATION_MS,fence:{sql:"EXISTS(SELECT 1 FROM site_twitch_connections WHERE site_id=? AND broadcaster_id=? AND status='connected' AND broadcaster_login=? AND last_validated_at=?)",args:[siteId,broadcasterId,row.broadcaster_login,row.last_validated_at]}};
 }catch{return;}
}
const scheduleDateFormat=new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
async function readScheduleSample(env:TenantContextEnv,siteId:string,now:number):Promise<Sample|undefined>{
 try{
  if(!Number.isSafeInteger(now)||now<0)return;
  const cutoff=new Date(now-2*86400000).toISOString().slice(0,10);
  const rows=await env.DB.prepare(SCHEDULE_QUERY).bind(siteId,cutoff).all<{id:string;title:string;starts_at:string}>();
  if(!Array.isArray(rows.results)||rows.results.length>100)return;
  const future=rows.results.map(row=>({row,epoch:scheduleStartEpoch(row.starts_at)})).filter((x):x is {row:{id:string;title:string;starts_at:string};epoch:number}=>x.epoch!==null&&x.epoch>now);
  future.sort((a,b)=>a.epoch-b.epoch||String(a.row.id).localeCompare(String(b.row.id)));
  const fence={sql:"(SELECT json_group_array(json_array(id,title,starts_at)) FROM ("+SCHEDULE_QUERY+"))=?",args:[siteId,cutoff,JSON.stringify(rows.results.map(row=>[row.id,row.title,row.starts_at]))]};
  if(!future.length)return {value:"Nincs meghirdetett Twitch-adás.",fence};
  const {row,epoch}=future[0];
  if(typeof row.title!=="string"||/[\u0000-\u001f\u007f-\u009f]/u.test(row.title)||!row.title.trim()||[...row.title].length>160)return;
  return {value:scheduleDateFormat.format(epoch)+" (Budapest) · "+row.title.trim().normalize("NFC"),fence,validUntil:epoch};
 }catch{return;}
}
export async function readManagedCommandSiteUrl(env:TenantContextEnv,siteId:string,callback:string){return (await readManagedSiteSample(env,siteId,callback))?.value;}
export async function readCommandChannelName(env:TenantContextEnv,siteId:string,broadcasterId:string,now:number){return (await readChannelSample(env,siteId,broadcasterId,now))?.value;}
export async function readNextTwitchSchedule(env:TenantContextEnv,siteId:string,now:number){return (await readScheduleSample(env,siteId,now))?.value;}

const LOCAL_NAMES=["site.url","channel.name","schedule.next"] as const;
const dependencies=(template:string)=>{const names=chatbotTemplateVariableNames(template);return LOCAL_NAMES.filter(name=>names.has(name));};
export type ManagedTimerTenantContext=Readonly<{variables:Readonly<ChatbotTemplateVariables>}>;
const trusted=new WeakMap<ManagedTimerTenantContext,{env:TenantContextEnv;siteId:string;broadcasterId:string;callback:string;template:string;samples:Sample[];readAt:number}>();
/** After the durable timer reservation, capture only referenced values.
 * No private bot, synthetic viewer, provider call or persisted message. */
export async function readManagedTimerTenantContext(env:TenantContextEnv,siteId:string,broadcasterId:string,callback:string,template:string,now:number):Promise<ManagedTimerTenantContext|null>{
 const variables:ChatbotTemplateVariables={},samples:Sample[]=[];
 for(const name of dependencies(template)){
  const sample=name==="site.url"?await readManagedSiteSample(env,siteId,callback):name==="channel.name"?await readChannelSample(env,siteId,broadcasterId,now):await readScheduleSample(env,siteId,now);
  if(!sample||sample.fence.args.some(arg=>arg.length>65536))return null;
  variables[name]=sample.value;samples.push(sample);
 }
 const context=Object.freeze({variables:Object.freeze(variables)});
 trusted.set(context,{env,siteId,broadcasterId,callback,template,samples,readAt:now});
 return context;
}
/** Bind the exact immutable same-tenant read to the atomic receipt transition,
 * and require time-dependent values to survive the full remaining lease.
 * A new earlier schedule or a removed/reassigned domain invalidates the
 * entire bounded candidate set, not just the previously selected row. */
export function managedTimerTenantContextFinalFence(env:TenantContextEnv,context:ManagedTimerTenantContext|undefined,siteId:string,broadcasterId:string,callback:string,template:string,now:number,leaseUntil:number):Fence{
 if(!dependencies(template).length)return {sql:"1",args:[]};
 const sample=context&&trusted.get(context);
 if(!sample||sample.env!==env||sample.siteId!==siteId||sample.broadcasterId!==broadcasterId||sample.callback!==callback||sample.template!==template||now<sample.readAt||now>=leaseUntil||
  sample.samples.some(s=>s.validUntil!==undefined&&s.validUntil<=leaseUntil||s.bindings!==undefined&&s.bindings!==(env.SITE_HOST_BINDINGS??"")))return {sql:"0",args:[]};
 return {sql:sample.samples.map(s=>"("+s.fence.sql+")").join(" AND "),args:sample.samples.flatMap(s=>s.fence.args)};
}
