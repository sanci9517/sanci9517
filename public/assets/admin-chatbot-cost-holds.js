/* Shared first-site and tenant admin surface. No tenant selector, browser
 * storage, provider send, activation or automatic retry/review. */
(()=>{
 "use strict";
 const root=document.getElementById("managed-cost-hold-management");if(!root)return;
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const el=(tag,id,text,cls)=>{const n=make(tag,text,cls);n.id=id;return n;};
 const button=(id,text)=>{const n=el("button",id,text);n.type="button";n.disabled=true;return n;};
 const label=(title,id)=>{const n=make("label",title);n.htmlFor=id;return n;};
 const integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const viewer=v=>typeof v==="string"&&/^[1-9]\d{0,31}$/.test(v);
 const nonce=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
 const states={held:"Foglalt",review_required:"Ellenőrzendő",settled:"Elszámolva",released:"Feloldva"};
 const decisionLabels={confirmed_sent:"Igazoltan elküldve – pont levonása",confirmed_not_sent:"Igazoltan nem küldte el – foglalás feloldása"};
 const MAX_AGE=60000,priority={review_required:0,held:1,settled:2,released:2};
 const exact=(obj,keys)=>obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
 const validHold=h=>h&&nonce(h.receiptNonce)&&viewer(h.userId)&&typeof h.commandId==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(h.commandId)&&integer(h.cost,1,1000000)&&Object.hasOwn(states,h.state)&&integer(h.createdAtMs)&&integer(h.updatedAtMs,h.createdAtMs)&&(h.decision===undefined||h.decision==="confirmed_sent"&&h.state==="settled"||h.decision==="confirmed_not_sent"&&h.state==="released")&&exact(h,["receiptNonce","userId","commandId","cost","state","createdAtMs","updatedAtMs",...(h.decision===undefined?[]:["decision"])]);
 root.classList.add("tenant-edit-form");
 const heading=make("h3","Közös bot pontfoglalásainak ellenőrzése");
 const info=make("p","A foglalt virtuális pont nem elkölthető. Bizonytalan chatküldés után csak bizonyított eredménnyel zárj le: igazolt küldéskor levonás, igazolt sikertelen küldéskor feloldás. Ha az eredmény nem bizonyítható, hagyd ellenőrzendő állapotban. Nincs újraküldés, és ez nem Twitch Channel Points.","note");
 const status=el("p","managed-cost-status","A szerver elérhetőségének ellenőrzése…");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const refresh=button("managed-cost-refresh","Foglalások lekérése (legfeljebb 100)");
 const reset=button("managed-cost-clear","Adatok törlése a nézetből");
 const actions=make("div",undefined,"bot-actions");actions.append(refresh,reset);
 const list=el("div","managed-cost-list",undefined,"bot-cards");
 const summary=el("div","managed-cost-summary",undefined,"bot-cards");
 const filterInfo=el("p","managed-cost-filter-count","", "note");filterInfo.setAttribute("role","status");filterInfo.setAttribute("aria-live","polite");
 const facet=(id,labelText,options)=>{const select=el("select",id);for(const [v,t] of options){const o=make("option",t);o.value=v;select.append(o);}select.value="all";return {select,label:label(labelText,id)};};
 const stateFacet=facet("managed-cost-state","Foglalás állapota",[["all","Minden állapot"],...Object.entries(states)]);
 const commandFacet=facet("managed-cost-command","Parancs",[["all","Minden parancs"]]);
 const ageFacet=facet("managed-cost-age","Módosítás a lekért mintában",[["all","Minden időpont"],["1","Utolsó óra"],["24","Utolsó 24 óra"],["168","Utolsó 7 nap"]]);
 const filters=make("div",undefined,"bot-fields");for(const f of [stateFacet,commandFacet,ageFacet]){const field=make("div");field.append(f.label,f.select);filters.append(field);}
 const clearFilters=button("managed-cost-filter-clear","Szűrők törlése");filters.append(clearFilters);
 const account=el("input","managed-cost-viewer");account.type="text";account.inputMode="numeric";account.maxLength=32;account.autocomplete="off";account.disabled=true;
 const lookup=button("managed-cost-lookup","Elkölthető egyenleg lekérése");
 const balance=el("p","managed-cost-balance");balance.setAttribute("role","status");
 const accountActions=make("div",undefined,"bot-actions");accountActions.append(lookup);
 const form=el("form","managed-cost-review-form",undefined,"tenant-edit-form");form.hidden=true;
 const selection=el("p","managed-cost-selection");selection.setAttribute("role","status");
 const decision=el("select","managed-cost-decision");decision.required=true;
 for(const [v,t] of [["","Válassz igazolt eredményt"],...Object.entries(decisionLabels)]){const o=make("option",t);o.value=v;decision.append(o);}
 const reason=el("input","managed-cost-reason");reason.required=true;reason.maxLength=320;reason.autocomplete="off";
 const review=button("managed-cost-review","Eredmény rögzítése");review.type="submit";
 form.append(make("h4","Ellenőrzendő foglalás lezárása"),selection,label("Bizonyított eredmény",decision.id),decision,label("Bizonyíték rövid indoka (legfeljebb 160 karakter, személyes adat nélkül)",reason.id),reason,review);
 root.append(heading,info,status,actions,summary,filters,filterInfo,list,form,make("h4","Külön nézői egyenleg lekérése"),make("p","A foglalási minta összesítése nem számlaegyenleg; a pontos saját nézői azonosítóhoz külön szerveroldali egyenleg szükséges.","note"),label("Pontos Twitch-felhasználóazonosító",account.id),account,accountActions,balance);
 let allowed=false,suspended=false,busy=false,fresh=false,epoch=0,holds=[],selected=null,sampleAt=null,listStarted=null,balanceStarted=null,requestStarted=null,expiryTimer=null,requestKind=null;
 const visible=()=>document.visibilityState!=="hidden"&&!root.closest?.("[hidden]");
 const isRecent=stamp=>integer(stamp)&&Date.now()>=stamp&&Date.now()-stamp<MAX_AGE;
 const sampleCurrent=()=>fresh&&isRecent(listStarted)&&visible();
 const canRead=()=>allowed&&!suspended&&visible();
 function cancelExpiry(){if(expiryTimer!==null){clearTimeout(expiryTimer);expiryTimer=null;}}
 function armExpiry(){cancelExpiry();const starts=[listStarted,balanceStarted,requestStarted].filter(x=>x!==null);if(!starts.length)return;const next=Math.max(0,MAX_AGE-(Date.now()-Math.min(...starts)));expiryTimer=setTimeout(()=>{if(starts.some(s=>!isRecent(s)))forget("A minta lejárt. Kérj friss listát; nincs automatikus ismétlés.");else armExpiry();},next);expiryTimer?.unref?.();}
 function clearFacets(){stateFacet.select.value=commandFacet.select.value=ageFacet.select.value="all";commandFacet.select.replaceChildren();const all=make("option","Minden parancs");all.value="all";commandFacet.select.append(all);commandFacet.select.value="all";}
 function displayed(){return holds.filter(h=>(stateFacet.select.value==="all"||h.state===stateFacet.select.value)&&(commandFacet.select.value==="all"||("cmd:"+h.commandId)===commandFacet.select.value)&&(ageFacet.select.value==="all"||h.updatedAtMs>=sampleAt-Number(ageFacet.select.value)*3600000));}
 function invalidateIfStale(){if(!sampleCurrent()){forget("A minta lejárt vagy a nézet megváltozott. Kérj friss listát; nincs automatikus ismétlés.");return true;}return false;}

 const validReason=()=>typeof reason.value==="string"&&reason.value.trim().length>0&&reason.value.length<=320&&[...reason.value.normalize("NFC").trim()].length<=160&&!/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(reason.value);
 function enable(){
  refresh.disabled=!canRead()||busy;reset.disabled=!canRead()||busy;account.disabled=!canRead()||busy;lookup.disabled=!canRead()||busy||!viewer(account.value);
  const live=canRead()&&sampleCurrent()&&!busy;
  for(const f of [stateFacet,commandFacet,ageFacet])f.select.disabled=!live;clearFilters.disabled=!live;
  const editable=live&&selected?.state==="review_required"&&displayed().includes(selected);
  form.hidden=!selected;decision.disabled=reason.disabled=!editable;
  review.disabled=!editable||!Object.hasOwn(decisionLabels,decision.value)||!validReason();
  for(const b of list.querySelectorAll("button"))b.disabled=!live;
 }
 function clearSelection(){selected=null;selection.textContent="";decision.value="";reason.value="";form.hidden=true;}
 function forget(message){if(requestKind==="review"&&!message.startsWith("Lezárás igazolva:"))message+=" A kért lezárás kimenetele nem igazolt; ellenőrizd a friss tárolt állapotot, ne ismételd automatikusan.";requestKind=null;epoch++;cancelExpiry();busy=false;fresh=false;holds=[];sampleAt=listStarted=balanceStarted=requestStarted=null;clearSelection();clearFacets();summary.replaceChildren();filterInfo.textContent="";list.replaceChildren();balance.textContent="";account.value="";status.textContent=message;enable();}
 function revoke(permanent=false){if(permanent)suspended=true;allowed=false;forget("A foglalási ellenőrzés nem elérhető vagy nincs igazolt jogosultság.");}
 function setAllowed(v){
  if(suspended)return;if(v!==true){revoke();return;}
  if(!allowed){allowed=true;forget("Frissítsd a foglalásokat. Csak igazolt eredménnyel zárható le az ellenőrzendő tétel.");}
  else if(fresh||busy||balanceStarted!==null)forget("A munkaterület állapota változott. Kérj új mintát.");
  enable();
 }
 document.addEventListener("chatbot-status",e=>setAllowed(e.detail?.managedCostHoldReviewReady));
 document.addEventListener("chatbot-workspace-invalidated",()=>revoke(true));
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")forget("A nézet elrejtve; kérj új mintát.");else enable();});
 document.addEventListener("click",event=>{const tab=event.target?.closest?.("[role=tab], [id$=-tab]");if(!tab)return;if(!["bot-loyalty-tab","bot-points-tab"].includes(tab.id)&&(fresh||busy||balanceStarted!==null))forget("A munkaterület megváltozott; kérj új mintát.");Promise.resolve().then(enable);},true);
 const navigation=()=>{if(!visible()&&(fresh||busy||balanceStarted!==null))forget("A munkaterület megváltozott; kérj új mintát.");enable();};
 for(const event of ["hashchange","popstate","sanci-admin-subview"])window.addEventListener(event,navigation);
 window.addEventListener("pagehide",()=>{suspended=true;revoke();});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 async function api(action,body){
  const r=await fetch("/api/admin/chatbot/managed-cost-"+action,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(r.status===401||r.status===403){const e=Error("Nincs igazolt jogosultság vagy a sémakapu bezárult.");e.access=true;throw e;}
  const j=await r.json();if(!r.ok||j?.ok!==true||j.data?.scope!=="site-managed-virtual-cost-holds")throw Error(r.status===409?"Az állapot időközben változott.":"A szerver eredménye nem ellenőrizhető.");
  return j.data;
 }
 function fail(e,id){if(id!==epoch)return;if(e.access){revoke(true);return;}forget(e.message+" Kérj friss listát; nincs automatikus ismétlés.");}
 const dates=ms=>new Date(ms).toLocaleString("hu-HU",{timeZone:"Europe/Budapest"});
 function render(){
  list.replaceChildren();
  const rows=displayed();filterInfo.textContent=rows.length+" / "+holds.length+" foglalás a lekért mintából";
  for(const h of rows){
   const article=make("article",undefined,"bot-card");article.append(make("strong",states[h.state]+" · "+h.cost+" pont"),make("p","Parancs: "+h.commandId+" · néző "+h.userId),make("p","Módosítva: "+dates(h.updatedAtMs),"note"));
   if(h.decision)article.append(make("p",decisionLabels[h.decision],"note"));
   if(h.state==="review_required"){const b=make("button","Ellenőrzés");b.type="button";b.addEventListener("click",()=>{if(!canRead()||busy||invalidateIfStale()||!displayed().includes(h))return;selected=h;selection.textContent=h.commandId+" · néző "+h.userId+" · "+h.cost+" pont";decision.value="";reason.value="";enable();});article.append(b);}
   list.append(article);
  }
  if(!rows.length)list.append(make("p",holds.length?"Nincs találat a lekért mintában.":"Nincs tárolt pontfoglalás a lekért mintában.","note"));
 }
 function renderSummary(){
  summary.replaceChildren();for(const state of ["review_required","held","settled","released"]){const rows=holds.filter(h=>h.state===state),card=make("article",undefined,"bot-card");card.append(make("strong",states[state]+" · "+rows.length+" tétel"),make("p",rows.reduce((n,h)=>n+h.cost,0)+" virtuális pont a mintában"));summary.append(card);}
  summary.append(make("p","Minta: "+dates(sampleAt)+". Legfeljebb 100 tétel; nem teljes előzmény, nem teljes számlaegyenleg. Ellenőrzendő + foglalt: "+holds.filter(h=>h.state==="held"||h.state==="review_required").reduce((n,h)=>n+h.cost,0)+" pont ebben a mintában.","note"));
 }
 function validList(d){
  if(!exact(d,["scope","sampledAtMs","holds"])||!integer(d.sampledAtMs,0,8640000000000000)||!Array.isArray(d.holds)||d.holds.length>100||!d.holds.every(h=>validHold(h)&&h.updatedAtMs<=d.sampledAtMs)||new Set(d.holds.map(h=>h.receiptNonce)).size!==d.holds.length)return false;
  return d.holds.every((h,i)=>{if(!i)return true;const p=d.holds[i-1];return priority[p.state]<priority[h.state]||priority[p.state]===priority[h.state]&&(p.updatedAtMs>h.updatedAtMs||p.updatedAtMs===h.updatedAtMs&&p.receiptNonce<h.receiptNonce);});
 }
 function fillCommands(){for(const id of [...new Set(holds.map(h=>h.commandId))].sort()){const o=make("option",id);o.value="cmd:"+id;commandFacet.select.append(o);}}
 function filterChanged(){if(!canRead()||busy||invalidateIfStale())return;clearSelection();render();enable();}
 for(const f of [stateFacet,commandFacet,ageFacet])f.select.addEventListener("change",filterChanged);
 clearFilters.addEventListener("click",()=>{if(!canRead()||busy||invalidateIfStale())return;for(const f of [stateFacet,commandFacet,ageFacet])f.select.value="all";filterChanged();});
 refresh.addEventListener("click",async()=>{
  if(!canRead()||busy)return;forget("Foglalások lekérése…");busy=true;const id=epoch,start=requestStarted=Date.now();requestKind="holds";armExpiry();enable();
  try{const d=await api("holds",{});if(id!==epoch)return;if(!visible()||!isRecent(start)||!validList(d))throw Error("A foglalási lista nem ellenőrizhető vagy lejárt.");
   holds=d.holds;sampleAt=d.sampledAtMs;listStarted=start;fresh=true;fillCommands();renderSummary();render();status.textContent="Saját munkaterület: "+holds.length+" foglalás. A lista legfeljebb 100 tételt mutat.";
  }catch(e){fail(e,id);}finally{if(id===epoch){busy=false;requestStarted=null;requestKind=null;armExpiry();enable();}}
 });
 reset.addEventListener("click",()=>{if(canRead()&&!busy)forget("A nézet adatai törölve; a szerver nincs módosítva.");});
 account.addEventListener("input",()=>{balance.textContent="";balanceStarted=null;armExpiry();enable();});
 lookup.addEventListener("click",async()=>{
  if(!canRead()||busy||!viewer(account.value))return;if(fresh&&!sampleCurrent()){forget("A minta lejárt; kérj friss listát és egyenleget.");return;}
  const userId=account.value,id=epoch,start=requestStarted=Date.now();requestKind="availability";busy=true;balanceStarted=null;balance.textContent="Egyenleg lekérése…";armExpiry();enable();
  try{const d=await api("availability",{userId});if(id!==epoch)return;if(account.value!==userId){balance.textContent="A néző megváltozott; kérj új egyenleget.";return;}if(!visible()||!isRecent(start)||!exact(d,["scope","sampledAtMs","userId","balance","held","available"])||d.userId!==userId||!integer(d.sampledAtMs,0,8640000000000000)||!integer(d.balance,0,1000000)||!integer(d.held,0,d.balance)||d.available!==d.balance-d.held)throw Error("A foglalási egyenleg nem ellenőrizhető.");
   balanceStarted=start;balance.textContent="Külön számlaminta ("+dates(d.sampledAtMs)+"): Teljes egyenleg: "+d.balance+" · foglalt: "+d.held+" · elkölthető: "+d.available+" virtuális pont.";
  }catch(e){fail(e,id);}finally{if(id===epoch){busy=false;requestStarted=null;requestKind=null;armExpiry();enable();}}
 });
 decision.addEventListener("change",enable);reason.addEventListener("input",enable);
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(!canRead()||busy||!selected||invalidateIfStale()||selected?.state!=="review_required"||!displayed().includes(selected)||!Object.hasOwn(decisionLabels,decision.value)||!validReason())return;
  const h=selected,d=decision.value,msg=d==="confirmed_sent"?"Bizonyítottan elküldte a chatüzenetet? "+h.cost+" pont végleges levonása.":"Bizonyítottan nem küldte el a chatüzenetet? "+h.cost+" pont foglalásának feloldása (nem új pontjóváírás).";
  if(!window.confirm(msg))return;if(invalidateIfStale()||selected!==h||decision.value!==d||!validReason())return;
  const body={receiptNonce:h.receiptNonce,expectedUpdatedAtMs:h.updatedAtMs,decision:d,reason:reason.value,confirm:true},id=epoch;busy=true;requestStarted=Date.now();requestKind="review";armExpiry();enable();
  try{const r=await api("review",body);if(id!==epoch)return;if(!["resolved","duplicate"].includes(r.code)||!validHold(r.hold)||r.hold.receiptNonce!==h.receiptNonce||r.hold.userId!==h.userId||r.hold.commandId!==h.commandId||r.hold.cost!==h.cost||r.hold.state!==(d==="confirmed_sent"?"settled":"released")||r.hold.decision!==d||r.hold.updatedAtMs<h.updatedAtMs)throw Error("A lezárás eredménye nem igazolt.");
   forget("Lezárás igazolva: "+states[r.hold.state]+". Új döntés előtt kérj friss listát és egyenleget.");
  }catch(e){fail(e,id);}finally{if(id===epoch){busy=false;requestStarted=null;requestKind=null;armExpiry();enable();}}
 });
 enable();
})();
