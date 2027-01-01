/** Command-local clock values are derived only from the accepted signed chat
 * delivery timestamp. No fallback to processing time, viewer input, provider
 * lookup or ambient machine locale. Preview supplies an explicit synthetic
 * event timestamp through the same resolver. */
export const CHATBOT_COMMAND_CLOCK_VARIABLES=Object.freeze([
 "clock.utc_date","clock.utc_time","clock.utc_iso","clock.unix_seconds",
 "clock.budapest_date","clock.budapest_time",
 "clock.utc_date_hu","clock.utc_time_hu","clock.utc_date_en","clock.utc_time_en",
 "clock.budapest_date_hu","clock.budapest_time_hu","clock.budapest_date_en","clock.budapest_time_en",
] as const);
type ClockVariable=typeof CHATBOT_COMMAND_CLOCK_VARIABLES[number];
export const chatbotCommandClockVariable=(name:string):name is ClockVariable=>(CHATBOT_COMMAND_CLOCK_VARIABLES as readonly string[]).includes(name);
const budapest=new Intl.DateTimeFormat("en-GB",{
 timeZone:"Europe/Budapest",calendar:"gregory",numberingSystem:"latn",hourCycle:"h23",
 year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",
});
const localizedFormatter=(locale:"hu"|"en",kind:"date"|"time",timeZone:"UTC"|"Europe/Budapest")=>new Intl.DateTimeFormat(locale==="hu"?"hu-HU":"en-US",{
 timeZone,calendar:"gregory",numberingSystem:"latn",
 ...(kind==="date"?{year:"numeric",month:"long",day:"numeric"}:{hourCycle:locale==="hu"?"h23":"h12",hour:locale==="hu"?"2-digit":"numeric",minute:"2-digit",second:"2-digit"}),
});
const localizedClockFormatters=Object.freeze({
 hu:Object.freeze({utc:Object.freeze({date:localizedFormatter("hu","date","UTC"),time:localizedFormatter("hu","time","UTC")}),budapest:Object.freeze({date:localizedFormatter("hu","date","Europe/Budapest"),time:localizedFormatter("hu","time","Europe/Budapest")})}),
 en:Object.freeze({utc:Object.freeze({date:localizedFormatter("en","date","UTC"),time:localizedFormatter("en","time","UTC")}),budapest:Object.freeze({date:localizedFormatter("en","date","Europe/Budapest"),time:localizedFormatter("en","time","Europe/Budapest")})}),
});
function formattedParts(formatter:Intl.DateTimeFormat,date:Date){return Object.fromEntries(formatter.formatToParts(date).map(part=>[part.type,part.value]));}
export function resolveChatbotCommandClock(name:ClockVariable,value:unknown):string|null{
 if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0||value>253402300799999)return null;
 const date=new Date(value),iso=date.toISOString();
 if(name==="clock.utc_iso")return iso;
 if(name==="clock.utc_date")return iso.slice(0,10);
 if(name==="clock.utc_time")return iso.slice(11,19);
 if(name==="clock.unix_seconds")return String(Math.floor(value/1000));
 const localized=/^clock\.(utc|budapest)_(date|time)_(hu|en)$/u.exec(name);
 if(localized){
  const zone=localized[1] as "utc"|"budapest",kind=localized[2] as "date"|"time",locale=localized[3] as "hu"|"en";
  const parts=formattedParts(localizedClockFormatters[locale][zone][kind],date);
  if(kind==="date"){
   if(!parts.year||!parts.month||!parts.day)return null;
   return locale==="hu"?`${parts.year}. ${parts.month} ${parts.day}.`:`${parts.month} ${parts.day}, ${parts.year}`;
  }
  if(!parts.hour||!parts.minute||!parts.second)return null;
  const time=`${parts.hour.padStart(2,"0")}:${parts.minute}:${parts.second}`;
  return locale==="en"&&parts.dayPeriod?`${time} ${parts.dayPeriod}`:time;
 }
 const parts=Object.fromEntries(budapest.formatToParts(date).map(p=>[p.type,p.value]));
 const localDate=parts.year.padStart(4,"0")+"-"+parts.month+"-"+parts.day,localTime=parts.hour+":"+parts.minute+":"+parts.second;
 if(!/^\d{4}-\d{2}-\d{2}$/u.test(localDate)||!/^\d{2}:\d{2}:\d{2}$/u.test(localTime))return null;
 return name==="clock.budapest_date"?localDate:localTime;
}
