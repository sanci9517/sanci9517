"use strict";
const $=id=>document.getElementById(id);
let revision=0,loaded=false,state,savedModeration=false;
const empty=()=>({prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}});
function notice(text){$("status").textContent=text;}
function getDraft(){return JSON.parse($("draft").value);}
function setDraft(d){$("draft").value=JSON.stringify(d,null,2);renderCommands();$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}
function renderCommands(){
 const list=$("commands");list.replaceChildren();let d;try{d=getDraft();if(!Array.isArray(d.commands))return;}catch{return;}
 d.commands.forEach((c,i)=>{
  const row=document.createElement("div");row.className="command-card";row.dataset.search=[c.trigger,c.template,...(Array.isArray(c.aliases)?c.aliases:[])].join(" ").toLocaleLowerCase("hu");
  function input(label,key,value){const l=document.createElement("label"),el=document.createElement("input");l.textContent=label;el.value=value??"";el.addEventListener("change",()=>{try{const current=getDraft();if(!current.commands[i])return;current.commands[i][key]=el.value;row.dataset.search=[current.commands[i].trigger,current.commands[i].template,...(current.commands[i].aliases||[])].join(" ").toLocaleLowerCase("hu");$("draft").value=JSON.stringify(current,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}catch{notice("Érvénytelen JSON.");}});l.append(el);row.append(l);}
  input("Parancs","trigger",c.trigger);input("Válasz","template",c.template);
  const extras=document.createElement("details");extras.className="command-extras";const summary=document.createElement("summary");summary.textContent="Feltételek, aliasok és korlátozások";extras.append(summary);
  const fields=document.createElement("div");fields.className="bot-fields";extras.append(fields);
  const update=(key,value)=>{try{const current=getDraft();if(!current.commands[i]||current.commands[i].id!==c.id)return;current.commands[i][key]=value;row.dataset.search=[current.commands[i].trigger,current.commands[i].template,...(current.commands[i].aliases||[])].join(" ").toLocaleLowerCase("hu");$("draft").value=JSON.stringify(current,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}catch{notice("Érvénytelen JSON.");}};
  const field=(label,key,value,kind,options=[])=>{const l=document.createElement("label"),el=document.createElement(kind==="select"?"select":"input");l.textContent=label;if(kind==="select"){for(const [v,t] of options){const o=document.createElement("option");o.value=v;o.textContent=t;el.append(o);}}else el.type=kind;if(kind==="checkbox"){l.className="bot-check";el.checked=value;}else el.value=value??"";if(kind==="number"){el.min=0;el.step=1;}el.onchange=()=>update(key,kind==="checkbox"?el.checked:kind==="number"?Number(el.value):key==="aliases"?el.value.split(",").map(x=>x.trim()).filter(Boolean):el.value);l.append(el);fields.append(l);};
  field("Engedélyezett","enabled",c.enabled!==false,"checkbox");field("Aliasok (vesszővel)","aliases",(c.aliases||[]).join(", "),"text");
  field("Elérhetőség","availability",c.availability||"always","select",[["always","Mindig"],["live","Élő adásban"],["offline","Offline"]]);
  field("Globális cooldown (mp)","globalCooldownSeconds",c.globalCooldownSeconds||0,"number");field("Nézőnkénti cooldown (mp)","userCooldownSeconds",c.userCooldownSeconds||0,"number");field("SANCI pontköltség","pointsCost",c.pointsCost||0,"number");
  field("Válasz módja","replyMode",c.replyMode||"chat","select",[["chat","Chat"],["reply","Válasz az üzenetre"],["none","Nincs válasz"]]);
  const roleLabel=document.createElement("label");roleLabel.textContent="Legalább egy szerepkör (opcionális)";const roleInput=document.createElement("input");roleInput.value=(c.roles?.anyOf||[]).join(", ");roleInput.placeholder="moderator, subscriber, vip";roleInput.onchange=()=>update("roles",{anyOf:roleInput.value.split(",").map(v=>v.trim()).filter(Boolean),allOf:c.roles?.allOf||[],noneOf:c.roles?.noneOf||[],ownerBypass:c.roles?.ownerBypass||false});roleLabel.append(roleInput);fields.append(roleLabel);
  const copy=document.createElement("button");copy.type="button";copy.textContent="Duplikálás piszkozatba";copy.onclick=()=>{try{const d=getDraft(),source=d.commands.find(x=>x.id===c.id);if(!source)return;const next=structuredClone(source);next.id=crypto.randomUUID();next.trigger="copy"+crypto.randomUUID().slice(0,8);next.aliases=[];next.enabled=false;d.commands.push(next);setDraft(d);}catch{notice("Érvénytelen JSON.");}};extras.append(copy);row.append(extras);

  const remove=document.createElement("button");remove.textContent="Törlés";remove.className="remove";remove.addEventListener("click",()=>{try{const current=getDraft();current.commands.splice(i,1);setDraft(current);}catch{notice("Érvénytelen JSON.");}});row.append(remove);list.append(row);
 });
 filterCommandCards();
}
function filterCommandCards(){const search=$("command-search");if(!search)return;const q=search.value.trim().toLocaleLowerCase("hu");for(const c of $("commands").children)c.hidden=!!q&&!c.dataset.search?.includes(q);}
async function api(action,body){const r=await fetch("/api/admin/chatbot/"+action,{credentials:"same-origin",cache:"no-store",...(body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});let j;try{j=await r.json();}catch{throw Error("A szerver válasza nem olvasható.");}if(!r.ok||!j.ok)throw Error(j.error?.message||JSON.stringify(j.errors||j));return j.data;}
async function load(){try{state=await api("status");revision=state.draftRevision;setDraft(state.draft);loaded=true;savedModeration=state.draft?.moderation?.mode==="enforce"&&state.draft.moderation.rules.some(r=>r.enabled);notice("Piszkozat: "+revision+" · Aktív: "+(state.activeRevision??"nincs")+" · "+(state.paused?"szünetel":"aktív"));$("connection").textContent="Csatorna: "+(state.broadcaster?.login??"nincs")+" · Bot: "+(state.bot?.bot_login??"nincs")+" · EventSub: "+(state.subscription?.status??"nincs");["save","simulate","export","pause"].forEach(x=>$(x).disabled=false);const canConnect=Boolean(state.broadcaster&&state.broadcaster.status!=="revoked"&&state.connectionAvailable&&!state.subscription&&(!state.bot||["revoked","reauthorization_required"].includes(state.bot.status)));$("connect").disabled=!canConnect;$("connectModeration").disabled=!canConnect;$("subscribe").disabled=state.bot?.status!=="connected"||!state.connectionAvailable||Boolean(state.subscription);$("activate").disabled=!state.activationAvailable;$("disconnect").disabled=!state.bot;$("overlayStatus").textContent=state.overlay?.enabled&&state.overlay.expires_at_ms>Date.now()?"Aktív · lejár: "+new Date(state.overlay.expires_at_ms).toLocaleString("hu-HU"):"Nem aktív";$("overlayCreate").disabled=false;$("overlayRevoke").disabled=!state.overlay?.enabled;$("overlayTest").disabled=!state.overlay?.enabled;$("metrics").textContent=JSON.stringify(state.metrics??[],null,2);$("timerStates").textContent=JSON.stringify(state.timerStates??[],null,2);$("pointsRead").disabled=false;$("pointsAdjust").disabled=false;$("pointsRank").disabled=false;$("redirect").textContent="Twitch OAuth redirect URI: "+state.oauthRedirect+". A botfiók legyen moderátor a csatornán, vagy rendelkezzen channel:bot engedéllyel.";document.dispatchEvent(new CustomEvent("chatbot-status",{detail:state}));}catch(e){notice(e.message);}}
async function run(action,body,after){try{const data=await api(action,body);if(after)after(data);else notice("Sikeres művelet.");}catch(e){notice(e.message);}}
$("draft").addEventListener("change",renderCommands);$("reload").onclick=()=>load();
$("add").onclick=()=>{try{const d=loaded?getDraft():empty();d.commands.push({id:crypto.randomUUID(),trigger:"hello"+(d.commands.length+1),template:"Szia, {{user.display_name}}!",enabled:true,globalCooldownSeconds:10,userCooldownSeconds:30});setDraft(d);}catch{notice("Érvénytelen JSON.");}};
$("save").onclick=()=>{try{run("save",{revision,draft:getDraft()},d=>{revision=d.revision;setDraft(d.draft);savedModeration=d.draft?.moderation?.mode==="enforce"&&d.draft.moderation.rules.some(r=>r.enabled);if(state?.connectionAvailable&&state.inboxConfigured===true&&state.bot?.status==="connected"&&state.subscription?.status==="enabled")$("activate").disabled=false;notice("Piszkozat mentve: "+revision);});}catch{notice("Érvénytelen JSON.");}};
let simRequest=0;
$("simulate").onclick=()=>{try{const request=++simRequest,raw=getDraft(),snapshot=$("draft").value;run("simulate",{revision,draft:raw,text:$("message").value,badges:$("role").value?[$("role").value]:[],liveStatus:$("live").value},r=>{if(request!==simRequest)return;$("result").textContent=JSON.stringify(r,null,2);$("result").dispatchEvent(new CustomEvent("chatbot-simulation-complete",{detail:{snapshot,result:r}}));notice("Szimuláció kész. Nem küldtünk Twitch-üzenetet.");});}catch{notice("Érvénytelen JSON.");}};
$("pause").onclick=()=>run("pause",{},()=>load());
$("connect").onclick=()=>run("connect",{},r=>{location.assign(r.authorizationUrl);});
$("connectModeration").onclick=()=>{if(confirm("Külön Twitch-botfiók: figyelmeztetés, üzenettörlés és timeout jogosultságot kérsz. Ez nem aktivál moderációt. Folytatod?"))run("connect-moderation",{confirm:true},r=>location.assign(r.authorizationUrl));};
$("disconnect").onclick=()=>{if(confirm("A botot leállítod, az EventSub kapcsolatot törlöd és visszavonod a külön botfiók OAuth engedélyét?"))run("disconnect",{confirm:true},()=>load());};
$("subscribe").onclick=()=>run("subscribe",{},()=>load());
$("activate").onclick=()=>{if(confirm("A mentett parancsok és automatizációk éles üzeneteket küldhetnek a külön botfiókkal. Aktiválod?")){if(savedModeration&&!confirm("Külön megerősítés: az engedélyezett moderációs szabályok valódi Twitch-figyelmeztetést, törlést és timeoutot okozhatnak. Aktiválod ezeket is?"))return;run("activate",{revision,confirm:true,confirmModeration:savedModeration},()=>load());}};
$("export").onclick=()=>{try{const u=URL.createObjectURL(new Blob([JSON.stringify(getDraft(),null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="sanci-chatbot-config.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch{notice("Érvénytelen JSON.");}};
$("import").onchange=async e=>{try{const file=e.target.files[0];if(!file||file.size>65536)throw Error("A fájl túl nagy.");const d=JSON.parse(await file.text());setDraft(d);notice("Importálva a szerkesztőbe. Ellenőrizd szimulációval, majd mentsd.");}catch(e){notice(e.message);}};
$("overlayCreate").onclick=()=>{if(confirm("Az új URL érvényteleníti a korábbit. Létrehozod?"))run("overlay-create",{confirm:true},r=>{$("overlayUrl").value=r.url;$("overlayCopy").disabled=false;load();});};
$("overlayRevoke").onclick=()=>{if(confirm("Visszavonod az OBS URL-t?"))run("overlay-revoke",{confirm:true},()=>{$("overlayUrl").value="";$("overlayCopy").disabled=true;load();});};
$("overlayTest").onclick=()=>run("overlay-test",{},()=>notice("Tesztjelzés létrejött."));
$("overlayCopy").onclick=()=>navigator.clipboard.writeText($("overlayUrl").value).then(()=>notice("OBS URL másolva.")).catch(()=>notice("Másold ki a mezőből."));
$("pointsRead").onclick=()=>run("points-read",{userId:$("pointsUser").value},r=>{$("pointsResult").textContent=JSON.stringify(r,null,2);});
$("pointsRank").onclick=()=>run("points-leaderboard",{},r=>{$("pointsResult").textContent=JSON.stringify(r,null,2);});
$("pointsAdjust").onclick=()=>{const delta=Number($("pointsDelta").value);if(confirm("Módosítod a saját SANCI pontok egyenlegét (nem Twitch csatornapont)?"))run("points-adjust",{userId:$("pointsUser").value,delta,reason:$("pointsReason").value,sourceId:crypto.randomUUID(),confirm:true},r=>{$("pointsResult").textContent=JSON.stringify(r,null,2);});};
load();

/* Workspace navigation is local-only; changing views never sends a provider request. */
(function initStreamWorkspace(){
 const main=$("main"),old=main.querySelector(".bot-section-nav");if(!old)return;
 const direct=[...main.querySelectorAll(":scope > .bot-panel")];
 const by=id=>$(id)?.closest(".bot-panel");
 const groups=[
  ["overview","Áttekintés","Kapcsolat és aktiválás",[by("connection")]],
  ["commands","Parancsok","Parancstár",[by("commands")]],
  ["timers","Időzítők","Ütemezett üzenetek",[by("timerStates")]],
  ["moderation","Moderáció","Automatikus moderáció",[by("moderation-panel")]],
  ["automation","Automatizáció és teszt","Folyamatszerkesztő és szimulátor",[by("chatbot-flow-editor"),by("simulate")]],
  ["events","Twitch-események","Eseménykapcsolatok",[by("events-panel")]],
  ["points","Pontok és jutalmak","SANCI hűségprogram",[by("loyaltyPolicyFields"),by("loyalty-rewards")]],
  ["overlays","OBS és overlay","Böngészőforrás és riasztások",[by("overlayStatus")]],
  ["health","Diagnosztika","Futási állapot és küldési napló",[by("chatbot-health"),by("metrics")]]
 ];
 const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 const toolbar=make("div","stream-toolbar"); toolbar.append($("status"),$("save"),$("reload"));old.replaceWith(toolbar);
 const shell=make("div","stream-shell"),rail=make("aside","stream-rail"),content=make("div","stream-content"),tabs=make("div","bot-tabs");
 tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","Chatbot munkaterület");
 const searchLabel=make("label","stream-search-label","Funkció keresése"),search=make("input","stream-search");search.id="bot-tool-search";search.type="search";search.placeholder="Pl. időzítő, jutalom";searchLabel.htmlFor=search.id;
 const results=make("div","stream-search-results");results.setAttribute("aria-live","polite");results.hidden=true;
 rail.append(make("div","stream-rail-title","CHATBOT ESZKÖZTÁR"),searchLabel,search,results,tabs);
 const panels=[],buttons=[];const entries=[];
 groups.forEach(([id,label,title,nodes],i)=>{
  const panel=make("section","bot-group");panel.id="bot-"+id+"-panel";panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby","bot-"+id+"-tab");panel.append(make("h2","",title));panel.hidden=true;panel.tabIndex=0;
  const tab=make("button","bot-tab",label);tab.type="button";tab.id="bot-"+id+"-tab";tab.setAttribute("role","tab");tab.setAttribute("aria-controls",panel.id);tabs.append(tab);buttons.push(tab);panels.push(panel);content.append(panel);
  const valid=nodes.filter(Boolean);valid.forEach(n=>panel.append(n));entries.push({i,label,node:panel});for(const h of panel.querySelectorAll("h2,h3,legend"))entries.push({i,label:h.textContent,node:h});
 });
 // Future panels are never lost if a new module does not yet have a tab mapping.
 direct.filter(n=>n.parentNode===main).forEach(n=>panels[8].append(n));
 const reserved=make("p","card-help","Beépített közösségi chatparancsok: !kor, !kilep, !sor, !nyeremeny, !visszavon. Engedélyezett közösségi funkció esetén ezek elsőbbséget élveznek; ne használd őket egyéni aliasnak.");panels[1].insertBefore(reserved,panels[1].children[1]||null);
 const commandSearch=make("input","stream-search");commandSearch.id="command-search";commandSearch.type="search";commandSearch.placeholder="Parancs, alias vagy válasz";const commandSearchLabel=make("label","stream-search-label","Keresés a parancstárban");commandSearchLabel.htmlFor=commandSearch.id;panels[1].querySelector("#commands").before(commandSearchLabel,commandSearch);commandSearch.oninput=filterCommandCards;
 const quick=make("div","stream-quick-grid");
 for(const [label,desc,i] of [["Parancstár","Egyéni válaszok és aliasok",1],["Időzítők","Automatikus üzenetek",2],["Automatizáció","Folyamatok és szimuláció",4],["Diagnosztika","Biztonságos állapotlekérés",8]]){
  const b=make("button","stream-quick");b.type="button";b.append(make("strong","",label),make("small","",desc));b.onclick=()=>activate(i,true,true);quick.append(b);
 }
 for(const [label,desc,href] of [["Twitch Management","Natív Helix eszközök","/admin/twitch"],["Közösségi játéktér","Várólista és nyereményjáték","/admin/community"]]){const a=make("a","stream-quick");a.href=href;a.append(make("strong","",label),make("small","",desc));quick.append(a);}
 panels[0].insertBefore(quick,panels[0].children[1]||null);
 shell.append(rail,content);main.append(shell);
 function activate(i,focus=false,historyChange=false){buttons.forEach((b,j)=>{b.setAttribute("aria-selected",String(i===j));b.tabIndex=i===j?0:-1;panels[j].hidden=i!==j;});if(historyChange&&location.hash!=="#bot-"+groups[i][0])history.pushState(null,"","#bot-"+groups[i][0]);if(focus)buttons[i].focus();}
 const fromHash=()=>{const hash=location.hash.slice(1);let i=groups.findIndex(g=>"bot-"+g[0]===hash);if(i<0){const target=document.getElementById(hash);i=panels.findIndex(p=>target&&p.contains(target));}if(hash==="bot-simulator")i=4;activate(i<0?0:i);};
 buttons.forEach((b,i)=>{b.onclick=()=>activate(i,false,true);b.onkeydown=e=>{let j;if(["ArrowRight","ArrowDown"].includes(e.key))j=(i+1)%buttons.length;else if(["ArrowLeft","ArrowUp"].includes(e.key))j=(i+buttons.length-1)%buttons.length;else if(e.key==="Home")j=0;else if(e.key==="End")j=buttons.length-1;else return;e.preventDefault();activate(j,true,true);};});
 const mq=matchMedia("(max-width:850px)"),orientation=()=>tabs.setAttribute("aria-orientation",mq.matches?"horizontal":"vertical");mq.addEventListener("change",orientation);orientation();
 search.oninput=()=>{results.replaceChildren();const q=search.value.trim().toLocaleLowerCase("hu");results.hidden=!q;if(!q)return;const found=entries.filter(e=>e.label.toLocaleLowerCase("hu").includes(q)).slice(0,20);for(const item of found){const b=make("button","",groups[item.i][1]+" · "+item.label);b.type="button";b.onclick=()=>{activate(item.i,false,true);item.node.tabIndex=-1;item.node.focus({preventScroll:true});item.node.scrollIntoView({block:"start"});};results.append(b);}if(!found.length)results.append(make("small","","Nincs találat."));};
 addEventListener("popstate",fromHash);addEventListener("hashchange",fromHash);fromHash();
})();

/* Structured timer draft editor. The server compiler remains the authority. */
(function initTimerEditor(){
 const host=$("timerStates")?.closest(".bot-panel");if(!host)return;
 const section=document.createElement("section");section.className="bot-panel";section.id="timer-editor";
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const title=make("h2","Időzítők szerkesztése"),intro=make("p","A módosítás piszkozat. Mentés után külön aktiválás szükséges. A parancshivatkozás csak statikus, korlátozás nélküli chatválaszra használható. A játékazonosító-feltétel jelenleg nem igazolható, ezért nem enged küldést.");
 const add=make("button","Új időzítő");add.id="timer-add";add.type="button";const rows=make("div");rows.id="timer-list";section.append(title,intro,add,rows);host.before(section);
 const open=new Set();
 const update=(id,fn)=>{try{const d=getDraft(),t=d.timers.find(x=>x.id===id);if(!t)return;fn(t,d);$("draft").value=JSON.stringify(d,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}catch{notice("Érvénytelen időzítő-piszkozat.");}};
 const defaultSchedule=k=>k==="weekly"?{kind:k,weekdays:[1,2,3,4,5],minuteOfDay:720}:k==="once"?{kind:k,localDate:new Date().toISOString().slice(0,10),minuteOfDay:720}:{kind:"interval",anchorAt:Date.now(),intervalSeconds:600};
 const item=()=>({id:crypto.randomUUID(),kind:"text",value:"Szia! Üdv a SANCI közösségben!",weight:1});
 add.onclick=()=>{try{const d=getDraft();if(!Array.isArray(d.timers)||d.timers.length>=30)return notice("Legfeljebb 30 időzítő adható hozzá.");const id=crypto.randomUUID();open.add(id);d.timers.push({id,revision:Math.max(1,revision),enabled:false,timezone:"Europe/Budapest",schedule:defaultSchedule("interval"),startAt:null,endAt:null,livePolicy:"live-only",channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[item()]}});setDraft(d);}catch{notice("Érvénytelen JSON.");}};
 function render(){
  let d;try{d=getDraft();if(!Array.isArray(d.timers))throw Error();}catch{rows.replaceChildren(make("p","Érvénytelen JSON; az időzítők nem szerkeszthetők."));add.disabled=true;return;}
  add.disabled=!loaded||d.timers.length>=30;rows.replaceChildren();if(!d.timers.length){rows.append(make("p","Még nincs időzítő."));return;}
  for(const t of d.timers){if(!t||!t.schedule||!t.rotation||!Array.isArray(t.rotation.items))continue;
   const box=make("details","","timer-editor-row");box.open=open.has(t.id);box.ontoggle=()=>{if(box.open)open.add(t.id);else open.delete(t.id);};
   box.append(make("summary",(t.enabled?"Engedélyezett":"Kikapcsolt")+" · "+(t.rotation.items[0]?.value||"Időzítő").slice(0,64)));
   const fields=make("div","","bot-fields");box.append(fields);
   const field=(parent,label,type,value,fn,opts=[],min,max)=>{const l=make("label",label),el=make(type==="select"?"select":"input");if(type==="select"){for(const [v,txt] of opts){const o=make("option",txt);o.value=v;el.append(o);}}else el.type=type;if(type==="checkbox"){l.className="bot-check";el.checked=!!value;}else el.value=value??"";if(min!==undefined)el.min=min;if(max!==undefined)el.max=max;el.onchange=()=>{if(!el.checkValidity()){el.reportValidity();return;}fn(type==="number"?Number(el.value):type==="checkbox"?el.checked:el.value);};l.append(el);parent.append(l);return el;};
   field(fields,"Engedélyezett","checkbox",t.enabled,v=>update(t.id,x=>x.enabled=v));
   field(fields,"Időzóna (IANA)","text",t.timezone,v=>update(t.id,x=>x.timezone=v));
   field(fields,"Ütemezés","select",t.schedule.kind,v=>update(t.id,x=>x.schedule=defaultSchedule(v)),[["interval","Ismétlődő"],["weekly","Heti"],["once","Egyszeri"]]);
   const utcInput=value=>Number.isSafeInteger(value)?new Date(value).toISOString().slice(0,16):"";
   const utcValue=value=>value?Date.parse(value+"Z"):null;
   const clockInput=minute=>String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
   const clockValue=value=>{const [h,m]=value.split(":").map(Number);return h*60+m;};
   if(t.schedule.kind==="interval"){field(fields,"Ismétlés (mp)","number",t.schedule.intervalSeconds,v=>update(t.id,x=>x.schedule.intervalSeconds=v),[],60,604800);field(fields,"Ütemezési kezdőpont (UTC)","datetime-local",utcInput(t.schedule.anchorAt),v=>{if(v)update(t.id,x=>x.schedule.anchorAt=utcValue(v));});}
   else {field(fields,"Helyi idő","time",clockInput(t.schedule.minuteOfDay),v=>{if(v)update(t.id,x=>x.schedule.minuteOfDay=clockValue(v));});if(t.schedule.kind==="weekly")field(fields,"Napok (0=vasárnap, 6=szombat)","text",t.schedule.weekdays.join(","),v=>update(t.id,x=>x.schedule.weekdays=[...new Set(v.split(",").map(y=>Number(y.trim())))]));else field(fields,"Helyi dátum","date",t.schedule.localDate,v=>update(t.id,x=>x.schedule.localDate=v));}
   field(fields,"Kezdő időpont (UTC, opcionális)","datetime-local",utcInput(t.startAt),v=>update(t.id,x=>x.startAt=utcValue(v)));
   field(fields,"Lejárat (UTC, opcionális)","datetime-local",utcInput(t.endAt),v=>update(t.id,x=>x.endAt=utcValue(v)));
   field(fields,"Csendes időszak (helyi idő)","checkbox",!!t.quietHours,v=>update(t.id,x=>x.quietHours=v?{startMinute:1320,endMinute:420}:null));
   if(t.quietHours){field(fields,"Csendes időszak kezdete","time",clockInput(t.quietHours.startMinute),v=>{if(v)update(t.id,x=>x.quietHours.startMinute=clockValue(v));});field(fields,"Csendes időszak vége","time",clockInput(t.quietHours.endMinute),v=>{if(v)update(t.id,x=>x.quietHours.endMinute=clockValue(v));});}
   field(fields,"Adásállapot","select",t.livePolicy,v=>update(t.id,x=>x.livePolicy=v),[["always","Mindig"],["live-only","Csak élő"],["offline-only","Csak offline"]]);
   field(fields,"Cooldown (mp)","number",t.cooldownSeconds,v=>update(t.id,x=>x.cooldownSeconds=v),[],0,604800);
   field(fields,"Legnagyobb késés (mp)","number",t.maxLatenessSeconds,v=>update(t.id,x=>x.maxLatenessSeconds=v),[],0,3600);
   field(fields,"Prioritás","number",t.priority,v=>update(t.id,x=>x.priority=v),[],0,100);
   field(fields,"Chat aktivitási feltétel","checkbox",!!t.activity,v=>update(t.id,x=>x.activity=v?{windowSeconds:300,minMessages:5,minContributors:2}:null));
   if(t.activity){for(const [key,label,min,max] of [["windowSeconds","Aktivitásablak (mp)",60,3600],["minMessages","Min. üzenet",0,10000],["minContributors","Min. külön chatelő",0,10000]])field(fields,label,"number",t.activity[key],v=>update(t.id,x=>x.activity[key]=v),[],min,max);}
   field(fields,"Forgatás","select",t.rotation.mode,v=>update(t.id,x=>{x.rotation.mode=v;if(v!=="weighted")x.rotation.items.forEach(i=>i.weight=1);}),[["sequential","Sorrendben"],["random","Véletlen"],["weighted","Súlyozott"]]);
   const rotation=make("fieldset");rotation.append(make("legend","Üzenetrotáció"));box.append(rotation);
   for(const r of t.rotation.items){const rbox=make("div","","bot-card"),change=(key,v)=>update(t.id,x=>{const row=x.rotation.items.find(i=>i.id===r.id);if(row)row[key]=v;});
    field(rbox,"Típus","select",r.kind,v=>update(t.id,x=>{const row=x.rotation.items.find(i=>i.id===r.id);row.kind=v;row.value=v==="text"?"Szia!":(d.commands[0]?.id||"");}),[["text","Szöveg"],["command","Parancs ID"],...(r.kind==="action"?[["action","Nem támogatott művelet"]]:[])]);
    if(r.kind==="command"){const choices=(d.commands||[]).map(c=>[c.id,c.trigger+" · "+c.id]);if(!choices.some(([id])=>id===r.value))choices.unshift([r.value,"Hiányzó / válassz parancsot"]);field(rbox,"Parancs","select",r.value,v=>change("value",v),choices);}
    else field(rbox,"Üzenet","text",r.value,v=>change("value",v));
    if(t.rotation.mode==="weighted")field(rbox,"Súly","number",r.weight,v=>change("weight",v),[],1,100);
    const remove=make("button","Üzenet törlése");remove.type="button";remove.disabled=t.rotation.items.length<=1;remove.onclick=()=>update(t.id,x=>x.rotation.items=x.rotation.items.filter(i=>i.id!==r.id));rbox.append(remove);rotation.append(rbox);
   }
   const addItem=make("button","Üzenet hozzáadása");addItem.type="button";addItem.disabled=t.rotation.items.length>=20;addItem.onclick=()=>update(t.id,x=>x.rotation.items.push(item()));rotation.append(addItem);
   const remove=make("button","Időzítő törlése piszkozatból","danger");remove.type="button";remove.onclick=()=>{try{const d=getDraft();d.timers=d.timers.filter(x=>x.id!==t.id);setDraft(d);}catch{notice("Érvénytelen JSON.");}};box.append(remove);rows.append(box);
  }
 }
 $("draft").addEventListener("chatbot-draft-changed",render);$("draft").addEventListener("change",render);render();
 // load() initially sets the draft before flipping loaded; recheck after completion.
 new MutationObserver(()=>{add.disabled=!loaded||(()=>{try{return getDraft().timers.length>=30;}catch{return true;}})();}).observe($("status"),{childList:true,subtree:true});
})();
