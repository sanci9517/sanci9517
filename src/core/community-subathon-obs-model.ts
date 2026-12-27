import {projectSubathonClock,type SubathonClock} from "./community-subathon-clock";
/** A separately confirmed, deliberately short-lived projection of one manual run.
 * No clock mutation, automatic time addition, payment, token provisioning or text. */
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export const SUBATHON_OBS_TTL_MS=600000;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
export type SubathonOBSAction={action:"prepare";expectedVersion:number;expectedClockVersion:number;confirmed:true;requestId:string}|{action:"revoke";expectedVersion:number;requestId:string};
export function validSubathonOBSAction(v:unknown):v is SubathonOBSAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const a=v as SubathonOBSAction;
 if(typeof a.requestId!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(a.requestId)||!integer(a.expectedVersion,0,999))return false;
 return a.action==="prepare"?exact(a,["action","expectedVersion","expectedClockVersion","confirmed","requestId"])&&integer(a.expectedClockVersion,1,1000000)&&a.confirmed===true:
 a.action==="revoke"&&exact(a,["action","expectedVersion","requestId"])&&a.expectedVersion>0;
}
export function subathonOBSExpiry(now:number,tokenExpiry:number):number|null{
 if(!integer(now,0,Number.MAX_SAFE_INTEGER-SUBATHON_OBS_TTL_MS)||!integer(tokenExpiry,now+1,Number.MAX_SAFE_INTEGER))return null;
 return Math.min(tokenExpiry,now+SUBATHON_OBS_TTL_MS);
}
/** Only call after obtaining a single confirmed database snapshot of all
 * original actor, session, tenant, host, channel and overlay-token fences. */
export function projectSubathonOBS(clock:SubathonClock,grant:{version:number;state:"prepared"|"revoked";startVersion:number;recordedAtMs:number;expiresAtMs:number},currentStartVersion:number,now:number){
 if(!integer(grant.version,1,1000)||grant.state!=="prepared"||!integer(grant.startVersion,1,1000000)||grant.startVersion!==currentStartVersion||
 !integer(grant.recordedAtMs,0,Number.MAX_SAFE_INTEGER-SUBATHON_OBS_TTL_MS)||!integer(grant.expiresAtMs,grant.recordedAtMs+1,grant.recordedAtMs+SUBATHON_OBS_TTL_MS)||
 !integer(now,grant.recordedAtMs,grant.expiresAtMs-1)||clock.version<grant.startVersion)return null;
 const p=projectSubathonClock(clock,now);if(!p)return null;
 return {version:grant.version,state:p.state,remainingMs:p.remainingMs,clockVersion:p.version,expiresInMs:Math.min(15000,grant.expiresAtMs-now)};
}
