/* Explicit, private admin controls; no provider call on page load. */
(() => {
 "use strict";
 const byId=id=>document.getElementById(id);
 let ready=false,overlayReady=false,loadedSettings=false;
 function renderLoyalty(){
  try{const d=JSON.parse(byId("draft").value),l=d.loyalty??{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60};
   byId("loyaltyEnabled").checked=l.enabled===true;byId("loyaltyAward").value=l.award;byId("loyaltyCap").value=l.dailyCap;byId("loyaltyInterval").value=l.minIntervalSeconds;
   byId("viewerRewardEnabled").checked=d.viewerRewards?.enabled===true;byId("viewerRewardEnabled").disabled=!l.enabled;
  }catch{}
 }
 function changeLoyalty(){
  try{const d=JSON.parse(byId("draft").value),enabled=byId("loyaltyEnabled").checked;
   d.loyalty={enabled,award:Number(byId("loyaltyAward").value),dailyCap:Number(byId("loyaltyCap").value),minIntervalSeconds:Number(byId("loyaltyInterval").value)};
   d.viewerRewards={enabled:enabled&&byId("viewerRewardEnabled").checked};
   byId("draft").value=JSON.stringify(d,null,2);byId("draft").dispatchEvent(new Event("change"));byId("draft").dispatchEvent(new Event("chatbot-draft-changed"));
   notice("Pontszabály módosítva a piszkozatban. Mentés és külön aktiválás szükséges.");
  }catch{notice("Érvénytelen JSON – a pontszabály nem módosult.");}
 }
 function showSettings(s){byId("overlaySound").value=s.sound;byId("overlayTts").checked=s.tts;byId("overlayMuted").checked=s.muted;byId("overlayVolume").value=s.volume;byId("overlayDuration").value=s.durationMs/1000;byId("overlayLocale").value=s.locale;loadedSettings=true;byId("overlaySettingsFields").disabled=!overlayReady;}
 async function applySettings(action,body){if(!ready)return;byId("overlaySettingsStatus").textContent="Folyamatban…";try{const data=await api(action,body);showSettings(data.settings);byId("overlaySettingsStatus").textContent="Hangbeállítások rendben.";}catch(e){byId("overlaySettingsStatus").textContent=e.message;}}
 byId("overlaySettingsLoad").onclick=()=>applySettings("overlay-settings",{});
 byId("overlaySettingsSave").onclick=()=>{if(!overlayReady||!loadedSettings||!confirm("Mented az OBS hang- és felolvasásbeállításait? A módosítás az aktív OBS-forrást érinti."))return;applySettings("overlay-settings-save",{confirm:true,settings:{sound:byId("overlaySound").value,tts:byId("overlayTts").checked,muted:byId("overlayMuted").checked,volume:Number(byId("overlayVolume").value),durationMs:Number(byId("overlayDuration").value)*1000,locale:byId("overlayLocale").value}});};
 byId("overlayTestDetails").onclick=()=>{if(!overlayReady||!confirm("Tesztjelzést küldesz az aktív OBS-forrásra? Az engedélyezett hang vagy felolvasás megszólalhat."))return;const text=byId("overlayTestText").value.trim(),amount=byId("overlayTestAmount").value;
  run("overlay-test",{confirm:true,kind:byId("overlayTestKind").value,...(text?{text}:{}),...(amount!==""?{amount:Number(amount)}:{})},()=>notice("Tesztjelzés létrejött; OBS visszajelzése külön ellenőrzendő."));};
 for(const id of ["loyaltyEnabled","loyaltyAward","loyaltyCap","loyaltyInterval","viewerRewardEnabled"])byId(id).addEventListener("change",changeLoyalty);
 byId("draft").addEventListener("change",renderLoyalty);byId("draft").addEventListener("chatbot-draft-changed",renderLoyalty);
 document.addEventListener("chatbot-status",e=>{ready=true;overlayReady=Boolean(e.detail.overlay?.enabled&&e.detail.overlay.expires_at_ms>Date.now());byId("overlaySettingsLoad").disabled=false;byId("overlaySettingsFields").disabled=!overlayReady||!loadedSettings;byId("overlayDetailFields").disabled=!overlayReady;byId("loyaltyPolicyFields").disabled=false;renderLoyalty();});
})();
