/* BR-04: explicit site-admin integer counter controls. No auto polling,
 * browser/provider credentials, active bot commands or automatic effects. */
(function(){
"use strict";
const PATH="/api/admin/chatbot/named-counters",MAX=1000000000;
const validId=s=>typeof s==="string"&&/^[a-z][a-z0-9_-]{0,39}$/.test(s)&&!["constructor","prototype","__proto__"].includes(s);
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const label={create:"Létrehozás",set:"Érték beállítása",add:"Növelés",sub:"Csökkentés",reset:"Nullázás",archive:"Archiválás",restore:"Visszaállítás"};
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
const button=text=>{const b=el("button",text);b.type="button";return b;};
const MAX_AGE=60000,REV_MAX=2147483647;
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===keys.slice().sort().join(",");
const rowKeys=["counterId","revision","value","archived","updatedAtMs"];
const validFields=(r,at)=>validId(r.counterId)&&int(r.revision,1,REV_MAX)&&int(r.value,-MAX,MAX)&&typeof r.archived==="boolean"&&int(r.updatedAtMs,0,at);
const exactRow=(r,at)=>exact(r,rowKeys)&&validFields(r,at);
const exactLog=(r,at)=>{
 if(!exact(r,[...rowKeys,"operation","previousValue","argument"])||!validFields(r,at)||!Object.hasOwn(label,r.operation))return false;const p=r.previousValue,a=r.argument;
 if(r.operation==="create")return r.revision===1&&p===null&&int(a,-MAX,MAX)&&r.value===a&&!r.archived;
 if(r.revision<=1||!int(p,-MAX,MAX))return false;
 switch(r.operation){case "set":return int(a,-MAX,MAX)&&r.value===a&&!r.archived;case "add":return int(a,1,1000000)&&r.value===p+a&&!r.archived;case "sub":return int(a,1,1000000)&&r.value===p-a&&!r.archived;case "reset":return a===null&&r.value===0&&!r.archived;case "archive":return a===null&&r.value===p&&r.archived;case "restore":return a===null&&r.value===p&&!r.archived;default:return false;}
};
const sameRow=(a,b)=>a&&b&&rowKeys.every(k=>a[k]===b[k]);
const validHistory=(list,head,key,at)=>Array.isArray(list)&&list.length<=100&&(!head?list.length===0:list.length===Math.min(head.revision,100)&&sameRow(list[0],head)&&list.every((r,i)=>{const older=list[i+1];return exactLog(r,at)&&r.counterId===key&&(!older||r.revision===older.revision+1&&r.previousValue===older.value&&r.updatedAtMs>=older.updatedAtMs&&older.archived===(r.operation==="restore"));}));
function mount(){
 const anchor=document.getElementById("commands")||document.getElementById("tenant-command-list");if(!anchor||!anchor.parentNode||document.getElementById("named-counter-panel"))return;
 const panel=el("details",undefined,"bot-panel named-counter-panel");panel.id="named-counter-panel";
 const summary=el("summary","Saját számlálók · egész számok");panel.append(summary,el("p","A számlálók külön webhelyenként tárolódnak, nem módosítják a chatbot aktív kiadását. Legfeljebb 50 számláló; az utolsó 100 módosítás megmarad. Percenként 20, naponta 200 módosítás webhelyenként. Archiválás visszaállítható. A chatből történő automatikus számlálás külön funkció."));
 const status=el("p","Az állapot lekérése kézi művelet.","note");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const read=button("Számlálók állapotának lekérése"),list=el("div",undefined,"named-counter-list"),sample=el("p","","note"),facets=el("div",undefined,"named-counter-facets"),filterState=el("select"),query=el("input"),filterSummary=el("p","","note");sample.dataset.counterSample="true";filterSummary.dataset.counterFilterSummary="true";filterState.id="named-counter-state-filter";query.id="named-counter-search";query.type="search";query.maxLength=40;query.autocomplete="off";
 for(const [v,t] of [["all","Mind"],["active","Aktív"],["archived","Archivált"]]){const o=el("option",t);o.value=v;filterState.append(o);}for(const [title,control] of [["Állapot szűrése",filterState],["Keresés azonosító szerint",query]]){const l=el("label",title);l.htmlFor=control.id;const group=el("div");group.append(l,control);facets.append(group);}
 const fieldset=el("fieldset");fieldset.disabled=true;fieldset.append(el("legend","Számláló módosítása"));
 const selected=el("select");selected.id="named-counter-selection";
 const id=el("input");id.id="named-counter-id";id.maxLength=40;id.placeholder="pl. gyozelmek";id.autocomplete="off";id.spellcheck=false;
 const operation=el("select");operation.id="named-counter-operation";
 const value=el("input");value.type="number";value.id="named-counter-value";value.step="1";value.min="-1000000000";value.max="1000000000";value.value="0";
 function field(title,node){const l=el("label",title);l.htmlFor=node.id;fieldset.append(l,node);}
 field("Számláló kiválasztása",selected);field("Új számláló azonosítója",id);field("Művelet",operation);field("Érték vagy mennyiség",value);
 const preview=button("Módosítás előnézete"),historyButton=button("Kijelölt számláló előzményei");fieldset.append(preview,historyButton);
 const confirmBox=el("fieldset");confirmBox.hidden=true;confirmBox.append(el("legend","Pontos művelet megerősítése"));
 const previewText=el("p"),confirm=button("Módosítás megerősítése"),cancel=button("Mégse");confirmBox.append(previewText,confirm,cancel);
 const history=el("div",undefined,"named-counter-history");history.setAttribute("aria-live","polite");
 panel.append(status,read,sample,facets,filterSummary,list,fieldset,confirmBox,history);anchor.after(panel);
 let rows=[],busy=false,generation=0,pending=null,snapshot=null,sampleTimer=null,mutating=false,suspended=false,abandoned=false;
 const visible=()=>!suspended&&panel.isConnected&&panel.open&&document.visibilityState!=="hidden"&&!panel.closest("[hidden]");
 const sourceNow=()=>snapshot&&Date.now()>=snapshot.received?snapshot.at+snapshot.age+Date.now()-snapshot.received:Infinity;
 const fresh=()=>Boolean(snapshot&&visible()&&sourceNow()-snapshot.at<MAX_AGE);
 const selectedRow=()=>rows.find(r=>r.counterId===selected.value);
 const filtered=()=>rows.filter(r=>(filterState.value==="all"||(filterState.value==="archived")===r.archived)&&r.counterId.includes(query.value.trim().toLowerCase().slice(0,40)));
 const opsFor=row=>!row?["create"]:row.archived?["restore"]:["set","add","sub","reset","archive"];
 const sync=()=>{const ready=fresh();fieldset.disabled=!ready||busy||!!pending;read.disabled=busy||!visible();confirm.disabled=busy||!pending||!ready;cancel.disabled=busy||!pending;historyButton.disabled=!ready||!selected.value||busy||!!pending;filterState.disabled=query.disabled=!ready||busy;preview.disabled=!ready||busy||!!pending||(selectedRow()?.revision??0)>=REV_MAX||(!selectedRow()&&rows.length>=50);};
 const clear=()=>{pending=null;confirmBox.hidden=true;previewText.textContent="";sync();};
 function choose(){clear();const row=selectedRow();operation.replaceChildren();for(const name of opsFor(row)){const option=el("option",label[name]);option.value=name;operation.append(option);}id.disabled=!!row;id.value=row?row.counterId:"";value.value=row?String(row.value):"0";setValueState();sync();}
 function setValueState(){const op=operation.value,delta=op==="add"||op==="sub";value.disabled=!["create","set","add","sub"].includes(op);value.min=delta?"1":String(-MAX);value.max=delta?"1000000":String(MAX);if(delta)value.value="1";}
 const sortRows=(a,b)=>a.counterId<b.counterId?-1:a.counterId>b.counterId?1:0;
 async function api(url,body){const data=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",headers:body?{"Content-Type":"application/json"}:{},...(body?{body:JSON.stringify(body)}:{})});if(data.status===401||data.status===403)throw Error("authorization_changed");const result=await data.json();if(!data.ok||result?.code!=="ok")throw Error(result?.code||"uncertain");return result;}
 function render(preferred=""){const matches=fresh()?filtered():[];selected.replaceChildren();const blank=el("option","Új számláló");blank.value="";selected.append(blank);list.replaceChildren();for(const r of matches){const o=el("option",r.counterId+" · "+r.value+(r.archived?" (archivált)":""));o.value=r.counterId;selected.append(o);const item=el("p",r.counterId+" · "+r.value+" · verzió "+r.revision+(r.archived?" · archiválva":" · aktív"));list.append(item);}if(matches.some(r=>r.counterId===preferred))selected.value=preferred;if(fresh()){sample.textContent="Forrásminta: "+new Date(snapshot.at).toLocaleString("hu-HU")+" · "+rows.filter(r=>!r.archived).length+" aktív, "+rows.filter(r=>r.archived).length+" archivált · legfeljebb 60 mp. A művelet visszaigazolása nem frissíti a többi számlálót.";filterSummary.textContent=matches.length+" / "+rows.length+" látható";if(!matches.length)list.append(el("p",rows.length?"Nincs megfelelő találat.":"Még nincs számláló."));}else{sample.textContent="";filterSummary.textContent="";}choose();}
 function lock(message,uncertain=mutating){if(uncertain)abandoned=true;generation++;busy=false;mutating=false;rows=[];snapshot=null;clearTimeout(sampleTimer);sampleTimer=null;filterState.value="all";query.value="";history.replaceChildren();render();status.textContent=abandoned?"A megkezdett módosítás eredménye nem igazolható. Frissítsd az állapotot; nincs automatikus ismétlés.":message;}
 function schedule(){clearTimeout(sampleTimer);if(snapshot)sampleTimer=setTimeout(()=>lock("A forrásminta lejárt. Új ellenőrzés szükséges."),Math.max(1,MAX_AGE-(sourceNow()-snapshot.at)));}
 const message=e=>e.message==="disabled"||e.message==="schema_unavailable"?"A tárolási séma még nincs élesítve. A számlálókezelés nem küld módosítást.":e.message==="authorization_changed"?"A munkamenet vagy a jogosultság megváltozott. Ellenőrizd újra a belépést.":e.message==="limit_reached"?"A számláló módosítási kerete elfogyott. Később ellenőrizd újra.":e.message==="conflict"?"A számláló állapota megváltozott. Frissíts, ne ismételd meg a módosítást.":"A válasz nem igazolható. Frissítsd az állapotot; nincs automatikus ismétlés.";
 async function load(counter){if(busy||!visible()||counter&&(!fresh()||!filtered().some(r=>r.counterId===counter)))return;const version=++generation,started=Date.now();abandoned=false;busy=true;snapshot=null;rows=[];clearTimeout(sampleTimer);history.replaceChildren();render();status.textContent="Számlálók ellenőrzése…";
  try{const r=await api(PATH+(counter?"?counter="+encodeURIComponent(counter):"")),received=Date.now();if(version!==generation)return;if(!visible()||!exact(r,["code","sampledAt","counters",...(counter?["history"]:[])])||!int(r.sampledAt,0,Number.MAX_SAFE_INTEGER)||received<started||r.sampledAt<started-MAX_AGE||r.sampledAt>received+MAX_AGE||!Array.isArray(r.counters)||r.counters.length>50||r.counters.some((x,i)=>!exactRow(x,r.sampledAt)||i>0&&sortRows(r.counters[i-1],x)>=0)||counter&&!validHistory(r.history,r.counters.find(x=>x.counterId===counter),counter,r.sampledAt))throw Error("uncertain");const age=Math.max(received-started,received-r.sampledAt,0);if(age>=MAX_AGE)throw Error("uncertain");snapshot={at:r.sampledAt,received,age};rows=r.counters;render(counter);if(counter&&(!r.history.length||selected.value===counter)){history.append(el("h4","Előzmények: "+counter));if(r.history.length){history.append(el("p","Ellenőrzött megtartott tartomány: v"+r.history.at(-1).revision+"–v"+r.history[0].revision+(r.history.at(-1).revision>1?" · régebbi verziók a tárolási korláton kívül":""),"note"));for(const x of r.history)history.append(el("p","v"+x.revision+" · "+label[x.operation]+" · "+(x.previousValue??"—")+" → "+x.value+(x.archived?" · archiválva":"")));}else history.append(el("p","Nincs előzmény."));}schedule();status.textContent="Ellenőrzött számlálók: "+rows.length+" / 50.";
  }catch(e){if(version===generation)lock(message(e),false);}finally{if(version===generation){busy=false;sync();}}}
 function candidate(){if(!fresh())return null;const row=selectedRow(),op=operation.value,key=row?row.counterId:id.value.trim(),requires=["create","set","add","sub"].includes(op),n=Number(value.value);if(!opsFor(row).includes(op)||!validId(key)||requires&&(!value.value.trim()||!int(n,op==="add"||op==="sub"?1:-MAX,op==="add"||op==="sub"?1000000:MAX))||!row&&(rows.length>=50||rows.some(r=>r.counterId===key))||row&&(row.revision>=REV_MAX||!filtered().includes(row)))return null;const next=op==="create"||op==="set"?n:op==="add"?row.value+n:op==="sub"?row.value-n:op==="reset"?0:row.value;if(!int(next,-MAX,MAX))return null;return {key,op,revision:row?.revision??0,n:requires?n:null,next,previous:row?.value??null,archived:op==="archive"};}
 function prepare(){if(busy||pending||!fresh())return;const c=candidate();if(!c){status.textContent="Érvénytelen azonosító, érték vagy művelet, vagy elérte a korlátot.";return;}const body={confirm:true,operation:c.op,counterId:c.key,expectedRevision:c.revision,requestId:crypto.randomUUID(),...(c.n===null?{}:{value:c.n})};pending={body,generation,snapshot,candidate:c,at:Date.now(),expiresAt:Date.now()+MAX_AGE};previewText.textContent=c.key+" · "+label[c.op]+" · "+(c.previous??"új")+" → "+c.next+" · v"+c.revision+(c.archived?" · archiválva":"");confirmBox.hidden=false;sync();confirm.focus();}
 async function commit(){const p=pending,c=candidate();if(!p||busy||!fresh()||p.generation!==generation||p.snapshot!==snapshot||Date.now()<p.at||Date.now()>p.expiresAt||JSON.stringify(c)!==JSON.stringify(p.candidate)){clear();return;}const version=generation;clear();busy=true;mutating=true;sync();status.textContent="Módosítás ellenőrzése…";try{const r=await api(PATH,p.body),row=r.counter;if(version!==generation)return;if(!fresh()||!exact(r,["code","counter"])||!exactRow(row,sourceNow()+5000)||row.counterId!==p.body.counterId||row.revision!==p.body.expectedRevision+1||row.value!==p.candidate.next||row.archived!==p.candidate.archived)throw Error("uncertain");rows=[...rows.filter(x=>x.counterId!==row.counterId),row].sort(sortRows);mutating=false;history.replaceChildren();render(row.counterId);status.textContent="Számláló mentve: "+row.counterId+" · "+row.value+" · v"+row.revision;}catch(e){if(version===generation)lock(message(e),false);}finally{if(version===generation){busy=false;sync();}}}
 read.addEventListener("click",()=>void load());historyButton.addEventListener("click",()=>{if(selected.value)void load(selected.value);});selected.addEventListener("change",()=>{history.replaceChildren();choose();});operation.addEventListener("change",()=>{clear();setValueState();});for(const node of [id,value])node.addEventListener("input",clear);for(const node of [filterState,query])node.addEventListener(node===query?"input":"change",()=>{if(!fresh())return;history.replaceChildren();render(selected.value);});preview.addEventListener("click",prepare);confirm.addEventListener("click",()=>void commit());cancel.addEventListener("click",clear);
 summary.addEventListener("click",()=>{if(panel.open)lock("Az állapot lekérése kézi művelet.");});panel.addEventListener("toggle",()=>{if(!panel.open)lock("Az állapot lekérése kézi művelet.");else sync();});
 let wasHidden=!!panel.closest("[hidden]");const observer=new MutationObserver(()=>{if(!panel.isConnected){observer.disconnect();return;}const hidden=!!panel.closest("[hidden]");if(hidden&&!wasHidden)lock("Az állapothoz új ellenőrzés szükséges.");wasHidden=hidden;});observer.observe(anchor.closest("[role=tabpanel]")||anchor.parentNode,{subtree:true,attributes:true,attributeFilter:["hidden"]});
 document.addEventListener("chatbot-workspace-invalidated",()=>{suspended=true;lock("A munkamenet vagy a jogosultság megváltozott. Töltsd újra az oldalt.");});document.addEventListener("visibilitychange",()=>{if(document.hidden)lock("Az állapothoz új ellenőrzés szükséges.");else sync();});document.addEventListener("click",e=>{const tab=e.target?.closest?.("[id^=bot-][id$=-tab]");if(tab&&tab.id!=="bot-commands-tab")lock("Az állapothoz új ellenőrzés szükséges.");else if(tab)Promise.resolve().then(sync);},true);for(const name of ["hashchange","popstate","sanci-admin-subview"])window.addEventListener(name,()=>lock("Az állapothoz új ellenőrzés szükséges."));window.addEventListener("pagehide",()=>{suspended=true;lock("Az állapothoz új ellenőrzés szükséges.");});render();
}
// Command binding is intentionally a separate, explicit local draft action.
// Fetch only after a click, project names (never values/history) into the
// selector, invalidate on replaced card, changed command or role/workspace.
function mountCounterBinding(command,options){
 const panel=el("details",undefined,"bot-panel command-counter-binding");
 panel.append(el("summary","Saját számláló használata a chatben"),el("p","A kiválasztott saját számláló aktuális értéke megjelenhet a Twitch chatben. A kötés kikapcsolt piszkozatot készít; a mentés és az éles aktiválás külön lépés."));
 const buttonRead=button("Saját számlálók kiválasztása"),picker=el("select"),template=el("textarea"),confirm=el("input"),status=el("p","","note"),apply=button("Kötés alkalmazása a piszkozatban"),remove=button("Kötés eltávolítása");
 picker.setAttribute("aria-label","Parancshoz kötött számláló");picker.disabled=true;template.setAttribute("aria-label","Számláló chatválasza");template.maxLength=500;template.value=command.counterBinding?String(command.template??""):"Számláló: {{counter.value}}";
 confirm.type="checkbox";confirm.setAttribute("aria-label","Engedélyezem a számláló értékének megjelenítését a Twitch chatben");const labelNode=el("label");labelNode.className="bot-check";labelNode.append(confirm,el("span","Engedélyezem a számláló értékének megjelenítését a Twitch chatben"));
 status.setAttribute("role","status");apply.disabled=true;remove.hidden=!command.counterBinding;panel.append(buttonRead,picker,template,labelNode,apply,remove,status);
 const initial=JSON.stringify(command);let allowed=[],generation=0,loaded=false;
 const current=()=>panel.isConnected&&panel.open&&!panel.closest("[hidden]")&&options.current()===initial;
 const lock=()=>{generation++;loaded=false;allowed=[];picker.replaceChildren();picker.disabled=true;confirm.checked=false;apply.disabled=true;};
 const refresh=()=>{apply.disabled=!loaded||!current()||!allowed.includes(picker.value)||!confirm.checked;};
 buttonRead.onclick=async()=>{if(!current())return;lock();const g=generation;buttonRead.disabled=true;status.textContent="Számlálólista ellenőrzése…";
  try{
   const response=await fetch(PATH,{credentials:"same-origin",cache:"no-store"}),result=await response.json();
   if(g!==generation||!current())return;
   if(!response.ok||result?.code!=="ok"||!Array.isArray(result.counters)||result.counters.length>50||result.counters.some(r=>!r||!validId(r.counterId)||typeof r.archived!=="boolean")||new Set(result.counters.map(r=>r.counterId)).size!==result.counters.length)throw Error("A számlálólista nem ellenőrizhető.");
   allowed=result.counters.filter(r=>!r.archived).map(r=>r.counterId);
   const empty=el("option","Válassz saját aktív számlálót");empty.value="";picker.append(empty);
   for(const name of allowed){const o=el("option",name);o.value=name;picker.append(o);}
   if(command.counterBinding&&allowed.includes(command.counterBinding.counterId))picker.value=command.counterBinding.counterId;
   loaded=true;picker.disabled=!allowed.length;status.textContent=allowed.length?"Válassz számlálót, és külön engedélyezd a chatbeli megjelenítést.":"Nincs aktív saját számláló. Előbb a számlálókezelőben hozz létre egyet.";refresh();
  }catch{if(g===generation){lock();status.textContent="A számlálólista vagy a jogosultság nem ellenőrizhető.";}}finally{buttonRead.disabled=false;}
 };
 picker.onchange=()=>{confirm.checked=false;refresh();};confirm.onchange=refresh;
 apply.onclick=()=>{if(!current()||!loaded||!allowed.includes(picker.value)||!confirm.checked)return;
  const text=template.value.normalize("NFC").trim(),names=[...text.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/gu)].map(m=>m[1]);const remainder=text.replace(/\{\{\s*counter\.value\s*\}\}/gu,"");
  if(!text||[...text].length>500||!names.length||names.some(n=>n!=="counter.value")||/[{}\p{Cc}]/u.test(remainder)||names.length>24){status.textContent="Csak a {{counter.value}} változó és rövid szöveg használható.";return;}
  if(!current())return;try{options.apply(initial,{counterId:picker.value,discloseToChat:true},text);lock();}catch(e){status.textContent=e.message||"A kötés nem alkalmazható.";}
 };
 remove.onclick=()=>{if(!current()||!command.counterBinding)return;try{options.apply(initial,null,"A számláló nincs beállítva.");lock();}catch(e){status.textContent=e.message||"A kötés nem távolítható el.";}};
 panel.addEventListener("toggle",()=>{if(!panel.open)lock();});return panel;
}
function mountCounterMutation(command,options){
 const panel=el("details",undefined,"bot-panel command-counter-mutation");
 panel.append(el("summary","Saját számláló módosítása tulajdonosi paranccsal"),el("p","Előkészíthető kikapcsolt piszkozatban. Csak a saját csatornatulajdonos indíthatja; a fix művelet a Twitch chatből nem változtatható meg. A futtatási kapu külön, ellenőrzött séma után lesz elérhető."));
 const read=button("Saját módosítható számlálók lekérése"),picker=el("select"),operation=el("select"),value=el("input"),confirm=el("input"),status=el("p","","note"),apply=button("Tulajdonosi művelet alkalmazása a piszkozatban"),remove=button("Tulajdonosi művelet eltávolítása");
 picker.setAttribute("aria-label","Módosítandó saját számláló");picker.disabled=true;operation.setAttribute("aria-label","Fix számlálóművelet");
 for(const op of ["add","sub","set","reset"]){const option=el("option",label[op]);option.value=op;operation.append(option);}
 operation.value=command.counterMutation?.operation??"add";value.setAttribute("aria-label","Fix számlálómennyiség");value.type="number";value.step="1";value.value=String(command.counterMutation?.argument??1);
 confirm.type="checkbox";confirm.setAttribute("aria-label","Engedélyezem a tulajdonosi parancs fix számlálómódosítását");const consent=el("label");consent.className="bot-check";consent.append(confirm,el("span","Engedélyezem, hogy ez a saját tulajdonosi parancs a kijelölt számlálót a pontos fix művelettel módosítsa."));
 const selectionText=el("p","");selectionText.setAttribute("role","status");status.setAttribute("role","status");apply.disabled=true;remove.hidden=!command.counterMutation;panel.append(read,picker,operation,value,selectionText,consent,apply,remove,status);
 const initial=JSON.stringify(command);let allowed=[],generation=0,loaded=false;
 const current=()=>panel.isConnected&&panel.open&&!panel.closest("[hidden]")&&options.current()===initial;
 function refresh(){const delta=operation.value==="add"||operation.value==="sub";value.disabled=operation.value==="reset";value.min=delta?"1":"-1000000000";value.max=delta?"1000000":"1000000000";const n=Number(value.value),valid=operation.value==="reset"||!!value.value.trim()&&int(n,delta?1:-MAX,delta?1000000:MAX);selectionText.textContent=allowed.includes(picker.value)&&valid?picker.value+" · "+label[operation.value]+(operation.value==="reset"?"":" "+n):"Válassz számlálót és ellenőrzött egész műveletet.";apply.disabled=!loaded||!current()||!allowed.includes(picker.value)||!confirm.checked||!valid;}
 function lock(){generation++;loaded=false;allowed=[];picker.replaceChildren();picker.disabled=true;confirm.checked=false;refresh();}
 read.onclick=async()=>{if(!current())return;lock();const g=generation;read.disabled=true;status.textContent="A saját számlálók ellenőrzése…";
  try{const response=await fetch(PATH,{credentials:"same-origin",cache:"no-store"}),result=await response.json();if(g!==generation||!current())return;
   if(!response.ok||result?.code!=="ok"||!Array.isArray(result.counters)||result.counters.length>50||result.counters.some(r=>!r||!validId(r.counterId)||typeof r.archived!=="boolean")||new Set(result.counters.map(r=>r.counterId)).size!==result.counters.length)throw Error();
   allowed=result.counters.filter(r=>!r.archived).map(r=>r.counterId);const blank=el("option","Válassz saját aktív számlálót");blank.value="";picker.append(blank);for(const n of allowed){const o=el("option",n);o.value=n;picker.append(o);}
   if(command.counterMutation&&allowed.includes(command.counterMutation.counterId))picker.value=command.counterMutation.counterId;loaded=true;picker.disabled=!allowed.length;status.textContent=allowed.length?"Ellenőrizd a fix célt, műveletet és mennyiséget.":"Nincs aktív saját számláló.";refresh();
  }catch{if(g===generation){lock();status.textContent="A számlálólista vagy a jogosultság nem ellenőrizhető.";}}finally{read.disabled=false;}
 };
 for(const control of [picker,operation,value])control.addEventListener(control===value?"input":"change",()=>{confirm.checked=false;refresh();});confirm.onchange=refresh;
 apply.onclick=()=>{refresh();if(apply.disabled||!current())return;try{options.apply(initial,{counterId:picker.value,operation:operation.value,argument:operation.value==="reset"?null:Number(value.value),confirmed:true});lock();}catch(e){status.textContent=e.message||"A művelet nem alkalmazható.";}};
 remove.onclick=()=>{if(!current()||!command.counterMutation)return;try{options.apply(initial,null);lock();}catch(e){status.textContent=e.message||"A művelet nem távolítható el.";}};
 panel.addEventListener("toggle",()=>{if(!panel.open)lock();});refresh();return panel;
}
window.SanciNamedCounterBindingUI=Object.freeze({mount:mountCounterBinding,mountMutation:mountCounterMutation});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
