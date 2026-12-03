import {fetchPublicSchedule} from '../editor-v2/core/domain-source.js';
import {scheduleStartEpoch} from '../editor-v2/core/schedule-time.js';

const scheduleURL='/p/schedule';
const source={mode:'next',limit:1,statuses:['scheduled'],order:'asc'};
const date=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',weekday:'long',month:'short',day:'numeric'});
const time=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

export function sanciNextStreamCaption(event,now=Date.now()){
 const start=scheduleStartEpoch(event?.startsAt);
 if(event?.status!=='scheduled'||start===null||start<=now||!Number.isFinite(now)||typeof event.title!=='string'||!event.title.trim())return null;
 return {start,date:date.format(start)+' · '+time.format(start),title:event.title.trim().slice(0,140)};
}

/** One read from the same public schedule as Adásrend. This is supplementary
 * copy for the existing author-owned link, never a new LIVE claim or timer. */
export function enhanceSanciHomeNext(row){
 if(!row)return null;
 const matches=[...row.querySelectorAll('a[href]')].filter(a=>a.getAttribute('href')===scheduleURL);
 if(matches.length!==1)return null;
 const link=matches[0],doc=row.ownerDocument;
 const ctrl=new AbortController();
 let expiry=null,caption=null,priorDescription=null;
 const id='dd-home-next-caption';
 function remove(){
  if(expiry!==null){clearTimeout(expiry);expiry=null;}
  if(!caption)return;
  caption.remove();caption=null;
  const ids=(link.getAttribute('aria-describedby')||'').split(/\s+/).filter(value=>value&&value!==id);
  if(ids.length)link.setAttribute('aria-describedby',ids.join(' '));
  else if(priorDescription===null)link.removeAttribute('aria-describedby');
  else link.setAttribute('aria-describedby',priorDescription);
 }
 function expireAt(start){
  const remaining=start-Date.now();
  if(remaining<=0){remove();return;}
  expiry=setTimeout(()=>expireAt(start),Math.min(remaining+10,2_147_400_000));
 }
 void fetchPublicSchedule(source,undefined,{signal:ctrl.signal}).then(events=>{
  const next=sanciNextStreamCaption(events[0]);
  if(!next||ctrl.signal.aborted||!row.isConnected||doc.getElementById(id))return;
  caption=doc.createElement('span');caption.id=id;caption.className='dd-home-next';
  const dateLabel=doc.createElement('time');dateLabel.dateTime=new Date(next.start).toISOString();dateLabel.textContent=next.date;
  const title=doc.createElement('span');title.textContent=next.title;
  caption.append(dateLabel,title);
  row.append(caption);
  priorDescription=link.getAttribute('aria-describedby');
  link.setAttribute('aria-describedby',priorDescription?priorDescription+' '+id:id);
  expireAt(next.start);
 }).catch(()=>{});
 return ()=>{ctrl.abort();remove();};
}
