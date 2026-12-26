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
function mount(){
 const anchor=document.getElementById("commands")||document.getElementById("tenant-command-list");if(!anchor||!anchor.parentNode||document.getElementById("named-counter-panel"))return;
 const panel=el("details",undefined,"bot-panel named-counter-panel");panel.id="named-counter-panel";
 const summary=el("summary","Saját számlálók · egész számok");panel.append(summary,el("p","A számlálók külön webhelyenként tárolódnak, nem módosítják a chatbot aktív kiadását. Legfeljebb 50 számláló; az utolsó 100 módosítás megmarad. Percenként 20, naponta 200 módosítás webhelyenként. Archiválás visszaállítható. A chatből történő automatikus számlálás külön funkció."));
 const status=el("p","Az állapot lekérése kézi művelet.","note");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const read=button("Számlálók állapotának lekérése"),list=el("div",undefined,"named-counter-list");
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
 panel.append(status,read,list,fieldset,confirmBox,history);anchor.after(panel);
 let rows=[],loaded=false,busy=false,generation=0,pending=null;
 const sync=()=>{fieldset.disabled=!loaded||busy||!!pending;read.disabled=busy;confirm.disabled=busy||!pending;cancel.disabled=busy||!pending;historyButton.disabled=!loaded||!selected.value||busy||!!pending;};
 const clear=()=>{pending=null;confirmBox.hidden=true;previewText.textContent="";sync();};
 function choose(){
  clear();const row=rows.find(r=>r.counterId===selected.value);
  operation.replaceChildren();const ops=!row?["create"]:row.archived?["restore"]:["set","add","sub","reset","archive"];
  for(const name of ops){const option=el("option",label[name]);option.value=name;operation.append(option);}
  id.disabled=!!row;id.value=row?row.counterId:"";
  value.value=row?String(row.value):"0";setValueState();sync();
 }
 function setValueState(){
  const op=operation.value;const delta=op==="add"||op==="sub";value.disabled=!["create","set","add","sub"].includes(op);
  value.min=delta?"1":String(-MAX);value.max=delta?"1000000":String(MAX);
  if(delta)value.value="1";
 }
 const validRow=r=>r&&typeof r==="object"&&Object.keys(r).every(k=>["counterId","revision","value","archived","updatedAtMs","operation","previousValue","argument"].includes(k))&&validId(r.counterId)&&int(r.revision,1,2147483647)&&int(r.value,-MAX,MAX)&&typeof r.archived==="boolean"&&int(r.updatedAtMs,0,Number.MAX_SAFE_INTEGER);
 async function api(url,body){const data=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",headers:body?{"Content-Type":"application/json"}:{},...(body?{body:JSON.stringify(body)}:{})});
  if(data.status===401||data.status===403)throw Error("authorization_changed");
  const result=await data.json();if(!data.ok||result?.code!=="ok")throw Error(result?.code||"uncertain");return result;}
 function render(next){
  rows=next;selected.replaceChildren();const blank=el("option","Új számláló");blank.value="";selected.append(blank);
  list.replaceChildren();for(const r of rows){const o=el("option",r.counterId+" · "+r.value+(r.archived?" (archivált)":""));o.value=r.counterId;selected.append(o);
   const item=el("p",r.counterId+" · "+r.value+" · verzió "+r.revision+(r.archived?" · archiválva":""));list.append(item);}
  if(!rows.length)list.append(el("p","Még nincs számláló."));
  choose();
 }
 function lock(message){generation++;loaded=false;rows=[];clear();list.replaceChildren();history.replaceChildren();status.textContent=message;sync();}
 const message=e=>e.message==="disabled"||e.message==="schema_unavailable"?"A tárolási séma még nincs élesítve. A számlálókezelés nem küld módosítást.":e.message==="authorization_changed"?"A munkamenet vagy a jogosultság megváltozott. Ellenőrizd újra a belépést.":e.message==="limit_reached"?"A számláló módosítási kerete elfogyott. Később ellenőrizd újra.":e.message==="conflict"?"A számláló állapota megváltozott. Frissíts, ne ismételd meg a módosítást.":"A válasz nem igazolható. Frissítsd az állapotot; nincs automatikus ismétlés.";
 async function load(counter){
  if(busy)return;const version=++generation;busy=true;loaded=false;clear();history.replaceChildren();sync();
  status.textContent="Számlálók ellenőrzése…";
  try{
   const r=await api(PATH+(counter?"?counter="+encodeURIComponent(counter):""));
   if(version!==generation)return;
   if(!Array.isArray(r.counters)||r.counters.length>50||!r.counters.every(validRow)||new Set(r.counters.map(x=>x.counterId)).size!==r.counters.length)throw Error("uncertain");
   loaded=true;render(r.counters);if(counter){
    if(!Array.isArray(r.history)||r.history.length>100||!r.history.every((x,i)=>validRow(x)&&x.counterId===counter&&Object.hasOwn(label,x.operation)&&(x.previousValue===null||int(x.previousValue,-MAX,MAX))&&(x.argument===null||int(x.argument,-MAX,MAX))&&(i===0||r.history[i-1].revision>x.revision)))throw Error("uncertain");
    history.append(el("h4","Előzmények: "+counter));
    for(const x of r.history)history.append(el("p","v"+x.revision+" · "+label[x.operation]+" · "+(x.previousValue??"—")+" → "+x.value));
    if(!r.history.length)history.append(el("p","Nincs előzmény."));
    if(rows.some(x=>x.counterId===counter)){selected.value=counter;choose();}
   }
   status.textContent="Ellenőrzött számlálók: "+rows.length+" / 50.";
  }catch(e){if(version===generation)lock(message(e));}finally{busy=false;sync();}
 }
 function prepare(){
  if(!loaded||busy||pending||!panel.open||panel.closest("[hidden]"))return;const row=rows.find(r=>r.counterId===selected.value),op=operation.value,key=row?row.counterId:id.value.trim(),requires=["create","set","add","sub"].includes(op),n=Number(value.value);
  if(!validId(key)||requires&&(!value.value.trim()||!int(n,op==="add"||op==="sub"?1:-MAX,op==="add"||op==="sub"?1_000_000:MAX))||!row&&op!=="create"||row&&op==="create"||!row&&rows.some(r=>r.counterId===key)){status.textContent="Érvénytelen azonosító, érték vagy művelet.";return;}
  const next=op==="create"||op==="set"?n:op==="add"?row.value+n:op==="sub"?row.value-n:op==="reset"?0:row.value;
  if(!int(next,-MAX,MAX)){status.textContent="Az eredmény túllépné a megengedett tartományt.";return;}
  const body={confirm:true,operation:op,counterId:key,expectedRevision:row?.revision??0,requestId:crypto.randomUUID(),...(requires?{value:n}:{})};
  pending={body,generation,next,archived:op==="archive",expiresAt:Date.now()+60_000};
  previewText.textContent=key+" · "+label[op]+" · "+(row?row.value:"új")+" → "+next+" · v"+(row?.revision??0)+(op==="archive"?" · archiválva":"");
  confirmBox.hidden=false;sync();confirm.focus();
 }
 async function commit(){
  const p=pending;if(!p||busy||!loaded||p.generation!==generation||!panel.open||panel.closest("[hidden]")||Date.now()>p.expiresAt){clear();return;}
  // Consume the exact snapshot before I/O, no automatic retry.
  const version=generation;clear();busy=true;loaded=false;sync();status.textContent="Módosítás ellenőrzése…";
  try{
   const r=await api(PATH,p.body),row=r.counter;
   if(version!==generation||!panel.open||panel.closest("[hidden]"))return;
   if(!validRow(row)||row.counterId!==p.body.counterId||row.revision!==p.body.expectedRevision+1||row.value!==p.next||row.archived!==p.archived)throw Error("uncertain");
   rows=[...rows.filter(x=>x.counterId!==row.counterId),row].sort((a,b)=>a.counterId.localeCompare(b.counterId));loaded=true;render(rows);selected.value=row.counterId;choose();history.replaceChildren();status.textContent="Számláló mentve: "+row.counterId+" · "+row.value+" · v"+row.revision;
  }catch(e){if(version===generation)lock(message(e));}finally{busy=false;sync();}
 }
 read.addEventListener("click",()=>void load());historyButton.addEventListener("click",()=>{if(selected.value)void load(selected.value);});
 selected.addEventListener("change",choose);operation.addEventListener("change",()=>{clear();setValueState();});
 for(const node of [id,value])node.addEventListener("input",clear);
 preview.addEventListener("click",prepare);confirm.addEventListener("click",()=>void commit());cancel.addEventListener("click",clear);
 summary.addEventListener("click",()=>{if(panel.open)lock("Az állapot lekérése kézi művelet.");});
 panel.addEventListener("toggle",()=>{if(!panel.open)lock("Az állapot lekérése kézi művelet.");});
 let wasHidden=!!panel.closest("[hidden]");
 const observer=new MutationObserver(()=>{
  if(!panel.isConnected){observer.disconnect();return;}
  const hidden=!!panel.closest("[hidden]");if(hidden&&!wasHidden)lock("Az állapothoz új ellenőrzés szükséges.");wasHidden=hidden;
 });
 observer.observe(anchor.closest("[role=tabpanel]")||anchor.parentNode,{subtree:true,attributes:true,attributeFilter:["hidden"]});
 window.addEventListener("pagehide",()=>lock("Az állapothoz új ellenőrzés szükséges."));
 sync();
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
