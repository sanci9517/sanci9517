/** Review-gated, exact-target, read-only queue status. No generic action
 * resolver: explicit server command shape and admin-selected channel/round.
 * The deployment flag remains absent/off unless separately approved. */
import type {ChatbotCommand} from "./chatbot-commands";
import {readTargetedCommunityQueue,type TargetedCommunityQueueProof} from "./community-participation";
export type ManagedCommunityFlags={
 COMMUNITY_PARTICIPATION_ENABLED?:string;COMMUNITY_CHAT_INGRESS_READY?:string;
 TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY?:string;
};
export function managedCommunityQueueFlag(env:ManagedCommunityFlags):boolean{
 return env.COMMUNITY_PARTICIPATION_ENABLED==="enabled"&&env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&env.TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY==="enabled";
}
export function managedCommunityQueueTarget(c:ChatbotCommand):{channelId:string;roundId:string}|null{
 if(c.pointsCost!==0||c.availability!=="always"||c.replyMode!=="reply"||c.template!=="Sorállapot"||c.aliases.length!==0||c.trigger!=="sor")return null;
 const match=/^community\.queue\.position:([1-9]\d{0,31}):([A-Za-z0-9_-]{1,80})$/u.exec(c.actionRef??"");
 return match?{channelId:match[1]!,roundId:match[2]!}:null;
}
/** Probe the real installed domain, not only the flag. Existing canonical
 * round owner remains authoritative; draft-only/rehearsal/foreign IDs fail. */
export async function managedCommunityQueueReady(env:ManagedCommunityFlags&{DB:D1Database},siteId:string,channelId:string,roundId:string,now=Date.now()):Promise<boolean>{
 if(!managedCommunityQueueFlag(env))return false;
 // The canonical projection validates all referenced domain tables/columns.
 // "0" is not a real Twitch viewer; this probe never writes or exposes data.
 try{return !!await readTargetedCommunityQueue(env.DB,siteId,channelId,roundId,"0",["subscriber","vip","moderator"],now);
 }catch{return false;}
}
export function formatManagedCommunityQueue(proof:TargetedCommunityQueueProof):string{
 const row=proof.state,q=row.queue!;
 const phase=row.state==="paused"?"Az új jelentkezés szünetel. ":"";
 const totals=`Férőhely: ${q.seatedCount}/${q.capacity}; várólista: ${q.waitlistCount}.`;
 if(row.status==="waiting"&&row.position!==null)return phase+(row.position<=q.capacity?`${row.position}. helyen vársz.`:`${row.position-q.capacity}. helyen vagy a várólistán.`)+" "+totals;
 if(row.status==="called")return phase+"Már behívtak ebben a körben. "+totals;
 return phase+"Jelenleg nem szerepelsz a várakozók között. "+totals;
}
