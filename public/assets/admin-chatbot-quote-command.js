(()=>{"use strict";
const uid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
function mount(command,adapter){
 const box=document.createElement("details");box.className="creator-quote-library quote-command-binding";
 const build=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;},button=t=>{const b=build("button",t);b.type="button";return b;};
 const summary=build("summary","Idézetparancs"),description=build("p","Az engedélyezett bot a kijelölt, pontos idézetverziók közül véletlenszerűen választ. Egy módosított vagy archivált idézet leállítja a parancsot, amíg újra jóvá nem hagyod."),
 load=button("Idézetek betöltése"),status=build("p",""),list=build("div"),disclosure=build("label"),check=build("input"),preview=button("Piszkozat előnézete"),remove=button("Idézetkötés eltávolítása"),proof=build("div"),previewText=build("pre"),confirm=button("Kikapcsolt piszkozatba"),cancel=button("Mégse");
 status.setAttribute("role","status");check.type="checkbox";disclosure.append(check,document.createTextNode(" A kijelölt verziók szövege Twitch chatben megjelenhet."));proof.append(previewText,confirm,cancel);proof.hidden=true;preview.disabled=true;remove.hidden=!command.quoteBinding;
 box.append(summary,description,load,status,list,disclosure,preview,remove,proof);
 let rows=[],pending=null,expires=null,generation=0,busy=false;
 const clear=()=>{pending=null;clearTimeout(expires);proof.hidden=true;previewText.textContent="";};
 const selected=()=>Array.from(list.querySelectorAll("input:checked")).map(el=>rows[Number(el.dataset.index)]).filter(Boolean);
 const update=()=>{clear();preview.disabled=busy||!check.checked||selected().length<1||selected().length>20;};
 load.onclick=async()=>{if(busy)return;clear();busy=true;load.disabled=true;list.replaceChildren();check.checked=false;rows=[];update();const snapshot=adapter.current(),n=++generation;if(!snapshot){busy=false;load.disabled=false;return;}
 try{const response=await fetch("/api/admin/community/quotes",{credentials:"same-origin",cache:"no-store"}),result=await response.json();if(!response.ok||result.code!=="ok"||!Array.isArray(result.quotes)||result.quotes.length>100||!/^[a-f0-9]{64}$/u.test(result.context))throw Error();
 if(n!==generation||!box.isConnected||!box.open||adapter.current()!==snapshot)return;
 const active=result.quotes.filter(q=>q?.state==="active");if(!active.every(q=>uid.test(q.quoteId)&&Number.isSafeInteger(q.revision)&&q.revision>0&&q.revision<=2147483647&&typeof q.text==="string"&&[...q.text].length>=1&&[...q.text].length<=120)||new Set(active.map(q=>q.quoteId)).size!==active.length)throw Error();
 rows=active;for(const [i,q] of rows.entries()){const label=build("label"),input=build("input");input.type="checkbox";input.dataset.index=String(i);input.checked=!!command.quoteBinding?.quotes?.some(r=>r.quoteId===q.quoteId&&r.revision===q.revision);label.append(input,document.createTextNode(" "+q.text+" · v"+q.revision));list.append(label);input.onchange=update;}
 status.textContent=rows.length?"Válassz legfeljebb 20 idézetet.":"Nincs aktív idézet.";
 }catch{status.textContent="Az idézetgyűjtemény jelenleg nem elérhető.";}finally{busy=false;load.disabled=false;update();}};
 check.onchange=update;
 const stage=(binding,text)=>{clear();const snapshot=adapter.current();if(!snapshot)return;pending={snapshot,binding,until:Date.now()+60000};previewText.textContent=text;proof.hidden=false;expires=setTimeout(clear,60000);};
 preview.onclick=()=>{const r=selected();if(!check.checked||r.length<1||r.length>20)return;stage({quotes:r.map(q=>({quoteId:q.quoteId,revision:q.revision})),discloseToChat:true},"Engedélyezett pontos verziók (kikapcsolt piszkozat):\n"+r.map(q=>q.text+" · v"+q.revision).join("\n"));};
 remove.onclick=()=>stage(null,"Az idézetkötés eltávolítása a kikapcsolt piszkozatból.");
 cancel.onclick=clear;confirm.onclick=()=>{const p=pending;clear();if(!p||Date.now()>p.until||document.hidden||!box.isConnected||!box.open||adapter.current()!==p.snapshot)return;try{adapter.apply(p.snapshot,p.binding);}catch(e){status.textContent="A piszkozat megváltozott; kezdd újra.";}};
 box.addEventListener("toggle",()=>{if(!box.open){generation++;clear();rows=[];list.replaceChildren();check.checked=false;update();}});
 box.addEventListener("quote-context-invalid",()=>{generation++;clear();rows=[];list.replaceChildren();check.checked=false;update();});return box;
}
const invalidate=()=>document.querySelectorAll(".quote-command-binding").forEach(box=>box.dispatchEvent(new Event("quote-context-invalid")));
document.addEventListener("visibilitychange",()=>{if(document.hidden)invalidate();});window.addEventListener("pagehide",invalidate);
window.SanciQuoteCommandUI=Object.freeze({mount});
})();
