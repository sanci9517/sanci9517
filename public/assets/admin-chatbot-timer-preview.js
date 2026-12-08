/* Explicit same-origin draft simulation only. This panel never schedules,
 * saves/activates, reads credentials, observes Twitch or selects another site. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), node=(tag,text,className)=>{
    const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;
  };
  const conditions={disabled:'Kikapcsolt piszkozat','quiet-hours':'Csendes időszak','live-required':'Élő adás szükséges az adott mintában','offline-required':'Offline állapot szükséges az adott mintában','game-offline-conflict':'Offline és játékkategória feltétele ütközik','game-unavailable':'Nincs igazolt játékkategória a mintában','title-offline-conflict':'Offline és adáscím feltétele ütközik','title-unavailable':'Nincs friss, ellenőrzött Twitch-adáscím a mintában','activity-unavailable':'Nincs igazolt chataktivitás a mintában'};
  const emptyReasons={'dst-gap':'Nem létező helyi idő (óraátállítás) – ez az egyszeri időpont kimarad.','no-future-occurrence':'Nincs következő időpont.','outside-horizon':'A következő időpont a 7 napos ablakon kívül esik.','calendar-page-excluded':'Másik naptári oldalon ellenőrizhető (az ütközésvizsgálatba sem került be).'};
  const kinds={interval:'Ismétlődő',weekly:'Heti',once:'Egyszeri'},liveLabels={always:'Mindig','live-only':'Csak élő adásban','offline-only':'Csak offline'};
  const validStamp=n=>Number.isSafeInteger(n)&&n>=Date.UTC(2000,0,1)&&n<Date.UTC(2101,0,1),bounded=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  const formatters=new Map();
  const stamp=(n,zone)=>{
    if(!formatters.has(zone)){if(formatters.size>=32)formatters.delete(formatters.keys().next().value);formatters.set(zone,new Intl.DateTimeFormat('hu-HU',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'shortOffset'}));}
    return formatters.get(zone).format(new Date(n));
  };
  let revision=null,job=0,pending=false,suspended=false,snapshot=null,panel=null,status=null,results=null,run=null,live=null,editor=null,save=null,page=null;
  function sync(){if(run){run.disabled=suspended||revision===null||pending||save?.disabled!==false;live.disabled=run.disabled;page.disabled=run.disabled;}}
  function clear(message='Készíts új időzítő-előnézetet.'){
    job++;pending=false;snapshot=null;if(results)results.replaceChildren();if(status)status.textContent=message;sync();
  }
  document.addEventListener('chatbot-status',event=>{
    if(suspended)return;const rev=event.detail?.draftRevision;revision=bounded(rev,0,2147483646)?rev:null;
    clear(revision===null?'A munkaterület nincs igazolva.':'A helyi piszkozatból készíthető ütemezési próba.');
  });
  document.addEventListener('chatbot-workspace-invalidated',()=>{revision=null;clear('A munkaterület jogosultsága nem igazolható.');});
  window.addEventListener('pagehide',()=>{suspended=true;revision=null;clear('A munkaterületet újra ellenőrizni kell.');});
  window.addEventListener('pageshow',event=>{if(event.persisted){suspended=false;revision=null;clear('Töltsd újra a munkaterületet az előnézet használatához.');}});
  function calendarCount(draft){return draft.timers.filter(t=>t?.schedule?.kind!=='interval').length;}
  function updatePages(){
    if(!page)return;let count=1;try{count=Math.max(1,Math.min(3,Math.ceil(calendarCount(JSON.parse(editor.value))/10)));}catch{}
    const old=Number(page.value)||0;page.replaceChildren();for(let i=0;i<count;i++){const opt=node('option',`Naptári időzítők ${i*10+1}–${i*10+10} (az intervallumok mindig láthatók)`);opt.value=String(i);page.append(opt);}page.value=String(Math.min(old,count-1));
  }
  function validate(preview,draft,sample,pageNumber){
    const timers=draft.timers;if(!preview||preview.ok!==true||preview.simulationOnly!==true||preview.liveSample!==sample||!validStamp(preview.generatedAt)||!validStamp(preview.horizonUntil)||preview.horizonUntil<preview.generatedAt||preview.horizonUntil-preview.generatedAt>7*86400000||preview.perTimerLimit!==4||preview.spacingSeconds!==50||!Array.isArray(preview.timers)||preview.timers.length!==timers.length)return false;
    const count=calendarCount(draft),pages=Math.max(1,Math.ceil(count/10));
    if(preview.calendarPage!==pageNumber||preview.calendarPageCount!==pages||preview.calendarPageSize!==10||preview.calendarTotal!==count||preview.collisionComplete!==(pages===1))return false;
    const selected=new Set(timers.filter(t=>t.schedule?.kind!=='interval').slice(pageNumber*10,(pageNumber+1)*10).map(t=>t.id)),inspected=id=>byId.get(id)?.schedule?.kind==='interval'||selected.has(id);
    const byId=new Map(timers.map(t=>[t.id,t]));if(byId.size!==timers.length||new Set(preview.timers.map(t=>t?.id)).size!==timers.length)return false;
    return preview.timers.every(t=>{
      const source=byId.get(t?.id);if(!source||t.enabled!==source.enabled||t.timezone!==source.timezone||!Object.hasOwn(kinds,t.scheduleKind)||t.scheduleKind!==source.schedule?.kind||!Object.hasOwn(liveLabels,t.livePolicy)||t.livePolicy!==(source.livePolicy??'always')||typeof t.hasMore!=='boolean'||!bounded(t.cooldownSeconds,0,604800)||!bounded(t.maxLatenessSeconds,0,3600)||!Array.isArray(t.occurrences)||t.occurrences.length>4)return false;
      if(t.emptyReason!==null&&!Object.hasOwn(emptyReasons,t.emptyReason)||t.occurrences.length&&t.emptyReason!==null||!t.occurrences.length&&t.emptyReason===null||t.nextOutsideHorizon!==null&&(!validStamp(t.nextOutsideHorizon)||t.nextOutsideHorizon<=preview.horizonUntil))return false;
      if(inspected(t.id)===(t.emptyReason==='calendar-page-excluded'))return false;
      if(t.emptyReason==='calendar-page-excluded'&&(t.occurrences.length||t.nextOutsideHorizon!==null||t.hasMore))return false;
      if(t.activity!==null&&(!t.activity||!bounded(t.activity.windowSeconds,60,3600)||!bounded(t.activity.minMessages,0,10000)||!bounded(t.activity.minContributors,0,10000)))return false;
      try{stamp(preview.generatedAt,t.timezone);}catch{return false;}
      return t.occurrences.every((row,i)=>row&&validStamp(row.at)&&row.at>preview.generatedAt&&row.at<=preview.horizonUntil&&(!i||row.at>t.occurrences[i-1].at)&&Array.isArray(row.conditions)&&row.conditions.length<=9&&new Set(row.conditions).size===row.conditions.length&&row.conditions.every(x=>Object.hasOwn(conditions,x))&&bounded(row.sameTime,0,timers.length-1)&&bounded(row.nearby,0,timers.length-1)&&row.sameTime+row.nearby<=timers.length-1&&Array.isArray(row.peerIds)&&row.peerIds.length===Math.min(3,row.sameTime+row.nearby)&&new Set(row.peerIds).size===row.peerIds.length&&row.peerIds.every(id=>id!==t.id&&byId.get(id)?.enabled===true&&inspected(id))&&(t.enabled||row.conditions.includes('disabled')&&row.sameTime+row.nearby===0));
    });
  }
  const label=t=>{
    const item=t?.rotation?.items?.[0],value=typeof item?.value==='string'?item.value.slice(0,80):'';
    return value?value+' · '+t.id:t.id;
  };
  function render(preview,draft){
    const source=new Map(draft.timers.map(t=>[t.id,t])),timeline=[];let truncated=0,collisionCount=0;
    const details=node('div',undefined,'bot-cards');
    for(const timer of preview.timers){
      const card=node('article',undefined,'bot-card');card.append(node('strong',label(source.get(timer.id))),node('p',`${kinds[timer.scheduleKind]} · ${timer.timezone} · ${timer.enabled?'Engedélyezett a piszkozatban':'Kikapcsolt'} · ${liveLabels[timer.livePolicy]}`,'note'));
      if(typeof source.get(timer.id)?.titleEquals==='string')card.append(node('p','Pontos élő adáscím: '+source.get(timer.id).titleEquals+' · az előnézet nem ellenőrzi a Twitch-adáscímet.','note'));
      if(timer.activity)card.append(node('p',`Aktivitásigény: ${timer.activity.minMessages} üzenet, ${timer.activity.minContributors} külön chatelő / ${timer.activity.windowSeconds} mp. Nincs valódi aktivitásminta.`,'note'));
      card.append(node('p',`Saját cooldown: ${timer.cooldownSeconds} mp · megengedett késés: ${timer.maxLatenessSeconds} mp.`,'note'));
      if(timer.emptyReason)card.append(node('p',emptyReasons[timer.emptyReason],'note'));
      if(timer.nextOutsideHorizon!==null&&!timer.occurrences.length)card.append(node('p',stamp(timer.nextOutsideHorizon,timer.timezone),'note'));
      if(timer.hasMore){truncated++;card.append(node('p','További ismétlődések vannak a 7 napos ablakban. Csak az első négy jelenik meg.','note'));}
      for(const row of timer.occurrences){timeline.push({timer,row});if(row.sameTime+row.nearby>0)collisionCount++;}
      details.append(card);
    }
    timeline.sort((a,b)=>a.row.at-b.row.at||a.timer.id.localeCompare(b.timer.id));
    const list=node('ol',undefined,'bot-cards');list.setAttribute('aria-label','Időrendi ütemezett időpontok');
    for(const {timer,row} of timeline){
      const li=node('li',undefined,'bot-card');li.append(node('strong',stamp(row.at,'Europe/Budapest')+' · Budapest'),node('p',label(source.get(timer.id))),node('p',stamp(row.at,timer.timezone)+' · '+timer.timezone,'note'));
      if(row.conditions.length)li.append(node('p','Feltételek: '+row.conditions.map(c=>conditions[c]).join(' · '),'note'));
      else li.append(node('p','A mintában nincs ismert feltételütközés; az éles küldés nincs igazolva.','note'));
      if(row.sameTime+row.nearby){
        const peers=row.peerIds.map(id=>label(source.get(id))).join(' / '),more=row.sameTime+row.nearby-row.peerIds.length;
        li.append(node('p',`Ütközési kockázat: ${row.sameTime} azonos időpont, ${row.nearby} közeli időpont (legfeljebb 50 mp). ${peers}${more?' · és még '+more:''}`,'warn'));
      }
      list.append(li);
    }
    const meta=node('p',`${timeline.length} megjelenített időpont; ${collisionCount} érintett naptári ütközési lehetőség. ${truncated?truncated+' időzítőnél további ismétlődések vannak. ':''}A közeli időpontok ellenőrzése a vizsgált engedélyezett időzítők nem megjelenített ismétléseit is figyelembe veszi.`,'note');
    results.append(meta);if(!preview.collisionComplete)results.append(node('p',`Részleges ütközésvizsgálat: ${preview.calendarPage+1}/${preview.calendarPageCount}. naptári oldal, a többi naptári időzítő ismeretlen. Az ütközések száma alsó becslés; a hiányzó találat nem igazolja az ütközésmentességet. Válts naptári oldalt a többi időzítő ellenőrzéséhez.`,'warn'));if(timeline.length)results.append(list);else results.append(node('p','Nincs időpont a vizsgált ablakban.','note'));
    const metadata=node('details');metadata.append(node('summary','Időzítők feltételei és ablakon kívüli időpontok'),details);results.append(metadata);
    status.textContent='A szerveroldali piszkozatpróba elkészült. Nem történt mentés, aktiválás vagy üzenetküldés.';
  }
  async function preview(){
    if(run.disabled||suspended)return;let draft;
    try{draft=JSON.parse(editor.value);if(!draft||!Array.isArray(draft.timers)||draft.timers.length>30||!Array.isArray(draft.commands)||typeof draft.prefix!=='string'||draft.timers.some(t=>!t||typeof t.id!=='string'||typeof t.enabled!=='boolean')||new Set(draft.timers.map(t=>t.id)).size!==draft.timers.length)throw Error();}
    catch{clear('Érvénytelen időzítő-piszkozat. Ellenőrizd a teljes konfigurációt.');return;}
    if(!draft.timers.length){clear('Nincs időzítő a piszkozatban.');return;}
    clear();pending=true;snapshot=editor.value;const currentJob=job,currentRevision=revision,source=snapshot,sample=live.value,pageNumber=Number(page.value);sync();status.textContent='A helyi piszkozat időpontjainak ellenőrzése…';
    const current=()=>!suspended&&currentJob===job&&revision===currentRevision&&editor.value===source&&live.value===sample&&Number(page.value)===pageNumber;
    try{
      const response=await fetch('/api/admin/chatbot/simulate',{credentials:'same-origin',cache:'no-store',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:currentRevision,draft,text:draft.prefix+'timerschedulepreview',badges:[],liveStatus:sample,timerPreviewPage:pageNumber})});
      if(!current())return;
      if(response.status===401||response.status===403){document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated'));return;}
      const data=await response.json().catch(()=>null);if(!current())return;
      if(!response.ok||data?.ok!==true||data.data?.simulationOnly!==true||!validate(data.data.timerSchedulePreview,draft,sample,pageNumber))throw Error();
      render(data.data.timerSchedulePreview,draft);
    }catch{if(current())clear('Az időzítő-előnézet eredménye nem igazolható. Ellenőrizd a piszkozatot, majd próbáld újra.');}
    finally{if(currentJob===job){if(!current())clear('A piszkozat vagy a próba változott. Készíts új előnézetet.');else{pending=false;sync();}}}
  }
  function mount(){
    if(panel)return;const anchor=$('timer-agenda')||$('tenant-timer-list');editor=$('draft');save=$('save');if(!anchor||!editor||!save)return;
    panel=node('section',undefined,'bot-panel');panel.id='chatbot-timer-schedule-preview';panel.setAttribute('aria-labelledby','chatbot-timer-schedule-title');
    const title=node('h3','Részletes ütemezés és ütközések');title.id='chatbot-timer-schedule-title';
    const info=node('p','A következő 7×24 óra első négy jövőbeli időpontja időzítőnként. A közös bot legalább 50 mp szünetet tart a saját időzítőinek helyi küldési kísérletei között. Ütközéskor előfordulhat kihagyás; a futás nem pótolja automatikusan a régi időpontokat. Az előnézet naptári közelséget mutat, nem garantál Twitch-küldést vagy nyertes időzítőt.','note');
    const dst=node('p','Az intervallum UTC-ben ismétlődik. Heti és egyszeri időzítés a beállított időzónát használja: nem létező helyi idő kimarad, kétszer előforduló helyi időből az első számít. Az adásállapot minta, a valódi adáscím, kategória, aktivitás, jogosultság, cron és kvóta csak futáskor ellenőrizhető.','note');
    live=node('select');live.id='chatbot-timer-schedule-live';const labelEl=node('label','Adásállapot a próbához');labelEl.htmlFor=live.id;
    for(const [value,name] of [['unknown','Ismeretlen (alapértelmezés)'],['live','Élő adás (minta)'],['offline','Offline (minta)']]){const opt=node('option',name);opt.value=value;live.append(opt);}live.value='unknown';live.addEventListener('change',()=>clear());
    page=node('select');page.id='chatbot-timer-schedule-page';const pageLabel=node('label','Naptári időzítők oldala (legfeljebb 10 / próba)');pageLabel.htmlFor=page.id;page.addEventListener('change',()=>clear());
    run=node('button','Részletes ütemezési próba');run.type='button';run.id='chatbot-timer-schedule-run';run.addEventListener('click',preview);
    status=node('p','A munkaterület ellenőrzésére vár.','note');status.id='chatbot-timer-schedule-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    results=node('div');results.id='chatbot-timer-schedule-results';panel.append(title,info,dst,labelEl,live,pageLabel,page,run,status,results);anchor.after(panel);
    const changed=()=>{if(snapshot!==null&&editor.value!==snapshot)clear('A piszkozat változott. Készíts új előnézetet.');updatePages();};
    for(const event of ['input','change','chatbot-draft-changed'])editor.addEventListener(event,changed);
    const timerList=$('timer-list')||$('tenant-timer-list');if(timerList)new MutationObserver(changed).observe(timerList,{childList:true,subtree:true});
    new MutationObserver(()=>{sync();updatePages();}).observe(save,{attributes:true,attributeFilter:['disabled']});updatePages();sync();
    if(revision!==null)status.textContent='A helyi piszkozatból készíthető ütemezési próba.';
  }
  // Defer script is intentionally loaded before the main script (to observe
  // the first verified status), but the first-site timer anchor is dynamic.
  if(document.readyState==='complete')mount();else document.addEventListener('DOMContentLoaded',mount,{once:true});
})();
