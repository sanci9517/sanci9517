"use strict";
const $=id=>document.getElementById(id);
let managedRelease=null;
let publicCatalogueUi=null,publicCatalogueAuthorized=false,publicCatalogueSuspended=false;
let revision=0,loaded=false,state,savedModeration=false,savedDraftSnapshot="",saving=false,loading=false;
let portableSync=()=>{},starterSync=()=>{},communityQueueSync=()=>{},simulatorUi=null;
let commandArgumentUi=null,commandArgumentAuthorized=false,commandArgumentSuspended=false;
function argumentContext(id){
 if(!loaded||!commandArgumentAuthorized||commandArgumentSuspended||saving||loading)return null;
 try{const d=getDraft(),selected=d.commands.filter(c=>c?.id===id);if(selected.length!==1||typeof d.prefix!=="string"||selected[0].trigger.includes(" "))return null;
  return {snapshot:revision+"\n"+$("draft").value,command:selected[0],prefix:d.prefix};
 }catch{return null;}
}
function applyArgumentPolicy(id,initial,policy){
 if(argumentContext(id)?.snapshot!==initial.snapshot)return false;
 try{const d=getDraft(),c=d.commands.find(c=>c.id===id);
  if(policy!==undefined&&d.timers?.some(t=>t.enabled&&t.rotation?.items?.some(item=>item.kind==="command"&&item.value===id))){notice("Ez a parancs egy engedélyezett időzítő hivatkozása. Előbb szüntesd meg a hivatkozást vagy tiltsd le az időzítőt; annak nincs nézői paramétere.");return false;}
  if(policy===undefined)delete c.argumentPolicy;else c.argumentPolicy=policy;setDraft(d);return true;
 }catch{return false;}
}

const dirty=()=>loaded&&$("draft").value!==savedDraftSnapshot;
const messages={
 REVISION_CONFLICT:"Valaki időközben mentette a piszkozatot. Ellenőrizd a saját módosításaidat; a hordozható export csak a támogatott elemeket őrzi meg. Ezután töltsd újra a mentett kiadást.",
 CHATBOT_CONNECTION_NOT_READY:"Előbb csatlakoztasd a csatornatulajdonost és a külön botfiókot.",
 CHATBOT_SUBSCRIPTION_NOT_READY:"A Twitch még nem igazolta a chatkapcsolatot. Ellenőrizd az Áttekintést és a Diagnosztikát.",
 CHATBOT_PROVIDER_EVENT_NOT_READY:"A kiválasztott Twitch-esemény még nem aktív, vagy hiányzik a hozzáférése.",
 CHATBOT_STORAGE_UNAVAILABLE:"A chatbot háttérszolgáltatása átmenetileg nem elérhető. Próbáld később; a piszkozatod megmarad.",
 CHATBOT_TIMER_UNSUPPORTED_ACTION:"Az időzítő egyik beállítása nem futtatható élesben. Ellenőrizd a feltételeket és a hivatkozott parancsot.",
 CHATBOT_FLOW_UNSUPPORTED_ACTION:"Az automatizáció egyik művelete csak próbában támogatott.",
 CHATBOT_FLOW_UNSUPPORTED_VARIABLE:"Az automatizáció nem használhatja ezt a változót élesben.",
 COMMAND_DISABLED:"A parancs ki van kapcsolva a piszkozatban.",COMMAND_UNKNOWN:"Nincs ilyen parancs a piszkozatban.",NO_COMMAND:"Ez nem parancs; ellenőrizd a kezdőjelet.",
 ROLE_DENIED:"A kiválasztott nézői szerepkör nem jogosult.",AVAILABILITY_DENIED:"A parancs más adásállapothoz van beállítva.",
 ARGUMENT_POLICY_DENIED:"A megadott paraméterek száma, típusa vagy tartománya nem felel meg a parancs feltételeinek.",INVALID_ARGUMENT_POLICY:"A parancs paraméterfeltétele vagy válaszváltozója érvénytelen.",
 TEMPLATE_VARIABLE_UNAVAILABLE:"A válaszhoz szükséges adat nem érhető el ebben az állapotban.",POINTS_INSUFFICIENT:"A tesztnézőnek nincs elég SANCI pontja.",
 GLOBAL_COOLDOWN:"A parancs várakozási időn belül van.",USER_COOLDOWN:"A néző várakozási időn belül van.",
 BOT_PAUSED:"A bot szünetel.",BUDGET_EXHAUSTED:"A biztonságos küldési keret elfogyott.",INVALID_TIMERS:"Az időzítők egyik beállítása hibás.",
 INVALID_FLOWS:"Egy automatizáció érvénytelen. Ellenőrizd a folyamatjelzéseket.",TRIGGER_CONFLICT:"Két parancs vagy alias neve megegyezik.",
 INVALID_TRIGGER:"A parancs neve nem megfelelő. Egy vagy pontosan két ASCII szó használható.",
 INVALID_PUBLIC_AGGREGATE_COMMAND:"A nyilvános követő- és feliratkozószám csak ingyenes szöveges válaszban használható.",
 INVALID_SUBCOMMAND:"Az alparancs ingyenes szöveges válasz lehet, alias, paraméter vagy művelet nélkül.",SUBCOMMAND_DEPENDENCY_UNSUPPORTED:"Az alparancs nem hivatkozható időzítőből vagy automatizációs parancsból.",
 DRAFT_TOO_LARGE:"A beállítások összmérete túl nagy.",INVALID_DRAFT:"Nem megfelelő SANCI-piszkozat.",
 TEMPLATE_INVALID:"A válaszban hibás vagy ismeretlen változó található."
};
function explain(code,fallback=""){return (Object.hasOwn(messages,code)?messages[code]:fallback||code||"Ismeretlen hiba.")+(Object.hasOwn(messages,code)?" ("+code+")":"");}
function syncDraftState(){
 const changed=dirty(),label=$("draft-indicator");if(label){label.textContent=!loaded?"Betöltés…":changed?"Nincs mentve · az éles kiadás változatlan":managedRelease?.available&&managedRelease.active&&managedRelease.activeRevision===revision?"Mentve · egyezik a központi bot engedélyezett kiadásával":state?.activeRevision===revision&&!state?.paused?"Mentve · egyezik a saját bot aktív kiadásával":revision?"Mentve · külön aktiválható":"Még nincs mentett kiadás";label.dataset.dirty=String(changed);}
 $("activate").disabled=!loaded||saving||loading||changed||!state?.activationAvailable;$("save").disabled=!loaded||saving||loading;$("add").disabled=!loaded||saving||loading;for(const control of $("commands").querySelectorAll('[data-command-field="publicListed"]'))control.disabled=!loaded||saving||loading||!publicCatalogueAuthorized||control.dataset.counterBound==="true";portableSync();starterSync();communityQueueSync();simulatorUi?.sync();publicCatalogueUi?.sync();
}
const empty=()=>({prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}});
function notice(text){$("status").textContent=text;}
function getDraft(){return JSON.parse($("draft").value);}
function setDraft(d){$("draft").value=JSON.stringify(d,null,2);renderCommands();$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}
/* Local reply examples only: command runtime remains authoritative. */
const commandVariables=[
 ["Néző és bemenet","user.display_name","Néző neve","TesztNéző","Az üzenetet küldő néző megjelenített neve."],
 ["Néző és bemenet","user.follow_age","Saját követési idő","3 nap","Kizárólag a kérdező saját követésének időtartama, külön adatközlési engedéllyel és igazolt követőolvasási joggal. Szintetikus minta."],
 ["Néző és bemenet","user.login","Néző Twitch-felhasználóneve","tesztnezo","A hitelesített üzenet felhasználóneve, nem a megjelenített név; hiányakor nincs válasz."],
 ["Néző és bemenet","user.id","Néző Twitch-azonosítója","102","A hitelesített küldő natív Twitch-azonosítója."],
 ["Néző és bemenet","user.roles","Néző Twitch-szerepei","viewer, moderator","A hitelesített Twitch-badge szerepek angol azonosítói, nem webhely-admin jogok."],
 ["Néző és bemenet","args.count","Paraméterek száma","2","A teljes parancs utáni bemenet szavainak száma; üresen 0."],
 ["Néző és bemenet","args.mention","Első @felhasználónév @ nélkül","mintanezo","Csak az első, érvényes @login alakból; nem ellenőrzött fiók, hiányzó vagy hibás alaknál nincs válasz."],
 ["Néző és bemenet","args.text","Teljes megadott szöveg","pizza | burger","A parancs utáni teljes szöveg. A minta nem a tényleges nézői bemenet."],
 ...Array.from({length:10},(_,i)=>["Néző és bemenet","args["+i+"]","Paraméter "+(i+1),"példa"+(i+1),"A parancs utáni "+(i+1)+". szó; hiányzó paraméternél nincs válasz."]),
 ["Csatorna és adás","channel.id","Saját csatorna Twitch-azonosítója","100","A hitelesített adáscsatorna natív Twitch-azonosítója."],
 ["Néző és bemenet","command.invoked","Beírt parancs vagy alias","parancs","A ténylegesen meghívott parancs neve, prefix nélkül; összetett parancsnál mindkét szó."],
 ["Dátum és idő","clock.utc_date","UTC dátum","2026-03-29","A hitelesített chatüzenet UTC dátuma (ÉÉÉÉ-HH-NN)."],
 ["Dátum és idő","clock.utc_time","UTC pontos idő","01:30:00","A hitelesített chatüzenet UTC ideje, másodpercpontosan."],
 ["Dátum és idő","clock.utc_iso","UTC ISO időbélyeg","2026-03-29T01:30:00.000Z","A hitelesített chatüzenet teljes UTC időbélyege."],
 ["Dátum és idő","clock.unix_seconds","Unix idő (másodperc)","1774747800","A hitelesített chatüzenet Unix ideje másodpercben."],
 ["Dátum és idő","clock.budapest_date","Budapesti dátum","2026-03-29","Europe/Budapest időzóna, téli/nyári időszámítás szerint."],
 ["Dátum és idő","clock.budapest_time","Budapesti pontos idő","03:30:00","Europe/Budapest időzóna, téli/nyári időszámítás; hiányzó időbélyegnél nincs válasz."],
 ["Dátum és idő","time.until","Visszaszámlálás egy időpontig","1 nap","Rögzített UTC időpont vagy egy nézői ISO paraméter, pl. 2027-01-01T00:00:00Z. Lejárt cél esetén ezt jelzi. A hitelesített chatüzenet idejéből számít."],
 ["Dátum és idő","time.since","Eltelt idő egy időpont óta","még nem kezdődött","Rögzített UTC időpont vagy egy nézői ISO paraméter; a jövőbeli kezdést külön jelzi. Nem a feldolgozás időpontja."],
 ["Csatorna és adás","channel.name","Csatorna neve","TesztCsatorna","Frissen ellenőrzött csatornanév."],
 ["Csatorna és adás","channel.followers","Nyilvános követőszám","1234","Csak külön engedélyezett, legfeljebb 5 perces tárolt minta. A parancs nem kér le Twitch-adatot; a szám itt szintetikus minta."],
 ["Csatorna és adás","channel.subscribers","Nyilvános feliratkozószám","56","Csak külön engedélyezett és jogosultsággal ellenőrzött, legfeljebb 5 perces tárolt minta. A szám itt szintetikus."],
 ["Csatorna és adás","stream.game","Jelenlegi játék","Tesztjáték","Csak frissen igazolt élő adásban érhető el."],
 ["Csatorna és adás","stream.title","Aktuális adás címe","Tesztadás címe","A saját frissen igazolt élő Twitch-adás címe; változáskor nincs elavult válasz."],
 ["Csatorna és adás","stream.category_id","Aktuális Twitch-kategória azonosítója","123","A saját frissen igazolt élő adás natív kategóriaazonosítója; nem játék címe."],
 ["Csatorna és adás","stream.uptime","Adáshossz (másodperc)","5400","Csak frissen igazolt élő adásban érhető el."],
 ["Csatorna és adás","stream.uptime_human","Adáshossz (olvasható)","1 óra 30 perc","Csak frissen igazolt élő adásban érhető el."],
 ["Csatorna és adás","schedule.next","Következő tervezett adás","2030. 01. 05. 18:00 (Budapest) · Tesztadás","Twitch-menetrend; hiányzó igazolt menetrendhez biztonságos tájékoztatás."],
 ["Csatorna és adás","site.url","Weboldal címe","https://example.test/","Ellenőrzött HTTPS-webhelycím."],
 ["Pontok és aktivitás","points.balance","Néző saját pontegyenlege","25","A hitelesített küldő saját SANCI-egyenlege. Közös botnál engedélyezett pontszabály és kész szolgáltatás szükséges. A válasz nyilvános chatben jelenhet meg. Ha az egyenleg nem érhető el, nincs válasz; a parancs nem von le pontot."],
 ["Parancstár","commands.public","Nyilvános nézői parancsok","!info, !menetrend","Csak az éles kiadásban nyilvánosnak jelölt, ingyenes, szerepkör nélküli szöveges parancsok nevei. Legfeljebb 350 karakter, a kimaradó darabszám jelölésével. Ez szemléltető minta."],
 ["Pontok és aktivitás","command.count","Korábbi sikeres küldések","3","Az aktív kiadás igazolt korábbi küldései: közös botnál 48 óra, saját botnál 7 nap. Nem élettartam-számláló."],
 ["Mini-játékok","random.choice","Véletlen választás","pizza","2–10 különböző, | jellel elválasztott lehetőség szükséges; például pizza | burger."],
 ["Mini-játékok","random.dice","Hatoldalú dobókocka","4","Élesben véletlen 1–6, itt állandó szemléltető minta."],
 ["Mini-játékok","random.number","Véletlen egész szám","7","Két egész szám: minimum maximum; zárt intervallum, maximum 1 000 000 lehetőség, a minta nem valódi sorsolás."],
 ["Számítások","math.add","Összeadás","8","Két egész szám: 3 5. Bemenet és eredmény ±1 milliárd."],
 ["Számítások","math.sub","Kivonás","-2","Két egész szám: 3 5. Bemenet és eredmény ±1 milliárd."],
 ["Számítások","math.mul","Szorzás","15","Két egész szám: 3 5. Az eredmény ±1 milliárdon belül marad."],
 ["Számítások","math.div","Osztás","2.5","Két egész szám: 5 2. Nullával osztás tiltott, legfeljebb 6 tizedesjegy."],
 ["Számítások","text.repeat","Szöveg ismétlése","🎮🎮🎮","Példa: 3 🎮. Ismétlés 1–5, szöveg legfeljebb 80 karakter, szabad paraméterekkel."],
 ["Számítások","math.round","Kerekítés","1.01","Példa: 1.005 2. Első paraméter tizedes szám (ponttal), második 0–6 tizedesjegy, a felezést nullától távolítva kerekíti."],
 ["Szöveg","text.url_encode","URL-kódolás","Szia%20vil%C3%A1g","Példa: Szia világ. Csak szöveg átalakítása, nem nyit meg URL-t, maximum 150 bemeneti és 400 kimeneti karakter."],
 ["Szöveg","text.url_decode","URL-dekódolás","Szia világ","Példa: Szia%20vil%C3%A1g. Hibás kódolásnál nincs válasz, nem nyit meg URL-t."]
];
const commandVariableByName=new Map(commandVariables.map(v=>[v[1],v]));
function localTemplatePreview(text,live,timeTarget){
 const pieces=[];let pos=0,variables=0,missing=[],staticLength=0;
 if(!text.trim())return {error:"Adj meg egy válaszszöveget."};
 while(pos<text.length){const start=text.indexOf("{{",pos),stray=text.indexOf("}}",pos);if(stray>=0&&(start<0||stray<start))return {error:"Hiányzó vagy hibás változóhatároló."};if(start<0){const rest=text.slice(pos);pieces.push(rest);staticLength+=[...rest].length;break;}const literal=text.slice(pos,start);pieces.push(literal);staticLength+=[...literal].length;const end=text.indexOf("}}",start+2);if(end<0)return {error:"Egy változónak hiányzik a záró jele."};const name=text.slice(start+2,end).trim(),item=commandVariableByName.get(name);if(!item)return {error:"Ismeretlen változó: "+name};if(++variables>24)return {error:"Legfeljebb 24 változó használható válaszonként."};if(!live&&name.startsWith("stream.")){missing.push(item[2]);pieces.push("[nem elérhető]");}else if(timeTarget&&["time.until","time.since"].includes(name)&&commandArgumentUi?.renderChatbotTemporal)pieces.push(commandArgumentUi.renderChatbotTemporal(name,Date.UTC(2026,2,29,1,30),timeTarget)??"[nem elérhető]");else pieces.push(item[3]);pos=end+2;}
 if(staticLength>500)return {error:"A válasz statikus része túl hosszú."};
 return {message:pieces.join(""),missing};
}
const commandSelection=new Set();
const commandTags=c=>Array.isArray(c.tags)?c.tags.filter(t=>typeof t==="string"):[];
const commandGroup=c=>typeof c.category==="string"?c.category:"";
const commandFold=s=>String(s??"").trim().toLocaleLowerCase("hu");
function updateCommandListPreview(row,c,prefix){
 const trigger=String(c.trigger??"");
 const marker=typeof prefix==="string"?prefix:"",label=trigger.startsWith(marker)?trigger:marker+trigger;
 const name=row.querySelector(".v3-command-name"),reply=row.querySelector(".v3-command-summary-reply"),status=row.querySelector(".v3-command-summary-state"),access=row.querySelector(".v3-command-summary-access");
 if(!name||!reply||!status||!access)return;
 name.textContent=label;
 reply.textContent=Array.isArray(c.replyPool)?c.replyPool.length+" rögzített véletlen válasz":c.replyMode==="none"?(typeof c.actionRef==="string"&&c.actionRef.startsWith("flow:")?"Kapcsolt feltételes folyamat":"Nincs szöveges válasz"):String(c.template??"").trim()||"Nincs megadott válasz";
 let accessText="Minden néző";
 try{
  const roles=readCommandRoles(c.roles);
  if(roles.anyOf.length||roles.allOf.length||roles.noneOf.length){
   const only=roles.anyOf.length===1&&!roles.allOf.length&&!roles.noneOf.length&&!roles.ownerBypass;
   accessText=only?(commandRoleOptions.find(([value])=>value===roles.anyOf[0])?.[1]||"Szerepkör szerint"):"Szerepkör szerint";
  }
 }catch{accessText="Ellenőrizendő";}
 access.textContent=accessText;
 status.textContent=c.enabled===false?"Kikapcsolt":"Engedélyezett";
 status.dataset.enabled=String(c.enabled!==false);
 const toggle=row.querySelector(".v3-command-open");
 toggle?.setAttribute("aria-label",(toggle.getAttribute("aria-expanded")==="true"?"Részletek bezárása: ":"Részletek: ")+label);
}
function setCommandRowExpanded(row,opened){
 const body=row.querySelector(".v3-command-editor"),toggle=row.querySelector(".v3-command-open");
 if(!body||!toggle)return;
 body.hidden=!opened;toggle.setAttribute("aria-expanded",String(opened));
 toggle.textContent=opened?"Bezárás":"Részletek";
 toggle.setAttribute("aria-label",(opened?"Részletek bezárása: ":"Részletek: ")+row.querySelector(".v3-command-name")?.textContent);
 if(!opened&&body.contains(document.activeElement))toggle.focus();
}
function commandCardIndex(row,c){
 row.dataset.commandId=String(c.id);row.dataset.commandSnapshot=JSON.stringify(c);row.dataset.trigger=String(c.trigger??"");row.dataset.search=[c.trigger,c.template,c.category,...commandTags(c),...(Array.isArray(c.aliases)?c.aliases:[])].join(" ").toLocaleLowerCase("hu");row.dataset.enabled=String(c.enabled!==false);row.dataset.group=commandFold(commandGroup(c));row.dataset.groupLabel=commandGroup(c).trim();row.dataset.tags=JSON.stringify(commandTags(c));row.querySelector(".command-select-item")?.setAttribute("aria-label","Kijelölés: "+String(c.trigger));const chips=row.querySelector(".command-library-chips");if(chips){chips.replaceChildren();for(const name of [commandGroup(c),...commandTags(c)].filter(Boolean)){const pill=document.createElement("span");pill.className="command-library-chip";pill.textContent=name;chips.append(pill);}}
}
function commandVisibleRows(){return [...$("commands").children].filter(row=>!row.hidden);}
function updateCommandSelection(){
 const visible=commandVisibleRows(),ids=new Set(visible.map(row=>row.dataset.commandId));for(const id of commandSelection)if(!ids.has(id))commandSelection.delete(id);
 for(const row of $("commands").children){const checkbox=row.querySelector(".command-select-item");if(checkbox)checkbox.checked=commandSelection.has(row.dataset.commandId);}
 const all=$("command-select-visible"),selectCount=$("command-selected-count"),selected=visible.filter(row=>commandSelection.has(row.dataset.commandId));if(all){all.disabled=!loaded||saving||loading||!visible.length;all.checked=!!visible.length&&selected.length===visible.length;all.indeterminate=selected.length>0&&selected.length<visible.length;}
 if(selectCount)selectCount.textContent=selected.length+" kijelölve a látható "+visible.length+" parancsból.";
 const enable=$("command-bulk-enable"),disable=$("command-bulk-disable"),clear=$("command-selection-clear"),blocked=!loaded||saving||loading;if(enable)enable.disabled=blocked||!selected.some(row=>row.dataset.enabled==="false");if(disable)disable.disabled=blocked||!selected.some(row=>row.dataset.enabled==="true");if(clear)clear.disabled=!selected.length;const metadata=$("command-bulk-metadata-apply");if(metadata)metadata.disabled=blocked||!selected.length;for(const btn of $("commands").querySelectorAll(".command-duplicate"))btn.disabled=blocked||$("commands").children.length>=200;for(const control of $("commands").querySelectorAll('[data-command-field="publicListed"]'))control.disabled=blocked||!publicCatalogueAuthorized||control.dataset.counterBound==="true";updateCommandPolicy();
}
/* Preview a selected policy patch without changing command order, roles, points,
 * templates, aliases, referenced timers or the published revision. */
const commandPolicyFields=[
 ["availability","Elérhetőség","select","always",[["","Ne változzon"],["always","Mindig"],["live","Élő adásban"],["offline","Offline"]]],
 ["globalCooldownSeconds","Globális várakozási idő (mp)","number",0],
 ["userCooldownSeconds","Nézőnkénti várakozási idő (mp)","number",0],
 ["replyMode","Válasz módja","select","chat",[["","Ne változzon"],["chat","Chat"],["reply","Válasz az üzenetre"]]]
];
let commandPolicyPreview=null;
function commandPolicyInputs(){return commandPolicyFields.map(([key])=>$("command-policy-"+key));}
function commandPolicyVisible(){return commandVisibleRows().filter(row=>commandSelection.has(row.dataset.commandId));}
function commandPolicySignature(){return JSON.stringify([commandPolicyVisible().map(row=>row.dataset.commandId).sort(),commandPolicyInputs().map(el=>el.value)]);}
function resetCommandPolicy(message=""){
 commandPolicyPreview=null;const result=$("command-policy-result");if(!result)return;result.replaceChildren();$("command-policy-apply").disabled=true;$("command-policy-status").textContent=message;
}
function updateCommandPolicy(){
 const button=$("command-policy-preview");if(!button)return;
 const blocked=!loaded||saving||loading||!commandPolicyVisible().length;
 button.disabled=blocked||commandPolicyInputs().every(el=>el.value==="");
 if(commandPolicyPreview&&(blocked||commandPolicyPreview.snapshot!==$("draft").value||commandPolicyPreview.signature!==commandPolicySignature()))resetCommandPolicy("Az előnézet már nem aktuális. Kérj újat.");
}
function buildCommandPolicyPreview(){
 resetCommandPolicy();
 const status=$("command-policy-status");
 try{
  if(!loaded||loading||saving)return;
  const snapshot=$("draft").value,d=libraryDraft(),commands=currentLibraryRows(d,commandPolicyVisible()),signature=commandPolicySignature();
  if(!commands.length)return;
  const patch={};
  for(const [key,label,kind,,options] of commandPolicyFields){
   const el=$("command-policy-"+key),raw=el.value;
   if(!el.validity.valid)throw Error(label+": 0 és 86400 közötti egész szám szükséges.");
   if(raw==="")continue;
   if(kind==="number"){if(!/^\d+$/.test(raw)||!Number.isInteger(Number(raw))||Number(raw)>86400)throw Error(label+": 0 és 86400 közötti egész szám szükséges.");patch[key]=Number(raw);}
   else {if(!options.some(([value])=>value&&value===raw))throw Error("Érvénytelen választás: "+label);patch[key]=raw;}
  }
  const changes=[],warnings=[];
  const describe=(key,value)=>{const [,label,kind,fallback,options]=commandPolicyFields.find(f=>f[0]===key),v=value??fallback;return label+": "+(kind==="number"?String(v)+" mp":options.find(([x])=>x===v)?.[1]??(v==="none"?"Nincs válasz":String(v)));};
  for(const c of commands){
   const fields=Object.entries(patch).filter(([key,value])=>value!==(c[key]??commandPolicyFields.find(f=>f[0]===key)[3]));
   if(!fields.length)continue;
   if(fields.some(([key])=>key==="replyMode")&&(typeof c.template!=="string"||!c.template.trim()))throw Error(String(c.trigger)+": nincs szöveges válasz. Előbb egyenként állítsd be; semmi sem módosult.");
   const next={...c,...Object.fromEntries(fields)};
   if((c.pointDropStatusDisclosure||c.rewardStatusDisclosure)&&(next.replyMode!=="reply"||next.availability!=="always"||next.globalCooldownSeconds<5||next.userCooldownSeconds<15))throw Error(String(c.trigger)+": a kötött állapotparancs válaszszabályait a saját paneljén módosítsd.");
   // A referenced own-bot timer cannot use viewer cooldown or a reply-to-message mode,
   // and its own live policy must be compatible. Preview consequences; never rewrite timers.
   for(const t of Array.isArray(d.timers)?d.timers:[]){
    if(!Array.isArray(t?.rotation?.items)||!t.rotation.items.some(i=>i?.kind==="command"&&i.value===c.id))continue;
    const reasons=[];
    if(fields.some(([k])=>k==="userCooldownSeconds")&&next.userCooldownSeconds!==0)reasons.push("nézőnkénti várakozás");
    if(fields.some(([k])=>k==="replyMode")&&next.replyMode!=="chat")reasons.push("üzenetre válaszolás");
    if(fields.some(([k])=>k==="availability")&&next.availability!=="always"&&t.livePolicy!==(next.availability==="live"?"live-only":"offline-only"))reasons.push("eltérő adásállapot");
    if(reasons.length)warnings.push(String(c.trigger)+" → "+String(t.id)+": "+reasons.join(", ")+(t.enabled===true?" (engedélyezett időzítő)":" (kikapcsolt időzítő)"));
   }
   changes.push({id:c.id,trigger:c.trigger,fields:fields.map(([key,value])=>describe(key,c[key])+" → "+describe(key,value))});
   Object.assign(c,Object.fromEntries(fields));
  }
  if(!changes.length){status.textContent="A kijelölt parancsokban nincs tényleges változás.";return;}
  if(JSON.stringify(d).length>65536)throw Error("A módosított piszkozat túl nagy. Egyetlen parancs sem módosult.");
  const result=$("command-policy-result"),make=(tag,msg)=>{const el=document.createElement(tag);el.textContent=msg;return el;};
  result.append(make("strong",changes.length+" parancs változna a "+commands.length+" kijelöltből."));
  const list=make("ul","");for(const change of changes){const item=make("li","");item.append(make("strong",String(change.trigger)),make("p",change.fields.join(" · ")));list.append(item);}result.append(list);
  if(warnings.length){const warning=make("p","Ütközés hivatkozott időzítővel: futtatás előtt ellenőrizd az időzítőt. Az időzítők nem változnak.");warning.className="warn";result.append(warning);const list=make("ul","");for(const warning of warnings)list.append(make("li",warning));result.append(list);}
  commandPolicyPreview={snapshot,signature,draft:d,count:changes.length};$("command-policy-apply").disabled=false;
  status.textContent="Ellenőrizd a módosításokat. Ez nem teljes futtatási vagy aktiválási ellenőrzés.";
 }catch(e){status.textContent=e.message;}
}
function applyCommandPolicy(){
 const pending=commandPolicyPreview;if(!pending)return;
 if(!loaded||saving||loading||pending.snapshot!==$("draft").value||pending.signature!==commandPolicySignature()){
  resetCommandPolicy("Az előnézet már nem aktuális. Kérj újat.");return;
 }
 resetCommandPolicy();commandSelection.clear();setDraft(pending.draft);
 const message=pending.count+" parancs feltételei módosítva a piszkozatban. Még nincs mentve.";
 $("command-policy-status").textContent=message;$("command-policy-status").tabIndex=-1;$("command-policy-status").focus();notice(message);
}
function commandPolicyPanel(){
 const make=(tag,msg)=>{const n=document.createElement(tag);if(msg!==undefined)n.textContent=msg;return n;},panel=make("details");panel.className="command-bulk-policy";
 panel.append(make("summary","Feltételek és várakozási idők kötegelt beállítása"),make("p","Csak a kitöltött mezők módosulnak. A 0 másodperc kikapcsolja az adott várakozást; az üres mező megtartja az eltérő jelenlegi értékeket."));
 const fields=make("div");fields.className="bot-fields";
 for(const [key,title,kind,,options] of commandPolicyFields){
  const label=make("label",title),el=make(kind==="number"?"input":"select");el.id="command-policy-"+key;
  if(kind==="number"){el.type="number";el.min="0";el.max="86400";el.step="1";el.placeholder="Ne változzon";}else for(const [v,t] of options){const opt=make("option",t);opt.value=v;el.append(opt);}
  label.htmlFor=el.id;label.append(el);fields.append(label);el.addEventListener("input",()=>{updateCommandPolicy();});el.addEventListener("change",()=>{updateCommandPolicy();});
 }
 panel.append(fields);const actions=make("div");actions.className="bot-actions";
 for(const [id,title,action] of [["command-policy-preview","Változások előnézete",buildCommandPolicyPreview],["command-policy-apply","Előnézet alkalmazása a piszkozatban",applyCommandPolicy]]){
  const btn=make("button",title);btn.id=id;btn.type="button";btn.disabled=true;btn.onclick=action;actions.append(btn);
 }
 const status=make("p");status.id="command-policy-status";status.className="note";status.setAttribute("role","status");
 const result=make("div");result.id="command-policy-result";result.className="command-policy-result";panel.append(actions,status,result);
 return panel;
}
function commandFacetOptions(select,rows,kind){
 if(!select)return;const labels=new Map();for(const row of rows){const values=kind==="group"?[row.dataset.groupLabel||""]:JSON.parse(row.dataset.tags||"[]");for(const value of values){const key=commandFold(value);if(!labels.has(key))labels.set(key,value||"Nincs csoport");}}
 const options=[["all",kind==="group"?"Minden csoport":"Minden címke"],...[...labels].sort((a,b)=>a[1].localeCompare(b[1],"hu")).map(([k,v])=>["value:"+k,v])],previous=select.value;
 if(JSON.stringify([...select.options].map(o=>[o.value,o.textContent]))===JSON.stringify(options))return;
 select.replaceChildren();for(const [v,t] of options){const o=document.createElement("option");o.value=v;o.textContent=t;select.append(o);}select.value=options.some(([v])=>v===previous)?previous:"all";
}
function libraryDraft(){
 const d=getDraft();if(!d||!Array.isArray(d.commands)||d.commands.length>200||d.commands.some(c=>!c||typeof c.id!=="string")||new Set(d.commands.map(c=>c.id)).size!==d.commands.length)throw Error("Érvénytelen vagy ismételt parancsazonosító a piszkozatban.");return d;
}
function currentLibraryRows(d,rows){
 const live=new Map(d.commands.map(c=>[c.id,c]));
 return rows.map(row=>{const c=live.get(row.dataset.commandId);if(!c||row.dataset.commandSnapshot!==JSON.stringify(c))throw Error("A parancstár változott; nyisd meg újra a listát, majd próbáld újra.");return c;});
}
function applyCommandMetadata(){
 const status=$("command-bulk-status");
 try{
  if(!loaded||saving||loading)return;
  const snapshot=$("draft").value,d=libraryDraft(),selected=commandVisibleRows().filter(row=>commandSelection.has(row.dataset.commandId)),commands=currentLibraryRows(d,selected);
  if(!commands.length)return;
  const mode=$("command-bulk-metadata-mode").value,raw=$("command-bulk-metadata-value").value,value=raw.normalize("NFC").trim(),category=mode==="category",clear=mode==="category-clear";
  if(!["category","category-clear","tag-add","tag-remove"].includes(mode))return;
  if(!clear&&(!value||[...value].length>(category?64:32)||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(raw)))throw Error(category?"Adj meg egy 1–64 karakteres csoportnevet.":"Adj meg egy 1–32 karakteres címkét.");
  const fold=t=>t.normalize("NFC").trim().toLowerCase(),updates=[];
  for(const c of commands){
   if(category||clear){const next=clear?"":value;if(commandGroup(c)!==next)updates.push([c,"category",next]);continue;}
   const old=c.tags??[];if(!Array.isArray(old)||old.length>8||old.some(t=>typeof t!=="string"||!t.trim()||[...t.normalize("NFC")].length>32||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(t))||new Set(old.map(fold)).size!==old.length)throw Error("Érvénytelen címkék: "+c.trigger+". Előbb javítsd a parancsot.");
   let next=old;
   if(mode==="tag-add"&&!old.some(t=>fold(t)===fold(value))){if(old.length>=8)throw Error("A(z) "+c.trigger+" már 8 címkét tartalmaz. Egyetlen parancsot sem módosítottunk.");next=[...old,value];}
   else if(mode==="tag-remove")next=old.filter(t=>fold(t)!==fold(value));
   if(next.length!==old.length)updates.push([c,"tags",next]);
  }
  if(!updates.length){status.textContent="Nincs szükség módosításra. A kijelölt parancsok már megfelelnek a beállításnak.";return;}
  const action=clear?"csoportjának törlése":category?"csoportjának beállítása: "+value:mode==="tag-add"?"címke hozzáadása: "+value:"címke eltávolítása: "+value;
  if(!confirm(updates.length+" kijelölt parancs · "+action+". Csak a piszkozat változik. Folytatod?"))return;
  if(snapshot!==$("draft").value)throw Error("A piszkozat időközben változott; a művelet nem történt meg.");
  for(const [c,k,v] of updates)c[k]=v;
  commandSelection.clear();setDraft(d);status.textContent=updates.length+" parancs rendezve a piszkozatban. Még nincs mentve.";status.tabIndex=-1;status.focus();notice(status.textContent);
 }catch(e){status.textContent=e.message;}
}
function localCommandName(value,prefix,compound=false){
 if(typeof value!=="string"||value.length>66||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)||! /^[!?.#$%&*+:-]$/.test(prefix))return null;
 const clean=value.trim(),bare=clean.startsWith(prefix)?clean.slice(prefix.length):clean,parts=bare.split(/ +/u);
 return (parts.length===1||compound&&parts.length===2)&&parts.every(p=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(p))?parts.join(" ").toLowerCase():null;
}
const localCommandRoot=name=>name.split(" ",1)[0];
const localCommandConflict=(a,b)=>a===b||a.includes(" ")&&localCommandRoot(a)===b||b.includes(" ")&&localCommandRoot(b)===a;
function localCommandTokens(c,prefix){const name=localCommandName(c.trigger,prefix,true),aliases=c.aliases??[];if(!name||!Array.isArray(aliases)||aliases.length>10||name.includes(" ")&&aliases.length)throw Error("Érvénytelen parancsnév vagy alias.");const names=[name,...aliases.map(n=>localCommandName(n,prefix))];if(names.some(n=>!n)||new Set(names).size!==names.length)throw Error("Érvénytelen parancsnév vagy alias.");return names;}
function localSubcommandCheck(d,c){
 const names=localCommandTokens(c,d.prefix),name=names[0];
 if(/\{\{\s*channel\.(?:followers|subscribers)\s*\}\}/u.test(c.template??"")&&((c.pointsCost??0)!==0||c.actionRef!=null||c.replyMode==="none"))throw Error("Nyilvános követő- és feliratkozószám csak ingyenes szöveges válaszban használható.");
 if(d.commands.some(other=>other.id!==c.id&&localCommandTokens(other,d.prefix).some(n=>names.some(x=>localCommandConflict(n,x)))))throw Error("A parancsnév vagy alias már foglalt; az alparancs fő neve sem lehet önálló parancs.");
 if(name.includes(" ")&&((c.pointsCost??0)!==0||c.actionRef!=null||c.replyMode==="none"||c.argumentPolicy!==undefined||/\{\{\s*(?:args\.|args\[|random\.(?:choice|number)|math\.(?:add|sub|mul|div|round)|text\.(?:repeat|url_encode|url_decode))/u.test(c.template??"")||chatbotDraftReferences(d,"command",c.id).length))throw Error("Az alparancs pontos, két szavas, ingyenes szöveges válasz lehet, paraméter, időzítő vagy folyamat nélkül.");
 return name;
}
function duplicateLibraryCommand(row){
 const status=$("command-bulk-status");
 try{
  if(!loaded||saving||loading)return;
  const d=libraryDraft(),[source]=currentLibraryRows(d,[row]);
  if(source.counterBinding||source.counterMutation||source.followAgeDisclosure||(source.pointDropStatusDisclosure||source.rewardStatusDisclosure))throw Error("A külön adatközlési vagy számlálóműveleti engedély nem másolható. Hozz létre új parancsot és engedélyezd külön.");
  if(d.commands.length>=200)throw Error("Legfeljebb 200 parancs lehet.");
  if(typeof d.prefix!=="string"||! /^[!?.#$%&*+:-]$/.test(d.prefix))throw Error("Érvénytelen parancskezdőjel.");
  const used=[];for(const command of d.commands){const names=localCommandTokens(command,d.prefix);if(names.some(n=>used.some(t=>localCommandConflict(n,t))))throw Error("Ismételt parancsnév vagy alias; előbb javítsd a piszkozatot.");used.push(...names);}
  const base=localCommandTokens(source,d.prefix)[0].split(" ");let trigger;
  for(let n=1;n<=201;n++){const suffix="_copy"+(n===1?"":n),candidate=(base.length===2?base[0]+" ":"")+base.at(-1).slice(0,32-suffix.length)+suffix;if(!used.some(t=>localCommandConflict(t,candidate))){trigger=candidate;break;}}
  if(!trigger)throw Error("Nem sikerült szabad parancsnevet találni.");
  const next=structuredClone(source);next.id=crypto.randomUUID();next.trigger=trigger;next.aliases=[];next.enabled=false;delete next.publicListed;
  d.commands.push(next);commandSelection.clear();
  // Reveal and focus the disabled copy; existing unsaved edits and draft order are untouched.
  $("command-search").value="";$("command-enabled-filter").value="all";$("command-group-filter").value="all";$("command-tag-filter").value="all";
  setDraft(d);const copy=[...$("commands").children].find(r=>r.dataset.commandId===next.id);
  if(copy){setCommandRowExpanded(copy,true);const input=copy.querySelector("input:not([type=checkbox])");input?.focus();input?.select();}
  status.textContent=d.prefix+trigger+" · kikapcsolt másolat létrehozva aliasok nélkül. A szűrők alaphelyzetben. Még nincs mentve.";notice(status.textContent);
 }catch(e){if(status)status.textContent=e.message;notice(e.message);}
}
function sortCommandRows(rows){
 const mode=$("command-sort")?.value||"draft",cmp=(a,b)=>a.localeCompare(b,"hu",{sensitivity:"base",numeric:true});
 const sorted=[...rows].sort((a,b)=>{const byTrigger=cmp(a.dataset.trigger,b.dataset.trigger),fallback=Number(a.dataset.order)-Number(b.dataset.order);return mode==="trigger"?byTrigger||fallback:mode==="group"?cmp(a.dataset.groupLabel,b.dataset.groupLabel)||byTrigger||fallback:mode==="enabled"?Number(b.dataset.enabled==="true")-Number(a.dataset.enabled==="true")||byTrigger||fallback:fallback;});
 if(rows.some((row,i)=>row!==sorted[i]))$("commands").append(...sorted);
}
function applyCommandBulk(enabled){
 const status=$("command-bulk-status");try{if(!loaded||saving||loading)return;const snapshot=$("draft").value,d=getDraft();if(!Array.isArray(d.commands)||d.commands.some(c=>!c||typeof c.id!=="string")||new Set(d.commands.map(c=>c.id)).size!==d.commands.length)throw Error("Érvénytelen vagy ismételt parancsazonosító a piszkozatban.");const visible=commandVisibleRows(),selected=visible.filter(row=>commandSelection.has(row.dataset.commandId));const ids=new Set(selected.map(row=>row.dataset.commandId));if(!ids.size)return;
 // Recheck the current draft and filters: a stale visible card cannot approve a different command.
 const live=new Map(d.commands.map(c=>[c.id,c]));if(selected.some(row=>{const c=live.get(row.dataset.commandId);return !c||row.dataset.search!==[c.trigger,c.template,c.category,...commandTags(c),...(Array.isArray(c.aliases)?c.aliases:[])].join(" ").toLocaleLowerCase("hu")||row.dataset.enabled!==String(c.enabled!==false);}))throw Error("A parancstár változott; töltsd újra a listát, majd jelöld ki újra a parancsokat.");
 const changed=d.commands.filter(c=>ids.has(c.id)&&(c.enabled!==false)!==enabled);if(!changed.length)return;const action=enabled?"engedélyezed":"kikapcsolod";if(!confirm("A kijelölt "+changed.length+" parancsot "+action+" a piszkozatban? Az aktív kiadás változatlan marad. A mentés és aktiválás külön művelet."))return;if(snapshot!==$("draft").value)throw Error("A piszkozat időközben változott; a művelet nem történt meg.");
 for(const c of changed)c.enabled=enabled;commandSelection.clear();setDraft(d);status.textContent=changed.length+" parancs "+(enabled?"engedélyezve":"kikapcsolva")+" a piszkozatban. Még nincs mentve.";status.tabIndex=-1;status.focus();notice(status.textContent);
 }catch(e){if(status)status.textContent=e.message;}}

function addVariablePicker(row,reply,command){
 const make=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
 const panel=make("details","","command-variables");panel.append(make("summary","Válaszépítő · dinamikus adatok és előnézet"));
 const fields=make("div","","command-variable-controls"),label=make("label","Válaszba illeszthető adat"),select=make("select");const groups=new Map();for(const [group,name,title] of commandVariables){let optgroup=groups.get(group);if(!optgroup){optgroup=make("optgroup");optgroup.label=group;groups.set(group,optgroup);select.append(optgroup);}const option=make("option",title);option.value=name;optgroup.append(option);}label.append(select);
 const insert=make("button","Beillesztés a kurzorhoz");insert.type="button";const description=make("p",undefined,"note");const status=make("p",undefined,"note");status.setAttribute("role","status");
 const context=make("label","Minta adásállapota"),live=make("select");for(const [v,t] of [["live","Élő adás (minta)"],["offline","Offline (minta)"]]){const o=make("option",t);o.value=v;live.append(o);}live.value=command.availability==="offline"?"offline":"live";context.append(live);fields.append(label,insert,context);
 const example=make("div","","command-variable-example");example.setAttribute("aria-live","polite");const draw=()=>{example.replaceChildren(make("strong","Szemléltető válasz · helyi minta"));const r=localTemplatePreview(reply.value,live.value==="live",command.timeTarget);if(r.error)example.append(make("p",r.error,"warn"));else {example.append(make("p",r.message));if(r.missing.length)example.append(make("p","A mintában hiányzó adat: "+r.missing.join(", ")+". Valódi futáskor ilyen esetben nincs válasz.","warn"));if([...r.message].length>500)example.append(make("p","A minta kifejtett válasza meghaladja az 500 karaktert.","warn"));}example.append(make("p","Nem ellenőrzi a jogosultságokat, várakozási időt, valódi adatokat vagy az aktív kiadást. A teljes próbához használd a Kipróbálás gombot.","note"));};
 const updateDescription=()=>{const v=commandVariableByName.get(select.value);description.textContent="{{"+v[1]+"}} · "+v[4]+" Mintaérték: "+v[3];};
 let start=reply.value.length,end=start;const remember=()=>{start=reply.selectionStart??reply.value.length;end=reply.selectionEnd??start;};for(const event of ["select","keyup","pointerup","blur","input"])reply.addEventListener(event,remember);
 insert.onclick=()=>{if(select.value==="user.follow_age"){status.textContent="A saját követési időt a külön adatközlési panelben állítsd be.";return;}const token="{{"+select.value+"}}",value=reply.value;const a=Math.min(start,value.length),b=Math.min(end,value.length),next=value.slice(0,a)+token+value.slice(b);if(next.length>reply.maxLength){status.textContent="A mező elérte a megengedett hosszt.";return;}if((next.match(/{{/g)||[]).length>24){status.textContent="Legfeljebb 24 változó használható.";return;}try{const current=getDraft(),stored=current.commands.find(c=>c.id===command.id);if(!stored||(stored.template??"")!==value){status.textContent="A piszkozat időközben változott. Ellenőrizd a válaszszöveget.";return;}reply.value=next;reply.dispatchEvent(new Event("change"));if(getDraft().commands.find(c=>c.id===command.id)?.template!==next){reply.value=value;status.textContent="A piszkozat időközben változott. A beillesztés nem történt meg.";return;}reply.focus();reply.setSelectionRange(a+token.length,a+token.length);remember();status.textContent="Adat beillesztve a piszkozatba.";draw();}catch{status.textContent="Érvénytelen piszkozat; a beillesztés nem történt meg.";}};
 select.onchange=updateDescription;live.onchange=draw;reply.addEventListener("input",draw);reply.addEventListener("change",draw);panel.append(fields,description,status,example);row.append(panel);updateDescription();draw();
}
/* The role predicate mirrors the existing backend schema only. Local examples
 * never confer a role, query Twitch, or imply actual runtime eligibility. */
const commandRoleOptions=[["viewer","Néző"],["owner","Csatornatulajdonos"],["moderator","Moderátor"],["subscriber","Feliratkozó"],["vip","VIP"],["founder","Alapító"]];
const commandRoleGroups=[["anyOf","Legalább egy (VAGY)"],["allOf","Mind szükséges (ÉS)"],["noneOf","Egyik sem lehet (kizárás)"]];
function readCommandRoles(raw){
 if(raw===undefined)raw={};
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["anyOf","allOf","noneOf","ownerBypass"].includes(k))||raw.ownerBypass!==undefined&&typeof raw.ownerBypass!=="boolean")throw Error("A szerepkörszabály formátuma érvénytelen.");
 const out={anyOf:[],allOf:[],noneOf:[],ownerBypass:raw.ownerBypass===true};
 for(const [key] of commandRoleGroups){const roles=raw[key]===undefined?[]:raw[key];if(!Array.isArray(roles)||roles.some(r=>!commandRoleOptions.some(([v])=>v===r))||new Set(roles).size!==roles.length)throw Error("Ismeretlen vagy ismétlődő szerepkör. Javítsd a haladó JSON-ban.");out[key]=commandRoleOptions.map(([v])=>v).filter(v=>roles.includes(v));}
 return out;
}
function commandRoleConflict(r){return r.allOf.some(v=>r.noneOf.includes(v))?"Ugyanaz a szerepkör egyszerre kötelező és kizárt.":r.anyOf.length&&r.anyOf.every(v=>r.noneOf.includes(v))?"Minden választható szerepkör ki van zárva.":"";}
function commandRoleMatches(r,roles){return r.ownerBypass&&roles.includes("owner")||r.allOf.every(v=>roles.includes(v))&&(!r.anyOf.length||r.anyOf.some(v=>roles.includes(v)))&&r.noneOf.every(v=>!roles.includes(v));}
/* References are resolved by exact immutable IDs in the current draft; even
 * disabled entries are retained until their owners explicitly remove/rebind them. */
function chatbotDraftReferences(d,kind,id){
 if(!Array.isArray(d?.commands)||!Array.isArray(d?.timers)||!Array.isArray(d?.flows))throw Error("Érvénytelen piszkozat; a hivatkozások nem ellenőrizhetők.");
 const refs=d.flows.filter(f=>f?.trigger?.kind===(kind==="command"?"chat.command":"timer")&&f.trigger.reference===id).map(f=>({kind:"flow",id:f.id,label:"Automatizáció · "+String(f.id),enabled:f.enabled===true}));
 if(kind==="command")for(const t of d.timers)if(Array.isArray(t?.rotation?.items)&&t.rotation.items.some(i=>i?.kind==="command"&&i.value===id))refs.push({kind:"timer",id:t.id,label:"Időzítő · "+String(t.name||t.id),enabled:t.enabled===true});
 return refs;
}
function chatbotEditorElement(tag,text="",cls=""){const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;}
function openChatbotReference(ref){
 try{
  const d=getDraft(),entries=ref.kind==="flow"?d.flows:d.timers;
  const index=entries.findIndex(x=>x?.id===ref.id);
  if(index<0||entries.filter(x=>x?.id===ref.id).length!==1)return notice("A hivatkozás már nem található egyértelműen. Frissítsd a nézetet.");
  if(ref.kind==="timer"){
   $("bot-timers-tab").click();const row=[...document.querySelectorAll(".timer-editor-row")].find(x=>x.dataset.timerId===ref.id);if(!row)return notice("Az időzítő szerkesztőjében ellenőrizd a hivatkozást.");row.open=true;row.scrollIntoView({block:"start"});row.querySelector("summary")?.focus();
  }else{
   $("bot-automation-tab").click();const picker=$("cb-flow-picker");if(!picker)return notice("A folyamat szerkesztőjében ellenőrizd a hivatkozást.");picker.value=String(index);picker.dispatchEvent(new Event("change",{bubbles:true}));$("cb-flow-picker")?.scrollIntoView({block:"center"});$("cb-flow-picker")?.focus();
  }
 }catch(e){notice(e.message||"A hivatkozás nem nyitható meg.");}
}
function chatbotReferencePanel(panel,d,kind,id){
 panel.replaceChildren();
 let refs;try{refs=chatbotDraftReferences(d,kind,id);}catch(e){panel.append(chatbotEditorElement("p",e.message,"warn"));return;}
 if(!refs.length){panel.append(chatbotEditorElement("p","Nincs kapcsolódó időzítő vagy folyamat.","note"));return;}
 panel.append(chatbotEditorElement("p",refs.length+" kapcsolódó elem. Törlés előtt állítsd át vagy távolítsd el a hivatkozásokat (a kikapcsolt elemeket is).","warn"));
 const list=chatbotEditorElement("ul");
 for(const ref of refs){const li=chatbotEditorElement("li"),button=chatbotEditorElement("button","Megnyitás: "+ref.label);button.type="button";button.onclick=()=>openChatbotReference(ref);li.append(button,chatbotEditorElement("small",ref.enabled?"Engedélyezett a piszkozatban":"Kikapcsolt a piszkozatban"));list.append(li);}panel.append(list);
}
function removeChatbotDraftItem(kind,id){
 if(!loaded||loading||saving)return notice("Várd meg a piszkozat betöltését vagy mentését.");
 try{
  const d=getDraft(),key=kind==="command"?"commands":"timers",entries=d[key],refs=chatbotDraftReferences(d,kind,id);
  if(entries.filter(x=>x?.id===id).length!==1)throw Error("A kiválasztott elem már nem található egyértelműen. Frissítsd a nézetet.");
  if(refs.length)throw Error("A törlés blokkolva: "+refs.length+" kapcsolódó elem hivatkozik rá. Előbb szüntesd meg ezeket a hivatkozásokat.");
  const item=entries.find(x=>x.id===id),label=kind==="command"?String(d.prefix)+String(item.trigger):String(item.name||item.id);
  if(!confirm("Törlöd a(z) "+label+" elemet a piszkozatból? A mentett és aktív kiadás nem változik."))return;
  d[key]=entries.filter(x=>x.id!==id);setDraft(d);notice("Az elem törölve a piszkozatból. Mentés és aktiválás külön történik.");
 }catch(e){notice(e.message||"Érvénytelen piszkozat.");}
}
function commandRoleEditor(c,open){
 const editor=chatbotEditorElement("details","","command-roles");editor.open=!!open;
 const summary=chatbotEditorElement("summary","Szerepkörök és jogosultsági próba");editor.append(summary,chatbotEditorElement("p","A nézői szerepkörök a hitelesített Twitch-eseményből származnak. Minden chatelő néző; a tulajdonost a tényleges csatornaazonosító határozza meg. Korlátozás nélkül minden néző megfelel. A beállításokat külön alkalmazd a piszkozathoz.","note"));
 let original;
 try{original=readCommandRoles(c.roles);}catch(e){editor.append(chatbotEditorElement("p",e.message,"warn"));return editor;}
 const controls=new Map(),groups=chatbotEditorElement("div","","command-role-groups");
 for(const [key,title] of commandRoleGroups){const group=chatbotEditorElement("fieldset");group.append(chatbotEditorElement("legend",title));const checks=new Map();for(const [v,label] of commandRoleOptions){const l=chatbotEditorElement("label","","bot-check"),input=chatbotEditorElement("input");input.type="checkbox";input.value=v;input.checked=original[key].includes(v);input.setAttribute("aria-label",title+": "+label);l.append(input,document.createTextNode(label));checks.set(v,input);group.append(l);}controls.set(key,checks);groups.append(group);}
 const ownerLabel=chatbotEditorElement("label","","bot-check"),owner=chatbotEditorElement("input");owner.type="checkbox";owner.checked=original.ownerBypass;ownerLabel.append(owner,document.createTextNode("A csatornatulajdonos felülírhatja ezeket a szerepkörfeltételeket"));
 const result=chatbotEditorElement("div","","command-role-preview"),status=chatbotEditorElement("p","","note command-role-status");status.setAttribute("role","status");
 const apply=chatbotEditorElement("button","Szerepkörfeltételek alkalmazása a piszkozatban","command-role-apply"),reset=chatbotEditorElement("button","Beállítás visszaállítása");apply.type=reset.type="button";
 const read=()=>({...Object.fromEntries([...controls].map(([key,checks])=>[key,[...checks].filter(([,el])=>el.checked).map(([v])=>v)])),ownerBypass:owner.checked});
 function refresh(){
  const r=read(),conflict=commandRoleConflict(r),changed=JSON.stringify(r)!==JSON.stringify(original),refs=(()=>{try{return chatbotDraftReferences(getDraft(),"command",c.id);}catch{return [];}})();
  result.replaceChildren();if(conflict){result.append(chatbotEditorElement("p",conflict,"warn"));}else{
   result.append(chatbotEditorElement("p","Példák: kizárólag szerepkör szerinti helyi próba (nem tényleges Twitch-jogosultság és nem futtatás).","note"));
   const samples=[["Néző",["viewer"]],["Moderátor",["viewer","moderator"]],["Feliratkozó",["viewer","subscriber"]],["VIP",["viewer","vip"]],["Alapító",["viewer","founder"]],["Alapító + feliratkozó",["viewer","founder","subscriber"]],["Moderátor + feliratkozó",["viewer","moderator","subscriber"]],["Csatornatulajdonos",["viewer","owner"]]],list=chatbotEditorElement("ul");
   for(const [label,roles] of samples){const allowed=commandRoleMatches(r,roles),li=chatbotEditorElement("li",label+" · "+(allowed?"Megfelel":"Nem felel meg"),allowed?"good":"warn");list.append(li);}result.append(list);
   if(r.noneOf.includes("viewer"))result.append(chatbotEditorElement("p","A néző szerepkör kizárása minden chatelőt kizár (kivéve az explicit tulajdonosi felülírást).","warn"));
   if(refs.some(ref=>ref.kind==="timer")&&(r.ownerBypass||r.anyOf.length||r.allOf.length||r.noneOf.length))result.append(chatbotEditorElement("p","A hivatkozott időzítő csak nézői szerepkörkorlátozás nélküli parancsot futtathat. Ellenőrizd a kapcsolódó elemeket.","warn"));
  }
  apply.disabled=!!conflict||!changed;reset.disabled=!changed;status.textContent=conflict?"A szabály nem alkalmazható.":changed?"A szerepkörmódosítás még nincs a piszkozatban.":"A piszkozat jelenlegi szerepkörfeltételei.";
 }
 groups.addEventListener("change",refresh);owner.onchange=refresh;
 reset.onclick=()=>{for(const [key,checks] of controls)for(const [v,input] of checks)input.checked=original[key].includes(v);owner.checked=original.ownerBypass;refresh();};
 apply.onclick=()=>{
  if(!loaded||loading||saving){status.textContent="A piszkozat szerkesztése átmenetileg nem elérhető.";return;}
  try{
   const next=read(),conflict=commandRoleConflict(next);if(conflict)throw Error(conflict);
   const d=getDraft(),rows=d.commands.filter(x=>x?.id===c.id);
   if(rows.length!==1||JSON.stringify(readCommandRoles(rows[0].roles))!==JSON.stringify(original))throw Error("A parancs szerepkörfeltételei megváltoztak. Nyisd meg újra a friss piszkozatot.");
   if((rows[0].pointDropStatusDisclosure||rows[0].rewardStatusDisclosure))throw Error("A kötött állapotparancs szerepköreit a saját adatközlési paneljén módosítsd.");
   if(JSON.stringify(next)===JSON.stringify(original))return;
   rows[0].roles=next;setDraft(d);notice("A szerepkörfeltételek alkalmazva a piszkozatban. Még nincs mentve.");
   const row=[...$("commands").children].find(x=>x.dataset.commandId===c.id);row?.querySelector(".command-roles summary")?.focus();
  }catch(e){status.textContent=e.message||"A szerepkörfeltételek nem módosíthatók.";}
 };
 const actions=chatbotEditorElement("div","","bot-actions");actions.append(apply,reset);editor.append(groups,ownerLabel,result,status,actions);refresh();return editor;
}
// Managed cost admission remains independently gated; legacy private
// bot drafting retains its existing cost field.
function managedCostMode(){return state?.privateModeBlocked===true||!!state?.managedCostCommands&&state?.connectionAvailable===false;}
function managedCostBlock(d,c){
 if(!(c.pointsCost>0)||!managedCostMode())return "";
 if(state?.managedCostCommands?.ready!==true)return "A költséges közös bot-parancsok futtatási kapuja zárva.";
 if(d.loyalty?.enabled!==true)return "A pontköltséghez engedélyezett pontszerzés szükséges.";
 if(c.actionRef!=null||!["chat","reply"].includes(c.replyMode??"chat")||typeof c.template!=="string"||!c.template.trim()||/\{\{\s*points\.balance\s*\}\}/u.test(c.template))return "Költséges közös bot-parancshoz egyszerű szöveges válasz szükséges, saját pontváltozó nélkül.";
 return "";
}
function renderCommands(){
 const list=$("commands"),focused=document.activeElement,activeRow=focused?.closest?.(".command-card"),activeId=activeRow?.dataset.commandId;
 const activeKey=focused?.matches?.(".v3-command-open")?".v3-command-open":focused?.dataset.commandField;
 const expanded=new Map([...list.children].map(row=>[row.dataset.commandId,{details:row.querySelector(".v3-command-open")?.getAttribute("aria-expanded")==="true",variables:row.querySelector(".command-variables")?.open,extras:row.querySelector(".command-extras")?.open,roles:row.querySelector(".command-roles")?.open}]));list.replaceChildren();let d;try{d=getDraft();if(!Array.isArray(d.commands)){filterCommandCards();return;}}catch{filterCommandCards();return;}
 d.commands.forEach((c,i)=>{
  if(!c||typeof c.id!=="string")return;
  const row=chatbotEditorElement("article","","command-card v3-command-row");row.setAttribute("role","listitem");row.dataset.order=String(i);
  const compact=chatbotEditorElement("div","","v3-command-record"),editor=chatbotEditorElement("div","","v3-command-editor");
  editor.id="v3-command-editor-"+i;
  const name=chatbotEditorElement("strong","","v3-command-name"),summaryReply=chatbotEditorElement("span","","v3-command-summary-reply");
  const access=chatbotEditorElement("span","","v3-command-summary-access"),status=chatbotEditorElement("span","","v3-command-summary-state");
  const open=chatbotEditorElement("button","Részletek","v3-command-open");open.type="button";open.setAttribute("aria-controls",editor.id);
  open.onclick=()=>setCommandRowExpanded(row,editor.hidden);
  const chips=chatbotEditorElement("div","","command-library-chips");
  row.append(compact,editor);editor.append(chips);commandCardIndex(row,c);
  compact.append(name,summaryReply,access,status,open);
  setCommandRowExpanded(row,!!expanded.get(c.id)?.details);updateCommandListPreview(row,c,d.prefix);
  function input(label,key,value){const l=document.createElement("label"),el=document.createElement("input");l.textContent=label;el.value=value??"";el.dataset.commandField=key;if(key==="template")el.maxLength=2000;el.addEventListener("change",()=>{try{const current=getDraft();if(current.commands[i]?.id!==c.id)return;const previous=current.commands[i][key];if((current.commands[i].pointDropStatusDisclosure||current.commands[i].rewardStatusDisclosure)&&(key==="template"||key==="trigger"&&el.value.includes(" "))){el.value=previous;notice("A kötött állapotparancsot a saját paneljén módosítsd.");return;}if(key==="template"&&current.commands[i].timeTarget&&!/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(el.value)){el.value=previous;notice("Előbb távolítsd el a rögzített célidőt.");return;}current.commands[i][key]=el.value;if(key==="trigger"){try{current.commands[i].trigger=localSubcommandCheck(current,current.commands[i]);setDraft(current);return;}catch(e){el.value=previous;notice(e.message);return;}}if(current.commands[i].trigger.includes(" ")){try{localSubcommandCheck(current,current.commands[i]);}catch(e){el.value=previous;notice(e.message);return;}}commandCardIndex(row,current.commands[i]);updateCommandListPreview(row,current.commands[i],current.prefix);$("draft").value=JSON.stringify(current,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));filterCommandCards();}catch{notice("Érvénytelen JSON.");}});l.append(el);editor.append(l);return el;}
  const triggerInput=input("Parancs (kezdőjel nélkül)","trigger",c.trigger);triggerInput.placeholder="info vagy info rules";triggerInput.title="Alparancs: pontosan két ASCII szó, pl. info rules; nincs alias, pontköltség vagy további paraméter.";triggerInput.maxLength=66;const reply=input("Válasz","template",c.template);
  const actions=document.createElement("div");actions.className="bot-actions command-primary";
  const selectLabel=document.createElement("label"),selection=document.createElement("input");selectLabel.className="bot-check command-selection-label";selection.type="checkbox";selection.className="command-select-item";selection.setAttribute("aria-label","Kijelölés: "+String(c.trigger));selection.checked=commandSelection.has(c.id);selection.onchange=()=>{if(selection.checked&&!row.hidden)commandSelection.add(c.id);else commandSelection.delete(c.id);updateCommandSelection();};selectLabel.append(selection);compact.prepend(selectLabel);
  const toggle=document.createElement("label"),enabled=document.createElement("input");toggle.className="bot-check";enabled.type="checkbox";enabled.checked=c.enabled!==false;toggle.append(enabled,document.createTextNode("Engedélyezett"));actions.append(toggle);enabled.onchange=()=>{try{const current=getDraft();if(current.commands[i]?.id!==c.id)return;if(enabled.checked&&current.commands[i].pointsCost>0&&managedCostMode()){const why=managedCostBlock(current,current.commands[i]);if(why){notice(why);enabled.checked=false;return;}if(!confirm("Engedélyezed a költséges parancsot a helyi piszkozatban? Ez nem aktiválás.")){enabled.checked=false;return;}}current.commands[i].enabled=enabled.checked;setDraft(current);}catch{notice("Érvénytelen JSON.");}};
  const test=document.createElement("button");test.type="button";test.textContent="Kipróbálás";test.onclick=()=>{try{const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd)return;const template=String(cmd.template||""),sampleArgs=cmd.replyPool||cmd.quoteBinding?"":cmd.argumentPolicy!==undefined?(()=>{const sample=commandArgumentUi?.commandArgumentSample(cmd.argumentPolicy);if(sample==null)throw Error("A paraméterminta nem igazolható.");return sample?" "+sample:"";})():/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(template)?(cmd.timeTarget?"":" "+new Date(Date.now()+(/time\.until/u.test(template)?86400000:-86400000)).toISOString().slice(0,19)+"Z"):/\{\{\s*random\.choice\s*\}\}/u.test(template)?" pizza | burger":/\{\{\s*args(?:\.text|\[[0-9]\])\s*\}\}/u.test(template)?" "+Array.from({length:10},(_,i)=>"példa"+(i+1)).join(" "):"";$("message").value=current.prefix+(cmd.trigger.startsWith(current.prefix)?cmd.trigger.slice(current.prefix.length):cmd.trigger)+sampleArgs;if(cmd.availability==="live"||cmd.availability==="offline")$("live").value=cmd.availability;$("bot-automation-tab").click();$("message").focus();notice("A szimulátorba helyezve. A próba nem küld Twitch-üzenetet.");}catch{notice("Érvénytelen JSON.");}};actions.append(test);const copy=document.createElement("button");copy.type="button";copy.className="command-duplicate";copy.textContent="Duplikálás piszkozatba";copy.title="Kikapcsolt másolat, új egyedi névvel és aliasok nélkül";copy.onclick=()=>duplicateLibraryCommand(row);actions.append(copy);editor.append(actions);addVariablePicker(editor,reply,c);row.querySelector(".command-variables").open=!!expanded.get(c.id)?.variables;
  const replyPoolEligible=(cmd,draft)=>!!cmd&&!cmd.trigger.includes(" ")&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&["chat","reply"].includes(cmd.replyMode??"chat")&&!cmd.argumentPolicy&&!cmd.quoteBinding&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.followAgeDisclosure&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.publicListed&&!chatbotDraftReferences(draft,"command",cmd.id).length;
  if(commandArgumentUi?.mountCommandReplyPoolEditor&&(c.replyPool||replyPoolEligible(c,d))){
    editor.append(commandArgumentUi.mountCommandReplyPoolEditor(document,{context:()=>{try{if(!loaded||loading||saving)return null;const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);return cmd?{pool:Array.isArray(cmd.replyPool)?cmd.replyPool:null,snapshot:JSON.stringify(cmd)}:null;}catch{return null;}},apply:(initial,pool)=>{if(!loaded||loading||saving)throw Error("A piszkozat nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==initial.snapshot)throw Error("A parancs megváltozott.");if(pool&&(!replyPoolEligible(cmd,current)||!commandArgumentUi.normalizeChatbotReplyPool(pool)))throw Error("Önálló, ingyenes szöveges parancs szükséges, hivatkozás vagy külön adatközlés nélkül.");cmd.enabled=false;if(pool){cmd.replyPool=[...pool];cmd.template="{{random.choice}}";}else{cmd.template=typeof cmd.replyPool?.[0]==="string"?cmd.replyPool[0]:"A válaszlista eltávolítva.";delete cmd.replyPool;}setDraft(current);},notify:notice}));
  }
  if(c.replyPool||c.quoteBinding){reply.readOnly=true;row.querySelector(".command-variables").hidden=true;}
  const followAgeEligible=(cmd,draft)=>!!cmd&&!cmd.trigger.includes(" ")&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&!cmd.argumentPolicy&&!cmd.quoteBinding&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.quoteBinding&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.publicListed&&!chatbotDraftReferences(draft,"command",cmd.id).length;
  if(commandArgumentUi?.mountCommandFollowAgeEditor&&(c.followAgeDisclosure||followAgeEligible(c,d))){
    editor.append(commandArgumentUi.mountCommandFollowAgeEditor(document,{context:()=>{try{if(!loaded||loading||saving)return null;const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);return cmd?{disclosed:cmd.followAgeDisclosure===true,snapshot:JSON.stringify(cmd)}:null;}catch{return null;}},apply:(initial,enable)=>{if(!loaded||loading||saving)throw Error("A piszkozat nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==initial.snapshot)throw Error("A parancs megváltozott.");if(enable&&!followAgeEligible(cmd,current))throw Error("Csak önálló, ingyenes, alias nélküli és külön nem listázott parancs használható.");cmd.enabled=false;if(enable){cmd.followAgeDisclosure=true;cmd.template="Követési időd: {{user.follow_age}}";cmd.replyMode="reply";cmd.globalCooldownSeconds=Math.max(10,cmd.globalCooldownSeconds??0);cmd.userCooldownSeconds=Math.max(60,cmd.userCooldownSeconds??0);}else{delete cmd.followAgeDisclosure;cmd.template="A követési idő lekérdezése kikapcsolva.";}setDraft(current);},notify:notice}));
  }
  if(window.SanciNamedCounterBindingUI&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&!c.counterMutation&&(c.counterBinding||(!c.trigger.includes(" ")&&(c.pointsCost??0)===0&&c.actionRef==null&&(c.availability??"always")==="always"&&c.replyMode!=="none"&&!c.argumentPolicy&&!chatbotDraftReferences(d,"command",c.id).length))){
   editor.append(window.SanciNamedCounterBindingUI.mount(c,{current:()=>{try{const current=getDraft();if(!loaded||loading||saving)return null;return JSON.stringify(current.commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding,text)=>{if(!loaded||loading||saving)throw Error("A piszkozat nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot)throw Error("A parancs megváltozott.");if(binding&&(chatbotDraftReferences(current,"command",c.id).length||cmd.trigger.includes(" ")||(cmd.pointsCost??0)!==0||cmd.actionRef!=null||(cmd.availability??"always")!=="always"||cmd.replyMode==="none"||cmd.argumentPolicy))throw Error("Csak önálló, ingyenes szöveges parancs köthető számlálóhoz.");cmd.template=text;cmd.enabled=false;delete cmd.publicListed;if(binding)cmd.counterBinding=binding;else delete cmd.counterBinding;setDraft(current);notice("Számlálókötés módosítva a kikapcsolt piszkozatban. Még nincs mentve.");}}));
  }
  if(window.SanciNamedCounterBindingUI&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&!c.counterBinding&&(c.counterMutation||(!c.trigger.includes(" ")&&(c.pointsCost??0)===0&&c.actionRef==null&&(c.availability??"always")==="always"&&c.replyMode!=="none"&&!c.argumentPolicy&&!(c.aliases??[]).length&&!chatbotDraftReferences(d,"command",c.id).length))){
   editor.append(window.SanciNamedCounterBindingUI.mountMutation(c,{current:()=>{try{const current=getDraft();if(!loaded||loading||saving)return null;return JSON.stringify(current.commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,mutation)=>{if(!loaded||loading||saving)throw Error("A piszkozat nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot)throw Error("A parancs megváltozott.");if(mutation&&(chatbotDraftReferences(current,"command",c.id).length||cmd.trigger.includes(" ")||(cmd.aliases??[]).length||(cmd.pointsCost??0)!==0||cmd.counterBinding||(cmd.actionRef!=null&&cmd.actionRef!=="named-counter:mutate")||(cmd.availability??"always")!=="always"||cmd.replyMode==="none"||cmd.argumentPolicy))throw Error("Csak önálló, alias nélküli, ingyenes parancs köthető tulajdonosi számlálóművelethez.");cmd.enabled=false;delete cmd.publicListed;if(mutation){cmd.counterMutation=mutation;cmd.actionRef="named-counter:mutate";cmd.template="Számláló módosítva.";cmd.replyMode="chat";cmd.availability="always";cmd.pointsCost=0;cmd.roles={anyOf:["owner"],allOf:[],noneOf:[],ownerBypass:false};}else{delete cmd.counterMutation;cmd.actionRef=null;cmd.template="A számláló nincs beállítva.";}setDraft(current);notice("Tulajdonosi számlálóművelet a kikapcsolt piszkozatban. Még nincs mentve.");}}));
  }
  const quoteEligible=(cmd,draft)=>!!cmd&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.trigger.includes(" ")&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&cmd.replyMode!=="none"&&!cmd.argumentPolicy&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.followAgeDisclosure&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.publicListed&&!chatbotDraftReferences(draft,"command",cmd.id).length;
  if(window.SanciQuoteCommandUI&&(c.quoteBinding||quoteEligible(c,d)))editor.append(window.SanciQuoteCommandUI.mount(c,{current:()=>{try{if(!loaded||loading||saving)return null;return JSON.stringify(getDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding)=>{if(!loaded||loading||saving)throw Error("Nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot||binding&&!quoteEligible(cmd,current))throw Error("Megváltozott.");cmd.enabled=false;if(binding){cmd.quoteBinding=binding;cmd.template="{{random.choice}}";cmd.globalCooldownSeconds=Math.max(5,cmd.globalCooldownSeconds??0);cmd.userCooldownSeconds=Math.max(15,cmd.userCooldownSeconds??0);}else{delete cmd.quoteBinding;cmd.template="Idézetkötés eltávolítva.";}setDraft(current);notice("Idézetkötés módosítva a kikapcsolt piszkozatban.");}}));
  const dropStatusEligible=(cmd,draft)=>!!cmd&&!cmd.rewardStatusDisclosure&&!cmd.quoteBinding&&!cmd.trigger.includes(" ")&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&cmd.replyMode!=="none"&&!cmd.argumentPolicy&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.followAgeDisclosure&&!cmd.publicListed&&!chatbotDraftReferences(draft,"command",cmd.id).length;
  if(window.SanciPointDropStatusUI&&(c.pointDropStatusDisclosure||dropStatusEligible(c,d)))editor.append(window.SanciPointDropStatusUI.mount(c,{current:()=>{try{if(!loaded||loading||saving)return null;return JSON.stringify(getDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding)=>{if(!loaded||loading||saving)throw Error("Nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot||binding&&!dropStatusEligible(cmd,current))throw Error("Megváltozott.");cmd.enabled=false;delete cmd.publicListed;if(binding){cmd.pointDropStatusDisclosure=true;cmd.template="{{pointdrop.status}}";cmd.replyMode="reply";cmd.roles={anyOf:binding.moderators?["owner","moderator"]:["owner"],allOf:[],noneOf:[],ownerBypass:false};cmd.globalCooldownSeconds=Math.max(5,cmd.globalCooldownSeconds??0);cmd.userCooldownSeconds=Math.max(15,cmd.userCooldownSeconds??0);}else{delete cmd.pointDropStatusDisclosure;cmd.template="Pontesőállapot-kötés eltávolítva.";}setDraft(current);notice("Pontesőállapot-kötés módosítva a kikapcsolt piszkozatban.");}}));
  const rewardStatusEligible=(cmd,draft)=>!!cmd&&!cmd.pointDropStatusDisclosure&&!cmd.quoteBinding&&!cmd.trigger.includes(" ")&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&cmd.replyMode!=="none"&&!cmd.argumentPolicy&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.followAgeDisclosure&&!cmd.publicListed&&!chatbotDraftReferences(draft,"command",cmd.id).length;
  if(window.SanciRewardStatusUI&&(c.rewardStatusDisclosure||rewardStatusEligible(c,d)))editor.append(window.SanciRewardStatusUI.mount(c,{current:()=>{try{if(!loaded||loading||saving)return null;return JSON.stringify(getDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding)=>{if(!loaded||loading||saving)throw Error("Nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot||binding&&!rewardStatusEligible(cmd,current))throw Error("Megváltozott.");cmd.enabled=false;delete cmd.publicListed;if(binding){cmd.rewardStatusDisclosure=true;cmd.template="{{reward.status}}";cmd.replyMode="reply";cmd.roles={anyOf:[],allOf:[],noneOf:[],ownerBypass:false};cmd.globalCooldownSeconds=Math.max(5,cmd.globalCooldownSeconds??0);cmd.userCooldownSeconds=Math.max(15,cmd.userCooldownSeconds??0);}else{delete cmd.rewardStatusDisclosure;cmd.template="Beváltásállapot-kötés eltávolítva.";}setDraft(current);notice("Beváltásállapot-kötés módosítva a kikapcsolt piszkozatban.");}}));
  const publicLabel=document.createElement("label"),publicCheck=document.createElement("input");publicLabel.className="bot-check";publicCheck.type="checkbox";publicCheck.checked=c.publicListed===true;publicCheck.disabled=!!(c.counterBinding||c.counterMutation||c.followAgeDisclosure||c.replyPool||c.quoteBinding||(c.pointDropStatusDisclosure||c.rewardStatusDisclosure))||!loaded||saving||loading||!publicCatalogueAuthorized;publicCheck.dataset.commandField="publicListed";publicCheck.dataset.counterBound=String(!!(c.counterBinding||c.counterMutation||c.followAgeDisclosure||c.replyPool||c.quoteBinding||c.pointDropStatusDisclosure||c.rewardStatusDisclosure));publicLabel.append(publicCheck,document.createTextNode("Nyilvános parancslistában szerepelhet"));publicCheck.onchange=()=>{try{if(c.counterBinding||c.counterMutation||c.quoteBinding||(c.pointDropStatusDisclosure||c.rewardStatusDisclosure)||!loaded||saving||loading||!publicCatalogueAuthorized){publicCheck.checked=c.publicListed===true;return;}const current=getDraft(),cmd=current.commands[i];if(cmd?.id!==c.id)return;if(publicCheck.checked)cmd.publicListed=true;else delete cmd.publicListed;setDraft(current);}catch{notice("Érvénytelen JSON.");}};editor.append(publicLabel,chatbotEditorElement("p","Csak az éles, ingyenes, szerepkör nélküli szöveges parancsok láthatók. Mentés önmagában nem teszi közzé.","note"));
  const extras=document.createElement("details");extras.className="command-extras";extras.open=!!expanded.get(c.id)?.extras;const summary=document.createElement("summary");summary.textContent="Feltételek, aliasok és korlátozások";extras.append(summary);
  const fields=document.createElement("div");fields.className="bot-fields";extras.append(fields);
  const update=(key,value)=>{try{const current=getDraft();if(!current.commands[i]||current.commands[i].id!==c.id)return;current.commands[i][key]=value;if(current.commands[i].trigger.includes(" ")){try{localSubcommandCheck(current,current.commands[i]);}catch(e){notice(e.message);renderCommands();return;}}commandCardIndex(row,current.commands[i]);updateCommandListPreview(row,current.commands[i],current.prefix);$("draft").value=JSON.stringify(current,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));filterCommandCards();}catch{notice("Érvénytelen JSON.");}};
  const field=(label,key,value,kind,options=[])=>{const l=document.createElement("label"),el=document.createElement(kind==="select"?"select":"input");l.textContent=label;if(kind==="select"){for(const [v,t] of options){const o=document.createElement("option");o.value=v;o.textContent=t;el.append(o);}}else el.type=kind;if(kind==="checkbox"){l.className="bot-check";el.checked=value;}else el.value=value??"";if(kind==="number"){el.min=0;el.step=1;}if(key==="pointsCost"&&managedCostMode()){el.max=1000000;el.disabled=state?.managedCostCommands?.ready!==true&&Number(value)===0;el.title=state?.managedCostCommands?.ready===true?"Pontfoglalás csak külön aktiválás után":"A közös bot pontköltségi kapuja zárva.";}el.onchange=()=>{if(key==="pointsCost"&&managedCostMode()){const current=getDraft(),cmd=current.commands[i],cost=Number(el.value);if(!/^\d+$/.test(el.value)||!Number.isSafeInteger(cost)||cost<0||cost>1000000){notice("Érvénytelen pontköltség.");el.value=String(cmd.pointsCost??0);return;}const why=managedCostBlock(current,{...cmd,pointsCost:cost});if(why){notice(why);el.value=String(cmd.pointsCost??0);return;}if(cost>0&&cost!==(cmd.pointsCost??0)&&!confirm("Beállítod a "+cost+" virtuális pontköltséget a piszkozatban? Ez nem mentés, levonás vagy aktiválás.")){el.value=String(cmd.pointsCost??0);return;}}if(key==="category"){if([...el.value.trim()].length>64||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(el.value)){el.setCustomValidity("A csoport neve legfeljebb 64 karakter lehet.");el.reportValidity();return;}el.setCustomValidity("");el.value=el.value.trim();}update(key,kind==="checkbox"?el.checked:kind==="number"?Number(el.value):key==="aliases"?el.value.split(",").map(x=>x.trim()).filter(Boolean):el.value);};if(key==="category")el.oninput=()=>el.setCustomValidity("");l.append(el);fields.append(l);};
  field("Csoport (opcionális)","category",c.category||"","text");const tagLabel=document.createElement("label"),tagInput=document.createElement("input");tagLabel.textContent="Címkék (vesszővel, legfeljebb 8)";tagInput.value=commandTags(c).join(", ");tagInput.placeholder="pl. kezdők, információ";tagInput.onchange=()=>{const tags=tagInput.value.split(",").map(t=>t.trim()).filter(Boolean);if(tags.length>8||tags.some(t=>[...t].length>32||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(t))||new Set(tags.map(commandFold)).size!==tags.length){tagInput.setCustomValidity("Legfeljebb 8 különböző, 1–32 karakteres címke adható meg.");tagInput.reportValidity();return;}tagInput.setCustomValidity("");update("tags",tags);};tagInput.oninput=()=>tagInput.setCustomValidity("");tagLabel.append(tagInput);fields.append(tagLabel);field("Aliasok (vesszővel)","aliases",(c.aliases||[]).join(", "),"text");
  field("Elérhetőség","availability",c.availability||"always","select",[["always","Mindig"],["live","Élő adásban"],["offline","Offline"]]);
  field("Globális cooldown (mp)","globalCooldownSeconds",c.globalCooldownSeconds||0,"number");field("Nézőnkénti cooldown (mp)","userCooldownSeconds",c.userCooldownSeconds||0,"number");field("SANCI pontköltség","pointsCost",c.pointsCost||0,"number");
  field("Válasz módja","replyMode",c.replyMode||"chat","select",[["chat","Chat"],["reply","Válasz az üzenetre"],["none","Nincs válasz"]]);
  extras.append(commandRoleEditor(c,expanded.get(c.id)?.roles));editor.append(extras);
  if(commandArgumentUi?.mountCommandTimeTargetEditor&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&(c.timeTarget||(!c.trigger.includes(" ")&&(c.pointsCost??0)===0&&c.actionRef==null&&(c.availability??"always")==="always"&&c.replyMode!=="none"&&!c.argumentPolicy))){
   editor.append(commandArgumentUi.mountCommandTimeTargetEditor(document,{context:()=>{try{if(!loaded||loading||saving)return null;const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);return cmd?{target:cmd.timeTarget??null,snapshot:JSON.stringify(cmd)}:null;}catch{return null;}},apply:(initial,target)=>{if(!loaded||loading||saving)throw Error("A piszkozat nem szerkeszthető.");const current=getDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==initial.snapshot)throw Error("A parancs megváltozott.");if(target&&(!/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(cmd.template??"")||[...String(cmd.template).matchAll(/\{\{\s*([^{}]+?)\s*\}\}/gu)].some(m=>!["time.until","time.since"].includes(m[1]))||cmd.trigger.includes(" ")||(cmd.pointsCost??0)!==0||cmd.actionRef!=null||cmd.argumentPolicy||(cmd.availability??"always")!=="always"||chatbotDraftReferences(current,"command",c.id).length))throw Error("Csak önálló, ingyenes időszámítási válaszhoz adható rögzített cél.");if(target)cmd.timeTarget=target;else delete cmd.timeTarget;cmd.enabled=false;setDraft(current);},notify:notice}));
  }
  if(commandArgumentUi&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&!String(c.trigger).includes(" ")&&c.actionRef==null&&["chat","reply"].includes(c.replyMode??"chat")&&typeof c.template==="string"){
    const details=commandArgumentUi.mountCommandArgumentEditor(document,{context:()=>argumentContext(c.id),apply:(initial,policy)=>applyArgumentPolicy(c.id,initial,policy),notify:notice});
    editor.append(details);if(c.argumentPolicy!==undefined){const note=document.createElement("p");note.className="note";note.textContent=commandArgumentUi.commandArgumentSummary(c.argumentPolicy);details.before(note);}
  }

  const related=chatbotEditorElement("details","","command-references");related.append(chatbotEditorElement("summary","Kapcsolódó elemek"));const relatedBody=chatbotEditorElement("div","","chatbot-reference-body");related.append(relatedBody);related.ontoggle=()=>{if(related.open){try{chatbotReferencePanel(relatedBody,getDraft(),"command",c.id);}catch{relatedBody.textContent="A piszkozat érvénytelen.";} }};chatbotReferencePanel(relatedBody,d,"command",c.id);editor.append(related);
  const remove=document.createElement("button");remove.type="button";remove.textContent="Törlés";remove.className="remove";remove.addEventListener("click",()=>removeChatbotDraftItem("command",c.id));editor.append(remove);list.append(row);
 });
 filterCommandCards();
 if(activeId&&activeKey){
  const next=[...list.children].find(r=>r.dataset.commandId===activeId&&!r.hidden);
  const target=next?.querySelector(activeKey===".v3-command-open"?activeKey:'[data-command-field="'+activeKey+'"]');
  target?.focus({preventScroll:true});
 }
}
function filterCommandCards(){const search=$("command-search");if(!search)return;let q=search.value.trim().toLocaleLowerCase("hu");try{const prefix=getDraft().prefix;if(q.startsWith(prefix))q=q.slice(prefix.length);}catch{}const enabled=$("command-enabled-filter")?.value||"all",rows=[...$("commands").children],groupControl=$("command-group-filter"),tagControl=$("command-tag-filter");commandFacetOptions(groupControl,rows,"group");commandFacetOptions(tagControl,rows,"tag");const group=groupControl?.value||"all",tag=tagControl?.value||"all";let visible=0;for(const c of rows){const tags=JSON.parse(c.dataset.tags||"[]").map(commandFold);c.hidden=!!q&&!c.dataset.search?.includes(q)||enabled!=="all"&&c.dataset.enabled!==enabled||group!=="all"&&c.dataset.group!==group.slice(6)||tag!=="all"&&!tags.includes(tag.slice(6));if(!c.hidden)visible++;}const count=$("command-search-count");if(count)count.textContent=visible+" / "+rows.length+" parancs"+(!visible&&rows.length?" · Nincs találat.":"");sortCommandRows(rows);updateCommandSelection();}
async function api(action,body){const r=await fetch("/api/admin/chatbot/"+action,{credentials:"same-origin",cache:"no-store",...(body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});let j;try{j=await r.json();}catch{throw Error("A szerver válasza nem olvasható.");}if(!r.ok||!j.ok){const e=j.error||j.errors?.[0],code=typeof e==="string"?e:e?.code;if(r.status===401||r.status===403&&["SITE_ACCESS_DENIED","FORBIDDEN","UNAUTHORIZED"].includes(code))document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));throw Error(explain(code,e?.message||((typeof e==="object"&&e?.path)?e.path+": "+code:"A művelet nem sikerült.")));}return j.data;}
async function load(discard=false){if(loading||saving)return;loading=true;syncDraftState();try{const incoming=await api("status"),keep=dirty()&&!discard;
 if(keep&&incoming.draftRevision!==revision){notice(explain("REVISION_CONFLICT"));return;}
 state=incoming;revision=state.draftRevision;savedDraftSnapshot=JSON.stringify(state.draft,null,2);loaded=true;if(!keep)setDraft(state.draft);savedModeration=state.draft?.moderation?.mode==="enforce"&&state.draft.moderation.rules.some(r=>r.enabled);notice("Piszkozat: "+revision+" · Kapcsolati állapot betöltve");$("connection").textContent="Csatorna: "+(state.broadcaster?.login??"nincs")+" · Bot: "+(state.bot?.bot_login??"nincs")+" · EventSub: "+(state.subscription?.status??"nincs");["save","pause"].forEach(x=>$(x).disabled=false);const canConnect=Boolean(state.broadcaster&&state.broadcaster.status!=="revoked"&&state.connectionAvailable&&!state.subscription&&(!state.bot||["revoked","reauthorization_required"].includes(state.bot.status)));$("connect").disabled=!canConnect;$("connectModeration").disabled=!canConnect;$("subscribe").disabled=state.bot?.status!=="connected"||!state.connectionAvailable||Boolean(state.subscription);$("activate").disabled=!state.activationAvailable;$("disconnect").disabled=!state.bot;$("overlayStatus").textContent=state.overlay?.enabled&&state.overlay.expires_at_ms>Date.now()?"Aktív · lejár: "+new Date(state.overlay.expires_at_ms).toLocaleString("hu-HU"):"Nem aktív";$("overlayCreate").disabled=false;$("overlayRevoke").disabled=!state.overlay?.enabled;$("overlayTest").disabled=!state.overlay?.enabled;$("metrics").textContent=JSON.stringify(state.metrics??[],null,2);$("timerStates").textContent=JSON.stringify(state.timerStates??[],null,2);$("pointsRead").disabled=false;$("pointsAdjust").disabled=false;$("pointsRank").disabled=false;$("redirect").textContent="Twitch OAuth redirect URI: "+state.oauthRedirect+". A botfiók legyen moderátor a csatornán, vagy rendelkezzen channel:bot engedéllyel.";document.dispatchEvent(new CustomEvent("chatbot-status",{detail:state}));}catch(e){notice(e.message);}finally{loading=false;syncDraftState();}}
async function run(action,body,after){try{const data=await api(action,body);if(after)after(data);else notice("Sikeres művelet.");}catch(e){notice(e.message);}}
$("draft").addEventListener("chatbot-draft-changed",()=>{let d;try{d=getDraft();}catch{}const current=new Map((Array.isArray(d?.commands)?d.commands:[]).filter(Boolean).map(c=>[c.id,c]));for(const row of $("commands").children){const panel=row.querySelector(".chatbot-reference-body");if(panel)chatbotReferencePanel(panel,d,"command",row.dataset.commandId);const command=current.get(row.dataset.commandId);if(command)updateCommandListPreview(row,command,d.prefix);}});
$("draft").addEventListener("change",renderCommands);$("draft").addEventListener("input",syncDraftState);$("draft").addEventListener("chatbot-draft-changed",syncDraftState);$("reload").onclick=()=>{if(!dirty()||confirm("A még nem mentett módosításaid elvesznek. Újratöltöd a mentett piszkozatot?"))load(true);};
(function mountNewCommandDialog(){
 const open=$("add"),dialog=$("new-command-dialog"),form=$("new-command-form"),triggerField=$("new-command-trigger"),replyField=$("new-command-template"),aliasField=$("new-command-aliases"),availability=$("new-command-availability"),enabled=$("new-command-enabled"),feedback=$("new-command-feedback"),previewButton=$("new-command-preview");
 if(!dialog)return;
 const audience=$("new-command-role");
 for(const [role,label] of commandRoleOptions){
  if(role!=="viewer")audience.add(new Option(label,role));
 }
 const token=/^[a-z0-9][a-z0-9_-]{0,31}$/u;
 const reserved=new Set(["kor","kilep","sor","nyeremeny","visszavon","pont","jutalmak","bevalt"]);
 let generation=0,afterClose=null;
 function say(text,error=false){feedback.textContent=text;feedback.dataset.error=String(error);}
 function candidate(){
  if(!loaded||loading||saving)throw Error("Várd meg a piszkozat betöltését vagy mentését.");
  const baseline=$("draft").value,draft=getDraft(),prefix=draft?.prefix;
  if(!Array.isArray(draft?.commands)||typeof prefix!=="string"||! /^[!?.#$%&*+:-]$/u.test(prefix))throw Error("A parancspiszkozat érvénytelen. Töltsd újra a mentett példányt.");
  if(draft.commands.length>=200)throw Error("Legfeljebb 200 parancs lehet egy piszkozatban.");
  const normalize=raw=>{const s=String(raw??"").trim().toLowerCase();return (s.startsWith(prefix)?s.slice(prefix.length):s).trim().replace(/ +/gu," ");};
  const trigger=normalize(triggerField.value),words=trigger.split(" "),aliases=aliasField.value.split(",").filter(a=>a.trim()).map(normalize);
  if(words.length>2||!words.every(x=>token.test(x)))throw Error("Adj meg egy vagy két ékezet nélküli szót. Szám, kötőjel és aláhúzás is használható.");
  if(aliases.length>10||aliases.some(x=>!token.test(x))||words.length===2&&aliases.length)throw Error("Legfeljebb tíz egyszavas alias adható meg. Kétszavas parancshoz nem jár alias.");
  const names=[trigger,...aliases];
  if(new Set(names).size!==names.length)throw Error("A parancs neve és az aliasok nem ismétlődhetnek.");
  if(prefix==="!"&&names.some(x=>reserved.has(x.split(" ")[0])))throw Error("Ezt a nevet a közösségi vagy hűségpont-parancsok használják. Válassz másikat.");
  const conflict=(a,b)=>a===b||a.includes(" ")&&!b.includes(" ")&&a.split(" ")[0]===b||b.includes(" ")&&!a.includes(" ")&&b.split(" ")[0]===a;
  if(draft.commands.some(c=>[c?.trigger,...(Array.isArray(c?.aliases)?c.aliases:[])].map(normalize).some(old=>names.some(n=>conflict(old,n)))))throw Error("Ez a parancsnév vagy alias már szerepel a listában.");
  const template=replyField.value.trim();
  if([...template].length>500||/[\u0000-\u001f\u007f]/u.test(template))throw Error("Adj meg egyetlen sorból álló, legfeljebb 500 karakteres választ.");
  const checked=localTemplatePreview(template,availability.value==="live");
  if(checked.error)throw Error(checked.error);
  if(words.length===2&&/\{\{\s*(?:args\.|args\[|random\.choice)/u.test(template))throw Error("A kétszavas parancs válasza nem használhat paramétert vagy véletlen választást.");
  if(/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(template)&&(words.length!==1||availability.value!=="always"||[...template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/gu)].some(m=>!["time.until","time.since"].includes(m[1]))))throw Error("Az időszámítás csak önálló, ingyenes, mindig elérhető szöveges parancsban használható.");
  const command={id:crypto.randomUUID(),trigger,aliases,template,enabled:enabled.value==="enabled",availability:availability.value,globalCooldownSeconds:10,userCooldownSeconds:30};
  if(audience.value)command.roles={anyOf:[audience.value],allOf:[],noneOf:[],ownerBypass:false};
  return {draft,command,prefix,baseline};
 }
 open.addEventListener("click",()=>{
  if(dialog.open||!loaded||saving||loading)return;
  form.reset();++generation;previewButton.disabled=false;afterClose=null;say("");
  dialog.showModal();triggerField.focus();
 });
 $("new-command-close").addEventListener("click",()=>dialog.close());
 dialog.addEventListener("close",()=>{++generation;previewButton.disabled=false;say("");const next=afterClose;afterClose=null;if(next){next();return;}if(!open.disabled)open.focus();});
 form.addEventListener("input",()=>{++generation;previewButton.disabled=false;say("");});
 document.addEventListener("chatbot-workspace-invalidated",()=>{if(dialog.open)dialog.close();});
 previewButton.addEventListener("click",async()=>{
  let model;try{model=candidate();}catch(e){say(e.message,true);return;}
  const token=++generation,rev=revision;previewButton.disabled=true;say("Próba fut…");
  const current=()=>dialog.open&&generation===token&&revision===rev&&$("draft").value===model.baseline;
  try{
   const previewDraft={...model.draft,commands:[...model.draft.commands,model.command]};
   const result=await api("simulate",{revision:rev,draft:previewDraft,text:model.prefix+model.command.trigger,badges:[],liveStatus:model.command.availability==="live"?"live":model.command.availability==="offline"?"offline":"unknown"});
   if(!current())return;
   if(result?.simulationOnly!==true||!result.command)throw Error("A próba eredménye nem ellenőrizhető.");
   if(result.command.status==="ready"&&typeof result.command.intent?.message==="string")say("Próbaválasz: "+result.command.intent.message);
   else say(explain(result.command.reason,"A próbában a parancs nem válaszolt."),true);
  }catch(e){if(current())say(e.message||"Nem sikerült a próba.",true);}
  finally{if(dialog.open&&generation===token){previewButton.disabled=false;if(!current())say("A piszkozat megváltozott. Futtasd újra a próbát.",true);}}
 });
 function revealCommand(id,display,feedbackText=null){
  const row=()=>[...$("commands").children].find(e=>e.dataset.commandId===id);
  if(row()?.hidden){$("command-search").value="";for(const x of ["command-enabled-filter","command-group-filter","command-tag-filter"])$(x).value="all";filterCommandCards();}
  const card=row();
  if(card){
   if(feedbackText){
    card.querySelector(".v3-command-create-feedback")?.remove();
    const status=chatbotEditorElement("p",feedbackText,"note v3-command-create-feedback");status.setAttribute("role","status");card.append(status);
   }
   card.querySelector(".v3-command-open")?.focus({preventScroll:true});card.scrollIntoView({block:"nearest"});
  } else open.focus();
  if(!feedbackText)notice(display+" hozzáadva a helyi piszkozathoz. Az éles bot változatlan.");
 }
 form.addEventListener("submit",event=>{
  event.preventDefault();
  try{
   const model=candidate(),persist=event.submitter?.id==="new-command-save";
   if(persist&&dirty()&&!window.confirm("Az új paranccsal együtt a többi helyi módosítást is a piszkozatba mented? Az éles bot nem változik."))return;
   model.draft.commands.push(model.command);setDraft(model.draft);
   afterClose=()=>{
    const display=model.prefix+model.command.trigger;
    revealCommand(model.command.id,display,persist?"Piszkozat mentése…":null);
    if(persist)void saveBotDraft().then(ok=>revealCommand(model.command.id,display,ok?"Mentve a piszkozatba. Az éles bot változatlan.":"Nem sikerült menteni. A parancs a helyi piszkozatban megmaradt."));
   };
   dialog.close();
  }catch(e){say(e.message||"A parancs nem adható hozzá.",true);}
 });
})();
async function saveBotDraft(){if(!loaded||saving||loading)return false;try{const body={revision,draft:getDraft()},snapshot=$("draft").value;saving=true;syncDraftState();const d=await api("save",body);revision=d.revision;state.draftRevision=revision;state.draft=d.draft;savedDraftSnapshot=JSON.stringify(d.draft,null,2);if(snapshot===$("draft").value)setDraft(d.draft);savedModeration=d.draft?.moderation?.mode==="enforce"&&d.draft.moderation.rules.some(r=>r.enabled);state.activationAvailable=Boolean(state?.broadcaster?.status==="connected"&&state.broadcaster.id===state.bot?.channel_id&&state.connectionAvailable&&state.inboxConfigured===true&&state.bot?.status==="connected"&&state.subscription?.status==="enabled");document.dispatchEvent(new CustomEvent("chatbot-status",{detail:state}));notice("Piszkozat mentve: "+revision+(dirty()?" · további módosítások még nincsenek mentve":""));return true;}catch(e){notice(e.message);return false;}finally{saving=false;syncDraftState();}}
$("save").onclick=saveBotDraft;
simulatorUi=window.mountChatbotSimulator?.(document,{ids:["message","role","live","simulate","result","draft"],context:()=>loaded&&!saving&&!loading?{revision,snapshot:$("draft").value}:null,readDraft:getDraft,simulate:body=>api("simulate",body),notify:notice,explain})??null;
$("pause").onclick=()=>run("pause",{},()=>load());
$("connect").onclick=()=>run("connect",{},r=>{location.assign(r.authorizationUrl);});
$("connectModeration").onclick=()=>{if(confirm("Külön Twitch-botfiók: figyelmeztetés, üzenettörlés és timeout jogosultságot kérsz. Ez nem aktivál moderációt. Folytatod?"))run("connect-moderation",{confirm:true},r=>location.assign(r.authorizationUrl));};
$("disconnect").onclick=()=>{if(confirm("A botot leállítod, az EventSub kapcsolatot törlöd és visszavonod a külön botfiók OAuth engedélyét?"))run("disconnect",{confirm:true},()=>load());};
$("subscribe").onclick=()=>run("subscribe",{},()=>load());
$("activate").onclick=()=>{if(dirty()||!loaded||saving||loading)return notice("Előbb mentsd a piszkozatot.");if(confirm("A mentett parancsok és automatizációk éles üzeneteket küldhetnek a külön botfiókkal. Aktiválod?")){if(savedModeration&&!confirm("Külön megerősítés: az engedélyezett moderációs szabályok valódi Twitch-figyelmeztetést, törlést és timeoutot okozhatnak. Aktiválod ezeket is?"))return;run("activate",{revision,confirm:true,confirmModeration:savedModeration},()=>load());}};
// Portable, disabled-only configuration transfer. No account data or runtime
// snapshot is ever downloaded; no preview or apply writes to a provider/API.
(()=>{
 let epoch=0,pending=null,reading=false,suspended=false,authorized=false;
 const file=$("import"),output=$("portable-results"),summary=$("portable-summary");
 const ready=()=>loaded&&authorized&&!loading&&!saving&&!suspended;
 const same=p=>ready()&&p.revision===revision&&p.draft===$("draft").value&&(p.kind==="export"||p.file===file.files?.[0]);
 const clear=(message="Nincs előnézet.",clearFile=false)=>{epoch++;reading=false;pending=null;output.replaceChildren();summary.textContent=message;if(clearFile)file.value="";};
 portableSync=()=>{
  if(pending&&!same(pending))clear("A munkaterület vagy piszkozat megváltozott. Kérj új előnézetet.");
  const enabled=ready()&&!reading;
  $("export").disabled=!enabled;file.disabled=!ready();$("portable-preview").disabled=!enabled||!file.files?.length;$("portable-clear").disabled=!ready()||!pending&&!file.files?.length&&!reading;
  $("portable-download").disabled=!enabled||pending?.kind!=="export"||pending.count<1;$("portable-apply").disabled=!enabled||pending?.kind!=="import"||pending.count<1;
 };
 const show=(r,kind)=>{
  summary.textContent="V"+r.version+" · "+r.counts.ready+" átvihető · "+r.counts.skipped+" kihagyva · "+(kind==="export"?"export előnézet":"import előnézet; minden új elem letiltva");
  const names={commands:"Parancs",timers:"Időzítő",faqs:"GYIK",rules:"Szabály",flows:"Folyamat"},list=document.createElement("ul");
  for(const row of r.rows){const li=document.createElement("li");li.textContent=(names[row.kind]??"Elem")+" #"+(row.index+1)+(row.label?" · "+row.label:"")+" · "+row.reason;list.append(li);}output.append(list);
  const details=document.createElement("details"),heading=document.createElement("summary"),pre=document.createElement("pre");heading.textContent=kind==="export"?"Letölthető konfiguráció ellenőrzése":"Hozzáadandó konfiguráció ellenőrzése";pre.textContent=JSON.stringify(kind==="export"?r.bundle:r.additions,null,2);details.append(heading,pre);output.append(details);
 };
 const makePreview=async(kind)=>{
  if(!ready()||reading||kind==="import"&&!file.files?.length)return;
  clear();const selected={kind,revision,draft:$("draft").value,file:file.files?.[0]},job=epoch;reading=true;portableSync();summary.textContent="Helyi előnézet…";
  try{
   if(kind==="import"&&selected.file.size>65536)throw Error("Legfeljebb 64 KiB méretű JSON-csomag használható.");
   const [module,text]=await Promise.all([import("/admin-chatbot-import.js?v=22-portable-v4"),kind==="import"?selected.file.text():Promise.resolve("")]);
   if(job!==epoch)return;
   if(!same(selected)){clear("A munkaterület vagy piszkozat megváltozott.");return;}
   const local=getDraft();const r=kind==="export"?module.createChatbotPortableBundle(local,{version:module.chatbotPortableExportVersion(local)}):module.previewChatbotPortableImport(text,local);
   if(!r.ok){summary.textContent=r.message;return;}
   show(r,kind);pending={...selected,version:r.version,count:r.counts.ready,text:r.text,additions:r.additions,append:module.appendChatbotPortableDraft};
  }catch(e){if(job===epoch)summary.textContent=e.message==="Legfeljebb 64 KiB méretű JSON-csomag használható."?e.message:"A csomag előnézete nem ellenőrizhető.";}
  finally{if(job===epoch)reading=false;portableSync();}
 };
 $("export").onclick=()=>makePreview("export");$("portable-preview").onclick=()=>makePreview("import");
 $("portable-apply").onclick=()=>{
  if(!pending||pending.kind!=="import"||!same(pending)||!pending.count)return;const selected=pending;
  try{const next=selected.append(getDraft(),selected.additions);if(!next)throw Error("A hozzáadás nem ellenőrizhető.");clear("A csomag feldolgozva.",true);setDraft(next);summary.textContent=selected.count+" letiltott elem a helyi piszkozatban. A mentett és éles kiadás változatlan.";notice("Import a piszkozatba; külön mentés és aktiválás szükséges.");}catch{summary.textContent="A hozzáadás nem ellenőrizhető.";}portableSync();
 };
 $("portable-download").onclick=()=>{
  if(!pending||pending.kind!=="export"||!pending.count||!same(pending))return;
  try{const u=URL.createObjectURL(new Blob([pending.text],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="sanci-chatbot-portable-v"+pending.version+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);summary.textContent="Hordozható csomag letöltése indítva. Nem teljes mentés.";}catch{summary.textContent="A csomag letöltése nem sikerült.";}
 };
 file.onchange=()=>{clear("Új fájl kiválasztva. Kérj előnézetet.");portableSync();};$("portable-clear").onclick=()=>{if(ready()){clear("Nincs előnézet.",true);portableSync();}};
 const reset=()=>{clear("A helyi piszkozat változott. Kérj új előnézetet.");portableSync();};
 $("draft").addEventListener("input",reset);$("draft").addEventListener("chatbot-draft-changed",reset);
 document.addEventListener("chatbot-status",()=>{if(suspended)return;authorized=true;clear("Nincs előnézet.",true);portableSync();});
 document.addEventListener("chatbot-workspace-invalidated",()=>{authorized=false;clear("A munkaterület nem igazolható.",true);portableSync();});
 window.addEventListener("pagehide",()=>{suspended=true;authorized=false;clear("A munkaterület újraellenőrzése szükséges.",true);portableSync();});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 portableSync();
})();
// Typed parameters use one pure evaluator and lazy, draft-only card editor.
document.addEventListener("chatbot-status",()=>{if(!commandArgumentSuspended)commandArgumentAuthorized=true;});
document.addEventListener("chatbot-workspace-invalidated",()=>{commandArgumentAuthorized=false;renderCommands();});
window.addEventListener("pagehide",()=>{commandArgumentSuspended=true;commandArgumentAuthorized=false;});
import("/admin-chatbot-arguments.js?v=15-portable-v4").then(m=>{if(typeof m.mountCommandArgumentEditor==="function"){commandArgumentUi=m;renderCommands();}}).catch(()=>{});
// Shared factory pack; exact locally authorized revision + draft snapshot.
(()=>{
 let auth=false,suspended=false,ui=null;
 const context=()=>loaded&&auth&&!suspended&&!saving&&!loading?{revision,snapshot:$("draft").value}:null;
 starterSync=()=>ui?.sync();
 document.addEventListener("chatbot-status",()=>{if(suspended)return;auth=true;ui?.invalidate();starterSync();});
 document.addEventListener("chatbot-workspace-invalidated",()=>{auth=false;ui?.invalidate("A munkaterület nem igazolható.");starterSync();});
 window.addEventListener("pagehide",()=>{suspended=true;auth=false;ui?.invalidate("A munkaterület újbóli ellenőrzése szükséges.");starterSync();});
 import("/admin-chatbot-presets.js?v=3-catalogue").then(m=>{ui=m.mountTwitchStarter(document,{context,apply:setDraft,notify:notice});starterSync();}).catch(()=>{$("twitch-starter-status").textContent="Az alapcsomag nem érhető el.";});
})();
// Local community queue authoring. Target discovery is explicit and read-only.
(()=>{
 let auth=false,suspended=false,ui=null;
 const context=()=>loaded&&auth&&!suspended&&!saving&&!loading?{revision,snapshot:$("draft").value}:null;
 communityQueueSync=()=>ui?.sync();
 document.addEventListener("chatbot-status",()=>{if(suspended)return;auth=true;ui?.invalidate();communityQueueSync();});
 document.addEventListener("chatbot-workspace-invalidated",()=>{auth=false;ui?.invalidate("A munkaterület nem igazolható.");communityQueueSync();});
 window.addEventListener("pagehide",()=>{suspended=true;auth=false;ui?.invalidate("A munkaterület újbóli ellenőrzése szükséges.");communityQueueSync();});
 import("/admin-chatbot-community.js?v=9-community-review").then(m=>{const queue=m.mountCommunityQueueAuthoring(document,{context,readTargets:()=>api("community-queue-targets"),readLifecycle:()=>api("community-queue-lifecycle"),writeLifecycle:body=>api("community-queue-lifecycle",body),readMaintenance:()=>api("community-queue-maintenance"),writeMaintenance:body=>api("community-queue-maintenance",body),apply:setDraft,notify:notice});const giveaway=m.mountCommunityQueueAuthoring(document,{kind:"giveaway",context,readTargets:()=>api("community-giveaway-targets"),apply:setDraft,notify:notice});const quiz=m.mountQuizCommandAuthoring(document,{context,apply:setDraft,notify:notice});const poll=m.mountPollCommandAuthoring(document,{context,apply:setDraft,notify:notice});const mediaRequest=m.mountMediaRequestCommandAuthoring(document,{context,apply:setDraft,notify:notice});ui={sync(){queue.sync();giveaway.sync();quiz.sync();poll.sync();mediaRequest.sync();},invalidate(message){queue.invalidate(message);giveaway.invalidate(message);quiz.invalidate(message);poll.invalidate(message);mediaRequest.invalidate(message);}};communityQueueSync();}).catch(()=>{});
})();
$("overlayCreate").onclick=()=>{if(confirm("Az új URL érvényteleníti a korábbit. Létrehozod?"))run("overlay-create",{confirm:true},r=>{$("overlayUrl").value=r.url;$("overlayCopy").disabled=false;load();});};
$("overlayRevoke").onclick=()=>{if(confirm("Visszavonod az OBS URL-t?"))run("overlay-revoke",{confirm:true},()=>{$("overlayUrl").value="";$("overlayCopy").disabled=true;load();});};
$("overlayTest").onclick=()=>run("overlay-test",{},()=>notice("Tesztjelzés létrejött."));
$("overlayCopy").onclick=()=>navigator.clipboard.writeText($("overlayUrl").value).then(()=>notice("OBS URL másolva.")).catch(()=>notice("Másold ki a mezőből."));
let pointsReadEpoch=0,pointsSuspended=false,pointsAuthorized=false,pointsAdjustUncertain=false;
const validPoint=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
function pointProjection(r){if(r.held===undefined&&r.available===undefined)return "A foglalt és elkölthető egyenleg nem ellenőrizhető.";if(!validPoint(r.balance)||!validPoint(r.held)||r.held>r.balance||r.available!==r.balance-r.held)throw Error("A foglalási egyenleg nem ellenőrizhető.");return "Teljes: "+r.balance+" · foglalt: "+r.held+" · elkölthető: "+r.available+" virtuális pont.";}
function pointActivityWeekText(v){
 if(v===undefined||v===null)return [];
 const validInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(!v||v.basis!=="verified_activity_earn_only"||!validInt(v.utcStartDay,0,99999993)||v.utcEndDay!==v.utcStartDay+6||!Array.isArray(v.days)||v.days.length!==7||
    !v.days.every((d,i)=>d&&d.utcDay===v.utcStartDay+i&&validInt(d.earned,0,1000)&&validInt(d.events,0,d.earned)&&d.earned<=d.events*100)||
    v.totalEarned!==v.days.reduce((n,d)=>n+d.earned,0)||v.events!==v.days.reduce((n,d)=>n+d.events,0)||v.activeDays!==v.days.filter(d=>d.events>0).length)throw Error("A heti aktivitás nem ellenőrizhető.");
 return ["Utolsó 7 naptári nap (UTC, ma is) · "+v.totalEarned+" szerzett pont · "+v.events+" jóváírás · "+v.activeDays+" aktív nap. Nem nézési idő.",
   ...v.days.map(d=>new Date(d.utcDay*86400000).toISOString().slice(0,10)+" · "+d.earned+" pont · "+d.events+" jóváírás")];
}
function pointLevelText(v){
 if(v===undefined||v===null)return "";
 const levels=[[0,"Kezdő"],[100,"Aktív"],[500,"Törzstag"],[2000,"Veterán"],[10000,"Legenda"]];
 if(!v||v.pointsKind!=="sanci_virtual"||v.basis!=="verified_activity_earn_only"||!Number.isSafeInteger(v.earnedProgressCapped)||v.earnedProgressCapped<0||v.earnedProgressCapped>10000||!Number.isSafeInteger(v.level)||v.level<1||v.level>5)throw Error("Az aktivitási szint nem ellenőrizhető.");
 const current=levels[v.level-1],next=levels[v.level];if(v.badge!==current[1]||v.earnedProgressCapped<current[0]||next&&v.earnedProgressCapped>=next[0]||v.nextLevelAt!==(next?.[0]??null))throw Error("Az aktivitási szint nem ellenőrizhető.");
 return "Aktivitási szint "+v.level+" · "+v.badge+" · szerzett aktivitáspontok: "+v.earnedProgressCapped+(next?" / "+next[0]:" (legmagasabb szint)")+". Nem elkölthető egyenleg és nem nézett idő.";
}
const rankNav=document.createElement("div");rankNav.className="bot-actions";rankNav.hidden=true;$("pointsResult").after(rankNav);
function clearRankNav(){rankNav.replaceChildren();rankNav.hidden=true;}
function clearPointView(){clearRankNav();pointsReadEpoch++;pointsAuthorized=false;$("pointsRead").disabled=$("pointsRank").disabled=$("pointsAdjust").disabled=true;$("pointsResult").textContent="";$("pointsUser").value=$("pointsDelta").value=$("pointsReason").value="";}
document.addEventListener("chatbot-workspace-invalidated",clearPointView);
document.addEventListener("chatbot-status",()=>{if(!pointsSuspended){pointsAuthorized=true;if(pointsAdjustUncertain)$("pointsAdjust").disabled=true;}});
window.addEventListener("pagehide",()=>{pointsSuspended=true;clearPointView();});
$("pointsUser").addEventListener("input",()=>{clearRankNav();pointsReadEpoch++;$("pointsResult").textContent="";});
$("pointsRead").onclick=async()=>{if(pointsSuspended||!pointsAuthorized)return;clearRankNav();const userId=$("pointsUser").value,id=++pointsReadEpoch;try{const managed=state?.managedPointsReadAvailable===true,r=await api(managed?"managed-points-read":"points-read",{userId});if(id!==pointsReadEpoch||pointsSuspended||!pointsAuthorized||$("pointsUser").value!==userId)return;if(managed&&(r?.scope!=="site-community-virtual-ledger"||r.pointsKind!=="sanci_virtual"||typeof r.known!=="boolean"))throw Error("A pontnapló válasza nem ellenőrizhető.");if(managed&&!r.known){if(r.balance!==null||r.held!==null||r.available!==null||!Array.isArray(r.recent)||r.recent.length||r.hasMore!==false||r.level!==undefined||r.activityWeek!==undefined)throw Error("A pontnapló válasza nem ellenőrizhető.");$("pointsResult").textContent="Nincs tárolt pontegyenleg ennél a nézőnél ebben a munkaterületben.";}else $("pointsResult").textContent=[pointProjection(r),pointLevelText(r.level),...pointActivityWeekText(r.activityWeek),JSON.stringify(r,null,2)].filter(Boolean).join("\n");pointsAdjustUncertain=false;$("pointsAdjust").disabled=false;}catch(e){if(id===pointsReadEpoch)$("pointsResult").textContent=e.message;}};
async function loadRankPage(history=[]){
 if(pointsSuspended||!pointsAuthorized)return;clearRankNav();const id=++pointsReadEpoch,after=history.at(-1),body=after?{afterBalance:after.balance,afterUserId:after.userId}:{};
 $("pointsResult").textContent="A saját ranglista lekérése…";
 try{
  const r=await api("points-leaderboard",body);if(id!==pointsReadEpoch||pointsSuspended||!pointsAuthorized)return;
  if(r.cursorStale===true){$("pointsResult").textContent="A lapozási pont megváltozott. Indítsd újra a ranglistát.";return;}
  if(!Array.isArray(r.entries)||r.entries.length>50||typeof r.hasMore!=="boolean"||r.hasMore&&r.entries.length!==50||!r.entries.every(x=>x&&typeof x.user_id==="string"&&/^\d{1,32}$/.test(x.user_id)&&Number.isSafeInteger(x.balance)&&x.balance>0&&x.balance<=1000000))throw Error("A ranglista nem ellenőrizhető.");
  $("pointsResult").textContent="Rangsor teljes egyenleg szerint · "+(history.length+1)+". oldal (élő egyenlegek, lapozás közben változhat)\n"+r.entries.map((x,i)=>(history.length*50+i+1)+". Twitch ID: "+x.user_id+" · "+(x.available===undefined?"Teljes: "+x.balance+" · ":"")+pointProjection(x)).join("\n");
  if(r.scope!=="site-community-virtual-ledger")return;
  const button=(label,fn)=>{const e=document.createElement("button");e.type="button";e.textContent=label;e.onclick=()=>{if(id===pointsReadEpoch&&!pointsSuspended&&pointsAuthorized)fn();};rankNav.append(e);};
  if(history.length)button("Előző ranglistaoldal",()=>loadRankPage(history.slice(0,-1)));
  if(r.hasMore){const last=r.entries.at(-1);button("Következő ranglistaoldal",()=>loadRankPage([...history,{balance:last.balance,userId:last.user_id}]));}
  rankNav.hidden=!rankNav.children.length;
 }catch(e){if(id===pointsReadEpoch)$("pointsResult").textContent=e.message;}
}
$("pointsRank").onclick=()=>loadRankPage();
$("pointsAdjust").onclick=async()=>{
 const button=$("pointsAdjust"),userId=$("pointsUser").value,delta=Number($("pointsDelta").value),reason=$("pointsReason").value.trim();
 if(button.disabled||pointsSuspended||!pointsAuthorized||pointsAdjustUncertain)return;
 if(!/^[1-9]\d{0,31}$/.test(userId)||!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>1000000||!reason||[...reason].length>256){notice("Érvényes Twitch-azonosító, egész pontváltozás és indok szükséges.");return;}
 if(!confirm("A saját munkaterület virtuális pontjainak módosítása (nem Twitch csatornapont): "+userId+" · "+(delta>0?"+":"")+delta+" pont. Indok: "+reason))return;
 clearRankNav();button.disabled=true;const id=++pointsReadEpoch;
 try{const r=await api("points-adjust",{userId,delta,reason,sourceId:crypto.randomUUID(),confirm:true});if(id===pointsReadEpoch&&!pointsSuspended)$("pointsResult").textContent="Naplózott teljes egyenleg. A foglalt és elkölthető pontokhoz kérj friss lekérdezést.\n"+JSON.stringify(r,null,2);}
 catch(e){pointsAdjustUncertain=true;notice("A korrekció eredménye nem igazolt. Újabb művelet előtt kérd le az egyenleget. "+e.message);}
 finally{if(!pointsSuspended&&pointsAuthorized&&!pointsAdjustUncertain)button.disabled=false;}
};
load();

/* Workspace navigation is local-only; changing views never sends a provider request. */
(function initStreamWorkspace(){
 const main=$("main"),old=main.querySelector(".bot-section-nav");if(!old)return;
 const direct=[...main.querySelectorAll(":scope > .bot-panel")];
 const by=id=>$(id)?.closest(".bot-panel");
 const groups=[
  ["overview","Áttekintés","Kapcsolat és aktiválás",[by("connection")]],
  ["commands","Parancsok","Parancsok",[by("commands")]],
  ["timers","Időzítők","Ütemezett üzenetek",[by("timerStates")]],
  ["moderation","Moderáció","Moderáció és szűrők",[by("moderation-panel")]],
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
 const searchLabel=make("label","stream-search-label","Chatbot-funkció keresése"),search=make("input","stream-search");search.id="bot-tool-search";search.type="search";search.placeholder="Időzítő, jutalom, napló…";searchLabel.htmlFor=search.id;
 const results=make("div","stream-search-results");results.setAttribute("aria-live","polite");results.hidden=true;
 rail.classList.add("stream-navigation");rail.append(make("div","stream-rail-title","CHATBOT NÉZETEK"),searchLabel,search,results,tabs);
 const panels=[],buttons=[];const entries=[];
 groups.forEach(([id,label,title,nodes],i)=>{
  const panel=make("section","bot-group");panel.id="bot-"+id+"-panel";panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby","bot-"+id+"-tab");panel.append(make("h2","",title));panel.hidden=true;panel.tabIndex=0;
  const tab=make("button","bot-tab",label);tab.type="button";tab.id="bot-"+id+"-tab";tab.setAttribute("role","tab");tab.setAttribute("aria-controls",panel.id);tabs.append(tab);buttons.push(tab);panels.push(panel);content.append(panel);
  const valid=nodes.filter(Boolean);if(id==="commands"){const heading=panel.querySelector("h2"),header=make("div","v3-command-panel-heading"),actions=make("div","v3-command-panel-actions");actions.append($("add"));header.append(heading,actions);panel.append(header);}valid.forEach(n=>panel.append(n));entries.push({i,label,node:panel});for(const h of panel.querySelectorAll("h2,h3,legend"))entries.push({i,label:h.textContent,node:h});
 });
 // Future panels are never lost if a new module does not yet have a tab mapping.
 direct.filter(n=>n.parentNode===main).forEach(n=>panels[8].append(n));
 const commandList=panels[1].querySelector("#commands"),commandPanel=commandList.closest(".bot-panel");
 commandPanel.classList.add("v3-command-library");
 const oldTitle=commandPanel.querySelector(":scope > h2");if(oldTitle)oldTitle.textContent="Parancstár";
 const beforeList=[...commandPanel.children].filter(node=>node!==commandList&&node.matches("details"));
 const commandTools=make("section","v3-command-tools");commandTools.id="command-tools";commandTools.append(make("h3","","Parancstár eszközei"));commandList.after(commandTools);commandTools.append(...beforeList);
 const reserved=make("p","card-help","Beépített közösségi chatparancsok: !kor, !kilep, !sor, !nyeremeny, !visszavon. Engedélyezett közösségi funkció esetén ezek elsőbbséget élveznek; ne használd őket egyéni aliasnak.");commandTools.append(reserved);
 const filterBar=make("div","v3-command-filters"),searchField=make("div","v3-command-search"),stateField=make("div","v3-command-state");
 const commandSearch=make("input","stream-search");commandSearch.id="command-search";commandSearch.type="search";commandSearch.placeholder="Parancs, alias, csoport vagy válasz";const commandSearchLabel=make("label","stream-search-label","Keresés a parancstárban");commandSearchLabel.htmlFor=commandSearch.id;commandSearch.oninput=filterCommandCards;searchField.append(commandSearchLabel,commandSearch);
 const commandFilter=make("select","");commandFilter.id="command-enabled-filter";const commandFilterLabel=make("label","stream-search-label","Engedélyezési állapot");commandFilterLabel.htmlFor=commandFilter.id;for(const [v,t] of [["all","Összes parancs"],["true","Engedélyezett a piszkozatban"],["false","Kikapcsolt a piszkozatban"]]){const o=make("option","",t);o.value=v;commandFilter.append(o);}commandFilter.onchange=filterCommandCards;stateField.append(commandFilterLabel,commandFilter);
 const commandCount=make("p","note");commandCount.id="command-search-count";commandCount.setAttribute("role","status");filterBar.append(searchField,stateField);const commandHead=make("div","v3-command-table-head");commandHead.setAttribute("aria-hidden","true");for(const title of ["Jelölés","Parancs","Válasz","Kik használhatják","Piszkozat","Művelet"])commandHead.append(make("span","",title));commandList.setAttribute("role","list");commandList.setAttribute("aria-label","Parancsok");commandList.before(filterBar,commandCount,commandHead);
 const facetGrid=make("div","bot-fields command-facets");for(const [id,title] of [["command-group-filter","Csoport szűrése"],["command-tag-filter","Címke szűrése"]]){const l=make("label","",title),sel=make("select","");sel.id=id;l.htmlFor=id;l.append(sel);sel.onchange=filterCommandCards;facetGrid.append(l);}
 const sortLabel=make("label","","Megjelenítési sorrend"),sort=make("select","");sort.id="command-sort";sortLabel.htmlFor=sort.id;for(const [v,t] of [["draft","Piszkozat sorrendje"],["trigger","Parancsnév (A–Z)"],["group","Csoport, majd parancsnév"],["enabled","Engedélyezettek elöl"]]){const option=make("option","",t);option.value=v;sort.append(option);}sort.onchange=filterCommandCards;sortLabel.append(sort);facetGrid.append(sortLabel);
 const libraryLinks=make("nav","command-library-links");const publicLink=make("a","","Nyilvános parancslista");publicLink.href="/chatbot/commands";publicLink.target="_blank";publicLink.rel="noopener noreferrer";libraryLinks.append(publicLink);libraryLinks.setAttribute("aria-label","Parancstár kapcsolódó eszközei");for(const [title,hash] of [["Sablonok és kezdőcsomagok","#command-starter"],["Parancsimportálás","#command-migration"],["Szimulátor","#bot-simulator"]]){const a=make("a","",title);a.href=hash;libraryLinks.append(a);}
 const bulk=make("section","command-bulk");bulk.id="command-bulk";bulk.append(make("h3","","Kötegelt parancskezelés"),make("p","note","Csak a jelenleg látható és kijelölt parancsokat módosítjuk. A szűrésből kikerült elemek kijelölése törlődik. Mentés és aktiválás külön történik."));const selectVisibleLabel=make("label","bot-check"),selectVisible=make("input","");selectVisible.id="command-select-visible";selectVisible.type="checkbox";selectVisibleLabel.append(selectVisible,document.createTextNode("Összes látható kijelölése"));selectVisible.onchange=()=>{for(const row of commandVisibleRows()){if(selectVisible.checked)commandSelection.add(row.dataset.commandId);else commandSelection.delete(row.dataset.commandId);}updateCommandSelection();};const selectedCount=make("p","note");selectedCount.id="command-selected-count";selectedCount.setAttribute("role","status");const bulkActions=make("div","bot-actions");for(const [id,title,action] of [["command-bulk-enable","Kijelöltek engedélyezése",()=>applyCommandBulk(true)],["command-bulk-disable","Kijelöltek kikapcsolása",()=>applyCommandBulk(false)],["command-selection-clear","Kijelölés törlése",()=>{commandSelection.clear();updateCommandSelection();}]]){const b=make("button","",title);b.id=id;b.type="button";b.onclick=action;b.disabled=true;bulkActions.append(b);}const bulkStatus=make("p","note");bulkStatus.id="command-bulk-status";bulkStatus.setAttribute("role","status");const metadata=make("details","command-bulk-metadata");metadata.append(make("summary","","Csoportok és címkék kötegelt rendezése"));const metadataFields=make("div","bot-fields"),metadataModeLabel=make("label","","Művelet"),metadataMode=make("select","");metadataMode.id="command-bulk-metadata-mode";metadataModeLabel.htmlFor=metadataMode.id;for(const [v,t] of [["category","Csoport beállítása / cseréje"],["category-clear","Csoport törlése"],["tag-add","Egy címke hozzáadása"],["tag-remove","Egy címke eltávolítása"]]){const option=make("option","",t);option.value=v;metadataMode.append(option);}metadataModeLabel.append(metadataMode);const metadataValueLabel=make("label","","Csoport vagy címke neve"),metadataValue=make("input","");metadataValue.id="command-bulk-metadata-value";metadataValue.type="text";metadataValueLabel.htmlFor=metadataValue.id;metadataValueLabel.append(metadataValue);metadataFields.append(metadataModeLabel,metadataValueLabel);metadataMode.onchange=()=>{metadataValue.disabled=metadataMode.value==="category-clear";metadataValue.placeholder=metadataMode.value.startsWith("tag")?"pl. információ":"pl. Közösség";};metadataMode.onchange();const metadataApply=make("button","","Rendezés a piszkozatban");metadataApply.id="command-bulk-metadata-apply";metadataApply.type="button";metadataApply.disabled=true;metadataApply.onclick=applyCommandMetadata;metadataValue.onkeydown=e=>{if(e.key==="Enter"&&!metadataApply.disabled){e.preventDefault();applyCommandMetadata();}};metadata.append(metadataFields,make("p","note","Címke hozzáadásakor a többi címke megmarad. Egy parancson legfeljebb 8 címke lehet; túllépés esetén egyik kijelölt parancs sem módosul."),metadataApply);bulk.append(selectVisibleLabel,selectedCount,bulkActions,metadata,commandPolicyPanel(),bulkStatus);const advanced=make("details","v3-command-refine");advanced.id="command-refine";advanced.append(make("summary","","Szűrők"),facetGrid);
 const selectedTools=make("details","v3-command-refine");selectedTools.id="command-selection-tools";selectedTools.append(make("summary","","Kijelöltek"),bulk);
 const toolsLink=make("a","v3-command-tools-link","Sablonok");toolsLink.href="#command-tools";
 const refinements=make("div","v3-command-refinements");refinements.append(advanced,selectedTools,toolsLink);commandCount.before(refinements);commandTools.prepend(libraryLinks);publicCatalogueUi=window.ChatbotPublicCatalogue?.mount(commandTools,{context:()=>loaded&&!saving&&!loading&&publicCatalogueAuthorized?{revision,snapshot:$("draft").value}:null,readDraft:getDraft,apply:setDraft,notify:notice})??null;document.addEventListener("chatbot-status",()=>{if(publicCatalogueSuspended)return;publicCatalogueAuthorized=true;syncDraftState();});document.addEventListener("chatbot-workspace-invalidated",()=>{publicCatalogueAuthorized=false;publicCatalogueUi?.invalidate();syncDraftState();});window.addEventListener("pagehide",()=>{publicCatalogueSuspended=true;publicCatalogueAuthorized=false;publicCatalogueUi?.invalidate();});
 
 const quick=make("div","stream-quick-grid");
 for(const [label,desc,i] of [["Parancstár","Egyéni válaszok és aliasok",1],["Időzítők","Automatikus üzenetek",2],["Automatizáció","Folyamatok és szimuláció",4],["Diagnosztika","Biztonságos állapotlekérés",8]]){
  const b=make("button","stream-quick");b.type="button";b.append(make("strong","",label),make("small","",desc));b.onclick=()=>activate(i,true,true);quick.append(b);
 }
 panels[0].insertBefore(quick,panels[0].children[1]||null);
 shell.append(content);content.prepend(rail);main.append(shell);$("draft").addEventListener("input",()=>{commandSelection.clear();updateCommandSelection();});$("draft").addEventListener("chatbot-draft-changed",updateCommandPolicy);document.addEventListener("chatbot-status",()=>filterCommandCards());new MutationObserver(updateCommandSelection).observe($("save"),{attributes:true,attributeFilter:["disabled"]});filterCommandCards();
 function activate(i,focus=false,historyChange=false){buttons.forEach((b,j)=>{b.setAttribute("aria-selected",String(i===j));b.tabIndex=i===j?0:-1;panels[j].hidden=i!==j;});if(historyChange&&location.hash!=="#bot-"+groups[i][0]){history.pushState(null,"","#bot-"+groups[i][0]);window.scrollTo(0,0);window.dispatchEvent(new Event("sanci-admin-subview"));}const faqOnly=i===4&&location.hash==="#cb-flow-faq";panels[4].classList.toggle("v3-faq-only",faqOnly);panels[4].querySelector(":scope > h2").textContent=faqOnly?"GYIK és kulcsszavak":groups[4][2];if(focus)buttons[i].focus();}
 const fromHash=()=>{const hash=location.hash.slice(1);let i=new URLSearchParams(location.search).has("managed_operator")?0:groups.findIndex(g=>"bot-"+g[0]===hash);if(i<0&&hash==="cb-flow-faq")i=4;if(i<0&&hash==="bot-setup-checks")i=0;if(i<0){const target=document.getElementById(hash);i=panels.findIndex(p=>target&&p.contains(target));}if(hash==="bot-simulator")i=4;activate(i<0?1:i);};
 buttons.forEach((b,i)=>{b.onclick=()=>activate(i,false,true);b.onkeydown=e=>{let j;if(["ArrowRight","ArrowDown"].includes(e.key))j=(i+1)%buttons.length;else if(["ArrowLeft","ArrowUp"].includes(e.key))j=(i+buttons.length-1)%buttons.length;else if(e.key==="Home")j=0;else if(e.key==="End")j=buttons.length-1;else return;e.preventDefault();activate(j,true,true);};});
 const orientation=()=>tabs.setAttribute("aria-orientation","horizontal");orientation();
 search.oninput=()=>{results.replaceChildren();const q=search.value.trim().toLocaleLowerCase("hu");results.hidden=!q;if(!q)return;const fold=v=>String(v).normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu");const dynamic=panels.flatMap((panel,i)=>[...panel.querySelectorAll("h2,h3,h4,legend")].filter(n=>!n.closest("[hidden]:not(.bot-group)")).map(node=>({i,label:node.textContent,node})));const found=[...entries.filter(e=>e.node.classList.contains("bot-group")),...dynamic].filter(e=>fold(e.label).includes(fold(q))).slice(0,20);for(const item of found){const b=make("button","",groups[item.i][1]+" · "+item.label);b.type="button";b.onclick=()=>{activate(item.i,false,true);for(let details=item.node.closest("details");details;details=details.parentElement?.closest("details"))details.open=true;item.node.tabIndex=-1;item.node.focus({preventScroll:true});item.node.scrollIntoView({block:"start"});};results.append(b);}if(!found.length)results.append(make("small","","Nincs találat."));};
 addEventListener("popstate",fromHash);addEventListener("hashchange",fromHash);fromHash();
})();

/* Structured timer draft editor. The server compiler remains the authority. */
(function initTimerEditor(){
 const host=$("timerStates")?.closest(".bot-panel");if(!host)return;
 const section=document.createElement("section");section.className="bot-panel";section.id="timer-editor";
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const title=make("h2","Időzítők szerkesztése"),intro=make("p","A módosítás piszkozat. Mentés után külön aktiválás szükséges. A központi bot időzítője azonos kiadásban lévő, nyilvános, pontköltség és parancs-cooldown nélküli chatválaszt hivatkozhat, egyező adásfeltételekkel; statikus szöveg és támogatott stream-változók használhatók. Kategóriafeltétel esetén csak a frissen igazolt Twitch-játékkategóriában küld; ismeretlen állapotban nem küld.");
 const add=make("button","Új időzítő");add.id="timer-add";add.type="button";const rows=make("div");rows.id="timer-list";
 const presets=[
  {id:"follow",label:"Közösségi emlékeztető",minutes:10,messages:5,contributors:2,window:300,items:["Ha jól érzed magad, kövesd a csatornát! Köszönöm, hogy itt vagy."]},
  {id:"rules",label:"Chat szabályai",minutes:20,messages:8,contributors:3,window:600,items:["Figyeljünk egymásra a chatben: tisztelet, türelem és spammentes beszélgetés. Köszönjük!"]},
  {id:"community",label:"Közösségi üzenetek rotációja",minutes:15,messages:6,contributors:2,window:300,items:["Örülünk, hogy csatlakoztál! Hogy telik a napod?","Ha most jársz itt először, nyugodtan köszönj a chatben!","Köszönjük, hogy velünk töltöd az idődet. Jó szórakozást!"]},
  {id:"break",label:"Szünet és hidratálás",minutes:30,messages:5,contributors:2,window:600,items:["Itt az ideje egy rövid nyújtózásnak vagy egy pohár víznek!"]}
 ];
 const library=make("section","","timer-library");library.id="timer-library";library.append(make("h3","Gyors beállítás · időzítősablonok"),make("p","A sablonok csak élő adásban, megfelelő aktivitás mellett küldenek, és kikapcsolt állapotban kerülnek a piszkozatba. Az előnézet nem időzít küldést.","note"));
 const choice=make("select");choice.id="timer-preset-choice";for(const p of presets){const o=make("option",p.label);o.value=p.id;choice.append(o);}const label=make("label","Időzítősablon");label.htmlFor=choice.id;
 const minutes=make("select");minutes.id="timer-preset-minutes";for(const n of [5,10,15,20,30,45,60]){const o=make("option",n+" perc");o.value=String(n);minutes.append(o);}minutes.value="10";const minuteLabel=make("label","Ismétlési idő");minuteLabel.htmlFor=minutes.id;
 const control=make("div","","bot-fields");const choiceGroup=make("div");choiceGroup.append(label,choice);const cadenceGroup=make("div");cadenceGroup.append(minuteLabel,minutes);control.append(choiceGroup,cadenceGroup);
 const info=make("p","","note"),results=make("div","","timer-preset-results"),status=make("p","","note");status.id="timer-preset-status";status.setAttribute("role","status");let pending=null;
 const button=(text,handler)=>{const b=make("button",text);b.type="button";b.onclick=handler;return b;};
 const selected=()=>presets.find(p=>p.id===choice.value);
 const refreshInfo=()=>{const p=selected();info.textContent=p.items.length+" üzenet · "+p.messages+" chatüzenet és "+p.contributors+" külön résztvevő az utolsó "+(p.window/60)+" percben. "+(p.items.length>1?"A válaszok sorrendben váltják egymást.":"Mindig ugyanaz a szöveg.");};
 const validDraft=()=>{const d=getDraft();if(!d||!Array.isArray(d.timers)||d.timers.some(t=>!t||!Array.isArray(t.rotation?.items)||t.rotation.items.some(i=>!i||typeof i.value!=="string")))throw Error("Érvénytelen időzítő-piszkozat.");return d;};
 const normalized=x=>x.normalize("NFKC").trim().replace(/\s+/gu," ").toLocaleLowerCase("hu");
 const conflicts=(d,p)=>{const used=new Set(d.timers.flatMap(t=>t.rotation.items.filter(i=>i.kind==="text").map(i=>normalized(i.value))));return p.items.filter(text=>used.has(normalized(text)));};
 const invalidate=()=>{pending=null;apply.disabled=true;results.replaceChildren();status.textContent="A folytatáshoz készíts új előnézetet.";};
 const apply=button("Időzítő hozzáadása",()=>{try{if(!loaded||!pending)return;const d=validDraft();if(pending.snapshot!==$("draft").value){invalidate();return;}const p=selected();if(p.id!==pending.id||Number(minutes.value)!==pending.minutes||d.timers.length>=30||conflicts(d,p).length){invalidate();return;}const id=crypto.randomUUID();const t={id,revision:Math.max(1,revision),enabled:false,timezone:"Europe/Budapest",schedule:{kind:"interval",anchorAt:Date.now(),intervalSeconds:pending.minutes*60},startAt:null,endAt:null,livePolicy:"live-only",channelId:null,gameIds:[],quietHours:null,activity:{windowSeconds:p.window,minMessages:p.messages,minContributors:p.contributors},cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:p.items.map(value=>({id:crypto.randomUUID(),kind:"text",value,weight:1}))}};pending=null;apply.disabled=true;open.add(id);d.timers.push(t);setDraft(d);results.replaceChildren();status.textContent="Kikapcsolt időzítő hozzáadva. Az alábbi szerkesztőben ellenőrizd az üzeneteket, engedélyezd, majd mentsd és aktiváld külön.";notice("Időzítősablon hozzáadva, nincs éles módosítás.");}catch(e){status.textContent=e.message;}});apply.id="timer-preset-apply";apply.disabled=true;
 const preview=button("Időzítő előnézete",()=>{invalidate();try{if(!loaded)return;const d=validDraft(),p=selected(),cadence=Number(minutes.value),duplicates=conflicts(d,p);if(![5,10,15,20,30,45,60].includes(cadence))throw Error("Nem támogatott ismétlési idő.");const card=make("div","","bot-card");card.append(make("strong",p.label+" · "+cadence+" perc"),make("p","Csak élő adásban · "+p.messages+" üzenet, "+p.contributors+" chatelő / "+(p.window/60)+" perc · Kikapcsolt piszkozat","note"));const list=make("ol");for(const text of p.items){const li=make("li",text);if(duplicates.includes(text))li.append(make("p","Már szerepel egy időzítőben.","warn"));list.append(li);}card.append(list);results.append(card);if(d.timers.length>=30){status.textContent="Elérted a 30 időzítős korlátot.";return;}if(duplicates.length){status.textContent="Ütközés: legalább egy üzenet már létezik. A meglévő időzítőket nem írjuk felül. Válassz másik sablont.";return;}pending={snapshot:$("draft").value,id:p.id,minutes:cadence};apply.disabled=false;status.textContent="Ellenőrizd az előnézetet; "+(30-d.timers.length)+" szabad időzítőhely."; }catch(e){status.textContent=e.message;}});preview.id="timer-preset";
 const actions=make("div","","bot-actions");actions.append(preview,apply);library.append(control,info,actions,status,results);
 choice.onchange=()=>{minutes.value=String(selected().minutes);refreshInfo();invalidate();};minutes.onchange=invalidate;refreshInfo();
 const calendar=make("section","","timer-library timer-agenda");calendar.id="timer-agenda";calendar.append(make("h3","Következő időpontok · 7 nap"),make("p","A szerver meglévő időzítőszimulátora kiszámítja időzítőnként az első következő időpontot. Ez nem a hét összes ismétlődése, nem küldési ígéret. A naptári napok budapesti idő szerint jelennek meg; minden időzítő saját időzónáját külön feltüntetjük.","note"));
 const calendarLabel=make("label","Teszt adásállapota"),calendarLive=make("select");calendarLive.id="timer-agenda-live";calendarLabel.htmlFor=calendarLive.id;for(const [v,t] of [["live","Élő adás (minta)"],["offline","Offline (minta)"],["unknown","Ismeretlen adásállapot"]]){const o=make("option",t);o.value=v;calendarLive.append(o);}
 const calendarStatus=make("p","A szerveroldali próba még nem futott.","note");calendarStatus.id="timer-agenda-status";calendarStatus.setAttribute("role","status");const calendarResults=make("div","","timer-agenda-results");calendarResults.id="timer-agenda-results";
 let calendarJob=0,calendarBusy=false,calendarStarted=false,calendarRevision=null;
 const invalidateCalendar=()=>{calendarJob++;if(calendarStarted){calendarResults.replaceChildren();calendarStatus.textContent="A piszkozat vagy a próba beállítása változott. Futtasd újra az időzítőpróbát.";}};calendarLive.onchange=invalidateCalendar;
 const dateKey=(stamp,zone)=>{const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(stamp));return ["year","month","day"].map(type=>parts.find(p=>p.type===type)?.value).join("-");};
 const stampLabel=(stamp,zone)=>new Intl.DateTimeFormat("hu-HU",{timeZone:zone,dateStyle:"medium",timeStyle:"short"}).format(new Date(stamp));
 const timerReasons={"invalid-context":"Hibás próbaadat","disabled":"Kikapcsolt piszkozat","paused":"Szünetel","revision-mismatch":"Eltérő revízió","channel-mismatch":"Eltérő csatorna","before-start":"A kezdő időpont előtt","ended":"Lejárt","not-due":"Még nem esedékes","already-processed":"Már feldolgozva","stale-occurrence":"Túl régi esedékesség","quiet-hours":"Csendes időszak","live-required":"Élő adás szükséges","offline-required":"Offline állapot szükséges","game-offline-conflict":"Kategória és offline feltétel ütközik","game-unavailable":"Nincs igazolt kategória a mintában","game-mismatch":"Másik kategória","title-offline-conflict":"Offline és adáscím feltétele ütközik","title-unavailable":"Nincs igazolt adáscím a mintában","title-mismatch":"Eltérő adáscím","activity-unavailable":"Nincs chataktivitási adat a mintában","insufficient-messages":"Kevés chatüzenet","insufficient-contributors":"Kevés chatelő","cooldown":"Várakozási idő","rate-limited":"Küldési korlátozás","budget-unavailable":"Nincs küldési keret","budget-exhausted":"Elfogyott a küldési keret","shared-timer-spacing":"Az időzítők közötti közös küldési szünet","invalid-rotation":"Hibás üzenetrotáció"};
 const focusTimer=id=>{open.add(id);render();const item=[...rows.children].find(r=>r.dataset.timerId===id);if(item){item.open=true;item.querySelector("summary")?.focus();item.scrollIntoView({block:"start"});}};
 const calendarPreview=button("Időzítők szerveroldali próbája",async()=>{if(!loaded||calendarBusy||saving||loading)return;let d;try{d=validDraft();}catch(e){calendarStatus.textContent=e.message;return;}if(!d.timers.length){calendarStatus.textContent="Nincs időzítő a piszkozatban.";calendarResults.replaceChildren();return;}const snapshot=$("draft").value,expectedRevision=revision,liveStatus=calendarLive.value,job=++calendarJob;calendarStarted=true;calendarRevision=expectedRevision;calendarBusy=true;calendarPreview.disabled=true;calendarResults.replaceChildren();calendarStatus.textContent="A piszkozat szimulációja folyamatban…";try{const result=await api("simulate",{revision:expectedRevision,draft:d,text:d.prefix+"timerpreview",badges:[],liveStatus});if(job!==calendarJob||snapshot!==$("draft").value||expectedRevision!==revision||liveStatus!==calendarLive.value)return;if(result?.simulationOnly!==true||!Array.isArray(result.timers)||result.timers.length!==d.timers.length||new Set(result.timers.map(t=>t?.id)).size!==d.timers.length||d.timers.some(t=>!result.timers.find(r=>r?.id===t.id)))throw Error("A szerver nem adott ellenőrizhető időzítő-eredményt.");
   const week=make("div","","timer-week"),zone="Europe/Budapest",today=dateKey(Date.now(),zone),start=Date.parse(today+"T00:00:00Z"),days=new Map();for(let i=0;i<7;i++){const stamp=start+i*86400000,key=new Date(stamp).toISOString().slice(0,10),card=make("section","","timer-day");card.append(make("h4",new Intl.DateTimeFormat("hu-HU",{timeZone:"UTC",weekday:"short",month:"short",day:"numeric"}).format(new Date(stamp))));const list=make("div","","timer-day-items");days.set(key,list);card.append(list);week.append(card);}
   const later=make("div","","timer-day-items"),none=make("div","","timer-day-items");const sorted=[...result.timers].sort((a,b)=>(a.nextDueAt??Infinity)-(b.nextDueAt??Infinity));let scheduled=0;
   for(const r of sorted){const t=d.timers.find(t=>t.id===r.id),card=make("article","","timer-agenda-item");const label=(t.rotation.items[0]?.value||"Időzítő").slice(0,80);card.append(make("strong",label),make("p",t.enabled?"Engedélyezett a piszkozatban":"Kikapcsolt a piszkozatban","note"));const due=Number.isSafeInteger(r.nextDueAt)&&r.nextDueAt>0?r.nextDueAt:null;if(due!==null){scheduled++;card.append(make("p",stampLabel(due,zone)+" · Budapest"),make("p",stampLabel(due,t.timezone)+" · "+t.timezone,"note"));}else card.append(make("p","Nincs következő időpont a próba szerint.","note"));card.append(make("p","Próba most: "+(r.decision==="run"?"küldési szándék szimulálva":timerReasons[r.reason]||"Nem küldene választ"),"note"));const edit=button("Szerkesztés",()=>focusTimer(t.id));edit.setAttribute("aria-label",label+" – időzítő szerkesztése");card.append(edit);const host=due===null?none:days.get(dateKey(due,zone))||later;host.append(card);}
   for(const list of days.values())if(!list.children.length)list.append(make("p","Nincs következő időpont","note"));calendarResults.append(week);for(const [title,list] of [["A következő 7 napon kívül",later],["Nincs következő időpont",none]])if(list.children.length){const block=make("section","","timer-agenda-other");block.append(make("h4",title),list);calendarResults.append(block);}calendarStatus.textContent=scheduled+" / "+d.timers.length+" időzítőhöz van következő ütemezett időpont. A próba nem használ valódi kategória-, aktivitás- vagy küldési adatot.";
  }catch(e){if(job===calendarJob)calendarStatus.textContent=e.message;}finally{calendarBusy=false;calendarPreview.disabled=!loaded||saving||loading;}});calendarPreview.id="timer-agenda-preview";calendarPreview.disabled=true;calendar.append(calendarLabel,calendarLive,calendarPreview,calendarStatus,calendarResults);
 const timerHelp=make("details");
 timerHelp.append(make("summary","Időzítési feltételek"),intro);
 const draftCount=make("p","","note");
 draftCount.id="timer-draft-count";
 const header=make("div","","bot-actions");
 header.append(title,add);
 section.append(header,draftCount,rows,timerHelp,library,calendar);host.before(section);
 const open=new Set();
 const update=(id,fn)=>{try{const d=getDraft(),t=d.timers.find(x=>x.id===id);if(!t)return;fn(t,d);$("draft").value=JSON.stringify(d,null,2);$("draft").dispatchEvent(new Event("chatbot-draft-changed"));}catch{notice("Érvénytelen időzítő-piszkozat.");}};
 const defaultSchedule=k=>k==="weekly"?{kind:k,weekdays:[1,2,3,4,5],minuteOfDay:720}:k==="once"?{kind:k,localDate:new Date().toISOString().slice(0,10),minuteOfDay:720}:{kind:"interval",anchorAt:Date.now(),intervalSeconds:600};
 const item=()=>({id:crypto.randomUUID(),kind:"text",value:"Szia! Üdv a SANCI közösségben!",weight:1});
 const dialog=$("timer-dialog"),form=$("timer-create-form"),error=$("timer-create-error");
 add.setAttribute("aria-haspopup","dialog");add.setAttribute("aria-controls",dialog.id);add.dataset.adminDialogTrigger="";
 const updateFields=()=>{const interval=form.elements.kind.value==="interval";$("timer-create-minutes").hidden=!interval;form.elements.minutes.disabled=!interval;$("timer-create-schedule-hint").hidden=interval;};
 add.onclick=()=>{if(!loaded||loading||saving||dialog.open)return;form.reset();dialog.returnValue="";error.textContent="";updateFields();dialog.showModal();form.elements.message.focus();};
 form.elements.kind.onchange=updateFields;
 $("timer-create-cancel").onclick=()=>dialog.close();
 dialog.addEventListener("close",()=>{if(!open.has(dialog.returnValue))add.focus();});
 form.onsubmit=e=>{
  e.preventDefault();if(!dialog.open||!loaded||loading||saving||!form.reportValidity())return;
  try{
   const d=getDraft(),text=form.elements.message.value.trim();
   if(!Array.isArray(d.timers))throw Error("Érvénytelen időzítő-piszkozat.");
   if(d.timers.length>=30)throw Error("Legfeljebb 30 időzítő adható hozzá.");
   if(!text||text.startsWith("/")||/[\p{Cc}\p{Cs}]/u.test(text))throw Error("Adj meg érvényes szöveges üzenetet (nem perjeles chatparancsot).");
   const id=crypto.randomUUID(),schedule=defaultSchedule(form.elements.kind.value);
   if(schedule.kind==="interval")schedule.intervalSeconds=Number(form.elements.minutes.value)*60;
   open.add(id);d.timers.push({id,revision:Math.max(1,revision),enabled:false,timezone:"Europe/Budapest",schedule,startAt:null,endAt:null,livePolicy:form.elements.policy.value,channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[{...item(),value:text}]}});
   setDraft(d);dialog.close(id);
   notice("Az időzítő kikapcsolva bekerült a piszkozatba. Nem aktiváltuk.");
   focusTimer(id);
  }catch(e){error.textContent=e.message;}
 };
 function render(){
  let d;try{d=getDraft();if(!Array.isArray(d.timers))throw Error();}catch{draftCount.textContent="";rows.replaceChildren(make("p","Érvénytelen JSON; az időzítők nem szerkeszthetők."));add.disabled=true;preview.disabled=true;return;}
  draftCount.textContent=loaded ? "Piszkozat: "+d.timers.length+" időzítő, ebből "+d.timers.filter(timer=>timer?.enabled===true).length+" engedélyezett." : "";
  add.disabled=!loaded||d.timers.length>=30;preview.disabled=!loaded;rows.replaceChildren();if(!d.timers.length){rows.append(make("p","Még nincs időzítő."));return;}
  for(const t of d.timers){if(!t||!t.schedule||!t.rotation||!Array.isArray(t.rotation.items))continue;
   const box=make("details","","timer-editor-row");box.dataset.timerId=t.id;box.open=open.has(t.id);box.ontoggle=()=>{if(box.open)open.add(t.id);else open.delete(t.id);};
   const summary=make("summary","","v3-timer-record"),slot=t.rotation.items[0];
   const references=slot?.kind==="command"&&Array.isArray(d.commands)?d.commands.filter(command=>command?.id===slot.value):[];
   const sample=slot?.kind==="command"?(references.length===1?"Parancs: "+d.prefix+references[0].trigger:"Nem elérhető parancshivatkozás"):String(slot?.value||"Nincs megadott üzenet");
   const interval=t.schedule.intervalSeconds;
   const cadence=t.schedule.kind==="weekly"?"Heti ütemezés":t.schedule.kind==="once"?"Egyszeri · "+String(t.schedule.localDate||"—"):Number.isFinite(interval)&&interval>0?(interval%60===0?interval/60+" percenként":interval+" másodpercenként"):"Ellenőrizendő ütemezés";
   const timerState=make("span",t.enabled?"Engedélyezett":"Kikapcsolt","v3-command-summary-state");timerState.dataset.enabled=String(!!t.enabled);
   summary.append(make("strong",String(t.name||sample),"v3-timer-name"),make("span",cadence,"v3-timer-cadence"),timerState);box.append(summary);
   const fields=make("div","","bot-fields");box.append(fields);
   const field=(parent,label,type,value,fn,opts=[],min,max)=>{const l=make("label",label),el=make(type==="select"?"select":"input");if(type==="select"){for(const [v,txt] of opts){const o=make("option",txt);o.value=v;el.append(o);}}else el.type=type;if(type==="checkbox"){l.className="bot-check";el.checked=!!value;}else el.value=value??"";if(min!==undefined)el.min=min;if(max!==undefined)el.max=max;el.onchange=()=>{if(!el.checkValidity()){el.reportValidity();return;}fn(type==="number"?Number(el.value):type==="checkbox"?el.checked:el.value);};l.append(el);parent.append(l);return el;};
   field(fields,"Engedélyezett","checkbox",t.enabled,v=>update(t.id,x=>x.enabled=v));
   field(fields,"Időzóna (IANA)","text",t.timezone,v=>update(t.id,x=>x.timezone=v));
   field(fields,"Ütemezés","select",t.schedule.kind,v=>update(t.id,x=>x.schedule=defaultSchedule(v)),[["interval","Ismétlődő"],["weekly","Heti"],["once","Egyszeri"]]);
   const utcInput=value=>Number.isSafeInteger(value)?new Date(value).toISOString().slice(0,16):"";
   const utcValue=value=>value?Date.parse(value+"Z"):null;
   const clockInput=minute=>String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
   const clockValue=value=>{const [h,m]=value.split(":").map(Number);return h*60+m;};
   if(t.schedule.kind==="interval"){const quickMinutes=field(fields,"Ismétlés percekben (gyors)","select",[1,5,10,15,20,30,45,60,120].includes(t.schedule.intervalSeconds/60)?String(t.schedule.intervalSeconds/60):"custom",v=>{if(v!=="custom")update(t.id,x=>x.schedule.intervalSeconds=Number(v)*60);},[["custom","Egyéni · másodpercben szerkeszthető"],...[1,5,10,15,20,30,45,60,120].map(v=>[String(v),v+" perc"])]);field(fields,"Ismétlés (mp)","number",t.schedule.intervalSeconds,v=>update(t.id,x=>x.schedule.intervalSeconds=v),[],60,604800);field(fields,"Ütemezési kezdőpont (UTC)","datetime-local",utcInput(t.schedule.anchorAt),v=>{if(v)update(t.id,x=>x.schedule.anchorAt=utcValue(v));});}
   else {field(fields,"Helyi idő","time",clockInput(t.schedule.minuteOfDay),v=>{if(v)update(t.id,x=>x.schedule.minuteOfDay=clockValue(v));});if(t.schedule.kind==="weekly"){const weekdays=make("fieldset","","timer-weekday-picker");weekdays.append(make("legend","Ismétlődési napok"));const dayActions=make("div","","bot-actions");for(const [label,values,key] of [["Hétköznap",[1,2,3,4,5],"work"],["Hétvége",[0,6],"weekend"],["Mindennap",[0,1,2,3,4,5,6],"all"]]){const b=button(label,()=>{update(t.id,x=>x.schedule.weekdays=values);[...rows.children].find(r=>r.dataset.timerId===t.id)?.querySelector('[data-week-choice="'+key+'"]')?.focus();});b.dataset.weekChoice=key;dayActions.append(b);}weekdays.append(dayActions);const dayGrid=make("div","","timer-weekday-grid");for(const [day,label] of [[1,"Hétfő"],[2,"Kedd"],[3,"Szerda"],[4,"Csütörtök"],[5,"Péntek"],[6,"Szombat"],[0,"Vasárnap"]]){const l=field(dayGrid,label,"checkbox",t.schedule.weekdays.includes(day),checked=>{const next=new Set(t.schedule.weekdays);if(checked)next.add(day);else next.delete(day);if(!next.size){notice("Legalább egy nap szükséges.");const input=[...rows.children].find(r=>r.dataset.timerId===t.id)?.querySelector('[data-week-day="'+day+'"]');if(input)input.checked=true;return;}update(t.id,x=>x.schedule.weekdays=[...next].sort((a,b)=>a-b));[...rows.children].find(r=>r.dataset.timerId===t.id)?.querySelector('[data-week-day="'+day+'"]')?.focus();});l.dataset.weekDay=String(day);}weekdays.append(dayGrid);fields.append(weekdays);}else field(fields,"Helyi dátum","date",t.schedule.localDate,v=>update(t.id,x=>x.schedule.localDate=v));}
   field(fields,"Kezdő időpont (UTC, opcionális)","datetime-local",utcInput(t.startAt),v=>update(t.id,x=>x.startAt=utcValue(v)));
   field(fields,"Lejárat (UTC, opcionális)","datetime-local",utcInput(t.endAt),v=>update(t.id,x=>x.endAt=utcValue(v)));
   field(fields,"Csendes időszak (helyi idő)","checkbox",!!t.quietHours,v=>update(t.id,x=>x.quietHours=v?{startMinute:1320,endMinute:420}:null));
   if(t.quietHours){field(fields,"Csendes időszak kezdete","time",clockInput(t.quietHours.startMinute),v=>{if(v)update(t.id,x=>x.quietHours.startMinute=clockValue(v));});field(fields,"Csendes időszak vége","time",clockInput(t.quietHours.endMinute),v=>{if(v)update(t.id,x=>x.quietHours.endMinute=clockValue(v));});}
   field(fields,"Adásállapot","select",t.livePolicy,v=>{if(v==="offline-only"&&(t.gameIds?.length||t.titleEquals!==undefined))return notice("A kategória- és címfeltétel csak élő adásban ellenőrizhető. Előbb töröld a feltételeket.");update(t.id,x=>x.livePolicy=v);},[["always","Mindig"],["live-only","Csak élő"],["offline-only","Csak offline"]]);
   const exactTitle=field(fields,"Pontos élő adáscím (opcionális)","text",t.titleEquals??"",v=>{if(v!==""&&(v.length>280||!v.trim()||/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v)||t.livePolicy==="offline-only")){notice("1–280 érvényes karakter szükséges, és az adáscím feltétele csak élő adásban ellenőrizhető.");return;}update(t.id,x=>{if(v==="")delete x.titleEquals;else x.titleEquals=v;});});exactTitle.maxLength=280;exactTitle.placeholder="Üres = bármely adáscím";
   fields.append(make("p","A címnek pontosan egyeznie kell (kis- és nagybetűk, szóközök is). Hiányzó vagy megváltozott élő Twitch-cím esetén nincs küldés. A szabad szöveges Twitch-címkék nem támogatottak.","note"));
   const gameField=field(fields,"Kategóriaazonosítók (opcionális, vesszővel)","text",(t.gameIds||[]).join(", "),v=>{const ids=[...new Set(v.split(",").map(x=>x.trim()).filter(Boolean))];if(ids.length>16||ids.some(x=>!/^\d{1,20}$/.test(x))||ids.length&&t.livePolicy==="offline-only"){notice("Legfeljebb 16 számszerű Twitch kategóriaazonosító adható meg, nem offline időzítőhöz.");return;}update(t.id,x=>x.gameIds=ids);});gameField.placeholder="Üres = bármely kategória";
   const searchBox=make("div","","bot-card"),searchLabel=make("label","Játék vagy kategória neve"),query=make("input"),search=make("button","Keresés a Twitch-en"),choices=make("select"),choose=make("button","Kategória hozzáadása"),feedback=make("p","","note");query.maxLength=80;searchLabel.append(query);search.type=choose.type="button";choices.setAttribute("aria-label","Kategória találatok");choose.disabled=true;search.disabled=!state?.broadcaster;search.onclick=async()=>{if(query.value.trim().length<2)return feedback.textContent="Írj legalább két karaktert.";search.disabled=true;choose.disabled=true;try{const r=await fetch("/api/integrations/twitch/categories?q="+encodeURIComponent(query.value.trim()),{credentials:"same-origin",cache:"no-store"}),j=await r.json();if(!r.ok||!j.ok)throw Error();choices.replaceChildren();for(const item of j.data.items||[])if(/^\d{1,20}$/.test(item.id)&&typeof item.name==="string"){const opt=make("option",item.name);opt.value=item.id;choices.append(opt);}feedback.textContent=choices.length?choices.length+" találat":"Nincs találat.";choose.disabled=!choices.length;}catch{feedback.textContent="A keresés nem sikerült. Ellenőrizd a Twitch-kapcsolatot.";}finally{search.disabled=false;}};choose.onclick=()=>{if(t.livePolicy==="offline-only")return notice("Kategóriafeltétel csak élő adásban használható.");update(t.id,x=>{const ids=[...new Set([...(x.gameIds||[]),choices.value])];if(ids.length<=16)x.gameIds=ids;else notice("Legfeljebb 16 kategória adható meg.");});};searchBox.append(searchLabel,search,choices,choose,feedback);fields.append(searchBox);
   const liveTimer=state?.timerStates?.find(r=>r.timer_id===t.id);const stamp=x=>Number.isSafeInteger(x)&&x>0?new Date(x).toLocaleString("hu-HU"):"még nincs";
   const why={"game-offline-conflict":"Kategóriafeltétel csak élő adásban használható.","game-unavailable":"Nem érkezett friss, ellenőrzött Twitch-kategória.","game-mismatch":"Az aktuális kategória nem szerepel a listán.","title-offline-conflict":"Adáscím-feltétel csak élő adásban használható.","title-unavailable":"Nincs friss, ellenőrzött adáscím vagy az adás megváltozott.","title-mismatch":"Az aktuális adáscím nem egyezik pontosan.","insufficient-messages":"Kevés chatüzenet az aktivitási ablakban.","insufficient-contributors":"Kevés külön résztvevő.","live-required":"Nem igazolt élő adás.","quiet-hours":"Csendes időszak.","cooldown":"Várakozási idő.","budget-exhausted":"Küldési keret elfogyott.","shared-timer-spacing":"Az időzítők közös küldési szünete miatt kimaradt; nem kerül később sorra."};
   if(liveTimer?.last_reason)box.append(make("p","Utolsó eredmény: "+(why[liveTimer.last_reason]||liveTimer.last_reason),"note"));
   box.append(make("p",liveTimer?"Saját bot aktív kiadása: következő időpont "+stamp(liveTimer.next_due_at)+" · utolsó feldolgozás "+stamp(liveTimer.last_processed_at)+" · utolsó siker "+stamp(liveTimer.last_success_at):"Nincs futási állapot. Az engedélyezés és mentés után aktiválni kell.","note"));
   field(fields,"Cooldown (mp)","number",t.cooldownSeconds,v=>update(t.id,x=>x.cooldownSeconds=v),[],0,604800);
   field(fields,"Legnagyobb késés (mp)","number",t.maxLatenessSeconds,v=>update(t.id,x=>x.maxLatenessSeconds=v),[],0,3600);
   field(fields,"Prioritás","number",t.priority,v=>update(t.id,x=>x.priority=v),[],0,100);
   field(fields,"Chat aktivitási feltétel","checkbox",!!t.activity,v=>update(t.id,x=>x.activity=v?{windowSeconds:300,minMessages:5,minContributors:2}:null));
   if(t.activity){fields.append(make("p","Közös botnál külön aktivitási szolgáltatási kapu és mindkét küszöbre legfeljebb 2000 szükséges. UTC-naponta legfeljebb 2000 megfigyelt üzenet számít a mintába; ez nem nézési idő vagy teljes chatforgalom. A saját bot külön korlátai változatlanok.","note"));for(const [key,label,min,max] of [["windowSeconds","Aktivitásablak (mp)",60,3600],["minMessages","Min. üzenet",0,10000],["minContributors","Min. külön chatelő",0,10000]])field(fields,label,"number",t.activity[key],v=>update(t.id,x=>x.activity[key]=v),[],min,max);}
   field(fields,"Forgatás","select",t.rotation.mode,v=>update(t.id,x=>{x.rotation.mode=v;if(v!=="weighted")x.rotation.items.forEach(i=>i.weight=1);}),[["sequential","Sorrendben"],["random","Véletlen"],["weighted","Súlyozott"]]);
   const rotation=make("fieldset");rotation.append(make("legend","Üzenetrotáció"));box.append(rotation);
   for(const r of t.rotation.items){const rbox=make("div","","bot-card"),change=(key,v)=>update(t.id,x=>{const row=x.rotation.items.find(i=>i.id===r.id);if(row)row[key]=v;});
    field(rbox,"Típus","select",r.kind,v=>update(t.id,x=>{const row=x.rotation.items.find(i=>i.id===r.id);row.kind=v;row.value=v==="text"?"Szia!":(d.commands[0]?.id||"");}),[["text","Szöveg"],["command","Parancs ID"],...(r.kind==="action"?[["action","Nem támogatott művelet"]]:[])]);
    if(r.kind==="command"){const choices=(d.commands||[]).filter(c=>!String(c.trigger).includes(" ")).map(c=>[c.id,c.trigger+" · "+c.id]);if(!choices.some(([id])=>id===r.value))choices.unshift([r.value,"Hiányzó / válassz parancsot"]);field(rbox,"Parancs","select",r.value,v=>change("value",v),choices);}
    else field(rbox,"Üzenet","text",r.value,v=>change("value",v));
    if(t.rotation.mode==="weighted")field(rbox,"Súly","number",r.weight,v=>change("weight",v),[],1,100);
    const remove=make("button","Üzenet törlése");remove.type="button";remove.disabled=t.rotation.items.length<=1;remove.onclick=()=>update(t.id,x=>x.rotation.items=x.rotation.items.filter(i=>i.id!==r.id));rbox.append(remove);rotation.append(rbox);
   }
   const addItem=make("button","Üzenet hozzáadása");addItem.type="button";addItem.disabled=t.rotation.items.length>=20;addItem.onclick=()=>update(t.id,x=>x.rotation.items.push(item()));rotation.append(addItem);
   const related=make("details","","timer-references");related.append(make("summary","Kapcsolódó automatizációk"));const relatedBody=make("div","","chatbot-reference-body");related.append(relatedBody);chatbotReferencePanel(relatedBody,d,"timer",t.id);box.append(related);
   const remove=make("button","Időzítő törlése piszkozatból","danger");remove.type="button";remove.onclick=()=>removeChatbotDraftItem("timer",t.id);box.append(remove);rows.append(box);
  }
 }
 $("draft").addEventListener("chatbot-draft-changed",()=>{if(pending)invalidate();invalidateCalendar();render();});$("draft").addEventListener("input",()=>{if(pending)invalidate();invalidateCalendar();});$("draft").addEventListener("change",render);render();
 // load() initially sets the draft before flipping loaded; recheck after completion.
 document.addEventListener("chatbot-status",()=>{if(calendarStarted&&calendarRevision!==revision)invalidateCalendar();render();calendarPreview.disabled=!loaded||calendarBusy;});
 new MutationObserver(()=>{add.disabled=!loaded||(()=>{try{return getDraft().timers.length>=30;}catch{return true;}})();}).observe($("status"),{childList:true,subtree:true});
 new MutationObserver(()=>calendarPreview.disabled=!loaded||calendarBusy||saving||loading).observe($("save"),{attributes:true,attributeFilter:["disabled"]});
})();

/* First-run guide and beginner shortcuts; all editing remains draft-only. */
(function initBeginnerGuide(){
 const make=(tag,label,cls)=>{const n=document.createElement(tag);if(label)n.textContent=label;if(cls)n.className=cls;return n;};
 const button=(label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;return b;};
 const go=id=>{const el=$(id);if(!el)return;el.click();el.focus();};
 const guide=make("section","","bot-panel beginner-panel");guide.id="bot-getting-started";guide.append(make("h2","Első lépések"),make("p","Válassz botkapcsolatot. A parancsokat már most előkészítheted: a mentés és a szimuláció nem küld üzenetet a Twitchre.","note"));
 const steps=make("ol","","beginner-steps"),summary=make("p","Állapot betöltése…","beginner-status");const checks=make("div","","setup-checks");checks.id="bot-setup-checks";const managed=make("section","","setup-managed");managed.id="bot-managed-readiness";let verifyingManaged=false,privateChoiceMade=false,registrationState=null,moderatorState=null,commandState=null;const privateSetup=make("details","","setup-private");privateSetup.id="bot-private-setup";privateSetup.append(make("summary","Saját botfiók · haladó lehetőség"),make("p","A külön Twitch-fiókot csak akkor kell létrehoznod, ha a saját botnevedet szeretnéd használni. A központi bot alternatívája; csak akkor használd, ha saját botidentitást szeretnél.","note"),steps,checks);privateSetup.addEventListener("toggle",()=>{if(loaded&&state)privateChoiceMade=true;});guide.append(managed,privateSetup);privateSetup.append(summary);
 const privateConnection=$("connection").closest(".bot-panel");privateConnection.before(guide);privateSetup.append(privateConnection);privateConnection.querySelector("h2").textContent="Saját bot · kapcsolat és biztonság";
 const compatibility=make("section","","bot-panel managed-compatibility"),libraryPanel=$("commands").closest(".bot-panel");compatibility.id="managed-draft-compatibility";compatibility.hidden=true;libraryPanel.after(compatibility);
 const reasonLabels={availability:"Az adásállapot feltétele nem ellenőrizhető.",points_cost:"Pontköltség még nem támogatott.",special_action:"A speciális művelet nem támogatott vagy hiányzik a pontosan kapcsolt folyamat.",media_request_not_ready:"A saját médiakérés funkció még nincs ellenőrizve.",poll_chat_not_ready:"A helyi szavazási chatfunkció nincs ellenőrizve.",quiz_chat_not_ready:"A tétmentes kvíz külön sémája és futtatási kapuja még nem igazolt.",community_queue_not_ready:"A várólistás művelet csak a pontosan hozzárendelt, igazolt fordulóval és külön engedélyezett üzemeltetői kapuval aktiválható. Ez jelenleg nem igazolt.",reply_mode:"Válasz nélküli mód csak kifejezetten kapcsolt, támogatott feltételes parancsfolyamattal használható.",missing_template:"Hiányzik a válasz.",unsupported_variable:"Legalább egy változó még nem használható közös botnál.",self_followage_scope_not_ready:"A csatorna saját követőolvasási joga nem érhető el; a parancs nem aktiválható.",quote_library_not_ready:"Az idézetgyűjtemény vagy a kijelölt verziók még nem elérhetők.",named_counter_not_ready:"A pontosan kiválasztott saját számláló vagy a külön chatolvasási kapu nem elérhető.",named_counter_mutation_not_ready:"A tulajdonosi számlálóművelet külön, ellenőrzött tárolási és futtatási kapuja még nincs élesítve.",timer_not_ready:"A közös bot időzítőszolgáltatása nem elérhető.",timer_activity_not_ready:"A közös bot chataktivitási adatgyűjtése még nem elérhető; a feltételhez külön szolgáltatási kapu szükséges.",unsupported_timer:"Az időzítő adásfeltétele, a chataktivitási küszöbe (közös botnál legfeljebb 2000 üzenet és 2000 chatelő) vagy válaszforrása nem támogatott.",stream_flow_not_ready:"A közös bot adásindítási/leállítási folyamata még nem aktiválható: ellenőrzött EventSub-kapcsolat és külön sémakapu szükséges.",flow_not_supported:"Közös botnál teljes szavas kulcsszó vagy kapcsolt feltételes parancs, szerepkörfeltétel, valószínűség, leállítás és legfeljebb egy terminális chatválasz támogatott (csak user.display_name változó). Ellenőrizd a folyamat és a parancs azonosítóit is.",moderation_enforce:"Éles moderáció még nem támogatott.",loyalty_enabled:"A pontszerzési szolgáltatás nem támogatott.",loyalty_not_ready:"A közös bot pontszerzési szolgáltatása még nem elérhető; külön szolgáltatási kapu szükséges.",viewer_rewards_enabled:"Nézői jutalmak még nem támogatottak.",config_too_large:"A fordított parancskiadás túl nagy.",invalid_draft:"A mentett piszkozat érvénytelen."};
 function renderCompatibility(){
  compatibility.replaceChildren();compatibility.hidden=commandState?.available!==true;if(compatibility.hidden)return;
  const blocksRelease=!dirty()&&commandState.draftRevision===revision&&commandState.eligibilityCode==="unsupported_draft";
  if(blocksRelease){if(compatibility.nextElementSibling!==libraryPanel)libraryPanel.before(compatibility);}
  else if(libraryPanel.nextElementSibling!==compatibility)libraryPanel.after(compatibility);
  compatibility.append(make("h2","Központi bot · kiadási ellenőrzés"));
  if(dirty()||commandState.draftRevision!==revision){compatibility.append(make("p","Az ellenőrzés csak a legutóbb lekért, mentett kiadásra vonatkozik. Mentsd a piszkozatot, majd frissítsd a parancsmód állapotát.","note"));return;}
  if(commandState.eligibilityCode!=="unsupported_draft"){compatibility.append(make("p",["ready","already_active"].includes(commandState.eligibilityCode)?"A mentett kiadás támogatott a közös bot parancsmódjában. Az éles aktiválás külön művelet.":"A kompatibilitás még nem igazolt; ellenőrizd a csatornakapcsolatot.","note"));return;}
  compatibility.append(make("p","Ezek a mentett kiadás aktiválásának akadályai. A már aktív kiadást ez nem módosítja.","note"));
  const list=make("ul","","managed-issue-list"),d=state?.draft??{};
  for(const issue of (Array.isArray(commandState.issues)?commandState.issues:[]).slice(0,300)){
   if(!issue||!["command","timer","flow","configuration"].includes(issue.kind)||!Array.isArray(issue.reasons))continue;
   const reasons=issue.reasons.filter(r=>Object.hasOwn(reasonLabels,r));if(!reasons.length)continue;
   const item=make("li");const kind=issue.kind,source=kind==="command"?d.commands:kind==="timer"?d.timers:kind==="flow"?d.flows:[],found=Array.isArray(source)?source.find(x=>x?.id===issue.id):null;
   const label=kind==="command"?(found?String(d.prefix??"!")+String(found.trigger).replace(/^\W/u,""):"Parancs"):kind==="timer"?(found?.name||"Időzítő"):kind==="flow"?"Automatizáció":"Beállítás";
   item.append(make("strong",label),make("p",reasons.map(r=>reasonLabels[r]).join(" "), "note"));
   const tab=kind==="command"?"commands":kind==="timer"?"timers":kind==="flow"?"automation":reasons.includes("moderation_enforce")?"moderation":reasons.some(r=>r==="loyalty_enabled"||r==="loyalty_not_ready"||r==="viewer_rewards_enabled")?"points":"commands";
   const l=make("a","Szerkesztés","action");l.href="#bot-"+tab;item.append(l);list.append(item);
  }
  if(list.childElementCount)compatibility.append(list);else compatibility.append(make("p","A pontos akadályok nem érhetők el. Frissítsd az állapotot.","note"));
  const link=make("a","Parancsmód és aktiválás","action");link.href="#managed-command-runtime-panel";compatibility.append(link);
 }
 document.addEventListener("managed-registration-state",e=>{registrationState=e.detail;renderGuide();});
 document.addEventListener("managed-moderator-state",e=>{moderatorState=e.detail;renderGuide();});
 document.addEventListener("managed-command-state",e=>{commandState=e.detail;managedRelease=e.detail;syncDraftState();renderGuide();});
 function renderGuide(){
  steps.replaceChildren();checks.replaceChildren();managed.replaceChildren();if(!loaded||!state)return;
  const owner=state.broadcaster?.status==="connected",bot=owner&&state.bot?.status==="connected"&&state.bot?.channel_id===state.broadcaster?.id,sub=bot&&state.subscription?.status==="enabled"&&state.inboxConfigured===true;
  if(!privateChoiceMade&&(state.bot?.status==="connected"||state.subscription||state.activeRevision!==null&&state.activeRevision!==undefined))privateSetup.open=true;
  const active=state.activeRevision!==null&&state.paused===false&&sub,ready=active&&state.activeRevision===revision&&!dirty();
  summary.textContent=ready?"Saját bot: a mentett kiadás aktívként szerepel. Ez nem igazolja a Twitch aktuális elérhetőségét.":active?"Saját bot: egy korábbi kiadás aktív. Az új piszkozat csak mentés és aktiválás után lép életbe.":state.paused&&state.activeRevision!==null?"A saját bot szünetel.":"A saját bot még nem fut élesben.";
  const link=make("p","A Twitch-fiók és csatornaengedélyek az Integrációk menüpontban kezelhetők.","note");
  const connect=button("Botfiók csatlakoztatása",()=>go("connect"));connect.disabled=$("connect").disabled;
  const subscribe=button("Chatkapcsolat létrehozása",()=>go("subscribe"));subscribe.disabled=$("subscribe").disabled;
  const edit=button("Parancs kiválasztása",()=>go("bot-commands-tab"));const activate=button("Saját bot éles bekapcsolása",()=>go("activate"));activate.disabled=$("activate").disabled;
  for(const [ok,title,detail,action] of [
   [owner,"1. Csatorna összekapcsolása",owner?"A csatornafiók kapcsolt állapotban van: "+state.broadcaster.login:"A saját streamerfiókoddal csatlakozz. Ez nem a külön botfiók.",link],
   [bot,"2. Külön botfiók beállítása",bot?"Botfiók: "+state.bot.bot_login:"A Twitch belépésnél a külön botfiókot válaszd. A saját csatornádon adj neki moderátor vagy channel:bot hozzáférést.",connect],
   [sub,"3. Chatkapcsolat ellenőrzése",sub?"A tárolt EventSub állapot engedélyezett.":"A chat-eseménykapcsolat szükséges. Ha ellenőrzésre vár vagy megszakadt, a Diagnosztika fülön találod a teendőket.",subscribe],
   [ready,"4. Szerkesztés, mentés, próba és aktiválás",ready?"A legutóbbi mentett kiadás aktív.":"Adj hozzá egy parancsot, próbáld ki, mentsd, majd külön aktiváld. A változtatások nem kerülnek automatikusan élesbe.",edit]
  ]){const li=make("li","","beginner-step");li.dataset.done=String(ok);li.append(make("strong",ok?"Kész · "+title:title),make("p",detail),action);if(action===edit)li.append(activate);steps.append(li);}
  checks.append(make("h3","Aktiválási ellenőrzőlista"));
  const checklist=make("ul","","setup-checklist");checks.append(checklist);
  const addCheck=(ok,title,detail,action)=>{const li=make("li","","setup-check");li.dataset.ok=String(ok);const body=make("div");body.append(make("strong",(ok?"Rendben · ":"Teendő · ")+title),make("p",detail,"note"));li.append(body);if(action)li.append(action);checklist.append(li);};
  const integration=make("p","A Twitch-csatorna engedélyeit az Integrációk menüpontban kezelheted.","note");
  addCheck(owner,"Csatorna engedélye",owner?"A csatorna engedélye kapcsoltként szerepel.":state.broadcaster?"A Twitch-kapcsolat újraengedélyezése szükséges.":"Még nincs csatorna csatlakoztatva.",owner?null:integration);
  addCheck(bot,"Botfiók",bot?"A bot a kiválasztott csatornához tartozik.":state.bot?.status==="connected"?"A bot másik csatornához tartozik; ellenőrizd a kiválasztott kapcsolatot.":"A külön botfiók kapcsolata hiányzik vagy új engedélyt igényel.",bot?null:button("Kapcsolat részletei",()=>{$("connection").scrollIntoView({block:"center"});$("connection").setAttribute("tabindex","-1");$("connection").focus();}));
  addCheck(Boolean(state.connectionAvailable&&state.inboxConfigured),"Szerveroldali szolgáltatások",state.connectionAvailable&&state.inboxConfigured?"A szükséges beállítások elérhetőként szerepelnek.":"A bot OAuth vagy az eseményfeldolgozás szerveroldali konfigurációja hiányzik; ezt az üzemeltető tudja javítani.");
  addCheck(sub,"Chat-eseménykapcsolat",sub?"A tárolt EventSub állapot engedélyezett.":"EventSub állapota: "+(state.subscription?.status||"nincs kapcsolat")+". A részleteket a diagnosztikában ellenőrizheted.",sub?null:button("Diagnosztika",()=>go("bot-health-tab")));
  addCheck(Boolean(revision&&!dirty()),"Mentett piszkozat",dirty()?"Mentetlen változtatások vannak.":revision?"A piszkozat mentve van.":"Még nincs mentett kiadás.",revision&&!dirty()?null:button("Mentés",()=>go("save")));
  managed.append(make("span","Ajánlott · nincs szükség külön botfiókra","managed-label"),make("h3","Központi bot"),make("p","Nem kell külön Twitch-fiókot regisztrálnod. Az alábbi lépések csak a saját csatornádhoz tartoznak; a mentés nem kapcsolja be az éles üzenetküldést.","note"));
  const managedMessages={disabled:"A központi bot futtatása még nincs engedélyezve. A csatornaengedélyt már előkészítheted.",operator_unconfigured:"Az üzemeltető még nem állította be a központi botot.",tenant_disconnected:"Csatlakoztasd a csatornádat.",tenant_scope_missing:"A csatorna engedélyei között hiányzik a channel:bot hozzáférés.",tenant_token_expired:"A csatorna OAuth engedélye frissítést igényel.",distinct_account_required:"A központi botfióknak külön fióknak kell lennie.",private_bot_connected:"Már van saját botfiók kapcsolva; a központi módra váltás még nem elérhető.",subscription_exists:"Már létezik eseménykapcsolat; a központi módra váltás még nem elérhető.",verification_required:"Az előfeltételek alapján ellenőrizhetők a Twitch engedélyei.",operator_grant_invalid:"A központi bot üzemeltetői engedélye nem megfelelő.",tenant_grant_invalid:"A csatorna Twitch engedélye nem megfelelő.",connection_changed:"Az ellenőrzés közben megváltozott a kapcsolat. Töltsd újra az állapotot.",provider_unavailable:"A Twitch ellenőrző szolgáltatása átmenetileg nem elérhető.",storage_unavailable:"A háttérszolgáltatás átmenetileg nem elérhető.",grants_verified:"A Twitch engedélyei ellenőrizve. Ez önmagában nem aktiválja a központi botot."};
  const currentManaged=state.managedBot;
  const running=commandState?.available===true&&commandState.active===true;
  const matching=commandState?.draftRevision===revision;
  const reg=registrationState?.available===true&&registrationState.phase==="verified"&&["reconcile_required","provider_enabled","recovered"].includes(registrationState.code);
  const canCheckRole=moderatorState?.available===true;
  const roleOk=canCheckRole&&moderatorState.verified===true;
  const savedMatches=running&&commandState.activeRevision===revision&&!dirty()&&matching;
  const headline=make("p",running?(savedMatches?"A központi bot mentett parancskiadása engedélyezve":"A központi bot korábbi parancskiadása engedélyezve"):commandState?.available&&commandState.status==="paused"&&commandState.activationVersion>0?"A központi bot szünetel":"A központi bot · beüzemelés","managed-current");
  headline.id="managed-overview-headline";headline.dataset.state=running?"good":"neutral";headline.setAttribute("role","status");managed.append(headline);
  if(running)managed.append(make("p","A helyi állapot nem élő Twitch-kapcsolatpróba: minden tényleges küldés előtt külön ellenőrzés történik.","note"));
  const grid=make("div","","managed-overview-grid");
  const tile=(title,value,detail,kind,href,action)=>{const a=make("article","","managed-overview-card");a.dataset.state=kind;a.append(make("h4",title),make("strong",value),make("p",detail,"note"));if(href){const l=make("a",action,"action");l.href=href;a.append(l);}grid.append(a);};
  tile("1 · Twitch-csatorna",owner?state.broadcaster.login||"Csatlakoztatva":"Nincs csatlakoztatva",owner?"Saját streamerfiókod rögzítve.":"A saját Twitch-fiókoddal csatlakozz; ezt az Integrációk menüpontban kezelheted.",owner?"good":"warn",null,null);
  tile("2 · Moderátori szerep",roleOk?"Twitch igazolta":canCheckRole&&moderatorState.code==="moderator_missing"?"Még nincs megadva":"Ellenőrizendő",roleOk?"A szerepkör külön visszavonható.":"Ajánlott: a követői és feliratkozói chatkorlátozások miatt. A Twitch-jogosultságokat az Integrációk menüpontban kezeld.",roleOk?"good":"neutral",registrationState?.available?"#managed-moderator-panel":null,registrationState?.available?"Moderátori beállítás":null);
  tile("3 · Chatkapcsolat",reg?"Rögzítve és igazolva":registrationState?.available&&["pending_verification","submitted","reserved"].includes(registrationState.phase)?"Ellenőrzésre vár":registrationState?.code==="recovery_required"?"Helyreállítható":registrationState?.available?"Teendő":"Ismeretlen",reg?"Az EventSub korábbi ellenőrzése sikeres volt.":registrationState?.code==="recovery_required"?"A meglévő chatkapcsolat friss ellenőrzéssel újra összeköthető; ez nem indítja el a parancsokat.":"Az összekapcsolás nem küld Twitch-üzenetet.",reg?"good":"neutral",registrationState?.available?"#managed-registration-panel":null,"Csatornakapcsolat");
  tile("4 · Parancskiadás",running?"Engedélyezve · "+commandState.activeRevision:commandState?.available&&commandState.status==="paused"&&commandState.activationVersion>0?"Szünetel":"Nem igazolt",commandState?.eligibilityCode==="unsupported_draft"&&matching&&!dirty()?"A mentett kiadás akadályait a Parancsok fülön találod.":dirty()?"Mentetlen változtatásaid vannak.":running&&!savedMatches?"A mentett piszkozat még nem az aktív kiadás.":running?"A jelenlegi mentett kiadás futásra engedélyezett.":"Parancsok mentése és külön aktiválása szükséges.",savedMatches?"good":running?"warn":"neutral",commandState?.eligibilityCode==="unsupported_draft"&&matching&&!dirty()?"#managed-draft-compatibility":commandState?.available?"#managed-command-runtime-panel":"#bot-commands",commandState?.eligibilityCode==="unsupported_draft"&&matching&&!dirty()?"Kiadási akadályok":"Parancsmód");
  managed.append(grid);
  const managedStatus=make("p",Object.hasOwn(managedMessages,currentManaged?.code)?managedMessages[currentManaged.code]:"A központi bot előfeltételei nem igazoltak.","beginner-status");managedStatus.setAttribute("role","status");
  if(!running&&!reg)managed.append(managedStatus);
  const prepare=button("Parancsok előkészítése",()=>go("bot-commands-tab"));managed.append(prepare);
  if(["disabled","operator_unconfigured","tenant_disconnected","tenant_scope_missing","tenant_token_expired","tenant_grant_invalid"].includes(currentManaged?.code)&&!running&&!reg)managed.append(make("p","A csatorna Twitch-engedélyeit az Integrációk menüpontban kezeld; ezen az oldalon a bot állapotát és működését követheted.","note"));
  if(currentManaged?.code==="verification_required"&&!running&&!reg){const verify=button("Twitch engedélyek ellenőrzése",async()=>{if(verifyingManaged||state?.managedBot?.code!=="verification_required"||!confirm("Lekérdezzük a csatorna és a központi bot Twitch engedélyeit. Ez nem aktiválja a botot. Folytatod?"))return;const verifiedState=state;verifyingManaged=true;renderGuide();try{const result=await api("managed-bot-verify",{confirm:true});if(verifiedState===state&&result?.mode==="managed"&&result.active===false&&Object.hasOwn(managedMessages,result.code))state.managedBot={mode:"managed",code:result.code,active:false,verification:result.verification};else throw Error("Az ellenőrzés eredménye nem igazolható. Töltsd újra az állapotot.");notice("Központi bot ellenőrzése befejeződött; nem történt aktiválás.");}catch(e){notice(e.message);}finally{verifyingManaged=false;renderGuide();}});verify.id="bot-managed-verify";verify.disabled=verifyingManaged;if(verifyingManaged)verify.textContent="Ellenőrzés folyamatban…";managed.append(verify);}
  renderCompatibility();
  if(!state.connectionAvailable||!state.inboxConfigured)summary.append(document.createTextNode(" A szerveroldali kapcsolat vagy titkosított eseményfeldolgozás nincs teljesen konfigurálva."));
 }
 const cmdPanel=$("commands").closest(".bot-panel"),starter=make("section","","beginner-panel command-starter");starter.id="command-starter";starter.append(make("h3","Kész parancssablonok"),make("p","Válassz egy kiindulópontot. A parancs a piszkozatba kerül, a Twitchre csak aktivált kiadásból küldhet.","note"));
 const huPresets=[
  ["szia","Köszönés","Szia, {{user.display_name}}! Köszönöm, hogy benéztél.","Közösség"],
  ["szabaly","Chat szabályai","Legyünk egymással tiszteletteljesek, ne spameljünk, és segítsük az új nézőket!","Közösség"],
  ["jatek","Jelenlegi játék","Most ezt játsszuk: {{stream.game}}.","Adás","live"],
  ["uptime","Adás hossza","Az adás hossza: {{stream.uptime_human}}.","Adás","live"],
  ["web","Weboldal","További információ: {{site.url}}","Csatorna"],
  ["csatorna","Csatorna neve","Üdv a(z) {{channel.name}} csatornán!","Csatorna"],
  ["menetrend","Következő tervezett adás","Következő tervezett adás: {{schedule.next}}","Adás"],
  ["valassz","Véletlen választás","A választásom: {{random.choice}}","Játékok"],
  ["kocka","Dobókocka","A dobás eredménye: {{random.dice}}","Játékok"]
 ];
 const enPresets=[
  ["hello","Greeting","Hi, {{user.display_name}}! Thanks for stopping by.","Community"],
  ["rules","Chat rules","Be respectful, avoid spam, and help new viewers!","Community"],
  ["game","Current game","We are playing {{stream.game}}.","Stream","live"],
  ["uptime","Stream uptime","We have been live for {{stream.uptime_human}}.","Stream","live"],
  ["website","Website","More information: {{site.url}}","Channel"],
  ["channel","Channel name","Welcome to {{channel.name}}!","Channel"],
  ["schedule","Next scheduled stream","Next scheduled stream: {{schedule.next}}","Stream"],
  ["choose","Random choice","My pick: {{random.choice}}","Games"],
  ["dice","Roll a die","You rolled {{random.dice}}.","Games"]
 ];
 let presets=huPresets;
 const localeLabel=make("label","Nézői parancsok nyelve"),locale=make("select");locale.id="command-preset-locale";localeLabel.htmlFor=locale.id;for(const [v,t] of [["hu","Magyar"],["en","English"]]){const o=make("option",t);o.value=v;locale.append(o);}starter.append(localeLabel,locale,make("p","A sablonok neve, válasza és csoportja a választott nyelvhez igazodik. A meglévő parancsok és az adminfelület nyelve változatlan.","note"));
 const validatedDraft=()=>{const d=getDraft();if(!d||!Array.isArray(d.commands)||typeof d.prefix!=="string"||! /^[!?.#$%&*+:-]$/.test(d.prefix)||d.commands.some(c=>!c||typeof c.trigger!=="string"||(c.aliases!==undefined&&(!Array.isArray(c.aliases)||c.aliases.some(a=>typeof a!=="string")))))throw Error("Érvénytelen piszkozat.");return d;};
 const occupied=d=>new Set(d.commands.flatMap(c=>localCommandTokens(c,d.prefix).map(localCommandRoot)));
 const createPreset=(p,enabled)=>{const [trigger,,template,category,availability]=p;return {id:crypto.randomUUID(),trigger,template,category,enabled,availability:availability||"always",globalCooldownSeconds:15,userCooldownSeconds:30};};
 const kits=[
  ["community","Közösségi alapcsomag","Üdvözlés és szabályok minden adásállapotban.",[0,1,5]],
  ["live","Élő adás csomag","Adásinformációk, menetrend, valamint a csatorna bemutatása.",[2,3,5,6]],
  ["games","Nézői mini-játékok","Véletlen választás és hatoldalú dobókocka.",[7,8]],
  ["complete","Teljes kezdőcsomag","Mind a kilenc alapvető közösségi, adás-, játék- és csatornaparancs.",huPresets.map((_,i)=>i)]
 ];
 const kit=make("section","","setup-kit");kit.append(make("h3","Gyors beállítás · parancscsomagok"),make("p","Válassz csomagot, nézd át a válaszokat, majd add hozzá a kijelölt parancsokat. A meglévő parancsok és aliasok változatlanok maradnak; az új elemek kikapcsolt állapotban kerülnek a piszkozatba.","note"));
 const kitSelect=make("select");kitSelect.id="bot-kit-select";const kitLabel=make("label","Parancscsomag");kitLabel.htmlFor=kitSelect.id;
 for(const [id,title] of kits){const o=make("option",title);o.value=id;kitSelect.append(o);}
 const kitDescription=make("p",kits[0][2],"note"),kitResults=make("div","","kit-results"),kitStatus=make("p","","note");kitStatus.id="bot-kit-status";kitStatus.setAttribute("role","status");let kitPending=null;
 const kitApply=button("Kijelöltek hozzáadása",()=>{try{if(!loaded||!kitPending)return;if(kitPending.snapshot!==$("draft").value){invalidateKit();return;}const selected=kitPending.rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled);const d=validatedDraft(),used=occupied(d);if(!selected.length||d.commands.length+selected.length>200||selected.some(r=>used.has(r.preset[0])))throw Error("A kijelölt parancsok nem adhatók hozzá; ellenőrizd a piszkozatot.");d.commands.push(...selected.map(r=>createPreset(r.preset,false)));kitPending=null;kitApply.disabled=true;setDraft(d);kitResults.replaceChildren();kitStatus.textContent=selected.length+" kikapcsolt parancs hozzáadva. Az alábbi listában engedélyezheted, majd próbáld ki és mentsd őket.";notice("Parancscsomag hozzáadva a piszkozathoz; nincs éles módosítás.");}catch(e){kitStatus.textContent=e.message;}});kitApply.id="bot-kit-apply";kitApply.disabled=true;
 const invalidateKit=()=>{kitPending=null;kitApply.disabled=true;kitResults.replaceChildren();kitStatus.textContent="A folytatáshoz készíts új előnézetet.";};
 const kitPreview=button("Csomag előnézete",()=>{try{invalidateKit();if(!loaded)return;const d=validatedDraft(),used=occupied(d),choice=kits.find(k=>k[0]===kitSelect.value);if(!choice)return;const rows=[];const capacity=Math.max(0,200-d.commands.length);let remaining=capacity;
  const updateSelection=()=>{const selected=rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled).length;kitApply.disabled=!selected||selected>capacity;kitStatus.textContent=selected+" kijelölve · "+rows.filter(r=>r.checkbox.disabled).length+" nem adható hozzá · "+capacity+" szabad parancshely."+(selected>capacity?" Csökkentsd a kijelölést.":"");};
  for(const index of choice[3]){const preset=presets[index],[trigger,title,template,category,availability]=preset,row=make("div","","kit-row"),label=make("label","","bot-check"),checkbox=make("input");checkbox.type="checkbox";const conflict=used.has(trigger);checkbox.disabled=conflict||capacity<=0;checkbox.checked=!checkbox.disabled&&remaining>0;if(checkbox.checked)remaining--;label.append(checkbox,make("strong",title+" · "+d.prefix+trigger));row.append(label,make("p",template,"kit-response"),make("p",conflict?"Kihagyva: létező parancs vagy alias.":checkbox.disabled?"Kihagyva: elérted a 200 parancsos korlátot.":category+" · "+(availability==="live"?"Csak élő adásban":"Minden adásállapotban")+" · 15 mp / 30 mp várakozás","note"));rows.push({preset,checkbox});checkbox.onchange=updateSelection;kitResults.append(row);}
  kitPending={snapshot:$("draft").value,rows};updateSelection();
 }catch(e){kitStatus.textContent=e.message;kitApply.disabled=true;}});kitPreview.id="bot-kit-preview";kitPreview.disabled=true;
 kitSelect.onchange=()=>{kitDescription.textContent=kits.find(k=>k[0]===kitSelect.value)?.[2]||"";invalidateKit();};
 const kitActions=make("div","","bot-actions");kitActions.append(kitPreview,kitApply);kit.append(kitLabel,kitSelect,kitDescription,kitActions,kitStatus,kitResults);starter.append(kit);
 const presetGrid=make("div","","beginner-preset-grid");const presetButtons=[];
 const renderPresets=()=>{presetGrid.replaceChildren();presetButtons.length=0;for(const [trigger,title,template,category,availability] of presets){const b=button(title,()=>{try{if(!loaded)return;const d=validatedDraft(),used=occupied(d);if(d.commands.length>=200||used.has(trigger))return notice("Ez a parancsnév már foglalt, vagy elérted a 200 parancsos korlátot.");d.commands.push(createPreset([trigger,title,template,category,availability],true));setDraft(d);notice("Sablon hozzáadva: "+d.prefix+trigger+" · még nincs mentve.");}catch{notice("Érvénytelen JSON.");}});b.append(make("small","!"+trigger));b.dataset.trigger=trigger;b.disabled=true;presetButtons.push(b);presetGrid.append(b);}};renderPresets();locale.onchange=()=>{presets=locale.value==="en"?enPresets:huPresets;invalidateKit();renderPresets();refresh();};starter.append(presetGrid);
 const cheats=make("details","","beginner-details");cheats.append(make("summary","Mit jelentenek a változók?"),make("p","{{user.display_name}} – a kérdező neve. {{stream.game}} – az aktuális, frissen igazolt kategória; {{stream.uptime}} – az adás hossza másodpercben. {{stream.uptime_human}} – az adás hossza olvasható formában. {{schedule.next}} – következő tervezett Twitch-adás budapesti idő szerint; ha nincs igazolható menetrend, a bot biztonságos tájékoztatást ad. {{channel.name}} – a frissen ellenőrzött csatornanév. {{site.url}} – az igazolt webhelycím. {{random.choice}} – véletlen választás 2–10, | jellel elválasztott lehetőségből (például !valassz pizza | burger; használd a saját kezdőjeledet). {{random.dice}} – hatoldalú dobókocka (1–6). A szimuláció mintát mutat, az éles választás véletlen. {{command.count}} – az aktív kiadás igazolt korábbi küldéseinek száma (közös bot: 48 óra; saját bot: 7 nap). Ha az adat nem igazolható, a bot nem talál ki értéket.","note"));starter.append(cheats);($("command-tools")||$("commands").parentElement).append(starter);

 // Local-only file import, explicit format and preview. No third-party HTTP.
 const importer=make("details","","beginner-details");importer.id="command-migration";importer.append(make("summary","Parancsok áthozása Nightbotból vagy StreamElementsből"),make("p","Csak saját JSON-fájl. A Nightbot dokumentált egyéni parancslistája vagy az alább ismertetett helyi StreamElements JSON-formátum. Az import előnézete nem küld adatot a szolgáltatóknak.","note"));
 const source=make("select");source.id="bot-import-source";const srcLabel=make("label","Forrás");srcLabel.htmlFor=source.id;for(const [v,t] of [["nightbot","Nightbot – egyéni parancsok JSON"],["streamelements","StreamElements – helyi JSON lista"]]){const opt=make("option",t);opt.value=v;source.append(opt);}
 const file=make("input");file.type="file";file.accept=".json,application/json";file.id="bot-import-file";const fileLabel=make("label","JSON-fájl (legfeljebb 64 KiB)");fileLabel.htmlFor=file.id;
 const help=make("details");help.append(make("summary","Milyen JSON-formátum szükséges?"),make("p",`Nightbot: {status:200, commands:[{name:"!hello", message:"Szia $(user)", coolDown:10, userLevel:"everyone"}]}. StreamElements helyi lista: [{command:"hello", response:"Szia $(sender)", accessLevel:100, cooldown:10, userCooldown:0, aliases:[]}]. Nem hivatalos StreamElements exportformátum. A nem megfelelő vagy dinamikus, külső műveleteket tartalmazó rekordok kimaradnak.`,"note"));
 const results=make("div","","migration-results");results.id="bot-import-results";results.setAttribute("role","status");let pending=null,request=0;
 const apply=button("Ellenőrzött parancsok hozzáadása",async()=>{if(!pending||!loaded)return;const selected=pending;try{const module=await import("/admin-chatbot-import.js?v=22-portable-v4");if(pending!==selected)return;const current=getDraft(),r=module.previewChatbotCommandImport(selected.source,selected.text,current);if(!r.ok||r.counts.ready!==selected.ready||JSON.stringify(r.rows)!==selected.rows){pending=null;apply.disabled=true;return notice("A piszkozat megváltozott; készíts új előnézetet.");}current.commands.push(...r.commands);pending=null;apply.disabled=true;setDraft(current);results.textContent=r.counts.ready+" kikapcsolt parancs hozzáadva. Ellenőrizd a válaszokat, engedélyezd, majd mentsd.";notice("Import a piszkozatba, nincs éles módosítás.");}catch{notice("Az import nem sikerült.");}});apply.id="bot-import-apply";apply.disabled=true;
 const preview=button("Import előnézete",async()=>{const token=++request;pending=null;apply.disabled=true;results.replaceChildren();const selected=file.files[0];if(!loaded||!selected||selected.size>65536){results.textContent="Válassz legfeljebb 64 KiB méretű JSON-fájlt.";return;}try{const selectedSource=source.value,txt=await selected.text(),module=await import("/admin-chatbot-import.js?v=22-portable-v4");if(token!==request)return;const r=module.previewChatbotCommandImport(selectedSource,txt,getDraft());if(!r.ok){results.textContent=r.message;return;}results.append(make("strong",r.counts.ready+" átvehető (kikapcsolt állapotban) · "+r.counts.skipped+" kihagyva"));const list=make("ul");for(const row of r.rows){const li=make("li",String(row.trigger||("#"+(row.index+1)))+" · "+row.reason+(row.warnings.length?" · "+row.warnings.join(" · "):""));list.append(li);}results.append(list);for(const warning of r.warnings||[])results.append(make("p",warning,"note"));const normalized=make("details");normalized.append(make("summary","Átalakított válaszok és feltételek"));for(const cmd of r.commands){const card=make("div","","bot-card");card.append(make("strong","!"+cmd.trigger+(cmd.aliases?.length?" · alias: "+cmd.aliases.join(", "):"")),make("p",cmd.template||""),make("p","Várakozás: "+cmd.globalCooldownSeconds+" mp / nézőnként "+cmd.userCooldownSeconds+" mp · "+(cmd.roles?.anyOf?.join(", ")||"minden néző"),"note"));normalized.append(card);}results.append(normalized);pending={source:selectedSource,text:txt,ready:r.counts.ready,rows:JSON.stringify(r.rows)};apply.disabled=!r.counts.ready;}catch{if(token===request)results.textContent="A JSON nem olvasható vagy az importáló nem elérhető.";}});preview.id="bot-import-preview";preview.disabled=true;
 const invalidate=()=>{request++;pending=null;apply.disabled=true;results.textContent="Az előnézetet újra kell készíteni.";};source.onchange=file.onchange=invalidate;
 importer.append(srcLabel,source,fileLabel,file,help,preview,apply,results);starter.after(importer);
 const refresh=()=>{renderGuide();preview.disabled=!loaded;kitPreview.disabled=!loaded;let prefix="!",used=new Set(),capacity=0;try{const d=validatedDraft();prefix=d.prefix;used=occupied(d);capacity=Math.max(0,200-d.commands.length);}catch{}presetButtons.forEach(b=>{const conflict=used.has(b.dataset.trigger);b.disabled=!loaded||saving||loading||!capacity||conflict;b.title=conflict?"Már létezik ilyen parancs vagy alias.":!capacity?"Nincs szabad parancshely.":"";b.querySelector("small").textContent=prefix+b.dataset.trigger;});};document.addEventListener("chatbot-status",refresh);$("draft").addEventListener("chatbot-draft-changed",()=>{refresh();if(pending)invalidate();if(kitPending)invalidateKit();});$("draft").addEventListener("input",()=>{refresh();if(pending)invalidate();if(kitPending)invalidateKit();});
 // Loading and saving controls may be updated after a status event; observe only the stable status text.
 new MutationObserver(refresh).observe($("status"),{childList:true,subtree:true});refresh();
})();

/* Saved draft versus active snapshot; compare explicitly, never activate here. */
(function initConfigComparison(){
 const anchor=$("bot-getting-started");if(!anchor)return;
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const section=make("section",undefined,"bot-panel config-compare");section.id="bot-config-comparison";
 section.append(make("h2","Mentett és aktív kiadás"),make("p","A legutóbbi szerveroldalon mentett piszkozatot és a saját bot utoljára aktivált beállításait hasonlítjuk össze, nem a böngészőben lévő mentetlen szerkesztést. Nincs teljes kiadástörténet. A visszaállítás csak új piszkozatot ment; nem módosítja az aktív kiadást vagy a szüneteltetést.","note"));
 const summary=make("p","Az összehasonlítást kézzel kérheted le.","beginner-status");summary.id="bot-config-compare-status";summary.setAttribute("role","status");const results=make("div",undefined,"config-compare-results");results.id="bot-config-compare-results";
 const button=(label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;return b;};
 let comparison=null,busy=false;
 const labels={commands:"Parancsok",timers:"Időzítők",flows:"Automatizációk",moderationRules:"Moderációs szabályok",prefix:"Kezdőjel",moderation:"Moderációs beállítások",loyalty:"Hűségpontok",viewerRewards:"Nézői jutalmak"};
 const fieldLabels={argumentPolicy:"Típusos paraméterek",template:"Válasz",trigger:"Indítóparancs / esemény",enabled:"Engedélyezés",aliases:"Aliasok",category:"Csoport",availability:"Adásállapot",roles:"Szerepkörök",globalCooldownSeconds:"Globális várakozás",userCooldownSeconds:"Nézői várakozás",pointsCost:"Pontköltség",replyMode:"Válaszmód",mode:"Üzemmód",allowUserIds:"Felhasználói kivételek",action:"Intézkedés",steps:"Intézkedési lépcsők",exemptRoles:"Szerepkör-kivételek",activity:"Aktivitási feltétel",schedule:"Ütemezés",rotation:"Üzenetrotáció",nodes:"Lépések",edges:"Kapcsolatok",entry:"Belépés",prefix:"Kezdőjel"};
 const formatFields=fields=>fields.map(k=>fieldLabels[k]||k).join(", ");
 const matches=()=>comparison&&comparison.draftRevision===revision&&comparison.activeRevision===state?.activeRevision;
 const refresh=()=>{compare.disabled=!loaded||saving||loading||busy;restore.disabled=!loaded||saving||loading||busy||dirty()||!matches()||comparison?.available!==true||comparison.identical===true;pendingNote.textContent=dirty()?"Mentetlen helyi módosítások vannak. A visszaállításhoz előbb mentsd a saját változtatásaidat, vagy ellenőrizd a részleges hordozható exportot, és töltsd újra a mentett piszkozatot.":comparison&&!matches()?"A revízió megváltozott; kérj új összehasonlítást.":"";};
 const compare=button("Mentett és aktív összehasonlítása",async()=>{if(!loaded||busy||saving||loading)return;busy=true;comparison=null;results.replaceChildren();summary.textContent="Összehasonlítás lekérése…";refresh();try{const data=await api("config-diff");if(!data||!Number.isSafeInteger(data.draftRevision)||!(data.activeRevision===null||Number.isSafeInteger(data.activeRevision))||!Array.isArray(data.sections)||!Array.isArray(data.settings))throw Error("Az összehasonlítás nem olvasható.");comparison=data;summary.textContent="Mentett: "+data.draftRevision+" · Saját bot aktív: "+(data.activeRevision??"még nincs")+" · "+(data.paused?"szünetel":"nincs szüneteltetve");if(!data.available){results.append(make("p","Még nincs aktivált konfiguráció; nincs mit visszaállítani.","note"));return;}results.append(make("p",data.identical?"A két mentett konfiguráció tartalma azonos.":"A mentett piszkozat tartalma eltér az aktív kiadástól.","config-compare-summary"));for(const s of data.sections){if(!Object.hasOwn(labels,s.key)||!Array.isArray(s.changes))continue;const card=make("details",undefined,"config-compare-card");const changeCount=s.changes.length+(s.orderChanged?1:0);card.open=changeCount>0;card.append(make("summary",labels[s.key]+" · mentett "+s.draftCount+" / aktív "+s.activeCount+" · "+changeCount+" különbség"));if(s.orderChanged)card.append(make("p","A meglévő elemek sorrendje megváltozott.","warn"));const list=make("ul");for(const c of s.changes){const kind={added:"Új",removed:"Eltávolított",changed:"Módosított"}[c.kind];if(!kind)continue;const item=make("li",kind+" · "+String(c.label||c.id));if(Array.isArray(c.fields)&&c.fields.length)item.append(make("small",formatFields(c.fields)));list.append(item);}if(list.children.length)card.append(list);results.append(card);}for(const s of data.settings){if(!Object.hasOwn(labels,s.key)||!Array.isArray(s.fields)||!s.fields.length)continue;const card=make("div",undefined,"config-compare-card");card.append(make("strong",labels[s.key]),make("p","Módosítva: "+formatFields(s.fields),"note"));results.append(card);}}catch(e){summary.textContent=e.message;}finally{busy=false;refresh();}});compare.id="bot-config-diff-load";
 const restore=button("Saját bot aktív kiadásának visszaállítása piszkozatként",async()=>{if(restore.disabled||!matches())return;if(!confirm("A legutóbb aktivált konfiguráció lesz az új mentett piszkozat. A jelenlegi mentett piszkozatot felülírja, az aktív kiadást és a szüneteltetést nem módosítja. Folytatod?"))return;const selected=comparison,snapshot=$("draft").value;let restored=false;busy=true;saving=true;syncDraftState();refresh();try{const result=await api("restore-active",{expectedDraftRevision:selected.draftRevision,expectedActiveRevision:selected.activeRevision,confirm:true});if(result?.revision!==selected.draftRevision+1||result.activeRevision!==selected.activeRevision||!result.draft)throw Error("A visszaállítás eredménye nem igazolható. Töltsd újra az állapotot.");revision=result.revision;state.draftRevision=revision;state.draft=result.draft;savedDraftSnapshot=JSON.stringify(result.draft,null,2);savedModeration=result.draft.moderation?.mode==="enforce"&&result.draft.moderation.rules.some(r=>r.enabled);const localChanged=$("draft").value!==snapshot;if(!localChanged)setDraft(result.draft);comparison=null;results.replaceChildren();summary.textContent="Az aktív konfiguráció mentett piszkozatként visszaállítva: "+revision+". Az aktív kiadás változatlan."+(localChanged?" A közben szerkesztett helyi változtatásaid megmaradtak, még nincsenek mentve.":"");notice(summary.textContent);document.dispatchEvent(new CustomEvent("chatbot-status",{detail:state}));restored=true;}catch(e){comparison=null;results.replaceChildren();summary.textContent=e.message+" Kérj új összehasonlítást.";}finally{busy=false;saving=false;syncDraftState();refresh();if(restored)await load();}});restore.id="bot-config-restore";restore.className="danger";
 const pendingNote=make("p",undefined,"note");pendingNote.id="bot-config-pending-note";pendingNote.setAttribute("aria-live","polite");const actions=make("div",undefined,"bot-actions");actions.append(compare,restore);section.append(actions,summary,pendingNote,results);anchor.after(section);
 document.addEventListener("chatbot-status",refresh);$("draft").addEventListener("chatbot-draft-changed",refresh);$("draft").addEventListener("input",refresh);new MutationObserver(refresh).observe($("save"),{attributes:true,attributeFilter:["disabled"]});refresh();
})();

/* The managed release is distinct from the first site's legacy/private bot
 * snapshot. Both creator shells now support the same exact saved-command
 * compare/restore contract; this panel never activates a release. */
(function initManagedReleaseCompare(){
 const anchor=$("bot-config-comparison");if(!anchor)return;
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const root=make("section",undefined,"bot-panel config-compare");root.id="bot-managed-config-comparison";
 const status=make("p","A közös bot tárolt parancskiadásának összehasonlítása kézzel indítható.","beginner-status");status.id="bot-managed-config-compare-status";status.setAttribute("role","status");
 const results=make("div",undefined,"config-compare-results");results.id="bot-managed-config-compare-results";
 const actions=make("div",undefined,"bot-actions"),compare=make("button","Közös bot parancskiadásának összehasonlítása"),restore=make("button","Közös bot parancsainak visszaállítása piszkozatként","danger");
 compare.id="bot-managed-config-diff-load";restore.id="bot-managed-config-restore";compare.type=restore.type="button";actions.append(compare,restore);root.append(make("h2","Közös bot parancskiadása"),make("p","Csak a mentett parancsok és kezdőjel. Az időzítők, folyamatok, moderáció és pontszabályok nem állíthatók vissza itt; a jelenlegi függőségek megmaradnak.","note"),actions,status,results);anchor.after(root);
 const kinds={timer:"Időzítő",flow:"Folyamat",command:"Parancs",workspace:"Munkaterület"},reasons={missing_command:"A hivatkozott parancs hiányozna.",unsupported_dependency:"Ez a parancstípus nem használható ebben a függőségben.",disabled_command:"A hivatkozott parancs letiltott lenne.",timer_reply_incompatible:"A visszaállított válasz nem futtatható ebben az időzítőben.",flow_binding_incompatible:"A parancshoz tartozó folyamat nem egyezik.",workspace_incompatible:"Egyéb konfigurációs ütközés; a visszaállítás nem végezhető el."};
 const changes={added:"Új",removed:"Eltávolított",changed:"Módosított"},validId=x=>x===null||typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/u.test(x),num=x=>Number.isSafeInteger(x)&&x>=0;
 let selected=null,busy=false,authorized=false,suspended=false,epoch=0;
 const clear=message=>{epoch++;selected=null;results.replaceChildren();if(message)status.textContent=message;};
 const current=()=>loaded&&authorized&&!suspended&&!loading;
 const refresh=()=>{compare.disabled=!current()||saving||busy;restore.disabled=compare.disabled||dirty()||selected?.available!==true||selected.canRestore!==true||selected.restoreBlocker!==null||selected.draftRevision!==revision;};
 function validate(data){
  if(!data||data.scope!=="managed-command-release"||data.fullRestoreAvailable!==false||!num(data.draftRevision)||typeof data.available!=="boolean"||typeof data.canRestore!=="boolean"||!Array.isArray(data.sections)||!Array.isArray(data.settings))return false;
  if(!data.available)return !data.canRestore&&data.activationVersion===null&&data.releaseDraftRevision===null;
  const section=data.sections[0],issues=data.restoreIssues??[];
  return num(data.activationVersion)&&data.activationVersion>0&&num(data.releaseDraftRevision)&&data.releaseDraftRevision>0&&typeof data.releasePaused==="boolean"&&typeof data.identical==="boolean"&&data.sections.length===1&&section?.key==="commands"&&num(section.draftCount)&&num(section.activeCount)&&Array.isArray(section.changes)&&section.changes.length<=400&&section.changes.every(c=>c&&Object.hasOwn(changes,c.kind)&&typeof c.label==="string"&&c.label.length<=65&&Array.isArray(c.fields)&&c.fields.every(f=>typeof f==="string"&&f.length<=64))&&Array.isArray(issues)&&issues.length<=50&&issues.every(i=>i&&Object.hasOwn(kinds,i.kind)&&Object.hasOwn(reasons,i.reason)&&validId(i.id)&&validId(i.commandId))&&(!data.canRestore||!data.identical&&data.restoreBlocker===null&&!issues.length);
 }
 compare.onclick=async()=>{
  if(compare.disabled)return;clear("Összehasonlítás lekérése…");const request=epoch,requestedRevision=revision;busy=true;refresh();
  try{
   const data=await api("managed-config-diff");if(request!==epoch||!current())return;if(!validate(data)||data.draftRevision!==requestedRevision||revision!==requestedRevision)throw Error("A mentett kiadás megváltozott; töltsd újra és kérj új összehasonlítást.");
   selected=data;status.textContent="Mentett piszkozat: "+data.draftRevision+" · Közös bot tárolt kiadása: "+(data.releaseDraftRevision??"még nincs")+(data.available?" · aktiválási verzió: "+data.activationVersion:"");
   if(!data.available){results.append(make("p","Még nincs tárolt közös bot parancskiadás."));return;}
   results.append(make("p",data.identical?"A parancsok és a kezdőjel azonos.":"A mentett parancsok eltérnek a tárolt kiadástól."));
   if(data.settings.some(s=>s?.key==="prefix"&&Array.isArray(s.fields)&&s.fields.includes("prefix")))results.append(make("p","A parancselőtag megváltozott."));
   const section=data.sections[0],card=make("article",undefined,"bot-card"),list=make("ul");card.append(make("strong","Parancsok · mentett "+section.draftCount+" / tárolt "+section.activeCount));
   if(section.orderChanged===true)card.append(make("p","A meglévő parancsok sorrendje megváltozott."));
   for(const c of section.changes){const item=make("li",changes[c.kind]+" · "+c.label);if(c.fields.length)item.append(make("p","Módosított mezők: "+c.fields.join(", ")));list.append(item);}
   if(list.children.length)card.append(list);results.append(card);
   if(data.restoreBlocker==="incompatible-draft"){
    results.append(make("p","A visszaállítás ütközne a jelenlegi piszkozat megfelelő függőségeivel."));
    const list=make("ul");for(const i of data.restoreIssues??[])list.append(make("li",kinds[i.kind]+(i.id?" · "+i.id:"")+(i.commandId&&i.commandId!==i.id?" · parancs: "+i.commandId:"")+" · "+reasons[i.reason]));
    if(list.children.length)results.append(list);if(data.restoreIssuesTruncated===true)results.append(make("p","További problémák is vannak; ez a lista az első 50-et mutatja."));
   }
   if(data.restoreBlocker==="revision-limit")results.append(make("p","A piszkozat verziókorlátja elérve."));
  }catch(e){if(request===epoch)clear(e.message);}finally{busy=false;refresh();}
 };
 restore.onclick=async()=>{
  if(restore.disabled||!selected)return;if(!confirm("Csak a közös bot tárolt parancsai és kezdőjele kerül új mentett piszkozatba. Az aktív kiadás és egyéb beállítások változatlanok. Folytatod?"))return;
  const choice=selected,request=epoch,snapshot=$("draft").value;busy=true;saving=true;syncDraftState();refresh();let restored=false;
  try{
   const result=await api("restore-managed-commands",{confirm:true,expectedDraftRevision:choice.draftRevision,expectedActivationVersion:choice.activationVersion,expectedReleaseDraftRevision:choice.releaseDraftRevision});
   if(request!==epoch||!authorized||suspended)return;
   if(result?.scope!=="managed-command-release"||result.revision!==choice.draftRevision+1||result.activationVersion!==choice.activationVersion||result.releaseDraftRevision!==choice.releaseDraftRevision||!result.draft)throw Error("A visszaállítás eredménye nem igazolható. Töltsd újra az állapotot.");
   revision=result.revision;state.draftRevision=revision;state.draft=result.draft;savedDraftSnapshot=JSON.stringify(result.draft,null,2);savedModeration=result.draft.moderation?.mode==="enforce"&&result.draft.moderation.rules.some(r=>r.enabled);
   if($("draft").value===snapshot)setDraft(result.draft);clear("Közös bot parancsai visszaállítva az új mentett piszkozatba; az aktív kiadás változatlan.");document.dispatchEvent(new CustomEvent("chatbot-status",{detail:state}));restored=true;
  }catch(e){if(request===epoch)clear(e.message+" Kérj új összehasonlítást.");}finally{busy=false;saving=false;syncDraftState();refresh();if(restored)await load();}
 };
 document.addEventListener("chatbot-status",()=>{authorized=loaded;if(selected&&selected.draftRevision!==revision)clear("A mentett kiadás megváltozott. Kérj új összehasonlítást.");refresh();});
 document.addEventListener("managed-command-state",e=>{if(selected?.available&&e.detail?.activationVersion!==selected.activationVersion)clear("A tárolt kiadás megváltozott. Kérj új összehasonlítást.");refresh();});
 document.addEventListener("chatbot-workspace-invalidated",()=>{authorized=false;clear("A munkaterület nem igazolható.");refresh();});
 window.addEventListener("pagehide",()=>{suspended=true;authorized=false;clear("A munkaterület újbóli ellenőrzése szükséges.");refresh();});
 $("draft").addEventListener("input",refresh);$("draft").addEventListener("chatbot-draft-changed",refresh);new MutationObserver(refresh).observe($("save"),{attributes:true,attributeFilter:["disabled"]});authorized=loaded;refresh();
})();
