/** Bounded, read-only normalized stored timer release vs saved draft projection.
 * Nothing in this projection is an activation, restore or provider permission. */
import type { ChatbotConfig } from "./chatbot-commands";
import type { ChatbotTimer } from "./chatbot-timers";
import { managedTimerSupported, resolveManagedTimerRotationItem } from "./twitch-managed-bot-timer-capability";

export const managedTimerComparisonFields = ["schedule","timezone","window","stream-conditions","quiet-hours","activity","delivery-limits","rotation","command-reference"] as const;
export type ManagedTimerComparisonField=typeof managedTimerComparisonFields[number];
export type ManagedTimerComparisonRow=Readonly<{id:string;state:"unchanged"|"modified"|"added"|"removed"|"disabled"|"disabled-in-draft";fields:readonly ManagedTimerComparisonField[];draftSupported:boolean|null}>;
export type ManagedTimerComparison=Readonly<{version:1;scope:"saved-draft-vs-stored-timer-release";draftRevision:number;releaseRevision:number;timerActivationVersion:number;commandActivationVersion:number;draftCount:number;activeCount:number;rows:readonly ManagedTimerComparisonRow[]}>;
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const id=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(s);
const version=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=1&&n<=2147483647;
function commandReplies(timer:ChatbotTimer,config:ChatbotConfig){
 // The actual managed runtime resolver decides support and fixed message.
 // Do not return the reference, message, template or command ID to the UI.
 return timer.rotation.items.filter(i=>i.kind==="command").map(i=>resolveManagedTimerRotationItem(timer,i,config));
}
export function compareManagedTimerRelease(active:readonly ChatbotTimer[],draft:readonly ChatbotTimer[],activeCommands:ChatbotConfig,draftCommands:ChatbotConfig,versions:{draftRevision:number;releaseRevision:number;timerActivationVersion:number;commandActivationVersion:number},activityReady:boolean):ManagedTimerComparison|null{
 if(!Object.values(versions).every(version)||versions.draftRevision<versions.releaseRevision||activeCommands.revision!==versions.releaseRevision||draftCommands.revision!==versions.draftRevision||activeCommands.siteId!==draftCommands.siteId||activeCommands.channelId!==draftCommands.channelId||activeCommands.botUserId!==draftCommands.botUserId||activeCommands.platform!=="twitch"||draftCommands.platform!=="twitch"||!activeCommands.enabled||!draftCommands.enabled||active.length<1||active.length>30||draft.length>30||!active.every(t=>id(t.id)&&t.enabled&&t.channelId===activeCommands.channelId&&t.revision===versions.releaseRevision&&managedTimerSupported(t,activeCommands,activityReady))||!draft.every(t=>id(t.id)&&t.channelId===null&&t.revision===versions.draftRevision)||new Set(active.map(t=>t.id)).size!==active.length||new Set(draft.map(t=>t.id)).size!==draft.length)return null;
 const byActive=new Map(active.map(t=>[t.id,t])),byDraft=new Map(draft.map(t=>[t.id,t])),rows:ManagedTimerComparisonRow[]=[];
 for(const timerId of [...new Set([...byActive.keys(),...byDraft.keys()])].sort()){
  const a=byActive.get(timerId),d=byDraft.get(timerId),supported=d?.enabled?managedTimerSupported(d,draftCommands,activityReady):null;
  if(!a){rows.push({id:timerId,state:d!.enabled?"added":"disabled",fields:[],draftSupported:supported});continue;}
  if(!d){rows.push({id:timerId,state:"removed",fields:[],draftSupported:null});continue;}
  if(!d.enabled){rows.push({id:timerId,state:"disabled-in-draft",fields:[],draftSupported:null});continue;}
  const fields:ManagedTimerComparisonField[]=[];
  if(!equal(a.schedule,d.schedule))fields.push("schedule");
  if(a.timezone!==d.timezone)fields.push("timezone");
  if(a.startAt!==d.startAt||a.endAt!==d.endAt)fields.push("window");
  if(a.livePolicy!==d.livePolicy||a.titleEquals!==d.titleEquals||!equal([...a.gameIds].sort(),[...d.gameIds].sort()))fields.push("stream-conditions");
  if(!equal(a.quietHours,d.quietHours))fields.push("quiet-hours");
  if(!equal(a.activity,d.activity))fields.push("activity");
  if(a.cooldownSeconds!==d.cooldownSeconds||a.maxLatenessSeconds!==d.maxLatenessSeconds||a.priority!==d.priority)fields.push("delivery-limits");
  if(!equal(a.rotation,d.rotation))fields.push("rotation");
  if(!equal(commandReplies(a,activeCommands),commandReplies(d,draftCommands)))fields.push("command-reference");
  // A capability or dependency mismatch cannot be claimed unchanged.
  if(!supported&&!fields.length)fields.push("command-reference");
  rows.push({id:timerId,state:fields.length?"modified":"unchanged",fields,draftSupported:supported});
 }
 return {version:1,scope:"saved-draft-vs-stored-timer-release",...versions,draftCount:draft.length,activeCount:active.length,rows};
}
