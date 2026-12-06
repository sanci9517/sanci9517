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
  const roleEndpoint="/api/admin/chatbot/managed-moderator";
  const roleMessages={
    moderator_verified:"A Twitch igazolta: a központi bot moderátor ezen a csatornán.",
    moderator_missing:"A bot még nem moderátor. Jóváhagyás után az alkalmazás automatikusan megadja a szerepkört.",
    moderator_scope_required:"A moderátori API-jogosultság hiányzik. Engedélyezd a channel:manage:moderators scope-ot, majd térj vissza.",
    role_result_unconfirmed:"A művelet eredménye nem igazolt. Először ellenőrizd a Twitch-állapotot; ne ismételd automatikusan.",
    provider_rejected:"A Twitch elutasította a szerepkör megadását. Ellenőrizd az engedélyeket, tiltásokat és VIP-szerepet; nem módosítjuk automatikusan ezeket.",
    connection_changed:"A csatorna vagy bot kapcsolata megváltozott. Ellenőrizd újra az állapotot.",
    channel_disconnected:"Csatlakoztasd a saját streamerfiókodat.",channel_conflict:"A csatorna vagy az egyéni bot kapcsolata ütközik.",
    channel_grant_invalid:"A csatorna Twitch-engedélyét ellenőrizni vagy megújítani kell.",operator_grant_invalid:"A közös bot üzemeltetői engedélye nem érvényes.",
    storage_unavailable:"Az állapottároló nem elérhető.",provider_unavailable:"A Twitch-ellenőrzés nem sikerült.",configuration_invalid:"Az üzemeltetői konfiguráció hiányos.",disabled:"A közös bot még nincs engedélyezve."
  };
  const rolePanel=make("section","","bot-panel");rolePanel.id="managed-moderator-panel";rolePanel.hidden=true;rolePanel.setAttribute("aria-labelledby","managed-moderator-title");
  const roleHeading=make("h2","Közös bot · moderátori jogosultság");roleHeading.id="managed-moderator-title";
  const roleStatus=make("p","Még nincs ellenőrizve. A moderátor botnak nem kell követnie a csatornát.");roleStatus.id="managed-moderator-status";roleStatus.setAttribute("role","status");roleStatus.setAttribute("aria-live","polite");
  const roleConfirmRow=make("label","","bot-check"),roleConfirm=make("input");roleConfirm.type="checkbox";roleConfirm.id="managed-moderator-confirm";
  roleConfirmRow.append(roleConfirm,make("span"," Engedélyezem, hogy a központi bot normál Twitch-moderátor legyen a saját csatornámon. A szerepkört a Twitch-en később visszavonhatom."));
  const roleActions=make("div","","bot-actions"),roleGrant=make("button","Moderátori jogosultság megadása"),roleCheck=make("button","Moderátori állapot ellenőrzése");
  roleGrant.type=roleCheck.type="button";roleGrant.id="managed-moderator-grant";roleCheck.id="managed-moderator-check";
  const rolePermissions=make("a","Szükséges Twitch-engedély megadása","action");rolePermissions.href="/admin/integrations?provider=twitch&permission=roles&setup=managed-bot-moderator#twitch-permission-title";
  roleActions.append(roleGrant,roleCheck,rolePermissions);
  rolePanel.append(roleHeading,make("p","Ajánlott beállítás: a Twitch moderátorai mentesülnek a követő- és feliratkozói chatkorlátozás alól. Egyéni botfiók vagy kézi /mod parancs nem szükséges. A szerepkör megadása önmagában nem aktivál üzenetküldést vagy moderációs automatizációt.","note"),roleStatus,roleConfirmRow,roleActions);
  parent.insertBefore(rolePanel,panel);
  let busy=false,current=null,roleVerified=false,roleUncertain=false;
  async function performRole(roleAction){
    roleStatus.textContent=roleAction==="grant"?"Moderátori jogosultság beállítása és ellenőrzése…":"Twitch-szerepkör ellenőrzése…";
    try{
      const response=await fetch(roleEndpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true,action:roleAction})});
      const data=await response.json();
      if(!data||typeof data.canGrant!=="boolean"||!Object.hasOwn(roleMessages,data.code))throw Error("invalid");
      roleVerified=response.ok&&data.code==="moderator_verified";
      roleUncertain=["role_result_unconfirmed","connection_changed","provider_unavailable","storage_unavailable"].includes(data.code);
      if(roleAction==="check"&&response.ok)roleUncertain=false;
      roleStatus.textContent=roleMessages[data.code];return roleVerified;
    }catch{roleVerified=false;roleUncertain=true;roleStatus.textContent="A Twitch-állapot nem igazolt. Ellenőrizd a szerepkört, mielőtt újra megadnád.";return false;}
  }
  function next(){
    if(!current)return null;
    if(["not_registered","cancelled"].includes(current.code)&&["none","cancelled"].includes(current.phase))return "register";
    if(["reserved","submitted","pending_verification","uncertain","verified"].includes(current.phase)&&
      !["storage_unavailable","storage_conflict","connection_changed","channel_conflict","channel_disconnected","configuration_invalid","operator_grant_invalid","channel_grant_invalid","operator_recovery_required"].includes(current.code))return "reconcile";
    return null;
  }
  function update(){
    const mode=next();action.hidden=confirmRow.hidden=!mode;action.disabled=busy||!mode||!confirm.checked;refresh.disabled=busy;confirm.disabled=busy;
    action.textContent=mode==="register"?(roleConfirm.checked?"Csatlakoztatás moderátorként":"Csatornakapcsolat létrehozása"):"Twitch-állapot ellenőrzése";
    rolePanel.hidden=panel.hidden||!current;
    roleCheck.disabled=busy||!current;roleConfirm.disabled=busy||roleVerified||roleUncertain||!current;
    roleGrant.disabled=busy||roleVerified||roleUncertain||!roleConfirm.checked||!current;
    if(mode==="register"&&roleConfirm.checked&&roleUncertain)action.disabled=true;
    confirmText.textContent=mode==="register"?" Engedélyezem az egyszeri EventSub regisztrációt ehhez a csatornához.":" Kérem az előző regisztráció állapotának ellenőrzését.";
  }
  function render(data){
    if(!data||data.active!==false||!Object.hasOwn(messages,data.code)||!Object.hasOwn(phases,data.phase)||data.code==="disabled")throw Error("invalid");
    current=data;panel.hidden=false;phase.textContent=phases[data.phase];status.textContent=messages[data.code];confirm.checked=false;update();
  }
  async function load(){
    if(busy)return;busy=true;roleVerified=false;roleConfirm.checked=false;roleStatus.textContent="Még nincs ellenőrizve. Ellenőrizd a Twitch szerepkört.";update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok){current=null;if(panel.hidden||response.status===404||response.status===401||response.status===403)panel.hidden=true;else status.textContent="Az állapot nem frissíthető. Művelet nem indítható.";return;}
      render(await response.json());
    }catch{current=null;if(!panel.hidden)status.textContent="Az állapot nem frissíthető. Művelet nem indítható.";}
    finally{busy=false;update();}
  }
  refresh.addEventListener("click",load);confirm.addEventListener("change",update);roleConfirm.addEventListener("change",update);
  for(const [button,mode] of [[roleGrant,"grant"],[roleCheck,"check"]])button.addEventListener("click",async()=>{
    if(busy||!current||(mode==="grant"&&(!roleConfirm.checked||roleUncertain||roleVerified)))return;
    busy=true;update();try{await performRole(mode);}finally{busy=false;roleConfirm.checked=false;update();}
  });
  action.addEventListener("click",async()=>{
    const mode=next();if(busy||!mode||!confirm.checked)return;
    const withModerator=mode==="register"&&roleConfirm.checked&&!roleVerified;
    if(withModerator&&roleUncertain)return;
    busy=true;update();status.textContent=mode==="register"?"Biztonságos regisztráció indítása…":"Twitch-állapot ellenőrzése…";
    try{
      if(withModerator&&!await performRole("grant")){status.textContent="A moderátori beüzemelés nem igazolt; a csatornaregisztráció még nem indult.";return;}
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true,action:mode})});
      render(await response.json());
    }catch{current=null;status.textContent="A művelet eredménye nem igazolt. Frissítsd a helyi állapotot. Ne ismételd meg automatikusan.";}
    finally{busy=false;confirm.checked=false;roleConfirm.checked=false;update();}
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
  const details=make("p","A mentett parancsokat a központi bot használja. Ez az első, szöveges parancsokra korlátozott mód: az időzítők külön aktiválási kapuval rendelkeznek; folyamatok, éles moderáció, pontok és speciális műveletek nem támogatottak. A parancsmód szüneteltetése az időzítőket is blokkolja; a már elküldés alatt álló kérés nem vonható vissza. Jelenleg a mindig elérhető, pontköltség nélküli szöveges parancsok, a nézőnév, a paraméterek, a véletlen választás/dobókocka, az ellenőrzött csatornanév, a weboldal címe és a következő Twitch-adás változói támogatottak. Az utóbbi három csak érvényes, helyi adat esetén küldhető.","note");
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
    document.dispatchEvent(new CustomEvent("managed-command-state",{detail:{activationVersion:data.activationVersion,active:data.active}}));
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
    if(!window.confirm(action==="activate"?"Engedélyezed a mentett parancsok éles használatát a közös bot számára? A többi modul nem indul el.":"Azonnal szünetelteted a közös bot parancsmódját és időzítőit?"))return;
    const body=action==="activate"?{confirm:true,action,expectedDraftRevision:current.draftRevision,expectedActivationVersion:current.activationVersion}:{confirm:true,action,expectedActivationVersion:current.activationVersion};
    busy=true;update();status.textContent=action==="activate"?"A pontos Twitch-engedélyek ellenőrzése…":"Szüneteltetés…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      render(await response.json());
    }catch{current=null;status.textContent="A művelet eredménye nem igazolt. Frissítsd az állapotot, ne ismételd meg automatikusan.";}
    finally{busy=false;update();document.dispatchEvent(new CustomEvent("managed-command-state-changed"));}
  }
  // Existing studio state is authoritative for local unsaved edits.
  document.addEventListener("chatbot-status",event=>{if(integer(event.detail?.draftRevision))localRevision=event.detail.draftRevision;update();});
  if(typeof revision!=="undefined"&&typeof loaded!=="undefined"&&loaded&&integer(revision))localRevision=revision;
  const indicator=document.getElementById("draft-indicator");if(indicator)new MutationObserver(update).observe(indicator,{attributes:true,attributeFilter:["data-dirty"]});
  const save=document.getElementById("save");if(save)new MutationObserver(update).observe(save,{attributes:true,attributeFilter:["disabled"]});
  refresh.addEventListener("click",load);activate.addEventListener("click",()=>post("activate"));pause.addEventListener("click",()=>post("pause"));edit.addEventListener("click",()=>document.getElementById("bot-commands-tab")?.click());
  update();void load();
})();

/* Read-only diagnostics live in the canonical Diagnostics tab. The overview
 * has a shortcut, not a second diagnostics editor. No automatic polling. */
(() => {
  "use strict";
  const endpoint="/api/admin/chatbot/managed-command-diagnostics";
  const host=document.getElementById("bot-health-panel");if(!host)return;
  const make=(tag,label,cls)=>{const n=document.createElement(tag);if(label)n.textContent=label;if(cls)n.className=cls;return n;};
  const panel=make("section","","bot-panel");panel.id="managed-command-diagnostics";panel.setAttribute("aria-labelledby","managed-command-diagnostics-title");
  const heading=make("h2","Közös bot · futási diagnosztika");heading.id="managed-command-diagnostics-title";
  const intro=make("p","A központi bot helyben tárolt parancsküldési állapotai az elmúlt 24 vagy 48 órában. A saját bot naplójától független. Nem tárolt chatnapló, és nem Twitch elérhetőségi teszt.","note");
  const windowLabel=make("label","Időtartam");windowLabel.htmlFor="managed-command-diagnostics-window";
  const windowSelect=make("select");windowSelect.id=windowLabel.htmlFor;
  for(const [key,label] of [["last24h","Elmúlt 24 óra"],["last48h","Elmúlt 48 óra"]]){const opt=make("option",label);opt.value=key;windowSelect.append(opt);}
  const actions=make("div","","bot-actions"),refresh=make("button","Összesítés lekérése");
  refresh.id="managed-command-diagnostics-refresh";refresh.type="button";actions.append(refresh);
  const status=make("p","Még nincs lekérés.");status.id="managed-command-diagnostics-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const result=make("div");result.id="managed-command-diagnostics-result";result.hidden=true;
  panel.append(heading,intro,windowLabel,windowSelect,actions,status,result);host.append(panel);
  const overview=document.getElementById("managed-command-runtime-panel");
  if(overview){const a=make("a","Közös bot futási diagnosztikája","action");a.href="#managed-command-diagnostics";a.addEventListener("click",()=>{document.getElementById("bot-health-tab")?.click();});overview.append(a);}
  const labels={total:"Összes rögzített döntés",ignored:"Kihagyva (nem küldött)",reservedPending:"Foglalt",reservedExpired:"Lejárt foglalás",sendingPending:"Küldés folyamatban",sendingExpired:"Bizonytalan, lejárt küldés",sent:"Twitch visszaigazolta",dropped:"Twitch eldobta",rejected:"Elutasítva",rateLimited:"Twitch limit",uncertain:"Bizonytalan eredmény",cancelled:"Megszakítva"};
  const limitLabels={receipts24h:"Rögzített döntések / 24 óra",sends24h:"Küldési foglalások / 24 óra",sendsMinute:"Küldési foglalások / 60 mp"};
  const num=n=>Number.isSafeInteger(n)&&n>=0;
  const counts=v=>v&&Object.keys(labels).every(k=>num(v[k]));
  const qty=v=>v&&num(v.used)&&num(v.limit)&&v.limit>0&&(v.remaining===null||num(v.remaining));
  let data=null,busy=false;
  function show(){
    result.replaceChildren();result.hidden=true;if(!data)return;
    const key=windowSelect.value,c=data.windows[key];if(!counts(c))return;
    const snapshot=make("p",data.activation?"Mentett parancskiadás: "+data.activation.draftRevision+" · aktiválási verzió: "+data.activation.activationVersion+(data.activation.paused?" · szünetel":" · helyileg tárolt aktiválás"):"Nincs tárolt közös bot aktiválás.","note");result.append(snapshot);
    const cards=make("div","","bot-cards");
    const countCard=(title,n)=>{const card=make("div","","bot-card");card.append(make("span",title),make("strong",String(n)));return card;};
    for(const [name,title] of Object.entries(labels))cards.append(countCard(title,c[name]));
    result.append(cards,make("h3","Biztonsági limitek (gördülő időablak)"),make("p",data.quotas.scope==="commands_and_timers"?"A küldési foglalások a parancsok és időzítők közös kvótáját mutatják. A döntések száma csak a parancsnaplóé.":"A küldési foglalások a parancsnapló kvótáját mutatják.","note"));
    const limits=make("div","","bot-cards");
    for(const [name,title] of Object.entries(limitLabels)){const q=data.quotas[name],card=make("div","","bot-card");card.append(make("strong",title),make("p",q.used+" / "+q.limit+" · "+(q.remaining===null?"pontos maradék nem igazolt":"maradék: "+q.remaining)));limits.append(card);}
    result.append(limits,make("p",data.quotas.rateLimitedLastMinute===true?"Az elmúlt percben Twitch-küldési korlátozás került rögzítésre. Új foglalás a korlátozási ablakban nem indulhat.":data.quotas.rateLimitedLastMinute===false?"Az elmúlt percben nincs rögzített Twitch-küldési limit.":"A limit állapota a hiányos adatokból nem igazolható.","note"));
    result.append(make("h3","Kiadásonkénti eredmények"));
    if(!data.revisions.some(r=>r[key].total>0))result.append(make("p","Ebben az időablakban nincs rögzített parancsdöntés.","note"));
    const revisions=make("div","","bot-cards");
    for(const revision of data.revisions){const r=revision[key];if(!r.total)continue;const card=make("div","","bot-card");card.append(make("strong","Piszkozatverzió "+revision.draftRevision),make("p",r.total+" rögzítés · "+r.sent+" visszaigazolt · "+r.ignored+" kihagyott"),make("p","Bizonytalan / lejárt: "+(r.uncertain+r.sendingExpired+r.reservedExpired)+" · eldobott / elutasított / limit / megszakított: "+(r.dropped+r.rejected+r.rateLimited+r.cancelled),"note"));revisions.append(card);}
    if(revisions.childElementCount)result.append(revisions);
    if(data.retentionBacklog)result.append(make("p","A megőrzési időn túli rekordok törlése még folyamatban lehet. A régebbi sorok nem részei az időablakos eredményeknek.","note"));
    if(data.futureRows>0)result.append(make("p","Jövőbeli időbélyeggel "+data.futureRows+" rekord érkezett; az időablakos eredmény hiányos.","note"));
    if(data.omittedRevisions>0)result.append(make("p","További "+data.omittedRevisions+" kiadás nincs a részletezett listában; az összesítés ettől még a jelzett mintára vonatkozik.","note"));
    result.append(make("p","A foglalás nem bizonyít elküldést; a lejárt vagy bizonytalan küldéseket a rendszer nem ismétli meg. A 48 órás adatmegőrzés miatt ez nem élettartam-statisztika.","note"));result.hidden=false;
  }
  windowSelect.addEventListener("change",show);
  function validate(v){
    return v&&v.code==="ready"&&v.source==="stored_managed_command_receipts"&&["ready","disabled","configuration_invalid"].includes(v.runtimeGate)&&typeof v.complete==="boolean"&&
      (v.activation===null||num(v.activation.activationVersion)&&num(v.activation.draftRevision)&&typeof v.activation.paused==="boolean")&&counts(v.windows?.last24h)&&counts(v.windows?.last48h)&&
      Object.keys(limitLabels).every(k=>qty(v.quotas?.[k]))&&(v.quotas?.rateLimitedLastMinute===null||typeof v.quotas?.rateLimitedLastMinute==="boolean")&&num(v.futureRows)&&typeof v.retentionBacklog==="boolean"&&Array.isArray(v.revisions)&&v.revisions.length<=20&&
      v.revisions.every(r=>num(r?.draftRevision)&&counts(r.last24h)&&counts(r.last48h))&&num(v.omittedRevisions);
  }
  refresh.addEventListener("click",async()=>{
    if(busy)return;busy=true;refresh.disabled=true;data=null;show();status.textContent="Helyi összesítés betöltése…";
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok){status.textContent=response.status===404?"A közös bot diagnosztikája még nincs engedélyezve.":"A helyi összesítés nem elérhető. Próbáld később.";return;}
      const v=await response.json();
      if(v?.code==="disabled"){status.textContent="Az üzemeltető még nem engedélyezte a közös bot adattárolóját.";return;}
      if(!validate(v)){status.textContent="Nem érkezett ellenőrizhető helyi összesítés.";return;}
      data=v;
      status.textContent=(v.complete?"Helyi összesítés lekérve.":"Részleges összesítés; a pontos értékek nem igazolhatók.")+" "+(v.runtimeGate==="ready"?"A futtatási kapu konfigurálva (nem valós Twitch-állapot).":v.runtimeGate==="disabled"?"A futtatási kapu kikapcsolva.":"A futtatási beállítás hiányos.")+" · Lekérés: "+new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date());
      show();
    }catch{status.textContent="A helyi összesítés nem frissíthető.";}
    finally{busy=false;refresh.disabled=false;}
  });
})();

/* Timer mode is separately gated and cannot start from draft saving. */
(() => {
  "use strict";
  const host=document.getElementById("bot-timers-panel");if(!host)return;
  const endpoint="/api/admin/chatbot/managed-timer-runtime";
  const make=(tag,label,cls)=>{const n=document.createElement(tag);if(label)n.textContent=label;if(cls)n.className=cls;return n;};
  const panel=make("section","","bot-panel");panel.id="managed-timer-runtime-panel";panel.setAttribute("aria-labelledby","managed-timer-runtime-title");
  const heading=make("h2","Közös bot · időzített üzenetek");heading.id="managed-timer-runtime-title";
  const status=make("p","A futtatás állapota még nincs lekérve.");status.id="managed-timer-runtime-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const snapshot=make("p","","note");snapshot.id="managed-timer-runtime-revisions";
  const note=make("p","","note");note.id="managed-timer-runtime-note";
  const list=make("div","","bot-cards");list.id="managed-timer-runtime-items";
  const actions=make("div","","bot-actions"),refresh=make("button","Időzítők állapotának ellenőrzése"),activate=make("button","Mentett időzítők aktiválása"),pause=make("button","Csak az időzítők szüneteltetése","danger"),command=make("button","Közös bot parancsmódja");
  for(const [b,id] of [[refresh,"managed-timer-refresh"],[activate,"managed-timer-activate"],[pause,"managed-timer-pause"],[command,"managed-timer-command"]]){b.type="button";b.id=id;}
  actions.append(refresh,activate,pause,command);
  const info=make("p","A mentett, mindig elérhető, egyszerű szöveges időzítők külön engedélyezhetők. Élő adásra, játékra vagy chataktivitásra szűrt időzítés, dinamikus változók és műveletek még nem támogatottak. A közös bot parancsmódjának szüneteltetése vagy új kiadása leállítja a korábbi időzítőkiadást is. Az időzítők szüneteltetése nem állítja le a parancsokat. Az elküldés alatt álló üzenet már nem vonható vissza.","note");
  panel.append(heading,info,status,snapshot,note,actions,list);host.prepend(panel);
  const overview=document.getElementById("managed-command-runtime-panel");
  if(overview){const a=make("a","Közös bot időzítők","action");a.href="#managed-timer-runtime-panel";a.addEventListener("click",()=>document.getElementById("bot-timers-tab")?.click());overview.append(a);}
  const messages={
    active:"Az időzítőkiadás helyben engedélyezett. Az üzenetküldés előtt a Twitch-kapcsolatot külön ellenőrizzük.",
    activated:"A mentett időzítőkiadás engedélyezve. Az aktiválás nem küld azonnali üzenetet.",
    paused:"Az időzítők szünetelnek.",
    ready:"A mentett időzítők külön megerősítéssel aktiválhatók.",
    not_activated:"Még nincs aktivált időzítőkiadás.",
    disabled:"A közös időzítők üzemeltetői kapuja nincs engedélyezve.",
    runtime_disabled:"A közös időzítők üzemeltetői kapuja nincs engedélyezve.",
    command_activation_required:"Előbb aktiváld az adott mentett kiadást a közös bot parancsmódjában.",
    command_not_active:"Előbb aktiváld a mentett kiadást a közös bot parancsmódjában.",
    command_inactive:"Előbb aktiváld a mentett kiadást a közös bot parancsmódjában.",
    command_changed:"A parancskiadás változott. Ellenőrizd újra az állapotot.",
    revision_conflict:"A mentett vagy aktivált kiadás megváltozott. Ellenőrizd újra az állapotot.",
    storage_conflict:"Az állapot közben megváltozott. Ellenőrizd újra.",
    storage_unavailable:"Az állapottároló nem elérhető. Művelet nem indítható.",
    provider_unavailable:"A Twitch jelenleg nem elérhető.",
    unsupported_draft:"A mentett kiadás nem támogatott időzítőt tartalmaz.",
    no_timers:"A mentett piszkozatban nincs támogatott, engedélyezett időzítő.",
    registration_not_ready:"A közös bot csatornakapcsolata még nincs igazolva.",
    connection_changed:"A csatorna vagy a bot engedélye megváltozott."
  };
  const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=2147483647;
  let current=null,busy=false,localRevision=null,stale=false,epoch=0;
  function update(){
    const dirty=document.getElementById("draft-indicator")?.dataset.dirty==="true",saving=document.getElementById("save")?.disabled===true;
    const mismatch=current&&localRevision!==current.draftRevision;
    activate.disabled=busy||stale||!current||!current.canActivate||!integer(current.commandActivationVersion,1)||dirty||saving||mismatch||localRevision===null;
    pause.disabled=busy||!current||current.paused!==false||!integer(current.timerActivationVersion,1);
    refresh.disabled=busy;
    note.textContent=dirty?"Mentetlen helyi változtatások vannak. Aktiválás előtt mentsd a piszkozatot.":stale||mismatch?"A kiadás változott. Ellenőrizd újra az időzítőállapotot.":current&&!current.canActivate&&Object.hasOwn(messages,current.eligibilityCode)?messages[current.eligibilityCode]:"";
  }
  function render(data){
    if(!data||!["active","paused","unavailable"].includes(data.status)||typeof data.active!=="boolean"||typeof data.paused!=="boolean"||typeof data.canActivate!=="boolean"||!integer(data.timerActivationVersion)||!integer(data.commandActivationVersion)||!integer(data.draftRevision)||!(data.activeRevision===null||integer(data.activeRevision,1))||!integer(data.timerCount)||typeof data.code!=="string"||typeof data.eligibilityCode!=="string")throw Error("invalid");
    current=Object.freeze(data);stale=false;
    list.replaceChildren();
    const format=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=8640000000000000?new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(v)):"—";
    const results={skipped:"kihagyva",reserved:"foglalt",sending:"küldés alatt",sent:"Twitch visszaigazolta",dropped:"Twitch eldobta",rejected:"elutasítva",rate_limited:"Twitch limit",uncertain:"bizonytalan",cancelled:"megszakítva"};
    if(data.active&&Array.isArray(data.timers)&&data.timers.length<=50)for(const item of data.timers){
      if(!item||typeof item.id!=="string"||! /^[A-Za-z0-9_.:-]{1,64}$/.test(item.id))continue;
      const card=make("div","","bot-card");card.append(make("strong",item.id),make("p","Következő tervezett időpont: "+format(item.nextDueAt)),make("p","Utolsó feldolgozás: "+format(item.lastProcessedAt)),make("p","Utolsó visszaigazolt küldés: "+format(item.lastSuccessAt)),make("p","Eredmény: "+(Object.hasOwn(results,item.lastResult)?results[item.lastResult]:"—")));list.append(card);
    }
    snapshot.textContent="Mentett kiadás: "+(data.draftRevision||"nincs")+" · Parancsmód verzió: "+(data.commandActivationVersion||"nincs")+" · Időzítőkiadás: "+(data.activeRevision??"nincs")+" · Időzítők: "+data.timerCount+" · "+(data.paused?"szünetel":data.active?"helyileg engedélyezve":"küldés blokkolva");
    status.textContent=Object.hasOwn(messages,data.code)?messages[data.code]:data.active?messages.active:data.paused?messages.paused:"Az időzítőkiadás jelenleg nem elérhető.";
    update();
  }
  async function load(){
    if(busy)return;busy=true;const observed=epoch;update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok){current=null;list.replaceChildren();snapshot.textContent="";status.textContent=response.status===404?"A közös időzítők éles futtatása még nincs engedélyezve.":messages.storage_unavailable;return;}
      render(await response.json());if(observed!==epoch)stale=true;
    }catch{current=null;list.replaceChildren();snapshot.textContent="";status.textContent=messages.storage_unavailable;}
    finally{busy=false;update();}
  }
  async function post(action){
    if(busy||!current||(action==="activate"?activate.disabled:pause.disabled))return;
    if(!window.confirm(action==="activate"?"Engedélyezed a mentett időzítők éles küldését a közös bot számára?":"Szünetelteted a közös bot időzítőit? A parancsok működése nem változik."))return;
    const body=action==="activate"?{confirm:true,action,expectedDraftRevision:current.draftRevision,expectedCommandActivationVersion:current.commandActivationVersion,expectedTimerActivationVersion:current.timerActivationVersion}:{confirm:true,action,expectedTimerActivationVersion:current.timerActivationVersion};
    busy=true;const observed=epoch;update();status.textContent="Az állapot biztonságos módosítása…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      render(await response.json());if(observed!==epoch)stale=true;
    }catch{current=null;list.replaceChildren();snapshot.textContent="";status.textContent="A művelet eredménye nem igazolt. Ellenőrizd az állapotot, ne ismételd meg automatikusan.";}
    finally{busy=false;update();}
  }
  document.addEventListener("chatbot-status",event=>{if(integer(event.detail?.draftRevision))localRevision=event.detail.draftRevision;update();});
  document.addEventListener("managed-command-state",event=>{if(current&&(current.commandActivationVersion!==event.detail?.activationVersion||!event.detail?.active)){epoch++;stale=true;list.replaceChildren();status.textContent="A parancskiadás változott. Ellenőrizd újra az időzítők állapotát.";update();}});
  document.addEventListener("managed-command-state-changed",()=>{epoch++;if(current){stale=true;list.replaceChildren();status.textContent="A parancskiadás változott. Ellenőrizd újra az időzítők állapotát.";update();}});
  if(typeof revision!=="undefined"&&typeof loaded!=="undefined"&&loaded&&integer(revision))localRevision=revision;
  const indicator=document.getElementById("draft-indicator");if(indicator)new MutationObserver(update).observe(indicator,{attributes:true,attributeFilter:["data-dirty"]});
  const save=document.getElementById("save");if(save)new MutationObserver(update).observe(save,{attributes:true,attributeFilter:["disabled"]});
  refresh.addEventListener("click",load);activate.addEventListener("click",()=>post("activate"));pause.addEventListener("click",()=>post("pause"));command.addEventListener("click",()=>document.getElementById("bot-overview-tab")?.click());update();
})();
