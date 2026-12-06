(() => {
  "use strict";
  const endpoint="/api/admin/chatbot/managed-registration";
  const messages={
    not_registered:"A közös bot még nincs összekapcsolva ezzel a csatornával.",
    existing_attempt:"Már létezik egy regisztrációs kísérlet. A párhuzamos vagy ismételt létrehozás le van tiltva.",
    registration_pending:"A Twitch regisztrációja megtörtént; a kapcsolat hitelesítésére várunk.",
    reconcile_required:"Ellenőrizd a korábbi kísérlet pontos Twitch-állapotát. Új regisztráció nem indulhat automatikusan.",
    provider_enabled:"A Twitch igazolta a kapcsolódó EventSub előfizetést. Ez önmagában még nem aktív chatbot.",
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

/* Independent command-mode activation. Never use private bot activation or
 * synthesize a legacy bot connection. Reads are local; writes require consent. */
(() => {
  "use strict";
  const endpoint="/api/admin/chatbot/managed-command-runtime";
  const make=(tag,label,cls)=>{const n=document.createElement(tag);if(label)n.textContent=label;if(cls)n.className=cls;return n;};
  const panel=make("section","","bot-panel");panel.id="managed-command-runtime-panel";panel.hidden=true;panel.setAttribute("aria-labelledby","managed-command-runtime-title");
  const heading=make("h2","Közös bot · parancsmód");heading.id="managed-command-runtime-title";
  const details=make("p","A mentett parancsokat a központi bot használja. Ez az első, szöveges parancsokra korlátozott mód: az időzítők, folyamatok, éles moderáció, pontok és speciális műveletek még külön fejlesztés alatt állnak. A szüneteltetés blokkolja az új küldéseket; a már elküldés alatt álló kérés nem vonható vissza. Jelenleg a mindig elérhető, pontköltség nélküli szöveges parancsok, a nézőnév, a paraméterek és a véletlen választás/dobókocka változói támogatottak.","note");
  const snapshot=make("p");snapshot.id="managed-command-runtime-revisions";
  const status=make("p");status.id="managed-command-runtime-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const note=make("p","","note");note.id="managed-command-runtime-note";
  const actions=make("div","","bot-actions"),activate=make("button","Mentett parancsok aktiválása"),pause=make("button","Közös bot azonnali szüneteltetése","danger"),refresh=make("button","Parancsmód állapotának frissítése"),edit=make("button","Parancstár megnyitása");
  for(const [b,id] of [[activate,"managed-command-activate"],[pause,"managed-command-pause"],[refresh,"managed-command-refresh"],[edit,"managed-command-edit"]]){b.type="button";b.id=id;}
  actions.append(activate,pause,refresh,edit);panel.append(heading,details,snapshot,status,note,actions);
  const parent=document.getElementById("bot-overview-panel")||document.querySelector("main");if(!parent)return;
  parent.append(panel);let current=null,busy=false,localRevision=null;
  const messages={
    active:"A parancsmód helyben engedélyezett. A Twitch-jogosultság és a csatornakapcsolat minden tényleges küldés előtt újra ellenőrzésre kerül.",
    activated:"A mentett parancsmód engedélyezve. Twitch-üzenet nem került elküldésre az aktiválás során.",
    paused:"A közös bot parancsmódja szünetel.",
    not_activated:"Még nincs aktivált parancskiadás.",
    ready:"A mentett parancsok külön megerősítéssel aktiválhatók.",
    disabled:"Az üzemeltető még nem engedélyezte a közös bot parancsmódját.",
    runtime_disabled:"Az üzemeltető még nem engedélyezte a közös bot parancsmódját.",
    configuration_invalid:"A szolgáltatás beállítása hiányos.",
    storage_unavailable:"Az állapottároló nem elérhető. Műveletet nem lehet biztonságosan indítani.",
    storage_conflict:"Közben megváltozott az állapot. Kérj friss állapotot.",
    revision_conflict:"A mentett kiadás vagy az aktiválási állapot megváltozott. Frissítsd az állapotot.",
    invalid_revision:"A kiadás nem megfelelő. Mentsd a piszkozatot.",
    no_draft:"Előbb ments egy érvényes parancspiszkozatot.",
    unsupported_draft:"A mentett kiadás olyan funkciót tartalmaz, amelyet a közös bot parancsmódja még nem támogat. Szerkeszd a piszkozatot.",
    invalid_draft:"A mentett kiadás nem érvényes. Ellenőrizd a piszkozatot.",
    registration_not_ready:"Előbb hozd létre és ellenőrizd a közös bot csatornakapcsolatát.",
    invalid:"A kérés nem megfelelő.",
    registration_required:"Előbb hozd létre és ellenőrizd a közös bot csatornakapcsolatát.",
    provider_not_enabled:"A Twitch még nem igazolta a csatornakapcsolatot. Ellenőrizd és frissítsd.",
    provider_unavailable:"A Twitch jelenleg nem elérhető. A parancsmód nem kapcsolható be biztonságosan.",
    connection_changed:"A csatorna vagy a bot engedélye megváltozott. A parancsmód nem küldhet.",
    operator_recovery_required:"Üzemeltetői ellenőrzés szükséges.",
    channel_disconnected:"A streamerfiók nincs csatlakoztatva.",
    channel_conflict:"A csatornakapcsolat ütközik egy másik botkapcsolattal.",
    channel_grant_invalid:"A csatorna jogosultsága nem érvényes.",
    operator_grant_invalid:"A központi bot üzemeltetői engedélye nem érvényes."
  };
  const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=2147483647;
  const localDirty=()=>document.getElementById("draft-indicator")?.dataset.dirty==="true";
  const localBusy=()=>document.getElementById("save")?.disabled===true;
  function update(){
    // The main editor emits its saved revision; never activate a stale or
    // locally modified draft. Pausing must not depend on editor state.
    const mismatch=localRevision!==null&&current&&localRevision!==current.draftRevision;
    const eligible=current&&current.canActivate===true&&integer(current.draftRevision,1);
    activate.disabled=busy||!eligible||localDirty()||localBusy()||mismatch||localRevision===null;
    pause.disabled=busy||!current||current.paused!==false||!integer(current.activationVersion,1);
    refresh.disabled=busy;edit.disabled=busy;
    note.textContent=localDirty()?"Mentetlen helyi változtatások vannak. Mentsd vagy exportáld a piszkozatot az aktiválás előtt.":mismatch?"A mentett kiadás változott. Frissítsd a parancsmód állapotát.":current&&current.active&&current.draftRevision!==current.activeRevision&&!current.canActivate?"Az új mentett kiadás nem aktiválható. "+(Object.hasOwn(messages,current.eligibilityCode)?messages[current.eligibilityCode]:"Ellenőrizd a támogatott funkciókat."):"";
  }
  function render(data){
    if(!data||!["active","paused","unavailable"].includes(data.status)||typeof data.active!=="boolean"||
      typeof data.paused!=="boolean"||typeof data.canActivate!=="boolean"||!integer(data.activationVersion)||
      !integer(data.draftRevision)||!(data.activeRevision===null||integer(data.activeRevision,1))||typeof data.code!=="string"||typeof data.eligibilityCode!=="string")throw Error("invalid");
    current=Object.freeze(data);
    panel.hidden=["disabled","runtime_disabled"].includes(data.code)&&data.activationVersion===0;
    snapshot.textContent="Mentett piszkozat: "+(data.draftRevision||"nincs")+" · Közös bot kiadása: "+(data.activeRevision??"nincs")+" · "+(data.paused?"szünetel":data.active?"helyileg engedélyezve":"küldés blokkolva");
    status.textContent=Object.hasOwn(messages,data.code)?messages[data.code]:(data.active?messages.active:data.paused?messages.paused:"A parancsmód jelenleg nem elérhető. Frissítsd az állapotot.");
    update();
  }
  async function load(){
    if(busy)return;busy=true;update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok){current=null;if(panel.hidden||[401,403,404].includes(response.status))panel.hidden=true;else status.textContent=messages.storage_unavailable;return;}
      render(await response.json());
    }catch{current=null;if(!panel.hidden)status.textContent=messages.storage_unavailable;}
    finally{busy=false;update();}
  }
  async function post(action){
    if(busy||!current||(action==="activate"?activate.disabled:pause.disabled))return;
    if(!window.confirm(action==="activate"?"Engedélyezed a mentett parancsok éles használatát a közös bot számára? A többi modul nem indul el.":"Azonnal szünetelteted a közös bot parancsmódját?"))return;
    const body=action==="activate"?{confirm:true,action,expectedDraftRevision:current.draftRevision,expectedActivationVersion:current.activationVersion}:{confirm:true,action,expectedActivationVersion:current.activationVersion};
    busy=true;update();status.textContent=action==="activate"?"A pontos Twitch-engedélyek ellenőrzése…":"Szüneteltetés…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      render(await response.json());
    }catch{current=null;status.textContent="A művelet eredménye nem igazolt. Frissítsd az állapotot, ne ismételd meg automatikusan.";}
    finally{busy=false;update();}
  }
  // Existing studio state is authoritative for local unsaved edits.
  document.addEventListener("chatbot-status",event=>{if(integer(event.detail?.draftRevision))localRevision=event.detail.draftRevision;update();});
  if(typeof revision!=="undefined"&&typeof loaded!=="undefined"&&loaded&&integer(revision))localRevision=revision;
  const indicator=document.getElementById("draft-indicator");if(indicator)new MutationObserver(update).observe(indicator,{attributes:true,attributeFilter:["data-dirty"]});
  const save=document.getElementById("save");if(save)new MutationObserver(update).observe(save,{attributes:true,attributeFilter:["disabled"]});
  refresh.addEventListener("click",load);activate.addEventListener("click",()=>post("activate"));pause.addEventListener("click",()=>post("pause"));edit.addEventListener("click",()=>document.getElementById("bot-commands-tab")?.click());
  update();void load();
})();
