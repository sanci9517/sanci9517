import {fetchPublicSchedule} from '../editor-v2/core/domain-source.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';
import {scheduleStartEpoch} from '../editor-v2/core/schedule-time.js';
import {sanciNextStreamCaption} from './sanci-home-next.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';

const source={mode:'next',limit:1,statuses:['scheduled'],order:'asc'};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const channel='https://www.twitch.tv/sanci9517';
const fixedClock=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const localDate=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',weekday:'long',month:'long',day:'numeric'});

const stamp=time=>new Date(time).toISOString().replace(/[-:]|\.\d{3}/g,'');
const escaped=value=>String(value).replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g,'')
 .replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&');

function foldCalendarLine(line){
 let bytes=0,out='';
 for(const ch of line){
  const n=ch.codePointAt(0),len=n<128?1:n<2048?2:n<65536?3:4;
  if(bytes+len>75){out+='\r\n ';bytes=1}
  out+=ch;bytes+=len;
 }
 return out;
}

export function sanciScheduleEvent(event,now=Date.now()){
 const upcoming=sanciNextStreamCaption(event,now);
 if(!upcoming)return null;
 const end=scheduleStartEpoch(event.endsAt),asset=event.imageAssetId;
 return {id:typeof event.id==='string'&&uuid.test(event.id)?event.id:null,
  title:upcoming.title,start:upcoming.start,end:end!==null&&end>upcoming.start?end:null,
  date:localDate.format(upcoming.start),clock:fixedClock.format(upcoming.start),
  image:typeof asset==='string'&&uuid.test(asset)?'/media/'+asset:null,
  url:event.url===channel?channel:null};
}

export function buildSanciCalendar(event,now=Date.now()){
 const next=sanciScheduleEvent(event,now);
 if(!next?.id)return null;
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SANCI//Adasrend//HU','CALSCALE:GREGORIAN','METHOD:PUBLISH',
  'BEGIN:VEVENT','UID:'+next.id+'@sanci-adasrend','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(next.start)];
 if(next.end!==null)lines.push('DTEND:'+stamp(next.end));
 lines.push('SUMMARY:'+escaped(next.title));
 if(next.url)lines.push('URL:'+next.url);
 lines.push('END:VEVENT','END:VCALENDAR');
 return lines.map(foldCalendarLine).join('\r\n')+'\r\n';
}

export function mountScheduleSpotlight(root,fetchSchedule=fetchPublicSchedule){
 const board=root.querySelector('[data-dd-role="schedule-board"]');
 if(!board||root.querySelector('.dd-schedule-next-card'))return;
 const doc=root.ownerDocument,win=doc.defaultView;
 if(!win)return;
 const ctrl=new AbortController();
 let blob=null,expiry=null,card=null;
 const add=(tag,cls,label)=>{
  const el=doc.createElement(tag);el.className=cls;if(label)el.textContent=label;
  return el;
 };
 const clear=()=>{
  card?.remove();card=null;
  if(expiry!==null){win.clearTimeout(expiry);expiry=null}
  if(blob!==null){win.URL.revokeObjectURL(blob);blob=null}
 };
 const expireAt=at=>{
  if(at<=Date.now()){clear();return;}
  expiry=win.setTimeout(()=>expireAt(at),Math.min(at-Date.now()+10,2_147_400_000));
 };
 fetchSchedule(source,undefined,{signal:ctrl.signal}).then(events=>{
  const event=events[0],next=sanciScheduleEvent(event);
  if(!next||ctrl.signal.aborted||!board.isConnected||root.querySelector('.dd-schedule-next-card'))return;
  card=add('section','dd-schedule-next-card');card.setAttribute('aria-labelledby','sanci-schedule-next-title');
  const copy=add('div','dd-schedule-next-copy');
  const heading=add('h2','dd-schedule-next-title',next.title);heading.id='sanci-schedule-next-title';
  const date=add('time','dd-schedule-next-date');date.dateTime=new Date(next.start).toISOString();
  date.append(add('strong','dd-schedule-next-clock',next.clock),add('span','dd-schedule-next-day',next.date+' · magyar idő'));
  copy.append(add('span','dd-schedule-next-kicker','KÖVETKEZŐ MEGHIRDETETT ADÁS'),heading,date);
  const links=add('div','dd-schedule-next-actions');
  if(next.url){
   const watch=add('a','dd-schedule-next-watch','Twitch-csatorna ↗');watch.href=next.url;links.append(watch);
  }
  const ics=buildSanciCalendar(event);
  if(ics&&typeof win.URL.createObjectURL==='function'&&typeof win.URL.revokeObjectURL==='function'){
   blob=win.URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}));
   const calendar=add('a','dd-schedule-next-save','Naptárfájl letöltése');calendar.href=blob;calendar.download='sanci-kovetkezo-adas.ics';
   links.append(calendar);
  }
  copy.append(links);card.append(copy);
  if(next.image){
   const art=add('div','dd-schedule-next-art');
   const image=add('img','dd-schedule-next-image');
   image.alt='';image.src=next.image;image.width=1600;image.height=900;image.decoding='async';
   image.addEventListener('error',()=>{art.remove();card?.classList.remove('dd-schedule-next-has-art')},{once:true});
   art.append(image);card.append(art);card.classList.add('dd-schedule-next-has-art');
  }
  board.before(card);expireAt(next.start);
 }).catch(()=>{});
 return ()=>{ctrl.abort();clear()};
}
