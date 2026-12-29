/* Shared exact draft-only timer fields. No save/activate/send; host adapters own the
 * current tenant, revision and local snapshot fence. The compiler remains authoritative. */
(() => {
 "use strict";
 const int=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
 const timestamp=v=>int(v,Date.UTC(2000,0,1),Date.UTC(2101,0,1)-1);
 const timeZone=v=>{if(typeof v!=="string"||!/^[A-Za-z][A-Za-z0-9_+./-]{0,79}$/u.test(v))return false;try{new Intl.DateTimeFormat("en-CA",{timeZone:v});return true;}catch{return false;}};
 const localDate=v=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/u.test(v))return false;const ms=Date.parse(v+"T00:00:00Z");return timestamp(ms)&&new Date(ms).toISOString().slice(0,10)===v;};
 const text=v=>typeof v==="string"&&!!v.trim()&&[...v.normalize("NFC").trim()].length<=500&&!/^[\s]*\//u.test(v)&&!/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(v);
 const record=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const exact=(v,required,allowed=required)=>record(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>allowed.includes(k));
 const identifier=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(v);
 const twitchId=v=>typeof v==="string"&&/^[1-9]\d{0,31}$/u.test(v);
 const title=v=>typeof v==="string"&&v.length<=280&&!!v.trim()&&!/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v);
 const timerKeys=["id","revision","enabled","timezone","schedule","startAt","endAt","livePolicy","channelId","gameIds","titleEquals","quietHours","activity","cooldownSeconds","maxLatenessSeconds","priority","rotation"];
 // A conservative authoring projection, not the server's runtime compiler.
 // Exact typed records only; unrecognized records stay untouched and visible.
 function canEdit(t){
  if(!exact(t,["id","enabled","timezone","schedule","rotation"],timerKeys)||!identifier(t.id)||typeof t.enabled!=="boolean"||!timeZone(t.timezone))return false;
  if(t.revision!==undefined&&!int(t.revision,1,2147483647))return false;
  const s=t.schedule,r=t.rotation,live=t.livePolicy??"always";
  if(!["always","live-only","offline-only"].includes(live)||t.startAt!=null&&!timestamp(t.startAt)||t.endAt!=null&&!timestamp(t.endAt)||t.startAt!=null&&t.endAt!=null&&t.startAt>=t.endAt||t.channelId!=null&&!twitchId(t.channelId))return false;
  if(t.gameIds!==undefined&&(!Array.isArray(t.gameIds)||t.gameIds.length>16||!t.gameIds.every(twitchId)||new Set(t.gameIds).size!==t.gameIds.length)||t.titleEquals!==undefined&&!title(t.titleEquals))return false;
  if(live==="offline-only"&&(t.gameIds?.length||t.titleEquals!==undefined))return false;
  if(s?.kind==="interval"){if(!exact(s,["kind","anchorAt","intervalSeconds"])||!timestamp(s.anchorAt)||!int(s.intervalSeconds,60,604800))return false;}
  else if(s?.kind==="weekly"){if(!exact(s,["kind","weekdays","minuteOfDay"])||!Array.isArray(s.weekdays)||s.weekdays.length<1||s.weekdays.length>7||!s.weekdays.every(v=>int(v,0,6))||new Set(s.weekdays).size!==s.weekdays.length||!int(s.minuteOfDay,0,1439))return false;}
  else if(s?.kind==="once"){if(!exact(s,["kind","localDate","minuteOfDay"])||!localDate(s.localDate)||!int(s.minuteOfDay,0,1439))return false;}
  else return false;
  if(t.quietHours!=null&&(!exact(t.quietHours,["startMinute","endMinute"])||!int(t.quietHours.startMinute,0,1439)||!int(t.quietHours.endMinute,0,1439)||t.quietHours.startMinute===t.quietHours.endMinute))return false;
  if(t.activity!=null&&(!exact(t.activity,["windowSeconds","minMessages","minContributors"])||!int(t.activity.windowSeconds,60,3600)||!int(t.activity.minMessages,0,10000)||!int(t.activity.minContributors,0,10000)))return false;
  for(const [k,max] of [["cooldownSeconds",604800],["maxLatenessSeconds",3600],["priority",100]])if(t[k]!==undefined&&!int(t[k],0,max))return false;
  return exact(r,["mode","items"])&&["sequential","random","weighted"].includes(r.mode)&&Array.isArray(r.items)&&r.items.length>=1&&r.items.length<=20&&new Set(r.items.map(i=>i?.id)).size===r.items.length&&r.items.every(i=>exact(i,["id","kind","value"],["id","kind","value","weight"])&&identifier(i.id)&&(i.kind==="text"?text(i.value):i.kind==="command"&&typeof i.value==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(i.value))&&int(i.weight??1,1,100)&&(r.mode==="weighted"||(i.weight??1)===1));
 }
 function mount(box, {t,d,rows,make,button,update,notice,defaultSchedule,item,state,current}) {
  box.classList.add("shared-timer-authoring");
  if(!canEdit(t)){box.append(make("p","Nem ellenőrizhető időzítő. A meglévő rekord változatlan.","note"));return;}
  const originalUpdate=update;update=(id,fn)=>{if(current())originalUpdate(id,(target,draft)=>{const copy=structuredClone(target);fn(copy,draft);if(!canEdit(copy))throw Error("Az új időzítőbeállítás nem ellenőrizhető.");for(const key of Object.keys(target))if(!Object.hasOwn(copy,key))delete target[key];Object.assign(target,copy);});};
  t={...t,livePolicy:t.livePolicy??"always",gameIds:t.gameIds??[],cooldownSeconds:t.cooldownSeconds??0,maxLatenessSeconds:t.maxLatenessSeconds??180,priority:t.priority??0,rotation:{...t.rotation,items:t.rotation.items.map(i=>({...i,weight:i.weight??1}))}};
   const fields=make("div","","bot-fields");box.append(fields);
   const field=(parent,label,type,value,fn,opts=[],min,max)=>{const l=make("label",label),el=make(type==="select"?"select":"input");el.setAttribute("aria-label",label);if(type==="select"){for(const [v,txt] of opts){const o=make("option",txt);o.value=v;el.append(o);}}else el.type=type;if(type==="checkbox"){l.className="bot-check";el.checked=!!value;}else el.value=value??"";if(min!==undefined)el.min=min;if(max!==undefined)el.max=max;el.onchange=()=>{if(!current())return;if(!el.checkValidity()){el.reportValidity();return;}fn(type==="number"?Number(el.value):type==="checkbox"?el.checked:el.value);};l.append(el);parent.append(l);return el;};
   field(fields,"Engedélyezett","checkbox",t.enabled,v=>update(t.id,x=>x.enabled=v));
   field(fields,"Időzóna (IANA)","text",t.timezone,v=>{if(!timeZone(v))return notice("Érvényes IANA időzóna szükséges.",true);update(t.id,x=>x.timezone=v);});
   field(fields,"Ütemezés","select",t.schedule.kind,v=>update(t.id,x=>x.schedule=defaultSchedule(v)),[["interval","Ismétlődő"],["weekly","Heti"],["once","Egyszeri"]]);
   const utcInput=value=>Number.isSafeInteger(value)?new Date(value).toISOString().slice(0,16):"";
   const utcValue=value=>value?Date.parse(value+"Z"):null;
   const clockInput=minute=>String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
   const clockValue=value=>{const [h,m]=value.split(":").map(Number);return h*60+m;};
   if(t.schedule.kind==="interval"){const quickMinutes=field(fields,"Ismétlés percekben (gyors)","select",[1,5,10,15,20,30,45,60,120].includes(t.schedule.intervalSeconds/60)?String(t.schedule.intervalSeconds/60):"custom",v=>{if(v!=="custom")update(t.id,x=>x.schedule.intervalSeconds=Number(v)*60);},[["custom","Egyéni · másodpercben szerkeszthető"],...[1,5,10,15,20,30,45,60,120].map(v=>[String(v),v+" perc"])]);field(fields,"Ismétlés (mp)","number",t.schedule.intervalSeconds,v=>update(t.id,x=>x.schedule.intervalSeconds=v),[],60,604800);field(fields,"Ütemezési kezdőpont (UTC)","datetime-local",utcInput(t.schedule.anchorAt),v=>{if(v&&timestamp(utcValue(v)))update(t.id,x=>x.schedule.anchorAt=utcValue(v));else notice("Érvényes UTC-kezdőpont szükséges.",true);});}
   else {field(fields,"Helyi idő","time",clockInput(t.schedule.minuteOfDay),v=>{if(v)update(t.id,x=>x.schedule.minuteOfDay=clockValue(v));});if(t.schedule.kind==="weekly"){const weekdays=make("fieldset","","timer-weekday-picker");weekdays.append(make("legend","Ismétlődési napok"));const dayActions=make("div","","bot-actions");for(const [label,values,key] of [["Hétköznap",[1,2,3,4,5],"work"],["Hétvége",[0,6],"weekend"],["Mindennap",[0,1,2,3,4,5,6],"all"]]){const b=button(label,()=>{update(t.id,x=>x.schedule.weekdays=values);[...rows.children].find(r=>r.dataset.timerId===t.id)?.querySelector('[data-week-choice="'+key+'"]')?.focus();});b.dataset.weekChoice=key;dayActions.append(b);}weekdays.append(dayActions);const dayGrid=make("div","","timer-weekday-grid");for(const [day,label] of [[1,"Hétfő"],[2,"Kedd"],[3,"Szerda"],[4,"Csütörtök"],[5,"Péntek"],[6,"Szombat"],[0,"Vasárnap"]]){const l=field(dayGrid,label,"checkbox",t.schedule.weekdays.includes(day),checked=>{const next=new Set(t.schedule.weekdays);if(checked)next.add(day);else next.delete(day);if(!next.size){notice("Legalább egy nap szükséges.");const input=[...rows.children].find(r=>r.dataset.timerId===t.id)?.querySelector('[data-week-day="'+day+'"]');if(input)input.checked=true;return;}update(t.id,x=>x.schedule.weekdays=[...next].sort((a,b)=>a-b));[...rows.children].find(r=>r.dataset.timerId===t.id)?.querySelector('[data-week-day="'+day+'"]')?.focus();});l.dataset.weekDay=String(day);}weekdays.append(dayGrid);fields.append(weekdays);}else field(fields,"Helyi dátum","date",t.schedule.localDate,v=>{if(!localDate(v))return notice("Érvényes helyi dátum szükséges.",true);update(t.id,x=>x.schedule.localDate=v);});}
   field(fields,"Kezdő időpont (UTC, opcionális)","datetime-local",utcInput(t.startAt),v=>{const ms=utcValue(v);if(ms!==null&&(!timestamp(ms)||(t.endAt!=null&&ms>=t.endAt)))return notice("A kezdésnek meg kell előznie a lejáratot.",true);update(t.id,x=>x.startAt=ms);});
   field(fields,"Lejárat (UTC, opcionális)","datetime-local",utcInput(t.endAt),v=>{const ms=utcValue(v);if(ms!==null&&(!timestamp(ms)||(t.startAt!=null&&ms<=t.startAt)))return notice("A lejáratnak a kezdés után kell lennie.",true);update(t.id,x=>x.endAt=ms);});
   field(fields,"Csendes időszak (helyi idő)","checkbox",!!t.quietHours,v=>update(t.id,x=>x.quietHours=v?{startMinute:1320,endMinute:420}:null));
   if(t.quietHours){field(fields,"Csendes időszak kezdete","time",clockInput(t.quietHours.startMinute),v=>{if(v)update(t.id,x=>x.quietHours.startMinute=clockValue(v));});field(fields,"Csendes időszak vége","time",clockInput(t.quietHours.endMinute),v=>{if(v)update(t.id,x=>x.quietHours.endMinute=clockValue(v));});}
   field(fields,"Adásállapot","select",t.livePolicy,v=>{if(v==="offline-only"&&(t.gameIds?.length||t.titleEquals!==undefined))return notice("A kategória- és címfeltétel csak élő adásban ellenőrizhető. Előbb töröld a feltételeket.");update(t.id,x=>x.livePolicy=v);},[["always","Mindig"],["live-only","Csak élő"],["offline-only","Csak offline"]]);
   const exactTitle=field(fields,"Pontos élő adáscím (opcionális)","text",t.titleEquals??"",v=>{if(v!==""&&(v.length>280||!v.trim()||/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v)||t.livePolicy==="offline-only")){notice("1–280 érvényes karakter szükséges, és az adáscím feltétele csak élő adásban ellenőrizhető.");return;}update(t.id,x=>{if(v==="")delete x.titleEquals;else x.titleEquals=v;});});exactTitle.maxLength=280;exactTitle.placeholder="Üres = bármely adáscím";
   fields.append(make("p","A címnek pontosan egyeznie kell (kis- és nagybetűk, szóközök is). Hiányzó vagy megváltozott élő Twitch-cím esetén nincs küldés. A szabad szöveges Twitch-címkék nem támogatottak.","note"));
   const gameField=field(fields,"Kategóriaazonosítók (opcionális, vesszővel)","text",(t.gameIds||[]).join(", "),v=>{const ids=[...new Set(v.split(",").map(x=>x.trim()).filter(Boolean))];if(ids.length>16||ids.some(x=>!twitchId(x))||ids.length&&t.livePolicy==="offline-only"){notice("Legfeljebb 16 számszerű Twitch kategóriaazonosító adható meg, nem offline időzítőhöz.");return;}update(t.id,x=>x.gameIds=ids);});gameField.placeholder="Üres = bármely kategória";
   const searchBox=make("div","","bot-card"),searchLabel=make("label","Játék vagy kategória neve"),query=make("input"),search=make("button","Keresés a Twitch-en"),choices=make("select"),choose=make("button","Kategória hozzáadása"),feedback=make("p","","note");query.maxLength=80;searchLabel.append(query);search.type=choose.type="button";choices.setAttribute("aria-label","Kategória találatok");choose.disabled=true;search.disabled=!state?.broadcaster||!current();search.onclick=async()=>{if(!current())return;if(query.value.trim().length<2)return feedback.textContent="Írj legalább két karaktert.";search.disabled=true;choose.disabled=true;try{const r=await fetch("/api/integrations/twitch/categories?q="+encodeURIComponent(query.value.trim()),{credentials:"same-origin",cache:"no-store"}),j=await r.json();if(!current())return;if(!r.ok||!j.ok)throw Error();choices.replaceChildren();for(const item of j.data.items||[])if(twitchId(item.id)&&typeof item.name==="string"){const opt=make("option",item.name);opt.value=item.id;choices.append(opt);}feedback.textContent=choices.length?choices.length+" találat":"Nincs találat.";choose.disabled=!choices.length;}catch{feedback.textContent="A keresés nem sikerült. Ellenőrizd a Twitch-kapcsolatot.";}finally{search.disabled=!current();}};choose.onclick=()=>{if(!current())return;if(t.livePolicy==="offline-only")return notice("Kategóriafeltétel csak élő adásban használható.");update(t.id,x=>{const ids=[...new Set([...(x.gameIds||[]),choices.value])];if(ids.length<=16)x.gameIds=ids;else notice("Legfeljebb 16 kategória adható meg.");});};searchBox.append(searchLabel,search,choices,choose,feedback);fields.append(searchBox);
   const liveTimer=state?.timerStates?.find(r=>r.timer_id===t.id);const stamp=x=>Number.isSafeInteger(x)&&x>0?new Date(x).toLocaleString("hu-HU"):"még nincs";
   const why={"game-offline-conflict":"Kategóriafeltétel csak élő adásban használható.","game-unavailable":"Nem érkezett friss, ellenőrzött Twitch-kategória.","game-mismatch":"Az aktuális kategória nem szerepel a listán.","title-offline-conflict":"Adáscím-feltétel csak élő adásban használható.","title-unavailable":"Nincs friss, ellenőrzött adáscím vagy az adás megváltozott.","title-mismatch":"Az aktuális adáscím nem egyezik pontosan.","insufficient-messages":"Kevés chatüzenet az aktivitási ablakban.","insufficient-contributors":"Kevés külön résztvevő.","live-required":"Nem igazolt élő adás.","quiet-hours":"Csendes időszak.","cooldown":"Várakozási idő.","budget-exhausted":"Küldési keret elfogyott.","shared-timer-spacing":"Az időzítők közös küldési szünete miatt kimaradt; nem kerül később sorra."};
   if(liveTimer?.last_reason)box.append(make("p","Utolsó eredmény: "+(why[liveTimer.last_reason]||liveTimer.last_reason),"note"));
   box.append(make("p",liveTimer?"Saját bot aktív kiadása: következő időpont "+stamp(liveTimer.next_due_at)+" · utolsó feldolgozás "+stamp(liveTimer.last_processed_at)+" · utolsó siker "+stamp(liveTimer.last_success_at):"Nincs futási állapot. Az engedélyezés és mentés után aktiválni kell.","note"));
   field(fields,"Cooldown (mp)","number",t.cooldownSeconds,v=>update(t.id,x=>x.cooldownSeconds=v),[],0,604800);
   field(fields,"Legnagyobb késés (mp)","number",t.maxLatenessSeconds,v=>update(t.id,x=>x.maxLatenessSeconds=v),[],0,3600);
   field(fields,"Prioritás","number",t.priority,v=>update(t.id,x=>x.priority=v),[],0,100);
   field(fields,"Chat aktivitási feltétel","checkbox",!!t.activity,v=>update(t.id,x=>x.activity=v?{windowSeconds:300,minMessages:5,minContributors:2}:null));
   if(t.activity){fields.append(make("p","Közös botnál külön aktivitási szolgáltatási kapu és mindkét küszöbre legfeljebb 2000 szükséges. UTC-naponta legfeljebb 2000 megfigyelt üzenet számít a mintába; ez nem nézési idő vagy teljes chatforgalom. A saját bot külön korlátai változatlanok.","note"));for(const [key,label,min,max] of [["windowSeconds","Aktivitásablak (mp)",60,3600],["minMessages","Min. üzenet",0,10000],["minContributors","Min. külön chatelő",0,10000]])field(fields,label,"number",t.activity[key],v=>update(t.id,x=>x.activity[key]=v),[],min,max);}
   field(fields,"Forgatás","select",t.rotation.mode,v=>update(t.id,x=>{x.rotation.mode=v;if(v!=="weighted")x.rotation.items.forEach(i=>i.weight=1);}),[["sequential","Sorrendben"],["random","Véletlen"],["weighted","Súlyozott"]]);
   const rotation=make("fieldset","","shared-timer-rotation");rotation.append(make("legend","Üzenetrotáció"));box.append(rotation);
   for(const r of t.rotation.items){const rbox=make("div","","bot-card"),change=(key,v)=>update(t.id,x=>{const row=x.rotation.items.find(i=>i.id===r.id);if(row)row[key]=v;});
    field(rbox,"Típus","select",r.kind,v=>update(t.id,x=>{const row=x.rotation.items.find(i=>i.id===r.id);const c=(d.commands||[]).find(c=>c?.id&&typeof c.trigger==="string"&&!c.trigger.includes(" "));if(v!=="text"&&(v!=="command"||!c))return notice("Nincs választható saját chatparancs.",true);row.kind=v;row.value=v==="text"?"Szia!":c.id;}),[["text","Szöveg"],["command","Parancs ID"],...(r.kind==="action"?[["action","Nem támogatott művelet"]]:[])]);
    if(r.kind==="command"){const choices=(d.commands||[]).filter(c=>!String(c.trigger).includes(" ")).map(c=>[c.id,c.trigger+" · "+c.id]);if(!choices.some(([id])=>id===r.value))choices.unshift([r.value,"Hiányzó / válassz parancsot"]);field(rbox,"Parancs","select",r.value,v=>change("value",v),choices);}
    else field(rbox,"Üzenet","text",r.value,v=>{if(r.kind!=="text"||!text(v))return notice("Érvényes, egyetlen soros szöveg szükséges; perjeles parancs nem támogatott.",true);change("value",v);});
    if(t.rotation.mode==="weighted")field(rbox,"Súly","number",r.weight,v=>change("weight",v),[],1,100);
    const remove=make("button","Üzenet törlése");remove.type="button";remove.disabled=t.rotation.items.length<=1;remove.onclick=()=>update(t.id,x=>x.rotation.items=x.rotation.items.filter(i=>i.id!==r.id));rbox.append(remove);rotation.append(rbox);
   }
   const addItem=make("button","Üzenet hozzáadása");addItem.type="button";addItem.disabled=t.rotation.items.length>=20;addItem.onclick=()=>update(t.id,x=>x.rotation.items.push(item()));rotation.append(addItem);

 }
 const newDisabled=(id,itemId,revision,now=Date.now())=>({id,revision:Math.max(1,revision),enabled:false,timezone:"Europe/Budapest",schedule:{kind:"interval",anchorAt:now,intervalSeconds:600},startAt:null,endAt:null,livePolicy:"live-only",channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[{id:itemId,kind:"text",value:"Szia!",weight:1}]}});
 // One reviewed timer catalogue shared by both authoring surfaces. A session
 // pack is exactly these four existing presets; no command catalogue copy.
 const PRESETS=Object.freeze([
  {id:"follow",label:"Közösségi emlékeztető",minutes:10,messages:5,contributors:2,window:300,items:["Ha jól érzed magad, kövesd a csatornát! Köszönöm, hogy itt vagy."]},
  {id:"rules",label:"Chat szabályai",minutes:20,messages:8,contributors:3,window:600,items:["Figyeljünk egymásra a chatben: tisztelet, türelem és spammentes beszélgetés. Köszönjük!"]},
  {id:"community",label:"Közösségi üzenetek rotációja",minutes:15,messages:6,contributors:2,window:300,items:["Örülünk, hogy csatlakoztál! Hogy telik a napod?","Ha most jársz itt először, nyugodtan köszönj a chatben!","Köszönjük, hogy velünk töltöd az idődet. Jó szórakozást!"]},
  {id:"break",label:"Szünet és hidratálás",minutes:30,messages:5,contributors:2,window:600,items:["Itt az ideje egy rövid nyújtózásnak vagy egy pohár víznek!"]}
 ].map(p=>Object.freeze({...p,items:Object.freeze(p.items)})));
 const CADENCES=[5,10,15,20,30,45,60],MAX_BYTES=65536,MAX_AGE=60000;
 const normalizePresetText=x=>x.normalize("NFKC").trim().replace(/\s+/gu," ").toLocaleLowerCase("hu");
 const presetById=id=>PRESETS.find(p=>p.id===id);
 const validPresetDraft=d=>record(d)&&Array.isArray(d.commands)&&d.commands.length<=200&&Array.isArray(d.flows)&&d.flows.length<=40&&Array.isArray(d.timers)&&d.timers.length<=30&&d.timers.every(canEdit)&&new Set(d.timers.map(t=>t.id)).size===d.timers.length;
 const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
 function previewPresets(d,selection,revision,now=Date.now(),idFactory=()=>crypto.randomUUID()){
  if(!validPresetDraft(d)||!int(revision,0,2147483646)||!timestamp(now)||!exact(selection,["id","minutes"])||typeof selection.id!=="string")return {ok:false,message:"Érvénytelen időzítő-piszkozat vagy sablon."};
  const pack=selection.id==="session",single=presetById(selection.id);
  if(pack?selection.minutes!==null:!single||!CADENCES.includes(selection.minutes))return {ok:false,message:"Nem támogatott ismétlési idő vagy sablon."};
  const presets=pack?PRESETS:[single],used=new Set(d.timers.flatMap(t=>t.rotation.items.filter(i=>i.kind==="text").map(i=>normalizePresetText(i.value))));
  const rows=presets.map(p=>({preset:p,minutes:pack?p.minutes:selection.minutes,duplicates:p.items.filter(v=>used.has(normalizePresetText(v)))}));
  if(d.timers.length+rows.length>30)return {ok:false,rows,message:"Elérted a 30 időzítős korlátot; a teljes csomag nem fér el."};
  if(rows.some(r=>r.duplicates.length))return {ok:false,rows,message:"Ütközés: legalább egy üzenet már létezik. A meglévő időzítőket nem írjuk felül."};
  try{
   if(bytes({revision,draft:d})>MAX_BYTES)return {ok:false,rows,message:"A piszkozat méretkorlátja elérve."};
   // Reserve every existing identifier/reference-like string, including a
   // disabled dangling reference; never satisfy it by adding a preset.
   const occupied=new Set();const walk=[d];let seen=0;
   while(walk.length){if(++seen>MAX_BYTES)return {ok:false,rows,message:"A piszkozat nem ellenőrizhető."};const v=walk.pop();if(typeof v==="string"){if(identifier(v))occupied.add(v);}else if(v&&typeof v==="object")walk.push(...Object.values(v));}
   const allocate=()=>{const id=idFactory();if(!identifier(id)||occupied.has(id))throw Error("Az új azonosító ütközik. Kérj új előnézetet.");occupied.add(id);return id;};
   const timers=rows.map(({preset:p,minutes})=>{const id=allocate(),items=p.items.map(value=>({id:allocate(),kind:"text",value,weight:1}));return {...newDisabled(id,items[0].id,revision,now),schedule:{kind:"interval",anchorAt:now,intervalSeconds:minutes*60},activity:{windowSeconds:p.window,minMessages:p.messages,minContributors:p.contributors},rotation:{mode:"sequential",items}};});
   if(!timers.every(canEdit))throw Error("A sablon nem ellenőrizhető.");
   const next={...structuredClone(d),timers:[...structuredClone(d.timers),...timers]};
   if(bytes({revision,draft:next})>MAX_BYTES)return {ok:false,rows,message:"A teljes piszkozat méretkorlátja elérve (64 KiB)."};
   return {ok:true,rows,timers,next};
  }catch(e){return {ok:false,rows,message:e.message||"A sablon nem ellenőrizhető."};}
 }
 function mountPresetLibrary(library,{context,apply,notify}){
  if(!library)return null;
  const make=(tag,label,cls)=>{const n=document.createElement(tag);if(label!==undefined)n.textContent=label;if(cls)n.className=cls;return n;};
  const button=(label,id,fn)=>{const b=make("button",label);b.type="button";b.id=id;b.onclick=fn;return b;};
  library.id="timer-library";library.classList.add("timer-library");library.append(make("h3","Gyors beállítás · időzítősablonok"),make("p","A sablonok csak élő adásban, megfelelő aktivitás mellett küldenek, és kikapcsolt állapotban kerülnek a piszkozatba. Az adáscsomag mind a négy sablont együtt készíti elő; nincs mentés vagy küldés.","note"));
  const choice=make("select");choice.id="timer-preset-choice";for(const p of [...PRESETS,{id:"session",label:"Adáscsomag · 4 időzítő"}]){const o=make("option",p.label);o.value=p.id;choice.append(o);}const label=make("label","Időzítősablon");label.htmlFor=choice.id;
  const minutes=make("select");minutes.id="timer-preset-minutes";for(const n of CADENCES){const o=make("option",n+" perc");o.value=String(n);minutes.append(o);}minutes.value="10";const minuteLabel=make("label","Ismétlési idő");minuteLabel.htmlFor=minutes.id;
  const control=make("div",undefined,"bot-fields"),choiceGroup=make("div"),cadenceGroup=make("div");choiceGroup.append(label,choice);cadenceGroup.append(minuteLabel,minutes);control.append(choiceGroup,cadenceGroup);
  const info=make("p",undefined,"note"),results=make("div",undefined,"timer-preset-results"),status=make("p",undefined,"note");status.id="timer-preset-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");let pending=null,expiry=null,suspended=false;
  const visible=()=>document.visibilityState!=="hidden"&&!library.closest?.("[hidden]");
  const current=()=>{if(suspended||!visible())return null;try{const c=context();return c&&int(c.revision,0,2147483646)&&typeof c.snapshot==="string"&&c.snapshot.length<=MAX_BYTES*2?c:null;}catch{return null;}};
  const selection=()=>({id:choice.value,minutes:choice.value==="session"?null:Number(minutes.value)});
  const same=(a,b)=>a&&b&&a.revision===b.revision&&a.snapshot===b.snapshot;
  const fresh=()=>pending&&Date.now()>=pending.at&&Date.now()-pending.at<MAX_AGE;
  const clear=()=>{pending=null;if(expiry!==null){clearTimeout(expiry);expiry=null;}results.replaceChildren();add.disabled=true;};
  const invalidate=(message="A folytatáshoz készíts új előnézetet.")=>{clear();status.textContent=message;};
  const refreshInfo=()=>{const p=presetById(choice.value);info.textContent=p?p.items.length+" üzenet · "+p.messages+" chatüzenet és "+p.contributors+" külön résztvevő az utolsó "+(p.window/60)+" percben. "+(p.items.length>1?"A válaszok sorrendben váltják egymást.":"Mindig ugyanaz a szöveg."):"Négy időzítő a saját alapértelmezett ütemezésével (10, 20, 15, 30 perc). Ütközéskor semmi nem kerül a piszkozatba.";};
  function sync(){const c=current();if(pending&&(!fresh()||!same(c,pending.context)||JSON.stringify(selection())!==pending.selection))invalidate();preview.disabled=!c;choice.disabled=!c;minutes.disabled=!c||choice.value==="session";add.disabled=!c||!pending;}
  const add=button("Időzítő hozzáadása","timer-preset-apply",()=>{const c=current();if(!pending||!fresh()||!same(c,pending.context)||JSON.stringify(selection())!==pending.selection){invalidate();sync();return;}const p=pending;clear();try{if(apply(p.next,p.context,p.timers.map(t=>t.id))!==true)throw Error("A piszkozat közben megváltozott. Készíts új előnézetet.");status.textContent=p.timers.length===1?"Kikapcsolt időzítő hozzáadva. Az alábbi szerkesztőben ellenőrizd az üzeneteket, engedélyezd, majd mentsd és aktiváld külön.":p.timers.length+" kikapcsolt időzítő hozzáadva. Nincs mentés vagy aktiválás.";notify?.("Időzítősablon hozzáadva, nincs éles módosítás.");}catch(e){status.textContent=e.message;}sync();});add.disabled=true;
  const preview=button("Időzítő előnézete","timer-preset",()=>{invalidate();const c=current();if(!c){sync();return;}try{const d=JSON.parse(c.snapshot),sel=selection(),at=Date.now(),r=previewPresets(d,sel,c.revision,at);for(const row of r.rows??[]){const p=row.preset,card=make("div",undefined,"bot-card");card.append(make("strong",p.label+" · "+row.minutes+" perc"),make("p","Csak élő adásban · "+p.messages+" üzenet, "+p.contributors+" chatelő / "+(p.window/60)+" perc · Kikapcsolt piszkozat","note"));const list=make("ol");for(const text of p.items){const li=make("li",text);if(row.duplicates.includes(text))li.append(make("p","Már szerepel egy időzítőben.","warn"));list.append(li);}card.append(list);results.append(card);}if(!r.ok){status.textContent=r.message;return;}pending={context:c,at,selection:JSON.stringify(sel),next:r.next,timers:r.timers};status.textContent="Ellenőrizd az előnézetet; "+(30-d.timers.length)+" szabad időzítőhely. "+r.timers.length+" kikapcsolt időzítő.";expiry=setTimeout(()=>{if(pending)invalidate("Az előnézet lejárt. Készíts új előnézetet.");},MAX_AGE);expiry?.unref?.();}catch(e){status.textContent=e.message;}sync();});
  const actions=make("div",undefined,"bot-actions");actions.append(preview,add);library.append(control,info,actions,status,results);
  choice.onchange=()=>{const p=presetById(choice.value);if(p)minutes.value=String(p.minutes);add.textContent=p?"Időzítő hozzáadása":"Adáscsomag hozzáadása";refreshInfo();invalidate();sync();};minutes.onchange=()=>{invalidate();sync();};
  document.addEventListener("chatbot-workspace-invalidated",()=>{suspended=true;invalidate("A munkaterület nem igazolható. Töltsd újra az oldalt.");sync();});
  document.addEventListener("chatbot-status",()=>{if(pending)invalidate("A munkaterület állapota megváltozott. Készíts új előnézetet.");sync();});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&pending)invalidate();sync();});
  document.addEventListener("click",e=>{const tab=e.target?.closest?.("[id^=bot-][id$=-tab]");if(!tab)return;if(tab.id!=="bot-timers-tab"&&pending)invalidate();Promise.resolve().then(sync);},true);
  for(const name of ["hashchange","popstate","sanci-admin-subview"])window.addEventListener(name,sync);
  window.addEventListener("pagehide",()=>{suspended=true;invalidate();sync();});
  refreshInfo();sync();return {sync,invalidate};
 }
 window.ChatbotTimerAuthoring=Object.freeze({mount,canEdit,newDisabled,previewPresets,mountPresetLibrary});
})();
