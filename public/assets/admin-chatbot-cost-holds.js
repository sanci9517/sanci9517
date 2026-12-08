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
 const validHold=h=>h&&nonce(h.receiptNonce)&&viewer(h.userId)&&typeof h.commandId==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(h.commandId)&&integer(h.cost,1,1000000)&&Object.hasOwn(states,h.state)&&integer(h.createdAtMs)&&integer(h.updatedAtMs,h.createdAtMs)&&(h.decision===undefined||Object.hasOwn(decisionLabels,h.decision));
 root.classList.add("tenant-edit-form");
 const heading=make("h3","Közös bot pontfoglalásainak ellenőrzése");
 const info=make("p","A foglalt virtuális pont nem elkölthető. Bizonytalan chatküldés után csak bizonyított eredménnyel zárj le: igazolt küldéskor levonás, igazolt sikertelen küldéskor feloldás. Ha az eredmény nem bizonyítható, hagyd ellenőrzendő állapotban. Nincs újraküldés, és ez nem Twitch Channel Points.","note");
 const status=el("p","managed-cost-status","A szerver elérhetőségének ellenőrzése…");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const refresh=button("managed-cost-refresh","Foglalások lekérése (legfeljebb 100)");
 const reset=button("managed-cost-clear","Adatok törlése a nézetből");
 const actions=make("div",undefined,"bot-actions");actions.append(refresh,reset);
 const list=el("div","managed-cost-list",undefined,"bot-cards");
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
 root.append(heading,info,status,actions,label("Pontos Twitch-felhasználóazonosító",account.id),account,accountActions,balance,list,form);
 let allowed=false,suspended=false,busy=false,fresh=false,epoch=0,holds=[],selected=null;
 const validReason=()=>typeof reason.value==="string"&&reason.value.trim().length>0&&reason.value.length<=320&&[...reason.value.normalize("NFC").trim()].length<=160&&!/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(reason.value);
 function enable(){
  refresh.disabled=!allowed||busy;reset.disabled=!allowed||busy;account.disabled=!allowed||busy;lookup.disabled=!allowed||busy||!viewer(account.value);
  const editable=allowed&&fresh&&!busy&&selected?.state==="review_required"&&holds.includes(selected);
  form.hidden=!selected;decision.disabled=reason.disabled=!editable;
  review.disabled=!editable||!Object.hasOwn(decisionLabels,decision.value)||!validReason();
  for(const b of list.querySelectorAll("button"))b.disabled=!allowed||busy||!fresh;
 }
 function clearSelection(){selected=null;selection.textContent="";decision.value="";reason.value="";form.hidden=true;}
 function forget(message){epoch++;busy=false;fresh=false;holds=[];clearSelection();list.replaceChildren();balance.textContent="";account.value="";status.textContent=message;enable();}
 function revoke(){allowed=false;forget("A foglalási ellenőrzés nem elérhető vagy nincs igazolt jogosultság.");}
 function setAllowed(v){
  if(suspended)return;if(v!==true){revoke();return;}
  if(!allowed){allowed=true;forget("Frissítsd a foglalásokat. Csak igazolt eredménnyel zárható le az ellenőrzendő tétel.");}
  enable();
 }
 document.addEventListener("chatbot-status",e=>setAllowed(e.detail?.managedCostHoldReviewReady));
 document.addEventListener("chatbot-workspace-invalidated",revoke);
 window.addEventListener("pagehide",()=>{suspended=true;revoke();});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 async function api(action,body){
  const r=await fetch("/api/admin/chatbot/managed-cost-"+action,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(r.status===401||r.status===403){const e=Error("Nincs igazolt jogosultság vagy a sémakapu bezárult.");e.access=true;throw e;}
  const j=await r.json();if(!r.ok||j?.ok!==true||j.data?.scope!=="site-managed-virtual-cost-holds")throw Error(r.status===409?"Az állapot időközben változott.":"A szerver eredménye nem ellenőrizhető.");
  return j.data;
 }
 function fail(e,id){if(id!==epoch)return;if(e.access){revoke();return;}forget(e.message+" Kérj friss listát; nincs automatikus ismétlés.");}
 const dates=ms=>new Date(ms).toLocaleString("hu-HU",{timeZone:"Europe/Budapest"});
 function render(){
  list.replaceChildren();
  for(const h of holds){
   const article=make("article",undefined,"bot-card");article.append(make("strong",states[h.state]+" · "+h.cost+" pont"),make("p","Parancs: "+h.commandId+" · néző "+h.userId),make("p","Módosítva: "+dates(h.updatedAtMs),"note"));
   if(h.decision)article.append(make("p",decisionLabels[h.decision],"note"));
   if(h.state==="review_required"){const b=make("button","Ellenőrzés");b.type="button";b.addEventListener("click",()=>{if(!allowed||!fresh||busy||!holds.includes(h))return;selected=h;selection.textContent=h.commandId+" · néző "+h.userId+" · "+h.cost+" pont";decision.value="";reason.value="";enable();});article.append(b);}
   list.append(article);
  }
  if(!holds.length)list.append(make("p","Nincs tárolt pontfoglalás.","note"));
 }
 refresh.addEventListener("click",async()=>{
  if(!allowed||busy)return;busy=true;fresh=false;holds=[];list.replaceChildren();clearSelection();balance.textContent="";status.textContent="Foglalások lekérése…";const id=epoch;enable();
  try{const d=await api("holds",{});if(id!==epoch)return;if(!Array.isArray(d.holds)||d.holds.length>100||!d.holds.every(validHold)||new Set(d.holds.map(h=>h.receiptNonce)).size!==d.holds.length)throw Error("A foglalási lista nem ellenőrizhető.");
   holds=d.holds;fresh=true;render();status.textContent="Saját munkaterület: "+holds.length+" foglalás. A lista legfeljebb 100 tételt mutat.";
  }catch(e){fail(e,id);}finally{if(id===epoch){busy=false;enable();}}
 });
 reset.addEventListener("click",()=>{if(allowed&&!busy)forget("A nézet adatai törölve; a szerver nincs módosítva.");});
 account.addEventListener("input",()=>{balance.textContent="";enable();});
 lookup.addEventListener("click",async()=>{
  if(!allowed||busy||!viewer(account.value))return;const userId=account.value,id=epoch;busy=true;balance.textContent="Egyenleg lekérése…";enable();
  try{const d=await api("availability",{userId});if(id!==epoch||account.value!==userId)return;if(!integer(d.balance,0,1000000)||!integer(d.held,0,d.balance)||d.available!==d.balance-d.held)throw Error("A foglalási egyenleg nem ellenőrizhető.");
   balance.textContent="Teljes egyenleg: "+d.balance+" · foglalt: "+d.held+" · elkölthető: "+d.available+" virtuális pont.";
  }catch(e){fail(e,id);}finally{if(id===epoch){busy=false;enable();}}
 });
 decision.addEventListener("change",enable);reason.addEventListener("input",enable);
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(!allowed||!fresh||busy||selected?.state!=="review_required"||!holds.includes(selected)||!Object.hasOwn(decisionLabels,decision.value)||!validReason())return;
  const h=selected,d=decision.value,msg=d==="confirmed_sent"?"Bizonyítottan elküldte a chatüzenetet? "+h.cost+" pont végleges levonása.":"Bizonyítottan nem küldte el a chatüzenetet? "+h.cost+" pont foglalásának feloldása (nem új pontjóváírás).";
  if(!window.confirm(msg))return;
  const body={receiptNonce:h.receiptNonce,expectedUpdatedAtMs:h.updatedAtMs,decision:d,reason:reason.value,confirm:true},id=epoch;busy=true;enable();
  try{const r=await api("review",body);if(id!==epoch)return;if(!["resolved","duplicate"].includes(r.code)||!validHold(r.hold)||r.hold.receiptNonce!==h.receiptNonce||r.hold.userId!==h.userId||r.hold.commandId!==h.commandId||r.hold.cost!==h.cost||r.hold.state!==(d==="confirmed_sent"?"settled":"released")||r.hold.decision!==d||r.hold.updatedAtMs<h.updatedAtMs)throw Error("A lezárás eredménye nem igazolt.");
   forget("Lezárás igazolva: "+states[r.hold.state]+". Új döntés előtt kérj friss listát és egyenleget.");
  }catch(e){fail(e,id);}finally{if(id===epoch){busy=false;enable();}}
 });
 enable();
})();
