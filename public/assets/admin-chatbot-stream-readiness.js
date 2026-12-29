(()=>{"use strict";
const host=document.getElementById("bot-health-panel");
const anchor=host||document.querySelector("[data-managed-provider-source]")||document.querySelector("[data-subathon-event]")||document.getElementById("commands")||document.getElementById("tenant-command-list")||document.querySelector("main");if(!anchor)return;
const panel=document.createElement("section");panel.dataset.managedStreamReadiness="true";panel.className="creator-quote-library";
panel.innerHTML='<details><summary>Stream · saját készenléti ellenőrzés</summary><p>Egyetlen privát, helyi ellenőrzés. Nem küld Twitch-üzenetet, nem hoz létre kapcsolatot vagy riasztást, és nem bizonyítja az OBS tényleges megjelenítését.</p><button type="button" data-load>Ellenőrzés</button><p role="status" data-status>Még nincs betöltve.</p><dl data-result hidden></dl><ul data-sources hidden></ul><section data-guide hidden aria-label="Vezetett beüzemelési ellenőrzés"></section></details>';
if(host||anchor.matches("main"))anchor.append(panel);else anchor.before(panel);
const $=s=>panel.querySelector(s),details=$("details"),load=$("[data-load]"),status=$("[data-status]"),result=$("[data-result]"),list=$("[data-sources]"),guide=$("[data-guide]");
const types=["channel.follow","channel.subscribe","channel.subscription.gift","channel.cheer","channel.raid"],labels=["Követés","Feliratkozás","Ajándék feliratkozás","Bits","Raid"],states=["not_subscribed","submitted","matched","uncertain","blocked","revoked","delete_pending","deleted","absent","disabled","unavailable"],stateLabel={not_subscribed:"Nincs kapcsolat",submitted:"Visszaigazolásra vár",matched:"Egyező Twitch-igazolás",uncertain:"Bizonytalan",blocked:"Blokkolt",revoked:"Visszavont",delete_pending:"Törlés függőben",deleted:"Törölve",absent:"Nincs kapcsolat",disabled:"Kikapcsolt",unavailable:"Nem ellenőrizhető"};
const exact=(d,k)=>d&&typeof d==="object"&&!Array.isArray(d)&&Object.keys(d).sort().join(",")===[...k].sort().join(",");
const boolNull=x=>x===null||typeof x==="boolean",int=(x,a,b)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=a&&x<=b;
const nativeTypes=["stream.online","stream.offline"],nativeLabels=["Adásindítási chatválasz","Adászárási chatválasz"],nativeStates={ready:"Helyi függőség igazolt",disabled:"Kapu kikapcsolt",registration_not_ready:"Saját botregisztráció nem igazolt",dependency_not_verified:"Natív eseménykapcsolat vagy séma nem igazolt",unavailable:"Nem ellenőrizhető"};
const validNative=n=>exact(n,["draftRevision","rows"])&&(n.draftRevision===null||int(n.draftRevision,1,1000000000))&&Array.isArray(n.rows)&&n.rows.length===2&&n.rows.every((r,i)=>exact(r,["type","state"])&&r.type===nativeTypes[i]&&Object.hasOwn(nativeStates,r.state));
function valid(d){return exact(d,["code","sources","overlayToken","chat","timerRuntime","nativeChatFlows","receipts24h","displayProof","checkedAtMs"])&&d.code==="ok"&&validNative(d.nativeChatFlows)&&d.displayProof==="not_measured"&&int(d.checkedAtMs,0,8640000000000000)&&Array.isArray(d.sources)&&d.sources.length===5&&d.sources.every((x,i)=>exact(x,["type","state","sourceActive","alertActive"])&&x.type===types[i]&&states.includes(x.state)&&boolNull(x.sourceActive)&&boolNull(x.alertActive))&&["active","absent","revoked","expired","disabled","unavailable"].includes(d.overlayToken)&&exact(d.chat,["localRegistration","activation","activeRevision"])&&["verified","not_verified","absent","unavailable"].includes(d.chat.localRegistration)&&["active","paused","unavailable"].includes(d.chat.activation)&&(d.chat.activeRevision===null||int(d.chat.activeRevision,1,1000000000))&&["ready","not_active","disabled"].includes(d.timerRuntime)&&(d.receipts24h===null||int(d.receipts24h,0,500));}
let epoch=0,timer=0,inflight=false,deadline=0;
const DEST={
 overview:{selector:'#managed-registration-panel:not([hidden]),#bot-managed-readiness,#tenant-channel',tab:'bot-overview-tab'},
 commands:{selector:'#managed-draft-compatibility:not([hidden]),#draft-indicator',tab:'bot-commands-tab'},
 timers:{selector:'#timerStates,#tenant-timer-list',tab:'bot-timers-tab'},
 sources:{selector:'[data-managed-provider-source]',tab:'bot-events-tab'},
 token:{selector:'[data-managed-o-b-s-token]',tab:'bot-overlays-tab'},
 simulation:{selector:'#result-command,#tenant-sim-result-command,#message,#tenant-sim-message'},
 preview:{selector:'[data-detached-alert-preview]',tab:'bot-overlays-tab'},
};
// Navigation only. Never invoke the destination's read, create, simulate,
// confirm, activation, real OBS test, or mutation controls.
function go(destination,type){
 const dest=DEST[destination],target=dest&&document.querySelector(dest.selector);if(!target?.isConnected){status.textContent="Ez a felület itt nem érhető el. Nyisd meg a Chatbot Studio megfelelő nézetét.";return false;}
 const group=target.closest('[id^="bot-"][id$="-panel"]');
 const tab=document.getElementById(group?group.id.replace(/-panel$/u,'-tab'):dest.tab??'');
 if(tab?.matches('button[role="tab"]'))tab.click();
 else if(tab?.matches('a[href^="#"]')){const hash=tab.getAttribute('href');if(group&&hash==='#'+group.id&&location.hash!==hash)history.pushState(null,'',hash);}
 const disclosure=target.matches('details')?target:target.querySelector(':scope > details');if(disclosure)disclosure.open=true;
 if(destination==='sources'&&types.includes(type)){const select=target.querySelector('[data-type]'),proof=target.querySelector('[data-proof]');if(select&&!select.disabled&&(!proof||proof.hidden)&&select.value!==type&&[...select.options].some(o=>o.value===type)){select.value=type;select.dispatchEvent(new Event('change',{bubbles:true}));}}
 // Open only ancestor disclosures, never click consent/submit controls.
 for(let parent=target.parentElement;parent;parent=parent.parentElement)if(parent.matches('details'))parent.open=true;
 let focus=disclosure?.querySelector(':scope > summary')??(target.matches('input,select,button,a[href],summary,[tabindex]')?target:target.querySelector('h2,h3,summary'))??target;
 if(focus.matches(':disabled'))focus=target.closest('section')?.querySelector('h2,h3,summary')??group??target;
 if(!focus.matches('input,select,button,a[href],summary,[tabindex]'))focus.tabIndex=-1;
 focus.focus();focus.scrollIntoView?.({block:'nearest'});return true;
}
function act(label,destination,type){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.destination=destination;if(type)b.dataset.sourceType=type;const e=epoch;b.onclick=()=>{if(e!==epoch||!details.open||document.hidden||performance.now()>=deadline){clear("Az ellenőrzés lejárt. Új lekérés szükséges.");return;}if(go(destination,type))clear("Visszatéréskor kérj új, friss ellenőrzést.");};return b;}
function row(text,button){const li=document.createElement('li');const p=document.createElement('p');p.textContent=text;li.append(p);if(button)li.append(button);return li;}
function sourceAdvice(x,token){
 if(x.state==='uncertain')return 'Bizonytalan korábbi művelet. Ne hozd létre újra. Csak az eseménykapcsolat friss állapotát ellenőrizd; a függő művelet várakozási idejének lejárta után is csak az ott engedélyezett egyeztetést végezd.';
 if(x.state==='submitted')return 'A Twitch visszaigazolása még várható. Ne ismételd meg a létrehozást; ellenőrizd a függő kapcsolatot.';
 if(x.state==='delete_pending')return 'Törlés igazolására vár. Ne hozz létre új kapcsolatot az igazolt lezárásig.';
 if(x.state==='blocked')return 'Ellentmondó kapcsolat vagy igazolás. Ne ismételj műveletet; a saját csatorna és a kapcsolati állapot ellenőrzése szükséges.';
 if(['disabled','unavailable'].includes(x.state))return 'Nem igazolt vagy kikapcsolt képesség. Új jogosultság vagy új kapcsolat helyett először a helyi állapotot ellenőrizd.';
 if(['not_subscribed','revoked','deleted','absent'].includes(x.state))return 'Nincs aktuális saját kapcsolat. Az eseményfelületen ellenőrizd a jogosultságot és az elérhető külön műveleteket.';
 if(x.state==='matched'&&x.sourceActive!==true)return 'A tárolt igazolás egyezik, de a jelenlegi saját forrás nem igazolt aktív. Ellenőrizd az aktuális csatornakapcsolatot, engedélyt és kapcsolatgenerációt; ne hozz létre újra vakon.';
 if(x.alertActive===null)return 'Az OBS-engedély nem ellenőrizhető; új kapcsolat vagy riasztás helyett kérj ellenőrzést.';
 if(x.alertActive===false)return token==='active'?'A forrás igazolt, de a saját OBS-értesítés külön nincs engedélyezve. Az eseményfelületen külön ellenőrizd.':'A forrás igazolt, de a saját OBS-értesítés nincs igazolva; előbb a saját OBS-forrást ellenőrizd.';
 return 'A helyi kapcsolat és az OBS-engedély rendben; ez még nem igazolja a természetes eseményt vagy a tényleges megjelenítést.';
}
function renderGuide(d){
 const heading=document.createElement('h3');heading.textContent='Vezetett ellenőrzés · következő biztonságos lépések';
 const intro=document.createElement('p');intro.textContent='Csak a meglévő kezelőfelületekre vezetünk. A gombok nem csatlakoztatnak fiókot, nem indítanak tesztet vagy éles riasztást, és nem mentenek beállítást. A folyamatban lévő vagy megerősítésre váró kapcsolati műveletet nem szakítjuk meg; ilyenkor az eseményt kézzel válaszd ki. Visszatéréskor kérj új ellenőrzést.';
 const steps=document.createElement('ol');
 const a=[];if(d.chat.localRegistration!=='verified')a.push(row('A központi bot helyi regisztrációja nem igazolt. Ellenőrizd a saját csatornát, aktuális engedélyt és moderátori állapotot; a helyi adatból nem állapítható meg, melyik hiányzik.',act('Közös bot csatornakapcsolata','overview')));
 if(d.chat.activation!=='active'||d.chat.activeRevision===null)a.push(row(d.chat.activation==='paused'?'A parancskiadás szünetel. Vizsgáld meg a mentett kiadást; ne aktiváld automatikusan.':'Nincs igazolt aktív kiadás. Ellenőrizd a piszkozat és a mentett kiadás különbségét.',act('Parancskiadás ellenőrzése','commands')));
 if(d.timerRuntime!=='ready')a.push(row('Az időzítő runtime nem igazolt aktív. Ellenőrizd az időzítők saját állapotát, az aktív kiadást és a külön képességkaput.',act('Időzítők ellenőrzése','timers')));
 if(d.overlayToken!=='active')a.push(row('Nincs igazolt érvényes saját OBS-forrás. A meglévő kapcsolatot ellenőrizd; ne adj ki vagy cserélj automatikusan titkos URL-t.',act('Saját OBS-forrás ellenőrzése','token')));
 if(!a.length)a.push(row('A központi bot, kiadás, időzítő runtime és saját OBS-token helyi állapota rendben. Ez nem igazol tényleges chatküldést, időzítőfutást vagy külön moderátori ellenőrzést. A jogosultságok és aktuális kiadás részletei a meglévő kapcsolatfelületen érhetők el.',act('Közös bot csatornakapcsolata','overview')));
 const base=row('Kapcsolat, kiadás és saját OBS-forrás');const need=document.createElement('ul');need.append(...a);base.append(need);steps.append(base);
 const n=d.sources.filter(x=>x.state==='matched'&&x.sourceActive===true&&x.alertActive===true).length;
 const events=row('Saját eseménykapcsolatok: '+n+'/5 helyileg egyező, aktív és OBS-engedélyezett.');const eventsList=document.createElement('ul');
 for(let i=0;i<d.sources.length;i++){const x=d.sources[i];eventsList.append(row(labels[i]+': '+sourceAdvice(x,d.overlayToken),act(labels[i]+' · eseménykapcsolat megnyitása','sources',x.type)));}events.append(eventsList);steps.append(events);
 steps.append(row('Parancspróba: válassz egy létező saját parancsot vagy mintaszöveget a jelenlegi (akár mentetlen) piszkozat szimulátorában. A próba szintetikus, nem az aktív kiadás bizonyítéka és nem küld Twitch-üzenetet.',act('Helyi parancsszimulátor megnyitása','simulation')));
 steps.append(row('Értesítéspróba: a leválasztott vizuális minta csak ezen az adminoldalon jelenik meg, nincs hang, OBS-kézbesítés vagy Twitch-esemény. Külön indítsd, ha szeretnéd.',act('Leválasztott vizuális próba megnyitása','preview')));
 steps.append(row('Valós megjelenés: természetes esemény észlelése és tényleges OBS-megjelenítés külön bizonyíték. A nulla nyugta önmagában nem hibajelzés, nem történeti nulla és nem bizonyít működő OBS-kijelzést.'));
 guide.replaceChildren(heading,intro,steps);guide.hidden=false;
}
function clear(message){epoch++;clearTimeout(timer);inflight=false;deadline=0;result.hidden=list.hidden=guide.hidden=true;result.replaceChildren();list.replaceChildren();guide.replaceChildren();status.textContent=message;load.disabled=false;}
function pair(name,value){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=name;dd.textContent=value;result.append(dt,dd);}
function render(d){
 result.replaceChildren();list.replaceChildren();
 pair("Ellenőrzés időpontja (budapesti idő)",new Date(d.checkedAtMs).toLocaleString("hu-HU",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}));
 pair("Központi bot helyi regisztráció",({verified:"Igazolt",not_verified:"Nem igazolt",absent:"Nincs",unavailable:"Nem ellenőrizhető"})[d.chat.localRegistration]);
 pair("Bot parancskiadás",({active:"Aktív",paused:"Szünetel",unavailable:"Nem aktív / nem ellenőrizhető"})[d.chat.activation]+(d.chat.activeRevision===null?"":" · v"+d.chat.activeRevision));
 pair("Időzítő runtime",({ready:"Engedélyezett és aktív kiadás",not_active:"Kapu engedélyezve, de nincs aktív kiadás",disabled:"Kikapcsolt"})[d.timerRuntime]);
 for(const [i,row] of d.nativeChatFlows.rows.entries())pair(nativeLabels[i],nativeStates[row.state]+" · külön natív közösbot-függőség, nem OBS-engedély vagy küldési bizonyíték");
 pair("Saját OBS-token",({active:"Érvényes",absent:"Nincs",revoked:"Visszavont",expired:"Lejárt",disabled:"Kikapcsolt",unavailable:"Nem ellenőrizhető"})[d.overlayToken]);
 pair("Természetes esemény fogadva és sorba állítva (24 óra)",d.receipts24h===null?"Nem ellenőrizhető":String(d.receipts24h));
 pair("Tényleges OBS-megjelenítés","Nem mért");
 for(let i=0;i<d.sources.length;i++){const x=d.sources[i],li=document.createElement("li");li.textContent=labels[i]+": "+stateLabel[x.state]+" · saját forrás "+(x.sourceActive===null?"nem ellenőrizhető":x.sourceActive?"aktív":"nem aktív")+" · OBS "+(x.alertActive===null?"nem ellenőrizhető":x.alertActive?"engedélyezve":"nem aktív");list.append(li);}
 renderGuide(d);result.hidden=list.hidden=false;status.textContent="A saját készenléti állapot ellenőrizve. Több helyi pillanatfelvétel, nem tényleges adásteszt.";
}
load.onclick=async()=>{if(inflight||document.hidden||!details.open)return;clear("Saját állapot ellenőrzése…");const e=++epoch;inflight=true;load.disabled=true;try{const r=await fetch("/api/admin/chatbot/managed-stream-readiness",{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error"});if(!r.ok)throw Error();const d=await r.json();if(epoch!==e)return;if(!valid(d))throw Error();deadline=performance.now()+30000;render(d);inflight=false;load.disabled=false;timer=setTimeout(()=>clear("Az ellenőrzés lejárt. Új lekérés szükséges."),30000);}catch{if(epoch===e)clear("Az állapot nem ellenőrizhető. Nincs automatikus ismétlés.");}};
details.addEventListener("toggle",()=>{if(!details.open)clear("Új ellenőrzés szükséges.");});document.addEventListener("visibilitychange",()=>{if(document.hidden)clear("A nézet inaktív.");});window.addEventListener("pagehide",()=>clear("A nézet bezárult."));document.addEventListener("chatbot-workspace-invalidated",()=>clear("A munkaterület megváltozott."));
})();
