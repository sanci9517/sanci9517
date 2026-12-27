(()=>{"use strict";
function mount(command,adapter){
 const box=document.createElement("details");box.className="creator-quote-library point-drop-status-command";
 const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;},btn=t=>{const x=el("button",t);x.type="button";return x;};
 const summary=el("summary","Ponteső állapotparancs"),description=el("p","A központi bot csak az éppen aktív ponteső összesített parancsát, pontmennyiségét, igényléseit és hátralévő idejét írhatja a Twitch-chatbe. Nincs cím vagy nézői adat."),disclose=el("input"),moderators=el("input"),dl=el("label"),ml=el("label"),preview=btn("Állapotparancs előnézete"),remove=btn("Állapotkötés eltávolítása"),proof=el("div"),text=el("pre"),confirm=btn("Piszkozat módosításának megerősítése"),cancel=btn("Mégse"),status=el("p");
 status.setAttribute("role","status");disclose.type=moderators.type="checkbox";moderators.checked=command.pointDropStatusDisclosure===true&&command.roles?.anyOf?.includes("moderator");dl.append(disclose,document.createTextNode(" Engedélyezem az összesített pontesőállapot Twitch-chatben történő megjelenítését."));ml.append(moderators,document.createTextNode(" A tulajdonos mellett hitelesített saját csatorna moderátorai is kérhetik."));proof.append(text,confirm,cancel);proof.hidden=true;preview.disabled=true;remove.disabled=!command.pointDropStatusDisclosure;
 box.append(summary,description,dl,ml,preview,remove,status,proof);
 let pending=null,timer=0;
 const clear=()=>{clearTimeout(timer);pending=null;proof.hidden=true;text.textContent="";};
 const sync=()=>{clear();preview.disabled=!disclose.checked;};
 disclose.onchange=moderators.onchange=sync;
 const stage=(binding,desc)=>{clear();const snapshot=adapter.current();if(!snapshot)return;pending={snapshot,binding,until:Date.now()+60000};text.textContent=desc;proof.hidden=false;timer=setTimeout(clear,60000);};
 preview.onclick=()=>{if(!disclose.checked)return;stage({moderators:moderators.checked},"Kikapcsolt piszkozat: {{pointdrop.status}}\n"+(moderators.checked?"Tulajdonos és hitelesített moderátorok":"Csak tulajdonos")+"\nIngyenes válasz, legalább 5 mp közös és 15 mp egyéni várakozás. Nem ment, nem aktivál, nem küld üzenetet.");};
 remove.onclick=()=>stage(null,"A pontesőállapot-kötés eltávolítása a kikapcsolt piszkozatból.");
 cancel.onclick=clear;confirm.onclick=()=>{const p=pending;clear();if(!p||Date.now()>p.until||document.hidden||!box.isConnected||!box.open||adapter.current()!==p.snapshot)return;try{adapter.apply(p.snapshot,p.binding);}catch{status.textContent="A parancs változott; nyisd meg újra.";}};
 box.addEventListener("toggle",()=>{if(!box.open){clear();disclose.checked=false;sync();}});document.addEventListener("visibilitychange",()=>{if(document.hidden)clear();});return box;
}
window.SanciPointDropStatusUI=Object.freeze({mount});
})();
