/* Explicit, private admin controls; no provider call on page load. */
(() => {
 "use strict";
 const byId=id=>document.getElementById(id);
 let ready=false,overlayReady=false,loadedSettings=false,suspended=false;
 const defaultPolicy={enabled:false,award:1,dailyCap:50,minIntervalSeconds:60};
 const statusText=text=>{byId("loyaltyPolicyStatus").textContent=text;};
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 function validPolicy(l){return l&&typeof l.enabled==="boolean"&&int(l.award,1,100)&&int(l.dailyCap,l.award,1000)&&int(l.minIntervalSeconds,30,86400);}
 const draft=()=>{const d=JSON.parse(byId("draft").value);if(!d||!Array.isArray(d.commands))throw Error("Érvénytelen piszkozat.");return d;};
 const reserved=new Set(["pont","jutalmak","bevalt","bevált"]);
 const managedIds=new Set(["builtin-viewer-reward-pont","builtin-viewer-reward-catalog","builtin-viewer-reward-redeem"]);
 const managedMode=()=>privateState?.privateModeBlocked===true||!!privateState?.managedViewerRewards&&privateState?.connectionAvailable===false;
 function rewardCollision(d){
  if(d.prefix!=="!")return managedMode()?d.commands.filter(c=>managedIds.has(c?.id)):[];
  const normalize=v=>typeof v==="string"?v.trim().replace(/^!/,"").toLowerCase().split(/ +/u,1)[0]:"";
  return d.commands.filter(c=>managedMode()&&managedIds.has(c?.id)||[c?.trigger,...(Array.isArray(c?.aliases)?c.aliases:[])].some(v=>reserved.has(normalize(v))));
 }
 const presetPolicies=[["steady","Visszafogott · 1 pont / 2 perc",1,30,120],["community","Közösségi · 2 pont / perc",2,100,60],["occasional","Ritkább · 5 pont / 5 perc",5,100,300]];
 let pendingPreset=null,managedState=null,privateState=null;
 const make=(tag,txt="",cls="")=>{const el=document.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el;};
 function invalidatePreset(){if(!pendingPreset)return;pendingPreset=null;byId("loyaltyPresetApply").disabled=true;byId("loyaltyPresetResult").textContent="A piszkozat vagy a választás megváltozott; kérj új előnézetet.";}
 function capability(d){
  const box=byId("loyaltyCapability");box.replaceChildren();
  const isDirty=byId("draft-indicator")?.dataset.dirty==="true",rev=privateState?.draftRevision;
  const localRows=[["Saját bot",privateState?.bot?.status==="connected"?"Kapcsolt botfiók; az aktív kiadást és a chatkapcsolatot külön ellenőrizd.":"Külön botfiókhoz, igazolt chat-eseményhez és aktív kiadáshoz kötött."]];
  const m=managedState,issue=Array.isArray(m?.issues)?m.issues.flatMap(x=>x.reasons??[]):[];
  let msg="A mentett kiadást a közös bot kiadási ellenőrzése vizsgálja; kérj friss állapotot az áttekintésen.";
  if(m?.available&&!isDirty&&m.draftRevision===rev){
   if(issue.includes("loyalty_not_ready")||issue.includes("loyalty_enabled"))msg="A mentett pontszerzési szabály központi bothoz még nem használható: a szolgáltatási kapu zárva.";
   else if(issue.includes("viewer_rewards_enabled"))msg="A mentett nézői jutalomparancs nem aktiválható: ellenőrizd a sémakaput és a lefoglalt parancsazonosítókat.";
   else if(m.eligibilityCode==="ready"||m.eligibilityCode==="already_active")msg="A teljes mentett kiadást a szerver helyileg támogatottnak jelölte. Az aktiválás és a valódi Twitch-esemény külön feltétel.";
   else if(m.eligibilityCode==="unsupported_draft")msg="A teljes mentett kiadás más vagy további beállítása nem támogatott. Nézd meg a kiadási ellenőrzést.";
  }else if(isDirty)msg="Mentetlen helyi piszkozat: nincs hozzá igazolt központi kompatibilitási állapot.";
  localRows.push(["Közös bot",msg]);
  for(const [title,detail] of localRows){const row=make("div","","bot-card");row.append(make("strong",title),make("p",detail,"note"));box.append(row);}
  box.append(make("p","Közös bot: a pontszerzés és a {{points.balance}} (a hitelesített küldő saját elkölthető egyenlege) külön szolgáltatási kapuhoz és aktív kiadáshoz kötött. A közös botnál site-onként UTC-naponta legfeljebb 500 pontszerzési kísérlet nyugtázható (az elutasítottak is számíthatnak); ez nem garantált díjazás. Általános költséges parancs közös botnál külön szerveroldali kapu hiányában nem támogatott. Az igazolt küldés levonást, igazolt sikertelen küldés feloldást, bizonytalan eredmény kézi vizsgálatot jelent. A rögzített !pont / !jutalmak / !bevált / !bevalt külön engedélyezett nézői funkció; az igényeket a kezelő kézzel teljesíti vagy visszatéríti. A válasz nyilvános lehet.","note"));
  const p=privateState?.managedViewerRewards,a=p?.storedActivation,flag=v=>v===true?"engedélyezve":"letiltva";
  if(p){
   const row=make("div","","bot-card");row.append(make("strong","Közös bot · nézői jutalomparancsok"),
    make("p",p.ready===true?"A szerver jutalmi sémája és futtatási kapuja kész; nem élő Twitch-állapotjelentés.":"A szerver jutalmi funkciója még nem elérhető.","note"),
    make("p","Helyi piszkozat: "+flag(d.viewerRewards?.enabled===true)+"."),
    make("p",int(rev,1,2147483647)?"Mentett "+rev+". piszkozat: "+flag(privateState.draft?.viewerRewards?.enabled===true)+".":"Még nincs mentett piszkozat."),
    make("p",p.releaseKnown===true&&a===null?"Nincs tárolt közös bot-kiadás.":p.releaseKnown===true&&a&&int(a.activationVersion,1,2147483647)&&int(a.draftRevision,1,2147483647)&&typeof a.enabled==="boolean"&&typeof a.paused==="boolean"?"Tárolt "+a.activationVersion+". kiadás, "+a.draftRevision+". piszkozat · "+flag(a.enabled)+(a.paused?" · szüneteltetve.":"."):"A tárolt kiadás nem ellenőrizhető; töltsd újra az állapotot."))
   ;box.append(row);
  }
  const cost=privateState?.managedCostCommands,ca=cost?.storedActivation;
  if(cost){
   const count=x=>Array.isArray(x?.commands)?x.commands.filter(c=>c.enabled&&c.pointsCost>0).length:0,row=make("div","","bot-card");
   row.append(make("strong","Közös bot · virtuális pontköltség"),make("p",cost.ready===true?"A szerver kapuja kész; külön mentés és aktiválás szükséges.":"A költséges közös bot-parancsok futtatási kapuja zárva.","note"),make("p","Helyi: "+count(d)+" · mentett "+(rev??0)+". piszkozat: "+count(privateState.draft)),make("p",cost.releaseKnown===true&&ca===null?"Nincs tárolt kiadás.":cost.releaseKnown===true&&ca&&int(ca.activationVersion,1,2147483647)&&int(ca.draftRevision,1,2147483647)&&typeof ca.enabled==="boolean"&&typeof ca.paused==="boolean"?"Tárolt "+ca.activationVersion+". kiadás / "+ca.draftRevision+". piszkozat · "+(ca.enabled?"pontköltséget tartalmaz":"pontköltség nélkül")+(ca.paused?" · szünetel":""):"A tárolt kiadás nem ellenőrizhető."));
   box.append(row);
  }
  const collision=rewardCollision(d);if(d.viewerRewards?.enabled===true&&collision.length)box.append(make("p","Ütköző, rögzített !pont / !jutalmak / !bevalt / !bevált parancs, alias vagy belső azonosító. A nézői parancs nem menthető így.","warn"));
 }
 function renderSample(){
  const output=byId("loyaltySampleResult");if(!output)return;
  try{
   const d=draft(),p=d.loyalty??defaultPolicy;if(!validPolicy(p))throw Error("A pontszabály érvénytelen.");
   const earned=byId("loyaltySampleEarned"),elapsed=byId("loyaltySampleElapsed"),balance=byId("loyaltySampleBalance"),kind=byId("loyaltySampleKind").value;
   if([earned,elapsed,balance].some(x=>!x.value||!x.validity.valid)||!int(Number(earned.value),0,1000)||!int(Number(elapsed.value),0,86400)||!int(Number(balance.value),0,1000000))throw Error("Érvénytelen mintaérték.");
   const day=Number(earned.value),gap=Number(elapsed.value),current=Number(balance.value),reasons=[];
   if(!p.enabled)reasons.push("Pontszerzés kikapcsolva.");
   if(kind==="unverified")reasons.push("Nem hitelesített chat.");
   else if(kind==="bot")reasons.push("Bot / automatizáció: nincs pont.");
   else if(kind==="external")reasons.push("Másik csatornából származó megosztott chat.");
   else if(kind==="duplicate")reasons.push("Ismételt esemény: nincs második díjazás.");
   if(day+p.award>p.dailyCap)reasons.push("A teljes díj meghaladná az UTC-napi egyéni plafont; részpont nem jár.");
   if(gap<p.minIntervalSeconds)reasons.push("Még "+(p.minIntervalSeconds-gap)+" mp egyéni várakozási idő.");
   if(current+p.award>1000000)reasons.push("Az egyenlegkorlát túllépése.");
   output.textContent=reasons.length?"A minta nem jogosult új pontra. "+reasons.join(" "):"A helyi minta feltételei alapján +"+p.award+" SANCI virtuális pont (feltételes), új napi összeg: "+(day+p.award)+", mintaegyenleg: "+(current+p.award)+".";
  }catch(e){output.textContent=e.message;}
 }
 function renderLoyalty(){
  try{const d=draft(),l=d.loyalty??defaultPolicy;
   if(!validPolicy(l))throw Error("A haladó JSON pontszabálya érvénytelen; javítsd a szerkesztőben.");
   byId("loyaltyPolicyFields").disabled=!ready;
   byId("loyaltyEnabled").checked=l.enabled===true;byId("loyaltyAward").value=l.award;byId("loyaltyCap").value=l.dailyCap;byId("loyaltyInterval").value=l.minIntervalSeconds;
   byId("viewerRewardEnabled").checked=d.viewerRewards?.enabled===true;byId("viewerRewardEnabled").disabled=!l.enabled||managedMode()&&d.viewerRewards?.enabled!==true&&privateState?.managedViewerRewards?.ready!==true;
   capability(d);renderSample();
  }catch(e){byId("loyaltyPolicyFields").disabled=true;byId("loyaltyCapability").replaceChildren();statusText(e.message);}
 }
 function readControls(){
  const award=byId("loyaltyAward"),cap=byId("loyaltyCap"),interval=byId("loyaltyInterval");
  const l={enabled:byId("loyaltyEnabled").checked,award:Number(award.value),dailyCap:Number(cap.value),minIntervalSeconds:Number(interval.value)};
  if([award,cap,interval].some(x=>!x.value||!x.validity.valid)||!validPolicy(l))throw Error("Egész pontérték 1–100, napi plafon 1–1000 (legalább a díj), időköz 30–86400 mp szükséges. A piszkozat változatlan.");
  return l;
 }
 function changeLoyalty(){
  if(!ready||byId("save").disabled){renderLoyalty();return;}
  try{const d=draft(),l=readControls(),rewards=l.enabled&&byId("viewerRewardEnabled").checked;
   if(rewards&&d.viewerRewards?.enabled!==true&&managedMode()&&privateState?.managedViewerRewards?.ready!==true)throw Error("A közös bot nézői jutalmi funkciója még nem elérhető.");
   if(rewards&&rewardCollision(d).length)throw Error("Ütközés: a !pont, !jutalmak, !bevalt és !bevált rögzített parancsok nem írhatók felül. A piszkozat változatlan.");
   if(managedMode()&&rewards!==(d.viewerRewards?.enabled===true)&&!confirm(rewards?"Engedélyezed a nézői jutalomparancsokat a helyi piszkozatban? Későbbi aktiválás után valódi virtuális pontigények keletkezhetnek.":"Letiltod a nézői jutalomparancsokat a helyi piszkozatban? A tárolt kiadás változatlan.")){renderLoyalty();return;}
   d.loyalty=l;d.viewerRewards={enabled:rewards};
   setDraft(d);statusText("A pontszabály módosítva a piszkozatban.");notice("Pontszabály módosítva a piszkozatban. Mentés és külön aktiválás szükséges.");
  }catch(e){renderLoyalty();statusText(e.message);notice(e.message);}
 }
 const fieldset=byId("loyaltyPolicyFields");
 const status=make("p","","note");status.id="loyaltyPolicyStatus";status.setAttribute("role","status");
 const mode=make("div","","bot-cards");mode.id="loyaltyCapability";
 const presets=make("section","","loyalty-guide");presets.append(make("h3","Pontszabály-sablonok"),make("p","Előnézet után csak a három számszerű szabályt módosítjuk. A pontszerzés és a nézői parancsok kapcsolója változatlan. Az aktív kiadás nem módosul.","note"));
 const choice=make("select");choice.id="loyaltyPresetChoice";for(const [id,title] of presetPolicies){const o=make("option",title);o.value=id;choice.append(o);}const label=make("label","Pontszabály-sablon");label.htmlFor=choice.id;presets.append(label,choice);
 const preview=make("button","Sablon előnézete"),apply=make("button","Sablon alkalmazása a piszkozatban"),result=make("p","","note");preview.type=apply.type="button";preview.id="loyaltyPresetPreview";apply.id="loyaltyPresetApply";result.id="loyaltyPresetResult";result.setAttribute("role","status");apply.disabled=true;
 const actions=make("div","","bot-actions");actions.append(preview,apply);presets.append(actions,result);
 choice.onchange=invalidatePreset;
 preview.onclick=()=>{invalidatePreset();try{if(!ready||byId("save").disabled)return;const d=draft(),p=presetPolicies.find(x=>x[0]===choice.value),old=d.loyalty??defaultPolicy;if(!p||!validPolicy(old))throw Error("Érvénytelen pontszabály.");const next={...old,award:p[2],dailyCap:p[3],minIntervalSeconds:p[4]};result.textContent="Díj: "+old.award+" → "+next.award+" · Napi plafon: "+old.dailyCap+" → "+next.dailyCap+" · Időköz: "+old.minIntervalSeconds+" → "+next.minIntervalSeconds+" mp. A kapcsolók változatlanok.";pendingPreset={snapshot:byId("draft").value,preset:p[0],next};apply.disabled=false;}catch(e){result.textContent=e.message;}};
 apply.onclick=()=>{try{if(!ready||byId("save").disabled||!pendingPreset)return;if(pendingPreset.snapshot!==byId("draft").value||pendingPreset.preset!==choice.value){invalidatePreset();return;}const d=draft();d.loyalty=pendingPreset.next;pendingPreset=null;apply.disabled=true;setDraft(d);result.textContent="Sablon alkalmazva a piszkozatban, még nincs mentve.";statusText("A pontszabály módosítva a piszkozatban.");}catch(e){invalidatePreset();result.textContent=e.message;}};
 const simulation=make("section","","loyalty-guide");simulation.append(make("h3","Pontszerzési példa · helyi próba"),make("p","Egyetlen új, hitelesített helyi chatüzenet szemléltetése. Nem pontos Twitch- vagy adatbázis-ellenőrzés; az aktív kiadást, a teljes site-keretet, a frissességet és a deduplikációt csak a szerver dönti el. Nem küld üzenetet és nem ad pontot.","note"));
 const sampleFields=make("div","","bot-fields");
 const sample=make("select");sample.id="loyaltySampleKind";for(const [v,t] of [["local","Új helyi nézői chat"],["unverified","Nem hitelesített chat"],["bot","Bot / automatizáció"],["external","Megosztott chat más csatornából"],["duplicate","Ismételt esemény"]]){const o=make("option",t);o.value=v;sample.append(o);}const sampleLabel=make("label","Minta eseménye");sampleLabel.append(sample);sampleFields.append(sampleLabel);sample.onchange=renderSample;
 for(const [id,title,max,value] of [["loyaltySampleEarned","Ma szerzett pont (UTC)",1000,0],["loyaltySampleElapsed","Utolsó díj óta eltelt mp",86400,86400],["loyaltySampleBalance","Minta virtuális egyenlege",1000000,0]]){const l=make("label",title),input=make("input");input.id=id;input.type="number";input.min="0";input.max=String(max);input.step="1";input.value=String(value);input.oninput=renderSample;l.append(input);sampleFields.append(l);}
 const output=make("p","","loyalty-sample-result");output.id="loyaltySampleResult";output.setAttribute("role","status");simulation.append(sampleFields,output);
 fieldset.append(status,mode,presets,simulation);
 function showSettings(s){byId("overlaySound").value=s.sound;byId("overlayTts").checked=s.tts;byId("overlayMuted").checked=s.muted;byId("overlayVolume").value=s.volume;byId("overlayDuration").value=s.durationMs/1000;byId("overlayLocale").value=s.locale;loadedSettings=true;byId("overlaySettingsFields").disabled=!overlayReady;}
 async function applySettings(action,body){if(!ready)return;byId("overlaySettingsStatus").textContent="Folyamatban…";try{const data=await api(action,body);showSettings(data.settings);byId("overlaySettingsStatus").textContent="Hangbeállítások rendben.";}catch(e){byId("overlaySettingsStatus").textContent=e.message;}}
 byId("overlaySettingsLoad").onclick=()=>applySettings("overlay-settings",{});
 byId("overlaySettingsSave").onclick=()=>{if(!overlayReady||!loadedSettings||!confirm("Mented az OBS hang- és felolvasásbeállításait? A módosítás az aktív OBS-forrást érinti."))return;applySettings("overlay-settings-save",{confirm:true,settings:{sound:byId("overlaySound").value,tts:byId("overlayTts").checked,muted:byId("overlayMuted").checked,volume:Number(byId("overlayVolume").value),durationMs:Number(byId("overlayDuration").value)*1000,locale:byId("overlayLocale").value}});};
 byId("overlayTestDetails").onclick=()=>{if(!overlayReady||!confirm("Tesztjelzést küldesz az aktív OBS-forrásra? Az engedélyezett hang vagy felolvasás megszólalhat."))return;const text=byId("overlayTestText").value.trim(),amount=byId("overlayTestAmount").value;
  run("overlay-test",{confirm:true,kind:byId("overlayTestKind").value,...(text?{text}:{}),...(amount!==""?{amount:Number(amount)}:{})},()=>notice("Tesztjelzés létrejött; OBS visszajelzése külön ellenőrzendő."));};
 for(const id of ["loyaltyEnabled","loyaltyAward","loyaltyCap","loyaltyInterval","viewerRewardEnabled"])byId(id).addEventListener("change",changeLoyalty);
 byId("draft").addEventListener("change",()=>{invalidatePreset();renderLoyalty();});byId("draft").addEventListener("chatbot-draft-changed",()=>{invalidatePreset();renderLoyalty();});byId("draft").addEventListener("input",()=>{invalidatePreset();try{capability(draft());}catch{};});
 const clearRelease=()=>{if(privateState?.managedViewerRewards)privateState.managedViewerRewards={...privateState.managedViewerRewards,releaseKnown:false,storedActivation:null};if(privateState?.managedCostCommands)privateState.managedCostCommands={...privateState.managedCostCommands,releaseKnown:false,storedActivation:null};};
 document.addEventListener("managed-command-state-changed",()=>{clearRelease();if(ready)renderLoyalty();});
 document.addEventListener("managed-command-state",e=>{managedState=e.detail;const a=privateState?.managedViewerRewards?.storedActivation??privateState?.managedCostCommands?.storedActivation;if(a&&(a.activationVersion!==managedState?.activationVersion||a.draftRevision!==managedState?.activeRevision||a.paused!==managedState?.paused))clearRelease();if(ready)try{capability(draft());}catch{}});
 const revoke=()=>{ready=false;privateState=null;managedState=null;overlayReady=false;loadedSettings=false;byId("loyaltyPolicyFields").disabled=true;byId("viewerRewardEnabled").checked=false;byId("viewerRewardEnabled").disabled=true;byId("loyaltyCapability").replaceChildren();};
 document.addEventListener("chatbot-workspace-invalidated",revoke);
 window.addEventListener("pagehide",()=>{suspended=true;revoke();});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 document.addEventListener("chatbot-status",e=>{if(suspended)return;ready=true;privateState=e.detail;overlayReady=Boolean(e.detail.overlay?.enabled&&e.detail.overlay.expires_at_ms>Date.now());byId("overlaySettingsLoad").disabled=false;byId("overlaySettingsFields").disabled=!overlayReady||!loadedSettings;byId("overlayDetailFields").disabled=!overlayReady;byId("loyaltyPolicyFields").disabled=false;renderLoyalty();});
})();
