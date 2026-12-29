(()=>{"use strict";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const num=v=>Number.isSafeInteger(v)&&v>0;
const stages=["gate_off","dependencies_unready","schema_ready"];
function review(v,now=Date.now()){
 if(!exact(v,["source","liveProviderCheck","sampledAtMs","stage","releaseKnown","storedActivation"])||v.source!=="stored_managed_reward_status"||v.liveProviderCheck!==false||!num(v.sampledAtMs)||v.sampledAtMs>now+5000||now-v.sampledAtMs>60000||!stages.includes(v.stage)||typeof v.releaseKnown!=="boolean")return null;
 const r=v.storedActivation;if(r===null)return v;if(!v.releaseKnown||!exact(r,["activationVersion","draftRevision","paused","viewerRewards","loyalty","boundCommandIds","binding"])||!num(r.activationVersion)||!num(r.draftRevision)||![r.paused,r.viewerRewards,r.loyalty].every(x=>typeof x==="boolean")||!Array.isArray(r.boundCommandIds)||r.boundCommandIds.length>200||new Set(r.boundCommandIds).size!==r.boundCommandIds.length||!r.boundCommandIds.every(x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x))||!["matched","unverified"].includes(r.binding)||r.binding==="matched"&&(v.stage!=="schema_ready"||r.paused))return null;
 return v;
}
const subscriptions=new Set();let suspended=false;
 function broadcast(kind){for(const item of subscriptions){if(!item.box.isConnected){subscriptions.delete(item);continue;}item.receive(kind);}}
 document.addEventListener("visibilitychange",()=>{if(document.hidden)broadcast("hidden");});
 document.addEventListener("chatbot-workspace-invalidated",()=>{suspended=true;broadcast("revoked");});
 document.addEventListener("chatbot-status",()=>{suspended=false;broadcast("status");});
 window.addEventListener("hashchange",()=>broadcast("hidden"));window.addEventListener("pagehide",()=>{suspended=true;broadcast("revoked");});
 function mount(command,adapter){
 const box=document.createElement("details");box.className="creator-quote-library reward-status-command";
 const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;},btn=t=>{const x=el("button",t);x.type="button";return x;};
 const summary=el("summary","Saját beváltásaim állapota"),description=el("p","A néző saját kérésére a bot a Twitch-chatben megjelenítheti saját utolsó legfeljebb 20 virtuális jutalombeváltásának összesített állapotát. A válasz mások számára is látható; nincs cím, indok, azonosító vagy más néző adata."),readiness=el("p"),disclose=el("input"),dl=el("label"),preview=btn("Beváltásállapot előnézete"),remove=btn("Beváltásállapot-kötés eltávolítása"),proof=el("div"),text=el("pre"),confirm=btn("Piszkozat módosításának megerősítése"),cancel=btn("Mégse"),status=el("p");
 status.setAttribute("role","status");readiness.setAttribute("role","status");readiness.dataset.rewardStatusReadiness="";disclose.type="checkbox";dl.append(disclose,document.createTextNode(" Engedélyezem, hogy a néző saját, önként kért összesítését a Twitch-chatben válaszolja meg a bot."));proof.append(text,confirm,cancel);proof.hidden=true;preview.disabled=true;remove.disabled=!command.rewardStatusDisclosure;
 box.append(summary,description,readiness,dl,preview,remove,status,proof);
 let pending=null,timer=0,readTimer=0,revoked=suspended,reviewCleared=false;
 const clear=()=>{clearTimeout(timer);pending=null;proof.hidden=true;text.textContent="";};
 const sync=()=>{clear();preview.disabled=revoked||!disclose.checked;remove.disabled=revoked||!command.rewardStatusDisclosure;};
 const display=()=>{clearTimeout(readTimer);const v=!revoked&&!reviewCleared&&review(adapter.review?.());readiness.textContent="Saját tárolt készenlét: ";if(!v){readiness.textContent+="nem ellenőrizhető vagy lejárt. Frissítsd a munkaterületet.";return;}const r=v.storedActivation;readiness.textContent+=v.stage==="gate_off"?"Külön futtatási kapu zárva.":v.stage==="dependencies_unready"?"Séma vagy futtatási feltétel nem igazolt.":"Séma és futtatási feltételek ellenőrizve.";readiness.textContent+=" "+(!v.releaseKnown?"Aktív kiadás nem ellenőrizhető.":!r?"Nincs tárolt kiadás.":("Tárolt kiadás v"+r.activationVersion+" / piszkozat "+r.draftRevision+" · "+(r.paused?"szünetel":"nincs szüneteltetve")+" · pontszerzés "+(r.loyalty?"be":"ki")+" · nézői jutalom "+(r.viewerRewards?"be":"ki")+" · "+(r.boundCommandIds.includes(command.id)?"e parancs rögzítve":"e parancs nincs aktívként rögzítve")+" · "+(r.binding==="matched"?"tárolt bot-kötés egyezik":"bot-kötés nem igazolt")+"."));readiness.textContent+=" Ez nem élő Twitch-ellenőrzés és nem bizonyít megjelenítést.";readTimer=setTimeout(()=>{if(box.isConnected)display();},Math.max(1,60001-(Date.now()-v.sampledAtMs)));};
 disclose.onchange=sync;
 const stage=(binding,desc)=>{clear();const snapshot=!revoked&&adapter.current();if(!snapshot||document.hidden||!box.open)return;pending={snapshot,binding,until:Date.now()+60000};text.textContent=desc;proof.hidden=false;timer=setTimeout(clear,60000);};
 preview.onclick=()=>{if(!disclose.checked||revoked)return;stage(true,"Kikapcsolt piszkozat: {{reward.status}}\nSaját utolsó 2 beváltásod: 1 függőben · 0 ellenőrzés alatt · 1 teljesítve · 0 visszatérítve. (Minta)\nKizárólag helyi szintetikus minta, nem valódi nézői adat. Ingyenes válasz, legalább 5 mp közös és 15 mp egyéni várakozás; nincs passzív pontszerzés a parancsért. Nem ment, nem aktivál, nem küld üzenetet.");};
 remove.onclick=()=>stage(null,"A saját beváltásállapot-kötés eltávolítása a kikapcsolt piszkozatból.");
 cancel.onclick=clear;confirm.onclick=()=>{const p=pending;clear();if(revoked||!p||Date.now()>p.until||document.hidden||!box.isConnected||!box.open||adapter.current()!==p.snapshot)return;try{adapter.apply(p.snapshot,p.binding);}catch{status.textContent="A parancs változott; nyisd meg újra.";}};
 const reset=()=>{clear();disclose.checked=false;sync();};
 box.addEventListener("toggle",()=>{if(!box.open)reset();else display();});subscriptions.add({box,receive(kind){if(kind==="revoked")revoked=true;if(kind==="status"){reviewCleared=false;revoked=suspended;}else reviewCleared=true;reset();display();}});sync();display();return box;
}
window.SanciRewardStatusUI=Object.freeze({mount,review});
})();
