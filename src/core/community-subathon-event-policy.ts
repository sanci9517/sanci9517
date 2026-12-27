/** Pure policy for future separately confirmed event-to-clock admission.
 * This module never authenticates an event, writes a clock/receipt, queries a
 * provider, or grants any permission. A signed callback and a single exact
 * DB fence must precede any runtime use. */
import {nextSubathonClock,projectSubathonClock,validSubathonClock,type SubathonClock} from "./community-subathon-clock";
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const exact=(v:unknown,keys:readonly string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
export const SUBATHON_EVENT_SCOPE={
 "channel.follow":"moderator:read:followers",
 "channel.subscribe":"channel:read:subscriptions",
 "channel.subscription.gift":"channel:read:subscriptions",
 "channel.cheer":"bits:read"
} as const;
export type SubathonEventType=keyof typeof SUBATHON_EVENT_SCOPE;
export type SubathonEventRates={followSeconds:number;subscriptionSeconds:number;giftSeconds:number;cheerSecondsPer100Bits:number};
export function validSubathonEventRates(v:unknown):v is SubathonEventRates{
 if(!exact(v,["followSeconds","subscriptionSeconds","giftSeconds","cheerSecondsPer100Bits"]))return false;
 const r=v as SubathonEventRates;
 return integer(r.followSeconds,0,300)&&integer(r.subscriptionSeconds,0,3600)&&integer(r.giftSeconds,0,3600)&&integer(r.cheerSecondsPer100Bits,0,600);
}
/** Only the exact retained signed notification's minimal facts. A gifted
 * recipient notification is excluded even when the gift rule is disabled;
 * do not silently substitute a different paid event or infer an entitlement
 * from a resubscription chat message or a Bits-use total. */
export type SubathonEventFacts=
 {type:"channel.follow";followedAtMs:number;viewerKey:string}|
 {type:"channel.subscribe";isGift:boolean}|
 {type:"channel.subscription.gift";count:number}|
 {type:"channel.cheer";bits:number};
export function validSubathonEventFacts(v:unknown):v is SubathonEventFacts{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const f=v as SubathonEventFacts;
 switch(f.type){
  case "channel.follow":return exact(v,["type","followedAtMs","viewerKey"])&&integer(f.followedAtMs,0,Number.MAX_SAFE_INTEGER)&&typeof f.viewerKey==="string"&&/^[a-f0-9]{64}$/u.test(f.viewerKey);
  case "channel.subscribe":return exact(v,["type","isGift"])&&typeof f.isGift==="boolean";
  case "channel.subscription.gift":return exact(v,["type","count"])&&integer(f.count,1,1_000_000_000);
  case "channel.cheer":return exact(v,["type","bits"])&&integer(f.bits,1,1_000_000_000);
  default:return false;
 }
}
export type SubathonEventRun={startVersion:number;confirmedAtMs:number;expiresAtMs:number};
export type SubathonEventDecision={seconds:number;clock:SubathonClock};
/** Delayed/pre-consent events, paused/ended runs and new starts never add
 * time. One signed delivery can request at most one hour, with the original
 * immutable clock allocation limit remaining the second independent cap.
 * Storage must enforce unique exact delivery and follow-per-viewer keys per
 * run, including denied/zero effects, and recheck all current grants. */
export function decideSubathonEventAdd(clock:SubathonClock,rates:unknown,run:SubathonEventRun,currentStartVersion:number,facts:unknown,occurredAtMs:number,now:number):SubathonEventDecision|null{
 if(!validSubathonClock(clock)||!validSubathonEventRates(rates)||!validSubathonEventFacts(facts)||!exact(run,["startVersion","confirmedAtMs","expiresAtMs"])||
 !integer(run.startVersion,1,1_000_000)||run.startVersion!==currentStartVersion||clock.version<run.startVersion||
 !integer(run.confirmedAtMs,0,Number.MAX_SAFE_INTEGER-86400000)||!integer(run.expiresAtMs,run.confirmedAtMs+1,run.confirmedAtMs+86400000)||
 !integer(now,run.confirmedAtMs,run.expiresAtMs-1)||!integer(occurredAtMs,run.confirmedAtMs,now)||now-occurredAtMs>=60000)return null;
 const p=projectSubathonClock(clock,now);if(p?.state!=="running")return null;
 let requested=0;
 switch(facts.type){
  case "channel.follow":
   if(facts.followedAtMs<run.confirmedAtMs||facts.followedAtMs>occurredAtMs||now-facts.followedAtMs>=60000)return null;
   requested=rates.followSeconds;break;
  case "channel.subscribe":requested=facts.isGift?0:rates.subscriptionSeconds;break;
  case "channel.subscription.gift":requested=Math.min(3600,rates.giftSeconds*Math.min(facts.count,3600));break;
  case "channel.cheer":requested=Math.min(3600,rates.cheerSecondsPer100Bits*Math.min(Math.floor(facts.bits/100),3600));break;
 }
 const seconds=Math.min(requested,Math.floor((p.capMs-p.allocatedMs)/1000));
 if(seconds<1)return null;
 const next=nextSubathonClock(clock,{action:"adjust",expectedVersion:clock.version,deltaSeconds:seconds},now);
 if(!next||next.allocatedMs-p.allocatedMs!==seconds*1000)return null;
 return {seconds,clock:next};
}

export type SubathonEventGrantAction={action:"prepare";type:SubathonEventType;expectedVersion:number;expectedClockVersion:number;rateSeconds:number;confirmed:true;requestId:string}|{action:"revoke";type:SubathonEventType;expectedVersion:number;requestId:string};
export function validSubathonEventGrantAction(v:unknown):v is SubathonEventGrantAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const a=v as SubathonEventGrantAction;
 if(typeof a.type!=="string"||!Object.hasOwn(SUBATHON_EVENT_SCOPE,a.type)||!integer(a.expectedVersion,0,999)||typeof a.requestId!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(a.requestId))return false;
 if(a.action==="revoke")return exact(v,["action","type","expectedVersion","requestId"])&&a.expectedVersion>0;
 return a.action==="prepare"&&exact(v,["action","type","expectedVersion","expectedClockVersion","rateSeconds","confirmed","requestId"])&&a.confirmed===true&&integer(a.expectedClockVersion,1,1_000_000)&&integer(a.rateSeconds,1,a.type==="channel.follow"?300:a.type==="channel.cheer"?600:3600);
}
