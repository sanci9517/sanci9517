import {fetchPublicSchedule,scheduleArtworkSource} from '../editor-v2/core/domain-source.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';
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

/** Turn the existing, editable schedule link into one compact spotlight.
 * If there isn't a verified upcoming stream, its plain fallback stays. */
export function enhanceSanciHomeNext(row){
 if(!row)return null;
 const matches=[...row.querySelectorAll('a[href]')].filter(a=>a.getAttribute('href')===scheduleURL);
 if(matches.length!==1)return null;
 const link=matches[0],doc=row.ownerDocument;
 const ctrl=new AbortController();
 let expiry=null,original=null,priorLabel=null;
 function restore(){
  if(expiry!==null){clearTimeout(expiry);expiry=null;}
  if(!original)return;
  link.replaceChildren(...original);
  delete link.dataset.ddHomeBrief;
  if(priorLabel===null)link.removeAttribute('aria-label');
  else link.setAttribute('aria-label',priorLabel);
  original=null;
 }
 function expireAt(start){
  const remaining=start-Date.now();
  if(remaining<=0){restore();return;}
  expiry=setTimeout(()=>expireAt(start),Math.min(remaining+10,2_147_400_000));
 }
 function create(tag,cls,label){
  const elem=doc.createElement(tag);elem.className=cls;
  if(label)elem.textContent=label;
  return elem;
 }
 void fetchPublicSchedule(source,undefined,{signal:ctrl.signal}).then(events=>{
  const event=events[0],next=sanciNextStreamCaption(event);
  if(!next||ctrl.signal.aborted||!row.isConnected||!link.isConnected||
     link.getAttribute('href')!==scheduleURL||link.dataset.ddHomeBrief)return;
  original=[...link.childNodes];priorLabel=link.getAttribute('aria-label');
  const label=create('span','dd-home-brief-copy');
  const stamp=create('time','dd-home-brief-stamp',next.date);stamp.dateTime=new Date(next.start).toISOString();
  label.append(create('span','dd-home-brief-type','KÖVETKEZŐ ADÁS'),create('strong','dd-home-brief-title',next.title),stamp);
  const cta=create('span','dd-home-brief-action','Adásrend →');
  const art=scheduleArtworkSource(event.imageAssetId);
  link.replaceChildren(label,cta);
  link.dataset.ddHomeBrief='1';
  if(art){
   const image=create('img','dd-home-brief-art');image.alt='';image.src=art;
   image.width=1600;image.height=900;image.decoding='async';
   image.addEventListener('error',()=>image.remove(),{once:true});
   link.prepend(image);
  }
  link.setAttribute('aria-label','Következő adás: '+next.title+', '+next.date+'. Teljes adásrend');
  expireAt(next.start);
 }).catch(()=>{});
 return ()=>{ctrl.abort();restore();};
}

export function linkHomeStarter(row,card){
 if(!row||!card||row.querySelector('.dd-home-clip-jump')||card.id)return;
 const play=card.querySelector('a[href]');
 const actions=[...row.querySelectorAll('a[href]')];
 const schedule=actions.filter(a=>a.getAttribute('href')===scheduleURL);
 if(!play||!actions.some(a=>a.getAttribute('href')==='/p/twitch')||
    schedule.length!==1||schedule[0].parentElement!==row)return;
 const jump=row.ownerDocument.createElement('a');
 jump.className='dd-home-clip-jump';jump.href='#kiemelt-klip';jump.textContent='Gyors klip ↓';
 card.id='kiemelt-klip';card.tabIndex=-1;
 row.insertBefore(jump,schedule[0]);
}
