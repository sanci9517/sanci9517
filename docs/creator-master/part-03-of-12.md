Warning: truncated output (original token count: 47484)
Total output lines: 861

### 63.0.2. Tételes szemantikai audit — első lezárt ellenőrzési köteg: ADM-001–ADM-013

Az alábbi **13/396 ID** leírását a 24.1, 49.1 és kapcsolódó 49.16–49.19 fejezetekkel összevetve rögzítjük az első tételes **tervbeli szerep- és negatívteszt-elvárás** egyeztetését. Ez **nem implementációs PASS**, és nem bizonyítja az egyes ID-k 10. fejezet szerinti teljes feature contractját.

| ID | Konkrét Admin-belépés | Kanonikus tulajdonos | Pozitív elvárás | Kritikus negatív elvárás | Függőség |
| --- | --- | --- | --- | --- | --- |
| ADM-001 | 49.1 / Admin shell | ADM | navigáció jogosultság szerint, kanonikus route | jogosulatlan menü/action szerveroldalon is tiltott | SEC-002, ADM-009 |
| ADM-002 | 49.1 / Áttekintés | ADM olvasási aggregáció | forrásmodulok állapotkártyái és frissessége | hibás/hiányzó forrás részleges állapot, nem kitalált érték | ADM-013 |
| ADM-003 | 49.1 / Gyorsműveletek | ADM navigáció; művelet a cél-domainben | gyorsművelet a megfelelő felületre vagy domain-actionre vezet | nincs párhuzamos CRUD vagy jogosultságkerülés | ADM-001, SEC-002 |
| ADM-004 | 49.1 / Teendők | ADM aggregált olvasási nézet | hibák és teendők a kanonikus forrásukra mutatnak | nem duplikált workflow-/notification-rekord | NTF-001, AUT-008 |
| ADM-005 | 49.1 / Aktivitás | audit-esemény gazdája SEC; ADM csak nézet | auditösszefoglaló idővel és forráshivatkozással | érzékeny auditadat nem látszik jogosulatlannak | SEC-010 |
| ADM-006 | 49.1 / Fejléc keresés | SEARCH | globális kereső/command palette belépési pont | keresési találat nem kerülhet jogosultságon kívülre | SEARCH-001, SEARCH-002 |
| ADM-007 | 49.1 / Profil és kijelentkezés | IDENTITY/SEC | session-profil és logout a kanonikus auth szolgáltatáson | lejárt session és jogosulatlan művelet blokkolt | SEC-001, SEC-002 |
| ADM-008 | 49.1 / Közös UI állapotok | ADM megosztott prezentáció | loading/empty/error/stale/success következetes | hiba nem látszik hamis sikernek; domain-adat nem duplikált | ADM-013 |
| ADM-009 | 49.1 / Navigáció és műveletek | ADM megjelenítés; SEC enforcement | menü/action láthatóság szerep szerint | kliensoldali elrejtés nem jogosít fel API-hívásra | SEC-002 |
| ADM-010 | 49.1 / Mobil Admin shell | ADM | mobil/tablet navigáció és fókuszkezelés használható | keskeny nézetben nincs elveszett főművelet | QA-005 |
| ADM-011 | 49.1 / Kontextuális súgó | HELP | súgó a megfelelő HELP rekordot nyitja | nem készül második onboarding-progress tároló | HELP-001, HELP-002 |
| ADM-012 | 49.1 / Értesítés belépési pont | NTF | összesítőből kanonikus értesítésre navigál | nincs külön Dashboard-értesítés-életciklus | NTF-001, NTF-002 |
| ADM-013 | 49.1 / Adatfrissesség | ADM megjelenítés; forrás domain | adat időbélyege, stale/partial és forrás státusz látható | elavult/hiányzó provideradat nem jelölhető frissnek | ADM-002 |

**Nyitott pontosítások a kötegen belül:**
- Az `ADM-005` leírásában szereplő `AUDIT` domain nem önálló, 24. fejezetbeli `AUDIT-NNN` ID-család; a tényleges audit esemény tulajdonosi szerződését a SEC-010 és az 5. fejezet között kell egyértelműsíteni. Ez **nem automatikusan új Admin-modul**.
- Az `ADM-007` IDENTITY/SEC hivatkozása külön domainnevet használ; a session és a profil egyértelmű forrását a kóddal, tárolóval és 49.19 beállítási felülettel még ellenőrizni kell.
- A 13 ID **fázisa, adat/API sémája, pozitív és negatív automatizált tesztje, runtime bizonyítéka és készültsége nincs tételesen igazolva**. Az ezekhez tartozó bizonyíték hiánya nyitott, nem PASS.
- A következő szemantikai köteg `WEB-001–WEB-032`; a további 383 ID ugyanilyen részletességű auditja hátravan.

### 63.0.3. Tételes szemantikai audit — WEB-001–WEB-032

A 24.2, 49.2 és a kapcsolódó domainhatárok összevetése alapján a **32 webes képesség mindegyikéhez** külön felhasználói eredményt, kanonikus adatgazdát, negatív elfogadási feltételt és ellenőrzendő függőséget rögzítünk. Az alábbi elvárások **tervbeli audit-hipotézisek és szerződésminimumok**; nem állítják, hogy a runtime vagy tesztkód ezeket már teljesíti.

| ID | Konkrét képesség / aloldal | Elsődleges owner | Pozitív elvárás | Kritikus negatív elvárás | Függőség |
| --- | --- | --- | --- | --- | --- |
| WEB-001 | Oldallista, létrehozás és szerkesztés | WEB page repository | oldal létrejön/listázható saját site-on | másik site oldalának módosítása tiltott | EDT-001, SEC-002 |
| WEB-002 | Slug, hierarchia, URL-változás | WEB route registry | ütközésmentes canonical URL | ütköző slug és ciklikus hierarchia elutasítva | WEB-012, WEB-013 |
| WEB-003 | Másolás, archiválás és törlés | WEB page lifecycle | másolat új ID-val, archív visszaállítható | használt oldal törlése függőségfigyelmeztetés nélkül tiltott | WEB-001, WEB-009 |
| WEB-004 | Draft/published snapshot | WEB publication | piszkozat nem módosítja az éles snapshotot | nem publikált tartalom nem kerül publikus válaszba | WEB-031, EDT-033 |
| WEB-005 | Preview link és hozzáférés | WEB preview authorization | jogosult felhasználó látja a draftot | lejárt/kiszivárgott preview link nem nyit privát adatot | SEC-002, WEB-031 |
| WEB-006 | Publikálás előtti validáció | WEB publish pipeline | hibalista és publish report megjelenik | hibás schema/hiányzó asset nem ad hamis sikert | WEB-006, RES-008 |
| WEB-007 | Publish/unpublish/rollback | WEB publication lifecycle | verziózott állapotváltás és visszaállítás | részleges hiba nem hagy inkonzisztens publikus snapshotot | WEB-004, QA-007 |
| WEB-008 | Revízió és diff | WEB revisions | visszakereshető szerző és változás | idegen site revíziója nem olvasható | EDT-029, SEC-002 |
| WEB-009 | Navigációs fa | WEB navigation | egy kanonikus menüfa renderelődik | ciklikus/hiányzó célú menüelem nem publikálható észrevétlenül | WEB-002, WEB-012 |
| WEB-010 | Header/footer globális layout | WEB layout; DSN design token | közös layout minden kijelölt oldalon érvényesül | globális módosítás nem írja felül titokban az oldal override-ot | DSN-001, WEB-010 |
| WEB-011 | Mobil menü és billentyűzet | WEB navigation UI | mobil/keyboard fókusz és menüzárás működik | csak hoverrel elérhető menüpont nem maradhat | QA-005, WEB-009 |
| WEB-012 | Publikus route és 404 | WEB route registry | ismeretlen útvonal valódi 404-et ad | privát/admin útvonal nem jelenik meg publikus oldalként | WEB-002, WEB-031 |
| WEB-013 | Redirect és broken-link | WEB redirect registry | átirányítás és hibás link riport | redirect loop és nyílt átirányítás blokkolt | WEB-012, SEO-001 |
| WEB-014 | Nyilvános kezdőlap | WEB renderer | publikált kezdőlap megjelenik | draft moduladat nem szivárog | WEB-004, WEB-031 |
| WEB-015 | Nyilvános live oldal | WEB renderer; LIV state | live/offline fallback és frissesség jelölve | stale adat nem látszik biztosan élőnek | LIV-001, LIV-002 |
| WEB-016 | Nyilvános adásrend | WEB route; SCH adatgazda | SCH-010 projekcióból események | második schedule adatforrás nem készül | SCH-010, WEB-031 |
| WEB-017 | Nyilvános VOD hub | WEB route; CNT adatgazda | CNT-020 publikált tartalmak megjelennek | draft/privát VOD nem listázódik | CNT-020, WEB-031 |
| WEB-018 | Creator bemutatkozás | WEB renderer; creator profile | publikált profil megjelenik | privát fiók-/profiladat nem szivárog | WEB-031 |
| WEB-019 | Közösségi oldal és CTA | WEB route; COM adatgazda | közösségi belépési pont a megfelelő modulhoz vezet | jogosultság nélküli közösségi tartalom nem látszik | COM-001, WEB-031 |
| WEB-020 | Kapcsolat és űrlap | WEB publikus route/page-binding; FORMS egyetlen submission- és consent-domain gazdája | publikált sémához kötött validált beküldés, scope-azonos idempotens siker és külön Admin inbox-visszajelzés | spam/CSRF/PII-szivárgás, cross-site hozzáférés és más scope-ba kulcs-újrafelhasználás blokkolt, általános 409 és változatlan adat/rate-limit | SEC-009, WEB-032 |
| WEB-021 | Creator Resources oldal | WEB route; RES asset owner | publikált erőforrások megjelennek | privát/lejárt asset nem tölthető le | RES-014, WEB-031 |
| WEB-022 | Link Hub | WEB route; link registry | érvényes publikus linkek elérhetők | veszélyes javascript URL és open redirect tiltott | WEB-032 |
| WEB-023 | Támogatási oldal | WEB route; SUP adatgazda | támogatási CTA a szolgáltatóhoz vezet | sikertelen fizetés nem jelölhető támogatásnak | SUP-001, INT-018 |
| WEB-024 | Szponzor/Press Kit | WEB route; CAM adatgazda | jóváhagyott media kit publikált | bizalmas deal/rate card nem jelenik meg engedély nélkül | CAM-001, WEB-031 |
| WEB-025 | Bolt/termékoldalak | WEB route; STO adatgazda | publikált termékadat és checkout link | nem elérhető termék vagy hibás ár nem vásárolható meg | STO-001, STO-005 |
| WEB-026 | Tagsági felület | WEB route; SUP entitlement | taghoz kötött hozzáférés ellenőrzött | kliensoldali paywall megkerülése nem engedélyezett | SUP-006, SEC-002 |
| WEB-027 | Esemény/blog/hírek/digitális termék | WEB routes; SCH/CNT/STO adatgazdák | publikált rekordok a saját útvonalon látszanak | nem készül párhuzamos üzleti tároló | SCH-010, CNT-020, STO-001 |
| WEB-028 | Hiba/maintenance/offline | WEB public fallback | használható, biztonságos hibaképernyő | stack trace vagy titok nem kerül a válaszba | OPS-008, SEC-011 |
| WEB-029 | Publikus keresés | WEB public search; SEARCH Admin index külön scope | csak publikus rekord kereshető | privát találat/snippet nem indexelhető | WEB-031, SEARCH-002 |
| WEB-030 | Cache és invalidáció | WEB cache lifecycle | publikálás után friss snapshot szolgálódik ki | unpublish után régi privát snapshot nem marad cache-ben | WEB-004, WEB-031 |
| WEB-031 | Published-only enforcement | WEB authorization/public projection | publikus API kizárólag publikált adatot ad | draft vagy másik site adata nem szivárog | SEC-002, WEB-004 |
| WEB-032 | Biztonságos renderer/embed | WEB renderer security | engedélyezett embed működik | XSS, script URL és nem engedélyezett iframe tiltott | SEC-009, EDT-034 |

**Keresztmodulú ütközések és nyitott döntések:**
- A `WEB-020` szerveroldali beküldési gazdája rögzített: a WEB birtokolja a publikus route/page-binding felületet, a FORMS az egyetlen submission-, consent-, inbox- és retention-domain; nincs második Editor/WEB tároló. A megőrzési idő a publikált Form-revízióhoz kötött. NTF csak külön konfigurált downstream fogyasztó lehet; CRM-be vagy értesítési kézbesítésbe nincs implicit továbbítás. A séma nélküli idempotencia-szerződés a globálisan egyedi submission ID-t adó UUIDv4 kulcsot, a teljes site/form/page/revision/payload/consent egyezéshez kötött retryt és a scope-ütközésre adott adatmentes 409-et írja elő; a kulcs önmagában nem hozzáférési jogosultság.
- A `WEB-029` publikus keresőindex és a `SEARCH` család Admin-keresője eltérő jogosultsági határt követel; közös infrastruktúra megengedett, de a privát rekordok publikus indexbe kerülése tiltott.
- A `WEB-025` és `WEB-026` oldalak csak a `STO` és `SUP` domain kanonikus termék-/entitlement-rekordját használhatják; nincs párhuzamos checkout vagy tagsági státusz.
- A `WEB-016` és `WEB-017` a `SCH-010`, illetve `CNT-020` publikált projekcióját fogyasztják; a Visual Editor csak elhelyezést és megjelenítést konfigurálhat.
- A 32 ID tételes **fázisa, pontos request/response schema, teljes jogosultsági mátrixa, teszt- és éles bizonyítéka még nyitott**. További követelmény- és kódvizsgálat szükséges.

**Haladás:** `ADM-001–013` és `WEB-001–032` = **45/396 ID** dokumentált, első körös tételes szemantikai elvárás-egyeztetés. **Nem** teljes feature-contract vagy implementációs PASS; a 351 további ID és a történeti forráshiány változatlanul nyitott.

### 63.0.4. Tételes Editor-audit — EDT-001–EDT-044 (követelmény- és kockázati mátrix)

A 24.3 fejezet **44 egyedi ID-ját** az Editor saját feladatkörei szerint, egyenkénti sorokban és **10 megosztott ellenőrzési szerződéscsaláddal** rendeltük el. A csoportszintű pozitív/negatív feltétel minden hozzátartozó sorra kötelező minimum; az egyes ID-k egyedi, futtatható tesztjét és kódhelyét még külön kell bizonyítani. Ez **nem 44 teljes szemantikai PASS**.

| ID | Megőrzött képesség | Admin-aloldal | Owner / adatgazda | Pozitív szerződésminimum | Kritikus negatív szerződésminimum | Függőség |
| --- | --- | --- | --- | --- | --- | --- |
| EDT-001 | Canonical Page Model schema/version. | Page Model / Commands | EDT Page Model és command pipeline | schema- és verzióhelyes, determinisztikus módosítás/undo | hibás node, ciklus, félbeszakadt batch vagy redo-korrupció nem menthető | EDT-001, EDT-003 |
| EDT-002 | Node IDs and parent/child invariants. | Page Model / Commands | EDT Page Model és command pipeline | schema- és verzióhelyes, determinisztikus módosítás/undo | hibás node, ciklus, félbeszakadt batch vagy redo-korrupció nem menthető | EDT-001, EDT-003 |
| EDT-003 | Command mutation pipeline. | Page Model / Commands | EDT Page Model és command pipeline | schema- és verzióhelyes, determinisztikus módosítás/undo | hibás node, ciklus, félbeszakadt batch vagy redo-korrupció nem menthető | EDT-001, EDT-003 |
| EDT-004 | Transaction/batch/rollback semantics. | Page Model / Commands | EDT Page Model és command pipeline | schema- és verzióhelyes, determinisztikus módosítás/undo | hibás node, ciklus, félbeszakadt batch vagy redo-korrupció nem menthető | EDT-001, EDT-003 |
| EDT-005 | Undo/redo history integrity. | Page Model / Commands | EDT Page Model és command pipeline | schema- és verzióhelyes, determinisztikus módosítás/undo | hibás node, ciklus, félbeszakadt batch vagy redo-korrupció nem menthető | EDT-001, EDT-003 |
| EDT-006 | Selection state synchronization. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-007 | Canvas viewport, zoom, pan and fit. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-008 | Canvas drag/drop. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-009 | Canvas resize/geometry constraints. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-010 | Alignment guides/snap/grid. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-011 | Reorder/reparent/duplicate/delete. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-012 | Layers tree expand/collapse. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-013 | Layers/canvas/Inspector selection sync. | Canvas / Layers | EDT UI state; Page Model csak commandon át | kijelölés, geometria és rétegfa konzisztens | zárolt elem, hibás parent vagy viewport-váltás nem sérti a dokumentumot | EDT-002, EDT-003, EDT-021 |
| EDT-014 | Layer rename/hide/lock and hierarchy. | Canvas / Layers / Inspector | EDT UI state; Page Model csak canonical commandon át | kijelölés, geometria és rétegfa konzisztens; palette beszúrás zárolt konténer mellé kerül; Layer visibility toggle a Canvas aktív breakpointjára írja a `element.visibility.set` property-t; kijelölt réteg billentyűzetes műveletgombokkal sorrendbe tehető, behúzható és kiemelhető, a műveletek a canonical history-parancsokon keresztül Undo/Redo-val kezelhetők | zárolt node gyereklistáját add/delete/reparent/reorder/duplicate/group/ungroup parancs sem változtathatja meg; zárolt vagy érvénytelen hierarchia-művelet nem aktiválható; visibility Save nem módosíthat publikált kimenetet Publish előtt, és a public renderernek a published visibility-t kell követnie | EDT-002, EDT-003, EDT-021 |
| EDT-015 | Element/Block Library and search. | Block Library / Canvas | EDT block registry; adatforrás a saját domainben | érvényes komponens beilleszthető és megjeleníthető | ismeretlen blokk vagy privát domainadat nem kerülhet publikálásba | EDT-001, RES-010, WEB-031 |
| EDT-016 | Section/Container/Stack/Row/Columns/Grid. | Block Library / Canvas | EDT block registry; adatforrás a saját domainben | érvényes komponens beilleszthető és megjeleníthető | ismeretlen blokk vagy privát domainadat nem kerülhet publikálásba | EDT-001, RES-010, WEB-031 |
| EDT-017 | Text/Heading/Link/Button/Icon/Divider/Spacer. | Block Library / Canvas | EDT block registry; adatforrás a saját domainben | érvényes komponens beilleszthető és megjeleníthető | ismeretlen blokk vagy privát domainadat nem kerülhet publikálásba | EDT-001, RES-010, WEB-031 |
| EDT-018 | Image/Video/Embed/List/Card/Badge. | Block Library / Canvas | EDT block registry; adatforrás a saját domainben | érvényes komponens beilleszthető és megjeleníthető | ismeretlen blokk vagy privát domainadat nem kerülhet publikálásba | EDT-001, RES-010, WEB-031 |
| EDT-019 | Table/Accordion/Tabs/Form capability. | Block Library / Canvas | EDT block registry; adatforrás a saját domainben | érvényes komponens beilleszthető és megjeleníthető | ismeretlen blokk vagy privát domainadat nem kerülhet publikálásba | EDT-001, RES-010, WEB-031 |
| EDT-020 | Dynamic Sanci block configuration. | Block Library / Canvas | EDT block registry; adatforrás a saját domainben | érvényes komponens beilleszthető és megjeleníthető | ismeretlen blokk vagy privát domainadat nem kerülhet publikálásba | EDT-001, RES-010, WEB-031 |
| EDT-021 | Inspector Property Registry. | Inspector / Responsive | EDT property registry; DSN tokenhivatkozás | feloldott érték és override egyértelmű | érvénytelen property vagy hibás breakpoint-öröklés nem írható | EDT-021, DSN-001 |
| EDT-022 | Inspector schema validation and control types. | Inspector / Responsive | EDT property registry; DSN tokenhivatkozás | feloldott érték és override egyértelmű | érvénytelen property vagy hibás breakpoint-öröklés nem írható | EDT-021, DSN-001 |
| EDT-023 | Inspector resolved viewport value. | Inspector / Responsive | EDT property registry; DSN tokenhivatkozás | feloldott érték és override egyértelmű | érvénytelen property vagy hibás breakpoint-öröklés nem írható | EDT-021, DSN-001 |
| EDT-024 | Responsive override/inheritance/reset. | Inspector / Responsive | EDT property registry; DSN tokenhivatkozás | feloldott érték és override egyértelmű | érvénytelen property vagy hibás breakpoint-öröklés nem írható | EDT-021, DSN-001 |
| EDT-025 | Responsive desktop/tablet/mobile preview. | Inspector / Responsive | EDT property registry; DSN tokenhivatkozás | feloldott érték és override egyértelmű | érvénytelen property vagy hibás breakpoint-öröklés nem írható | EDT-021, DSN-001 |
| EDT-026 | Responsive visibility/order/column changes. | Inspector / Responsive | EDT property registry; DSN tokenhivatkozás | feloldott érték és override egyértelmű | érvénytelen property vagy hibás breakpoint-öröklés nem írható | EDT-021, DSN-001 |
| EDT-027 | Dirty state and explicit Save Draft. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-028 | Save/reload round-trip. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-029 | Revision conflict recovery. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-030 | In-flight edit preservation during save. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-031 | Network failure/retry/local recovery. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-032 | Preview without publishing. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-033 | Explicit publish separate from save. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-034 | Public renderer parity with Editor preview. | Mentés / Preview / Publish | EDT draft UI és WEB publication lifecycle | draft round-trip, preview és explicit publish elkülönül | stale revision, timeout vagy mentés közbeni edit nem veszhet el és nem publikálódhat véletlenül | WEB-004, WEB-007, EDT-029 |
| EDT-035 | Mobile Editor action bar/safe area. | Mobil / Accessibility | EDT UI | mobil és billentyűzetes feladatút használható | fókuszvesztés, hozzáférhetetlen művelet és rejtett adatvesztés tiltott | QA-005, EDT-003 |
| EDT-036 | Mobile Layers/Inspector panel switching. | Mobil / Accessibility | EDT UI | mobil és billentyűzetes feladatút használható | fókuszvesztés, hozzáférhetetlen művelet és rejtett adatvesztés tiltott | QA-005, EDT-003 |
| EDT-037 | Keyboard-accessible canvas alternatives. | Mobil / Accessibility | EDT UI | mobil és billentyűzetes feladatút használható | fókuszvesztés, hozzáférhetetlen művelet és rejtett adatvesztés tiltott | QA-005, EDT-003 |
| EDT-038 | Copy/paste and multi-select where enabled. | Mobil / Accessibility | EDT UI | mobil és billentyűzetes feladatút használható | fókuszvesztés, hozzáférhetetlen művelet és rejtett adatvesztés tiltott | QA-005, EDT-003 |
| EDT-039 | Page-level interaction/action schema registry for Editor-configured page behavior; not the automation engine action catalog. | Oldalinterakció / Mozgás | EDT page action schema; AUT workflow külön | engedélyezett oldalinterakció és reduced-motion működik | tiltott script/action vagy kötelező animáció nem futhat | WEB-032, QA-005 |
| EDT-040 | Motion/reduced-motion behavior. | Oldalinterakció / Mozgás | EDT page action schema; AUT workflow külön | engedélyezett oldalinterakció és reduced-motion működik | tiltott script/action vagy kötelező animáció nem futhat | WEB-032, QA-005 |
| EDT-041 | Empty-project onboarding and template start. | Onboarding / Helyreállítás | EDT UI; HELP onboarding tartalom | új és hibás projektből biztonságos folytatás | sablonindítás vagy retry nem írhat felül nem mentett munkát | HELP-002, EDT-031 |
| EDT-042 | Editor error recovery and no-data-loss guard. | Onboarding / Helyreállítás | EDT UI; HELP onboarding tartalom | új és hibás projektből biztonságos folytatás | sablonindítás vagy retry nem írhat felül nem mentett munkát | HELP-002, EDT-031 |
| EDT-043 | Advanced Rich Text editor and structured inline/block content; planned after the 1.0 plain-text baseline, gated by schema, safe renderer, accessibility and round-trip tests. | Rich Text — 1.0 utáni | EDT text schema; WEB safe renderer | strukturált rich text round-trip és akadálymentes render | HTML/XSS vagy inkompatibilis migráció nem fogadható el | EDT-001, WEB-032, QA-005 |
| EDT-044 | Per-user Editor workspace preferences (viewport, panel layout, grid and favorites) stored outside the site Page Model. | Editor személyes munkaterület | felhasználói Editor-preferenciák; nem Page Model | panel/grid/favorites személyenként visszatölt | egy felhasználó preferenciája nem módosíthatja a publikus oldalt | ADM-007, EDT-001 |

**Ellenőrzés során azonosított kiemelt kockázatok:**
- `EDT-003–005`: az undo/redo nem lehet csak vizuális trükk; minden módosítás a kanonikus Page Model command-útján halad.
- `EDT-020`: a dinamikus stream, schedule, content, shop és membership blokk nem másolja a forrásdomain rekordjait.
- `EDT-027–034`: Save Draft, Preview és Publish három külön állapot; race, stale revision és rollback negatív teszt kötelező.
- `EDT-037`, `EDT-040`: billentyűzetes alternatíva és reduced-motion önálló, ellenőrizhető elfogadási feltétel.
- `EDT-039`: az oldalinterakciók schema-regisztere nem azonos a 49.14 automatizációs motorral.
- `EDT-043`: rich text a dokumentált 1.0 plain-text alap után tervezett, nem igazoltan kész.
- `EDT-044`: felhasználói Editor-preferenciák nem kerülhetnek a publikált Page Modelbe.

**Haladás:** első körös, egyedi soros szerep-/kockázati egyeztetés **89/396** (`ADM 13 + WEB 32 + EDT 44`). A 307 további ID, az egyedi request/response/permission/phase/teszt bizonyíték és a hiányzó történeti forrás továbbra is nyitott. **Kapustátusz: IN PROGRESS / NOT PASS.**

### 63.0.5. Tételes besorolás és kockázati szerződés — DSN-001–018, RES-001–016, INT-001–021

A 24.4–24.6 fejezet **55 egyedi ID-ját** a 49.3, 49.4 és 49.7 kanonikus modulokhoz rendeltük. A táblázat minden ID-nál megőrzi az eredeti képességnevet, és rögzíti a minimális pozitív/negatív szerződést, adatgazdát és függőséget. A közös szerződéscsaládok nem helyettesítik az egyedi futtatható tesztet, API-sémát, permission-mátrixot vagy implementációs bizonyítékot.

| ID | Képesség | Admin-belépés | Kanonikus adatgazda | Pozitív minimum | Negatív minimum | Függőség |
| --- | --- | --- | --- | --- | --- | --- |
| DSN-001 | Global design token schema. | 49.3 / Brand Kit és tokenek | DSN design registry; font asset ID a RES-ben | változás preview, verzió és használati hatás alapján látszik | globális token módosítása nem törölhet lokális override-ot vagy használatban lévő fontot | RES-013, EDT-024 |
| DSN-002 | Token editor and live preview. | 49.3 / Brand Kit és tokenek | DSN design registry; font asset ID a RES-ben | változás preview, verzió és használati hatás alapján látszik | globális token módosítása nem törölhet lokális override-ot vagy használatban lévő fontot | RES-013, EDT-024 |
| DSN-003 | Token usage/dependency map. | 49.3 / Brand Kit és tokenek | DSN design registry; font asset ID a RES-ben | változás preview, verzió és használati hatás alapján látszik | globális token módosítása nem törölhet lokális override-ot vagy használatban lévő fontot | RES-013, EDT-024 |
| DSN-004 | Global change diff and rollback. | 49.3 / Brand Kit és tokenek | DSN design registry; font asset ID a RES-ben | változás preview, verzió és használati hatás alapján látszik | globális token módosítása nem törölhet lokális override-ot vagy használatban lévő fontot | RES-013, EDT-024 |
| DSN-005 | Theme and brand presets. | 49.3 / Brand Kit és tokenek | DSN design registry; font asset ID a RES-ben | változás preview, verzió és használati hatás alapján látszik | globális token módosítása nem törölhet lokális override-ot vagy használatban lévő fontot | RES-013, EDT-024 |
| DSN-006 | Responsive defaults and breakpoint tokens. | 49.3 / Brand Kit és tokenek | DSN design registry; font asset ID a RES-ben | változás preview, verzió és használati hatás alapján látszik | globális token módosítása nem törölhet lokális override-ot vagy használatban lévő fontot | RES-013, EDT-024 |
| DSN-007 | Typography/font registry. | 49.3 / Brand Kit és tokenek | DSN design registry; font asset ID a RES-ben | változás preview, verzió és használati hatás alapján látszik | globális token módosítása nem törölhet lokális override-ot vagy használatban lévő fontot | RES-013, EDT-024 |
| DSN-008 | Site template library. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-009 | Page template library. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-010 | Section template library. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-011 | Component template library. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-012 | Reusable component/symbol master-instance. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-013 | Variants, slots and explicit overrides. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-014 | Design/template/component versioning, compatibility and migration; excludes AI prompt/template versioning. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-015 | Template import/export. | 49.3 / Sablonok és közös komponensek | DSN template/component registry; WEB/EDT fogyasztó | sablon, instance, verzió és export kompatibilisen újrahasznosítható | nem kompatibilis migráció vagy globális felülírás nem okozhat néma adatvesztést | EDT-001, WEB-008 |
| DSN-016 | Button Registry and global button styles. | 49.3 / Gombok, ikonok, piactér | DSN stílus és szemantika; RES ikon asset; MKT piactér | egységes registry és hivatkozás működik | ikon-/komponensduplikáció vagy ellenőrizetlen külső sablon nem aktiválódhat | RES-011, MKT-001 |
| DSN-017 | Icon/action registry linkage. | 49.3 / Gombok, ikonok, piactér | DSN stílus és szemantika; RES ikon asset; MKT piactér | egységes registry és hivatkozás működik | ikon-/komponensduplikáció vagy ellenőrizetlen külső sablon nem aktiválódhat | RES-011, MKT-001 |
| DSN-018 | Future community/marketplace templates. | 49.3 / Gombok, ikonok, piactér | DSN stílus és szemantika; RES ikon asset; MKT piactér | egységes registry és hivatkozás működik | ikon-/komponensduplikáció vagy ellenőrizetlen külső sablon nem aktiválódhat | RES-011, MKT-001 |
| RES-001 | Canonical asset registry and IDs. | 49.4 / Asset-regiszter és feltöltés | RES asset ID/meta D1 és bináris R2 | validált feltöltés feldolgozható, visszakereshető | hibás MIME, túlméret, félbeszakadt feltöltés nem ad kész assetet | SEC-002, RES-012 |
| RES-002 | R2 binary storage and D1 metadata. | 49.4 / Asset-regiszter és feltöltés | RES asset ID/meta D1 és bináris R2 | validált feltöltés feldolgozható, visszakereshető | hibás MIME, túlméret, félbeszakadt feltöltés nem ad kész assetet | SEC-002, RES-012 |
| RES-003 | Upload validation/progress/cancel/retry. | 49.4 / Asset-regiszter és feltöltés | RES asset ID/meta D1 és bináris R2 | validált feltöltés feldolgozható, visszakereshető | hibás MIME, túlméret, félbeszakadt feltöltés nem ad kész assetet | SEC-002, RES-012 |
| RES-004 | Image preview/thumbnail/variant, crop/resize and optimization pipeline. | 49.4 / Asset-regiszter és feltöltés | RES asset ID/meta D1 és bináris R2 | validált feltöltés feldolgozható, visszakereshető | hibás MIME, túlméret, félbeszakadt feltöltés nem ad kész assetet | SEC-002, RES-012 |
| RES-005 | Search/filter/sort/pagination over the canonical asset registry only. | 49.4 / Könyvtár, jogok és életciklus | RES metadata, reference graph | keresés, licencek és usage map konzisztens | használt/privát asset nem törölhető vagy listázható jogosulatlanul | RES-001, WEB-031 |
| RES-006 | Asset-library collections/tags/folders; excludes content and product taxonomies. | 49.4 / Könyvtár, jogok és életciklus | RES metadata, reference graph | keresés, licencek és usage map konzisztens | használt/privát asset nem törölhető vagy listázható jogosulatlanul | RES-001, WEB-031 |
| RES-007 | Alt text/caption/license/source metadata. | 49.4 / Könyvtár, jogok és életciklus | RES metadata, reference graph | keresés, licencek és usage map konzisztens | használt/privát asset nem törölhető vagy listázható jogosulatlanul | RES-001, WEB-031 |
| RES-008 | Asset usage/reference map. | 49.4 / Könyvtár, jogok és életciklus | RES metadata, reference graph | keresés, licencek és usage map konzisztens | használt/privát asset nem törölhető vagy listázható jogosulatlanul | RES-001, WEB-031 |
| RES-009 | Replace/archive/delete/restore safety. | 49.4 / Könyvtár, jogok és életciklus | RES metadata, reference graph | keresés, licencek és usage map konzisztens | használt/privát asset nem törölhető vagy listázható jogosulatlanul | RES-001, WEB-031 |
| RES-010 | Editor asset picker. | 49.4 / Picker, ikon és font | RES registry; DSN csak brand/token-hivatkozás | Editor ugyanazt az asset ID-t választja ki | SVG/script, nem engedélyezett font vagy másolat registry nélkül tiltott | EDT-018, DSN-017 |
| RES-011 | Icon registry/search/category/preview. | 49.4 / Picker, ikon és font | RES registry; DSN csak brand/token-hivatkozás | Editor ugyanazt az asset ID-t választja ki | SVG/script, nem engedélyezett font vagy másolat registry nélkül tiltott | EDT-018, DSN-017 |
| RES-012 | SVG safety and sanitization. | 49.4 / Picker, ikon és font | RES registry; DSN csak brand/token-hivatkozás | Editor ugyanazt az asset ID-t választja ki | SVG/script, nem engedélyezett font vagy másolat registry nélkül tiltott | EDT-018, DSN-017 |
| RES-013 | Font registry/weight/style/fallback. | 49.4 / Picker, ikon és font | RES registry; DSN csak brand/token-hivatkozás | Editor ugyanazt az asset ID-t választja ki | SVG/script, nem engedélyezett font vagy másolat registry nélkül tiltott | EDT-018, DSN-017 |
| RES-014 | File download authorization/expiry. | 49.4 / Hozzáférés és diagnosztika | RES access lifecycle; SUP entitlement ellenőrzés | jogosult letöltés és hibás referencia diagnosztika | lejárt link vagy visszavont entitlement nem enged hozzáférést | SUP-006, SEC-002 |
| RES-015 | Media diagnostics and broken asset scan. | 49.4 / Hozzáférés és diagnosztika | RES access lifecycle; SUP entitlement ellenőrzés | jogosult letöltés és hibás referencia diagnosztika | lejárt link vagy visszavont entitlement nem enged hozzáférést | SUP-006, SEC-002 |
| RES-016 | Paid/private asset access integration. | 49.4 / Hozzáférés és diagnosztika | RES access lifecycle; SUP entitlement ellenőrzés | jogosult letöltés és hibás referencia diagnosztika | lejárt link vagy visszavont entitlement nem enged hozzáférést | SUP-006, SEC-002 |
| INT-001 | Shared external-provider adapter contract; domain modules such as Store implement their specific workflows through this contract. | 49.7 / Adapterek és állapot | INT provider contract és connection registry | provider képesség és állapot látható | nem támogatott API-képesség nem jelenhet meg elérhetőként | INT-018 |
| INT-002 | Integration overview and health. | 49.7 / Adapterek és állapot | INT provider contract és connection registry | provider képesség és állapot látható | nem támogatott API-képesség nem jelenhet meg elérhetőként | INT-018 |
| INT-003 | OAuth state/callback/CSRF protection. | 49.7 / Csatlakozás és tokenek | INT OAuth state/token/connection; SEC auth policy | engedélyezett site/account kapcsolat létrejön és visszavonható | CSRF, lejárt token, rossz site vagy scope blokkolt | SEC-002, SEC-009 |
| INT-004 | Token lifecycle/refresh/revoke. | 49.7 / Csatlakozás és tokenek | INT OAuth state/token/connection; SEC auth policy | engedélyezett site/account kapcsolat létrejön és visszavonható | CSRF, lejárt token, rossz site vagy scope blokkolt | SEC-002, SEC-009 |
| INT-005 | Site ownership and connection binding. | 49.7 / Csatlakozás és tokenek | INT OAuth state/token/connection; SEC auth policy | engedélyezett site/account kapcsolat létrejön és visszavonható | CSRF, lejárt token, rossz site vagy scope blokkolt | SEC-002, SEC-009 |
| INT-006 | Scope/permission visibility. | 49.7 / Csatlakozás és tokenek | INT OAuth state/token/connection; SEC auth policy | engedélyezett site/account kapcsolat létrejön és visszavonható | CSRF, lejárt token, rossz site vagy scope blokkolt | SEC-002, SEC-009 |
| INT-007 | Connect/reconnect/disconnect flow. | 49.7 / Csatlakozás és tokenek | INT OAuth state/token/connection; SEC auth policy | engedélyezett site/account kapcsolat létrejön és visszavonható | CSRF, lejárt token, rossz site vagy scope blokkolt | SEC-002, SEC-009 |
| INT-008 | Sync history, retry and provider errors. | 49.7 / Szinkron és Twitch | INT adapter; LIV/SCH/CNT domainadatok külön | szinkron visszakereshető és hibakezelhető | rate limit, duplikált esemény vagy stale adat nem okoz hamis sikerállapotot | SCH-007, LIV-002 |
| INT-009 | Rate-limit/quota handling. | 49.7 / Szinkron és Twitch | INT adapter; LIV/SCH/CNT domainadatok külön | szinkron visszakereshető és hibakezelhető | rate limit, duplikált esemény vagy stale adat nem okoz hamis sikerállapotot | SCH-007, LIV-002 |
| INT-010 | Twitch OAuth and channel binding. | 49.7 / Szinkron és Twitch | INT adapter; LIV/SCH/CNT domainadatok külön | szinkron visszakereshető és hibakezelhető | rate limit, duplikált esemény vagy stale adat nem okoz hamis sikerállapotot | SCH-007, LIV-002 |
| INT-011 | Twitch live/schedule data and explicit broadcaster title/category management. | 49.7 / Szinkron és Twitch | INT adapter; broadcaster config, LIV/SCH/CNT domainadatok külön | site-admin a site-hoz kötött és token-ownerrel egyező csatorna címét lekéri, kategóriát keres/kiválaszt és csak kifejezett mentéssel frissít; a cím és kategória külön írható | hiányzó `channel:manage:broadcast`, rossz token/broadcaster, cross-site hozzáférés, cross-origin írás, túlméretezett/idegen mezős input és upstream 4xx/429/network hiba blokkolt; provider titok, body és személyes mező nem jut a UI-ba vagy auditba | INT-010, INT-019, SCH-007, LIV-002 |
| INT-012 | Twitch VOD/clip metadata where allowed. | 49.7 / Szinkron és Twitch | INT adapter; LIV/SCH/CNT domainadatok külön | szinkron visszakereshető és hibakezelhető | rate limit, duplikált esemény vagy stale adat nem okoz hamis sikerállapotot | SCH-007, LIV-002 |
| INT-013 | YouTube channel/video/live adapter. | 49.7 / Platformkapcsolatok | INT provider account; üzleti funkció a célmodulban | capability-gated kapcsolat támogatott API szerint | hiányzó scope vagy tiltott provider funkció nem ígérhető | INT-018, SEC-002 |
| INT-014 | TikTok capability-gated adapter. | 49.7 / Platformkapcsolatok | INT provider account; üzleti funkció a célmodulban | capability-gated kapcsolat támogatott API szerint | hiányzó scope vagy tiltott provider funkció nem ígérhető | INT-018, SEC-002 |
| INT-015 | Discord bot/guild/channel/role integration. | 49.7 / Platformkapcsolatok | INT provider account; üzleti funkció a célmodulban | capability-gated kapcsolat támogatott API szerint | hiányzó scope vagy tiltott provider funkció nem ígérhető | INT-018, SEC-002 |
| INT-016 | Kick capability-gated adapter. | 49.7 / Platformkapcsolatok | INT provider account; üzleti funkció a célmodulban | capability-gated kapcsolat támogatott API szerint | hiányzó scope vagy tiltott provider funkció nem ígérhető | INT-018, SEC-002 |
| INT-017 | Provider webhook subscription/delivery lifecycle and integration of signature/replay defenses; shared security requirements are defined by SEC-009. | 49.7 / Webhook, biztonság, bővítés | INT webhook lifecycle és adapter registry; SEC biztonsági policy | aláírt esemény, retry, diagnosztika és provider bővítés | replay, secret leak, hibás signature és korlát nélküli retry tiltott | SEC-009, OPS-008 |
| INT-018 | External integration/provider capability registry for social, streaming and commerce adapters; excludes AI model/provider configuration. | 49.7 / Webhook, biztonság, bővítés | INT webhook lifecycle és adapter registry; SEC biztonsági policy | aláírt esemény, retry, diagnosztika és provider bővítés | replay, secret leak, hibás signature és korlát nélküli retry tiltott | SEC-009, OPS-008 |
| INT-019 | Integration secret redaction and audit. | 49.7 / Webhook, biztonság, bővítés | INT webhook lifecycle és adapter registry; SEC biztonsági policy | aláírt esemény, retry, diagnosztika és provider bővítés | replay, secret leak, hibás signature és korlát nélküli retry tiltott | SEC-009, OPS-008 |
| INT-020 | Integration diagnostics and recovery. | 49.7 / Webhook, biztonság, bővítés | INT webhook lifecycle és adapter registry; SEC biztonsági policy | aláírt esemény, retry, diagnosztika és provider bővítés | replay, secret leak, hibás signature és korlát nélküli retry tiltott | SEC-009, OPS-008 |
| INT-021 | Future payment/email/commerce adapters. | 49.7 / Webhook, biztonság, bővítés | INT webhook lifecycle és adapter registry; SEC biztonsági policy | aláírt esemény, retry, diagnosztika és provider bővítés | replay, secret leak, hibás signature és korlát nélküli retry tiltott | SEC-009, OPS-008 |

**Szemantikai határok és nyitott bizonyítás:**
- `DSN-007` és `RES-013`: a designrendszer a tipográfiai tokeneket és alkalmazást kezeli; a tényleges fontfájl, licence és asset-életciklus a RES-é.
- `DSN-017` és `RES-011`: egyetlen kanonikus ikonregiszter; DSN-ben brand-/stílushivatkozás, RES-ben asset/keresés. A két funkció nem jogosít két külön ikonadatbázisra.
- `DSN-018`: a jövőbeli marketplace-disztribúció a 49.21 modulon keresztül történik, míg a sablon szerződésének tulajdonosa a 49.3.
- `RES-010`: az Editor asset picker a 49.2-ben megnyitható, de a feltöltés és metadata 49.4-beli kanonikus API-ját használja.
- `INT-011–012`: a Twitch adatátvitel adapterfunkció; a normalizált élő állapot, adásrend és publikált VOD a LIV/SCH/CNT domainben marad.
- `INT-021`: jövőbeli fizetés/email/commerce adapter nem helyettesíti a Store, Support és kampányok üzleti logikáját.
- Az 55 ID egyedi fázisa, schema-ja, jogosultsági művelete, teszt- és runtime-bizonyítéka **még nem igazolt**. A hiányzó 00/A és 00.9.6.B forrás továbbra is nyitott.

**Első körös tételes lefedés:** 144/396 (`ADM 13 + WEB 32 + EDT 44 + DSN 18 + RES 16 + INT 21`). **Nem teljes feature contract / nem implementációs PASS.**

### 63.0.6. Tételes live/OBS/ütemezés-audit — LIV-001–010, OBS-001–010, SCH-001–015

A 24.7–24.8 fejezet **35 egyedi ID-ját** a 49.5 Stream Studio és 49.6 OBS-eszközmodulhoz rendeltük, elkülönítve az INT provider-kapcsolatot, RES assetet, AUT workflow-t, WEB publikus megjelenítést és EDT vizuális konfigurációt. Az egyedi ID-sorokban szereplő pozitív/negatív minimumok csoportszintű követelmények; nem igazolt implementációs tesztek.

| ID | Megőrzött képesség | Admin-belépés | Kanonikus adatgazda | Pozitív minimum | Negatív minimum | Függőség |
| --- | --- | --- | --- | --- | --- | --- |
| LIV-001 | Normalized live/offline state. | 49.5 / Live Control Room és publikus live nézet | LIV normalizált élő projekció; INT provider kapcsolat | valós forrás, frissesség és offline fallback látható | stale vagy hiányzó provider adat nem jelölhető biztosan élőnek | INT-011, WEB-015, ADM-013 |
| LIV-002 | Live data freshness/stale indicator. | 49.5 / Live Control Room és publikus live nézet | LIV normalizált élő projekció; INT provider kapcsolat | valós forrás, frissesség és offline fallback látható | stale vagy hiányzó provider adat nem jelölhető biztosan élőnek | INT-011, WEB-015, ADM-013 |
| LIV-003 | Stream title/category/game/start time. | 49.5 / Live Control Room és publikus live nézet | LIV normalizált élő projekció; INT provider kapcsolat | valós forrás, frissesség és offline fallback látható | stale vagy hiányzó provider adat nem jelölhető biztosan élőnek | INT-011, WEB-015, ADM-013 |
| LIV-004 | Viewer/follower/subscriber metrics where permitted. | 49.5 / Live Control Room és publikus live nézet | LIV normalizált élő projekció; INT provider kapcsolat | valós forrás, frissesség és offline fallback látható | stale vagy hiányzó provider adat nem jelölhető biztosan élőnek | INT-011, WEB-015, ADM-013 |
| LIV-005 | Player/embed and offline fallback. | 49.5 / Live Control Room és publikus live nézet | LIV normalizált élő projekció; INT provider kapcsolat | valós forrás, frissesség és offline fallback látható | stale vagy hiányzó provider adat nem jelölhető biztosan élőnek | INT-011, WEB-015, ADM-013 |
| LIV-006 | Stream event normalization. | 49.5 / Live Control Room és publikus live nézet | LIV normalizált élő projekció; INT provider kapcsolat | valós forrás, frissesség és offline fallback látható | stale vagy hiányzó provider adat nem jelölhető biztosan élőnek | INT-011, WEB-015, ADM-013 |
| LIV-007 | Stream status in Dashboard and public blocks. | 49.5 / Live Control Room és publikus live nézet | LIV normalizált élő projekció; INT provider kapcsolat | valós forrás, frissesség és offline fallback látható | stale vagy hiányzó provider adat nem jelölhető biztosan élőnek | INT-011, WEB-015, ADM-013 |
| LIV-008 | Capability-gated multistream destinations and per-provider metadata. | 49.5 / Multistream, chat és recording | LIV session/capability state; OBS eszköz és INT credential külön | platformonként engedélyezett művelet és részleges állapot látszik | hiányzó scope, unsupported API vagy recording hiánya nem ad hamis sikert | INT-018, OBS-003, SEC-002 |
| LIV-009 | Unified Chat read/send permissions, provider labels, moderation state and partial-failure handling. | 49.5 / Multistream, chat és recording | LIV session/capability state; OBS eszköz és INT credential külön | platformonként engedélyezett művelet és részleges állapot látszik | hiányzó scope, unsupported API vagy recording hiánya nem ad hamis sikert | INT-018, OBS-003, SEC-002 |
| LIV-010 | Recording/replay/backup status and retention/cost policy, only where technically supported. | 49.5 / Multistream, chat és recording | LIV session/capability state; OBS eszköz és INT credential külön | platformonként engedélyezett művelet és részleges állapot látszik | hiányzó scope, unsupported API vagy recording hiánya nem ad hamis sikert | INT-018, OBS-003, SEC-002 |
| OBS-001 | Overlay asset and scene metadata. | 49.6 / OBS kapcsolat, jelenetek és overlay | OBS eszköz- és overlay-konfiguráció; RES asset | párosított eszköz és jogosult parancs visszajelzést ad | nem párosított kliens, hibás token vagy tiltott scene parancs blokkolt | RES-001, INT-001, SEC-002 |
| OBS-002 | OBS secure pairing/connection. | 49.6 / OBS kapcsolat, jelenetek és overlay | OBS eszköz- és overlay-konfiguráció; RES asset | párosított eszköz és jogosult parancs visszajelzést ad | nem párosított kliens, hibás token vagy tiltott scene parancs blokkolt | RES-001, INT-001, SEC-002 |
| OBS-003 | Scene/stream/recording state where supported. | 49.6 / OBS kapcsolat, jelenetek és overlay | OBS eszköz- és overlay-konfiguráció; RES asset | párosított eszköz és jogosult parancs visszajelzést ad | nem párosított kliens, hibás token vagy tiltott scene parancs blokkolt | RES-001, INT-001, SEC-002 |
| OBS-004 | Authorized commands and stream markers. | 49.6 / OBS kapcsolat, jelenetek és overlay | OBS eszköz- és overlay-konfiguráció; RES asset | párosított eszköz és jogosult parancs visszajelzést ad | nem párosított kliens, hibás token vagy tiltott scene parancs blokkolt | RES-001, INT-001, SEC-002 |
| OBS-005 | Browser source configuration. | 49.6 / OBS kapcsolat, jelenetek és overlay | OBS eszköz- és overlay-konfiguráció; RES asset | párosított eszköz és jogosult parancs visszajelzést ad | nem párosított kliens, hibás token vagy tiltott scene parancs blokkolt | RES-001, INT-001, SEC-002 |
| OBS-006 | Alerts for provider-supported events. | 49.6 / Alert, bot, teszt és export | OBS stream-eszközök; AUT workflow és INT provider event külön | tesztelhető, verziózott overlay és rate-limitált eseménykezelés | replay/duplikált event, tiltott botakció vagy hibás export nem okoz éles mellékhatást | AUT-001, INT-017, RES-008 |
| OBS-007 | Chatbot/commands/timers/loyalty/giveaways. | 49.6 / Alert, bot, teszt és export | OBS stream-eszközök; AUT workflow és INT provider event külön | tesztelhető, verziózott overlay és rate-limitált eseménykezelés | replay/duplikált event, tiltott botakció vagy hibás export nem okoz éles mellékhatást | AUT-001, INT-017, RES-008 |
| OBS-008 | Test mode, event replay and rate limit. | 49.6 / Alert, bot, teszt és export | OBS stream-eszközök; AUT workflow és INT provider event külön | tesztelhető, verziózott overlay és rate-limitált eseménykezelés | replay/duplikált event, tiltott botakció vagy hibás export nem okoz éles mellékhatást | AUT-001, INT-017, RES-008 |
| OBS-009 | Macro Deck or external control adapter. | 49.6 / Alert, bot, teszt és export | OBS stream-eszközök; AUT workflow és INT provider event külön | tesztelhető, verziózott overlay és rate-limitált eseménykezelés | replay/duplikált event, tiltott botakció vagy hibás export nem okoz éles mellékhatást | AUT-001, INT-017, RES-008 |
| OBS-010 | Overlay preview/export/version. | 49.6 / Alert, bot, teszt és export | OBS stream-eszközök; AUT workflow és INT provider event külön | tesztelhető, verziózott overlay és rate-limitált eseménykezelés | replay/duplikált event, tiltott botakció vagy hibás export nem okoz éles mellékhatást | AUT-001, INT-017, RES-008 |
| SCH-001 | Schedule item CRUD. | 49.5 / Stream Planner / Adásrend | SCH schedule_items kanonikus állapot | site-scope CRUD, DST, ismétlődés és ütközéskezelés | másik site rekord, DST-ambiguitás vagy ismétlődő sorozat hibás módosítása tiltott | SEC-002, SCH-003, SCH-004 |
| SCH-002 | Calendar/list/upcoming/past views with site-scoped search/filter/sort/pagination. | 49.5 / Stream Planner / Adásrend | SCH schedule_items kanonikus állapot | site-scope CRUD, DST, ismétlődés és ütközéskezelés | másik site rekord, DST-ambiguitás vagy ismétlődő sorozat hibás módosítása tiltott | SEC-002, SCH-003, SCH-004 |
| SCH-003 | Timezone and daylight-saving correctness. | 49.5 / Stream Planner / Adásrend | SCH schedule_items kanonikus állapot | site-scope CRUD, DST, ismétlődés és ütközéskezelés | másik site rekord, DST-ambiguitás vagy ismétlődő sorozat hibás módosítása tiltott | SEC-002, SCH-003, SCH-004 |
| SCH-004 | Recurrence and series edit scopes. | 49.5 / Stream Planner / Adásrend | SCH schedule_items kanonikus állapot | site-scope CRUD, DST, ismétlődés és ütközéskezelés | másik site rekord, DST-ambiguitás vagy ismétlődő sorozat hibás módosítása tiltott | SEC-002, SCH-003, SCH-004 |
| SCH-005 | Postponed/cancelled/completed/live states. | 49.5 / Stream Planner / Adásrend | SCH schedule_items kanonikus állapot | site-scope CRUD, DST, ismétlődés és ütközéskezelés | másik site rekord, DST-ambiguitás vagy ismétlődő sorozat hibás módosítása tiltott | SEC-002, SCH-003, SCH-004 |
| SCH-006 | Schedule conflict detection. | 49.5 / Stream Planner / Adásrend | SCH schedule_items kanonikus állapot | site-scope CRUD, DST, ismétlődés és ütközéskezelés | másik site rekord, DST-ambiguitás vagy ismétlődő sorozat hibás módosítása tiltott | SEC-002, SCH-003, SCH-004 |
| SCH-007 | Twitch schedule sync/manual override. | 49.5 / Sync, következő adás és publikus projekció | SCH adatgazda; INT Twitch adapter; WEB/EDT olvasó | manual override megmarad, publikus blokk ugyanazt a projekciót kapja | provider retry nem duplikál, Editor nem ír közvetlen schedule rekordot | INT-011, WEB-016, EDT-020 |
| SCH-008 | Sync status/retry/audit. | 49.5 / Sync, következő adás és publikus projekció | SCH adatgazda; INT Twitch adapter; WEB/EDT olvasó | manual override megmarad, publikus blokk ugyanazt a projekciót kapja | provider retry nem duplikál, Editor nem ír közvetlen schedule rekordot | INT-011, WEB-016, EDT-020 |
| SCH-009 | Next stream/countdown. | 49.5 / Sync, következő adás és publikus projekció | SCH adatgazda; INT Twitch adapter; WEB/EDT olvasó | manual override megmarad, publikus blokk ugyanazt a projekciót kapja | provider retry nem duplikál, Editor nem ír közvetlen schedule rekordot | INT-011, WEB-016, EDT-020 |
| SCH-010 | Canonical public schedule data projection/rendering contract consumed by WEB-016 and Editor schedule blocks. | 49.5 / Sync, következő adás és publikus projekció | SCH adatgazda; INT Twitch adapter; WEB/EDT olvasó | manual override megmarad, publikus blokk ugyanazt a projekciót kapja | provider retry nem duplikál, Editor nem ír közvetlen schedule rekordot | INT-011, WEB-016, EDT-020 |
| SCH-011 | Editor block binding/configuration for the canonical schedule projection; schedule data and lifecycle remain owned by SCH-001–010. | 49.5 / Sync, következő adás és publikus projekció | SCH adatgazda; INT Twitch adapter; WEB/EDT olvasó | manual override megmarad, publikus blokk ugyanazt a projekciót kapja | provider retry nem duplikál, Editor nem ír közvetlen schedule rekordot | INT-011, WEB-016, EDT-020 |
| SCH-012 | Game Profile CRUD. | 49.5 / Játékprofilok és export | SCH game profile; RES artwork ID; CNT content link | játékprofil, adás és tartalom referenciákkal kapcsolódik | árva asset, idegen site game vagy privát export nem szivároghat | RES-008, CNT-001, SEC-002 |
| SCH-013 | Game artwork/resource linkage. | 49.5 / Játékprofilok és export | SCH game profile; RES artwork ID; CNT content link | játékprofil, adás és tartalom referenciákkal kapcsolódik | árva asset, idegen site game vagy privát export nem szivároghat | RES-008, CNT-001, SEC-002 |
| SCH-014 | Game/content/schedule relationship. | 49.5 / Játékprofilok és export | SCH game profile; RES artwork ID; CNT content link | játékprofil, adás és tartalom referenciákkal kapcsolódik | árva asset, idegen site game vagy privát export nem szivároghat | RES-008, CNT-001, SEC-002 |
| SCH-015 | iCal/export and later notifications. | 49.5 / Játékprofilok és export | SCH game profile; RES artwork ID; CNT content link | játékprofil, adás és tartalom referenciákkal kapcsolódik | árva asset, idegen site game vagy privát export nem szivároghat | RES-008, CNT-001, SEC-002 |

**Különös figyelmet igénylő szerződések:**
- `SCH-001–011`: a `schedule_items` az egyetlen kanonikus eseményforrás; az Editor, a publikus adásrend és a Dashboard projekciót olvas. Nincs külön Editor- vagy legacy Admin-adásrend.
- `SCH-003–004`: időzóna, nyári időszámítás, ismétlődő sorozat és az „egy esemény / ez és a következők / teljes sorozat” módosítás külön negatív teszteket igényel.
- `SCH-007–008`: a Twitch szinkron és kézi módosítás ütközése csak dokumentált ownership-/precedence-szabállyal zárható.
- `LIV-002`, `LIV-008–010`: a provider frissesség, platformonkénti képesség, chat és recording státusz nem következtethető ki pusztán egy csatlakozott fiókból.
- `OBS-002–004`: OBS műveleteknél eszközpárosítás, site scope, szerveroldali jogosultság, parancs-idempotencia és visszajelzés kötelező.
- `OBS-006–009`: provider event, bot, alert és külső vezérlő ugyanazt a jogosultság-/rate-limit-/audit szerződést követi; az AUT workflow külön gazda.
- A 35 ID egyedi fázisa, API- és adat-sémája, pozitív/negatív futtatható tesztje és runtime bizonyítéka **nincs ebben a körben igazolva**.

**Első körös tételes lefedés:** 179/396 (`ADM 13 + WEB 32 + EDT 44 + DSN 18 + RES 16 + INT 21 + LIV 10 + OBS 10 + SCH 15`). A forráshiány és a teljes feature contract továbbra is nyitott; **IN PROGRESS / NOT PASS**.

### 63.0.7. Tételes tartalom/közösség/kereskedelem/tagság-audit — CNT, COM, STO, SUP

A 24.9–24.…17484 tokens truncated…tion. | 49.20 / Developer Platform | DEV public API/key/webhook developer lifecycle; INT provider webhook külön | scope-os kulcs, sandbox és API verzió visszakövethető | visszavont kulcs, replay vagy quota bypass tiltott | SEC-002, SEC-009 |
| DEV-003 | Webhook registry/tester, delivery log, signature validation and replay/retry diagnostics. | 49.20 / Developer Platform | DEV public API/key/webhook developer lifecycle; INT provider webhook külön | scope-os kulcs, sandbox és API verzió visszakövethető | visszavont kulcs, replay vagy quota bypass tiltott | SEC-002, SEC-009 |
| DEV-004 | Sandbox workspace and safe test fixtures/events. | 49.20 / Developer Platform | DEV public API/key/webhook developer lifecycle; INT provider webhook külön | scope-os kulcs, sandbox és API verzió visszakövethető | visszavont kulcs, replay vagy quota bypass tiltott | SEC-002, SEC-009 |
| DEV-005 | SDK/client libraries, integration examples and version compatibility. | 49.20 / Developer Platform | DEV public API/key/webhook developer lifecycle; INT provider webhook külön | scope-os kulcs, sandbox és API verzió visszakövethető | visszavont kulcs, replay vagy quota bypass tiltott | SEC-002, SEC-009 |
| DEV-006 | Developer quotas, rate-limit visibility and API usage diagnostics. | 49.20 / Developer Platform | DEV public API/key/webhook developer lifecycle; INT provider webhook külön | scope-os kulcs, sandbox és API verzió visszakövethető | visszavont kulcs, replay vagy quota bypass tiltott | SEC-002, SEC-009 |
| SEARCH-001 | Permission-aware global search over canonical domain projections. | 49.16 / Globális keresés | SEARCH permission-aware index; üzleti domain source | friss, jogosult találat és kanonikus gyorsművelet | törölt/privát rekord snippetje nem kereshető | SEC-003, WEB-029 |
| SEARCH-002 | Command palette and quick-action routing to canonical module commands. | 49.16 / Globális keresés | SEARCH permission-aware index; üzleti domain source | friss, jogosult találat és kanonikus gyorsművelet | törölt/privát rekord snippetje nem kereshető | SEC-003, WEB-029 |
| SEARCH-003 | Saved views, favorites, recent items and per-user list preferences. | 49.16 / Globális keresés | SEARCH permission-aware index; üzleti domain source | friss, jogosult találat és kanonikus gyorsművelet | törölt/privát rekord snippetje nem kereshető | SEC-003, WEB-029 |
| SEARCH-004 | Index freshness, permission/site invalidation and deletion propagation. | 49.16 / Globális keresés | SEARCH permission-aware index; üzleti domain source | friss, jogosult találat és kanonikus gyorsművelet | törölt/privát rekord snippetje nem kereshető | SEC-003, WEB-029 |
| SEARCH-005 | Module-scoped search filters and safe result snippets. | 49.16 / Globális keresés | SEARCH permission-aware index; üzleti domain source | friss, jogosult találat és kanonikus gyorsművelet | törölt/privát rekord snippetje nem kereshető | SEC-003, WEB-029 |
| NTF-001 | In-app notification center, read/unread and source-module navigation. | 49.17 / Értesítési központ | NTF delivery/preference; domain event producer külön | kézbesítési státusz és opt-in/out érvényesül | duplikált, leiratkozott vagy titkot tartalmazó értesítés tiltott | COM-017, AUT-006 |
| NTF-002 | Delivery channel adapters and truthful sent/delivered/failed states. | 49.17 / Értesítési központ | NTF delivery/preference; domain event producer külön | kézbesítési státusz és opt-in/out érvényesül | duplikált, leiratkozott vagy titkot tartalmazó értesítés tiltott | COM-017, AUT-006 |
| NTF-003 | User preferences, digest, quiet hours and channel opt-in/out. | 49.17 / Értesítési központ | NTF delivery/preference; domain event producer külön | kézbesítési státusz és opt-in/out érvényesül | duplikált, leiratkozott vagy titkot tartalmazó értesítés tiltott | COM-017, AUT-006 |
| NTF-004 | Idempotent event-to-notification mapping, deduplication and bounded retry. | 49.17 / Értesítési központ | NTF delivery/preference; domain event producer külön | kézbesítési státusz és opt-in/out érvényesül | duplikált, leiratkozott vagy titkot tartalmazó értesítés tiltott | COM-017, AUT-006 |
| NTF-005 | Unsubscribe, retention and privacy-safe notification payload. | 49.17 / Értesítési központ | NTF delivery/preference; domain event producer külön | kézbesítési státusz és opt-in/out érvényesül | duplikált, leiratkozott vagy titkot tartalmazó értesítés tiltott | COM-017, AUT-006 |
| HELP-001 | Contextual help mapping to module/field and current feature limitations. | 49.18 / Súgó és onboarding | HELP cikkek/progress; ADM csak belépés | kontextuális útmutató és szerepkörös onboarding használható | érzékeny diagnosztika és jogosulatlan admin-lépés nem jelenik meg | ADM-011, SEC-002 |
| HELP-002 | Interactive onboarding progress, skip/restart and role/site-scoped steps. | 49.18 / Súgó és onboarding | HELP cikkek/progress; ADM csak belépés | kontextuális útmutató és szerepkörös onboarding használható | érzékeny diagnosztika és jogosulatlan admin-lépés nem jelenik meg | ADM-011, SEC-002 |
| HELP-003 | Searchable glossary, versioned documentation and canonical feature references. | 49.18 / Súgó és onboarding | HELP cikkek/progress; ADM csak belépés | kontextuális útmutató és szerepkörös onboarding használható | érzékeny diagnosztika és jogosulatlan admin-lépés nem jelenik meg | ADM-011, SEC-002 |
| HELP-004 | Troubleshooting/feedback flow with diagnostic IDs and automatic sensitive-data redaction. | 49.18 / Súgó és onboarding | HELP cikkek/progress; ADM csak belépés | kontextuális útmutató és szerepkörös onboarding használható | érzékeny diagnosztika és jogosulatlan admin-lépés nem jelenik meg | ADM-011, SEC-002 |

**Nyitott, konkrét ellenőrzések:**
- `SEC-003` az összes domain site/workspace izolációjának szerveroldali invariánsa; a `TEAM-001/005` csak kiválasztási és termékworkflow-t birtokol.
- `OPS-005` tényleges backup/restore művelet; `QA-007` csak ennek tesztkapuja. Backup- vagy rollback-PASS-t futtatott recovery drill nélkül tilos állítani.
- `LOC-003–006`: lokalizált WEB/CNT publikálás, hreflang, hiányzó fordítás és AI-javaslat külön acceptance-t igényel.
- `DYN-001–008`: a dinamikus adatbinding nem új üzleti rekordtároló, a publikus lekérdezésekre kötelező a `WEB-031` published-only szabály.
- `DEV-003` fejlesztői webhook szerződés nem azonos az `INT-017` külső szolgáltatói webhook lifecycle-lal; a közös signature/replay policy `SEC-009`.
- `SEARCH-001–005`: az Admin jogosultságos index és a `WEB-029` publikus keresés eltérő adatvédelmi határ, még közös indextechnológia esetén is.
- `NTF-001–005`: opt-out, idempotencia és privacy-safe payload külön ellenőrizendő; `COM-015–017` a marketing consent forrása.
- A `QA` képességek nem bizonyítják önmagukat: konkrét CI-, browser-, production- és user-acceptance evidence szükséges.

**Első körös katalóguslefedés: 396/396 ID** — minden 24. fejezetbeli ID-nak van egyedi soros besorolása a 63.0.2–63.0.9 fejezetekben. **Ez kizárólag az első körös követelmény- és kockázati lefedés teljessége, nem a szemantikai helyesség, az egyedi 22 mezős feature contract, a kódtesztek vagy a történeti források PASS-a.** A következő kapu a kétirányú tételes szemantikai crosswalk, hiányzó források keresése, konkrét ownership/API/permission/fázis/teszt evidence és az eltérések javítása. A tervkapu **IN PROGRESS / NOT PASS** marad.

### 63.1. A terv teljességének ellenőrzése
- [ ] A teljes termékvízió minden képessége a megfelelő modulban szerepel; a régi forrásokból megőrzendő képesség nem tűnhet el pusztán átrendezés vagy fázisváltás miatt.
- [ ] Minden funkció egyértelműen besorolt: core vagy későbbi, felhasználói felület/domain, függőség, státusz, elfogadási feltétel és szükséges teszt.
- [ ] A hasonló vagy ismétlődő leírások össze vannak vetve; egy fogalomnak egy kanonikus definíciója van, a többi helyen hivatkozás vagy következetes összefoglaló szerepel.
- [ ] Az Admin-menü, a modulhatárok, a funkcióazonosítók, a domain/adatforrás-térkép és a fejlesztési fázisok kölcsönösen összhangban vannak.
- [ ] A közös funkciók — Brand Kit, design tokenek, ikonok, sablonok, presetek, erőforrások, jogosultságok, audit, lokalizáció, értesítések és keresés — egyetlen megosztott szerződéshez kötődnek.
- [ ] A külső szolgáltatókhoz kötött képességek megkülönböztetik a terméktervet, az API-technikai lehetőséget, a szükséges engedélyt/policyt és a ténylegesen igazolt működést.
- [ ] Minden felhasználói végponttól végpontig folyamatnak van sikeres útja, hibautakra vonatkozó elvárása, jogosultsági határa és elfogadási kritériuma.
- [ ] A biztonság, adatvédelem, akadálymentesség, mobilhasználat, teljesítmény, költség, mentés/visszaállítás és működtetés nem utólagos feladatként, hanem a megfelelő funkciók részeként szerepel.
- [ ] A későbbi SaaS, csapat, marketplace, billing és AI-szolgáltatások megmaradnak a teljes célképben, de nem előzik meg a szükséges technikai és biztonsági alapokat.
- [ ] A terv nem jelöl implementáltként olyan funkciót, amelyet csak leírtak; a bizonyítékok státusza külön marad a termékspecifikációtól.

### 63.2. Kötelező konzisztencia-ellenőrzések
- [ ] Ismétlődő fejezetek és funkcióleírások egyeztetése, a korábbi részletek elvesztése nélkül.
- [ ] Azonosítók, státuszok, fogalmak, elnevezések, útvonalak és fázishivatkozások ellenőrzése.
- [ ] Függőségi sorrend és blokkoló feltételek ellenőrzése; nincs olyan későbbi funkció, amely nem létező előfeltételre épít.
- [ ] Kanonikus adatforrások és egyetlen üzleti logika ellenőrzése minden többfelületes folyamatnál.
- [ ] A meglévő kódra vonatkozó állítások ellenőrzése repository-, teszt-, runtime- vagy felhasználói bizonyíték alapján; bizonyíték nélkül a státusz nyitott marad.
- [ ] A terv olvashatóságának ellenőrzése: modulonként jól elkülönülő fejezetek, követhető navigáció, fogalomtár és egyértelmű aktív pont.
- [ ] Történeti forrásokból származó követelményeknél az eredet és a megőrzési döntés visszakövethető; hiányzó forrás nem nyilvánítható automatikusan egyeztetettnek.

### 63.3. Fejlesztésindítási feltétel
A következő fejlesztési pont csak akkor indítható, ha:
1. az aktuális aktív pont és annak scope-ja a MASTER-ben egyértelmű;
2. a szükséges függőségek és a tiltott mellékhatások rögzítettek;
3. a változtatás előtt szükséges repository/runtime/DB/provider ellenőrzések elvégezhetők;
4. az elfogadási és regressziós tesztek előre meghatározottak;
5. az adatvesztési, jogosultsági, migrációs és visszaállítási kockázatok kezelési módja dokumentált;
6. a lezárás feltételei objektíven ellenőrizhetők, és a PASS csak a bizonyítékok után adható meg.

### 63.4. Átadás a tervből a megvalósításba
- [ ] Először a MASTER belső egységességét és a szükséges történeti követelmények megőrzését kell ellenőrizni; ez nem külön termékterv és nem párhuzamos auditprojekt.
- [ ] A nyitott tervbeli kérdéseket a megfelelő modulban kell megoldani; a kész specifikációt nem kell minden fázisnál újra feltalálni.
- [ ] A terv lezárási kritériumainak teljesülése után az egyetlen aktív implementációs pont az F0 meglévő core workflow-ja marad, kivéve ha a repository aktuális, ellenőrzött állapota indokolt változtatást követel.
- [ ] F0 után kizárólag az elfogadott függőségi sorrendben haladunk; párhuzamos, egymástól független feature-szálak nem indulnak.
- [ ] Minden lezárt pont után a MASTER státusza, a bizonyíték, az ismert korlát és a következő aktív pont frissül.
- [ ] A terv lezárását és a kód készültségét külön kell kommunikálni: a terv lehet teljes, miközben a termék funkcióinak többsége még fejlesztésre vár.

### 63.5. Kanonikus fázis- és munkacsomag-leképezés
A következő táblázat feloldja a dokumentumban korábban párhuzamosnak tűnő P- és F-számozást. Az F-szám a legfelső szintű végrehajtási sorrend; a P-szám a részletes munkacsomag.

| Részletes munkacsomag | Kanonikus F-fázis | Megjegyzés |
|---|---|---|
| P1 Platformbaseline | F0–F1 | Az aktuális core állapotot és az Admin-shell alapját szolgálja; csak a szükséges baseline feladatokat kell megismételni. |
| P2 Admin shell | F1 | Közös navigáció, állapotok és mobilos Admin. |
| P3 Editor core | F0 | Mentés, history, canvas, layers, inspector és responsive core. |
| P4 Resource/media | F0–F2 | Az F0-ban csak a core workflow-hoz szükséges stabilitás; teljes registry és könyvtár F2. |
| P5 Design system | F2 | Brand Kit, tokenek, témák, ikonok, presetek, sablonok és reusable komponensek. |
| P6 Pages and renderer | F3 | Oldal-életciklus, renderer, navigáció és publikus minőség. |
| P7 Integrations | F5 | Provider-adapterek és engedélyezett kapcsolatok. |
| P8 Creator profile, schedule and blocks | F3–F5 | Publikus blokkok F3; provider- és schedule-függő integrációk F5-höz igazítva. |
| P9 Content and publishing | F7 | Tartalommodell, könyvtár, naptár és provider-publikálás. |
| P10 Community/audience | F8 | Közösség, audience és consent. |
| P11 Commerce/support/membership | F8 | Fizetési szolgáltató, termék, rendelés és entitlement. |
| P12 Analytics | F9 | Forrás- és frissességjelölt analitika. |
| P13 Campaign/sponsorship | F9 | Kampány- és üzleti funkciók. |
| P14 Automation | F9 | Eseményvezérelt, idempotens workflow-k. |
| P15 Stream Studio/Overlay/OBS | F6 | OBS-kapcsolat, overlayek és stream-eszközök. |
| P16 Backup/portability/diagnostics | F0 és F11 | A core mentési/visszaállítási alap F0; felhasználói export és platformos diagnosztika bővítése a függőségek szerint. |
| P17 Security/accessibility/performance/reliability | Keresztmetszeti, minden F-fázis | Nem különálló késői fázis; minden érintett változtatás része. |
| P18 Localization | Keresztmetszeti; többnyelvű site F3, platformos lokalizáció F11 | A magyar elsődleges nyelv már az alapfelületeknél kötelező. |
| P19 Multi-site/team/SaaS | F11 | Csak a tenant-izolációs és biztonsági előfeltételek után. |
| P20 Extension marketplace | F11 | Biztonságos extension-contract és review után. |
| P21 AI and creator intelligence | F10 | A 40. fejezet részletes AI-szerződése szerint. |
| P22 End-to-end acceptance | Keresztmetszeti, minden release előtt | A release elfogadása az érintett fázisok bizonyítékai alapján történik. |

A fenti leképezés nem engedélyezi a függőségek átugrását. Ha egy munkacsomag több fázist érint, csak az adott fázisra eső, bizonyítható rész zárható le; a teljes munkacsomag nem jelölhető késznek ettől.

### 63.6. Roadmap- és státusz-konfliktusok kezelése
- [ ] A 41.2. fejezet F0–F11 listája a legfelső szintű roadmap egyetlen forrása; a 39. fejezet összefoglaló, a 9. fejezet részletes munkacsomag-katalógus.
- [ ] A 19. fejezet F0 fókusza a terv lezárása UTÁNI implementációs cél, nem a jelenlegi aktív pont. Nem bizonyíték arra, hogy F0 minden acceptance-feladata nyitott vagy kész; a konkrét státuszt ellenőrzött teszt/runtime eredmény adja.
- [ ] Korábbi checkpointok vagy elavult állapotjelzések nem írhatják felül automatikusan a jelenlegi termék-roadmapet. Csak az aktuális termékfunkcióhoz szükséges, bizonyítékkal alátámasztott hiány vagy regresszió határozhatja meg a következő munkát.
- [ ] Ha egy státusz vagy roadmap-sorrend más fejezetben eltér, először ezt a kanonikus térképet és a legfrissebb igazolt repository/runtime állapotot kell alkalmazni; az eltérést a MASTER-ben egy helyen kell javítani.
- [ ] A dokumentum végső konzisztencia-ellenőrzése és a 63. fejezet lezárási kapujának PASS állapota UTÁN a következő munka a 19. fejezet szerinti legkorábbi, reprodukálható F0 acceptance-feladat ellenőrzése/implementációja. E feltételek teljesüléséig az aktív pont a terv teljességének és belső összhangjának lezárása.

### 63.7. Az eddigi dokumentumszerkezeti ellenőrzés eredménye — 2026-10-14
Az ellenőrzés a MASTER aktuális repository-változatára vonatkozik; nem jelent teljes szemantikai, runtime- vagy funkcionális PASS-t.

- [x] A számozott főfejezetek 0–63 között folytonosak, hiányzó főfejezetszámot nem találtunk; a 62. fejezet a világszintű termékképességeket és minőségi szerződést egészíti ki.
- [x] Az aktuális dokumentumellenőrzésben nem találtunk azonos című, duplikált Markdown-fejezetcímet.
- [x] A 3. fejezet domain-felelősségeit a 49. fejezet 22 kanonikus főmoduljához rendeltük; a 46.1. alfejezetet második menülista helyett navigációs UX-szabályokra állítottuk át.
- [x] A 9. fejezet P1–P22 munkacsomagjait a 41.2. F0–F11 végrehajtási sorrendhez rendeltük a 63.5. leképezéssel.
- [x] A F0 core media/resource feladat és az F2 teljes Resource Registry/Design System határát különválasztottuk.
- [ ] A teljes termékfunkciók közötti szemantikai duplikáció- és függőségellenőrzés még nem teljes; a szerkezeti ellenőrzés nem helyettesíti.
- [ ] A történeti források minden követelményének megőrzése és a hiányzó források állapotának igazolása nem tekinthető teljesnek pusztán a jelenlegi dokumentum belső ellenőrzése alapján.
- [ ] A valódi F0 mentés–újratöltés–preview–publish–publikus oldal end-to-end ellenőrzés még nincs bizonyítva; ez a MASTER lezárási kapujának PASS állapota UTÁN következő F0 validációs feladat, nem a jelenlegi aktív tervpont.
- [x] A `52b4dc53f98d19bfb79dc06d0d69f8fe5dff21d8` commiton futó GitHub Actions `Editor Core Test` sikeres: TypeScript typecheck, Editor core, canonical schedule, domain contract és Admin home contract tesztek mind PASS. Futás: https://github.com/sanci9517/sanci9517/actions/runs/38602119822.
- [x] Ugyanezen a commiton a `Twitch Integration Check` is sikeres: TypeScript typecheck, Editor core regresszió, schedule source, Twitch OAuth és site ownership contract tesztek mind PASS. Futás: https://github.com/sanci9517/sanci9517/actions/runs/38602119661.
- [ ] Valódi böngészős smoke, éles Worker/D1 mentés–újratöltés–preview–publish–publikus oldal end-to-end ellenőrzés továbbra sincs igazolva; a CI tesztek ezt nem helyettesítik.

**Státusz:** a dokumentumszerkezet és a fő roadmap-ütközések részben rendezettek; a MASTER lezárása még nincs kimondva, és az F0 PASS állapota sincs igazolva. **Aktív tervpont:** `PLAN-CAPABILITY-COMPLETENESS-AND-CONSISTENCY` — a fennmaradó szemantikai, függőségi, forrásmegőrzési és követésbeli ellenőrzések lezárása. A korábbi P0/P0.2 checkpoint nem válik új aktív munkafolyamattá. F0 csak a MASTER lezárási kapujának bizonyított PASS állapota után következhet.

### 63.8. Fejlesztéskövetési szerződés — egyetlen aktív pont

A fejlesztés követése ugyanebben a MASTER-ben történik. Nem hozunk létre második roadmapet, párhuzamos státuszfájlt vagy új auditprojektet.

- **Egyetlen aktív pont:** egyszerre csak egy elsődleges, végrehajtás alatt álló terv-/fejlesztési pont lehet. A következő pont csak az aktuális pont bizonyított lezárása után aktiválható.
- **Kötelező feladatmezők:** stabil azonosító; cél és scope; modul/domain-gazda; függőségek és blokkolók; előzetes repository/runtime/provider ellenőrzés; változtatás és érintett felületek; elfogadási kritériumok; szükséges tesztek; kockázat és helyreállítás; státusz; bizonyíték; ismert korlát; lezárás dátuma/commitja, ha rendelkezésre áll.
- **Egységes státuszok:** `NOT STARTED`, `IN PROGRESS`, `BLOCKED`, `UNVERIFIED`, `PASS`, `FAIL`, `DEFERRED`. A `UNVERIFIED` azt jelenti, hogy az implementációs/runtime bizonyíték nem elegendő a készültség megállapításához; ez nem `PASS`. A `DEFERRED` nem törlést jelent; a funkció a teljes scope része marad, megjelölt függőségekkel. Az `OPEN` probléma-/acceptance-jelző, nem külön készültségi státusz; a `NOT PASS` kapuállapotot jelöl.
- **Bizonyíték szerinti készültség:** a tervbe írás nem implementáció; a forrásszöveg-egyezés nem runtime-bizonyíték; a unit/contract teszt nem helyettesíti az integrációs vagy böngészős tesztet; a CI nem bizonyítja önmagában az éles adatfolyamot vagy a felhasználói elfogadást.
- **Lezárás:** `PASS` csak akkor adható, ha az előre rögzített elfogadási kritériumokhoz a megfelelő bizonyítékok rendelkezésre állnak, a regressziókat ellenőrizték, és az érintett dokumentáció/státusz frissült. Hiányzó bizonyíték esetén a státusz nyitott marad.
- **Minden munkamenet végén:** ugyanebben a fejezetben vagy az aktív munkapontnál frissíteni kell az elvégzett részt, a bizonyítékot, a nyitott blokkolót, a következő konkrét lépést és az aktív pont azonosítóját. Nem állítható folyamatos háttérmunka vagy előrehaladás olyan lépésről, amely ténylegesen nem történt meg.
- **Újrahasználat és kutatás:** a fejlesztés előtt ellenőrizni kell a meglévő saját implementációt és tesztjeit, majd az adott funkcióhoz releváns, működő referenciákat, hivatalos dokumentációt és — ha érdemes — karbantartott nyílt forrású megoldásokat. A döntés lehet `REUSE`, `ADAPT`, `BUILD`, `REJECT` vagy `DEFER`; indoklás, licenc/policy/security/karbantarthatósági ellenőrzés és acceptance-hatás szükséges. Nem másolunk vakon, és nem írunk újra működő saját kódot bizonyított ok nélkül.
- **Felületek közötti követés:** ha egy kanonikus adat vagy művelet több modulban jelenik meg, az elfogadás során minden érintett Admin-, Editor-, API- és publikus útvonalat ellenőrizni kell; a közös változás hatása, cache-frissítés és jogosultság is része a feladatnak.
- **Terv és termékállapot különválasztása:** a MASTER teljességének PASS állapota nem jelenti az összes funkció implementáltságát; egy fejlesztési fázis PASS állapota nem zárja le automatikusan a teljes tervet.

### 63.9. Funkcióhierarchia és modulhatárok — kötelező tervminőségi kapu

A Creator Platformot nem egyetlen nagy szerkesztőbe vagy általános Admin-modulba sűrítjük. A felhasználói élmény egységes lehet, de a funkciók felelőssége, adata, jogosultsága és üzleti logikája külön, érthető modulokban marad.

**Kötelező hierarchia minden képességhez:**
1. **Főmodul:** a felhasználó által érthető, önálló feladatkör (például Weboldal, Brand Kit, Stream Studio, Kapcsolatok, Tartalomstúdió, Közösség, Commerce, Analitika, Automatizáció, SANCI AI, Fiók és biztonság, Platformbeállítások).
2. **Funkciócsoport:** a főmodulon belül egy összetartozó munkafolyamat (például Weboldal → Oldalak; Navigáció; CMS; Visual Editor; SEO; Publikálás).
3. **Alfunkció:** egy konkrét, külön megérthető művelet vagy képesség, saját állapotokkal, jogosultságokkal és hibakezeléssel, ahol szükséges.
4. **Elfogadási feltétel:** ellenőrizhető viselkedés, teszt és bizonyíték, amely megmutatja, mikor tekinthető az alfunkció késznek.

**Egy funkció — egy tulajdonos:**
- Minden üzleti képességhez egyetlen kanonikus tulajdonosmodult és adat-/API-szerződést kell kijelölni. Más modulban megjelenhet gyorselérés, összefoglaló vagy beágyazott vezérlő, de ez nem hozhat létre második adatforrást vagy párhuzamos üzleti logikát.
- A keresztmodulos funkciókapcsolatot explicit módon kell dokumentálni: ki birtokolja az adatot, ki végezheti a műveletet, milyen engedéllyel, milyen API/command vagy esemény útján, és hogyan frissül a többi felület.
- A közös, általános UI-komponensek (például ikonválasztó, média-picker, assetválasztó, dátum/idő választó, színválasztó, megerősítő dialógus) újrahasználhatók; ez nem jelenthet duplikált domain-szolgáltatást.

**A Visual Editor pontos határa:**
- **Ide tartozik:** oldalvászon és struktúra, rétegek, kiválasztás, drag-and-drop, Inspector, reszponzív breakpointok, stílus-/layout-beállítások, oldalkomponensek és blokkok elhelyezése, undo/redo, billentyűparancsok, preview, szerkesztői validáció és a kanonikus mentési/publikálási folyamat használata.
- **Nem ide tartozik tulajdonosként:** Twitch/YouTube/TikTok/Discord fiókok és tokenek; stream-adásrend és provider-szinkron; médiafájlok és R2 assetek kanonikus kezelése; Brand Kit/design tokenek és sablonkönyvtár tulajdonosi kezelése; analitika adattára és riportlogikája; közösség/moderáció; fizetés, shop, számlázás; automatizációs motor; AI-szolgáltató konfigurációja; csapat-/tenant-jogosultságok.
- Az Editor ezekhez kaphat kontextuális választót, adatblokkot, konfigurációs panelt vagy előnézetet, de a beállításokat a saját tulajdonosmodulból és szerződésből olvassa/írja. Az Editor nem másolhatja le ezeket saját, külön adatmodellbe.
- A publikált oldal renderere a Page Model megjelenítéséért felel; nem válhat a külső integrációk, analitika, jogosultságok vagy üzleti folyamatok második backendjévé.

**A terv szerkezeti auditjának ellenőrzőlistája:**
- [ ] Minden funkció a megfelelő főmodul és funkciócsoport alatt szerepel; az általános, túlterhelt gyűjtőfejezetek fel vannak bontva.
- [ ] Minden funkcióhoz egyértelmű kanonikus tulajdonos, adatforrás, felület és kapcsolódási pont tartozik.
- [ ] A Visual Editor, Brand Kit, Media/Asset Library, Integrations, Stream Studio, Analytics, Community, Commerce, Automation és SANCI AI határai külön-külön ellenőrizve vannak.
- [ ] Az Admin-menü, a terv modulhierarchiája, a domain-szerződések és a fázisok közötti megfeleltetés nem mond ellent egymásnak.
- [ ] A közös képességek keresztlinkként vagy közös szolgáltatásként szerepelnek, nem egymástól független másolatokként.
- [ ] Minden alfunkciónak van státusza, függősége, elfogadási feltétele és szükséges tesztje; a tervbeli említés nem számít kész implementációnak.
- [ ] A felhasználói útvonalak végigkövetik a főfolyamatot az Admin/Editor felülettől a backend/adattáron át a publikus kimenetig, ahol releváns.

**Státusz:** IN PROGRESS. A jelen fejezet meghatározza a kötelező struktúrát; a teljes termékfunkció-katalógus tételes ellenőrzése után lehet a kaput PASS-ra állítani. A már létező, logikus modulbontást meg kell őrizni és következetesen alkalmazni; nem kell mindent újraszervezni, ha az audit igazolja, hogy a funkció a megfelelő helyen van.

### 63.10. A funkciófejezetek kanonikus szerepe és feloldási sorrendje

A dokumentum hosszú, mert egyszerre őrzi a felhasználói funkciókat, a részletes műszaki szerződéseket, a tesztelési követelményeket és a végrehajtási sorrendet. Ezek a nézőpontok nem jelenthetnek több, egymással versengő funkcióhierarchiát. Az alábbi szereposztás kötelező:

| Fejezet | Kanonikus szerep | Nem használható erre |
|---|---|---|
| 3. | Domain-felelősségek és Admin-képességek részletezése | Önálló navigációs térkép vagy külön adatgazda létrehozása |
| 4. | Publikus weboldal oldal-/tartalmi felületei és minőségi követelményei | Admin üzleti modulok átvétele |
| 5. | Kanonikus domain- és adatforrás-térkép | UI-menü vagy implementációs sorrend meghatározása |
| 9., 39., 41.2., 63.5. | Munkacsomagok és fázisok: részletezés, összefoglalás és kanonikus végrehajtási sorrend | Új, egymástól független roadmapok |
| 10., 26., 27., 28., 29. | Funkciószerződések, életciklus, E2E folyamatok, UI/hibaállapotok és adatmodell | Új felhasználói főmodulok definiálása a navigációtól függetlenül |
| 14., 25., 26. | Stabil ID-khez tartozó státuszmezők és funkciószintű követés | A funkciók többszörös, külön státuszú megvalósításának engedélyezése |
| 24. | Stabil funkcióazonosító-jegyzék; minden azonosító egyszer szerepel, a modulhelyét a 49. fejezet határozza meg | A felhasználói menü második példányának fenntartása |
| 38. | Visual Editor EDT részletes specifikációja és tesztkatalógusa | A platform minden funkciójának Editorba zsúfolása |
| 46. és 49. | Admin információs architektúra, majd a kanonikus felhasználói modul-/menütérkép | Domain/adatgazda megváltoztatása pusztán a UI elhelyezése miatt |
| 50., 58.–62. | Keresztmodulú minőségi, biztonsági, üzemeltetési és platformkövetelmények | Ugyanazon képesség önálló második implementációja |
| 54. | Teljes termékcél lefedettségi/review checklist | A 49. fejezetet felülíró második modulhierarchia vagy önálló státuszforrás |
| 55. | A funkciók felhasználói prioritási döntési szabályai | Funkció törlése explicit döntés nélkül |
| 63. | A terv lezárási kapuja és az audit eredménye | A termék implementációs készültségének állítása |

**Eltérésfeloldási sorrend:** (1) felhasználói főmodul/hely: 49.; (2) adat- és domaingazda: 5.; (3) stabil funkcióazonosító és státusz: 14./24./25.; (4) részletes működés és elfogadás: 10./26./27. és az adott modul saját részletes specifikációja; (5) végrehajtási sorrend: 41.2., a 63.5. megfeleltetés szerint; (6) a teljes cél lefedettségének ellenőrzése: 54. és a 63.1–63.2. kapu. Ha az audit során eltérés marad, nem választunk hallgatólagosan: a konfliktust nyitottként rögzítjük és a megfelelő kanonikus helyen javítjuk.

**Aktuális auditállapot:** a fejezetek szerepe most rögzítve van, de a teljes tételes keresztmegfeleltetés még `IN PROGRESS`. A 54. fejezet valamennyi checklist-tételének a 49. fejezet szerinti tulajdonosmodulhoz és a 24. fejezet ID-jegyzékéhez rendelése, valamint a valódi hiányok/duplikációk eldöntése továbbra is nyitott lezárási feltétel.

### 63.11. Lefedettségi keresztmegfeleltetés — 54. fejezet → kanonikus modulok

A 54. fejezet 16 témacsoportja a jelenlegi ellenőrzésben 156 checkbox-tételt tartalmaz. Ezek a végső cél lefedettségi ellenőrzőpontjai, nem 156 külön, önálló modult vagy implementációt jelentenek. A tulajdonosmodulok a következők:

| 54. fejezet | Kanonikus tulajdonos a 49. fejezetben | Elsődleges funkció-ID tartomány | Keresztmodulú megjegyzés |
|---|---|---|---|
| 54.1 Admin és Dashboard | 49.1 Kezdőlap és napi áttekintés | ADM, NTF | A Dashboard értesítési összesítőt mutat; a kézbesítés és preferencia a NOTIFICATION domain tulajdona. |
| 54.2 Weboldal és Visual Editor | 49.2 Weboldal | WEB, EDT, SET, DYN, SEO | Az EDT kizárólag weboldalszerkesztési felelősség; design és asset tulajdonlás külön modul. |
| 54.3 Brand Kit és Design Studio | 49.3 Márka és designrendszer | DSN | A többi modul hivatkozik a kanonikus tokenekre/brand assetekre. |
| 54.4 Média és erőforrások | 49.4 Média- és erőforráskönyvtár | RES | A Content Studio és az Editor hivatkozik az asset registryre; nem saját médiatárat kezel. |
| 54.5 Kapcsolatok és integrációk | 49.7 Kapcsolatok és integrációk | INT | Provider token/scope/connection state egyetlen integrációs gazda alatt. |
| 54.6 Live, Stream Studio és adásrend | 49.5 Élő adás és Stream Studio | LIV, SCH | A streamállapot, schedule és game profile kanonikus adatai külön domain-szerződések. |
| 54.7 OBS, overlay, chatbot és stream-eszközök | 49.6 OBS és stream eszközök | OBS, LIV, AUT | A provider/integration auth és automatizációs motor nem másolódik az OBS modulba. |
| 54.8 Tartalom és Content Studio | 49.8 Tartalomstúdió | CNT, RES | A publikálási queue és provider-kapcsolat külön domain-szerződés marad. |
| 54.9 Közösség és rajongói fiókok | 49.9 Közösség és rajongók | COM | Fan identity, moderation és entitlement határát külön kell megőrizni. |
| 54.10 Bolt, támogatás és bevétel | 49.10 Bolt és kereskedelem; 49.11 Támogatás és tagság; 49.12 Szponzoráció és üzleti központ | STO, SUP, CAM | Store order, member entitlement, B2B campaign és analytics külön domaingazda. |
| 54.11 Analitika és növekedés | 49.13 Analitika és növekedés | ANL, CAM | Kampány/szponzoráció kapcsolódik, de nem válik analitikai adattár-másolattá. |
| 54.12 Automatizációk | 49.14 Automatizációk | AUT | Event/rule/run/retry/audit a workflow engine tulajdona. |
| 54.13 SANCI AI | 49.15 SANCI AI | AI | Az AI javasolhat műveletet, de a végrehajtás a domain engedélyezett commandján megy. |
| 54.14 Többnyelvűség és nemzetközi használat | 49.2 Weboldal lokalizált tartalma + 49.19 platformbeállítások | LOC, WEB, SEO, SEC | A site-tartalom locale-ja és az Admin felület nyelve külön, de összehangolt scope. |
| 54.15 Beállítások, biztonság, adatvédelem és megbízhatóság | 49.19 Beállítások, biztonság és adat; értesítési preferenciák: 49.17 | SEC, OPS, QA, NTF | Biztonság, privacy és reliability keresztmetszeti elfogadási feltétel is. |
| 54.16 Fejlesztői platform, bővítmények, csapat és SaaS | 49.20 Fejlesztői platform/API; 49.21 Bővítmények és piactér; 49.22 Csapat/több site/SaaS | DEV, MKT, TEAM, OPS, SEC | Későbbi fázis; tenant isolation, extension security és billing függőségek nem hagyhatók ki. |

**Auditállapot:** a 16 témacsoport tulajdonosmodulhoz rendelése dokumentálva van, és a 63.12–63.15. fejezet a 156 egyedi checklist-tétel mindegyikét stabil funkcióazonosítóhoz rendeli. Ez tervszintű megfeleltetés, nem runtime- vagy acceptance-PASS. A következő auditlépés a megfeleltetések szemantikai pontosságának, a hasonló megfogalmazású képességek tényleges duplikációinak, valamint a modulhatárok és a domain/adatgazdák összhangjának ellenőrzése. Azonos képesség több modulban csak közös szolgáltatásra mutató hivatkozásként szerepelhet; az esetleges eltéréseket nyitottként kell megőrizni a feloldásig.

### 63.12. Tételes checklist-megfeleltetés — 54.1–54.4

Az alábbi táblázat a 54. fejezet első négy témacsoportjának minden checkboxát a 24. fejezet stabil ID-jéhez rendeli. Több ID használata azt jelenti, hogy a követelmény több együttműködő képességet érint; nem engedélyez párhuzamos adatgazdát. A „Hivatkozás” jelölésű domainblokkok az adott modul adatait fogyasztják, nem másolják.

| Forrás | Ellenőrzőpont | Stabil ID / kanonikus modul | Megfeleltetés megjegyzése |
|---|---|---|---|
| 54.1 | Egységes Admin shell, oldalsáv, almenük, breadcrumbs, mobil navigáció | ADM-001, ADM-010 | Navigációs keret és mobil viselkedés. |
| 54.1 | Áttekintő kártyák: weboldal, live, adásrend, kapcsolatok, tartalom, feladatok | ADM-002; LIV-007, SCH-009, INT-002, CNT-013 hivatkozás | Dashboard összesít; az egyes domainállapotok tulajdonosa változatlan. |
| 54.1 | Gyorsműveletek és legutóbbi aktivitás | ADM-003, ADM-005 | A gyorsművelet a kanonikus domain-parancsot hívja. |
| 54.1 | Teendők, figyelmeztetések, hibák és elakadt folyamatok | ADM-004, NTF-001–005, INT-008, AUT-008, OPS-003 hivatkozás | Egységes felszín, forrásonkénti tulajdonos. |
| 54.1 | Globális kereső, command palette, kedvencek, legutóbbi elemek | SEARCH-001–005, ADM-006 | A keresési index nem válhat új domain-adatforrássá. |
| 54.1 | Kontextuális súgó, onboarding, üres állapotok és emberi nyelvű hibák | ADM-008, ADM-011, HELP-001–004 | A hibaállapotot a közös komponens mutatja, a súgó és onboarding tartalma a HELP_CENTER tulajdona. |
| 54.1 | Értesítési központ, prioritások, digest és csendes időszak | NTF-001–005, ADM-012 | Közös értesítési preferenciák és kézbesítési állapot. |
| 54.1 | Valós adatfrissesség, loading/empty/error/stale/partial állapot | ADM-008, ADM-013 | UI-állapot és adatfrissesség külön is látható. |
| 54.2 | Oldal CRUD, hierarchia, slug, átnevezés, duplikálás, archiválás és törlés | WEB-001, WEB-002, WEB-003 | Oldal-életciklus; függőségi figyelmeztetés kötelező. |
| 54.2 | Navigáció, dropdown/nested menü, footer, mobilmenü, belső/külső link | WEB-009, WEB-010, WEB-011 | Kanonikus navigációs fa és globális layout. |
| 54.2 | Egyetlen Visual Editor: elemkönyvtár, canvas, Layers/Outline, Inspector | EDT-015, EDT-007, EDT-012, EDT-013, EDT-021 | Az EDT a weboldal Page Modelt szerkeszti. |
| 54.2 | Drag/drop, kijelölés, átrendezés, csoportosítás, duplicate, törlés, zoom/pan | EDT-006–014, EDT-038 | A command pipeline tartja fenn az invariánsokat; csak támogatott csoportművelet aktiválható. |
| 54.2 | Undo/redo, mentési állapot, konfliktusfeloldás, revision history és restore | EDT-005, EDT-027–031, WEB-007, WEB-008 | Szerkesztési history és publikált verzió együttműködik, de nem ugyanaz az állapot. |
| 54.2 | Szöveg, heading, kép, videó/embed, gomb, link, ikon, lista, kártya, űrlap, divider, spacer, grid/flex/section/container | EDT-016–019; RES-010, RES-011 hivatkozás | Elemkönyvtár és layout-primitive-ok; média/ikon forrása a RES modul. |
| 54.2 | Dinamikus SANCI blokkok: live, következő stream, adásrend, játékprofil, videó/clip feed, social links, termék, tagság, támogatás és közösségi CTA | EDT-020; LIV-007, SCH-009–014, CNT-019, INT-018, STO-017, SUP-005, COM-018 hivatkozás | Az Editor konfigurál és megjelenít; a domainadatok a tulajdonosmodulból jönnek. |
| 54.2 | Desktop/tablet/mobile preview, breakpointonkénti override, öröklés és portrait/landscape | EDT-023–026, EDT-035–036 | A valódi mobil szerkesztési út külön acceptance-t igényel. |
| 54.2 | Globális design tokens: színek, fontok, tipográfia, spacing, border, radius, shadow, layout | DSN-001–007; EDT-021–024 fogyasztói kapcsolat | A tokenek kanonikus gazdája a DSN, nem az Editor. |
| 54.2 | Site/page/section/component sablonok, reusable komponensek, instance/override/detach, verziózás és rollback | DSN-008–015, EDT-041 | A sablonkönyvtár és a komponens master-instance a DSN modul tulajdona. |
| 54.2 | Előnézet, draft, validálás, publikálás, visszavonás és publikált snapshot megőrzése | EDT-027–034, WEB-004–008 | Mentés, preview és publish külön művelet. |
| 54.2 | SEO: title, description, canonical, robots, Open Graph, social image, sitemap, robots.txt, structured data, redirect, 404 | SEO-001–005, WEB-012–013 | A SEO-szerződés a publikus rendererre és útvonalkezelésre is kiterjed. |
| 54.2 | Domain/DNS/HTTPS státusz, favicon, brand assets, coming-soon/maintenance | SET-004, WEB-028; RES-001, DSN-005 hivatkozás | Domain lifecycle a SET, asset és brand a saját moduljában marad. |
| 54.2 | Űrlapok, validáció, spamvédelem, adatkezelési hozzájárulás és beküldés-kezelés | EDT-019, WEB-020, SEC-007, SEC-011, COM-015 ahol feliratkozásról van szó | Az Editor a formot konfigurálja; a submission és consent domainfüggő. |
| 54.2 | Webes teljesítmény, képméretezés, lazy loading, cache és Core Web Vitals | WEB-030, RES-004, QA-005, QA-006 | Publikus render, asset pipeline és mérés együttes acceptance-e. |
| 54.3 | Logóvariánsok, színek, betűcsaládok, ikonstílus, vizuális szabályok | DSN-001, DSN-005, DSN-007, DSN-017; RES-011, RES-013 hivatkozás | A vizuális szabály és a fájl/ikon/font registry külön felelősség. |
| 54.3 | Overlay, thumbnail, intro/outro, watermark, social post, merch és email sablonok | DSN-008–015, DSN-018; RES-001 hivatkozás | Sablon/design master a DSN-ben; asset bináris a RES-ben. |
| 54.3 | Brand-safe színek/fontok és kontrasztellenőrzés | DSN-001, DSN-007, QA-005 | Automatikus ellenőrzés és emberi felülvizsgálat. |
| 54.3 | Globális és komponensszintű tokenek, theme-változatok és dark/light | DSN-001–006, DSN-016 | A tokeneknek és komponensvariánsoknak egyetlen definíciója van. |
| 54.3 | SVG/PNG/WebP és megfelelő exportméretek | DSN-015; RES-004, RES-012 hivatkozás | Exportpresets és biztonságos asset-feldolgozás. |
| 54.3 | Licenc, forrás, tulajdonos, verzió és asset-használati helyek | RES-007–009; DSN-003, DSN-014 | A brand UI összesít, a licenc/usage rekord a RES-ben marad. |
| 54.3 | Brand consistency ellenőrzés, AI-javaslat és kézi jóváhagyás | DSN-003, DSN-005, AI-007, AI-012, AI-019 | Az AI csak javaslatot készít; jóváhagyás és kanonikus végrehajtás szükséges. |
| 54.4 | Egy asset registry és asset ID, R2 bináris tárolással, D1 metaadattal | RES-001, RES-002 | Egyetlen kanonikus asset registry. |
| 54.4 | Képek, videók, hangok, ikonok, fontok, dokumentumok, thumbnailök és exportok | RES-001, RES-004, RES-011–013 | Típusonkénti feldolgozás, közös ID- és metadata-szerződés. |
| 54.4 | Egyenkénti/tömeges feltöltés, progress, cancel, retry és megszakadt feltöltés helyreállítása | RES-003 | Feltöltési életciklus és hibatűrés. |
| 54.4 | MIME-/méretellenőrzés, feldolgozási státusz, preview/thumbnail és biztonsági ellenőrzés | RES-003, RES-004, RES-012, OPS-007 | Nem megbízható fájlok nem kerülhetnek közvetlenül publikált kimenetbe. |
| 54.4 | Címke, keresés, gyűjtemény, alt text, licenc, forrás és crop/focal point | RES-005–007 | Kereshető metadata és jogi/akadálymentességi adatok. |
| 54.4 | Használati helyek, függőségi figyelmeztetés és biztonságos archiválás/törlés | RES-008, RES-009 | Törlés előtt az összes hivatkozás és publikus hatás ellenőrzendő. |
| 54.4 | Metaadatmódosítások megjelenése minden hivatkozási helyen | RES-001, RES-008, RES-015 | Referencia alapján történő feloldás; nincs másolt asset-metaadat-forrás. |

**Állapot:** a 54.1–54.4 ellenőrzőpontjai stabil ID-khez és tulajdonosmodulokhoz vannak rendelve. Ez tervszintű szemantikai megfeleltetés; a hozzá tartozó runtime kód, UI, adatmodell, jogosultság és tesztek meglétét még külön kell bizonyítani. A 54.5–54.16 csoportok tételes megfeleltetése nyitott.

### 63.13. Tételes checklist-megfeleltetés — 54.5–54.8

| Forrás | Ellenőrzőpont | Stabil ID / kanonikus modul | Megfeleltetés megjegyzése |
|---|---|---|---|
| 54.5 | Integrációs központ: Twitch, YouTube, TikTok, Discord, Kick és későbbi szolgáltatók | INT-001, INT-002, INT-010, INT-013–016, INT-021 | Közös adapter- és capability-szerződés; a szolgáltatók tényleges API-jogai korlátozzák a funkciókat. |
| 54.5 | Connect/disconnect/reconnect, fiók-/csatornaválasztás, scope és lejárat | INT-006, INT-007, INT-010, INT-013–016 | Kapcsolat-életciklus, scope és channel identity. |
| 54.5 | Tokenfrissítés, revoke, titkos tárolás, CSRF/state és site ownership | INT-003–005, INT-019; SEC-002–004, SEC-008 | Site-scope és secret kezelés szerveroldali kötelezettség. |
| 54.5 | Capability/scope mátrix, API-kvóta, provider health és diagnosztika | INT-002, INT-006, INT-009, INT-018, INT-020 | Nem támogatott provider-műveletet nem szabad elérhetőként megjeleníteni. |
| 54.5 | Webhook aláírásellenőrzés, replay-védelem, deduplikáció, retry és dead-letter | INT-017, INT-008; AUT-006–008, SEC-009 | Provider esemény beérkezése és workflow-futtatás külön felelősség. |
| 54.5 | Szinkronnapló, utolsó siker/hiba, kézi újraszinkron és konfliktusfeloldás | INT-008, INT-020, OPS-002–003 | A domain-adat forrását és sync irányát naplózni kell. |
| 54.5 | Későbbi email, naptár, fizetés, affiliate, CRM és cloud-storage adapterek | INT-021; MKT-001, MKT-004 ahol bővítményről van szó | Későbbi fázis; adapter-szerződés és jogosultság kell, nem ad hoc integráció. |
| 54.5 | Nem támogatott funkció egyértelmű jelölése és alternatív folyamat | INT-018, INT-020, ADM-008 | Capability-gated UI és érthető fallback. |
| 54.6 | Live/offline állapot és adatfrissesség platformonként | LIV-001, LIV-002, LIV-007; INT-011, INT-013, INT-014, INT-016 | A provider adatát a normalizált Live domain szolgáltatja. |
| 54.6 | Cím, kategória/játék, kezdés, nézőszám és elérhető streammetrikák | LIV-003, LIV-004; SCH-012–014 hivatkozás | Csak az adott provider által engedélyezett és elérhető mezők jelennek meg. |
| 54.6 | Stream player/embed és offline fallback | LIV-005, LIV-007; WEB-015 | A publikus oldal a Live domain és biztonságos embed-szerződés fogyasztója. |
| 54.6 | Egyetlen adásrend-domain: események, ismétlődések, időzóna, ütközések | SCH-001–006 | A schedule_items az egyetlen kanonikus adásrend-forrás. |
| 54.6 | Draft/scheduled/confirmed/postponed/cancelled/completed állapot | SCH-001, SCH-005 | Állapotátmenetek és validáció az adásrend-domainben. |
| 54.6 | Twitch/YouTube sync, irány/prioritás, konfliktuskezelés és szinkronelőzmény | SCH-007, SCH-008; INT-008, INT-011, INT-013 | Provider sync nem hoz létre második helyi schedule rekordforrást. |
| 54.6 | Játékprofilok, kapcsolódó tartalom, publikus naptár, countdown és későbbi iCal | SCH-009–015, WEB-016 | Játékprofil és naptár domainkapcsolat; export a SCH tulajdona. |
| 54.6 | Stream előtti checklist, technikai próba, jegyzetek, markerek és highlight-pontok | LIV-006, OBS-008, CNT-018, CNT-021 | A stream-esemény és a tartalomszerkesztési munkafolyamat összekapcsolódik. |
| 54.6 | Multistream célok és platformonkénti metadata csak igazolt capability szerint | LIV-008, INT-018 | Capability-mátrix nélkül nincs garantált multistream támogatás. |
| 54.6 | Unified Chat, platformjelölés, moderációs státusz, küldési engedély és részleges hiba | LIV-009, INT-006, INT-018, COM-009, OBS-007 | Olvasási/küldési jog és moderációs képesség providerenként eltérhet. |
| 54.6 | Felvétel/backup/replay csak tényleges technikai lehetőség és tisztázott tárolási költség mellett | LIV-010, OBS-003, OPS-005–006 | Nincs olyan rögzítési ígéret, amelyet a runtime nem tud igazolni. |
| 54.7 | OBS-párosítás, hitelesítés, kapcsolatstátusz, reconnect és diagnosztika | OBS-002, INT-003–005, OPS-007 | A kapcsolat- és jogosultsági biztonság külön is tesztelendő. |
| 54.7 | Scene/source lista, állapot, scene-váltás, visibility, audio mute/volume a támogatott műveletek szerint | OBS-003, OBS-004 | Csak dokumentált OBS WebSocket-képességek és engedélyezett parancsok. |
| 54.7 | Overlay Studio, browser source, canvas, safe area, méret, pozíció, scene-variáns | OBS-001, OBS-005, OBS-010, DSN-001–006, RES-001 hivatkozás | Overlay-konfiguráció az OBS modulban; brand és média közös forrásból. |
| 54.7 | Alert box és eseményvariánsok follow/sub/gift/cheer/raid/tip/purchase eseményekre, ha elérhetők | OBS-006, INT-018, AUT-001 | Eseményforrás és művelet csak provider capability szerint. |
| 54.7 | Event list, chat box, goal/progress, countdown/timer, now-playing, sponsor/QR/link widget | OBS-001, OBS-006, OBS-010; SCH-009, CAM-003, RES-001 hivatkozás | Widgetek konfigurációja nem másolja az üzleti adatot. |
| 54.7 | Poll, giveaway, loyalty/points, viewer queue és media request csak jogosultsággal és szabályokkal | OBS-007, COM-004, COM-009, COM-012, SEC-007 | Jogosultság, rate limit, moderáció és szolgáltatói korlát szükséges. |
| 54.7 | Widgetteszt, preview, verziózás, rollback és megosztható overlay URL | OBS-008, OBS-010, WEB-004, WEB-007 | Preview és publikus/OBS-kimenet külön ellenőrzendő. |
| 54.7 | Chatbot parancsok, aliasok, változók, timerek, quote/counter, shoutout és FAQ | OBS-007, AUT-004, AUT-008 | A parancs-regiszter és az automatizációs engine együttműködik, de nem duplikálódik. |
| 54.7 | Spam/linkvédelem, slow/follower/sub-only policy ahol a platform engedi, moderációs napló | OBS-007, COM-009, COM-012, SEC-007 | Csak az adott platformon elérhető policy kapcsolható be. |
| 54.7 | Hotkey, Stream Deck/Macro Deck/MIDI/webhook adapter, allowlist, dry-run és végrehajtási eredmény | OBS-009, AUT-004, AUT-009, AUT-014, SEC-007 | Külső vezérlés csak allowlistelt és naplózott műveleteket indíthat. |
| 54.7 | Plugin/widget registry, verzió, kompatibilitás, permission, eredet, frissítés és eltávolítás | MKT-001–004, OBS-010, SEC-002–008, OPS-010 | Későbbi bővítmény-ökoszisztéma külön sandbox- és supply-chain kapuval. |
| 54.7 | Natív OBS plugin vagy desktop companion csak külön, dokumentált biztonsági tervvel | OBS-002, MKT-001, OPS-009–010, SEC-002–008 | Nincs automatikus feltételezés böngészőből elérhető natív funkciókról. |
| 54.8 | VOD, clip, highlight, long-form, Short/Reel, post, image, audio, podcast és replay | CNT-001–005, CNT-020; RES-001 hivatkozás | Közös content rekord, asset ID-referencia és típusonkénti metadata. |
| 54.8 | Közös content ID, platform ID, cím, leírás, thumbnail, időtartam, URL, státusz és jogadat | CNT-001, CNT-007, CNT-011, CNT-022; RES-007 hivatkozás | Platform ID nem helyettesíti a kanonikus belső content ID-t. |
| 54.8 | Keresés, szűrés, rendezés, bulk action, duplikáció-észlelés és gyűjtemények | CNT-005–007 | Lista és bulk műveletek jogosultság- és site-scope szerint. |
| 54.8 | Tartalomnaptár és státuszfolyam: idea/draft/review/ready/scheduled/publishing/published/failed | CNT-009, CNT-010, CNT-013–015 | Állapotgép és publikálási queue a Content Studio tulajdona. |
| 54.8 | Transcript, időbélyeg, speaker/fejezet, felirat, SRT/VTT, fordítás és export | CNT-018, CNT-021, AI-014, LOC-006 | AI-generált anyag jelölése, forrás és emberi review szükséges. |
| 54.8 | AI highlight/clip-javaslat forrás-időbélyeggel, indoklással és emberi választással | CNT-018, AI-014, AI-007, AI-019 | A modell javasol, a creator választ és hagy jóvá. |
| 54.8 | Videóvágás: trim/split/crop/reframe/aspect ratio, felirat, hang, átmenet és brand overlay | CNT-021, RES-004, DSN-005 | Külön render/export pipeline, verzió és asset-hivatkozás. |
| 54.8 | Thumbnail/grafika-sablon, variánsok, platformméretek és preview | CNT-012, DSN-009–015, RES-004 | A sablon/design a DSN-ben, bináris és variant a RES-ben. |
| 54.8 | Platformonkénti cím, leírás, hashtag, CTA, képarány és publikálási státusz | CNT-011, CNT-013–014, INT-018 | Provider-specifikus mezők capability-gated. |
| 54.8 | API-publikálás ahol engedélyezett; egyébként export és kézi közzétételi útmutató | CNT-013–014, INT-018, INT-020, RES-014 | A fallback a szolgáltató által ténylegesen engedett útra vezet. |
| 54.8 | Zene-/videójog, vendéghozzájárulás, lejárat, forrás és eltávolítási kérés | CNT-022, RES-007, SEC-010–011 | Jogadat és takedown életciklus nyomon követhető. |
| 54.8 | Tartalomból weboldali feed, social poszt és analitika ugyanazon canonical rekord alapján | CNT-001, CNT-016, CNT-019–020, ANL-001, ANL-004 | A feed és analytics ugyanarra a content ID-ra hivatkozik. |

**Állapot:** a 54.5–54.8 tételek stabil ID-khez rendelése tervszinten megtörtént; a runtime meglétét és acceptance-teszteket ez nem igazolja. A 54.9–54.16 tételes megfeleltetése továbbra is nyitott.

### 63.14. Tételes checklist-megfeleltetés — 54.9–54.12

| Forrás | Ellenőrzőpont | Stabil ID / kanonikus modul | Megfeleltetés megjegyzése |
|---|---|---|---|
| 54.9 | Publikus fan regisztráció/bejelentkezés, profil, preferencia, adatletöltés/törlés | COM-019, SEC-001, SEC-011 | Külön fan identity; nem keverhető az Admin/workspace accounttal. |
| 54.9 | Posztok, kommentek, reakciók, pollok, kérdések, beküldések és események | COM-003–005, COM-007–008 | Közösségi tartalomtípusok és publikus láthatóság. |
| 54.9 | Követés, értesítés, jelvény, mérföldkő, kihívás és közösségi jutalom | COM-006, COM-010–011 | A későbbi képességek külön státusszal és consent/notification policyvel. |
| 54.9 | Tagsági szintek, exkluzív poszt/video/audio, member-only stream és archívum | SUP-004–006, SUP-010–011, COM-013, COM-018 | Entitlement az SUP tulajdona; a COM csak a közösségi felületet és hozzáférési policyt használja. |
| 54.9 | Discord szerver/csatorna/role mapping entitlement alapján | SUP-009, INT-015, INT-018 | A tagsági entitlement a forrás; Discord role sync csak engedélyezett provider-képességgel. |
| 54.9 | Moderációs queue, report, appeal, korlátozás/tiltás, spamvédelem és audit | COM-009, COM-012, COM-020, SEC-007, SEC-010 | Moderációs művelet naplózott, jogosultság- és rate-limit-védett. |
| 54.9 | AI moderációs javaslat, bizonytalanság és emberi felülvizsgálat | AI-006, AI-007, AI-016, AI-018–019, COM-009 | AI nem hozhat automatikusan visszafordíthatatlan vagy vitatott szankciót emberi felülvizsgálat nélkül. |
| 54.9 | Public/member-only/private hozzáférés szerveroldali ellenőrzése | COM-013, COM-018, SUP-006, SEC-002–003 | Kliensoldali elrejtés önmagában nem authorization. |
| 54.9 | Közösségi szabályzat, adatvédelmi és korhatár-/tartalmi szabályok | COM-020, COM-012, SEC-010–011 | Közzététel előtt jogi/termékdöntés, jelentési és fellebbezési folyamat. |
| 54.10 | Fizikai termék, merch, digitális termék, bundle, limited drop és preorder | STO-001, STO-005–006 | Terméktípus és fulfillment modell egyértelmű. |
| 54.10 | Variánsok, SKU, ár/pénznem, készlet, kategória, kollekció, media és SEO | STO-002–004, STO-006, RES-001, SEO-001–005 hivatkozás | Termékadat a Store-ban; média és SEO a saját kanonikus szerződését használja. |
| 54.10 | Terméklista, termékoldal, keresés, kosár, checkout-integráció és rendelés-visszaigazolás | STO-007–009, STO-019, INT-021 | Checkout provider adapteren át; a siker csak ellenőrzött provider állapot után állítható. |
| 54.10 | Rendelésállapot, fizetés, teljesítés, tracking, cancel, refund és support | STO-009–010, STO-018, SUP-001, OPS-003 | Webhook idempotens; rendelés és entitlement összehangoltan frissül. |
| 54.10 | Kupon, ajándékkártya, promóció, kampány, bundle és lejárat | STO-003, STO-011, STO-019; CAM-001–003 | Promóciós adat és campaign-attribution összekapcsolódik, de nem duplikálódik. |
| 54.10 | Biztonságos digitális delivery, entitlement és visszavonás refund/chargeback esetén | STO-012–013, STO-018, SUP-006, SUP-008, SEC-002–003 | Minden letöltés jogosultság-ellenőrzött és visszavonható. |
| 54.10 | Egyszeri támogatás, visszatérő támogatás, célmérő és köszönőüzenet | SUP-001–003, SUP-010 | Provider státuszától függő támogatási folyamat; ne állítson nem igazolt fizetést. |
| 54.10 | Tagsági előnyök, kedvezmények, termékdrop és tagság–Discord összekapcsolás | SUP-004–012, STO-011, INT-015 | Entitlement és Discord role sync az SUP/INT domain szerződésein keresztül. |
| 54.10 | Szponzorációs media kit, ajánlat, deliverable, határidő, kampánylink és riport | CAM-004–009 | Kampány- és üzleti dokumentumok külön scope és hozzáférés alatt. |
| 54.10 | Affiliate link/kód, jutalék és konverzió csak mérhető/jogszerű keretben | CAM-002, CAM-007, STO-011, ANL-001, ANL-009 | Attribution és consent szükséges; csak igazolt mérésből készül riport. |
| 54.10 | Bevételi források, platformdíjak, refundok és export; nem könyvelési/adótanácsadási helyettesítő | STO-020, SUP-010, CAM-007–009, ANL-005, OPS-007 | Összesítő riport, nem hivatalos könyvelési főkönyv. |
| 54.10 | Fizetési, adózási, számlázási, fogyasztóvédelmi és GDPR-követelmények ellenőrzése | STO-014, STO-019, STO-021, SEC-010–011, OPS-010 | Integráció és kereskedelmi indulás előtt kötelező jogi/adózási felülvizsgálati kapu. |
| 54.11 | Platformonkénti követő-/nézettség-/engagement-/streamidő-mutatók, ha elérhetők | ANL-001, ANL-003–004, INT-018 | Csak provider által ténylegesen elérhető metrikák; egység és frissesség megjelenítése. |
| 54.11 | Tartalom- és csatorna-összehasonlítás, trendek, időszakok és célok | ANL-004, ANL-007, ANL-010, CAM-007 | Összehasonlítható metrikák; hiányzó vagy eltérő definíciók jelzése. |
| 54.11 | Adatforrás, időbélyeg, frissesség, becsült/valós adat és hiányzó metrika jelzése | ANL-008, ANL-009 | Minden chart/report a forrást és adatminőséget közli. |
| 54.11 | Webanalitika, UTM, konverzió, SEO és publikált oldalak teljesítménye | ANL-002, ANL-007, ANL-009; CAM-002; SEO-005 | Consent és retention policy, plusz SEO- és webes forrásadat. |
| 54.11 | Thumbnail/cím/időzítés kísérletek és mérhető eredmények, ha elég adat áll rendelkezésre | ANL-004, ANL-010, CAM-001–003, CNT-011–012 | A/B teszt csak megfelelő mintánál; bizonytalanságot közölni kell. |
| 54.11 | Kampány-/szponzorriport, CSV/JSON export és időszakos jelentés | CAM-007–009, ANL-007, OPS-007 | Export a forrást, időszakot és definíciót is tartalmazza. |
| 54.11 | AI-elemzés hipotézisekkel, forrással és bizonytalansággal; nem garantált növekedési ígéret | AI-004, AI-012–013, AI-015–016, AI-018; ANL-008 | A javaslat forrásolt és nem garantál üzleti eredményt. |
| 54.12 | Vizuális trigger → condition → action → branch modell | AUT-001–004, AUT-013 | A vizuális builder a workflow engine sémáját szerkeszti, nem saját runtime-ot. |
| 54.12 | Triggerek: stream, platformesemény, schedule, tartalom, rendelés, tagság, webhook, időzítés | AUT-001–002, INT-017, LIV-006, SCH-001, CNT-001, STO-018, SUP-006 | Triggerforrások kanonikus domain eventjeiből; nem polling-másolatokból, ahol elkerülhető. |
| 54.12 | Akciók: értesítés, draft, címke, export, overlay/OBS parancs, publikálási előkészítés | AUT-004, AUT-014, OBS-004, CNT-013, NTF-001–005 | Csak engedélyezett domain-command és scope alapján fut. |
| 54.12 | Sablonok, verziózás, aktiválás/leállítás és jogosultság | AUT-010, AUT-013, SEC-002–003 | Változtatáskor verzió és audit; owner kontrollálja az aktiválást. |
| 54.12 | Dry-run, preview, jóváhagyás, idempotency, rate limit, retry, timeout és napló | AUT-006–009, AUT-011, SEC-007 | Végrehajtás előtt szimuláció és permission check. |
| 54.12 | Sikertelen ág, karantén, értesítés, kézi helyreállítás és rollback/kompenzáció | AUT-007–008, AUT-012, OPS-003, OPS-009 | Helyreállítható és auditált futási életciklus. |
| 54.12 | AI-ból létrehozott workflow először draft/szimuláció; csak jóváhagyás után éles | AI-005–009, AI-019, AUT-009–010 | AI workflow-draftot ad; élesítés külön jóváhagyási pont. |

**Állapot:** a 54.9–54.12 tételek stabil ID-khez vannak rendelve. A hozzájuk tartozó runtime, jogosultsági és acceptance bizonyíték külön ellenőrzendő; a 54.13–54.16 tételes megfeleltetése nyitott.

