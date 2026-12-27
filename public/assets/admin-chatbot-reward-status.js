(()=>{"use strict";
function mount(command,adapter){
 const box=document.createElement("details");box.className="creator-quote-library reward-status-command";
 const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;},btn=t=>{const x=el("button",t);x.type="button";return x;};
 const summary=el("summary","Saját beváltásaim állapota"),description=el("p","A néző saját kérésére a bot a Twitch-chatben megjelenítheti saját utolsó legfeljebb 20 virtuális jutalombeváltásának összesített állapotát. A válasz mások számára is látható; nincs cím, indok, azonosító vagy más néző adata."),disclose=el("input"),dl=el("label"),preview=btn("Beváltásállapot előnézete"),remove=btn("Beváltásállapot-kötés eltávolítása"),proof=el("div"),text=el("pre"),confirm=btn("Piszkozat módosításának megerősítése"),cancel=btn("Mégse"),status=el("p");
 status.setAttribute("role","status");disclose.type="checkbox";dl.append(disclose,document.createTextNode(" Engedélyezem, hogy a néző saját, önként kért összesítését a Twitch-chatben válaszolja meg a bot."));proof.append(text,confirm,cancel);proof.hidden=true;preview.disabled=true;remove.disabled=!command.rewardStatusDisclosure;
 box.append(summary,description,dl,preview,remove,status,proof);
 let pending=null,timer=0;
 const clear=()=>{clearTimeout(timer);pending=null;proof.hidden=true;text.textContent="";};
 const sync=()=>{clear();preview.disabled=!disclose.checked;};
 disclose.onchange=sync;
 const stage=(binding,desc)=>{clear();const snapshot=adapter.current();if(!snapshot)return;pending={snapshot,binding,until:Date.now()+60000};text.textContent=desc;proof.hidden=false;timer=setTimeout(clear,60000);};
 preview.onclick=()=>{if(!disclose.checked)return;stage(true,"Kikapcsolt piszkozat: {{reward.status}}\nSaját utolsó 2 beváltásod: 1 függőben · 0 ellenőrzés alatt · 1 teljesítve · 0 visszatérítve. (Minta)\nIngyenes válasz, legalább 5 mp közös és 15 mp egyéni várakozás; nincs passzív pontszerzés a parancsért. Nem ment, nem aktivál, nem küld üzenetet.");};
 remove.onclick=()=>stage(null,"A saját beváltásállapot-kötés eltávolítása a kikapcsolt piszkozatból.");
 cancel.onclick=clear;confirm.onclick=()=>{const p=pending;clear();if(!p||Date.now()>p.until||document.hidden||!box.isConnected||!box.open||adapter.current()!==p.snapshot)return;try{adapter.apply(p.snapshot,p.binding);}catch{status.textContent="A parancs változott; nyisd meg újra.";}};
 box.addEventListener("toggle",()=>{if(!box.open){clear();disclose.checked=false;sync();}});document.addEventListener("visibilitychange",()=>{if(document.hidden)clear();});return box;
}
window.SanciRewardStatusUI=Object.freeze({mount});
})();
