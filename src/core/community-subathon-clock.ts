/** Pure integer-millisecond state machine for the creator's private manual
 * subathon clock. No provider, payment, rewards, public or overlay side effects.
 * The persistence boundary supplies authoritative server time and exact revision. */
const MAX_MS=7*24*60*60*1000,MIN_START_MS=60*1000,MAX_ADJUST_MS=60*60*1000;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
export type SubathonClock={version:number;state:"running"|"paused"|"ended";capMs:number;allocatedMs:number;remainingMs:number;recordedAtMs:number;deadlineMs:number|null};
export type SubathonOperation={action:"start";expectedVersion:number;initialSeconds:number;capSeconds:number}|{action:"pause"|"resume"|"end";expectedVersion:number}|{action:"adjust";expectedVersion:number;deltaSeconds:number};
export function validSubathonClock(v:unknown):v is SubathonClock{
 if(!exact(v,["version","state","capMs","allocatedMs","remainingMs","recordedAtMs","deadlineMs"]))return false;const s=v as SubathonClock;
 if(!integer(s.version,1,1_000_000)||!integer(s.capMs,MIN_START_MS,MAX_MS)||s.capMs%1000!==0||!integer(s.allocatedMs,MIN_START_MS,s.capMs)||s.allocatedMs%1000!==0||!integer(s.remainingMs,0,s.allocatedMs)||!integer(s.recordedAtMs,0,Number.MAX_SAFE_INTEGER-MAX_MS))return false;
 if(s.state==="running")return s.remainingMs>0&&s.deadlineMs===s.recordedAtMs+s.remainingMs;
 if(s.deadlineMs!==null)return false;
 return s.state==="paused"&&s.remainingMs>0||s.state==="ended"&&s.remainingMs===0;
}
export function validSubathonOperation(v:unknown):v is SubathonOperation{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as SubathonOperation;
 if(!integer(a.expectedVersion,0,999_999))return false;
 if(a.action==="start")return exact(v,["action","expectedVersion","initialSeconds","capSeconds"])&&integer(a.initialSeconds,60,MAX_MS/1000)&&integer(a.capSeconds,a.initialSeconds,MAX_MS/1000);
 if(a.action==="adjust")return exact(v,["action","expectedVersion","deltaSeconds"])&&integer(a.deltaSeconds,-MAX_ADJUST_MS/1000,MAX_ADJUST_MS/1000)&&a.deltaSeconds!==0;
 return ["pause","resume","end"].includes(a.action)&&exact(v,["action","expectedVersion"]);
}
export type SubathonProjection={version:number;state:"running"|"paused"|"ended";remainingMs:number;capMs:number;allocatedMs:number;serverNowMs:number};
export function projectSubathonClock(s:SubathonClock,now:number):SubathonProjection|null{
 if(!validSubathonClock(s)||!integer(now,s.recordedAtMs,Number.MAX_SAFE_INTEGER-MAX_MS))return null;
 const remainingMs=s.state==="running"?Math.max(0,s.deadlineMs!-now):s.remainingMs;
 return {version:s.version,state:remainingMs===0?"ended":s.state,remainingMs,capMs:s.capMs,allocatedMs:s.allocatedMs,serverNowMs:now};
}
export function nextSubathonClock(previous:SubathonClock|null,a:SubathonOperation,now:number):SubathonClock|null{
 if(!validSubathonOperation(a)||!integer(now,0,Number.MAX_SAFE_INTEGER-MAX_MS))return null;
 if(previous&&(!validSubathonClock(previous)||now<previous.recordedAtMs))return null;
 if(a.expectedVersion!==(previous?.version??0))return null;
 const prior=previous?projectSubathonClock(previous,now):null;if(previous&&!prior)return null;
 const version=a.expectedVersion+1;
 function build(state:SubathonClock["state"],remainingMs:number,capMs:number,allocatedMs:number):SubathonClock{
  return {version,state,capMs,allocatedMs,remainingMs,recordedAtMs:now,deadlineMs:state==="running"?now+remainingMs:null};
 }
 if(a.action==="start")return prior&&prior.state!=="ended"?null:build("running",a.initialSeconds*1000,a.capSeconds*1000,a.initialSeconds*1000);
 if(!prior||prior.state==="ended")return null;
 switch(a.action){
  case "pause":return prior.state==="running"?build("paused",prior.remainingMs,prior.capMs,prior.allocatedMs):null;
  case "resume":return prior.state==="paused"?build("running",prior.remainingMs,prior.capMs,prior.allocatedMs):null;
  case "end":return build("ended",0,prior.capMs,prior.allocatedMs);
  case "adjust":{
   // Positive corrections consume cumulative allocation. Elapsed time and
   // negative corrections cannot restore the hard session budget.
   const delta=a.deltaSeconds>0?Math.min(a.deltaSeconds*1000,prior.capMs-prior.allocatedMs):a.deltaSeconds*1000;
   const remaining=Math.max(0,prior.remainingMs+delta);if(remaining===prior.remainingMs)return null;
   return build(remaining===0?"ended":prior.state,remaining,prior.capMs,prior.allocatedMs+Math.max(0,delta));
  }
  default:return null;
 }
}
