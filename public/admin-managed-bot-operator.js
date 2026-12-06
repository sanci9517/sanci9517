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
  let busy=false,state=null;
  const canStart=()=>["missing","uncertain","reauthorization_required"].includes(state);
  const update=()=>{button.disabled=busy||!canStart()||!confirm.checked;refresh.disabled=busy;};
  const refresh=document.createElement("button");refresh.type="button";refresh.textContent="Jogosultság állapotának frissítése";button.parentElement.append(refresh);
  const clear=()=>{confirm.checked=false;row.hidden=!canStart();button.hidden=!canStart();button.textContent=state==="missing"?"Üzemeltetői összekapcsolás":"Botfiók újrahitelesítése";update();};
  confirm.addEventListener("change",update);
  const resetSetup=()=>{setup.hidden=true;botId.textContent="";redirect.value="";copyStatus.textContent="";};
  const hide=()=>{panel.hidden=true;state=null;resetSetup();clear();};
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
      state=data.state;const overview=document.getElementById("bot-overview-panel");if(overview)overview.append(panel);panel.hidden=false;
      const outcome=new URL(location.href).searchParams.get("managed_operator");
      status.textContent=messages[state]+(state==="setup_staged"||data.maintenanceEnabled?"":" Az ütemezett karbantartás jelenleg nincs engedélyezve.")+(outcome==="failed"?" A legutóbbi hitelesítés sikertelen; ismételt próbálkozás előtt várd meg a 10 perces kísérlet lejártát.":"");
      if(outcome){const url=new URL(location.href);url.searchParams.delete("managed_operator");history.replaceState(null,"",url);}
      clear();
    }catch{hide();}
    finally{busy=false;update();}
  }
  refresh.addEventListener("click",load);
  button.addEventListener("click",async()=>{
    if(busy||!canStart()||!confirm.checked)return;
    const recovery=state!=="missing";busy=true;update();status.textContent="Biztonságos Twitch-hitelesítés előkészítése…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(recovery?{confirm:true,mode:"reauthorize"}:{confirm:true})});
      const data=await response.json();
      if(response.ok&&data.code==="authorization_required"&&typeof data.authorizeUrl==="string"){
        const authorize=new URL(data.authorizeUrl);
        if(authorize.origin!=="https://id.twitch.tv"||authorize.pathname!=="/oauth2/authorize"||authorize.username||authorize.password)throw Error("invalid");
        location.assign(authorize.href);return;
      }
      status.textContent=data.code==="attempt_pending"?"Már van folyamatban lévő kísérlet. Legfeljebb 10 perc múlva próbáld újra.":data.code==="already_configured"||data.code==="recovery_not_allowed"?"Az állapot megváltozott. Frissítsd a jogosultság állapotát.":"Az üzemeltetői hitelesítés jelenleg nem elérhető.";
    }catch{status.textContent="A hitelesítés nem indítható. Próbáld később.";}
    busy=false;confirm.checked=false;update();
  });
  void load();
})();
