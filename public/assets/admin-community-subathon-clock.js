(()=>{"use strict";
const path="/api/admin/community/subathon-clock",anchor=document.querySelector('[data-visual-choice]')||document.getElementById("commands")||document.getElementById("tenant-command-list")||document.querySelector("main");if(!anchor)return;
const panel=document.createElement("section");panel.dataset.subathonClock="true";panel.className="creator-quote-library";
panel.innerHTML='<details><summary>Subathon · privát, kézi adásidő</summary><p>Kizárólag saját mérőóra. Az idő a szerveren rögzített, újratöltés után is folytatódik. A teljes kiosztható idő korlátos; nincs automatikus Twitch-esemény, fizetés, pont, chat vagy nyilvános overlay.</p><button type="button" data-load>Ellenőrzött saját óra figyelése</button> <button type="button" data-stop disabled>Figyelés leállítása</button><p role="status" data-status>Még nincs betöltve.</p><p><strong data-clock>—</strong> <span data-budget></span></p><label>Művelet <select data-action><option value="start">Új óra indítása</option><option value="pause">Szünet</option><option value="resume">Folytatás</option><option value="adjust">Kézi időkorrekció</option><option value="end">Lezárás</option></select></label><div data-start><label>Kezdő idő (perc) <input data-initial type="number" min="1" max="10080" step="1" value="60"></label><label>Teljes kiosztható idő (perc) <input data-cap type="number" min="1" max="10080" step="1" value="360"></label></div><div hidden data-adjust><label>Korrekció (másodperc, lehet negatív) <input data-delta type="number" min="-3600" max="3600" step="1" value="60"></label></div><button type="button" data-preview disabled>Művelet előnézete</button><div hidden data-proof><pre></pre><button type="button" data-confirm>Megerősített óraváltoztatás</button> <button type="button" data-cancel>Mégse</button></div><h4>Privát óra-előzmények</h4><button type="button" data-history-load disabled>Utolsó 20 saját művelet lekérése</button><p role="status" data-history-status>Még nincs betöltve.</p><ol data-history></ol></details>';
if(anchor.matches('[data-visual-choice]')||anchor.id==="commands"||anchor.id==="tenant-command-list")anchor.after(panel);else anchor.append(panel);
const $=s=>panel.querySelector(s),details=$("details"),load=$("[data-load]"),stop=$("[data-stop]"),status=$("[data-status]"),clock=$("[data-clock]"),budget=$("[data-budget]"),action=$("[data-action]"),initial=$("[data-initial]"),cap=$("[data-cap]"),delta=$("[data-delta]"),preview=$("[data-preview]"),proof=$("[data-proof]");
const hash=/^[a-f0-9]{64}$/u,int=(n,min,max)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
function valid(c){return c===null||exact(c,["version","state","remainingMs","capMs","allocatedMs","serverNowMs"])&&int(c.version,1,1000000)&&["running","paused","ended"].includes(c.state)&&int(c.capMs,60000,604800000)&&c.capMs%1000===0&&int(c.allocatedMs,60000,c.capMs)&&c.allocatedMs%1000===0&&int(c.remainingMs,0,c.allocatedMs)&&(c.state==="ended"?c.remainingMs===0:c.remainingMs>0)&&int(c.serverNowMs,0,Number.MAX_SAFE_INTEGER);}
let observing=false,busy=false,context=null,snapshot=null,receivedAt=0,pending=null,generation=0,pollTimer=0,tickTimer=0,proofTimer=0,historyEpoch=0,historyBusy=false;
const historyLoad=$("[data-history-load]"),historyStatus=$("[data-history-status]"),historyList=$("[data-history]");
function clearHistory(message="Még nincs betöltve."){historyEpoch++;historyBusy=false;historyList.replaceChildren();historyStatus.textContent=message;}
function clearProof(){pending=null;clearTimeout(proofTimer);proof.hidden=true;proof.querySelector("pre").textContent="";}
function localRemaining(){return snapshot?Math.max(0,snapshot.remainingMs-(snapshot.state==="running"?Math.max(0,performance.now()-receivedAt):0)):0;}
function state(){return snapshot&&localRemaining()>0?snapshot.state:"ended";}
function fmt(ms){const n=Math.max(0,Math.ceil(ms/1000));return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,"0")).join(":");}
function render(){
 clock.textContent=!observing?"—":snapshot?fmt(localRemaining())+" · "+({running:"fut",paused:"szünetel",ended:"befejezett"}[state()]):"Nincs saját óra";
 budget.textContent=observing&&snapshot?"Kiosztott idő: "+fmt(snapshot.allocatedMs)+" / "+fmt(snapshot.capMs):"";
}
function sync(){const current=state(),available=observing&&!!context&&!busy;
 load.disabled=busy;stop.disabled=!observing&&!busy;
 action.disabled=!available;for(const opt of action.options)opt.disabled=opt.value==="start"?current!=="ended":opt.value==="pause"?current!=="running":opt.value==="resume"?current!=="paused":current==="ended";
 if(action.selectedOptions[0]?.disabled){clearProof();action.value=current==="ended"?"start":current==="running"?"pause":"resume";}
 $("[data-start]").hidden=action.value!=="start";$("[data-adjust]").hidden=action.value!=="adjust";
 initial.disabled=cap.disabled=delta.disabled=preview.disabled=!available;historyLoad.disabled=!available||historyBusy;render();
}
function invalidate(message="A munkaterület vagy az engedély megváltozott; új ellenőrzés szükséges."){
 generation++;clearTimeout(pollTimer);clearInterval(tickTimer);clearProof();clearHistory("Az előzmények törölve a nézetből.");observing=false;busy=false;context=null;snapshot=null;receivedAt=0;status.textContent=message;sync();
}
async function request(method,body){const r=await fetch(path,{method,credentials:"same-origin",cache:"no-store",headers:method==="POST"?{"Content-Type":"application/json"}:{},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error();const d=await r.json();if(!exact(d,["code","context","clock"])||d.code!=="ok"||!hash.test(d.context)||!valid(d.clock))throw Error();return d;}
function schedule(){clearTimeout(pollTimer);if(observing&&!busy)pollTimer=setTimeout(()=>{if(pending){schedule();return;}void refresh(false);},10000);}
async function refresh(manual){
 if(busy||document.hidden||!details.open||!panel.isConnected)return;clearProof();clearTimeout(pollTimer);const g=++generation;busy=true;sync();
 try{const before=performance.now(),d=await request("GET");if(g!==generation)return;if(!manual&&d.context!==context)throw Error();
  if(!manual&&snapshot&&(d.clock===null||d.clock.version<snapshot.version||d.clock.serverNowMs<snapshot.serverNowMs))throw Error();
  if(d.context!==context||(d.clock?.version??0)!==(snapshot?.version??0))clearHistory("Az óra állapota megváltozott; kérd le újra az előzményeket.");context=d.context;snapshot=d.clock;receivedAt=before;observing=true;status.textContent="Ellenőrzött saját óra · automatikus, kizárólag helyi státuszfrissítés.";clearInterval(tickTimer);tickTimer=setInterval(()=>{if(observing&&performance.now()-receivedAt>20000){invalidate("A szerverállapot lejárt. Új ellenőrzés szükséges.");return;}sync();},1000);
 }catch{if(g===generation)invalidate("A saját óra nem ellenőrizhető; nincs automatikus módosítás.");}
 finally{if(g===generation){busy=false;sync();schedule();}}
}
load.onclick=()=>refresh(true);stop.onclick=()=>invalidate("A figyelés leállt. A szerveren rögzített óra állapota nem változott.");
for(const input of [initial,cap,delta])input.addEventListener("input",clearProof);action.addEventListener("change",()=>{clearProof();sync();});
preview.onclick=()=>{
 clearProof();if(!observing||busy||!context||performance.now()-receivedAt>15000)return;
 const expectedVersion=snapshot?.version??0,op={action:action.value,expectedVersion},s=state();let description="";
 if(op.action==="start"){const i=initial.valueAsNumber,c=cap.valueAsNumber;if(s!=="ended"||!int(i,1,10080)||!int(c,i,10080)){status.textContent="Érvénytelen kezdő idő vagy korlát.";return;}op.initialSeconds=i*60;op.capSeconds=c*60;description="Új saját óra: "+i+" perc, teljes korlát: "+c+" perc.";}
 else if(op.action==="adjust"){const d=delta.valueAsNumber;if(s==="ended"||!int(d,-3600,3600)||!d){status.textContent="Adj meg nem nulla, egész korrekciót (±3600 mp).";return;}op.deltaSeconds=d;description="Kézi korrekció: "+d+" mp; a kiosztható összidő korlátja megmarad.";}
 else if(op.action==="pause"&&s==="running")description="Saját óra szüneteltetése az aktuális szerveridőn.";
 else if(op.action==="resume"&&s==="paused")description="Saját óra folytatása a tárolt idővel.";
 else if(op.action==="end"&&s!=="ended")description="Saját óra befejezése, a hátralévő idő nullára áll.";
 else return;
 pending={body:{confirm:true,context,requestId:crypto.randomUUID(),...op},until:performance.now()+12000};proof.querySelector("pre").textContent=description+"\nEllenőrzött revízió: "+expectedVersion+". Sem Twitch-, sem pontművelet nem történik.";proof.hidden=false;proofTimer=setTimeout(clearProof,12000);
};
$("[data-cancel]").onclick=clearProof;
$("[data-confirm]").onclick=async()=>{
 const p=pending;clearProof();if(!p||busy||!observing||!context||document.hidden||!details.open||!panel.isConnected||performance.now()>p.until||p.body.context!==context||p.body.expectedVersion!==(snapshot?.version??0))return;
 const g=++generation;busy=true;clearTimeout(pollTimer);status.textContent="Az óraművelet ellenőrzése és mentése…";sync();
 try{const before=performance.now(),d=await request("POST",p.body);if(g!==generation)return;if(d.context!==context||!d.clock||d.clock.version!==p.body.expectedVersion+1)throw Error();clearHistory("Új művelet mentve; kérd le az előzményeket.");snapshot=d.clock;receivedAt=before;status.textContent="Saját óra mentve. Sem Twitch-, sem pont-, sem publikálási művelet nem történt.";}
 catch{if(g===generation)invalidate("A mentés eredménye nem igazolható. Ellenőrizd újra; nincs automatikus ismétlés.");}
 finally{if(g===generation){busy=false;sync();schedule();}}
};
const actionNames={start:"Indítás",pause:"Szünet",resume:"Folytatás",adjust:"Korrekció",end:"Lezárás"};
function historyRow(r,version,i){
 return exact(r,["version","action","state","remainingMs","allocatedMs","capMs","recordedAtMs","deltaSeconds"])&&r.version===version-i&&Object.hasOwn(actionNames,r.action)&&["running","paused","ended"].includes(r.state)&&int(r.capMs,60000,604800000)&&int(r.allocatedMs,60000,r.capMs)&&int(r.remainingMs,0,r.allocatedMs)&&int(r.recordedAtMs,0,Number.MAX_SAFE_INTEGER)&&(r.action==="adjust"?int(r.deltaSeconds,-3600,3600)&&r.deltaSeconds!==0:r.deltaSeconds===null);
}
historyLoad.onclick=async()=>{
 if(!observing||busy||historyBusy||!context||document.hidden||!details.open||!panel.isConnected)return;
 clearHistory("Ellenőrzött saját előzmények lekérése…");const h=historyEpoch,ctx=context,version=snapshot?.version??0;historyBusy=true;sync();
 try{const r=await fetch("/api/admin/community/subathon-clock-history",{credentials:"same-origin",cache:"no-store"});
  if(h!==historyEpoch)return;
  if(r.status===401||r.status===403){invalidate();return;}
  if(!r.ok)throw Error();const d=await r.json();if(h!==historyEpoch)return;
  if(!observing||context!==ctx||(snapshot?.version??0)!==version||!exact(d,["code","context","version","history"])||d.code!=="ok"||d.context!==ctx||d.version!==version||!Array.isArray(d.history)||d.history.length!==Math.min(version,20)||!d.history.every((row,i)=>historyRow(row,version,i)))throw Error();
  for(const row of d.history){const li=document.createElement("li");li.textContent="v"+row.version+" · "+actionNames[row.action]+(row.deltaSeconds===null?"":" "+(row.deltaSeconds>0?"+":"")+row.deltaSeconds+" mp")+" · "+fmt(row.remainingMs)+" · "+new Date(row.recordedAtMs).toLocaleString("hu-HU");historyList.append(li);}
  historyStatus.textContent=d.history.length+" ellenőrzött saját művelet.";
 }catch{if(h===historyEpoch)clearHistory("Az előzmények nem ellenőrizhetők. Csak kézi újralekérés lehetséges.");}
 finally{if(h===historyEpoch){historyBusy=false;sync();}else sync();}
};
details.addEventListener("toggle",()=>{if(!details.open)invalidate("A figyelés leállt; a tárolt óra változatlan.");});document.addEventListener("visibilitychange",()=>{if(document.hidden)invalidate();});document.addEventListener("chatbot-workspace-invalidated",()=>invalidate());window.addEventListener("pagehide",()=>invalidate());sync();
})();
