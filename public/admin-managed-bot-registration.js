(() => {
  "use strict";
  const endpoint="/api/admin/chatbot/managed-registration";
  const messages={
    not_registered:"A közös bot még nincs összekapcsolva ezzel a csatornával.",
    existing_attempt:"Már létezik egy regisztrációs kísérlet. A párhuzamos vagy ismételt létrehozás le van tiltva.",
    registration_pending:"A Twitch regisztrációja megtörtént; a kapcsolat hitelesítésére várunk.",
    reconcile_required:"A helyi kapcsolati bizonyíték rendelkezésre áll. A Twitch aktuális állapotát szükség esetén külön ellenőrizheted; nem kell újra csatlakoztatni a botot.",
    provider_enabled:"A Twitch igazolta a kapcsolódó EventSub előfizetést. Ez önmagában még nem aktív chatbot: a parancsmód külön kapcsolható be.",
    provider_not_enabled:"A Twitch előfizetés még nem igazoltan engedélyezett. Ellenőrizd később.",
    operator_recovery_required:"Üzemeltetői ellenőrzés szükséges. A bizonytalan regisztráció nem ismételhető automatikusan.",
    storage_unavailable:"Az állapottároló nem elérhető. A kapcsolat nem indítható biztonságosan.",
    storage_conflict:"Az állapot közben megváltozott. Frissítsd, mielőtt újra műveletet indítasz.",
    connection_changed:"A csatorna vagy a bot engedélye megváltozott. Üzemeltetői ellenőrzés szükséges.",
    recovery_required:"A korábban ellenőrzött csatornakapcsolat az új engedélyekkel helyreállítható. A kapcsolat helyreállítása külön jóváhagyást igényel; az üzenetküldés nem indul el automatikusan.",
    recovered:"A meglévő csatornakapcsolat helyreállt. A helyreállítás nem aktiválta a parancsmódot. Következő lépés: frissítsd a parancsmód állapotát, ellenőrizd a mentett kiadást, majd szükség esetén külön aktiváld.",
    channel_disconnected:"Csatlakoztasd a Twitch streamerfiókodat az Integrációkban.",
    channel_conflict:"A csatorna kapcsolata nem egyértelmű. Üzemeltetői ellenőrzés szükséges.",
    channel_grant_invalid:"A csatorna megfelelő Twitch-engedélye hiányzik vagy újraellenőrzést igényel.",
    operator_grant_invalid:"A központi bot üzemeltetői jogosultsága hiányzik vagy nem érvényes.",
    provider_unavailable:"A Twitch jelenleg nem elérhető. Ne indíts párhuzamos regisztrációt.",
    cancelled:"A még nem elküldött kísérlet lezárult. Új kapcsolat csak külön megerősítéssel indítható.",
    configuration_invalid:"A szolgáltatás üzemeltetői konfigurációja hiányos.",
    disabled:"A központi csatornakapcsolat jelenleg nincs engedélyezve.",
    moderator_scope_required:"A csatornaregisztráció még nem indult. A moderátori Twitch-engedély hiányzik.",
    role_result_unconfirmed:"A moderátori beüzemelés nem igazolt; a csatornaregisztráció még nem indult. Először ellenőrizd a szerepkört.",
    provider_rejected:"A Twitch elutasította a moderátori jogosultság megadását. A csatornaregisztráció még nem indult."
  };
  const phases={
    none:"Nincs regisztráció",reserved:"Előkészítve",submitted:"Elküldve",pending_verification:"Twitch-hitelesítésre vár",
    verified:"Ellenőrzött kapcsolat",uncertain:"Bizonytalan kísérlet",revoked:"Visszavont jogosultság",cancelled:"Lezárt kísérlet"
  };
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const panel=make("section","","bot-panel");panel.id="managed-registration-panel";panel.hidden=true;panel.setAttribute("aria-labelledby","managed-registration-title");
  const heading=make("h2","Közös bot · csatornakapcsolat");heading.id="managed-registration-title";
  const phase=make("strong",undefined,"bot-pill");phase.id="managed-registration-phase";
  const status=make("p");status.id="managed-registration-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const confirmRow=make("label","","bot-check"),confirm=make("input");confirm.type="checkbox";confirm.id="managed-registration-confirm";
  const confirmText=make("span");confirmRow.append(confirm,confirmText);
  const actions=make("div","","bot-actions"),action=make("button"),refresh=make("button","Rögzített állapot frissítése");
  action.type=refresh.type="button";action.id="managed-registration-action";refresh.id="managed-registration-refresh";
  const tenantManaged=document.body.dataset.tenantManagedChatbot==="true";
  const permissions=make(tenantManaged?"a":"p",tenantManaged?"Twitch-fiók és engedélyek":"A Twitch-fiók és csatornaengedélyek az Integrációk menüpontban kezelhetők.",tenantManaged?"action":"note"),permissionHref=document.body.dataset.tenantManagedChatbot==="true"?"#tenant-channel":"";
  if(permissionHref)permissions.href=permissionHref;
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
  const roleHeading=make("h2","1. Moderátori jogosultság (ajánlott)");roleHeading.id="managed-moderator-title";
  const roleStatus=make("p","Még nincs ellenőrizve. A moderátor botnak nem kell követnie a csatornát.");roleStatus.id="managed-moderator-status";roleStatus.setAttribute("role","status");roleStatus.setAttribute("aria-live","polite");
  const roleConfirmRow=make("label","","bot-check"),roleConfirm=make("input");roleConfirm.type="checkbox";roleConfirm.id="managed-moderator-confirm";
  roleConfirmRow.append(roleConfirm,make("span"," Engedélyezem, hogy a központi bot normál Twitch-moderátor legyen a saját csatornámon. A szerepkört a Twitch-en később visszavonhatom."));
  const roleActions=make("div","","bot-actions"),roleGrant=make("button","Moderátori jogosultság megadása"),roleCheck=make("button","Moderátori állapot ellenőrzése");
  roleGrant.type=roleCheck.type="button";roleGrant.id="managed-moderator-grant";roleCheck.id="managed-moderator-check";
  const rolePermissions=make(tenantManaged?"a":"p",tenantManaged?"Szükséges Twitch-engedély megadása":"A szükséges Twitch-jogosultságot az Integrációk menüpontban állíthatod be.",tenantManaged?"action":"note"),rolePermissionHref=document.body.dataset.tenantManagedChatbot==="true"?"#tenant-channel":"";
  if(rolePermissionHref)rolePermissions.href=rolePermissionHref;
  roleActions.append(roleGrant,roleCheck,rolePermissions);
  const roleHint=make("p","","note");roleHint.id="managed-moderator-next-step";
  rolePanel.append(roleHeading,make("p","A Twitch moderátorai mentesülnek a követő- és feliratkozói chatkorlátozás alól. Egyéni botfiók vagy kézi /mod parancs nem szükséges. Ha nem szeretnél moderátori jogot adni, a csatornaengedélyes módot is választhatod. A szerepkör megadása nem kapcsolja be az üzenetküldést.","note"),roleStatus,roleConfirmRow,roleHint,roleActions);
  parent.insertBefore(rolePanel,panel);
  let busy=false,current=null,recoveryNeedsRefresh=false,roleVerified=false,roleUncertain=false,roleCanGrant=null,roleCode=null,roleAvailable=false,revoked=false;
  // Share only the coarse, validated UI state. No provider IDs, tokens, or arbitrary payloads.
  function emitRegistration(){
    document.dispatchEvent(new CustomEvent("managed-registration-state",{detail:{phase:current?.phase??null,code:current?.code??null,available:!!current&&!panel.hidden}}));
  }
  function emitRole(){
    document.dispatchEvent(new CustomEvent("managed-moderator-state",{detail:{code:roleCode,verified:roleVerified,available:roleAvailable&&!rolePanel.hidden}}));
  }
  function clearRoleProof(){
    roleVerified=false;roleCode=null;roleAvailable=!!current&&!panel.hidden;
    roleConfirm.checked=false;
    roleStatus.textContent=roleUncertain
      ?"A művelet eredménye nem igazolt. Ellenőrizd a Twitch-állapotot; a helyi frissítés nem oldja fel a tiltást."
      :roleCanGrant===false
        ?"A legutóbbi ellenőrzés nem igazolta a szerepkör módosításához szükséges hozzáférést. Ellenőrizd a Twitch-szerepkört vagy engedélyeket."
        :"Még nincs friss Twitch-ellenőrzés. A moderátori jogot külön ellenőrizheted.";
    roleStatus.className=roleUncertain||roleCanGrant===false?"warn":"";
  }
  async function performRole(roleAction){
    roleStatus.textContent=roleAction==="grant"?"Moderátori jogosultság beállítása és ellenőrzése…":"Twitch-szerepkör ellenőrzése…";
    roleStatus.className="";
    roleVerified=false;roleCode=null;roleAvailable=true;emitRole();
    try{
      const response=await fetch(roleEndpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true,action:roleAction})});
      const data=await response.json().catch(()=>null);
      if(revoked)return false;
      // A missing moderator scope is a recoverable provider eligibility result,
      // not a revoked workspace session. Other forbidden results fail closed.
      if(response.status===401||response.status===403&&data?.code!=="moderator_scope_required"){
        document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return false;
      }
      if(!data||typeof data.canGrant!=="boolean"||!Object.hasOwn(roleMessages,data.code))throw Error("invalid");
      // A positive role result must be accompanied by successful HTTP status.
      const definitive=["moderator_verified","moderator_missing"].includes(data.code);
      if(definitive&&!response.ok)throw Error("invalid");
      roleCode=data.code;roleAvailable=data.code!=="disabled";roleCanGrant=data.canGrant;
      roleVerified=response.ok&&data.code==="moderator_verified";
      // After an ambiguous/rejected write, only explicit successful exact role
      // verification may unlock another grant. A local GET is never enough.
      if(roleAction==="check"&&response.ok&&definitive)roleUncertain=false;
      else if(!definitive||roleAction==="grant"&&!roleVerified)roleUncertain=true;
      roleStatus.textContent=data.code==="moderator_missing"&&!data.canGrant
        ?"A bot még nem moderátor. A szerepkör megadásához bővítened kell a Twitch-engedélyeket."
        :roleMessages[data.code];
      roleStatus.className=roleVerified?"good":definitive?"":"warn";
      emitRole();return roleVerified;
    }catch{
      if(revoked)return false;
      roleVerified=false;roleUncertain=true;roleAvailable=false;roleCode=null;
      roleStatus.textContent="A Twitch-állapot nem igazolt. Ellenőrizd a szerepkört, mielőtt újra megadnád.";roleStatus.className="warn";emitRole();return false;
    }
  }
  function next(){
    if(revoked||!current||recoveryNeedsRefresh)return null;
    if(current.code==="recovery_required")return current.phase==="verified"?"recover":null;
    if(["not_registered","cancelled"].includes(current.code)&&["none","cancelled"].includes(current.phase))return "register";
    if(["reserved","submitted","pending_verification","uncertain","verified"].includes(current.phase)&&
      !["storage_unavailable","storage_conflict","connection_changed","channel_conflict","channel_disconnected","configuration_invalid","operator_grant_invalid","channel_grant_invalid","operator_recovery_required"].includes(current.code))return "reconcile";
    return null;
  }
  const grantAllowed=()=>!revoked&&!!current&&!recoveryNeedsRefresh&&!roleVerified&&!roleUncertain&&roleCanGrant!==false&&
    !["storage_unavailable","storage_conflict","connection_changed","channel_conflict","channel_disconnected","configuration_invalid","operator_grant_invalid","channel_grant_invalid","operator_recovery_required","provider_unavailable","recovery_required"].includes(current.code);
  function update(){
    const mode=next(),withRole=mode==="register"&&roleConfirm.checked;
    action.hidden=confirmRow.hidden=!mode;action.disabled=busy||!mode||!confirm.checked||withRole&&!grantAllowed();
    refresh.disabled=revoked||busy;confirm.disabled=revoked||busy||!mode;
    action.textContent=mode==="register"?(withRole||roleVerified?"Csatlakoztatás moderátorként":"Csatornakapcsolat létrehozása"):mode==="recover"?"Meglévő kapcsolat helyreállítása":"Twitch-állapot ellenőrzése";
    rolePanel.hidden=panel.hidden||!current;
    roleCheck.disabled=revoked||busy||!current;
    roleConfirmRow.hidden=roleVerified;
    roleConfirm.disabled=busy||!grantAllowed();
    // In a fresh setup there is one primary combined action, not two competing
    // grant buttons. Existing connections retain the independent moderator grant.
    roleGrant.hidden=mode==="register"||mode==="recover"||roleVerified;
    roleGrant.disabled=busy||roleGrant.hidden||!grantAllowed()||!roleConfirm.checked;
    rolePermissions.hidden=roleVerified;
    roleHint.textContent=roleVerified?"A szerepkör ellenőrzése kész. A bot parancsmódja ettől független."
      :roleCode==="moderator_scope_required"||roleCode==="moderator_missing"&&roleCanGrant===false?"A szükséges hozzáférést az Integrációkban adhatod meg, majd ellenőrizd újra a szerepkört."
      :roleUncertain?"Előbb ellenőrizd a szerepkört. Bizonytalan műveletet nem ismétlünk automatikusan."
      :roleCanGrant===false?"A szükséges hozzáférést az Integrációkban adhatod meg, majd ellenőrizd újra a szerepkört."
      :mode==="recover"?"Előbb állítsd helyre a meglévő kapcsolatot. A szerepkört külön ellenőrizheted."
      :mode==="register"?"Jelöld be az engedélyt, ha a következő lépésben a csatornával együtt szeretnéd megadni a moderátori jogot."
      :"Már létező csatornakapcsolatnál külön is megadhatod a moderátori jogosultságot.";
    heading.textContent=mode==="register"?"2. Csatorna összekapcsolása":mode==="recover"?"2. Csatornakapcsolat helyreállítása":"2. Csatornakapcsolat";
    confirmText.textContent=mode==="register"
      ?" Engedélyezem az egyszeri csatorna- (EventSub) regisztrációt. Ez nem küld Twitch-üzenetet."
      :mode==="recover"?" Jóváhagyom a meglévő csatornakapcsolat helyreállítását az aktuális Twitch-engedélyekkel. Az éles parancsmód és az időzítők ettől nem indulnak el."
      :current?.phase==="verified"?" Kérem a meglévő kapcsolat aktuális Twitch-állapotának ellenőrzését.":" Kérem az előző regisztráció állapotának ellenőrzését.";
    panel.setAttribute("aria-busy",String(busy));rolePanel.setAttribute("aria-busy",String(busy));
  }
  function render(data,{provider=false,httpOK=true,mode=null}={}){
    if(!data||data.active!==false||!Object.hasOwn(messages,data.code)||!Object.hasOwn(phases,data.phase)||data.code==="disabled")throw Error("invalid");
    if(provider&&!httpOK&&["registration_pending","provider_enabled","cancelled","recovered",...(mode==="recover"?[]:["provider_not_enabled"])].includes(data.code))throw Error("invalid");
    if(mode==="recover"&&["registration_pending","provider_enabled","cancelled"].includes(data.code))throw Error("invalid");
    if(["recovery_required","recovered"].includes(data.code)&&data.phase!=="verified"||data.code==="recovered"&&(!httpOK||mode!=="recover"))throw Error("invalid");
    if(mode==="recover")recoveryNeedsRefresh=data.code!=="recovered";
    else if(!provider)recoveryNeedsRefresh=false;
    current=Object.freeze({code:data.code,phase:data.phase});panel.hidden=false;phase.hidden=false;
    phase.textContent=phases[data.phase];
    // GET reads stored HMAC/correlation evidence; it does not verify the
    // current Twitch subscription. Do not portray a valid record as a failure.
    phase.className=data.phase==="verified"&&["reconcile_required","provider_enabled","recovered"].includes(data.code)?"bot-pill good":"bot-pill";
    status.textContent=messages[data.code]+(recoveryNeedsRefresh?" Újabb művelet előtt frissítsd a rögzített állapotot.":"");
    if(data.phase==="verified")phase.textContent=data.code==="recovered"?"Helyreállított kapcsolat":data.code==="provider_enabled"?phases.verified
      :data.code==="reconcile_required"?"Ellenőrzött kapcsolat (rögzített állapot)":"Korábban ellenőrzött kapcsolat · új ellenőrzés szükséges";
    if(recoveryNeedsRefresh||["connection_changed","storage_unavailable","storage_conflict","operator_recovery_required","provider_not_enabled","provider_unavailable","recovery_required","channel_grant_invalid","operator_grant_invalid","channel_disconnected","channel_conflict","moderator_scope_required","role_result_unconfirmed","provider_rejected"].includes(data.code)){
      status.className="warn";
      if(roleVerified){clearRoleProof();emitRole();}
    }else status.className="";
    if(data.code==="recovered"){clearRoleProof();emitRole();}
    confirm.checked=false;update();emitRegistration();
  }
  function invalidate(message,hide=false){
    current=null;confirm.checked=false;clearRoleProof();panel.hidden=hide;phase.hidden=true;phase.textContent="";
    status.textContent=message;status.className="warn";update();emitRegistration();emitRole();
  }
  // Authorization invalidation is terminal for this protected document. A
  // later generic status event can itself be stale; reload for a new session.
  function revoke(){
    if(revoked)return;revoked=true;busy=false;recoveryNeedsRefresh=true;
    roleUncertain=true;roleCanGrant=null;roleAvailable=false;
    invalidate("A munkaterület jogosultsága nem igazolható. Töltsd újra az oldalt.",panel.hidden);
    roleAvailable=false;
  }
  document.addEventListener("chatbot-workspace-invalidated",revoke);
  window.addEventListener("pagehide",revoke);
  async function load(){
    if(revoked||busy)return;
    busy=true;confirm.checked=false;clearRoleProof();update();emitRole();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(revoked)return;
      if([401,403].includes(response.status)){document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;}
      if(!response.ok){invalidate("Az állapot nem frissíthető. Művelet nem indítható.",panel.hidden||response.status===404);return;}
      const data=await response.json();if(revoked)return;
      render(data);
      roleAvailable=true;emitRole();
    }catch{if(!revoked)invalidate("Az állapot nem frissíthető. Művelet nem indítható.",panel.hidden);}
    finally{if(!revoked){busy=false;update();}}
  }
  refresh.addEventListener("click",load);confirm.addEventListener("change",update);
  roleConfirm.addEventListener("change",()=>{confirm.checked=false;update();});
  for(const [button,mode] of [[roleGrant,"grant"],[roleCheck,"check"]])button.addEventListener("click",async()=>{
    if(revoked||busy||!current||button.disabled||button.hidden)return;
    // The chosen role/registration plan has changed. Require fresh consent.
    confirm.checked=false;busy=true;update();try{await performRole(mode);}finally{if(!revoked){busy=false;roleConfirm.checked=false;update();}}
  });
  action.addEventListener("click",async()=>{
    const mode=next();if(busy||!mode||!confirm.checked||action.disabled)return;
    const withModerator=mode==="register"&&roleConfirm.checked&&!roleVerified;
    if(withModerator&&!grantAllowed())return;
    busy=true;if(mode==="recover")recoveryNeedsRefresh=true;
    update();status.textContent=mode==="register"?"Biztonságos csatornacsatlakoztatás…":mode==="recover"?"A meglévő kapcsolat biztonságos helyreállítása…":"Twitch-állapot ellenőrzése…";
    if(mode==="recover")document.dispatchEvent(new CustomEvent("managed-registration-recovery-started"));
    try{
      // Submit both explicit consents as one server-side operation. The
      // server verifies the exact moderator role before attempting EventSub,
      // and fences the original channel/credential across both steps.
      const requestMode=withModerator?"connect":mode;
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true,action:requestMode})});
      const data=await response.json().catch(()=>null);
      if(revoked)return;
      if(response.status===401||response.status===403&&data?.code!=="moderator_scope_required"){
        document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;
      }
      if(withModerator){
        if(typeof data?.moderatorVerified!=="boolean"||data.active!==false||!Object.hasOwn(messages,data.code)||!Object.hasOwn(phases,data.phase))throw Error("invalid");
        roleVerified=response.ok&&data.moderatorVerified===true;
        roleCanGrant=typeof data.canGrant==="boolean"?data.canGrant:null;
        roleCode=roleVerified?"moderator_verified":Object.hasOwn(roleMessages,data.code)?data.code:null;
        roleUncertain=!roleVerified;roleAvailable=true;
        roleStatus.textContent=roleVerified?roleMessages.moderator_verified:roleMessages[roleCode]||"A moderátori jogosultság nem igazolt. Ellenőrizd a szerepkört.";
        roleStatus.className=roleVerified?"good":"warn";emitRole();
      }
      render(data,{provider:true,httpOK:response.ok,mode});
    }catch{
      if(revoked)return;
      if(withModerator)roleUncertain=true;
      invalidate("A művelet eredménye nem igazolt. Frissítsd a rögzített állapotot. Ne ismételd meg automatikusan.");
    }
    finally{if(!revoked){busy=false;confirm.checked=false;roleConfirm.checked=false;update();if(mode==="recover")document.dispatchEvent(new CustomEvent("managed-registration-recovery-finished"));}}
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
  const details=make("p","A mentett parancsokat a központi bot használja. Szöveges parancsok, kapcsolt feltételes parancsok és kulcsszavas szerepkör- és valószínűségágak, leállítás és legfeljebb egy terminális chatválasz használható; adásindítási vagy adászárási válaszhoz külön korrelált EventSub- és sémakapu szükséges; az időzítők külön aktiválási kapuval rendelkeznek. A mentett próbaüzemű moderáció valós, korlátozott mintát figyel és összesített döntést rögzít; éles moderáció, többlépéses külső műveletsor, nézői jutalombeváltás, pontköltés és speciális műveletek nem támogatottak. Az engedélyezett pontszerzés külön szolgáltatási kaput igényel; csak igazolt helyi chataktivitásból jár SANCI virtuális pont (nem nézési idő vagy Twitch Channel Points). A {{points.balance}} változó a hitelesített küldő saját egyenlegét jelenítheti meg, megbízható adat esetén. A parancsmód szüneteltetése az időzítőket is blokkolja; a már elküldés alatt álló kérés nem vonható vissza. Pontköltség nélküli szöveges parancsok, élő/offline feltételek, nézőnév, paraméterek, véletlen választás/dobókocka, ellenőrzött csatornanév, weboldalcím, következő adás, az előző 48 óra igazolt parancsküldései, az aktuális játék és az adáshossz támogatott. Az élő adat csak friss Twitch-igazolásból küldhető; offline állapothoz friss, aláírt esemény is kell. Bizonytalan adásállapot esetén a bot nem küld találgatást.","note");
  const snapshot=make("p");snapshot.id="managed-command-runtime-revisions";
  const status=make("p");status.id="managed-command-runtime-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const note=make("p","","note");note.id="managed-command-runtime-note";
  const actions=make("div","","bot-actions"),activate=make("button","Mentett parancsok aktiválása"),pause=make("button","Közös bot azonnali szüneteltetése","danger"),refresh=make("button","Parancsmód állapotának frissítése"),edit=make("button","Parancstár megnyitása");
  for(const [b,id] of [[activate,"managed-command-activate"],[pause,"managed-command-pause"],[refresh,"managed-command-refresh"],[edit,"managed-command-edit"]]){b.type="button";b.id=id;}
  actions.append(activate,pause,refresh,edit);panel.append(heading,details,snapshot,status,note,actions);
  const parent=document.getElementById("bot-overview-panel")||document.querySelector("main");if(!parent)return;
  parent.append(panel);let current=null,busy=false,localRevision=null,refreshPending=false,recoveryBusy=false,recoveryRequired=false,revoked=false;
  // Same in-memory control and confirmation as the overview action. This
  // shortcut never performs its own activation, poll, or second write.
  const emergency=make("section","","bot-panel");emergency.id="managed-command-emergency-control";emergency.hidden=true;
  const emergencyHeading=make("h2","Közös bot · vészszünet");emergencyHeading.id="managed-command-emergency-title";emergency.setAttribute("aria-labelledby",emergencyHeading.id);
  const emergencyStatus=make("p");emergencyStatus.id="managed-command-emergency-status";emergencyStatus.setAttribute("role","status");emergencyStatus.setAttribute("aria-live","polite");
  const emergencyActions=make("div","","bot-actions"),emergencyPause=make("button","Közös bot szüneteltetése","danger"),emergencyRefresh=make("button","Helyi állapot frissítése");
  emergencyPause.type=emergencyRefresh.type="button";emergencyPause.id="managed-command-emergency-pause";emergencyRefresh.id="managed-command-emergency-refresh";
  emergencyActions.append(emergencyPause,emergencyRefresh);emergency.append(emergencyHeading,make("p","Csak az aktuális munkaterület közös botjának parancsmódját állítja le, az ahhoz kötött időzítőket is blokkolja. Nem von vissza Twitch-engedélyt. Már elküldés alatt álló kérés nem vonható vissza.","note"),emergencyStatus,emergencyActions);
  document.getElementById("bot-health-panel")?.append(emergency);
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
    activate.disabled=revoked||busy||recoveryBusy||recoveryRequired||!eligible||localDirty()||localBusy()||mismatch||localRevision===null;
    pause.disabled=revoked||busy||!current||current.paused!==false||!integer(current.activationVersion,1)||!integer(current.activeRevision,1);
    refresh.disabled=revoked||busy;edit.disabled=revoked||busy;
    emergency.hidden=panel.hidden;emergencyPause.disabled=pause.disabled;emergencyRefresh.disabled=refresh.disabled;
    emergencyStatus.textContent=status.textContent;
    note.textContent=revoked?"":recoveryBusy||recoveryRequired?"Előbb állítsd helyre a közös bot meglévő csatornakapcsolatát.":localDirty()?"Mentetlen helyi változtatások vannak. Mentsd vagy exportáld a piszkozatot az aktiválás előtt.":mismatch?"A mentett kiadás változott. Frissítsd a parancsmód állapotát.":current&&current.active&&current.draftRevision!==current.activeRevision&&!current.canActivate?"Az új mentett kiadás nem aktiválható. "+(Object.hasOwn(messages,current.eligibilityCode)?messages[current.eligibilityCode]:"Ellenőrizd a támogatott funkciókat."):"";
  }
  function emitCommand(){
    const available=!!current&&!panel.hidden;
    document.dispatchEvent(new CustomEvent("managed-command-state",{detail:{
      activationVersion:available?current.activationVersion:null,active:available&&current.active&&!recoveryBusy&&!recoveryRequired,status:available?(recoveryBusy||recoveryRequired?"unavailable":current.status):null,
      paused:available?current.paused:null,draftRevision:available?current.draftRevision:null,activeRevision:available?current.activeRevision:null,
      code:available?current.code:null,eligibilityCode:available?current.eligibilityCode:null,
      issues:available?current.issues:[],available
    }}));
  }
  function invalidate(message,hide=false){
    current=null;panel.hidden=hide;snapshot.textContent="";status.textContent=message;emitCommand();
  }
  function render(data){
    if(!data||!["active","paused","unavailable"].includes(data.status)||typeof data.active!=="boolean"||
      typeof data.paused!=="boolean"||typeof data.canActivate!=="boolean"||!integer(data.activationVersion)||
      !integer(data.draftRevision)||!(data.activeRevision===null||integer(data.activeRevision,1))||typeof data.code!=="string"||typeof data.eligibilityCode!=="string")throw Error("invalid");
    const safeCode=v=>typeof v==="string"&&/^[a-z][a-z0-9_]{0,80}$/u.test(v);
    if(!safeCode(data.code)||!safeCode(data.eligibilityCode))throw Error("invalid");
    const issues=Array.isArray(data.issues)?data.issues.slice(0,350).flatMap(issue=>{
      if(!issue||!["command","timer","flow","configuration"].includes(issue.kind)||!Array.isArray(issue.reasons)||
        !issue.reasons.length||issue.reasons.length>12||!issue.reasons.every(safeCode))return [];
      return [{kind:issue.kind,...(typeof issue.id==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/u.test(issue.id)?{id:issue.id}:{}),reasons:[...issue.reasons]}];
    }):[];
    current=Object.freeze({...data,issues});
    panel.hidden=["disabled","runtime_disabled"].includes(data.code)&&data.activationVersion===0;
    emitCommand();
    snapshot.textContent="Mentett piszkozat: "+(data.draftRevision||"nincs")+" · Közös bot kiadása: "+(data.activeRevision??"nincs")+" · "+(data.paused?"szünetel":data.active?"helyileg engedélyezve":"küldés blokkolva");
    status.textContent=data.code==="storage_unavailable"&&data.paused===false&&integer(data.activationVersion,1)&&integer(data.activeRevision,1)
      ?"A teljes készültség nem igazolható. A tárolt helyi kiadás verziója ellenőrizhető; a vészszünet elérhető."
      :data.code==="paused"&&data.eligibilityCode==="storage_unavailable"
      ?"A közös bot tárolt kiadása szünetel. Az új aktiválás feltételei nem igazolhatók; frissítsd a kapcsolat állapotát."
      :Object.hasOwn(messages,data.code)?messages[data.code]:(data.active?messages.active:data.paused?messages.paused:"A parancsmód jelenleg nem elérhető. Frissítsd az állapotot.");
    update();
  }
  function revoke(){
    if(revoked)return;revoked=true;busy=false;localRevision=null;refreshPending=false;recoveryBusy=false;recoveryRequired=false;
    invalidate("A munkaterület jogosultsága nem igazolható. Töltsd újra az oldalt.",panel.hidden);update();
  }
  document.addEventListener("chatbot-workspace-invalidated",revoke);
  window.addEventListener("pagehide",revoke);
  async function load(){
    if(revoked||busy)return;busy=true;update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(revoked)return;
      if([401,403].includes(response.status)){document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;}
      if(!response.ok){invalidate(messages.storage_unavailable,panel.hidden||response.status===404);return;}
      const data=await response.json();if(revoked||refreshPending)return;
      render(data);
    }catch{if(!revoked&&!refreshPending)invalidate(messages.storage_unavailable,panel.hidden);}
    finally{if(!revoked){busy=false;update();if(refreshPending){refreshPending=false;void load();}}}
  }
  async function post(action){
    if(revoked||busy||!current||(action==="activate"?activate.disabled:pause.disabled))return;
    if(!window.confirm(action==="activate"?"Engedélyezed a mentett parancsok éles használatát a közös bot számára? A többi modul nem indul el.":"Azonnal szünetelteted az aktuális munkaterület közös botjának parancsmódját és időzítőit? A már elküldés alatt álló kérés nem vonható vissza."))return;
    const body=action==="activate"?{confirm:true,action,expectedDraftRevision:current.draftRevision,expectedActivationVersion:current.activationVersion}:{confirm:true,action,expectedActivationVersion:current.activationVersion};
    busy=true;status.textContent=action==="activate"?"A pontos Twitch-engedélyek ellenőrzése…":"Szüneteltetés…";update();
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if(revoked)return;
      if([401,403].includes(response.status)){document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;}
      const data=await response.json();if(revoked||refreshPending)return;
      if(!response.ok&&["activated","paused"].includes(data?.code))throw Error("invalid");
      render(data);
    }catch{if(!revoked&&!refreshPending)invalidate("A művelet eredménye nem igazolt. Frissítsd az állapotot, ne ismételd meg automatikusan.");}
    finally{if(!revoked){busy=false;update();document.dispatchEvent(new CustomEvent("managed-command-state-changed"));if(refreshPending){refreshPending=false;void load();}}}
  }
  // Existing studio state is authoritative for local unsaved edits.
  document.addEventListener("chatbot-status",event=>{
    if(revoked)return;const previous=localRevision;if(integer(event.detail?.draftRevision))localRevision=event.detail.draftRevision;
    update();
    // Saving a new draft only refreshes the local eligibility projection. It
    // must not activate it or automatically query Twitch.
    if(previous!==null&&localRevision!==previous&&(busy||current&&!panel.hidden)){
      if(busy)refreshPending=true;else void load();
    }
  });
  if(typeof revision!=="undefined"&&typeof loaded!=="undefined"&&loaded&&integer(revision))localRevision=revision;
  const indicator=document.getElementById("draft-indicator");if(indicator)new MutationObserver(update).observe(indicator,{attributes:true,attributeFilter:["data-dirty"]});
  const save=document.getElementById("save");if(save)new MutationObserver(update).observe(save,{attributes:true,attributeFilter:["disabled"]});
  document.addEventListener("managed-registration-state",event=>{
    if(revoked)return;const d=event.detail;
    if(d?.available&&d.code==="recovery_required"){recoveryRequired=true;update();emitCommand();}
    else if(d?.available&&["recovered","reconcile_required","provider_enabled"].includes(d.code)&&d.phase==="verified"){recoveryRequired=false;update();}
  });
  document.addEventListener("managed-registration-recovery-started",()=>{if(revoked)return;recoveryBusy=true;recoveryRequired=true;update();emitCommand();});
  document.addEventListener("managed-registration-recovery-finished",()=>{
    if(revoked)return;recoveryBusy=false;update();
    // Only re-read the local command eligibility after the explicitly approved
    // registration write. This never performs a second write or Twitch call.
    if(busy)refreshPending=true;else void load();
  });
  refresh.addEventListener("click",load);activate.addEventListener("click",()=>post("activate"));pause.addEventListener("click",()=>post("pause"));edit.addEventListener("click",()=>document.getElementById("bot-commands-tab")?.click());emergencyPause.addEventListener("click",()=>post("pause"));emergencyRefresh.addEventListener("click",load);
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
  let data=null,busy=false,revoked=false,epoch=0;
  function show(){
    result.replaceChildren();result.hidden=true;if(!data)return;
    const key=windowSelect.value,c=data.windows[key];if(!counts(c))return;
    const snapshot=make("p",data.activation?"Mentett parancskiadás: "+data.activation.draftRevision+" · aktiválási verzió: "+data.activation.activationVersion+(data.activation.paused?" · szünetel":" · helyileg tárolt aktiválás"):"Nincs tárolt közös bot aktiválás.","note");result.append(snapshot);
    const cards=make("div","","bot-cards");
    const countCard=(title,n)=>{const card=make("div","","bot-card");card.append(make("span",title),make("strong",String(n)));return card;};
    for(const [name,title] of Object.entries(labels))cards.append(countCard(title,c[name]));
    result.append(cards,make("h3","Helyi biztonsági limitek (gördülő időablak)"),make("p",data.quotas.scope==="commands_and_timers"?"A küldési foglalások a saját webhely parancsainak és időzítőinek közös kvótáját mutatják. A döntések száma csak a saját parancsnaplóé.":"A küldési foglalások a saját webhely parancsnaplójának kvótáját mutatják.","note"),make("p","Külön platformszintű biztonsági korlát: a közös bot összes csatornáján együtt legfeljebb 10 küldési foglalás / 60 mp és 500 / 24 óra. A helyi maradék nem garantálja a küldést; más munkaterületek használata itt nem jelenik meg.","note"));
    const limits=make("div","","bot-cards");
    for(const [name,title] of Object.entries(limitLabels)){const q=data.quotas[name],card=make("div","","bot-card");card.append(make("strong",title),make("p",q.used+" / "+q.limit+" · "+(q.remaining===null?"pontos maradék nem igazolt":"maradék: "+q.remaining)));limits.append(card);}
    result.append(limits,make("p",data.quotas.rateLimitedLastMinute===true?"A saját webhelyen az elmúlt percben Twitch-küldési korlátozás került rögzítésre. Új foglalás a korlátozási ablakban nem indulhat.":data.quotas.rateLimitedLastMinute===false?"A saját webhelyen az elmúlt percben nincs rögzített Twitch-küldési limit; a platform közös korlátja ettől még blokkolhat.":"A limit állapota a hiányos adatokból nem igazolható.","note"));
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
  function revoke(){
    if(revoked)return;revoked=true;epoch++;busy=false;data=null;show();
    refresh.disabled=windowSelect.disabled=true;status.textContent="A munkaterület jogosultsága nem igazolható. Töltsd újra az oldalt.";
  }
  document.addEventListener("chatbot-workspace-invalidated",revoke);
  window.addEventListener("pagehide",revoke);
  function invalidateReport(){
    if(revoked||!busy&&!data)return;
    epoch++;busy=false;data=null;show();refresh.disabled=false;status.textContent="A helyi összesítés új lekérést igényel.";
  }
  for(const event of ["chatbot-status","managed-command-state-changed","managed-registration-recovery-started","managed-registration-recovery-finished"])document.addEventListener(event,invalidateReport);
  refresh.addEventListener("click",async()=>{
    if(revoked||busy)return;const observed=++epoch;busy=true;refresh.disabled=true;data=null;show();status.textContent="Helyi összesítés betöltése…";
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(revoked||observed!==epoch)return;
      if([401,403].includes(response.status)){document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;}
      if(!response.ok){status.textContent=response.status===404?"A közös bot diagnosztikája még nincs engedélyezve.":"A helyi összesítés nem elérhető. Próbáld később.";return;}
      const v=await response.json();if(revoked||observed!==epoch)return;
      if(v?.code==="disabled"){status.textContent="Az üzemeltető még nem engedélyezte a közös bot adattárolóját.";return;}
      if(!validate(v)){status.textContent="Nem érkezett ellenőrizhető helyi összesítés.";return;}
      data=v;
      status.textContent=(v.complete?"Helyi összesítés lekérve.":"Részleges összesítés; a pontos értékek nem igazolhatók.")+" "+(v.runtimeGate==="ready"?"A futtatási kapu konfigurálva (nem valós Twitch-állapot).":v.runtimeGate==="disabled"?"A futtatási kapu kikapcsolva.":"A futtatási beállítás hiányos.")+" · Lekérés: "+new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date());
      show();
    }catch{if(!revoked&&observed===epoch)status.textContent="A helyi összesítés nem frissíthető.";}
    finally{if(!revoked&&observed===epoch){busy=false;refresh.disabled=false;}}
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
  const info=make("p","A mentett szöveges időzítők külön engedélyezhetők: mindig, csak élő adásban vagy csak offline, illetve kiválasztott Twitch-kategóriában. Az aktuális játék ({{stream.game}}) és az adáshossz ({{stream.uptime}}, {{stream.uptime_human}}, {{stream.uptime_human_en}}) friss, ellenőrzött élő adatból tölthető ki; az utóbbi angol nyelvű, emberileg olvasható alak. Bizonytalan adatnál az adott időpont kimarad, utólag nem kerül sorra. Offline állapothoz friss, aláírt Twitch-esemény is szükséges. A rotáció parancshivatkozásként is használhat engedélyezett, mindenkinek elérhető, pont- és várakozási idő nélküli, normál chatválaszt adó parancsot, ha annak adásfeltétele is teljesül. Csak a fenti adásváltozók használhatók. A chataktivitási feltételhez külön szolgáltatási kapu szükséges; a közös bot az adott site hitelesített, korlátozott mintájából UTC-naponta legfeljebb 2000 megfigyelt üzenetet számol, így mindkét küszöb legfeljebb 2000 lehet. Ez nem teljes Twitch-forgalom vagy nézési idő. Egyéb változók és műveletek még nem támogatottak. A közös bot parancsmódjának szüneteltetése vagy új kiadása leállítja a korábbi időzítőkiadást is. Az időzítők szüneteltetése nem állítja le a parancsokat. Az elküldés alatt álló üzenet már nem vonható vissza.","note");
  const compare=make("section","","bot-panel");compare.id="managed-timer-compare";compare.setAttribute("aria-labelledby","managed-timer-compare-title");
  const compareTitle=make("h3","Mentett piszkozat és tárolt időzítőkiadás");compareTitle.id="managed-timer-compare-title";
  const compareStatus=make("p","Az összevetés a helyi állapot ellenőrzésével kérhető le.","note");compareStatus.id="managed-timer-compare-status";compareStatus.setAttribute("role","status");
  const compareLocal=make("p","","note");compareLocal.id="managed-timer-compare-local";
  const compareRows=make("div","","bot-cards");compareRows.id="managed-timer-compare-rows";
  compare.append(compareTitle,make("p","Csak olvasható konfiguráció-összevetés, nem Twitch-küldési vagy aktiválási igazolás. Nem állít vissza időzítőt és nem módosít piszkozatot.","note"),compareStatus,compareLocal,compareRows);
  panel.append(heading,info,status,snapshot,note,actions,list,compare);host.prepend(panel);
  // This health shortcut shares the timer panel's single local state and
  // confirmed action. It never polls, activates, or pauses the parent command.
  const emergency=make("section","","bot-panel");emergency.id="managed-timer-emergency-control";emergency.setAttribute("aria-labelledby","managed-timer-emergency-title");
  const emergencyHeading=make("h2","Közös bot · csak időzítők vészszünete");emergencyHeading.id="managed-timer-emergency-title";
  const emergencyStatus=make("p");emergencyStatus.id="managed-timer-emergency-status";emergencyStatus.setAttribute("role","status");emergencyStatus.setAttribute("aria-live","polite");
  const emergencyActions=make("div","","bot-actions"),emergencyRefresh=make("button","Időzítőállapot helyi lekérése"),emergencyPause=make("button","Csak az időzítők szüneteltetése","danger");
  emergencyRefresh.type=emergencyPause.type="button";emergencyRefresh.id="managed-timer-emergency-refresh";emergencyPause.id="managed-timer-emergency-pause";
  emergencyActions.append(emergencyRefresh,emergencyPause);emergency.append(emergencyHeading,make("p","Kizárólag az aktuális munkaterület közös időzítőkiadását állítja le; a parancsok és más munkaterületek nem változnak. A már elküldés alatt álló kérés nem vonható vissza.","note"),emergencyStatus,emergencyActions);
  document.getElementById("bot-health-panel")?.append(emergency);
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
    unsupported_draft:"A mentett kiadás időzítője nem támogatott: ellenőrizd a chataktivitási küszöböket (max. 2000), a szolgáltatási kaput, az adásfeltételeket és a válaszforrást.",
    timer_activity_not_ready:"A közös bot chataktivitási szolgáltatása még nem elérhető.",
    no_timers:"A mentett piszkozatban nincs támogatott, engedélyezett időzítő.",
    registration_not_ready:"A közös bot csatornakapcsolata még nincs igazolva.",
    connection_changed:"A csatorna vagy a bot engedélye megváltozott."
  };
  const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=2147483647;
  let current=null,busy=false,localRevision=null,stale=false,epoch=0,recoveryBusy=false,recoveryRequired=false,revoked=false;
  let compareSample=null,comparePending=null,compareExpiry=null,compareEpoch=0,knownSavedIds=null;
  const compareStates={unchanged:"Azonos beállítás",modified:"Módosult beállítás",added:"Új engedélyezett piszkozat",removed:"Hiányzik a mentett piszkozatból",disabled:"Csak kikapcsolt piszkozat", "disabled-in-draft":"A piszkozatban kikapcsolva"};
  const compareFields={schedule:"Ütemezés",timezone:"Időzóna",window:"Kezdés / lejárat","stream-conditions":"Adásfeltételek","quiet-hours":"Csendes időszak",activity:"Chataktivitás","delivery-limits":"Korlátok / prioritás",rotation:"Üzenetrotáció","command-reference":"Parancshivatkozás vagy támogatottság"};
  const compareId=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(v);
  const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  function clearComparison(message="Az összevetés nem ellenőrizhető. Kérj új állapotot."){
    compareSample=null;comparePending=null;compareEpoch++;if(compareExpiry!==null&&typeof clearTimeout==="function")clearTimeout(compareExpiry);compareExpiry=null;compareRows.replaceChildren();compareLocal.textContent="";compareStatus.textContent=message;
  }
  function reviewComparison(data){
    const p=data?.comparison,keys=["version","scope","draftRevision","releaseRevision","timerActivationVersion","commandActivationVersion","draftCount","activeCount","rows"];
    if(!data.active||data.paused!==false||data.status!=="active"||!exact(p,keys)||p.version!==1||p.scope!=="saved-draft-vs-stored-timer-release"||!integer(p.draftRevision,1)||p.draftRevision!==data.draftRevision||!integer(p.releaseRevision,1)||p.releaseRevision!==data.activeRevision||p.draftRevision<p.releaseRevision||!integer(p.timerActivationVersion,1)||p.timerActivationVersion!==data.timerActivationVersion||!integer(p.commandActivationVersion,1)||p.commandActivationVersion!==data.commandActivationVersion||!integer(p.activeCount,1)||p.activeCount>30||p.activeCount!==data.timerCount||!integer(p.draftCount)||p.draftCount>30||!Array.isArray(p.rows)||p.rows.length>60||!Array.isArray(data.timers)||data.timers.length!==p.activeCount)return null;
    const seen=new Set(),activeIds=new Set(),draftIds=new Map(),observed=new Set(data.timers.map(t=>t?.id));if(observed.size!==p.activeCount||[...observed].some(id=>!compareId(id)))return null;
    const rows=[];for(const row of p.rows){if(!exact(row,["id","state","fields","draftSupported"])||!compareId(row.id)||seen.has(row.id)||!Object.hasOwn(compareStates,row.state)||!Array.isArray(row.fields)||row.fields.length>9||new Set(row.fields).size!==row.fields.length||row.fields.some(f=>!Object.hasOwn(compareFields,f))||(row.state==="modified")!==(row.fields.length>0))return null;
      const disabled=["removed","disabled","disabled-in-draft"].includes(row.state);if(disabled?row.draftSupported!==null:typeof row.draftSupported!=="boolean"||row.state==="unchanged"&&row.draftSupported!==true)return null;
      seen.add(row.id);if(!["added","disabled"].includes(row.state))activeIds.add(row.id);if(row.state!=="removed")draftIds.set(row.id,!disabled);rows.push({id:row.id,state:row.state,fields:[...row.fields],draftSupported:row.draftSupported});}
    if(activeIds.size!==p.activeCount||draftIds.size!==p.draftCount||[...activeIds].some(id=>!observed.has(id)))return null;
    return {rows,activeCount:p.activeCount,draftCount:p.draftCount,draftIds};
  }
  function comparisonContext(){const field=document.getElementById("draft"),dirty=document.getElementById("draft-indicator")?.dataset.dirty;return field&&document.getElementById("save")?.disabled!==true&&typeof field.value==="string"&&field.value.length<=131072&&integer(localRevision,1)&&["true","false"].includes(dirty)?{revision:localRevision,text:field.value,dirty:dirty==="true"}:null;}
  function localTimerIds(text){try{const local=JSON.parse(text);if(!Array.isArray(local.timers)||local.timers.length>30||local.timers.some(t=>!t||!compareId(t.id)||typeof t.enabled!=="boolean")||new Set(local.timers.map(t=>t.id)).size!==local.timers.length)return null;return new Map(local.timers.map(t=>[t.id,t.enabled]));}catch{return null;}}
  function rememberSavedIds(){const c=comparisonContext();if(c&&!c.dirty){const ids=localTimerIds(c.text);knownSavedIds=ids?{revision:c.revision,ids}:null;}else if(c&&knownSavedIds?.revision!==c.revision)knownSavedIds=null;}
  function showComparison(data,context,token){
    if(token!==compareEpoch)return;clearComparison();const projection=reviewComparison(data),now=comparisonContext();
    if(!projection||!context||!now||context.revision!==data.draftRevision||now.revision!==context.revision||now.text!==context.text||now.dirty!==context.dirty||document.hidden||host.hidden)return;
    const ids=localTimerIds(now.text);if(!ids){clearComparison("A helyi piszkozat nem ellenőrizhető. Nincs összevetés.");return;}
    const saved=now.dirty&&knownSavedIds?.revision===now.revision?knownSavedIds.ids:!now.dirty?ids:null;
    if(!saved||saved.size!==projection.draftIds.size||[...saved].some(([id,on])=>projection.draftIds.get(id)!==on)){clearComparison("A mentett piszkozat azonosítói nem igazolhatók. Töltsd újra az állapotot.");return;}
    const added=[...ids.keys()].filter(id=>!projection.draftIds.has(id)).length,removed=[...projection.draftIds.keys()].filter(id=>!ids.has(id)).length,toggled=[...ids].filter(([id,on])=>projection.draftIds.has(id)&&projection.draftIds.get(id)!==on).length;
    if(!now.dirty&&(added||removed||toggled)){clearComparison("A helyi és mentett piszkozat nem egyezik. Töltsd újra az állapotot.");return;}
    compareSample=now;const counts=Object.fromEntries(Object.keys(compareStates).map(key=>[key,projection.rows.filter(r=>r.state===key).length]));
    compareStatus.textContent="Mentett v"+data.draftRevision+" ↔ tárolt v"+data.activeRevision+" · "+projection.draftCount+" mentett / "+projection.activeCount+" tárolt · "+Object.keys(counts).filter(k=>counts[k]).map(k=>compareStates[k]+": "+counts[k]).join(" · ");
    compareLocal.textContent=now.dirty?"Mentetlen helyi piszkozat: "+ids.size+" időzítő, azonosító szerint +"+added+" / −"+removed+" / "+toggled+" engedélyezési változás. A fenti összevetés csak a mentett verzióra vonatkozik; a helyi tartalom nincs fordítóval igazolva.":"A helyi felület a mentett verziót mutatja. A tárolt kiadás nem élő Twitch-küldési bizonyíték.";
    for(const row of projection.rows){const card=make("article","","bot-card");card.dataset.timerCompareState=row.state;card.append(make("strong",row.id),make("p",compareStates[row.state]));if(row.fields.length)card.append(make("p",row.fields.map(f=>compareFields[f]).join(" · "),"note"));if(row.draftSupported===false)card.append(make("p","A mentett időzítő jelenlegi támogatottsága nem igazolt.","note"));compareRows.append(card);}
    if(typeof setTimeout==="function")compareExpiry=setTimeout(()=>clearComparison("Az összevetés lejárt. Kérj új állapotot."),60000);
  }
  function guardComparison(){const expected=compareSample??comparePending;if(!expected)return;const now=comparisonContext();if(!now||now.revision!==expected.revision||now.text!==expected.text||now.dirty!==expected.dirty||compareSample&&stale||revoked||recoveryBusy||recoveryRequired||document.hidden||host.hidden)clearComparison("A helyi nézet vagy a kiadás megváltozott. Kérj új összevetést.");}
  function update(){
    guardComparison();rememberSavedIds();
    const dirty=document.getElementById("draft-indicator")?.dataset.dirty==="true",saving=document.getElementById("save")?.disabled===true;
    const mismatch=current&&localRevision!==current.draftRevision;
    activate.disabled=revoked||busy||recoveryBusy||recoveryRequired||stale||!current||!current.canActivate||!integer(current.commandActivationVersion,1)||dirty||saving||mismatch||localRevision===null;
    pause.disabled=revoked||busy||!current||current.paused!==false||!integer(current.timerActivationVersion,1)||!integer(current.activeRevision,1);
    refresh.disabled=revoked||busy;command.disabled=revoked;emergencyPause.disabled=pause.disabled;emergencyRefresh.disabled=refresh.disabled;emergencyStatus.textContent=status.textContent;
    note.textContent=revoked?"":recoveryBusy||recoveryRequired?"Előbb állítsd helyre a közös bot meglévő csatornakapcsolatát.":dirty?"Mentetlen helyi változtatások vannak. Aktiválás előtt mentsd a piszkozatot.":stale||mismatch?"A kiadás változott. Ellenőrizd újra az időzítőállapotot.":current&&!current.canActivate&&Object.hasOwn(messages,current.eligibilityCode)?messages[current.eligibilityCode]:"";
  }
  function render(data){
    if(!data||!["active","paused","unavailable"].includes(data.status)||typeof data.active!=="boolean"||typeof data.paused!=="boolean"||typeof data.canActivate!=="boolean"||!integer(data.timerActivationVersion)||!integer(data.commandActivationVersion)||!integer(data.draftRevision)||!(data.activeRevision===null||integer(data.activeRevision,1))||!integer(data.timerCount)||typeof data.code!=="string"||typeof data.eligibilityCode!=="string")throw Error("invalid");
    current=Object.freeze(data);stale=false;
    list.replaceChildren();
    const format=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=8640000000000000?new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(v)):"—";
    const results={skipped:"kihagyva",reserved:"foglalt",sending:"küldés alatt",sent:"Twitch visszaigazolta",dropped:"Twitch eldobta",rejected:"elutasítva",rate_limited:"Twitch limit",uncertain:"bizonytalan",cancelled:"megszakítva"};
    if(data.active&&Array.isArray(data.timers)&&data.timers.length<=50)for(const item of data.timers){
      if(!item||typeof item.id!=="string"||! /^[A-Za-z0-9_.:-]{1,64}$/.test(item.id))continue;
      const card=make("div","","bot-card");card.append(make("strong",item.id),make("p","Következő tervezett időpont: "+format(item.nextDueAt)),make("p","Utolsó feldolgozás: "+format(item.lastProcessedAt)),make("p","Utolsó visszaigazolt küldés: "+format(item.lastSuccessAt)),make("p","Eredmény: "+(Object.hasOwn(results,item.lastResult)?results[item.lastResult]:"—")));const activityReasons={"activity-unavailable":"A chataktivitási minta nem elérhető.","insufficient-messages":"Kevés megfigyelt chatüzenet az aktivitási ablakban.","insufficient-contributors":"Kevés külön résztvevő a megfigyelt aktivitási ablakban."};if(Object.hasOwn(activityReasons,item.lastReason))card.append(make("p",activityReasons[item.lastReason],"note"));list.append(card);
    }
    const unknown=data.code==="storage_unavailable"||data.eligibilityCode==="storage_unavailable";
    snapshot.textContent="Mentett kiadás: "+(data.draftRevision||(unknown?"nem igazolt":"nincs"))+" · Parancsmód verzió: "+(data.commandActivationVersion||(unknown?"nem igazolt":"nincs"))+" · Időzítőkiadás: "+(data.activeRevision??(unknown?"nem igazolt":"nincs"))+" · Időzítők: "+(unknown?"nem igazolt":data.timerCount)+" · "+(data.paused?(integer(data.timerActivationVersion,1)?"szünetel":unknown?"helyi állapot nem igazolt":"szünetel"):data.active?"helyileg engedélyezve":"küldés blokkolva");
    status.textContent=data.code==="storage_unavailable"&&data.paused===false&&integer(data.timerActivationVersion,1)&&integer(data.activeRevision,1)
      ?"Az időzítők teljes készültsége nem igazolható. A tárolt helyi kiadás verziója ellenőrizhető; a vészszünet elérhető."
      :unknown&&data.paused===true&&integer(data.timerActivationVersion,1)&&integer(data.activeRevision,1)
      ?"Az időzítők szünetelnek. Az új aktiválás feltételei nem igazolhatók; frissítsd az állapotot."
      :Object.hasOwn(messages,data.code)?messages[data.code]:data.active?messages.active:data.paused?messages.paused:"Az időzítőkiadás jelenleg nem elérhető.";
    update();
  }
  function revoke(){
    if(revoked)return;revoked=true;busy=false;localRevision=null;knownSavedIds=null;current=null;stale=true;epoch++;recoveryBusy=false;recoveryRequired=false;
    clearComparison("A munkaterület jogosultsága nem igazolható.");list.replaceChildren();snapshot.textContent="";status.textContent="A munkaterület jogosultsága nem igazolható. Töltsd újra az oldalt.";update();
  }
  document.addEventListener("chatbot-workspace-invalidated",revoke);
  window.addEventListener("pagehide",revoke);
  async function load(event){
    if(revoked||busy)return;clearComparison("Helyi összevetés lekérése…");const context=event?.currentTarget===refresh?comparisonContext():null;comparePending=context;const comparisonToken=compareEpoch;busy=true;const observed=epoch;status.textContent="Helyi időzítőállapot lekérése…";update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(revoked)return;
      if([401,403].includes(response.status)){document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;}
      if(!response.ok){clearComparison();current=null;list.replaceChildren();snapshot.textContent="";status.textContent=response.status===404?"A közös időzítők éles futtatása még nincs engedélyezve.":messages.storage_unavailable;return;}
      const data=await response.json();if(revoked)return;
      render(data);if(observed!==epoch)invalidateStale();else if(context&&!recoveryBusy&&!recoveryRequired)showComparison(data,context,comparisonToken);else clearComparison();
    }catch{if(!revoked){clearComparison();current=null;list.replaceChildren();snapshot.textContent="";status.textContent=messages.storage_unavailable;}}
    finally{if(!revoked){busy=false;update();}}
  }
  async function post(action){
    if(revoked||busy||!current||(action==="activate"?activate.disabled:pause.disabled))return;
    if(!window.confirm(action==="activate"?"Engedélyezed a mentett időzítők éles küldését a közös bot számára?":"Szünetelteted az aktuális munkaterület közös botjának időzítőit? A parancsok működése nem változik. A már elküldés alatt álló kérés nem vonható vissza."))return;
    clearComparison("Új helyi állapotellenőrzés szükséges.");const body=action==="activate"?{confirm:true,action,expectedDraftRevision:current.draftRevision,expectedCommandActivationVersion:current.commandActivationVersion,expectedTimerActivationVersion:current.timerActivationVersion}:{confirm:true,action,expectedTimerActivationVersion:current.timerActivationVersion};
    busy=true;const observed=epoch;status.textContent="Az állapot biztonságos módosítása…";update();
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if(revoked)return;
      if([401,403].includes(response.status)){document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;}
      const data=await response.json();if(revoked)return;
      if(!response.ok&&["active","activated","paused"].includes(data?.code))throw Error("invalid");
      render(data);if(observed!==epoch)invalidateStale();
    }catch{if(!revoked){current=null;list.replaceChildren();snapshot.textContent="";status.textContent="A művelet eredménye nem igazolt. Ellenőrizd az állapotot, ne ismételd meg automatikusan.";}}
    finally{if(!revoked){busy=false;update();}}
  }
  document.addEventListener("chatbot-status",event=>{if(revoked)return;if(integer(event.detail?.draftRevision)){if(localRevision!==null&&localRevision!==event.detail.draftRevision){epoch++;invalidateStale();}localRevision=event.detail.draftRevision;}update();});
  function invalidateStale(){clearComparison("A kiadás változott. Kérj új összevetést.");stale=true;list.replaceChildren();snapshot.textContent="";status.textContent="A parancskiadás változott. Ellenőrizd újra az időzítők állapotát.";update();}
  document.addEventListener("managed-command-state",event=>{if(revoked)return;if(current&&(current.commandActivationVersion!==event.detail?.activationVersion||!event.detail?.active)||busy&&!current){epoch++;invalidateStale();}});
  document.addEventListener("managed-command-state-changed",()=>{if(revoked)return;epoch++;if(current||busy)invalidateStale();});
  document.addEventListener("managed-registration-state",event=>{
    if(revoked)return;const d=event.detail;
    if(d?.available&&d.code==="recovery_required"){recoveryRequired=true;update();}
    else if(d?.available&&["recovered","reconcile_required","provider_enabled"].includes(d.code)&&d.phase==="verified"){recoveryRequired=false;if(compareSample||comparePending)clearComparison("A csatornakapcsolat állapota megváltozott. Kérj új összevetést.");update();}
    else if((d?.available===false||d?.phase&&d.phase!=="verified")&&(compareSample||comparePending))clearComparison("A csatornakapcsolat nem igazolt. Kérj új összevetést.");
  });
  const invalidateRecovery=()=>{clearComparison("A csatornakapcsolat változott. Kérj új összevetést.");epoch++;stale=true;list.replaceChildren();snapshot.textContent="";status.textContent="A csatornakapcsolat helyreállítási művelete után ellenőrizd újra az időzítők állapotát.";update();};
  document.addEventListener("managed-registration-recovery-started",()=>{if(revoked)return;recoveryBusy=true;recoveryRequired=true;invalidateRecovery();});
  document.addEventListener("managed-registration-recovery-finished",()=>{if(revoked)return;recoveryBusy=false;invalidateRecovery();});
  if(typeof revision!=="undefined"&&typeof loaded!=="undefined"&&loaded&&integer(revision))localRevision=revision;
  const indicator=document.getElementById("draft-indicator");if(indicator)new MutationObserver(update).observe(indicator,{attributes:true,attributeFilter:["data-dirty"]});
  const save=document.getElementById("save");if(save)new MutationObserver(update).observe(save,{attributes:true,attributeFilter:["disabled"]});
  const draftField=document.getElementById("draft");for(const event of ["input","change","chatbot-draft-changed"])draftField?.addEventListener(event,()=>{if(comparePending||compareSample)clearComparison("A helyi piszkozat megváltozott. Kérj új összevetést.");});
  document.addEventListener("visibilitychange",guardComparison);window.addEventListener("hashchange",()=>{if(compareSample||comparePending)clearComparison("A nézet megváltozott. Kérj új összevetést.");});new MutationObserver(guardComparison).observe(host,{attributes:true,attributeFilter:["hidden"]});
  refresh.addEventListener("click",load);activate.addEventListener("click",()=>post("activate"));pause.addEventListener("click",()=>post("pause"));command.addEventListener("click",()=>document.getElementById("bot-overview-tab")?.click());emergencyPause.addEventListener("click",()=>post("pause"));emergencyRefresh.addEventListener("click",load);update();
})();
