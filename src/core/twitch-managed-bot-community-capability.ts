/** Review-gated, exact-target, community queue operations. No generic action
 * resolver: explicit server command shape and admin-selected channel/round.
 * The deployment flags remain absent/off unless separately approved. */
import type {ChatbotCommand} from "./chatbot-commands";
import {readTargetedCommunityQueue,type TargetedCommunityQueueProof,type QueueOperation} from "./community-participation";
export type ManagedCommunityFlags={
 COMMUNITY_PARTICIPATION_ENABLED?:string;COMMUNITY_CHAT_INGRESS_READY?:string;
 TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY?:string;TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY?:string;
};
export function managedCommunityQueueFlag(env:ManagedCommunityFlags,operation:QueueOperation="position"):boolean{
 return env.COMMUNITY_PARTICIPATION_ENABLED==="enabled"&&env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&env.TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY==="enabled"&&
   (operation==="position"||env.TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY==="enabled");
}
const shape={
 position:["sor","Sorállapot"],
 join:["kor","Jelentkezés a sorba"],
 leave:["kilep","Kilépés a sorból"]
} as const;
export function managedCommunityQueueTarget(c:ChatbotCommand):{channelId:string;roundId:string;operation:QueueOperation}|null{
 if(c.pointsCost!==0||c.availability!=="always"||c.replyMode!=="reply"||c.aliases.length!==0||c.argumentPolicy!==undefined)return null;
 const match=/^community\.queue\.(position|join|leave):([1-9]\d{0,31}):([A-Za-z0-9_-]{1,80})$/u.exec(c.actionRef??"");
 if(!match)return null;
 const operation=match[1] as QueueOperation;
 return c.trigger===shape[operation][0]&&c.template===shape[operation][1]?{channelId:match[2]!,roundId:match[3]!,operation}:null;
}
/** Probe the real installed domain, not only the flag. Existing canonical
 * round owner remains authoritative; draft-only/rehearsal/foreign IDs fail. */
export async function managedCommunityQueueReady(env:ManagedCommunityFlags&{DB:D1Database},siteId:string,channelId:string,roundId:string,now=Date.now(),operation:QueueOperation="position"):Promise<boolean>{
 if(!managedCommunityQueueFlag(env,operation))return false;
 // The canonical projection validates all referenced domain tables/columns.
 // "0" is not a real Twitch viewer; this probe never writes or exposes data.
 try{
  if(operation!=="position")await env.DB.prepare("SELECT 1 FROM community_chat_receipts WHERE site_id=? AND message_id=? LIMIT 1").bind(siteId,"activation-schema-probe").first();
  return !!await readTargetedCommunityQueue(env.DB,siteId,channelId,roundId,"0",["subscriber","vip","moderator"],now);
 }catch{return false;}
}
export function formatManagedCommunityQueue(proof:Pick<TargetedCommunityQueueProof,"state"|"operation">):string{
 const row=proof.state,q=row.queue!;
 const phase=row.state==="paused"?"Az új jelentkezés szünetel. ":"";
 const totals=`Férőhely: ${q.seatedCount}/${q.capacity}; várólista: ${q.waitlistCount}.`;
 if(row.status==="waiting"&&row.position!==null){
  const prefix=proof.operation==="join"?"A sorban vagy. ":proof.operation==="leave"?"A kilépés nem történt meg; még a sorban vagy. ":"";
  return phase+prefix+(row.position<=q.capacity?`${row.position}. helyen vársz.`:`${row.position-q.capacity}. helyen vagy a várólistán.`)+" "+totals;
 }
 if(row.status==="called")return phase+"Már behívtak ebben a körben. "+totals;
 return phase+(proof.operation==="join"?"Nem kerültél a sorba. ":"Jelenleg nem szerepelsz a várakozók között. ")+totals;
}
