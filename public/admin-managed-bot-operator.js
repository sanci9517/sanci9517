(() => {
  "use strict";
  const panel=document.getElementById("managed-operator-panel"),status=document.getElementById("managed-operator-status"),confirm=document.getElementById("managed-operator-confirm"),button=document.getElementById("managed-operator-connect"),row=document.getElementById("managed-operator-confirm-row");
  if(!panel||!status||!confirm||!button||!row)return;
  const endpoint="/api/admin/managed-bot-operator/connect";
  const messages={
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
  async function load(){
    if(busy)return;busy=true;update();
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok){panel.hidden=true;state=null;return;}
      const data=await response.json();if(typeof data.configured!=="boolean"||!Object.hasOwn(messages,data.state)||typeof data.maintenanceEnabled!=="boolean"){panel.hidden=true;state=null;return;}
      state=data.state;const overview=document.getElementById("bot-overview-panel");if(overview)overview.append(panel);panel.hidden=false;
      const outcome=new URL(location.href).searchParams.get("managed_operator");
      status.textContent=messages[state]+(data.maintenanceEnabled?"":" Az ütemezett karbantartás jelenleg nincs engedélyezve.")+(outcome==="failed"?" A legutóbbi hitelesítés sikertelen; ismételt próbálkozás előtt várd meg a 10 perces kísérlet lejártát.":"");
      if(outcome){const url=new URL(location.href);url.searchParams.delete("managed_operator");history.replaceState(null,"",url);}
      clear();
    }catch{panel.hidden=true;state=null;}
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
