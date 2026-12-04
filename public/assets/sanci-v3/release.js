import {scheduleStartEpoch} from '/editor-v2/core/schedule-time.js';
const $=(s,p=document)=>p.querySelector(s), $$=(s,p=document)=>[...p.querySelectorAll(s)];
const A='/assets/sanci-v3/', Z='Europe/Budapest';
const channel='https://www.twitch.tv/sanci9517';
const weekday=new Intl.DateTimeFormat('hu-HU',{weekday:'short',timeZone:'UTC'});
const short=new Intl.DateTimeFormat('hu-HU',{month:'short',day:'numeric',timeZone:Z});
const full=new Intl.DateTimeFormat('hu-HU',{month:'long',day:'numeric',weekday:'long',timeZone:Z});
const clock=new Intl.DateTimeFormat('hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:Z});
const ymd=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:Z});
const el=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt)a.textContent=txt;if(cls)a.className=cls;return a;};
const dateKey=now=>{const p=Object.fromEntries(ymd.formatToParts(now).map(i=>[i.type,i.value]));return p.year+'-'+p.month+'-'+p.day;};
const dayDate=s=>new Date(s+'T12:00:00Z');
const iso=d=>d.toISOString().slice(0,10);
const shift=(day,n)=>{const d=dayDate(day);d.setUTCDate(d.getUTCDate()+n);return iso(d);};
const monday=day=>shift(day,-((dayDate(day).getUTCDay()+6)%7));
const fetchData=async(path,headers={})=>{
 const r=await fetch(path,{headers,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('data');
 const b=await r.json();if(b.ok!==true)throw Error('data');return b.data;
};
function safeChannel(href){
 try{const u=new URL(href);
 if(u.protocol==='https:'&&['www.twitch.tv','twitch.tv'].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&/^\/sanci9517\/?$/i.test(u.pathname))return channel;
 }catch{}return channel;
}
function eventValue(x){
 const start=scheduleStartEpoch(x?.startsAt);
 if(!x||!Number.isFinite(start)||typeof x.id!=='string'||!/^[a-zA-Z0-9-]{1,90}$/.test(x.id)||
  typeof x.title!=='string'||!x.title.trim()||x.title.length>200||!['scheduled','live','completed'].includes(x.status))return null;
 const image=typeof x.imageAssetId==='string'&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(x.imageAssetId)?'/media/'+x.imageAssetId:A+'event-storm.webp';
 return {id:x.id,title:x.title,start,day:dateKey(start),image,url:safeChannel(x.url),platform:typeof x.platform==='string'?x.platform.slice(0,40):'Twitch',notes:typeof x.notes==='string'?x.notes.slice(0,500):'',status:x.status};
}
const scheduleQuery=async args=>{
 const rows=await fetchData('/api/public/schedule?'+new URLSearchParams(args));
 if(!Array.isArray(rows))throw Error('schedule');
 return rows.map(eventValue).filter(Boolean).sort((a,b)=>a.start-b.start);
};
function move(ev){const u=new URL('/adasrend/',location.origin);u.searchParams.set('het',monday(ev.day));u.searchParams.set('adas',ev.id);u.hash='adas-reszletei';return u.pathname+u.search+u.hash;}
const headline=$('[data-next-title]'), nextCard=headline?.closest('.agenda-feature,.next-card');
const overview=$('[data-calendar]'), nextBtn=$('[data-release-ics]');
let featured=null, nextInProgress=false;
function renderFeature(event,error=false){
 if(!nextCard)return;
 featured=event;
 const q=s=>$(s,nextCard), img=q('[data-next-cover]'), label=q('[data-next-label]'), link=q('[data-next-link]');
 const timebox=q('[data-next-time]'),time=q('time'),date=timebox?.querySelector('b, span:not([data-next-platform])'), platform=q('[data-next-platform]');
 const info=q('[data-next-description]'), caption=q('[data-next-caption]');
 timebox.hidden=!event;platform.hidden=!event;
 if(nextBtn)nextBtn.hidden=!event;
 if(!event){
  label.textContent=error?'Az adásrend most nem elérhető':'Még nincs új időpont';
  headline.textContent=overview?'Amíg jön a következő kör.':'Itt találod majd a következő időpontot.';
  img.onerror=null;img.src=A+'depth-world.webp';img.removeAttribute('width');img.removeAttribute('height');
  link.href=overview?'/twitch/':'/adasrend/';link.textContent=overview?'Korábbi adások és klipek':'Adásrend megnyitása';
  if(info)info.textContent=error?'Frissítsd az oldalt később, vagy nézz bele addig egy korábbi adásba.':'A következő időpontot itt találod majd.';
  if(caption)caption.textContent='SANCI · Dark Depth';
  return;
 }
 const today=dateKey(Date.now());
 label.textContent=event.day===today?'Ma · következő adás':event.day===shift(today,1)?'Holnap · következő adás':'Következő adás';
 headline.textContent=event.title; time.textContent=clock.format(event.start);time.dateTime=new Date(event.start).toISOString();
 date.textContent=full.format(event.start);platform.textContent=event.platform+' · magyar idő';
 img.src=event.image;img.removeAttribute('width');img.removeAttribute('height');
 img.onerror=()=>{img.onerror=null;img.src=A+'event-storm.webp';};
 if(info)info.textContent=event.notes||'A meghirdetett időpont budapesti idő szerint.';
 if(caption)caption.textContent='Adásborító';
 link.href=overview?event.url:move(event);
 link.textContent=overview?'Megnyitom a Twitchet':'Adás részletei';
}
async function refreshFeature(){
 if(!nextCard||nextInProgress||document.hidden)return;
 nextInProgress=true;
 try{const events=await scheduleQuery({mode:'next',statuses:'scheduled,live',platforms:'Twitch'});const e=events.find(i=>i.start>Date.now())||null;if(!e||!featured||Object.keys(e).some(key=>e[key]!==featured[key]))renderFeature(e);}
 catch{if(!featured||featured.start<=Date.now())renderFeature(null,true);}
 finally{nextInProgress=false;}
}
const calendarText=s=>s.replace(/\\/g,'\\\\').replace(/[,;]/g,'\\$&').replace(/\r?\n/g,'\\n');
function downloadEvent(e){
 if(!e||e.start<=Date.now())return;
 const dt=t=>new Date(t).toISOString().replace(/[-:]|\.\d{3}/g,'');
 const fields=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SANCI//Adasrend//HU','BEGIN:VEVENT','UID:'+e.id+'@sanci','DTSTAMP:'+dt(Date.now()),'DTSTART:'+dt(e.start),'SUMMARY:'+calendarText(e.title),'URL:'+e.url,'END:VEVENT','END:VCALENDAR'];
 const enc=new TextEncoder(), fold=line=>{let a=[''];for(const c of line){if(enc.encode(a.at(-1)+c).length>75)a.push(' ');a[a.length-1]+=c;}return a.join('\r\n');};
 const file=URL.createObjectURL(new Blob([fields.map(fold).join('\r\n')+'\r\n'],{type:'text/calendar'}));
 const a=el('a');a.href=file;a.download='sanci-adas.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(file),20000);
}
nextBtn?.addEventListener('click',()=>downloadEvent(featured));
if(nextCard){refreshFeature();setInterval(refreshFeature,60000);}
function calendarWeek(value,fallback){
 return /^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(dayDate(value).getTime())&&iso(dayDate(value))===value&&monday(value)===value?value:fallback;
}
function calendarBrowseUrl(href,week){
 const url=new URL(href);
 url.searchParams.set('het',week);
 url.searchParams.delete('adas');
 if(url.hash==='#adas-reszletei')url.hash='';
 return url;
}
if(overview){
 const today=dateKey(Date.now()),current=monday(today);
 const readWeek=()=>calendarWeek(new URLSearchParams(location.search).get('het'),current);
 const linkedEvent=()=>new URLSearchParams(location.search).get('adas');
 const days=$('#agenda-days'), range=$('#agenda-range'), detail=$('#agenda-detail'), list=$('#agenda-list'), grid=$('#agenda-week');
 const record=$('#adas-reszletei'), recordTitle=$('#release-event-title'), recordBody=$('[data-release-event]');
 let week=readWeek(), selected=today, mode='week', seq=0, events=[], problem=false;
 const pickText=()=>problem?'Most nem sikerült betölteni az adásrendet.':'Erre a napra nincs meghirdetett adás.';
 function showEvent(e){
  recordTitle.textContent=e.title;recordBody.replaceChildren(el('p',full.format(e.start)+' · '+clock.format(e.start)+' · '+e.platform));
  if(e.notes)recordBody.append(el('p',e.notes));
  const link=el('a','Megnyitom a Twitchet','textlink');link.href=e.url;recordBody.append(link);
  if(e.start>Date.now()){const b=el('button','Naptárba mentem','btn ghost');b.type='button';b.addEventListener('click',()=>downloadEvent(e));recordBody.append(b);}
  record.hidden=false;
 }
 function row(e){
  const outer=el('article','','event-row'), meta=el('div','','event-row-copy');
  meta.append(el('p',full.format(e.start),'eyebrow'),el('h3',e.title),el('p',clock.format(e.start)+' · '+e.platform,'event-row-time'));
  const a=el('a','Adás részletei','textlink');a.href=move(e);outer.append(meta,a);return outer;
 }
 function choose(day){
  selected=day;const forDay=events.filter(e=>e.day===day);
  detail.replaceChildren(...(forDay.length?forDay.map(row):[el('p',pickText(),'empty-agenda')]));
  for(const b of $$('[data-day]',days))b.setAttribute('aria-pressed',String(b.dataset.day===day));
 }
 function render(){
  range.textContent=short.format(dayDate(week))+' – '+short.format(dayDate(shift(week,6)));
  days.replaceChildren();
  for(let i=0;i<7;i++){
   const key=shift(week,i),ev=events.filter(e=>e.day===key);
   const item=el('li'),b=el('button','','agenda-day'+(ev.length?' has-event':''));
   b.type='button';b.dataset.day=key;b.setAttribute('aria-controls','agenda-detail');
   b.setAttribute('aria-label',full.format(dayDate(key))+(ev.length?', '+ev[0].title:''));
   b.append(el('span',weekday.format(dayDate(key)),'ag-wday'),el('b',key.slice(8)+'.'));
   if(key===today)b.append(el('span','Ma','ag-rel'));
   b.append(el('small',ev.length?ev[0].title:problem?'Nem elérhető':'Nincs meghirdetve'));
   b.addEventListener('click',()=>choose(key));
   b.addEventListener('keydown',e=>{const at={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:6}[e.key];if(at>=0&&at<7){e.preventDefault();const n=$$('[data-day]',days)[at];n.focus();n.click();}});
   item.append(b);days.append(item);
  }
  choose(selected);
  list.replaceChildren(...(events.length?events.map(row):[el('p',problem?'Most nem sikerült betölteni az adásrendet.':'Erre a hétre nincs meghirdetett adás.','empty-agenda')]));
  const event=events.find(e=>e.id===linkedEvent());
  if(event){showEvent(event);if(location.hash==='#adas-reszletei')record.scrollIntoView();}
  else record.hidden=true;
 }
 async function load(){
  const stamp=++seq,picked=week;range.textContent='Adásrend betöltése…';
  let found=[],failed=false;
  try{found=await scheduleQuery({mode:'week',weekStart:picked,limit:'50',statuses:'scheduled,live,completed',platforms:'Twitch'});}catch{failed=true;}
  if(stamp!==seq)return;
  events=found;problem=failed;
  selected=events.find(e=>e.id===linkedEvent())?.day||events.find(e=>e.start>Date.now())?.day||(picked===current?today:picked);
  render();
 }
 for(const b of $$('[data-week-action]',overview))b.addEventListener('click',()=>{
  const moveTo=b.dataset.weekAction==='reset'?current:shift(week,b.dataset.weekAction==='next'?7:-7);
  const url=calendarBrowseUrl(location.href,moveTo);
  if(url.href!==location.href)history.pushState(null,'',url);
  if(moveTo!==week||!record.hidden){week=moveTo;record.hidden=true;load();}
 });
 addEventListener('popstate',()=>{week=readWeek();load();});
 for(const b of $$('[data-view]',overview))b.addEventListener('click',()=>{mode=b.dataset.view;for(const x of $$('[data-view]',overview))x.setAttribute('aria-pressed',String(x===b));grid.hidden=mode!=='week';list.hidden=mode!=='list';});
 load();
}
const headerLive=$('[data-header-live]'), badge=$('[data-release-live]');
const liveLabel=headerLive?.querySelector('.header-live-label');
if(headerLive||badge){
 let reading=false,publishedNode=null,refreshTimer,expiryTimer;
 const liveFreshMs=30000, failedRetryMs=30000;
 const paint=status=>{
  if(headerLive&&headerLive.dataset.streamState!==status){
   const label=status==='live'?'Élő':status==='not_listed'?'Offline':'Nincs adat';
   headerLive.dataset.streamState=status;
   liveLabel.textContent=label;
   headerLive.title='Twitch: '+(status==='unknown'?'állapot nem elérhető':label);
  }
  if(badge)badge.textContent=status==='live'?'Élő most':status==='not_listed'?'Most nincs nyilvános élő adás.':'Az élő állapot nem ellenőrizhető.';
 };
 const status=async()=>{
  if(reading||document.hidden)return;
  reading=true;clearTimeout(refreshTimer);
  let delay=failedRetryMs;
  try{
   if(!publishedNode){
    const p=await fetchData('/api/public/pages?slug=twitch');
    const nodes=Object.values(p.content?.nodes||{}).filter(n=>n?.type==='live'&&/^node_[a-z\d-]{8,90}$/i.test(n.id||''));
    if(nodes.length!==1)throw Error('binding');publishedNode=nodes[0].id;
   }
   const device=innerWidth<768?'mobile':innerWidth<1100?'tablet':'desktop';
   const q=new URLSearchParams({slug:'twitch',node:publishedNode,device});
   const data=await fetchData('/api/public/creator-live?'+q,{'X-Creator-Live-Refresh':'1'});
   const age=Date.now()-Date.parse(data?.observedAt);
   if(data?.state!=='fresh'||!['live','not_listed'].includes(data.streamStatus)||!Number.isFinite(age)||age < -5000||age>=liveFreshMs)throw Error('stale');
   if(document.hidden)return;
   paint(data.streamStatus);clearTimeout(expiryTimer);
   // Request the next sample just after the provider cache expires. Only
   // allow a short grace while it arrives; never paint a stale response.
   delay=Math.max(500,liveFreshMs-age+250);
   expiryTimer=setTimeout(()=>paint('unknown'),delay+1800);
  }catch{clearTimeout(expiryTimer);paint('unknown');publishedNode=null;}
  finally{reading=false;if(!document.hidden)refreshTimer=setTimeout(status,delay);}
 };
 status();
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(refreshTimer);clearTimeout(expiryTimer);paint('unknown');}
  else status();
 });
}
const shelf=$('[data-dd-role="clips"]');
if(shelf){
 import('/assets/sanci-recent-clips.js?v=2').then(({mountRecentTwitchClips})=>{
  mountRecentTwitchClips(document.querySelector('main'));$('.dd-recent-clips')?.classList.add('wrap','release-twitch-shelf');
 }).catch(()=>{});
}
const twitchVodShelf=$('[data-twitch-vods]');
if(twitchVodShelf)import('/assets/sanci-twitch-videos.js?v=1').then(({mountRecentTwitchVideos})=>mountRecentTwitchVideos(twitchVodShelf)).catch(()=>{});
const filters=$('[data-shop-filters]');
if(filters){
 const entries=$$('li[data-shop-item]'), count=$('[data-filter-status]');
 filters.hidden=false;
 for(const b of $$('[data-filter]',filters))b.addEventListener('click',()=>{
  const selected=b.dataset.filter;
  for(const btn of $$('[data-filter]',filters))btn.setAttribute('aria-pressed',String(btn===b));
  let n=0;
  for(const item of entries){item.hidden=selected!=='all'&&item.dataset.shopItem!==selected;if(!item.hidden)n++;}
  if(count)count.textContent=n+' termékterv';
 });
}
