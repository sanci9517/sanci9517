/** INT-011 P0.1: retained private bot/provider activity, not live proof.
 * Read only four existing site/time indexes; never expose opaque IDs or text.
 * History spans prior connection epochs; do not infer current grant or retry.
 * Caller must enforce the private-bot route and exact actor at disclosure.
 */
import type {Env} from "../types/env";
import {CHATBOT_FLOW_CAPABILITIES} from "./chatbot-flows";
const DAY=86400000, LIMIT=20, SOURCE_LIMIT=LIMIT+1;
const sources=["inbox","send","provider","flow"] as const;
type Kind=typeof sources[number];
const inboxStates=["queued","leased","processing","done","suppressed","cancelled","uncertain","expired"] as const;
const sendStates=["reserved","sent","dropped","rate_limited","rejected","uncertain","cancelled"] as const;
const flowStates=["scheduled","reserved","succeeded","failed","uncertain"] as const;
const providerTypes=["channel.raid","channel.follow","channel.subscribe","channel.subscription.message","channel.cheer","channel.subscription.gift","channel.hype_train.begin","channel.hype_train.end","stream.online","stream.offline","channel.channel_points_custom_reward_redemption.add","channel.bits.use","channel.custom_power_up_redemption.add","channel.ad_break.begin","channel.shoutout.create","channel.shoutout.receive","channel.hype_train.progress","channel.goal.begin","channel.goal.progress","channel.goal.end"] as const;
const flowTypes=[...Object.values(CHATBOT_FLOW_CAPABILITIES),"delay"];
type Event=Readonly<{kind:Kind;code:string;atMs:number;finalizedAtMs:number|null;revision:number|null;detail:string|null}>;
type Row={atMs:unknown;code:unknown;finalizedAtMs:unknown;revision:unknown;detail:unknown};
const statements:Record<Kind,string>={
 inbox:`SELECT accepted_at_ms AS atMs,state AS code,finalized_at_ms AS finalizedAtMs,revision,NULL AS detail
 FROM chatbot_chat_inbox INDEXED BY chatbot_inbox_budget WHERE site_id=? AND accepted_at_ms BETWEEN ? AND ? ORDER BY accepted_at_ms DESC LIMIT ${SOURCE_LIMIT}`,
 send:`SELECT created_at AS atMs,status AS code,NULL AS finalizedAtMs,revision,NULL AS detail
 FROM chatbot_outbox INDEXED BY chatbot_outbox_budget WHERE site_id=? AND created_at BETWEEN ? AND ? ORDER BY created_at DESC LIMIT ${SOURCE_LIMIT}`,
 provider:`SELECT received_at AS atMs,'received' AS code,NULL AS finalizedAtMs,revision,event_type AS detail
 FROM chatbot_provider_event_receipts INDEXED BY chatbot_provider_receipt_budget WHERE site_id=? AND received_at BETWEEN ? AND ? ORDER BY received_at DESC LIMIT ${SOURCE_LIMIT}`,
 flow:`SELECT created_at AS atMs,state AS code,CASE WHEN state IN ('succeeded','failed','uncertain') THEN updated_at ELSE NULL END AS finalizedAtMs,NULL AS revision,
 CASE WHEN kind='delay' AND capability IS NULL THEN 'delay' ELSE capability END AS detail
 FROM chatbot_flow_effects INDEXED BY chatbot_flow_effect_budget WHERE site_id=? AND created_at BETWEEN ? AND ? ORDER BY created_at DESC LIMIT ${SOURCE_LIMIT}`
};
const int=(n:unknown,min:number,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const oneOf=(n:unknown,values:readonly string[]):n is string=>typeof n==="string"&&values.includes(n);
function project(kind:Kind,r:Row,since:number,now:number):Event|null{
 if(!int(r.atMs,since,now))return null;
 const {code,atMs,revision,finalizedAtMs,detail}=r;
 if(kind==="inbox"){
  if(!oneOf(code,inboxStates)||!int(revision,1)||detail!==null)return null;
  if(["queued","leased","processing"].includes(code)?finalizedAtMs!==null:!int(finalizedAtMs,atMs,now))return null;
 }else if(kind==="send"){
  if(!oneOf(code,sendStates)||!int(revision,1)||finalizedAtMs!==null||detail!==null)return null;
 }else if(kind==="provider"){
  if(code!=="received"||!int(revision,1)||finalizedAtMs!==null||!oneOf(detail,providerTypes))return null;
 }else{
  if(!oneOf(code,flowStates)||revision!==null||!oneOf(detail,flowTypes)||code==="scheduled"&&detail!=="delay"||detail==="delay"&&!["scheduled","succeeded","failed"].includes(code))return null;
  if(["succeeded","failed","uncertain"].includes(code)?!int(finalizedAtMs,atMs,now):finalizedAtMs!==null)return null;
 }
 return {kind,code,atMs,finalizedAtMs:finalizedAtMs as number|null,revision:revision as number|null,detail:detail as string|null};
}
export async function readPrivateActivityTimeline(env:Env,siteId:string,now=Date.now()){
 if(!/^[A-Za-z0-9_-]{1,128}$/u.test(siteId)||!int(now,0,Number.MAX_SAFE_INTEGER-DAY))throw Error("INVALID_PRIVATE_TIMELINE_CONTEXT");
 const since=Math.max(0,now-DAY);
 const results=await Promise.all(sources.map(async kind=>{
  try{
   const rows=(await env.DB.prepare(statements[kind]).bind(siteId,since,now).all<Row>()).results;
   if(!Array.isArray(rows)||rows.length>SOURCE_LIMIT)return null;
   const events:Event[]=[];
   for(const r of rows){const event=project(kind,r,since,now);if(!event)return null;events.push(event);}
   return {kind,events,limited:events.length===SOURCE_LIMIT};
  }catch{return null;}
 }));
 const events=results.flatMap(r=>r?.events??[]);
 events.sort((a,b)=>b.atMs-a.atMs||sources.indexOf(a.kind)-sources.indexOf(b.kind)||a.code.localeCompare(b.code)||(b.revision??0)-(a.revision??0)||(a.detail??"").localeCompare(b.detail??"")||(b.finalizedAtMs??0)-(a.finalizedAtMs??0));
 const available=sources.filter((_,i)=>results[i]!==null);
 return {source:"stored_private_activity_timeline" as const,liveProviderCheck:false as const,historyCorrelated:false as const,
  windowMs:DAY,limit:LIMIT,code:available.length===0?"storage_unavailable" as const:available.length!==sources.length?"partial" as const:"ready" as const,
  available,limited:available.length===0?null:events.length>LIMIT||results.some(r=>r?.limited===true),events:events.slice(0,LIMIT)};
}
