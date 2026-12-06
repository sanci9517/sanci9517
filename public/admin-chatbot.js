"use strict";
const $=id=>document.getElementById(id);
let revision=0,loaded=false,state;
const empty=()=>({prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}});
function notice(text){$("status").textContent=text;}
function getDraft(){return JSON.parse($("draft").value);}
function setDraft(d){$("draft").value=JSON.stringify(d,null,2);renderCommands();}
function renderCommands(){
 const list=$("commands");list.replaceChildren();let d;try{d=getDraft();if(!Array.isArray(d.commands))return;}catch{return;}
 d.commands.forEach((c,i)=>{
  const row=document.createElement("div");row.className="command-card";
  function input(label,key,value){const l=document.createElement("label"),el=document.createElement("input");l.textContent=label;el.value=value??"";el.addEventListener("change",()=>{try{const current=getDraft();if(!current.commands[i])return;current.commands[i][key]=el.value;$("draft").value=JSON.stringify(current,null,2);}catch{notice("Érvénytelen JSON.");}});l.append(el);row.append(l);}
  input("Parancs","trigger",c.trigger);input("Válasz","template",c.template);
  const remove=document.createElement("button");remove.textContent="Törlés";remove.className="remove";remove.addEventListener("click",()=>{try{const current=getDraft();current.commands.splice(i,1);setDraft(current);}catch{notice("Érvénytelen JSON.");}});row.append(remove);list.append(row);
 });
}
async function api(action,body){const r=await fetch("/api/admin/chatbot/"+action,{credentials:"same-origin",cache:"no-store",...(body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});let j;try{j=await r.json();}catch{throw Error("A szerver válasza nem olvasható.");}if(!r.ok||!j.ok)throw Error(j.error?.message||JSON.stringify(j.errors||j));return j.data;}
async function load(){try{state=await api("status");revision=state.draftRevision;setDraft(state.draft);loaded=true;notice("Piszkozat: "+revision+" · Aktív: "+(state.activeRevision??"nincs")+" · "+(state.paused?"szünetel":"aktív"));$("connection").textContent="Csatorna: "+(state.broadcaster?.login??"nincs")+" · Bot: "+(state.bot?.bot_login??"nincs")+" · EventSub: "+(state.subscription?.status??"nincs");["save","simulate","export","pause"].forEach(x=>$(x).disabled=false);$("connect").disabled=!state.broadcaster||!state.connectionAvailable;$("subscribe").disabled=!state.bot||!state.connectionAvailable;$("activate").disabled=!state.activationAvailable;$("disconnect").disabled=!state.bot;$("overlayStatus").textContent=state.overlay?.enabled&&state.overlay.expires_at_ms>Date.now()?"Aktív · lejár: "+new Date(state.overlay.expires_at_ms).toLocaleString("hu-HU"):"Nem aktív";$("overlayCreate").disabled=false;$("overlayRevoke").disabled=!state.overlay?.enabled;$("overlayTest").disabled=!state.overlay?.enabled;$("metrics").textContent=JSON.stringify(state.metrics??[],null,2);$("timerStates").textContent=JSON.stringify(state.timerStates??[],null,2);$("pointsRead").disabled=false;$("pointsAdjust").disabled=false;$("pointsRank").disabled=false;$("redirect").textContent="Twitch OAuth redirect URI: "+state.oauthRedirect+". A botfiók legyen moderátor a csatornán, vagy rendelkezzen channel:bot engedéllyel.";}catch(e){notice(e.message);}}
async function run(action,body,after){try{const data=await api(action,body);if(after)after(data);else notice("Sikeres művelet.");}catch(e){notice(e.message);}}
$("draft").addEventListener("change",renderCommands);$("reload").onclick=()=>load();
$("add").onclick=()=>{try{const d=loaded?getDraft():empty();d.commands.push({id:crypto.randomUUID(),trigger:"hello"+(d.commands.length+1),template:"Szia, {{user.display_name}}!",enabled:true,globalCooldownSeconds:10,userCooldownSeconds:30});setDraft(d);}catch{notice("Érvénytelen JSON.");}};
$("save").onclick=()=>{try{run("save",{revision,draft:getDraft()},d=>{revision=d.revision;setDraft(d.draft);notice("Piszkozat mentve: "+revision);});}catch{notice("Érvénytelen JSON.");}};
$("simulate").onclick=()=>{try{run("simulate",{revision,draft:getDraft(),text:$("message").value,badges:$("role").value?[$("role").value]:[],liveStatus:$("live").value},r=>{$("result").textContent=JSON.stringify(r,null,2);notice("Szimuláció kész. Nem küldtünk Twitch-üzenetet.");});}catch{notice("Érvénytelen JSON.");}};
$("pause").onclick=()=>run("pause",{},()=>load());
$("connect").onclick=()=>run("connect",{},r=>{location.assign(r.authorizationUrl);});
$("disconnect").onclick=()=>{if(confirm("A botot leállítod, az EventSub kapcsolatot törlöd és visszavonod a külön botfiók OAuth engedélyét?"))run("disconnect",{confirm:true},()=>load());};
$("subscribe").onclick=()=>run("subscribe",{},()=>load());
$("activate").onclick=()=>{if(confirm("A mentett parancsok éles üzeneteket küldhetnek a külön botfiókkal. Aktiválod?"))run("activate",{revision,confirm:true},()=>load());};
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
