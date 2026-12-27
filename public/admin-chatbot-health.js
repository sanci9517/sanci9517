"use strict";
// Independent, manual-only diagnostics panel. It renders a deliberately
// narrow read-only projection, never account IDs, raw payloads or errors.
(() => {
 const host=document.getElementById("chatbot-health");if(!host)return;
 // The secondary-tenant host initially hides the private diagnostics. Only
 // the common setup snapshot is supported there.
 const managedOnly=host.hidden;if(managedOnly){host.hidden=false;host.classList.add("bot-panel");}
 const element=(tag,text,klass)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(klass)node.className=klass;return node;};
 const title=element("h2","Üzemállapot és diagnosztika");title.id="chatbot-health-title";
 const refresh=element("button","Diagnosztika lekérése");refresh.type="button";
 const status=element("p","Még nincs lekérés.");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const content=element("div");const summary=element("div",undefined,"bot-cards");content.append(summary);host.replaceChildren(title,element("p","Az egyszeri, helyben rögzített adatokból képzett állapotjelentés nem kérdez le Twitch-et és nem küld üzenetet. A csendes chat nem bizonyít kapcsolathibát; a korábbi esemény nem igazolja a jelenlegi kapcsolat működését.","note"),refresh,status,content);
 // A support report is an opt-in, local-only text projection. Never serialize
 // the response, DOM, receipt details, search text or provider data.
 const support=element("section",undefined,"bot-panel");support.hidden=true;
 const supportTitle=element("h3","Biztonságos hibajelentés");supportTitle.id="chatbot-health-support-title";support.setAttribute("aria-labelledby",supportTitle.id);
 const supportText=element("textarea");supportText.id="chatbot-health-support-summary";supportText.readOnly=true;supportText.disabled=true;supportText.rows=12;supportText.setAttribute("aria-label","Redaktált támogatási összefoglaló");
 const supportCopy=element("button","Hibajelentés másolása");supportCopy.id="chatbot-health-support-copy";supportCopy.type="button";supportCopy.disabled=true;
 const supportStatus=element("p");supportStatus.id="chatbot-health-support-status";supportStatus.setAttribute("role","status");supportStatus.setAttribute("aria-live","polite");
 support.append(supportTitle,element("p","Kizárólag helyi állapot és összesített adatok; nincs token, fiókazonosító, üzenet vagy nyers nyugta. Nézd át a szöveget, mielőtt megosztod. A másolás nem küldi el automatikusan.","note"),supportText,supportCopy,supportStatus);content.append(support);
 let supportReport="",supportEpoch=-1,copyPending=false;
 const clearSupport=()=>{supportReport="";supportEpoch=-1;copyPending=false;supportText.value="";supportText.disabled=true;supportCopy.disabled=true;supportStatus.textContent="";support.hidden=true;};
 const supportCurrent=()=>!workspaceInvalidated&&supportEpoch===healthEpoch&&supportReport!=="";
 supportCopy.addEventListener("click",async()=>{
  if(!supportCurrent()||copyPending||supportCopy.disabled)return;
  const epoch=supportEpoch,report=supportReport;copyPending=true;supportCopy.disabled=true;supportStatus.textContent="";
  try{if(typeof navigator.clipboard?.writeText!=="function")throw Error("clipboard unavailable");await navigator.clipboard.writeText(report);if(supportCurrent()&&supportEpoch===epoch)supportStatus.textContent="A hibajelentés a vágólapra került.";}
  catch{if(supportCurrent()&&supportEpoch===epoch){supportText.focus();supportText.select();supportStatus.textContent="Az automatikus másolás nem sikerült. A kijelölt szöveget kézzel másolhatod.";}}
  finally{if(supportCurrent()&&supportEpoch===epoch){copyPending=false;supportCopy.disabled=false;}}
 });
 const labels={never_connected:"Még nincs csatlakoztatva",unconfigured:"Szerveroldali konfiguráció hiányos",needs_consent:"Új engedélyezés szükséges",revocation_pending:"Visszavonás folyamatban",revoked_recorded:"Fiókengedély visszavonva",provider_revoked:"Twitch-eseménykapcsolat visszavonva",binding_mismatch:"Fiók vagy eseménykapcsolat eltér",grant_unknown:"Jogosultság nincs frissen igazolva",unknown:"Nem állapítható meg",connected_recorded:"Rögzített csatlakozás",not_registered:"Nincs feliratkozva",pending:"Ellenőrzés folyamatban",enabled_recorded:"Rögzített engedélyezés",uncertain:"Bizonytalan állapot",deleting:"Törlés folyamatban",eventsub_not_registered:"Chat EventSub nincs csatlakoztatva",eventsub_pending:"Chat EventSub ellenőrzés alatt",eventsub_unknown:"Chat EventSub állapota bizonytalan",no_active_config:"Nincs éles konfiguráció",paused:"Szüneteltetve",throttled:"Helyi feldolgozási vagy küldési korlátozás",ready_recorded:"Helyi feltételek rögzítve",observed_recent:"Az elmúlt 5 percben rögzített esemény",quiet:"Nincs friss rögzített esemény",not_measured:"Nincs ilyen telemetria",channel_bot_scope_recorded:"channel:bot engedély rögzítve",moderator_role_requires_check:"Moderátori szerep külön ellenőrzendő",consent_missing:"Csatornaengedély hiányzik"};
 const yes=v=>v===true?"Igen":v===false?"Nem":"Ismeretlen";
 const fmt=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v.toLocaleString("hu-HU"):"Nem mérhető";
 const ts=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<8.64e15?new Date(v).toLocaleString("hu-HU"):"Nincs rögzített időpont";
 const state=v=>typeof v==="string"&&Object.hasOwn(labels,v)?labels[v]:"Ismeretlen";
 const statusNames={queued:"Várakozik",leased:"Lefoglalva",processing:"Feldolgozás alatt",done:"Feldolgozva",suppressed:"Elnyomva",cancelled:"Megszakítva",uncertain:"Bizonytalan",expired:"Lejárt",reserved:"Küldésre lefoglalva",sent:"Küldés igazolva",dropped:"Elvetve",rate_limited:"Korlátozott",rejected:"Elutasítva"};
 const eventNames={'channel.goal.begin':'Cél indult','channel.goal.progress':'Cél módosult','channel.goal.end':'Cél lezárult','channel.hype_train.progress':'Hype Train haladás','channel.shoutout.create':'Shoutout elküldve','channel.shoutout.receive':'Shoutout érkezett','channel.ad_break.begin':'Reklámszünet indul','channel.bits.use':'Beépített Power-up (Bits Use)','channel.custom_power_up_redemption.add':'Egyéni Power-up beváltása','channel.subscription.gift':'Ajándék feliratkozás','channel.hype_train.begin':'Hype Train indul','channel.hype_train.end':'Hype Train véget ér','channel.channel_points_custom_reward_redemption.add':'Twitch csatornapont-beváltás',"channel.raid":"Raid","channel.follow":"Követés","channel.subscribe":"Feliratkozás","channel.subscription.message":"Újra-feliratkozás","channel.cheer":"Bits","stream.online":"Adás indul","stream.offline":"Adás vége"};
 const knownScopes=new Set(["user:read:chat","user:write:chat","user:bot","user:read:moderated_channels","moderator:manage:chat_messages","moderator:manage:banned_users","moderator:manage:warnings"]);
 const scopes=v=>Array.isArray(v)?v.length===0?"Nincs hiányzó a rögzített adatokban":v.filter(s=>knownScopes.has(s)).join(", ")||"Nem állapítható meg":"Nem állapítható meg";
 const advice={unconfigured:"Ellenőrizd a szolgáltatás beállításait.",never_connected:"Csatlakoztasd a csatornát és a külön botfiókot.",needs_consent:"Az érintett fiók Twitch-engedélyeit add meg újra.",revoked_recorded:"Csatlakoztasd újra az érintett fiókot.",provider_revoked:"Ellenőrizd, majd szükség esetén csatlakoztasd újra az EventSub kapcsolatot.",binding_mismatch:"Ellenőrizd a csatorna és a külön botfiók összerendelését.",grant_unknown:"Nézd meg a kapcsolati állapotot és a Twitch-szerepköröket. Ez jelentés nem érvényesít jogosultságot.",eventsub_not_registered:"Csatlakoztasd a chat EventSub kapcsolatot.",eventsub_pending:"Várd meg a Twitch ellenőrzését, majd kérj új jelentést.",eventsub_unknown:"Ellenőrizd az eseménykapcsolatot a kapcsolatkezelőben.",no_active_config:"Ments és szimulálj egy piszkozatot, majd külön aktiváld.",paused:"A bot szünetel. Csak tudatos aktiválás után indulhat újra.",throttled:"Várd meg a gördülő korlátozási ablak lejártát.",ready_recorded:"A rögzített adatok megfelelnek; élő működés csak tényleges eseményekkel és sikeres műveletekkel igazolható."};
 const row=(label,value)=>{const p=element("p");p.append(element("strong",label+": "),document.createTextNode(value));return p;};
 function card(heading,rows,notes=[]){const item=element("article",undefined,"bot-card");item.append(element("h3",heading));for(const [k,v] of rows)item.append(row(k,v));for(const note of notes)item.append(element("p",note,"note"));return item;}
 const counts=(values,keys)=>keys.map(k=>[statusNames[k],fmt(values?.[k])]);
 const managedAdvice={
  disabled:["Közös bot nincs engedélyezve","A szolgáltatás üzemeltetői engedélyezése szükséges."],
  operator_unconfigured:["Üzemeltetői konfiguráció hiányos","Az üzemeltető ellenőrizze a központi bot beállításait és engedélyét."],
  tenant_disconnected:["Csatorna nincs csatlakoztatva","A Kapcsolat beállításainál csatlakoztasd a Twitch-csatornádat."],
  tenant_scope_missing:["Csatornaengedély hiányzik","Engedélyezd újra a csatornafiókot channel:bot jogosultsággal."],
  tenant_token_expired:["Csatornaengedély lejárt vagy hiányos","Ellenőrizd a csatornakapcsolatot, szükség esetén engedélyezd újra."],
  distinct_account_required:["Eltérő botfiók szükséges","A csatornafiók nem lehet azonos a közös bot fiókjával."],
  private_bot_connected:["Saját bot csatlakoztatva","A közös mód kiválasztása előtt a saját botot a kapcsolatkezelőben válaszd le."],
  subscription_exists:["Saját eseménykapcsolat megmaradt","Ellenőrizd és kezeld a meglévő saját EventSub kapcsolatot, ne indíts új regisztrációt."],
  operator_grant_invalid:["Üzemeltetői engedély nem megfelelő","Az üzemeltető ellenőrizze vagy újítsa meg a központi bot engedélyét."],
  tenant_grant_invalid:["Csatornaengedély nem megfelelő","Ellenőrizd és szükség esetén engedélyezd újra a csatornát."],
  registration_disabled:["Eseményregisztráció még zárva","Az üzemeltető engedélyezheti a közös bot eseményregisztrációs szakaszát."],
  configuration_invalid:["Szerverbeállítás érvénytelen","Az üzemeltető ellenőrizze a regisztráció vagy futtatás beállításait."],
  not_registered:["Közös EventSub nincs regisztrálva","A kapcsolatkezelőben ellenőrizd a közös bot engedélyeit, majd külön erősítsd meg a regisztrációt."],
  existing_attempt:["Korábbi regisztrációs kísérlet","Ellenőrizd a meglévő kísérletet; ne ismételd meg a létrehozást."],
  registration_pending:["Eseményellenőrzés folyamatban","Várd meg a Twitch igazoló eseményét, majd kérj új helyi jelentést."],
  reconcile_required:["Rögzített eseménykapcsolat","A kapcsolatkezelőben ellenőrizd a Twitch-eseménykapcsolatot."],
  recovery_required:["Kapcsolat helyreállítása szükséges","A meglévő regisztráció helyreállítását külön erősítsd meg a kapcsolatkezelőben, ne hozz létre másikat."],
  operator_recovery_required:["Üzemeltetői helyreállítás szükséges","Az üzemeltető vizsgálja meg a bizonytalan vagy visszavont regisztrációt; ne próbáld automatikusan újra."],
  cancelled:["Regisztráció megszakítva","Ellenőrizd a kapcsolatkezelő rögzített állapotát."],
  connection_changed:["Kapcsolati feltételek megváltoztak","Ellenőrizd a csatornakapcsolatot és a közös regisztrációt; csak ellenőrzés után aktiválj."],
  commands_disabled:["Parancsfuttatás még zárva","A regisztráció rögzített, de a parancsfuttatási szakasz üzemeltetői engedélyezése szükséges."],
  registration_not_ready:["Regisztráció nem kész","Ellenőrizd a meglévő közös eseménykapcsolatot."],
  no_draft:["Nincs mentett piszkozat","Ments egy támogatott parancskonfigurációt."],
  unsupported_draft:["Piszkozat nem aktiválható","Javítsd a parancs-aktiválási felületen jelzett nem támogatott beállításokat, majd ments új piszkozatot."],
  not_activated:["Mentett piszkozat nincs aktiválva","A parancsszerkesztőben ellenőrizd a mentett piszkozatot, majd külön erősítsd meg az aktiválást."],
  paused:["Közös parancskiadás szünetel","A parancsszerkesztőben ellenőrizd a mentett piszkozatot, majd külön aktiváld újra."],
  active_recorded:["Rögzített aktív közös parancskiadás","A helyi feltételek megfelelnek; élő működéshez külön szolgáltatói bizonyíték szükséges."],
  older_release_active:["Korábbi rögzített közös parancskiadás aktív","A mentett piszkozat még nem aktív. Ellenőrizd a kompatibilitását, mielőtt új kiadást aktiválsz."],
  storage_unavailable:["Helyi állapot nem elérhető","Kérj új jelentést később; ismételt hiba esetén az üzemeltető ellenőrizze a tárhelyet."],
  site_unavailable:["Webhely nem elérhető","Ellenőrizd, hogy ezen az aktív webhelyen van adminisztrátori hozzáférésed."],
 };
 function managedSetup(d){
  const valid=d?.source==="stored_managed_setup"&&d.liveProviderCheck===false&&Object.hasOwn(managedAdvice,d.reason);
  const [label,action]=valid?managedAdvice[d.reason]:["Nem állapítható meg","Kérj új jelentést; ne tekintsd ezt élő vagy engedélyezett állapotnak."];
  const rows=[["Helyi állapot",label]];
  if(valid&&d.release){const r=d.release;rows.push(["Aktiválási verzió",fmt(r.activationVersion)],["Mentett piszkozatverzió",fmt(r.draftRevision)],["Rögzített kiadás piszkozatverziója",fmt(r.activeRevision)],["Piszkozat helyben aktiválhatónak jelölve",yes(r.canActivate)]);}
  return card("Közös bot · beállítási állapot",rows,[action,"Ez csak helyi pillanatkép: nem élő Twitch-ellenőrzés és nem engedély az aktiválásra."]);
 }
 const timelineGate={
  disabled:"Az aktivitási idősor futtatási kapuja zárva.",
  configuration_invalid:"Az üzemeltető ellenőrizze a közös bot konfigurációját.",
  site_unavailable:"Az aktív webhely nem érhető el. Ellenőrizd a hozzáférésed.",
  grant_unavailable:"A csatorna jelenlegi tárolt kapcsolatának igazolása hiányzik. Ellenőrizd a Kapcsolat beállításait; ne hozz létre vakon új regisztrációt.",
  storage_unavailable:"A helyi minta nem olvasható; próbáld később, vagy jelezd az üzemeltetőnek."
 };
 const timelineKinds={command:"Parancs",timer:"Időzítő",moderation:"Próbamoderáció"};
 const timelineCodes={
  ignored:"Nem indított parancsot",skipped:"Kihagyva",reserved:"Lefoglalva",sending:"Küldés alatt",
  sent:"Küldés rögzítve",dropped:"Elvetve",rejected:"Elutasítva",rate_limited:"Korlátozva",uncertain:"Bizonytalan kimenetel",cancelled:"Megszakítva",
  reserved_expired:"Lejárt foglalás",sending_expired:"Megszakadt küldésre utal",
  moderation_pending:"Próbaminta feldolgozás alatt",moderation_pending_stale:"Régi függő próbaminta",moderation_allow:"Engedélyezett minta",moderation_dry_run:"Próbajavaslat (nem szankció)",moderation_cancelled:"Megszakított próbaminta",
  moderation_delete_pending:"Üzenettörlés · függő nyugta",moderation_delete_unknown:"Üzenettörlés · bizonytalan kimenetel",moderation_delete_confirmed:"Üzenettörlés · szolgáltatói siker rögzítve",moderation_delete_blocked:"Üzenettörlés · nem igazolt siker / blokkolva"
 };
 const timelineReasons={schedule:"Ütemezési feltétel",stream_condition:"Adás- vagy játékfeltétel",activity_condition:"Chataktivitási feltétel",cooldown:"Várakozási idő",rate_or_budget:"Helyi keret vagy korlátozás",release_changed:"Kiadás vagy beállítás megváltozott",configuration:"Üzenet- vagy időzítőbeállítás",other:"Egyéb ok; részletek nem állapíthatók meg"};
 const timelineHeading="Közös bot · aktivitási idővonal · 24 óra";
 // All timeline entries are projected from allowlisted labels and bounded
 // timestamps only. Keep the two source contracts independent; the merged
 // list is a convenient view, not correlation or a complete event history.
 const timelineModel=(heading,source,notes,entries=[],availability=null)=>({heading,source,notes,entries,availability});
 const timelineUnknown=()=>timelineModel(timelineHeading,"managed",["Kérj új diagnosztikai jelentést."],[],"Nem állapítható meg");
 function managedTimeline(d,sampledAt){
  if(d?.source!=="stored_managed_activity_timeline"||d.liveProviderCheck!==false||d.windowMs!==86400000||d.limit!==20||typeof d.timersIncluded!=="boolean"||!Array.isArray(d.events)||d.events.length>20)return timelineUnknown();
  if(d.code!=="ready")return Object.hasOwn(timelineGate,d.code)&&d.events.length===0&&d.limited===null?timelineModel(timelineHeading,"managed",[timelineGate[d.code]],[],"Nem elérhető"):timelineUnknown();
  if(typeof d.limited!=="boolean"||!Number.isSafeInteger(sampledAt)||sampledAt<0)return timelineUnknown();
  const entries=[],notes=["Rögzített, redaktált nyugták az aktuális csatorna-regisztrációhoz; az időpont a foglalás vagy megfigyelés ideje, nem a nézői chat teljes idővonala. A moderációs nyugták csak a legutóbbi hozzárendelt kiadásból származnak; a próba és a rögzített törlési kimenetel külön kategória. Ez nem élő Twitch-állapotjelentés."];
  let prev=sampledAt,hasUncertain=false,hasLimited=false,hasRejected=false,hasSkip=false;
  for(const e of d.events){
   if(!e||!Object.hasOwn(timelineKinds,e.kind)||!Object.hasOwn(timelineCodes,e.code)||!Number.isSafeInteger(e.atMs)||e.atMs<Math.max(0,sampledAt-d.windowMs)||e.atMs>prev||!Number.isSafeInteger(e.activationVersion)||e.activationVersion<1||!Number.isSafeInteger(e.draftRevision)||e.draftRevision<1)return timelineUnknown();
   const mod=e.kind==="moderation",pending=["reserved","reserved_expired","sending","sending_expired"].includes(e.code),skip=e.code==="skipped";
   if(mod!==e.code.startsWith("moderation_")||skip&&e.kind!=="timer"||e.code==="ignored"&&e.kind!=="command"||e.kind==="timer"&&!d.timersIncluded||((mod||pending)?e.finalizedAtMs!==null:(!Number.isSafeInteger(e.finalizedAtMs)||e.finalizedAtMs<e.atMs||e.finalizedAtMs>sampledAt))||(skip?!Object.hasOwn(timelineReasons,e.reason):e.reason!==null))return timelineUnknown();
   prev=e.atMs;
   const details=(e.code.startsWith("moderation_delete_")?"Moderáció":timelineKinds[e.kind])+" · "+timelineCodes[e.code]+(skip?" — "+timelineReasons[e.reason]:"")+" · kiadás "+fmt(e.activationVersion)+" / piszkozat "+fmt(e.draftRevision)+(e.finalizedAtMs===null?"":" · lezárva: "+ts(e.finalizedAtMs))+(pending||["moderation_pending","moderation_pending_stale","moderation_delete_pending","moderation_delete_unknown"].includes(e.code)?" · rögzítés óta "+fmt(Math.floor((sampledAt-e.atMs)/1000))+" mp":"");
   const type=e.code.startsWith("moderation_delete_")?"managed-delete":"managed-"+e.kind;
   entries.push({source:"managed",type,kindLabel:type==="managed-delete"?"Üzenettörlés":timelineKinds[e.kind],statusLabel:timelineCodes[e.code],atMs:e.atMs,details});
   hasUncertain ||= ["uncertain","reserved_expired","sending_expired","moderation_pending_stale","moderation_delete_unknown"].includes(e.code);
   hasLimited ||= e.code==="rate_limited"||e.reason==="rate_or_budget";
   hasRejected ||= e.code==="rejected";
   hasSkip ||= skip;
  }
  if(!d.timersIncluded)notes.push("Az időzítőnyugták tárolási szakasza nincs engedélyezve; az idősor nem tartalmaz időzítőadatot.");
  if(d.limited)notes.push("A forrásonkénti minta és a legfeljebb 20 megjelenített nyugta korlátozott; régebbi események kimaradhatnak.");
  if(hasUncertain)notes.push("Lejárt vagy bizonytalan nyugta: ellenőrizd a tényleges kimenetelt. Nincs automatikus újrapróbálkozás.");
  if(hasLimited)notes.push("Korlátozás: várd meg a helyi keret felszabadulását; ne küldd ismét az eseményt.");
  if(hasRejected)notes.push("Elutasítás: vizsgáld meg a csatornakapcsolatot és a kiadás engedélyeit, mielőtt újra aktiválnál.");
  if(hasSkip)notes.push("Kihagyott időzítő: ellenőrizd az ütemezést, aktivitási feltételeket és a futtatási keretet.");
  return timelineModel(timelineHeading,"managed",notes,entries);
 }
 const privateHeading="Saját bot · aktivitási idővonal · 24 óra";
 const privateKinds={inbox:"Hiteles chat feldolgozása",send:"Küldési nyugta",provider:"Twitch-esemény nyugta",flow:"Folyamatművelet"};
 const privateCodes={inbox:["queued","leased","processing","done","suppressed","cancelled","uncertain","expired"],send:["reserved","sent","dropped","rate_limited","rejected","uncertain","cancelled"],provider:["received"],flow:["scheduled","reserved","succeeded","failed","uncertain"]};
 const privateStatus={...statusNames,received:"Rögzítve",scheduled:"Időzítve",succeeded:"Sikeres művelet",failed:"Sikertelen művelet"};
 const flowLabels={"twitch.chat.send":"Chatküldés","twitch.chat.announce":"Közlemény","twitch.shoutout":"Shoutout","counter.write":"Számláló","loyalty.credit":"Hűségpont","overlay.emit":"Overlay","admin.notify":"Admin értesítés","community.join":"Közösségi jelentkezés",delay:"Késleltetés"};
 function privateTimeline(d,at){
  const unavailable=()=>timelineModel(privateHeading,"private",["Kérj új diagnosztikai jelentést."],[],"Nem állapítható meg");
  if(d?.source!=="stored_private_activity_timeline"||d.liveProviderCheck!==false||d.historyCorrelated!==false||d.windowMs!==86400000||d.limit!==20||!["ready","partial","storage_unavailable"].includes(d.code)||!Number.isSafeInteger(at)||at<0||!Array.isArray(d.available)||d.available.length>4||new Set(d.available).size!==d.available.length||!d.available.every(k=>Object.hasOwn(privateKinds,k))||!Array.isArray(d.events)||d.events.length>20)return unavailable();
  const expected=d.available.length===4?"ready":d.available.length===0?"storage_unavailable":"partial";
  if(d.code!==expected||expected==="storage_unavailable"&&(d.limited!==null||d.events.length!==0)||expected!=="storage_unavailable"&&typeof d.limited!=="boolean")return unavailable();
  if(expected==="storage_unavailable")return unavailable();
  const notes=["Tárolt helyi események, nem élő Twitch-ellenőrzés. Korábbi csatlakozás eseményei is szerepelhetnek; az aktuális jogosultság nem igazolt.","A nyugták átfedhetik egymást. A küldési dátum foglalási idő, nem pontos Twitch-küldési idő. Nem jelenik meg üzenet, néző- vagy eseményazonosító."],entries=[];
  let last=at,uncertain=false;
  for(const e of d.events){
   if(!e||!Object.hasOwn(privateKinds,e.kind)||!d.available.includes(e.kind)||!privateCodes[e.kind].includes(e.code)||!Number.isSafeInteger(e.atMs)||e.atMs<Math.max(0,at-d.windowMs)||e.atMs>last)return unavailable();last=e.atMs;
   const terminal=e.kind==="inbox"?!["queued","leased","processing"].includes(e.code):e.kind==="flow"?["succeeded","failed","uncertain"].includes(e.code):false;
   if(terminal?(!Number.isSafeInteger(e.finalizedAtMs)||e.finalizedAtMs<e.atMs||e.finalizedAtMs>at):e.finalizedAtMs!==null)return unavailable();
   if(e.kind==="flow"?e.revision!==null:(!Number.isSafeInteger(e.revision)||e.revision<1))return unavailable();
   const detail=e.kind==="provider"?(Object.hasOwn(eventNames,e.detail)?eventNames[e.detail]:null):e.kind==="flow"?(Object.hasOwn(flowLabels,e.detail)?flowLabels[e.detail]:null):"";
   if(detail===null||e.kind!=="provider"&&e.kind!=="flow"&&e.detail!==null||e.kind==="flow"&&(e.code==="scheduled"&&e.detail!=="delay"||e.detail==="delay"&&!["scheduled","succeeded","failed"].includes(e.code)))return unavailable();
   entries.push({source:"private",type:"private-"+e.kind,kindLabel:privateKinds[e.kind],statusLabel:privateStatus[e.code],atMs:e.atMs,details:privateKinds[e.kind]+" · "+privateStatus[e.code]+(detail?" · "+detail:"")+(e.revision===null?"":" · kiadás "+fmt(e.revision))+(terminal?" · lezárva: "+ts(e.finalizedAtMs):"")});
   uncertain ||= ["uncertain","reserved","processing"].includes(e.code);
  }
  if(expected==="partial")notes.push("Hiányos tárolási minta. Nem elérhető: "+Object.keys(privateKinds).filter(k=>!d.available.includes(k)).map(k=>privateKinds[k]).join(", ")+".");
  if(d.limited)notes.push("Legfeljebb 20 nyugta; korábbi események kimaradhatnak.");
  if(uncertain)notes.push("Függő vagy bizonytalan kimenetel: ellenőrizd a tényleges eredményt; nincs automatikus újraküldés.");
  return timelineModel(privateHeading,"private",notes,entries);
 }
 const sourceNames={managed:"Közös bot",private:"Saját bot"};
 const foldActivity=value=>value.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu-HU").trim();
 let disposeActivity=()=>{};
 // One rendered list, sorted by stored observation/reservation time; the
 // source windows and sampling limits are still separate. Filter locally:
 // neither typed searches nor facets leave the browser or expose raw events.
 function activityTimeline(models,at){
  const item=element("article",undefined,"bot-card"),epoch=healthEpoch;
  item.id="chatbot-activity-timeline";
  item.append(element("h3","Egységes aktivitási idővonal · 24 óra"),element("p","Legfeljebb 20 nyugta forrásonként. Az események átfedhetik egymást; a találatok száma nem a teljes Twitch-forgalom és nem jelenlegi kapcsolatbizonyíték.","note"));
  const entries=models.flatMap(m=>m.entries).sort((a,b)=>b.atMs-a.atMs);
  for(const m of models){
   const section=element("section");section.append(element("h4",m.heading),m.availability?row("Állapot",m.availability):row("Lekért nyugták",fmt(m.entries.length)));
   for(const note of m.notes)section.append(element("p",note,"note"));item.append(section);
  }
  if(!entries.length){item.append(row("Minta","Nincs megjeleníthető nyugta ebben az időablakban"));return item;}
  const controls=element("div",undefined,"bot-fields");
  function select(id,label,options,allLabel){
   const wrapper=element("label",label),control=element("select");control.id=id;
   for(const [key,text] of [["all",allLabel],...options]){const opt=element("option",text);opt.value=key;control.append(opt);}
   control.value="all";wrapper.append(control);controls.append(wrapper);return control;
  }
  // Count facets only over successfully validated, redacted sample entries.
  const facets=(key,display)=>[...new Set(entries.map(key))].map(k=>[k,display(entries.find(e=>key(e)===k))+" ("+fmt(entries.filter(e=>key(e)===k).length)+")"]);
  const source=select("chatbot-activity-source","Bot forrása",facets(e=>e.source,e=>sourceNames[e.source]),"Minden elérhető bot");
  source.disabled=managedOnly;
  const kind=select("chatbot-activity-kind","Esemény típusa",facets(e=>e.type,e=>sourceNames[e.source]+" · "+e.kindLabel),"Minden eseménytípus");
  const outcome=select("chatbot-activity-outcome","Kimenetel",facets(e=>e.statusLabel,e=>e.statusLabel),"Minden állapot");
  const period=select("chatbot-activity-period","Időablak a mintavételhez képest",[["1","Utolsó óra"],["6","Utolsó 6 óra"]],"Utolsó 24 óra");
  const inputLabel=element("label","Keresés a redaktált nyugtákban"),search=element("input");search.id="chatbot-activity-search";search.type="search";search.maxLength=80;search.value="";search.setAttribute("autocomplete","off");search.placeholder="Pl. bizonytalan, követés";inputLabel.append(search);controls.append(inputLabel);
  const reset=element("button","Szűrők törlése");reset.id="chatbot-activity-reset";reset.type="button";controls.append(reset);
  const count=element("p");count.id="chatbot-activity-count";count.setAttribute("role","status");count.setAttribute("aria-live","polite");
  const results=element("div");results.id="chatbot-activity-results";
  const update=()=>{
   if(epoch!==healthEpoch)return;
   const query=foldActivity(search.value.slice(0,80)),minimum=period.value==="1"?at-3600000:period.value==="6"?at-21600000:at-86400000;
   const visible=entries.filter(e=>(source.value==="all"||source.value===e.source)&&(kind.value==="all"||kind.value===e.type)&&(outcome.value==="all"||outcome.value===e.statusLabel)&&e.atMs>=minimum&&(!query||foldActivity(sourceNames[e.source]+" "+ts(e.atMs)+" "+e.kindLabel+" "+e.details).includes(query)));
   count.textContent=fmt(visible.length)+" / "+fmt(entries.length)+" nyugta a lekért mintából";
   results.replaceChildren(...(visible.length?visible.map(e=>row(ts(e.atMs),sourceNames[e.source]+" · "+e.details)):[element("p","Nincs találat a lekért mintában. Módosítsd a szűrőket vagy kérj új diagnosztikai jelentést.","note")]));
  };
  const clear=()=>{source.value=kind.value=outcome.value=period.value="all";search.value="";};
  for(const control of [source,kind,outcome,period])control.addEventListener("change",update);search.addEventListener("input",update);
  reset.addEventListener("click",()=>{if(epoch!==healthEpoch)return;clear();update();});
  // Discard the redacted snapshot and local filter/search state on workspace
  // changes, pagehide and replacement refresh, including detached handlers.
  disposeActivity=()=>{entries.length=0;for(const m of models)m.entries.length=0;clear();for(const control of [source,kind,outcome,period]){control.replaceChildren();control.disabled=true;}search.disabled=true;reset.disabled=true;results.replaceChildren();count.textContent="";disposeActivity=()=>{};};
  item.append(controls,count,results);update();return item;
 }
 function showSupport(d,models){
  clearSupport();
  if(d?.source!=="stored_site_telemetry"||d.liveProviderCheck!==false||!Number.isSafeInteger(d.sampledAtMs)||d.sampledAtMs<0||d.sampledAtMs>=8.64e15)return;
  const known=(value,allowed)=>typeof value==="string"&&Object.hasOwn(allowed,value)?value:"unknown";
  const number=v=>Number.isSafeInteger(v)&&v>=0?String(v):"unknown";
  const flag=v=>v===true?"yes":v===false?"no":"unknown";
  const missing=v=>Array.isArray(v)&&v.length<=32?[...knownScopes].filter(scope=>v.includes(scope)).join(", ")|| (v.length===0?"none":"unknown"):"unknown";
  const managed=d.managed,validManaged=managed?.source==="stored_managed_setup"&&managed.liveProviderCheck===false;
  const lines=["SANCI Creator Platform — chatbot support v1","Source: stored local telemetry only; NOT a live Twitch/provider check.","Sample (UTC): "+new Date(d.sampledAtMs).toISOString(),"Mode: "+(managedOnly?"managed only":"managed + private"),"Managed setup: "+(validManaged?known(managed.reason,managedAdvice):"unknown")];
  if(validManaged){const r=managed.release;lines.push("Managed activation version: "+number(r?.activationVersion),"Managed draft revision: "+number(r?.draftRevision),"Managed active revision: "+number(r?.activeRevision),"Managed draft locally activatable: "+flag(r?.canActivate));}
  for(const model of models)lines.push((model.source==="managed"?"Managed":"Private")+" activity: "+(model.availability?"unavailable":"validated sample, "+number(model.entries.length)+" receipts (max 20, not complete history)"));
  if(!managedOnly){
   const c=d.connection,s=d.eventSub,cfg=d.configuration,i=d.ingress,b=d.inbox,send=d.sends,flow=d.flowUncertainty;
   lines.push("Private readiness: "+known(d.readiness,labels),"Broadcaster: "+known(c?.broadcasterState,labels),"Bot account: "+known(c?.botState,labels),"Account binding: "+flag(c?.bindingMatches),"EventSub: "+known(s?.state,labels),"EventSub binding: "+flag(s?.bindingMatches),"Bot validation fresh (stored): "+flag(c?.botValidationFresh),"Broadcaster validation fresh (stored): "+flag(c?.broadcasterValidationFresh),"Missing chat scopes (known only): "+missing(c?.chatScopesMissing),"Missing moderation scopes (known only): "+missing(c?.moderationScopesMissing),"Private draft revision: "+number(cfg?.draftRevision),"Private active revision: "+number(cfg?.activeRevision),"Private paused: "+flag(cfg?.paused),"Verified accepted chat (24h): "+number(i?.verifiedChatAccepted24h),"Command receipts (24h): "+number(i?.commandReceipts24h),"Inbox uncertain (24h): "+number(b?.counts24h?.uncertain),"Inbox interrupted (24h): "+number(b?.interruptedProcessing24h),"Send confirmed reservations (24h): "+number(send?.counts24h?.sent),"Send uncertain (24h): "+number(send?.counts24h?.uncertain),"Flow uncertain (24h): "+number(flow?.uncertain24h),"Inbox local limit reached: "+flag(b?.budgetExhausted),"Send local limit reached: "+flag(send?.budgetExhausted));
  }
  lines.push("Counts may overlap or be incomplete. Quiet chat is not proof of failure. Uncertain actions must not be retried automatically.","No credentials, account/site IDs, message text, raw receipts or URLs are included.");
  supportReport=lines.join("\n");supportEpoch=healthEpoch;supportText.value=supportReport;supportText.disabled=false;supportCopy.disabled=false;support.hidden=false;
 }
 function render(d){
  const models=[managedTimeline(d.managedTimeline,d.sampledAtMs)];
  if(!managedOnly)models.push(privateTimeline(d.privateTimeline,d.sampledAtMs));
  const timeline=activityTimeline(models,d.sampledAtMs);
  showSupport(d,models);
  if(managedOnly){summary.replaceChildren(managedSetup(d.managed),timeline);return;}
  const c=d.connection||{},s=d.eventSub||{},i=d.ingress||{},b=d.inbox||{},send=d.sends||{},cfg=d.configuration||{},limits=d.limits||{},flow=d.flowUncertainty||{},mod=d.moderation||{};
  const cards=[
   managedSetup(d.managed),timeline,
   card("Saját bot · Kapcsolati készültség",[["Állapot",state(d.readiness)],["Szerverkonfiguráció",yes(cfg.credentialsConfigured)],["Csatornafiók",state(c.broadcasterState)],["Külön botfiók",state(c.botState)],["Fiók-összerendelés",yes(c.bindingMatches)],["Chat EventSub",state(s.state)],["EventSub összerendelés",yes(s.bindingMatches)],["EventSub utolsó állapotváltozása",ts(s.updatedAtMs)],["Piszkozatverzió",fmt(cfg.draftRevision)],["Aktív verzió",fmt(cfg.activeRevision)],["Szüneteltetve",yes(cfg.paused)]],[(Object.hasOwn(advice,d.readiness)?advice[d.readiness]:null)||"Ellenőrizd a kapcsolati állapotokat. A jelentés nem változtat beállítást."]),
   card("Rögzített engedélyek",[["Bot utolsó ellenőrzése",ts(c.botValidatedAtMs)],["Bot ellenőrzése friss",yes(c.botValidationFresh)],["Csatorna utolsó ellenőrzése",ts(c.broadcasterValidatedAtMs)],["Csatorna ellenőrzése friss",yes(c.broadcasterValidationFresh)],["Csatornajogosultság",state(c.channelGrantHint)],["Hiányzó chat scope",scopes(c.chatScopesMissing)],["Hiányzó moderációs scope",scopes(c.moderationScopesMissing)]],["A scope-ok a tárolt OAuth-adatokból származnak. A moderátori szerepkör külön feltétel."]),
   card("Beérkező események",[["Megfigyelés",state(i.state)],["Legutóbbi elfogadott hiteles chat",ts(i.lastVerifiedAcceptedAtMs)],["Legutóbbi egyéb megfigyelés",ts(i.lastObservedAtMs)],["Elfogadott hiteles chat / 24 óra",fmt(i.verifiedChatAccepted24h)],["Parancsnyugták / 24 óra",fmt(i.commandReceipts24h)],["Időzítő aktivitás / 24 óra",fmt(i.chatActivity24h)],["Provider esemény nyugta / 24 óra",fmt(i.providerAccepted24h)],["Moderációs megfigyelés / 24 óra",fmt(i.moderationObservations24h)]],["Az értékek átfedhetik egymást. Ez nem teljes nézői chatforgalom és nem kapcsolati heartbeat."]),
   card("Chat feldolgozási sor · 24 óra",[["Telemetria elérhető",yes(b.available)],["Elfogadva / perc",`${fmt(b.minuteAccepted)} / ${fmt(limits.inboxMinute)}`],["Elfogadva / 24 óra",`${fmt(b.accepted24h)} / ${fmt(limits.inboxDay)}`],["Korlát elérve",yes(b.budgetExhausted)],...counts(b.counts24h,["queued","leased","processing","done","suppressed","cancelled","uncertain","expired"]),["Lejárt, takarításra vár",fmt(b.expiredPending24h)],["Megszakadt feldolgozásra utal",fmt(b.interruptedProcessing24h)]],["A titkosított, szűkített eseményadat 90 másodpercig használható fel; feldolgozás előtt törlődik, lejáratkor a karbantartás takarítja. A lezárt nyugták célzott megőrzése 24 óra. A bizonytalan külső műveletet nem próbáljuk újra automatikusan."]),
   card("Küldés és korlátozás · 24 óra",[["Legutóbbi küldési foglalás",ts(send.lastReservationAtMs)],["Igazolt küldés foglalási ideje",ts(send.lastConfirmedSendReservationAtMs)],["Időzítő igazolt teljesítése",ts(send.lastTimerConfirmedAtMs)],["Folyamat igazolt chatküldése",ts(send.lastFlowConfirmedAtMs)],["Foglalások / perc",`${fmt(send.minuteReservations)} / ${fmt(limits.sendMinute)}`],["Foglalások / 24 óra",`${fmt(send.dayReservations)} / ${fmt(limits.sendDay)}`],["Korlát elérve",yes(send.budgetExhausted)],["Korlátozási ablak vége",ts(send.rateLimitedUntilMs)],...counts(send.counts24h,["reserved","sent","dropped","rate_limited","rejected","uncertain","cancelled"])],["A küldési nyugta az igazolt foglalás ideje, nem pontos Twitch-küldési időpont. A gördülő korlát helyi védelmi korlát, nem Twitch- vagy Cloudflare-kvóta."]),
   card("Bizonytalan kimenetel és megfigyelési korlát",[["Régi küldési foglalás",fmt(send.staleReservations24h)],["Bizonytalan folyamatművelet",fmt(flow.uncertain24h)],["Régi folyamatfoglalás",fmt(flow.staleReservations24h)],["Moderációs napi megfigyelési korlát",fmt(mod.observationBudget)],["Megfigyelési korlát elérve",yes(mod.observationBudgetExhausted)],["Korlátozott minta",yes(i.saturated||b.saturated||send.saturated||flow.saturated?true:[i.saturated,b.saturated,send.saturated,flow.saturated].every(v=>v===false)?false:null)]],["A bizonytalan külső műveleteket a rendszer nem ismétli meg automatikusan. Mielőtt kézzel újraküldesz, ellenőrizd a tényleges eredményt."])
  ];
  if(d.providerEvents?.supported){const rows=[["Telemetria elérhető",yes(d.providerEvents.available)]];for(const e of d.providerEvents.subscriptions??[]){if(!Object.hasOwn(eventNames,e.type))continue;rows.push([eventNames[e.type],`${state(e.state)} · rögzített scope: ${yes(e.scopeRecorded)}`]);}cards.push(card("Twitch-események",rows,["Az eseménykapcsolat korábbi engedélyezése nem igazolja a folyamat jelenlegi éles futását."]));}
  summary.replaceChildren(...cards);
 }
 // Hard access/lifecycle invalidation is latched for this document. A late
 // chatbot-status event is not new authorization; reload the protected page.
 let healthEpoch=0,workspaceInvalidated=false;
 const accessMessage="A munkaterület jogosultsága nem igazolt. A diagnosztika új lekérést igényel az oldal újbóli betöltése után.";
 const invalidateHealth=()=>{if(!workspaceInvalidated&&!refresh.disabled&&!summary.childElementCount)return;healthEpoch++;clearSupport();disposeActivity();summary.replaceChildren();status.textContent=workspaceInvalidated?accessMessage:"A diagnosztika új lekérést igényel.";refresh.disabled=workspaceInvalidated;content.removeAttribute("aria-busy");};
 refresh.addEventListener("click",async()=>{if(workspaceInvalidated||refresh.disabled)return;const epoch=++healthEpoch;clearSupport();disposeActivity();summary.replaceChildren();refresh.disabled=true;content.setAttribute("aria-busy","true");status.textContent="Diagnosztika lekérése…";
  try{const response=await fetch("/api/admin/chatbot/health",{credentials:"same-origin",cache:"no-store"});if(epoch!==healthEpoch||workspaceInvalidated)return;if(accessDenied(response))return;if(!response.ok)throw Error("unavailable");const result=await response.json();if(epoch!==healthEpoch||workspaceInvalidated)return;if(!result?.ok||result.data?.source!=="stored_site_telemetry")throw Error("unavailable");render(result.data);status.textContent=`Helyi pillanatkép: ${ts(result.data.sampledAtMs)}. Frissítés csak a gomb megnyomásával.`;}
  catch{if(epoch!==healthEpoch||workspaceInvalidated)return;clearSupport();disposeActivity();summary.replaceChildren();status.textContent="A diagnosztika most nem érhető el. Ellenőrizd a bejelentkezést, vagy próbáld később újra.";}
  finally{if(epoch===healthEpoch&&!workspaceInvalidated){refresh.disabled=false;content.removeAttribute("aria-busy");}}
 });

 // The central bot has a separate, provenance-tagged stored sample. A quota
 // is a local shared sampling limit, not a Twitch read or sanction count.
 const managed=element("section",undefined,"bot-panel");managed.id="managed-moderation-diagnostics";
 const managedTitle=element("h2","Közös bot · moderációs próba megfigyelése");managedTitle.id="managed-moderation-diagnostics-title";managed.setAttribute("aria-labelledby",managedTitle.id);
 const managedRefresh=element("button","Központi minta frissítése");managedRefresh.type="button";managedRefresh.id="managed-moderation-diagnostics-refresh";
 const managedStatus=element("p","Még nincs lekérés.");managedStatus.id="managed-moderation-diagnostics-status";managedStatus.setAttribute("role","status");managedStatus.setAttribute("aria-live","polite");
 const managedResults=element("div",undefined,"bot-cards");managedResults.id="managed-moderation-diagnostics-results";
 managed.append(managedTitle,element("p","Kizárólag helyi, korlátozott minta; a külön engedélyezésű egyedi üzenettörlés nyugtái nem próbaminták. Ez a jelentés nem aktivál moderációt, nem küld figyelmeztetést, időkorlátot vagy tiltást. A javaslatok számából nem következik tényleges Twitch-szankció. A korábbi, eredetjelölés nélküli nyugtákat nem tulajdonítjuk a közös botnak.","note"),managedRefresh,managedStatus,managedResults);host.after(managed);
 const kinds={link:"Link",phrase:"Kifejezés",caps:"Nagybetűk",repetition:"Ismétlés",symbol:"Szimbólumok",emote:"Emote",flood:"Üzenetáradat",duplicate:"Duplikált üzenet",long:"Hosszú üzenet"};
 const gates={ready:"Helyi üzemeltetői kapu elérhető",disabled:"Üzemeltetői kapu zárva",configuration_invalid:"Szerverkonfiguráció érvénytelen"};
 const uint=v=>Number.isSafeInteger(v)&&v>=0;
 const allowScope=s=>["user:read:moderated_channels","moderator:manage:warnings","moderator:manage:chat_messages","moderator:manage:banned_users"].includes(s);
 const validCounts=c=>c&&["total","allow","dryRun","cancelled","pendingRecent","pendingStale"].every(k=>uint(c[k]))&&["warn","delete","timeout","ban"].every(k=>uint(c.proposals?.[k]))&&c.total===c.allow+c.dryRun+c.cancelled+c.pendingRecent+c.pendingStale&&c.dryRun===c.proposals.warn+c.proposals.delete+c.proposals.timeout+c.proposals.ban;
 const countRows=c=>[["Összes közös nyugta",fmt(c.total)],["Engedélyezett minta",fmt(c.allow)],["Próbajavaslat",fmt(c.dryRun)],["Megszakított",fmt(c.cancelled)],["Függő (friss)",fmt(c.pendingRecent)],["Függő (régi)",fmt(c.pendingStale)],["Javasolt figyelmeztetés",fmt(c.proposals.warn)],["Javasolt üzenettörlés",fmt(c.proposals.delete)],["Javasolt időkorlát",fmt(c.proposals.timeout)],["Javasolt tiltás",fmt(c.proposals.ban)]];
 const validVersion=n=>uint(n)&&n>0;
 const deleteLabels={reserved:"Lefoglalt",dispatching:"Küldés alatt",dispatch_cancelled:"Megszakítva",dispatch_grant_unverified:"Engedély nem igazolt",role_missing:"Szerepkör hiányzik",shared_chat_blocked:"Shared Chat blokkolva",executed:"Szolgáltatói siker rögzítve",provider_rejected:"Twitch elutasította",provider_auth_failed:"Twitch hitelesítési hiba",provider_rate_limited:"Twitch korlátozta",provider_uncertain:"Bizonytalan kimenetel"};
 function deleteReviewCard(d){
  const review=d.deleteReview;
  if(review===undefined){if(d.enforcement.code==="managed_delete_review_gate")throw Error("unavailable");return null;}
  if(!review||typeof review.stage!=="boolean"||typeof review.releaseCurrentActor!=="boolean"||review.releaseCurrentActor&&!review.stage||review.stage&&d.enforcement.code!=="managed_delete_review_gate")throw Error("unavailable");
  const w=review.windows,keys=Object.keys(deleteLabels);
  if(!w||!keys.every(k=>uint(w.last24h?.[k])&&uint(w.last48h?.[k])&&w.last24h[k]<=w.last48h[k]&&w.last48h[k]<=4001))throw Error("unavailable");
  const total=keys.reduce((n,k)=>n+w.last48h[k],0);
  if(!uint(d.sampledRows)||!uint(d.futureRows)||!uint(d.unclassifiedRows)||total+d.windows.last48h.total+d.futureRows+d.unclassifiedRows!==d.sampledRows||d.sampledRows>4001)throw Error("unavailable");
  return card("Egyedi üzenettörlés · tárolt nyugták · 24 / 48 óra",[
   ["Helyi külön kapu",review.stage?"Nyitott (nem élő igazolás)":"Zárt"],["Kiadás szerepköre helyben igazolt",yes(review.releaseCurrentActor)],
   ...keys.map(k=>[deleteLabels[k],fmt(w.last24h[k])+" / "+fmt(w.last48h[k])])
  ],["A törlési nyugták nem próba-javaslatok. Nincs automatikus újrapróbálkozás. A jelentés nem igazol élő jogosultságot és nem aktivál szankciót."]);
 }
 function renderManaged(d){
  managedResults.replaceChildren();
  if(d?.source!=="stored_managed_moderation_sample"||!["ready","disabled"].includes(d.code)||!Object.hasOwn(gates,d.runtimeGate)||d.enforcement?.available!==false||!["managed_dry_run_only","managed_delete_review_gate"].includes(d.enforcement?.code)||d.enforcement?.automaticBanAvailable!==false)throw Error("unavailable");
  const cards=[card("Közös moderáció elérhetősége",[["Üzemeltetői állapot",gates[d.runtimeGate]],["Éles moderáció",d.enforcement.code==="managed_delete_review_gate"?"Külön ellenőrzésű törlési jelölt; nem élő igazolás":"Nem érhető el"],["Automatikus tiltás","Nem érhető el"],["Tárolt üzemeltetői engedélyprofil",d.enforcement.operatorGrantProfile==="chat"?"Csak chat":d.enforcement.operatorGrantProfile==="moderation"?"Chat és moderáció":"Nem igazolt"],["Tárolt teljes moderációs profil friss",yes(d.enforcement.operatorGrantReady)],["Hiányzó üzemeltetői scope-ok (tárolt profil)",Array.isArray(d.enforcement.missingOperatorScopes)?d.enforcement.missingOperatorScopes.filter(allowScope).join(", ")||(d.enforcement.missingOperatorScopes.length===0&&d.enforcement.operatorGrantProfile==="moderation"?"Nincs hiányzó a tárolt profilban":"Nem állapítható meg"):"Nem állapítható meg"]],["Ez nem friss Twitch-token- vagy moderátori szerepkörellenőrzés, és nem engedélyezi a szankciókat."]) ];
  if(d.code==="disabled"){managedResults.append(...cards);managedStatus.textContent="A tárolt központi minta szolgáltatása még nincs engedélyezve.";return;}
  if(typeof d.complete!=="boolean"||!uint(d.sampledRows)||!uint(d.futureRows)||!uint(d.unclassifiedRows)||!validCounts(d.windows?.last24h)||!validCounts(d.windows?.last48h))throw Error("unavailable");
  cards.push(card("Minta határai", [["Lekért nyugták",fmt(d.sampledRows)],["Eredetjelölés nélküli / saját bot nyugták",fmt(d.unclassifiedRows)],["Jövőbeli időbélyeggel elvetett nyugták",fmt(d.futureRows)],["Korlátozott helyi lekérdezés teljes",yes(d.complete)]],[d.complete?"A helyi lekérdezés a vizsgált, tárolt nyugtákon belül teljes. A teljes Twitch-chatforgalomról nem ad információt.":"A minta hiányos vagy időbélyeghibás. A számlálók nem bizonyítják a teljes megfigyelt forgalmat; a fennmaradó mintakeret ismeretlen."]));
  cards.push(card("Utolsó 24 óra · közös minta",countRows(d.windows.last24h)),card("Utolsó 48 óra · közös minta",countRows(d.windows.last48h)));
  const deleteCard=deleteReviewCard(d);if(deleteCard)cards.push(deleteCard);
  const a=d.storedActivation;
  if(a===null)cards.push(card("Rögzített parancskiadás",[["Mentett aktiválás","Nincs"]]));
  else{
   if(!a||!validVersion(a.activationVersion)||!validVersion(a.draftRevision)||typeof a.paused!=="boolean"||!["dry-run","none","enforce-delete-review"].includes(a.policyMode)||a.policyMode==="enforce-delete-review"&&d.enforcement.code!=="managed_delete_review_gate"||!Array.isArray(a.rules)||a.rules.length>32)throw Error("unavailable");
   const rows=[["Aktiválási verzió",fmt(a.activationVersion)],["Piszkozatverzió",fmt(a.draftRevision)],["Szünetel",yes(a.paused)],["Rögzített moderáció",a.policyMode==="dry-run"?"Próbaüzem":a.policyMode==="enforce-delete-review"?"Egyedi törlés · ellenőrzött jelölt":"Nincs"]];
   cards.push(card("Rögzített parancskiadás",rows,["A rögzített állapot nem jelent élő kapcsolatot."]));
   const ruleRows=[];for(const r of a.rules){if(!r||!Object.hasOwn(kinds,r.kind)||typeof r.id!=="string"||! /^[A-Za-z0-9_.:-]{1,64}$/.test(r.id)||!uint(r.selectedLast24h)||!uint(r.selectedLast48h))continue;ruleRows.push([kinds[r.kind]+" · "+r.id,fmt(r.selectedLast24h)+" / "+fmt(r.selectedLast48h)]);}
   cards.push(card("Kiválasztott legerősebb szabály · 24 / 48 óra",ruleRows.length?ruleRows:[["Engedélyezett szabály","Nincs"]],["Csak a kiválasztott próbaművelet szabályának számlálója; nem az összes egyezés."]));
  }
  const quota=d.sharedSamplingQuota,quotaRows=[];
  for(const [key,label] of [["lastMinute","Utolsó perc"],["last24h","Utolsó 24 óra"]]){const q=quota?.[key];quotaRows.push([label,fmt(q?.used)+" / "+fmt(q?.limit)+" · maradt: "+(d.complete?fmt(q?.remaining):"Ismeretlen")]);}
  cards.push(card("Megosztott helyi mintavételi keret",quotaRows,["A saját és közös bot helyi mintavételi nyugtáit együtt számolja; nem Twitch- vagy Cloudflare-kvóta."]));
  if(Array.isArray(d.releases)&&d.releases.length<=20&&uint(d.omittedReleases)){const rows=[];for(const r of d.releases)if(validVersion(r?.activationVersion)&&validVersion(r?.draftRevision)&&validCounts(r?.windows?.last24h)&&validCounts(r?.windows?.last48h))rows.push(["Aktiválás "+fmt(r.activationVersion)+" · piszkozat "+fmt(r.draftRevision),fmt(r.windows.last24h.total)+" / "+fmt(r.windows.last48h.total)]);cards.push(card("Kiadásonkénti közös nyugták · 24 / 48 óra",rows.length?rows:[["Nyugta","Nincs"]],["További, kihagyott kiadások: "+fmt(d.omittedReleases)]));}
  managedResults.append(...cards);managedStatus.textContent=d.complete?"Helyi próbaminta lekérve. Frissítés csak a gomb megnyomásával.":"Korlátozott helyi próbaminta lekérve. Nincs teljes megfigyelési bizonyíték.";
 }
 let moderationEpoch=0;
 const invalidateModeration=()=>{
  if(!workspaceInvalidated&&!managedRefresh.disabled&&!managedResults.childElementCount)return;
  moderationEpoch++;managedResults.replaceChildren();managedStatus.textContent=workspaceInvalidated?accessMessage:"A moderációs minta új lekérést igényel.";managedRefresh.disabled=workspaceInvalidated;managedResults.removeAttribute("aria-busy");
 };
 // Soft same-workspace changes allow another explicitly requested report.
 // Hard invalidation clears both reports and disables their detached handlers,
 // including a response whose JSON is still being decoded. Never reauthorize
 // from a delayed status event, never automatically retry a read.
 const invalidateReports=()=>{invalidateHealth();invalidateModeration();};
 const lockReports=()=>{if(workspaceInvalidated)return;workspaceInvalidated=true;invalidateReports();};
 function accessDenied(response){
  if(![401,403].includes(response.status))return false;
  lockReports();document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return true;
 }
 window.addEventListener("pagehide",lockReports);
 document.addEventListener("chatbot-workspace-invalidated",lockReports);
 for(const type of ["managed-command-state-changed","chatbot-status","managed-registration-recovery-started","managed-registration-recovery-finished"])document.addEventListener(type,()=>{if(!workspaceInvalidated)invalidateReports();});
 managedRefresh.onclick=async()=>{
  if(workspaceInvalidated||managedRefresh.disabled)return;const epoch=++moderationEpoch;managedRefresh.disabled=true;managedResults.replaceChildren();managedResults.setAttribute("aria-busy","true");managedStatus.textContent="Központi próbaminta lekérése…";
  try{const response=await fetch("/api/admin/chatbot/managed-moderation-diagnostics",{credentials:"same-origin",cache:"no-store"});if(epoch!==moderationEpoch||workspaceInvalidated)return;if(accessDenied(response))return;if(!response.ok)throw Error("unavailable");const data=await response.json();if(epoch!==moderationEpoch||workspaceInvalidated)return;renderManaged(data);}
  catch{if(epoch!==moderationEpoch||workspaceInvalidated)return;managedResults.replaceChildren();managedStatus.textContent="A központi moderációs minta most nem érhető el. Ellenőrizd a bejelentkezést, vagy próbáld később újra.";}
  finally{if(epoch===moderationEpoch&&!workspaceInvalidated){managedRefresh.disabled=false;managedResults.removeAttribute("aria-busy");}}
 };
})();
