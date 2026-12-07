/* This intentionally contains no site ID, account identifiers, or local
 * storage. Every request is relative to the verified current tenant host. */
(()=>{
 const $=id=>document.getElementById(id);
 const main=document.querySelector("main[data-site-role]");
 const notice=(message,error=false)=>{$("notice").textContent=message;$("notice").dataset.error=String(error);};
 let busy=false,settingsReady=false,scheduleReady=false,editing=null,events=[];
 async function api(path,method="GET",body){
  const res=await fetch(path,{method,credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json",...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(res.status===401){location.replace("/admin/login");throw Error("A munkamenet lejárt.");}
  const j=await res.json().catch(()=>null);
  if(!res.ok||j?.ok!==true)throw Error(j?.error?.message||"A művelet nem érhető el.");
  return j.data;
 }
 function buttons(){ $("save-settings").disabled=busy||!settingsReady;$("save-event").disabled=busy||!scheduleReady; }
 function localValue(iso){
  if(!iso)return "";const date=new Date(iso);if(!Number.isFinite(date.getTime()))return "";
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
 }
 function isoValue(id){const v=$(id).value;if(!v)return null;const date=new Date(v);return Number.isFinite(date.getTime())?date.toISOString():null;}
 function reset(){editing=null;$("schedule-form").reset();$("schedule-form-heading").textContent="Új adás";$("cancel-edit").hidden=true;}
 function edit(item){editing=item.id;$("event-title").value=item.title;$("event-platform").value=item.platform;$("event-start").value=localValue(item.startsAt);$("event-end").value=localValue(item.endsAt);$("event-status").value=item.status;$("event-url").value=item.url||"";$("event-notes").value=item.notes||"";$("schedule-form-heading").textContent="Adás szerkesztése";$("cancel-edit").hidden=false;$("event-title").focus();}
 function button(label,fn){const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b;}
 function render(){
  const target=$("events");target.replaceChildren();if(!events.length){target.textContent="Még nincs adás.";return;}
  for(const item of events){const card=document.createElement("article"),title=document.createElement("strong"),detail=document.createElement("p"),actions=document.createElement("div");card.className="item";title.textContent=item.title;detail.textContent=item.platform+" · "+new Date(item.startsAt).toLocaleString("hu-HU")+" · "+item.status;actions.className="actions";actions.append(button("Szerkesztés",()=>{if(!busy)edit(item);}),button("Törlés",()=>remove(item)));card.append(title,detail,actions);target.append(card);}
 }
 async function refresh(){const rows=await api("/api/admin/schedule");if(!Array.isArray(rows))throw Error("A menetrend nem tölthető be.");events=rows;render();}
 async function remove(item){if(busy||!scheduleReady||!confirm("Törlöd ezt az adást? "+item.title))return;busy=true;buttons();try{await api("/api/admin/schedule","DELETE",{id:item.id});reset();await refresh();notice("Adás törölve.");}catch(e){notice(e.message,true);}finally{busy=false;buttons();}}
 $("logout").addEventListener("click",async()=>{if(busy)return;busy=true;try{await api("/api/auth/logout","POST",{});location.replace("/admin/login");}catch(e){notice(e.message,true);}finally{busy=false;}});
 $("settings-form").addEventListener("submit",async e=>{e.preventDefault();if(busy||!settingsReady)return;busy=true;buttons();try{const data=await api("/api/admin/settings","PUT",{siteName:$("name").value,tagline:$("tagline").value});$("site-name").textContent=data.siteName;notice("Beállítások mentve.");}catch(e){notice(e.message,true);}finally{busy=false;buttons();}});
 $("schedule-form").addEventListener("submit",async e=>{e.preventDefault();if(busy||!scheduleReady)return;const startsAt=isoValue("event-start"),endsAt=isoValue("event-end");if(!startsAt||(endsAt&&endsAt<=startsAt)){notice("Ellenőrizd az időpontokat.",true);return;}busy=true;buttons();try{await api("/api/admin/schedule",editing?"PUT":"POST",{...(editing?{id:editing}:{}),title:$("event-title").value,platform:$("event-platform").value,startsAt,endsAt,status:$("event-status").value,url:$("event-url").value||null,notes:$("event-notes").value});reset();await refresh();notice("Adás mentve.");}catch(e){notice(e.message,true);}finally{busy=false;buttons();}});
 $("cancel-edit").addEventListener("click",()=>{if(!busy)reset();});
 $("zone").textContent=Intl.DateTimeFormat().resolvedOptions().timeZone||"Helyi idő";
 (async()=>{
  try{const session=await api("/api/auth/session");if(!session?.authenticated){location.replace("/admin/login");return;}
   // UI hints do not authorize any API; role mismatch fails closed.
   const role=session.user?.role;if(role!==main.dataset.siteRole||!["viewer","editor","admin"].includes(role))throw Error("A munkaterület jogosultsága megváltozott; töltsd újra.");
   $("identity").textContent=(session.user.displayName||"Felhasználó")+" · "+({viewer:"Megtekintő",editor:"Szerkesztő",admin:"Admin"}[role]);
   if(role==="admin"){$("settings-panel").hidden=false;$("chatbot-panel").hidden=main.dataset.managedChatbot!=="enabled";$("twitch-panel").hidden=main.dataset.twitchManagement!=="enabled";try{const d=await api("/api/admin/settings");$("site-name").textContent=d.siteName;$("name").value=d.siteName;$("tagline").value=d.tagline;settingsReady=true;}catch(e){notice(e.message,true);}}
   if(role==="admin"||role==="editor"){$("schedule-panel").hidden=false;try{await refresh();scheduleReady=true;}catch(e){notice(e.message,true);}}
  }catch(e){notice(e.message,true);}finally{buttons();}
 })();
})();
