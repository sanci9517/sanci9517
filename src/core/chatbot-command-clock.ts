/** Command-local clock values are derived only from the accepted signed chat
 * delivery timestamp. No fallback to processing time, viewer input, provider
 * lookup or ambient machine locale. Preview supplies an explicit synthetic
 * event timestamp through the same resolver. */
export const CHATBOT_COMMAND_CLOCK_VARIABLES=Object.freeze([
 "clock.utc_date","clock.utc_time","clock.utc_iso","clock.unix_seconds",
 "clock.budapest_date","clock.budapest_time",
] as const);
type ClockVariable=typeof CHATBOT_COMMAND_CLOCK_VARIABLES[number];
export const chatbotCommandClockVariable=(name:string):name is ClockVariable=>(CHATBOT_COMMAND_CLOCK_VARIABLES as readonly string[]).includes(name);
const budapest=new Intl.DateTimeFormat("en-GB",{
 timeZone:"Europe/Budapest",calendar:"gregory",numberingSystem:"latn",hourCycle:"h23",
 year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",
});
export function resolveChatbotCommandClock(name:ClockVariable,value:unknown):string|null{
 if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0||value>253402300799999)return null;
 const date=new Date(value),iso=date.toISOString();
 if(name==="clock.utc_iso")return iso;
 if(name==="clock.utc_date")return iso.slice(0,10);
 if(name==="clock.utc_time")return iso.slice(11,19);
 if(name==="clock.unix_seconds")return String(Math.floor(value/1000));
 const parts=Object.fromEntries(budapest.formatToParts(date).map(p=>[p.type,p.value]));
 const localDate=parts.year.padStart(4,"0")+"-"+parts.month+"-"+parts.day,localTime=parts.hour+":"+parts.minute+":"+parts.second;
 if(!/^\d{4}-\d{2}-\d{2}$/u.test(localDate)||!/^\d{2}:\d{2}:\d{2}$/u.test(localTime))return null;
 return name==="clock.budapest_date"?localDate:localTime;
}
