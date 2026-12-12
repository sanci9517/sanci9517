/* This intentionally contains no site ID, account identifiers, or local
 * storage. Every request is relative to the verified current tenant host. */
(()=>{
 const $=id=>document.getElementById(id);
 const main=document.querySelector("main[data-site-role]");
 const notice=(message,error=false)=>{$("notice").textContent=message;$("notice").dataset.error=String(error);for(const kind of ["settings","schedule"]){if($(kind+"-dialog").open){const feedback=$(kind+"-feedback");feedback.textContent=message;feedback.dataset.error=String(error);}}};
 let busy=false,settingsReady=false,scheduleReady=false,editing=null,events=[],savedSettings=null;
 const clearFeedback=kind=>{$(kind+"-feedback").textContent="";$(kind+"-feedback").dataset.error="false";};
 const closeDialog=kind=>{if($(kind+"-dialog").open)$(kind+"-dialog").close();clearFeedback(kind);};
 const openDialog=(kind,field)=>{clearFeedback(kind);if(!$(kind+"-dialog").open)$(kind+"-dialog").showModal();$(field).focus();};
 function showSettings(data){savedSettings={siteName:data.siteName,tagline:data.tagline||""};$("site-name").textContent=savedSettings.siteName;$("settings-summary").textContent=savedSettings.tagline||"Még nincs rövid leírás.";$("name").value=savedSettings.siteName;$("tagline").value=savedSettings.tagline;}
 function cancelSettings(){if(busy)return;if(savedSettings)showSettings(savedSettings);closeDialog("settings");}
 async function api(path,method="GET",body){
  const res=await fetch(path,{method,credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json",...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(res.status===401){location.replace("/admin/login");throw Error("A munkamenet lejárt.");}
  const j=await res.json().catch(()=>null);
  if(!res.ok||j?.ok!==true)throw Error(j?.error?.message||"A művelet nem érhető el.");
  return j.data;
 }
 function buttons(){ for(const id of ["save-settings","open-settings"])$(id).disabled=busy||!settingsReady;for(const id of ["save-event","open-event"])$(id).disabled=busy||!scheduleReady;for(const id of ["close-settings","cancel-settings","close-event","cancel-edit"])$(id).disabled=busy; }
 function localValue(iso){
  if(!iso)return "";const date=new Date(iso);if(!Number.isFinite(date.getTime()))return "";
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
 }
 function isoValue(id){const v=$(id).value;if(!v)return null;const date=new Date(v);return Number.isFinite(date.getTime())?date.toISOString():null;}
 function reset(){closeDialog("schedule");editing=null;$("schedule-form").reset();$("schedule-form-heading").textContent="Új adás";$("cancel-edit").hidden=true;}
 function edit(item){editing=item.id;$("event-title").value=item.title;$("event-platform").value=item.platform;$("event-start").value=localValue(item.startsAt);$("event-end").value=localValue(item.endsAt);$("event-status").value=item.status;$("event-url").value=item.url||"";$("event-notes").value=item.notes||"";$("schedule-form-heading").textContent="Adás szerkesztése";$("cancel-edit").hidden=false;openDialog("schedule","event-title");}
 function button(label,fn){const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b;}
 function render(){
  $("metric-scheduled").textContent=String(events.filter(e=>e.status==="scheduled").length);$("metric-live").textContent=String(events.filter(e=>e.status==="live").length);$("metric-total").textContent=String(events.length);
  const next=events.filter(e=>e.status==="scheduled"&&Number.isFinite(Date.parse(e.startsAt))&&Date.parse(e.startsAt)>=Date.now()).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt))[0];
  $("home-next").hidden=false;$("home-next-title").textContent=next?next.title:"Nincs közelgő tervezett adás.";$("home-next-detail").textContent=next?next.platform+" · "+new Date(next.startsAt).toLocaleString("hu-HU"):"";
  const target=$("events");target.replaceChildren();if(!events.length){target.textContent="Még nincs adás.";return;}
  for(const item of events){const card=document.createElement("article"),title=document.createElement("strong"),detail=document.createElement("p"),actions=document.createElement("div");card.className="item";title.textContent=item.title;detail.textContent=item.platform+" · "+new Date(item.startsAt).toLocaleString("hu-HU")+" · "+item.status;actions.className="actions";actions.append(button("Szerkesztés",()=>{if(!busy&&scheduleReady)edit(item);}),button("Törlés",()=>remove(item)));card.append(title,detail,actions);target.append(card);}
 }
 async function refresh(){const rows=await api("/api/admin/schedule");if(!Array.isArray(rows))throw Error("A menetrend nem tölthető be.");events=rows;render();}
 async function remove(item){if(busy||!scheduleReady||!confirm("Törlöd ezt az adást? "+item.title))return;busy=true;buttons();try{await api("/api/admin/schedule","DELETE",{id:item.id});reset();await refresh();notice("Adás törölve.");}catch(e){notice(e.message,true);}finally{busy=false;buttons();}}
 $("logout").addEventListener("click",async()=>{if(busy)return;busy=true;try{await api("/api/auth/logout","POST",{});location.replace("/admin/login");}catch(e){notice(e.message,true);}finally{busy=false;}});
 $("settings-form").addEventListener("submit",async e=>{e.preventDefault();if(busy||!settingsReady)return;busy=true;buttons();try{const data=await api("/api/admin/settings","PUT",{siteName:$("name").value,tagline:$("tagline").value});showSettings(data);closeDialog("settings");notice("Beállítások mentve.");}catch(e){notice(e.message,true);}finally{busy=false;buttons();}});
 $("schedule-form").addEventListener("submit",async e=>{e.preventDefault();if(busy||!scheduleReady)return;const startsAt=isoValue("event-start"),endsAt=isoValue("event-end");if(!startsAt||(endsAt&&endsAt<=startsAt)){notice("Ellenőrizd az időpontokat.",true);return;}busy=true;buttons();try{await api("/api/admin/schedule",editing?"PUT":"POST",{...(editing?{id:editing}:{}),title:$("event-title").value,platform:$("event-platform").value,startsAt,endsAt,status:$("event-status").value,url:$("event-url").value||null,notes:$("event-notes").value});reset();await refresh();notice("Adás mentve.");}catch(e){notice(e.message,true);}finally{busy=false;buttons();}});
 $("open-settings").addEventListener("click",()=>{if(!busy&&settingsReady&&savedSettings){showSettings(savedSettings);openDialog("settings","name");}});
 for(const id of ["cancel-settings","close-settings"])$(id).addEventListener("click",cancelSettings);
 $("settings-dialog").addEventListener("cancel",e=>{e.preventDefault();cancelSettings();});
 $("open-event").addEventListener("click",()=>{if(!busy&&scheduleReady){reset();$("cancel-edit").hidden=false;openDialog("schedule","event-title");}});
 for(const id of ["cancel-edit","close-event"])$(id).addEventListener("click",()=>{if(!busy)reset();});
 $("schedule-dialog").addEventListener("cancel",e=>{e.preventDefault();if(!busy)reset();});
 for(const [kind,trigger] of [["settings","open-settings"],["schedule","open-event"]])$(kind+"-dialog").addEventListener("close",()=>{if(!$(kind+"-dialog").open&&(document.activeElement===document.body||!document.activeElement?.isConnected)&&!$(trigger).disabled)$(trigger).focus();});
 $("zone").textContent=Intl.DateTimeFormat().resolvedOptions().timeZone||"Helyi idő";
 (async()=>{
  try{const session=await api("/api/auth/session");if(!session?.authenticated){location.replace("/admin/login");return;}
   // UI hints do not authorize any API; role mismatch fails closed.
   const role=session.user?.role;if(role!==main.dataset.siteRole||!["viewer","editor","admin"].includes(role))throw Error("A munkaterület jogosultsága megváltozott; töltsd újra.");
   $("identity").textContent=(session.user.displayName||"Felhasználó")+" · "+({viewer:"Megtekintő",editor:"Szerkesztő",admin:"Admin"}[role]);
   if(role==="admin"){$("settings-panel").hidden=false;$("chatbot-panel").hidden=main.dataset.managedChatbot!=="enabled";$("twitch-panel").hidden=main.dataset.twitchManagement!=="enabled";try{const d=await api("/api/admin/settings");showSettings(d);settingsReady=true;}catch(e){notice(e.message,true);}}
   if(role==="admin"||role==="editor"){$("schedule-panel").hidden=false;try{await refresh();scheduleReady=true;}catch(e){notice(e.message,true);}}
  }catch(e){notice(e.message,true);}finally{buttons();}
 })();
})();
