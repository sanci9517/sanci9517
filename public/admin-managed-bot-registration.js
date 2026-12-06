(() => {
  "use strict";
  const endpoint="/api/admin/chatbot/managed-registration";
  const messages={
    not_registered:"A közös bot még nincs összekapcsolva ezzel a csatornával.",
    existing_attempt:"Már létezik egy regisztrációs kísérlet. A párhuzamos vagy ismételt létrehozás le van tiltva.",
    registration_pending:"A Twitch regisztrációja megtörtént; a kapcsolat hitelesítésére várunk.",
    reconcile_required:"Ellenőrizd a korábbi kísérlet pontos Twitch-állapotát. Új regisztráció nem indulhat automatikusan.",
    provider_enabled:"A Twitch igazolta a kapcsolódó EventSub előfizetést. Ez még nem aktív chatbot.",
    provider_not_enabled:"A Twitch előfizetés még nem igazoltan engedélyezett. Ellenőrizd később.",
    operator_recovery_required:"Üzemeltetői ellenőrzés szükséges. A bizonytalan regisztráció nem ismételhető automatikusan.",
    storage_unavailable:"Az állapottároló nem elérhető. A kapcsolat nem indítható biztonságosan.",
    storage_conflict:"Az állapot közben megváltozott. Frissítsd, mielőtt újra műveletet indítasz.",
    connection_changed:"A csatorna vagy a bot engedélye megváltozott. Üzemeltetői ellenőrzés szükséges.",
    channel_disconnected:"Csatlakoztasd a Twitch streamerfiókodat az Integrációkban.",
    channel_conflict:"A csatorna kapcsolata nem egyértelmű. Üzemeltetői ellenőrzés szükséges.",
    channel_grant_invalid:"A csatorna megfelelő Twitch-engedélye hiányzik vagy újraellenőrzést igényel.",
    operator_grant_invalid:"A központi bot üzemeltetői jogosultsága hiányzik vagy nem érvényes.",
    provider_unavailable:"A Twitch jelenleg nem elérhető. Ne indíts párhuzamos regisztrációt.",
    cancelled:"A még nem elküldött kísérlet lezárult. Új kapcsolat csak külön megerősítéssel indítható.",
    configuration_invalid:"A szolgáltatás üzemeltetői konfigurációja hiányos.",
    disabled:"A központi csatornakapcsolat jelenleg nincs engedélyezve."
  };
  const phases={
    none:"Nincs regisztráció",reserved:"Előkészítve",submitted:"Elküldve",pending_verification:"Twitch-hitelesítésre vár",
    verified:"Ellenőrzött kapcsolat",uncertain:"Bizonytalan kísérlet",revoked:"Visszavont jogosultság",cancelled:"Lezárt kísérlet"
  };
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const panel=make("section","","bot-panel");panel.id="managed-registration-panel";panel.hidden=true;panel.setAttribute("aria-labelledby","managed-registration-title");
  const heading=make("h2","Közös bot · csatornakapcsolat");heading.id="managed-registration-title";
  const phase=make("strong");phase.id="managed-registration-phase";
  const status=make("p");status.id="managed-registration-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const confirmRow=make("label","","bot-check"),confirm=make("input");confirm.type="checkbox";confirm.id="managed-registration-confirm";
  const confirmText=make("span");confirmRow.append(confirm,confirmText);
  const actions=make("div","","bot-actions"),action=make("button"),refresh=make("button","Helyi állapot frissítése");
  action.type=refresh.type="button";action.id="managed-registration-action";refresh.id="managed-registration-refresh";
  const permissions=make("a","Twitch-fiók és engedélyek","action");permissions.href="/admin/integrations?provider=twitch";
  actions.append(action,refresh,permissions);
  panel.append(heading,make("p","A platform közös botját ezen a csatornán használhatod, külön saját botfiók nélkül. A kapcsolat regisztrációja nem kapcsolja be az üzenetküldést vagy az automatizációt.","note"),phase,status,confirmRow,actions);
  const parent=document.getElementById("bot-overview-panel")||document.querySelector("main");if(!parent)return;parent.append(panel);
  let busy=false,current=null;
  function next(){
    if(!current)return null;
    if(["not_registered","cancelled"].includes(current.code)&&["none","cancelled"].includes(current.phase))return "register";
    if(["reserved","submitted","pending_verification","uncertain","verified"].includes(current.phase)&&
      !["storage_unavailable","storage_conflict","connection_changed","channel_conflict","channel_disconnected","configuration_invalid","operator_grant_invalid","channel_grant_invalid","operator_recovery_required"].includes(current.code))return "reconcile";
    return null;
  }
  function update(){
    const mode=next();action.hidden=confirmRow.hidden=!mode;action.disabled=busy||!mode||!confirm.checked;refresh.disabled=busy;confirm.disabled=busy;
    action.textContent=mode==="register"?"Csatornakapcsolat létrehozása":"Twitch-állapot ellenőrzése";
    confirmText.textContent=mode==="register"?" Engedélyezem az egyszeri EventSub regisztrációt ehhez a csatornához.":" Kérem az előző regisztráció állapotának ellenőrzését.";
  }
  function render(data){
    if(!data||data.active!==false||!Object.hasOwn(messages,data.code)||!Object.hasOwn(phases,data.phase)||data.code==="disabled")throw Error("invalid");
    current=data;panel.hidden=false;phase.textContent=phases[data.phase];status.textContent=messages[data.code];confirm.checked=false;update();
  }
  async function load(){
    if(busy)return;busy=true;update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok){current=null;if(panel.hidden||response.status===404||response.status===401||response.status===403)panel.hidden=true;else status.textContent="Az állapot nem frissíthető. Művelet nem indítható.";return;}
      render(await response.json());
    }catch{current=null;if(!panel.hidden)status.textContent="Az állapot nem frissíthető. Művelet nem indítható.";}
    finally{busy=false;update();}
  }
  refresh.addEventListener("click",load);confirm.addEventListener("change",update);
  action.addEventListener("click",async()=>{
    const mode=next();if(busy||!mode||!confirm.checked)return;
    busy=true;update();status.textContent=mode==="register"?"Biztonságos regisztráció indítása…":"Twitch-állapot ellenőrzése…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true,action:mode})});
      render(await response.json());
    }catch{current=null;status.textContent="A művelet eredménye nem igazolt. Frissítsd a helyi állapotot. Ne ismételd meg automatikusan.";}
    finally{busy=false;confirm.checked=false;update();}
  });
  update();void load();
})();
