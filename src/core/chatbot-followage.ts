/** Pure self-followage duration, not a calendar date, other viewer lookup,
 * non-follower assertion, watchtime or provider-derived sample. */
import {normalizeChatbotTimeTarget} from "../../public/admin-chatbot-arguments.js";
export const SELF_FOLLOW_AGE_VARIABLE="user.follow_age";
export const FOLLOW_AGE_SCOPE="moderator:read:followers";
const MAX_SECONDS=4_200_000_000;
export function selfFollowAgeSeconds(value:unknown,eventMs:unknown):number|null{
 if(typeof value!=="string"||!Number.isSafeInteger(eventMs)||typeof eventMs!=="number"||eventMs<0)return null;
 const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/u.exec(value);
 if(!match)return null;
 const base=normalizeChatbotTimeTarget(match[1]+"Z");if(!base)return null;
 const fraction=(match[2]??"").padEnd(9,"0");
 const ms=Date.parse(base)+Number(fraction.slice(0,3))+(Number(fraction.slice(3))>0?1:0);
 if(!Number.isSafeInteger(ms)||ms>eventMs)return null;
 const seconds=Math.floor((eventMs-ms)/1000);
 return seconds>=0&&seconds<=MAX_SECONDS?seconds:null;
}
export function formatSelfFollowAge(seconds:unknown):string|null{
 if(typeof seconds!=="number"||!Number.isSafeInteger(seconds)||seconds<0||seconds>MAX_SECONDS)return null;
 const d=Math.floor(seconds/86400),h=Math.floor(seconds%86400/3600),m=Math.floor(seconds%3600/60);
 return [d?d+" nap":"",h?h+" óra":"",m||!d&&!h?m+" perc":""].filter(Boolean).join(" ");
}
