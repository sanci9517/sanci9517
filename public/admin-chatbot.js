"use strict";
const $=id=>document.getElementById(id);
let revision=0,loaded=false,state,savedModeration=false,savedDraftSnapshot="",saving=false,loading=false;
const dirty=()=>loaded&&$("draft").value!==savedDraftSnapshot;
const messages={
 REVISION_CONFLICT:"Valaki időközben mentette a piszkozatot. Exportáld a saját módosításaidat, majd töltsd újra a mentett kiadást.",
 CHATBOT_CONNECTION_NOT_READY:"Előbb csatlakoztasd a csatornatulajdonost és a külön botfiókot.",
 CHATBOT_SUBSCRIPTION_NOT_READY:"A Twitch még nem igazolta a chatkapcsolatot. Ellenőrizd az Áttekintést és a Diagnosztikát.",
 CHATBOT_PROVIDER_EVENT_NOT_READY:"A kiválasztott Twitch-esemény még nem aktív, vagy hiányzik a hozzáférése.",
 CHATBOT_STORAGE_UNAVAILABLE:"A chatbot háttérszolgáltatása átmenetileg nem elérhető. Próbáld később; a piszkozatod megmarad.",
 CHATBOT_TIMER_UNSUPPORTED_ACTION:"Az időzítő egyik beállítása nem futtatható élesben. Ellenőrizd a feltételeket és a hivatkozott parancsot.",
 CHATBOT_FLOW_UNSUPPORTED_ACTION:"Az automatizáció egyik művelete csak próbában támogatott.",
 CHATBOT_FLOW_UNSUPPORTED_VARIABLE:"Az automatizáció nem használhatja ezt a változót élesben.",
 COMMAND_DISABLED:"A parancs ki van kapcsolva a piszkozatban.",COMMAND_UNKNOWN:"Nincs ilyen parancs a piszkozatban.",NO_COMMAND:"Ez nem parancs; ellenőrizd a kezdőjelet.",
 ROLE_DENIED:"A kiválasztott nézői szerepkör nem jogosult.",AVAILABILITY_DENIED:"A parancs más adásállapothoz van beállítva.",
 TEMPLATE_VARIABLE_UNAVAILABLE:"A válaszhoz szükséges adat nem érhető el ebben az állapotban.",POINTS_INSUFFICIENT:"A tesztnézőnek nincs elég SANCI pontja.",
 GLOBAL_COOLDOWN:"A parancs várakozási időn belül van.",USER_COOLDOWN:"A néző várakozási időn belül van.",
 BOT_PAUSED:"A bot szünetel.",BUDGET_EXHAUSTED:"A biztonságos küldési keret elfogyott.",INVALID_TIMERS:"Az időzítők egyik beállítása hibás.",
 INVALID_FLOWS:"Egy automatizáció érvénytelen. Ellenőrizd a folyamatjelzéseket.",TRIGGER_CONFLICT:"Két parancs vagy alias neve megegyezik.",
 INVALID_TRIGGER:"A parancs neve nem megfelelő. Használj ékezet nélküli betűket, számokat vagy aláhúzást.",
 DRAFT_TOO_LARGE:"A beállítások összmérete túl nagy.",INVALID_DRAFT:"Nem megfelelő SANCI-piszkozat.",
 TEMPLATE_INVALID:"A válaszban hibás vagy ismeretlen változó található."
};
function explain(code,fallback=""){return (Object.hasOwn(messages,code)?messages[code]:fallback||code||"Ismeretlen hiba.")+(Object.hasOwn(messages,code)?" ("+code+")":"");}
function syncDraftState(){
 const changed=dirty(),label=$("draft-indicator");if(label){label.textContent=!loaded?"Betöltés…":changed?"Nincs mentve · az éles kiadás változatlan":state?.activeRevision===revision&&!state?.paused?"Mentve · egyezik az aktív kiadással":revision?"Mentve · külön aktiválható":"Még nincs mentett kiadás";label.dataset.dirty=String(changed);}
 $("activate").disabled=!loaded||saving||loading||changed||!state?.activationAvailable;$("save").disabled=!loaded||saving||loading;
}
const empty=()=>({prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}});
function notice(text){$("status").textContent=text;}
function getDraft(){return JSON.parse($("draft").value);}
function setDraft(d){$("draft").value=JSON.stringify(d,null,2);renderCommands();$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}
function renderCommands(){
 const list=$("commands");list.replaceChildren();let d;try{d=getDraft();if(!Array.isArray(d.commands))return;}catch{return;}
 d.commands.forEach((c,i)=>{
  const row=document.createElement("div");row.className="command-card";row.dataset.search=[c.trigger,c.template,...(Array.isArray(c.aliases)?c.aliases:[])].join(" ").toLocaleLowerCase("hu");
  function input(label,key,value){const l=document.createElement("label"),el=document.createElement("input");l.textContent=label;el.value=value??"";if(key==="template")el.maxLength=500;el.addEventListener("change",()=>{try{const current=getDraft();if(current.commands[i]?.id!==c.id)return;current.commands[i][key]=el.value;row.dataset.search=[current.commands[i].trigger,current.commands[i].template,...(current.commands[i].aliases||[])].join(" ").toLocaleLowerCase("hu");$("draft").value=JSON.stringify(current,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}catch{notice("Érvénytelen JSON.");}});l.append(el);row.append(l);}
  input("Parancs (kezdőjel nélkül)","trigger",c.trigger);input("Válasz","template",c.template);
  const actions=document.createElement("div");actions.className="bot-actions command-primary";
  const toggle=document.createElement("label"),enabled=document.createElement("input");toggle.className="bot-check";enabled.type="checkbox";enabled.checked=c.enabled!==false;toggle.append(enabled,document.createTextNode("Engedélyezett"));actions.append(toggle);enabled.onchange=()=>{try{const current=getDraft();if(current.commands[i]?.id!==c.id)return;current.commands[i].enabled=enabled.checked;setDraft(current);}catch{notice("Érvénytelen JSON.");}};
  const test=document.createElement("button");test.type="button";test.textContent="Kipróbálás";test.onclick=()=>{try{const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd)return;$("message").value=current.prefix+(cmd.trigger.startsWith(current.prefix)?cmd.trigger.slice(current.prefix.length):cmd.trigger);$("bot-automation-tab").click();$("message").focus();notice("A szimulátorba helyezve. A próba nem küld Twitch-üzenetet.");}catch{notice("Érvénytelen JSON.");}};actions.append(test);row.append(actions);
  const extras=document.createElement("details");extras.className="command-extras";const summary=document.createElement("summary");summary.textContent="Feltételek, aliasok és korlátozások";extras.append(summary);
  const fields=document.createElement("div");fields.className="bot-fields";extras.append(fields);
  const update=(key,value)=>{try{const current=getDraft();if(!current.commands[i]||current.commands[i].id!==c.id)return;current.commands[i][key]=value;row.dataset.search=[current.commands[i].trigger,current.commands[i].template,...(current.commands[i].aliases||[])].join(" ").toLocaleLowerCase("hu");$("draft").value=JSON.stringify(current,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}catch{notice("Érvénytelen JSON.");}};
  const field=(label,key,value,kind,options=[])=>{const l=document.createElement("label"),el=document.createElement(kind==="select"?"select":"input");l.textContent=label;if(kind==="select"){for(const [v,t] of options){const o=document.createElement("option");o.value=v;o.textContent=t;el.append(o);}}else el.type=kind;if(kind==="checkbox"){l.className="bot-check";el.checked=value;}else el.value=value??"";if(kind==="number"){el.min=0;el.step=1;}el.onchange=()=>update(key,kind==="checkbox"?el.checked:kind==="number"?Number(el.value):key==="aliases"?el.value.split(",").map(x=>x.trim()).filter(Boolean):el.value);l.append(el);fields.append(l);};
  field("Csoport (opcionális)","category",c.category||"","text");field("Aliasok (vesszővel)","aliases",(c.aliases||[]).join(", "),"text");
  field("Elérhetőség","availability",c.availability||"always","select",[["always","Mindig"],["live","Élő adásban"],["offline","Offline"]]);
  field("Globális cooldown (mp)","globalCooldownSeconds",c.globalCooldownSeconds||0,"number");field("Nézőnkénti cooldown (mp)","userCooldownSeconds",c.userCooldownSeconds||0,"number");field("SANCI pontköltség","pointsCost",c.pointsCost||0,"number");
  field("Válasz módja","replyMode",c.replyMode||"chat","select",[["chat","Chat"],["reply","Válasz az üzenetre"],["none","Nincs válasz"]]);
  const roleLabel=document.createElement("label");roleLabel.textContent="Legalább egy szerepkör (opcionális)";const roleInput=document.createElement("input");roleInput.value=(c.roles?.anyOf||[]).join(", ");roleInput.placeholder="moderator, subscriber, vip";roleInput.onchange=()=>update("roles",{anyOf:roleInput.value.split(",").map(v=>v.trim()).filter(Boolean),allOf:c.roles?.allOf||[],noneOf:c.roles?.noneOf||[],ownerBypass:c.roles?.ownerBypass||false});roleLabel.append(roleInput);fields.append(roleLabel);
  const copy=document.createElement("button");copy.type="button";copy.textContent="Duplikálás piszkozatba";copy.onclick=()=>{try{const d=getDraft(),source=d.commands.find(x=>x.id===c.id);if(!source||d.commands.length>=200)return notice("Legfeljebb 200 parancs lehet.");const next=structuredClone(source);next.id=crypto.randomUUID();next.trigger="copy"+crypto.randomUUID().slice(0,8);next.aliases=[];next.enabled=false;d.commands.push(next);setDraft(d);}catch{notice("Érvénytelen JSON.");}};extras.append(copy);row.append(extras);

  const remove=document.createElement("button");remove.textContent="Törlés";remove.className="remove";remove.addEventListener("click",()=>{try{const current=getDraft();current.commands.splice(i,1);setDraft(current);}catch{notice("Érvénytelen JSON.");}});row.append(remove);list.append(row);
 });
 filterCommandCards();
}
function filterCommandCards(){const search=$("command-search");if(!search)return;const q=search.value.trim().toLocaleLowerCase("hu");for(const c of $("commands").children)c.hidden=!!q&&!c.dataset.search?.includes(q);}
async function api(action,body){const r=await fetch("/api/admin/chatbot/"+action,{credentials:"same-origin",cache:"no-store",...(body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});let j;try{j=await r.json();}catch{throw Error("A szerver válasza nem olvasható.");}if(!r.ok||!j.ok){const e=j.error||j.errors?.[0],code=typeof e==="string"?e:e?.code;throw Error(explain(code,e?.message||((typeof e==="object"&&e?.path)?e.path+": "+code:"A művelet nem sikerült.")));}return j.data;}
async function load(discard=false){if(loading||saving)return;loading=true;syncDraftState();try{const incoming=await api("status"),keep=dirty()&&!discard;
 if(keep&&incoming.draftRevision!==revision){notice(explain("REVISION_CONFLICT"));return;}
 state=incoming;revision=state.draftRevision;savedDraftSnapshot=JSON.stringify(state.draft,null,2);loaded=true;if(!keep)setDraft(state.draft);savedModeration=state.draft?.moderation?.mode==="enforce"&&state.draft.moderation.rules.some(r=>r.enabled);notice("Piszkozat: "+revision+" · Aktív: "+(state.activeRevision??"nincs")+" · "+(state.paused?"szünetel":"aktív"));$("connection").textContent="Csatorna: "+(state.broadcaster?.login??"nincs")+" · Bot: "+(state.bot?.bot_login??"nincs")+" · EventSub: "+(state.subscription?.status??"nincs");["save","simulate","export","pause"].forEach(x=>$(x).disabled=false);const canConnect=Boolean(state.broadcaster&&state.broadcaster.status!=="revoked"&&state.connectionAvailable&&!state.subscription&&(!state.bot||["revoked","reauthorization_required"].includes(state.bot.status)));$("connect").disabled=!canConnect;$("connectModeration").disabled=!canConnect;$("subscribe").disabled=state.bot?.status!=="connected"||!state.connectionAvailable||Boolean(state.subscription);$("activate").disabled=!state.activationAvailable;$("disconnect").disabled=!state.bot;$("overlayStatus").textContent=state.overlay?.enabled&&state.overlay.expires_at_ms>Date.now()?"Aktív · lejár: "+new Date(state.overlay.expires_at_ms).toLocaleString("hu-HU"):"Nem aktív";$("overlayCreate").disabled=false;$("overlayRevoke").disabled=!state.overlay?.enabled;$("overlayTest").disabled=!state.overlay?.enabled;$("metrics").textContent=JSON.stringify(state.metrics??[],null,2);$("timerStates").textContent=JSON.stringify(state.timerStates??[],null,2);$("pointsRead").disabled=false;$("pointsAdjust").disabled=false;$("pointsRank").disabled=false;$("redirect").textContent="Twitch OAuth redirect URI: "+state.oauthRedirect+". A botfiók legyen moderátor a csatornán, vagy rendelkezzen channel:bot engedéllyel.";document.dispatchEvent(new CustomEvent("chatbot-status",{detail:state}));}catch(e){notice(e.message);}finally{loading=false;syncDraftState();}}
async function run(action,body,after){try{const data=await api(action,body);if(after)after(data);else notice("Sikeres művelet.");}catch(e){notice(e.message);}}
$("draft").addEventListener("change",renderCommands);$("draft").addEventListener("input",syncDraftState);$("draft").addEventListener("chatbot-draft-changed",syncDraftState);$("reload").onclick=()=>{if(!dirty()||confirm("A még nem mentett módosításaid elvesznek. Újratöltöd a mentett piszkozatot?"))load(true);};
$("add").onclick=()=>{try{const d=loaded?getDraft():empty();if(!loaded||d.commands.length>=200)return notice("Töltsd be a piszkozatot. Legfeljebb 200 parancs lehet.");d.commands.push({id:crypto.randomUUID(),trigger:"hello"+(d.commands.length+1),template:"Szia, {{user.display_name}}!",enabled:true,globalCooldownSeconds:10,userCooldownSeconds:30});setDraft(d);}catch{notice("Érvénytelen JSON.");}};
$("save").onclick=async()=>{if(!loaded||saving||loading)return;try{const body={revision,draft:getDraft()},snapshot=$("draft").value;saving=true;syncDraftState();const d=await api("save",body);revision=d.revision;state.draftRevision=revision;state.draft=d.draft;savedDraftSnapshot=JSON.stringify(d.draft,null,2);if(snapshot===$("draft").value)setDraft(d.draft);savedModeration=d.draft?.moderation?.mode==="enforce"&&d.draft.moderation.rules.some(r=>r.enabled);state.activationAvailable=Boolean(state?.broadcaster?.status==="connected"&&state.broadcaster.id===state.bot?.channel_id&&state.connectionAvailable&&state.inboxConfigured===true&&state.bot?.status==="connected"&&state.subscription?.status==="enabled");document.dispatchEvent(new CustomEvent("chatbot-status",{detail:state}));notice("Piszkozat mentve: "+revision+(dirty()?" · további módosítások még nincsenek mentve":""));}catch(e){notice(e.message);}finally{saving=false;syncDraftState();}};
let simRequest=0;
$("simulate").onclick=()=>{try{const request=++simRequest,raw=getDraft(),snapshot=$("draft").value;run("simulate",{revision,draft:raw,text:$("message").value,badges:$("role").value?[$("role").value]:[],liveStatus:$("live").value},r=>{if(request!==simRequest)return;$("result").textContent=JSON.stringify(r,null,2);$("result").dispatchEvent(new CustomEvent("chatbot-simulation-complete",{detail:{snapshot,result:r}}));notice("Szimuláció kész. Nem küldtünk Twitch-üzenetet.");});}catch{notice("Érvénytelen JSON.");}};
$("pause").onclick=()=>run("pause",{},()=>load());
$("connect").onclick=()=>run("connect",{},r=>{location.assign(r.authorizationUrl);});
$("connectModeration").onclick=()=>{if(confirm("Külön Twitch-botfiók: figyelmeztetés, üzenettörlés és timeout jogosultságot kérsz. Ez nem aktivál moderációt. Folytatod?"))run("connect-moderation",{confirm:true},r=>location.assign(r.authorizationUrl));};
$("disconnect").onclick=()=>{if(confirm("A botot leállítod, az EventSub kapcsolatot törlöd és visszavonod a külön botfiók OAuth engedélyét?"))run("disconnect",{confirm:true},()=>load());};
$("subscribe").onclick=()=>run("subscribe",{},()=>load());
$("activate").onclick=()=>{if(dirty()||!loaded||saving||loading)return notice("Előbb mentsd a piszkozatot.");if(confirm("A mentett parancsok és automatizációk éles üzeneteket küldhetnek a külön botfiókkal. Aktiválod?")){if(savedModeration&&!confirm("Külön megerősítés: az engedélyezett moderációs szabályok valódi Twitch-figyelmeztetést, törlést és timeoutot okozhatnak. Aktiválod ezeket is?"))return;run("activate",{revision,confirm:true,confirmModeration:savedModeration},()=>load());}};
$("export").onclick=()=>{try{const u=URL.createObjectURL(new Blob([JSON.stringify(getDraft(),null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="sanci-chatbot-config.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch{notice("Érvénytelen JSON.");}};
$("import").onchange=async e=>{try{const file=e.target.files[0];if(!file||file.size>65536)throw Error("A fájl túl nagy.");const d=JSON.parse(await file.text());if(!d||!Array.isArray(d.commands)||!Array.isArray(d.timers)||!Array.isArray(d.flows))throw Error("Nem SANCI-piszkozat. Más botból érkező fájlhoz válaszd a parancsimportálást.");if(dirty()&&!confirm("Lecseréled a nem mentett piszkozatot a fájl tartalmára?"))return;setDraft(d);notice("Importálva a szerkesztőbe. Ellenőrizd szimulációval, majd mentsd.");}catch(e){notice(e.message);}};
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
 const toolbar=make("div","stream-toolbar"); const indicator=make("span","draft-indicator","Betöltés…");indicator.id="draft-indicator";indicator.setAttribute("role","status");toolbar.append($("status"),indicator,$("save"),$("reload"));old.replaceWith(toolbar);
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
 const title=make("h2","Időzítők szerkesztése"),intro=make("p","A módosítás piszkozat. Mentés után külön aktiválás szükséges. A parancshivatkozás csak statikus, korlátozás nélküli chatválaszra használható. Kategóriafeltétel esetén csak a frissen igazolt Twitch-játékkategóriában küld; ismeretlen állapotban nem küld.");
 const add=make("button","Új időzítő");add.id="timer-add";add.type="button";const rows=make("div");rows.id="timer-list";const safePreset=make("button","Közösségi emlékeztető · 10 perc");safePreset.type="button";safePreset.id="timer-preset";safePreset.onclick=()=>{if(add.disabled)return;add.click();try{const d=getDraft(),t=d.timers.at(-1);t.activity={windowSeconds:300,minMessages:5,minContributors:2};t.rotation.items[0].value="Ha jól érzed magad, kövesd a csatornát! Köszönöm, hogy itt vagy.";setDraft(d);notice("Kikapcsolt időzítősablon: 10 perc, legalább 5 üzenet és 2 résztvevő 5 percen belül.");}catch{notice("Érvénytelen időzítő-piszkozat.");}};section.append(title,intro,add,safePreset,rows);host.before(section);
 const open=new Set();
 const update=(id,fn)=>{try{const d=getDraft(),t=d.timers.find(x=>x.id===id);if(!t)return;fn(t,d);$("draft").value=JSON.stringify(d,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}catch{notice("Érvénytelen időzítő-piszkozat.");}};
 const defaultSchedule=k=>k==="weekly"?{kind:k,weekdays:[1,2,3,4,5],minuteOfDay:720}:k==="once"?{kind:k,localDate:new Date().toISOString().slice(0,10),minuteOfDay:720}:{kind:"interval",anchorAt:Date.now(),intervalSeconds:600};
 const item=()=>({id:crypto.randomUUID(),kind:"text",value:"Szia! Üdv a SANCI közösségben!",weight:1});
 add.onclick=()=>{try{const d=getDraft();if(!Array.isArray(d.timers)||d.timers.length>=30)return notice("Legfeljebb 30 időzítő adható hozzá.");const id=crypto.randomUUID();open.add(id);d.timers.push({id,revision:Math.max(1,revision),enabled:false,timezone:"Europe/Budapest",schedule:defaultSchedule("interval"),startAt:null,endAt:null,livePolicy:"live-only",channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[item()]}});setDraft(d);}catch{notice("Érvénytelen JSON.");}};
 function render(){
  let d;try{d=getDraft();if(!Array.isArray(d.timers))throw Error();}catch{rows.replaceChildren(make("p","Érvénytelen JSON; az időzítők nem szerkeszthetők."));add.disabled=true;safePreset.disabled=true;return;}
  add.disabled=!loaded||d.timers.length>=30;safePreset.disabled=add.disabled;rows.replaceChildren();if(!d.timers.length){rows.append(make("p","Még nincs időzítő."));return;}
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
   field(fields,"Adásállapot","select",t.livePolicy,v=>{if(v==="offline-only"&&t.gameIds?.length)return notice("Kategóriafeltétel csak élő adásban ellenőrizhető. Előbb töröld a kategóriákat.");update(t.id,x=>x.livePolicy=v);},[["always","Mindig"],["live-only","Csak élő"],["offline-only","Csak offline"]]);
   const gameField=field(fields,"Kategóriaazonosítók (opcionális, vesszővel)","text",(t.gameIds||[]).join(", "),v=>{const ids=[...new Set(v.split(",").map(x=>x.trim()).filter(Boolean))];if(ids.length>16||ids.some(x=>!/^\d{1,20}$/.test(x))||ids.length&&t.livePolicy==="offline-only"){notice("Legfeljebb 16 számszerű Twitch kategóriaazonosító adható meg, nem offline időzítőhöz.");return;}update(t.id,x=>x.gameIds=ids);});gameField.placeholder="Üres = bármely kategória";
   const searchBox=make("div","","bot-card"),searchLabel=make("label","Játék vagy kategória neve"),query=make("input"),search=make("button","Keresés a Twitch-en"),choices=make("select"),choose=make("button","Kategória hozzáadása"),feedback=make("p","","note");query.maxLength=80;searchLabel.append(query);search.type=choose.type="button";choices.setAttribute("aria-label","Kategória találatok");choose.disabled=true;search.disabled=!state?.broadcaster;search.onclick=async()=>{if(query.value.trim().length<2)return feedback.textContent="Írj legalább két karaktert.";search.disabled=true;choose.disabled=true;try{const r=await fetch("/api/integrations/twitch/categories?q="+encodeURIComponent(query.value.trim()),{credentials:"same-origin",cache:"no-store"}),j=await r.json();if(!r.ok||!j.ok)throw Error();choices.replaceChildren();for(const item of j.data.items||[])if(/^\d{1,20}$/.test(item.id)&&typeof item.name==="string"){const opt=make("option",item.name);opt.value=item.id;choices.append(opt);}feedback.textContent=choices.length?choices.length+" találat":"Nincs találat.";choose.disabled=!choices.length;}catch{feedback.textContent="A keresés nem sikerült. Ellenőrizd a Twitch-kapcsolatot.";}finally{search.disabled=false;}};choose.onclick=()=>{if(t.livePolicy==="offline-only")return notice("Kategóriafeltétel csak élő adásban használható.");update(t.id,x=>{const ids=[...new Set([...(x.gameIds||[]),choices.value])];if(ids.length<=16)x.gameIds=ids;else notice("Legfeljebb 16 kategória adható meg.");});};searchBox.append(searchLabel,search,choices,choose,feedback);fields.append(searchBox);
   const liveTimer=state?.timerStates?.find(r=>r.timer_id===t.id);const stamp=x=>Number.isSafeInteger(x)&&x>0?new Date(x).toLocaleString("hu-HU"):"még nincs";
   const why={"game-offline-conflict":"Kategóriafeltétel csak élő adásban használható.","game-unavailable":"Nem érkezett friss, ellenőrzött Twitch-kategória.","game-mismatch":"Az aktuális kategória nem szerepel a listán.","insufficient-messages":"Kevés chatüzenet az aktivitási ablakban.","insufficient-contributors":"Kevés külön résztvevő.","live-required":"Nem igazolt élő adás.","quiet-hours":"Csendes időszak.","cooldown":"Várakozási idő.","budget-exhausted":"Küldési keret elfogyott."};
   if(liveTimer?.last_reason)box.append(make("p","Utolsó eredmény: "+(why[liveTimer.last_reason]||liveTimer.last_reason),"note"));
   box.append(make("p",liveTimer?"Aktív kiadás: következő időpont "+stamp(liveTimer.next_due_at)+" · utolsó feldolgozás "+stamp(liveTimer.last_processed_at)+" · utolsó siker "+stamp(liveTimer.last_success_at):"Nincs futási állapot. Az engedélyezés és mentés után aktiválni kell.","note"));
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
 document.addEventListener("chatbot-status",render);
 new MutationObserver(()=>{add.disabled=!loaded||(()=>{try{return getDraft().timers.length>=30;}catch{return true;}})();}).observe($("status"),{childList:true,subtree:true});
})();

/* First-run guide and beginner shortcuts; all editing remains draft-only. */
(function initBeginnerGuide(){
 const make=(tag,label,cls)=>{const n=document.createElement(tag);if(label)n.textContent=label;if(cls)n.className=cls;return n;};
 const button=(label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;return b;};
 const go=id=>{const el=$(id);if(!el)return;el.click();el.focus();};
 const guide=make("section","","bot-panel beginner-panel");guide.id="bot-getting-started";guide.append(make("h2","Első lépések"),make("p","A SANCI bot külön Twitch-fiókkal működik. A mentés és a szimuláció nem küld üzenetet. Az éles működéshez mind a négy lépést végezd el.","note"));
 const steps=make("ol","","beginner-steps"),summary=make("p","Állapot betöltése…","beginner-status");guide.append(summary,steps);
 $("connection").closest(".bot-panel").before(guide);
 function renderGuide(){
  steps.replaceChildren();if(!loaded||!state)return;
  const owner=state.broadcaster?.status==="connected",bot=owner&&state.bot?.status==="connected"&&state.bot?.channel_id===state.broadcaster?.id,sub=bot&&state.subscription?.status==="enabled"&&state.inboxConfigured===true;
  const active=state.activeRevision!==null&&state.paused===false&&sub,ready=active&&state.activeRevision===revision&&!dirty();
  summary.textContent=ready?"A mentett kiadás aktívként szerepel. Ez nem igazolja a Twitch aktuális elérhetőségét.":active?"Egy korábbi kiadás aktív. Az új piszkozat csak mentés és aktiválás után lép életbe.":state.paused&&state.activeRevision!==null?"A chatbot szünetel.":"A chatbot még nem fut élesben.";
  const link=make("a","Twitch-fiók kezelése","action");link.href="/admin/twitch";
  const connect=button("Botfiók csatlakoztatása",()=>go("connect"));connect.disabled=$("connect").disabled;
  const subscribe=button("Chatkapcsolat létrehozása",()=>go("subscribe"));subscribe.disabled=$("subscribe").disabled;
  const edit=button("Parancs kiválasztása",()=>go("bot-commands-tab"));const activate=button("Éles bekapcsolás",()=>go("activate"));activate.disabled=$("activate").disabled;
  for(const [ok,title,detail,action] of [
   [owner,"1. Csatorna összekapcsolása",owner?"A csatornafiók kapcsolt állapotban van: "+state.broadcaster.login:"A saját streamerfiókoddal csatlakozz. Ez nem a külön botfiók.",link],
   [bot,"2. Külön botfiók beállítása",bot?"Botfiók: "+state.bot.bot_login:"A Twitch belépésnél a külön botfiókot válaszd. A saját csatornádon adj neki moderátor vagy channel:bot hozzáférést.",connect],
   [sub,"3. Chatkapcsolat ellenőrzése",sub?"A tárolt EventSub állapot engedélyezett.":"A chat-eseménykapcsolat szükséges. Ha ellenőrzésre vár vagy megszakadt, a Diagnosztika fülön találod a teendőket.",subscribe],
   [ready,"4. Szerkesztés, mentés, próba és aktiválás",ready?"A legutóbbi mentett kiadás aktív.":"Adj hozzá egy parancsot, próbáld ki, mentsd, majd külön aktiváld. A változtatások nem kerülnek automatikusan élesbe.",edit]
  ]){const li=make("li","","beginner-step");li.dataset.done=String(ok);li.append(make("strong",ok?"Kész · "+title:title),make("p",detail),action);if(action===edit)li.append(activate);steps.append(li);}
  if(!state.connectionAvailable||!state.inboxConfigured)summary.append(document.createTextNode(" A szerveroldali kapcsolat vagy titkosított eseményfeldolgozás nincs teljesen konfigurálva."));
 }
 const cmdPanel=$("commands").closest(".bot-panel"),starter=make("section","","beginner-panel command-starter");starter.append(make("h3","Kész parancssablonok"),make("p","Válassz egy kiindulópontot. A parancs a piszkozatba kerül, a Twitchre csak aktivált kiadásból küldhet.","note"));
 const presets=[
  ["szia","Köszönés","Szia, {{user.display_name}}! Köszönöm, hogy benéztél.","Közösség"],
  ["szabaly","Chat szabályai","Legyünk egymással tiszteletteljesek, ne spameljünk, és segítsük az új nézőket!","Közösség"],
  ["jatek","Jelenlegi játék","Most ezt játsszuk: {{stream.game}}.","Adás","live"],
  ["uptime","Adás hossza","Az adás {{stream.uptime}} másodperce tart.","Adás","live"],
  ["web","Weboldal","További információ: {{site.url}}","Csatorna"],
  ["csatorna","Csatorna neve","Üdv a(z) {{channel.name}} csatornán!","Csatorna"]
 ];
 const presetGrid=make("div","","beginner-preset-grid");const presetButtons=[];
 for(const [trigger,title,template,category,availability] of presets){const b=button(title,()=>{try{if(!loaded)return;const d=getDraft(),used=new Set(d.commands.flatMap(c=>[c.trigger,...(c.aliases||[])].map(x=>String(x).toLowerCase().replace(/^!/, ""))));if(d.commands.length>=200||used.has(trigger))return notice("Ez a parancsnév már foglalt, vagy elérted a 200 parancsos korlátot.");d.commands.push({id:crypto.randomUUID(),trigger,template,category,enabled:true,availability:availability||"always",globalCooldownSeconds:15,userCooldownSeconds:30});setDraft(d);notice("Sablon hozzáadva: "+d.prefix+trigger+" · még nincs mentve.");}catch{notice("Érvénytelen JSON.");}});b.append(make("small","!"+trigger));b.disabled=true;presetButtons.push(b);presetGrid.append(b);}starter.append(presetGrid);
 const cheats=make("details","","beginner-details");cheats.append(make("summary","Mit jelentenek a változók?"),make("p","{{user.display_name}} – a kérdező neve. {{stream.game}} – az aktuális, frissen igazolt kategória; {{stream.uptime}} – az adás hossza másodpercben. {{channel.name}} – a frissen ellenőrzött csatornanév. {{site.url}} – az igazolt webhelycím. {{command.count}} – az aktív kiadásból az utóbbi 7 napban igazolt korábbi küldések száma. Ha az adat nem igazolható, a bot nem talál ki értéket.","note"));starter.append(cheats);$("commands").before(starter);

 // Local-only file import, explicit format and preview. No third-party HTTP.
 const importer=make("details","","beginner-details");importer.id="command-migration";importer.append(make("summary","Parancsok áthozása Nightbotból vagy StreamElementsből"),make("p","Csak saját JSON-fájl. A Nightbot dokumentált egyéni parancslistája vagy az alább ismertetett helyi StreamElements JSON-formátum. Az import előnézete nem küld adatot a szolgáltatóknak.","note"));
 const source=make("select");source.id="bot-import-source";const srcLabel=make("label","Forrás");srcLabel.htmlFor=source.id;for(const [v,t] of [["nightbot","Nightbot – egyéni parancsok JSON"],["streamelements","StreamElements – helyi JSON lista"]]){const opt=make("option",t);opt.value=v;source.append(opt);}
 const file=make("input");file.type="file";file.accept=".json,application/json";file.id="bot-import-file";const fileLabel=make("label","JSON-fájl (legfeljebb 64 KiB)");fileLabel.htmlFor=file.id;
 const help=make("details");help.append(make("summary","Milyen JSON-formátum szükséges?"),make("p",`Nightbot: {status:200, commands:[{name:"!hello", message:"Szia $(user)", coolDown:10, userLevel:"everyone"}]}. StreamElements helyi lista: [{command:"hello", response:"Szia $(sender)", accessLevel:100, cooldown:10, userCooldown:0, aliases:[]}]. Nem hivatalos StreamElements exportformátum. A nem megfelelő vagy dinamikus, külső műveleteket tartalmazó rekordok kimaradnak.`,"note"));
 const results=make("div","","migration-results");results.id="bot-import-results";results.setAttribute("role","status");let pending=null,request=0;
 const apply=button("Ellenőrzött parancsok hozzáadása",async()=>{if(!pending||!loaded)return;const selected=pending;try{const module=await import("/admin-chatbot-import.js?v=1");if(pending!==selected)return;const current=getDraft(),r=module.previewChatbotCommandImport(selected.source,selected.text,current);if(!r.ok||r.counts.ready!==selected.ready||JSON.stringify(r.rows)!==selected.rows){pending=null;apply.disabled=true;return notice("A piszkozat megváltozott; készíts új előnézetet.");}current.commands.push(...r.commands);pending=null;apply.disabled=true;setDraft(current);results.textContent=r.counts.ready+" kikapcsolt parancs hozzáadva. Ellenőrizd a válaszokat, engedélyezd, majd mentsd.";notice("Import a piszkozatba, nincs éles módosítás.");}catch{notice("Az import nem sikerült.");}});apply.id="bot-import-apply";apply.disabled=true;
 const preview=button("Import előnézete",async()=>{const token=++request;pending=null;apply.disabled=true;results.replaceChildren();const selected=file.files[0];if(!loaded||!selected||selected.size>65536){results.textContent="Válassz legfeljebb 64 KiB méretű JSON-fájlt.";return;}try{const selectedSource=source.value,txt=await selected.text(),module=await import("/admin-chatbot-import.js?v=1");if(token!==request)return;const r=module.previewChatbotCommandImport(selectedSource,txt,getDraft());if(!r.ok){results.textContent=r.message;return;}results.append(make("strong",r.counts.ready+" átvehető (kikapcsolt állapotban) · "+r.counts.skipped+" kihagyva"));const list=make("ul");for(const row of r.rows){const li=make("li",String(row.trigger||("#"+(row.index+1)))+" · "+row.reason+(row.warnings.length?" · "+row.warnings.join(" · "):""));list.append(li);}results.append(list);for(const warning of r.warnings||[])results.append(make("p",warning,"note"));const normalized=make("details");normalized.append(make("summary","Átalakított válaszok és feltételek"));for(const cmd of r.commands){const card=make("div","","bot-card");card.append(make("strong","!"+cmd.trigger+(cmd.aliases?.length?" · alias: "+cmd.aliases.join(", "):"")),make("p",cmd.template||""),make("p","Várakozás: "+cmd.globalCooldownSeconds+" mp / nézőnként "+cmd.userCooldownSeconds+" mp · "+(cmd.roles?.anyOf?.join(", ")||"minden néző"),"note"));normalized.append(card);}results.append(normalized);pending={source:selectedSource,text:txt,ready:r.counts.ready,rows:JSON.stringify(r.rows)};apply.disabled=!r.counts.ready;}catch{if(token===request)results.textContent="A JSON nem olvasható vagy az importáló nem elérhető.";}});preview.id="bot-import-preview";preview.disabled=true;
 const invalidate=()=>{request++;pending=null;apply.disabled=true;results.textContent="Az előnézetet újra kell készíteni.";};source.onchange=file.onchange=invalidate;
 importer.append(srcLabel,source,fileLabel,file,help,preview,apply,results);starter.after(importer);
 const sim=$("result"),simSummary=make("div","A szimuláció még nem futott.","beginner-status");simSummary.id="bot-result-summary";simSummary.setAttribute("role","status");sim.before(simSummary,make("p","A teszt mintafiókkal és tesztadatokkal fut. Nem küld üzenetet, nem használ éles pontokat vagy élő adásadatokat.","note"));
 sim.addEventListener("chatbot-simulation-complete",e=>{simSummary.replaceChildren();if(e.detail.snapshot!==$("draft").value){simSummary.textContent="A teszt egy korábbi piszkozatot értékelt. Futtasd újra a szimulációt.";return;}const r=e.detail.result,c=r.command;if(c?.status==="ready")simSummary.append(make("strong","A parancs válaszolna"),make("p",c.intent?.message||"Nincs chatválasz."));else simSummary.append(make("strong","A parancs nem küldene választ"),make("p",explain(c?.reason,"Nincs értékelhető parancs.")));if(Array.isArray(r.flows))simSummary.append(make("p",r.flows.length+" folyamat külön próbaindítással értékelve (nem az üzenet automatikus találatai). A részleteket az alábbi technikai eredmény mutatja."));});
 const refresh=()=>{renderGuide();preview.disabled=!loaded;presetButtons.forEach(b=>b.disabled=!loaded);};document.addEventListener("chatbot-status",refresh);$("draft").addEventListener("chatbot-draft-changed",()=>{refresh();if(pending)invalidate();});$("draft").addEventListener("input",()=>{renderGuide();if(pending)invalidate();});
 // Loading and saving controls may be updated after a status event; observe only the stable status text.
 new MutationObserver(refresh).observe($("status"),{childList:true,subtree:true});refresh();
})();
