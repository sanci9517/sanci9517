(() => {
  "use strict";
  const panel=document.getElementById("managed-operator-panel"),status=document.getElementById("managed-operator-status"),confirm=document.getElementById("managed-operator-confirm"),button=document.getElementById("managed-operator-connect"),row=document.getElementById("managed-operator-confirm-row");
  if(!panel||!status||!confirm||!button||!row)return;
  const endpoint="/api/admin/managed-bot-operator/connect";
  let busy=false,configured=false;
  const update=()=>{button.disabled=busy||configured||!confirm.checked;};
  confirm.addEventListener("change",update);
  async function load(){
    try{
      const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store"});
      if(!response.ok)return;
      const data=await response.json();if(typeof data.configured!=="boolean")return;
      configured=data.configured;const overview=document.getElementById("bot-overview-panel");if(overview)overview.append(panel);panel.hidden=false;row.hidden=configured;button.hidden=configured;
      const outcome=new URL(location.href).searchParams.get("managed_operator");
      status.textContent=configured?"Az első üzemeltetői jogosultság tárolva. A csatornaaktiválás és a rendszeres ellenőrzés külön lépés.":outcome==="failed"?"A hitelesítés nem sikerült. Ellenőrizd a botfiókot; ismételt próbálkozás előtt várd meg a 10 perces kísérlet lejártát.":"Még nincs tárolt központi botjogosultság.";
      if(outcome){const url=new URL(location.href);url.searchParams.delete("managed_operator");history.replaceState(null,"",url);}
      update();
    }catch{/* Not available: keep the operator-only panel hidden. */}
  }
  button.addEventListener("click",async()=>{
    if(busy||configured||!confirm.checked)return;
    busy=true;update();status.textContent="Biztonságos Twitch-hitelesítés előkészítése…";
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:true})});
      const data=await response.json();
      if(response.ok&&data.code==="authorization_required"&&typeof data.authorizeUrl==="string"){
        const authorize=new URL(data.authorizeUrl);
        if(authorize.origin!=="https://id.twitch.tv"||authorize.pathname!=="/oauth2/authorize"||authorize.username||authorize.password)throw Error("invalid");
        location.assign(authorize.href);return;
      }
      status.textContent=data.code==="attempt_pending"?"Már van folyamatban lévő kísérlet. Legfeljebb 10 perc múlva próbáld újra.":data.code==="already_configured"?"Már tárolva van egy jogosultság. Töltsd újra az oldalt.":"Az üzemeltetői hitelesítés jelenleg nem elérhető.";
    }catch{status.textContent="A hitelesítés nem indítható. Próbáld később.";}
    busy=false;update();
  });
  void load();
})();
