(() => {
  "use strict";
  const panel=document.getElementById("managed-operator-panel"),status=document.getElementById("managed-operator-status"),confirm=document.getElementById("managed-operator-confirm"),button=document.getElementById("managed-operator-connect"),row=document.getElementById("managed-operator-confirm-row");
  const setup=document.getElementById("managed-operator-setup"),botId=document.getElementById("managed-operator-bot-id"),redirect=document.getElementById("managed-operator-redirect"),copy=document.getElementById("managed-operator-copy"),copyStatus=document.getElementById("managed-operator-copy-status");
  if(!panel||!status||!confirm||!button||!row||!setup||!botId||!redirect||!copy||!copyStatus)return;
  const endpoint="/api/admin/managed-bot-operator/connect";
  const messages={
    setup_staged:"A központi bot szerveroldali beállításai előkészítve. A Twitch visszahívási cím és a szolgáltatói engedély még nincs igazolva ezen a felületen. Az OAuth kapu zárva, a botfiók hitelesítése és az éles futtatás nem indítható.",
    missing:"Még nincs tárolt központi botjogosultság.",
    ready:"A központi bot üzemeltetői jogosultsága tárolva és határidőn belül ellenőrizve. Ez nem igazolja a csatornaaktiválást.",
    validation_due:"A tárolt jogosultság ellenőrzése esedékes vagy lejárt. A bot nem kaphat új aktiválási igazolást.",
    uncertain:"Az előző megújítás eredménye bizonytalan. A régi token nem kerül újra felhasználásra. A botfiók újrahitelesíthető.",
    reauthorization_required:"Új Twitch-engedély szükséges. A platform számára fenntartott botfiókkal jelentkezz be újra.",
    refreshing:"A megújítás folyamatban van, vagy a legutóbbi kísérlet nem zárult le. Nem indítható párhuzamos újrahitelesítés. Tartós állapot esetén üzemeltetői ellenőrzés szükséges.",
    configuration_mismatch:"A tárolt jogosultság nem egyezik az üzemeltetői konfigurációval. Manuális ellenőrzés szükséges."
  };
  const requiredScopes=["user:read:moderated_channels","moderator:manage:warnings","moderator:manage:chat_messages","moderator:manage:banned_users"];
  const profile=document.createElement("section");profile.id="managed-operator-grant-profile";profile.className="bot-card";profile.hidden=true;
  const add=(tag,text,id)=>{const el=document.createElement(tag);el.textContent=text;if(id)el.id=id;return el;};
  const profileTitle=add("h3","Központi bot · engedélyprofil"),profileStatus=add("p","","managed-operator-profile-status");profileStatus.setAttribute("role","status");
  const description=add("p","A moderációs engedélyprofil külön, négy OAuth-scope-ot kér. Az engedély megadása nem kapcsol be éles moderációt, automatikus tiltást vagy más műveletet. A váltás után új, aláírt csatornakapcsolati helyreállítás és külön parancs-/időzítőaktiválás szükséges. A chatprofilra visszaváltás nem garantálja a korábbi Twitch-engedély visszavonását: a túl széles visszaadott token elutasításakor a Twitch-kapcsolatok kézi ellenőrzése lehet szükséges.");
  const scopes=add("ul","");for(const scope of requiredScopes)scopes.append(add("li",scope));
  const profileConfirmLabel=add("label","");profileConfirmLabel.className="bot-check";const profileConfirm=add("input","","managed-operator-profile-confirm");profileConfirm.type="checkbox";profileConfirmLabel.append(profileConfirm,document.createTextNode("Engedélyprofil-váltás: tudom, hogy a meglévő központi botkapcsolat újraigazolása szükséges."));
  const enable=add("button","Moderációs scope-ok engedélyezése","managed-operator-enable-moderation"),disable=add("button","Visszaváltás csak chatengedélyre","managed-operator-disable-moderation");enable.type=disable.type="button";
  const actions=add("div","");actions.className="bot-actions";actions.append(enable,disable);
  profile.append(profileTitle,profileStatus,description,scopes,profileConfirmLabel,actions);panel.append(profile);
  const quarantineRow=add("label", "", "managed-refresh-quarantine-row");quarantineRow.className="bot-check";quarantineRow.hidden=true;
  const quarantineConfirm=add("input","","managed-refresh-quarantine-confirm");quarantineConfirm.type="checkbox";
  quarantineRow.append(quarantineConfirm,document.createTextNode("Lezárom a megszakadt megújítást. A régi tokenek nem használhatók újra; ezután a botfiók új Twitch-hitelesítése szükséges."));
  const quarantineButton=add("button","Megszakadt megújítás lezárása","managed-refresh-quarantine");quarantineButton.type="button";quarantineButton.hidden=true;
  status.after(quarantineRow,quarantineButton);
  let busy=false,state=null,canEnable=false,canDisable=false,quarantineProof=null;
  const canStart=()=>["missing","uncertain","reauthorization_required"].includes(state);
  const update=()=>{quarantineRow.hidden=quarantineButton.hidden=!quarantineProof;quarantineConfirm.disabled=busy||!quarantineProof;quarantineButton.disabled=busy||!quarantineProof||!quarantineConfirm.checked;button.disabled=busy||!canStart()||!confirm.checked;refresh.disabled=busy;enable.disabled=busy||!canEnable||!profileConfirm.checked;disable.disabled=busy||!canDisable||!profileConfirm.checked;profileConfirm.disabled=busy||(!canEnable&&!canDisable);enable.hidden=!canEnable;disable.hidden=!canDisable;profileConfirmLabel.hidden=!canEnable&&!canDisable;};
  const refresh=document.createElement("button");refresh.type="button";refresh.textContent="Jogosultság állapotának frissítése";button.parentElement.append(refresh);
  const clear=()=>{confirm.checked=false;row.hidden=!canStart();button.hidden=!canStart();button.textContent=state==="missing"?"Üzemeltetői összekapcsolás":"Botfiók újrahitelesítése";update();};
  confirm.addEventListener("change",update);profileConfirm.addEventListener("change",()=>{confirm.checked=false;update();});confirm.addEventListener("change",()=>{profileConfirm.checked=false;update();});
  const resetSetup=()=>{setup.hidden=true;botId.textContent="";redirect.value="";copyStatus.textContent="";};
  const resetProfile=()=>{canEnable=canDisable=false;profile.hidden=true;profileConfirm.checked=false;profileStatus.textContent="";};
  const hide=()=>{panel.hidden=true;state=null;quarantineProof=null;quarantineConfirm.checked=false;resetSetup();resetProfile();clear();};
  function renderProfile(data){
    resetProfile();
    if(data.state==="setup_staged")return;
    if(![null,"chat","moderation"].includes(data.grantProfile)||typeof data.moderationGrantReady!=="boolean"||typeof data.canEnableModeration!=="boolean"||typeof data.canDisableModeration!=="boolean"||!Array.isArray(data.moderationRequiredScopes)||data.moderationRequiredScopes.length!==requiredScopes.length||!requiredScopes.every(s=>data.moderationRequiredScopes.includes(s)))return;
    profile.hidden=false;
    const label=data.grantProfile==="chat"?"Csak chat":data.grantProfile==="moderation"?"Chat és moderáció":"Még nincs tárolt profil";
    const readyText=data.moderationGrantReady&&data.grantProfile==="moderation"?"A tárolt, frissen ellenőrzött hét-scope-os profil elérhető; ez nem éles moderáció.":"A teljes moderációs profil nincs frissen igazolva.";
    profileStatus.textContent="Tárolt engedélyprofil: "+label+". "+readyText;
    canEnable=data.canEnableModeration===true&&data.grantProfile!=="moderation"&&state!=="refreshing";canDisable=data.canDisableModeration===true&&data.grantProfile==="moderation"&&state!=="refreshing";
  }
  const stage=(data)=>{
    if(data.state!=="setup_staged"||data.oauthEnabled!==false||typeof data.botUserId!=="string"||!/^\d{1,32}$/.test(data.botUserId)||typeof data.redirectUri!=="string"||data.redirectUri.length>2048)return false;
    try{const u=new URL(data.redirectUri);if(u.origin!==location.origin||u.protocol!=="https:"||u.href!==u.origin+"/api/integrations/twitch/managed-bot/operator/callback")return false;}catch{return false;}
    botId.textContent=data.botUserId;redirect.value=data.redirectUri;setup.hidden=false;return true;
  };
  copy.addEventListener("click",async()=>{
    if(state!=="setup_staged"||setup.hidden||!redirect.value)return;
    try{await navigator.clipboard.writeText(redirect.value);copyStatus.textContent="A visszahívási cím a vágólapra került.";}
    catch{redirect.focus();redirect.select();copyStatus.textContent="A cím kijelölve. Másold ki a böngésző szokásos másolás parancsával.";}
  });
  async function load(){
    if(busy)return;busy=true;update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok){hide();return;}
      const data=await response.json();resetSetup();
      if(data?.state==="setup_staged"){if(!stage(data)){hide();return;}}
      else if(typeof data?.configured!=="boolean"||!Object.hasOwn(messages,data.state)||typeof data.maintenanceEnabled!=="boolean"){hide();return;}
      state=data.state;quarantineProof=state==="refreshing"&&typeof data.refreshQuarantineProof==="string"&&/^[A-Za-z0-9_-]{43}$/.test(data.refreshQuarantineProof)?data.refreshQuarantineProof:null;
      quarantineConfirm.checked=false;renderProfile(data);const overview=document.getElementById("bot-overview-panel");if(overview)overview.append(panel);panel.hidden=false;
      const outcome=new URL(location.href).searchParams.get("managed_operator");
      status.textContent=messages[state]+(state==="setup_staged"||data.maintenanceEnabled?"":" Az ütemezett karbantartás jelenleg nincs engedélyezve.")+(outcome==="failed"?" A legutóbbi hitelesítés sikertelen; ismételt próbálkozás előtt várd meg a 10 perces kísérlet lejártát.":"");
      if(quarantineProof)status.textContent+=" A lejárt kapcsolati kísérlet biztonságosan lezárható; az eredményét nem ismételjük meg.";
      if(outcome){const url=new URL(location.href);url.searchParams.delete("managed_operator");history.replaceState(null,"",url);}
      clear();
    }catch{hide();}
    finally{busy=false;update();}
  }
  refresh.addEventListener("click",load);
  quarantineConfirm.addEventListener("change",update);
  quarantineButton.addEventListener("click",async()=>{
    if(busy||!quarantineProof||!quarantineConfirm.checked)return;
    busy=true;update();status.textContent="A megszakadt megújítás biztonságos lezárása…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true,mode:"quarantine_refresh",proof:quarantineProof})});
      const data=await response.json();
      if(response.ok&&data.code==="quarantined"){busy=false;await load();return;}
      status.textContent="A lezárás állapota nem igazolt. Frissítsd a jogosultság állapotát újabb próbálkozás előtt.";
    }catch{status.textContent="A lezárás eredménye bizonytalan. Frissítsd a jogosultság állapotát.";}
    busy=false;quarantineProof=null;quarantineConfirm.checked=false;update();
  });
  async function beginAuthorization(mode){
    busy=true;update();status.textContent="Biztonságos Twitch-hitelesítés előkészítése…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(mode?{confirm:true,mode}:{confirm:true})});
      const data=await response.json();
      if(response.ok&&data.code==="authorization_required"&&typeof data.authorizeUrl==="string"){
        const authorize=new URL(data.authorizeUrl);
        if(authorize.origin!=="https://id.twitch.tv"||authorize.pathname!=="/oauth2/authorize"||authorize.username||authorize.password)throw Error("invalid");
        location.assign(authorize.href);return;
      }
      status.textContent=data.code==="attempt_pending"?"Már van folyamatban lévő kísérlet. Legfeljebb 10 perc múlva próbáld újra.":data.code==="already_configured"||data.code==="recovery_not_allowed"||data.code==="profile_change_not_allowed"?"Az állapot megváltozott. Frissítsd a jogosultság állapotát.":"Az üzemeltetői hitelesítés jelenleg nem elérhető.";
    }catch{status.textContent="A hitelesítés nem indítható. Próbáld később.";}
    busy=false;confirm.checked=false;profileConfirm.checked=false;
    if(mode==="enable_moderation"||mode==="disable_moderation"){canEnable=canDisable=false;profileStatus.textContent="A profilváltás kimenetele nem igazolt. Az új kísérlet előtt frissítsd a tárolt jogosultság állapotát.";}
    update();
  }
  button.addEventListener("click",()=>{if(busy||!canStart()||!confirm.checked)return;void beginAuthorization(state==="missing"?null:"reauthorize");});
  enable.addEventListener("click",()=>{if(busy||!canEnable||!profileConfirm.checked)return;void beginAuthorization("enable_moderation");});
  disable.addEventListener("click",()=>{if(busy||!canDisable||!profileConfirm.checked)return;void beginAuthorization("disable_moderation");});
  void load();
})();
