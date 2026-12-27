/** Review-gated, exact-target, community queue operations. No generic action
 * resolver: explicit server command shape and admin-selected channel/round.
 * The deployment flags remain absent/off unless separately approved. */
import type {ChatbotCommand} from "./chatbot-commands";
import {readTargetedCommunityQueue,type TargetedCommunityQueueProof,type QueueOperation,type Kind} from "./community-participation";
export type ManagedCommunityFlags={
 COMMUNITY_PARTICIPATION_ENABLED?:string;COMMUNITY_CHAT_INGRESS_READY?:string;
 TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY?:string;TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY?:string;
 COMMUNITY_GIVEAWAYS_ENABLED?:string;TWITCH_MANAGED_BOT_GIVEAWAY_READY?:string;
};
export function managedCommunityQueueFlag(env:ManagedCommunityFlags,operation:QueueOperation="position",kind:Kind="game"):boolean{
 return env.COMMUNITY_PARTICIPATION_ENABLED==="enabled"&&env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&(kind==="giveaway"?env.COMMUNITY_GIVEAWAYS_ENABLED==="enabled"&&env.TWITCH_MANAGED_BOT_GIVEAWAY_READY==="enabled":env.TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY==="enabled"&&(operation==="position"||env.TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY==="enabled"));
}
const shape={
 position:["sor","Sorállapot"],
 join:["kor","Jelentkezés a sorba"],
 leave:["kilep","Kilépés a sorból"]
} as const;
const giveawayShape={position:["nyeremenyinfo","Saját nyereményjáték-jelentkezés"],join:["nyeremeny","Ingyenes nyereményjáték-jelentkezés"],leave:["visszavon","Nyereményjáték-jelentkezés visszavonása"]} as const;
export function managedCommunityQueueTarget(c:ChatbotCommand):{channelId:string;roundId:string;operation:QueueOperation;kind?:"giveaway"}|null{
 if(c.pointsCost!==0||c.availability!=="always"||c.replyMode!=="reply"||c.aliases.length!==0||c.argumentPolicy!==undefined)return null;
 const match=/^community\.(queue|giveaway)\.(position|join|leave):([1-9]\d{0,31}):([A-Za-z0-9_-]{1,80})$/u.exec(c.actionRef??"");
 if(!match)return null;
 const operation=match[2] as QueueOperation,kind=match[1]==="giveaway"?"giveaway":"game",selected=kind==="giveaway"?giveawayShape:shape;
 if(kind==="giveaway"&&(c.publicListed||c.roles.anyOf.length||c.roles.allOf.length||c.roles.noneOf.length||c.roles.ownerBypass))return null;
 return c.trigger===selected[operation][0]&&c.template===selected[operation][1]?{channelId:match[3]!,roundId:match[4]!,operation,...(kind==="giveaway"?{kind:"giveaway" as const}:{})}:null;
}
/** Probe the real installed domain, not only the flag. Existing canonical
 * round owner remains authoritative; draft-only/rehearsal/foreign IDs fail. */
export async function managedCommunityQueueReady(env:ManagedCommunityFlags&{DB:D1Database},siteId:string,channelId:string,roundId:string,now=Date.now(),operation:QueueOperation="position",kind:Kind="game"):Promise<boolean>{
 if(!managedCommunityQueueFlag(env,operation,kind))return false;
 // The canonical projection validates all referenced domain tables/columns.
 // "0" is not a real Twitch viewer; this probe never writes or exposes data.
 try{
  if(operation!=="position")await env.DB.prepare("SELECT 1 FROM community_chat_receipts WHERE site_id=? AND message_id=? LIMIT 1").bind(siteId,"activation-schema-probe").first();
  return !!await readTargetedCommunityQueue(env.DB,siteId,channelId,roundId,"0",["subscriber","vip","moderator"],now,kind==="game"?"position":operation,kind);
 }catch{return false;}
}
export function formatManagedCommunityQueue(proof:Pick<TargetedCommunityQueueProof,"state"|"operation"|"kind">):string{
 const row=proof.state;
 if(proof.kind==="giveaway"){const own=row.status==="waiting"?"Jelentkeztél az ingyenes nyereményjátékra.":"Nem szerepelsz a jelentkezők között.";return own+" Jelentkezők: "+row.count+".";}
 const q=row.queue!;
 const phase=row.state==="paused"?"Az új jelentkezés szünetel. ":"";
 const totals=`Férőhely: ${q.seatedCount}/${q.capacity}; várólista: ${q.waitlistCount}.`;
 if(row.status==="waiting"&&row.position!==null){
  const prefix=proof.operation==="join"?"A sorban vagy. ":proof.operation==="leave"?"A kilépés nem történt meg; még a sorban vagy. ":"";
  return phase+prefix+(row.position<=q.capacity?`${row.position}. helyen vársz.`:`${row.position-q.capacity}. helyen vagy a várólistán.`)+" "+totals;
 }
 if(row.status==="called")return phase+"Már behívtak ebben a körben. "+totals;
 return phase+(proof.operation==="join"?"Nem kerültél a sorba. ":"Jelenleg nem szerepelsz a várakozók között. ")+totals;
}
