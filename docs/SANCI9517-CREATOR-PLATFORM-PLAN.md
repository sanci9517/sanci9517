## AKTUÁLIS VÉGREHAJTÁSI ÁLLAPOT — 2026-12-14

**Aktív főblokk:** `77.44 / WEB-011`
**Egyetlen következő blokk:** `77.44.7.D`
**Állapot:** OPEN / NOT CERTIFIED. A terv szerkezeti egyszerűsítése nem termékelfogadás, nem runtime release és nem változtatja meg a jelenlegi Editor-kurzort.

**Kötelező platformelv (2026-12-14, OPEN).** Minden meglévő és új modul többfelhasználós. Az ellenőrzött regisztráció automatikusan létrehozza a Creator saját munkaterét, webcímét és elkülönített szolgáltatásait. A második Creator teljes folyamatát az első eredménycsoportban kell igazolni a Visual Editorral együtt. A részletes követelményeket és az elfogadási próbát a 48.A rögzíti. A közös V3 Admin azonos helyi szerepkörhöz és azonos igazolt képességekhez azonos navigációt és munkafolyamatot biztosít, a regisztráció módjától és a webhely címétől függetlenül. Külön korlátozott Creator-admin nem lehet végállapot.

**Egyetlen aktív felhasználói eredmény:** saját, működő brand-webhely kezelése: Admin → oldalak/média → Visual Editor → mentés/újranyitás → előnézet → külön publikálás → publikus oldal, visszaállítás. A V3 közös navigáció ezt akadályozó hibái és a félbemaradt kiadások biztonságos egyeztetése a közös alap része, nem külön fejlesztési program.

**Utolsó igazolt részeredmény (2026-12-14):** a regisztrált Creator Home közös V3 shellje, saját oldalak/Visual Editor/Fiókbiztonság navigációja, keresés és mobil menü élesben kiadva (`e8a6cf270dc5e6ef547c71a93e0199ebfac7b0fa`). Kétfiókos izolált D1/R2/Chromium regresszió, TypeScript, Admin regresszió, migration gate és Wrangler dry-run PASS; Cloudflare 100% rollout és éles health/asset hash PASS. [Kiadási bizonyíték](evidence/creator-admin-shared-navigation-2026-12-14.md). Nem teljes admin- vagy termékelfogadás.

**Igazolt második részeredmény (2026-12-14):** saját V3 téma és felületi részletesség mentése, saját médiatár listázás/keresés/lapozás/előnézet/feltöltés kiadva (`9ea750f2cc0d5930a489ad0ef0f7fb1d79d3cff2`). Célzott két-Creator CI, Wrangler dry-run, Cloudflare 100% rollout és éles forrás smoke PASS. [Kiadási bizonyíték](evidence/creator-admin-media-preferences-2026-12-14.md).

**Igazolt harmadik részeredmény (2026-12-14):** saját média mappák/címkék/gyűjtemények létrehozása, átnevezése, társítása, szűrése és eltávolítása; alt text, védett archiválás/visszaállítás; oldal metaadat/sorrend/másolás/archívum a közös műveletekkel kiadva (`c3ceba5c8fa28859b86b1be88fe0738004c5debc`). Célzott két-Creator CI, regressziók, migration gate, Wrangler dry-run, Cloudflare 100% rollout, F0 és éles forrás smoke PASS. [Kiadási bizonyíték](evidence/creator-admin-media-page-lifecycle-2026-12-14.md).

**Igazolt negyedik részeredmény (2026-12-14):** Creator oldalhierarchia, szülőoldal, draft slug módosítás, publikáláskor életbe lépő site-scoped 308 átirányítás, régi élő URL megtartása a publikálásig kiadva (`be6ae28419b6ce5f2ed0aa09311fa558b0aeef76`). Célzott két-Creator CI, Wrangler dry-run, Cloudflare 100% rollout, F0 és éles forrás smoke PASS. [Kiadási bizonyíték](evidence/creator-admin-hierarchy-redirect-2026-12-14.md).

**Igazolt ötödik részeredmény (2026-12-14):** a Creator saját, verziózott menüfája közös menüszerkesztővel módosítható és külön publikálható; a menü csak publikált saját oldalt vagy engedélyezett külső HTTPS-hivatkozást tesz közzé, a publikus vetület tenant-scope-olt (`2a9f08ea3fb6283755d353d4fad1a6f8f36dc9d1`). A kétfiókos Worker/D1/R2/Chromium regresszió, TypeScript, Admin regresszió, migration gate és Wrangler dry-run PASS; a módosított menüszerkesztő, API, route és publikus vetület production deployja 100%-os. A jelenlegi Creator belépés közös V3 shellt, navigációt, keresést és személyes megjelenítési beállítást kap; a teljes közös Admin Home és az összes többi Admin-modul paritása továbbra OPEN. [Aktuális kiadási és CI-utóellenőrzés](evidence/creator-admin-navigation-release-2026-12-14.md).

**Hatodik részeredmény (2026-12-14):** a Creator fiókban is elérhető a Visual Editor sablonos „Új oldal” folyamata; a szerver az aktív oldalkvótát, hitelesített Creator-tagságot és az eredeti Admin Page Model validációit alkalmazza. A két Creatoros D1/Worker/Chromium teszt 1/1 PASS 390 px mobilon, TypeScript, verziózott asset-contract, plan contract, migration safety gate és Wrangler production dry-run PASS. A `fc53712433bd3a37c99301a643fa5c5ef91468f7` első kiadása 100%-ra rolloutolt; az utóellenőrzés után szigorítottuk a route-ot, és a `ac9dcfc10521f05165b2a262d39051f73278d8ff` hotfixet is 100%-ra kiadtuk. A szerver kizárólag `isPublished:false` létrehozást fogad el; a hamisított publikálási kérés negatív tesztje PASS. Mindkét release health, exact-SHA source smoke és app asset hash PASS. A hotfix Editor Core (`49360656205`) és Twitch (`49360656173`) hosted CI még fut. [Részletes kiadási bizonyíték és fennmaradó kapuk](evidence/creator-editor-page-create-2026-12-14.md).

**Hetedik részeredmény (2026-12-14):** a Creator Visual Editor a saját tenant- és session-scope-olt útvonalakon éri el a meglévő oldal-életciklus kezelést (sorrend, metaadat, másolás, archiválás/visszaállítás, törlési útvonal) és az Admin Editor sablonkönyvtárát; a személyes Editor-beállítások is Creator route-on mennek. A Worker/D1/Chromium teszt a második fiók sablonlistáját, saját sablon létrehozását és izolációját, Editor-beállításait, negatív kontextusteszteket és draft-only oldal létrehozását ellenőrzi. Az exact-source böngészős regresszió **1/1 PASS**, asset-cache teszt **19/19 PASS**, typecheck, migration gate, terv-/traceability-audit és Wrangler dry-run PASS. `088d4dd90d942e63866e27c1e6ce98e959c786ac` Cloudflare Worker Build success; deployment `6248d7f0-fe8b-4f78-938a-62289af31ebe`, version `5cc75b9f-b485-44db-ae3a-17eac0047986`, 100%; health és production `app.js` SHA-256 egyezés PASS. A hotfixhoz tartozó elavult Editor Core futás a pontosabb új commit CI-je miatt cancel lett; az új `088d4dd` Editor Core és Twitch CI még fut. **Ez részleges D-06 eredmény, nem teljes Editor elfogadás.** [Részletes kiadási bizonyíték](evidence/creator-editor-page-create-2026-12-14.md).

**Nyolcadik részeredmény (2026-12-14):** a Creator Visual Editor saját, session-fenced `/creator/{slug}/editor-components` útvonalon használja a meglévő többfelhasználós komponenskönyvtárat. A UI ugyanazt a könyvtárat és komponensműveleteket használja, a route a Creator tulajdonosi/site kontextushoz köti a kéréseket, a második Creator pedig kizárólag a saját üres könyvtárát látja. A kétfiókos Worker/Chromium teszt **1/1 PASS**, komponensroute **38/38 PASS**, komponenskönyvtár Chromium regresszió **5/5 PASS**, cache-bust **19/19 PASS**, typecheck, migration gate, plan/traceability audit és Wrangler dry-run PASS. `21b79fe1b657dc511cab344cafc8366faa9923c3` fast-forward push; Cloudflare Worker Build `124d7aab-6f24-4e19-87d7-29f78e55fa35` **success**, deployment `df41caf7-1246-42ad-a7e4-3a9c88fbb2ba`, Worker version `e48dd320-625e-49ad-9b22-1692cb08e461`, 100%; production health, app hash és exact-SHA source smoke (`49377728748`) PASS. Az exact `21b79fe` Editor Core (`49377723931`) és Twitch (`49377724079`) még fut; F0, canonical plan és active-point audit zöld. **Ez részleges D-06 eredmény, nem teljes Editor elfogadás.**


**Kilencedik részeredmény (2026-12-14):** a Creator belépés most a közös V3 Admin Home és navigációs shellt használja, saját site/session API-kon keresztül tölti a kezdőlap adatait, és a kijelentkezés is a Creator útvonalhoz kötött. Az Editor Forms Inspector a korábbi Admin Forms API helyett a Creator tenant-, tagság- és munkamenet-fenced route-ot használja; az új oldal dialógus csak a fiókbetöltés után kér sablonokat. A kétfiókos Worker/D1/Chromium útvonal **1/1 PASS**, `npm run test:editor` 728 teszt, Forms 121 teszt, Forms Inspector Chromium 9/9, Admin Home 29+8, asset-contract 19/19, typecheck és terv-/migration-gate **PASS**. Runtime commit `e9236a09de1985496ff388669db5944b98638df7`; Cloudflare Build `b0fce974-2d47-4530-8913-9836e5708826` success, deployment `e68f91fb-2809-4b37-b911-22a4fafe4fd8`, Worker version `48f3e67d-a1b2-4165-b90e-2d2d00647bdb`, 100%; health és exact-source smoke `49386885581` **PASS**. A CI startup-assertion utókövetése test-only `d686676574aca7e34a177ab29a2abc8da89000d4` commiton van; d686 F0 és Twitch CI **PASS**, Editor Core (`49387379006`) még a 101-fájlos Chromium layout suite-ban fut. **Részleges D-06 eredmény, teljes acceptance továbbra NOT CERTIFIED.** [Kiadás, helyi tesztek és fennmaradó elfogadás](evidence/creator-v3-home-and-forms-2026-12-14.md).

**Következő konkrét teendő:** zárjuk le vagy diagnosztizáljuk a `d686676574aca7e34a177ab29a2abc8da89000d4` Editor Core CI (`49387379006`) teljes layout lépését; a d686 F0 és Twitch eredmény PASS. Ezután folytassuk a D-06 következő bizonyított Editor-folyamatával, továbbra is Save ≠ Publish szabállyal és két tenantos negatív tesztekkel. A közös V3 Creator Home első átvezetése kész, de a Creator Home fennmaradó oldalak/médiatár/navigációs eszközei kompatibilitási disclosure alatt maradnak. Az összes Admin-modul Creator-fiókokhoz kötése, a teljes Admin Home és a nested URL/SEO továbbra OPEN. Két valódi Creator teljes, bejelentkezett, desktop/Android elfogadása szintén nyitott; fizikai vagy kézi elfogadást nem állítunk a helyi D1/Chromium teszt alapján.

---

# SANCI9517 Creator Platform — egyetlen kanonikus MASTER

## Használat és elsőbbség

Ez a rövid belépő az egyetlen aktuális irányító dokumentum; a 12 részfájl együtt adja a részletes, 396 ID-s termékspecifikációt. A [2026-12-13 előtti központi szöveg változatlan referencia-melléklete](creator-master-reference-2026-12-13.md) megőrzi az összes korábbi követelményt, döntést és bizonyítékot, beleértve a csak ott szereplő részletes Editor/brand szerződéseket. Nem második aktív terv: régi kurzorai, következő feladatai és állapotai történetiek; az itt rögzített aktív kurzor, a 48.A végrehajtási szabály és a 49.UX hatályos V3 specifikáció irányadó. A melléklet alkalmazható normatív követelményeit nem töröljük vagy minősítjük át; eltérés esetén explicit döntéssel, az eredeti ID megőrzésével kell összehangolni. A Git blob azonosító `ea447248a077c7e1040db16906362bfa4659cb05`, méret 2341125 bájt; a melléklet immutábilis, nem naplózási célpont.

- [Munkaszervezés (48.A)](creator-master/part-02-of-12.md#48a--tulajdonosi-végrehajtási-egyszerűsítés-2026-12-13-hatályos-munkaszervezés-termékelfogadás-open)
- [Admin V3 dizájn (49.UX)](creator-master/part-02-of-12.md#49ux--teljes-admin-ux-és-dizájn-megújítása--jóváhagyott-tulajdonosi-irány-2026-12-09)
- [Funkciók forrásmegfeleltetése](evidence/feature-traceability.json)
- [Funkcióelfogadási nyilvántartás](evidence/feature-acceptance.json)
- [Fejlesztői és release-szabályok](../AGENTS.md)

## 41. Aktuális termékállapot és következő lépések

Többfelhasználós Brand & Creator rendszer; SANCI9517 az első tenant, nem kivételes singleton. Az alap a meglévő Workers/TypeScript, D1, R2, Visual Editor v2 és V3 Admin. Az eredeti termékcél, funkciók, jogosultsági és biztonsági szerződések változatlanok. Elsődleges a működő saját brand-oldal és a creator napi folyamatai, az általános brand-profilok és SaaS bővíthetősége megmarad.

| Sorrend | Felhasználói eredmény | Kilépési feltétel |
|---|---|---|
| 1. Aktív | Stabil Admin, weboldal, Editor, média, publikálás | Teljes meglévő 77.44 acceptance, közös V3 Admin két külön fiókkal, önkiszolgáló indulás, Save/Publish külön, tenantbiztonság és publikus paritás igazolt |
| 2. Következő | Twitch Management és chatbot együtt | Engedélyezett API-k, OAuth/EventSub, parancs, moderáció, pontok és biztonságos élő teszt |
| 3. Vár | YouTube, Kick, TikTok, Discord | Providerenként végponttól végpontig használható engedélyezett funkciók; nincs szimulált jogosultság |
| 4. Vár | Adás és tartalom | OBS/overlay, menetrend, média, VOD/Shorts és Content Studio összekapcsolt folyamat |
| 5. Vár | Közösség és üzlet | Hűség, tagság, szponzoráció, támogatás, shop/merch, analitika, kampányok, automatizáció |
| 6. Vár | Teljes platform | Az első csoport önkiszolgáló alapjának bővítése, csapat, lokalizáció, marketplace, AI, további brand profilok, fenntartható SaaS |

Ezek felhasználói eredménycsoportok, nem új ID-k és nem párhuzamos masterek. Az eredeti részletes függőségek érvényesek; közös biztonság, tenantizoláció, a11y, lokalizálhatóság és üzemeltetés nem halasztható későbbre. A kurzor váltása csak az aktuális elfogadás vagy pontosan dokumentált, valóban független blokkoló alapján, a kanonikus ellenőrzések mellett történhet.

## 77.44 / WEB-011 — A teljes Visual Editor és Inspector funkcionális befejezése

- **77.44.7.D / OPEN** — elem-specifikus tartalom, média és D-01–D-07 képesség-/életciklus-elfogadás. D-06 nyitott. A részletes A–F és D-01–D-07 követelmények, sorrend és negatív/pozitív kritériumok a [változatlan referencia 77.44 fejezetében](creator-master-reference-2026-12-13.md#7744--web-011--a-teljes-visual-editor-és-inspector-funkcionális-befejezése-2026-10-17), a 38. Editor katalógusban és a 396 ID szerződésében maradnak.
- **Kész feltétele:** releváns kód és negatív/pozitív teszt, megfelelő böngészős életciklus és Canvas–Public egyezés, exact-source kiadási bizonyíték, teljes kapunál két tenant és összevont kézi/fizikai elfogadás. Az Editor megjelenése változatlan; Save ≠ Publish.
- **77.44.7.D ismétlésmentes batch-végrehajtása (2026-11-23):** minden fejlesztési blokk előtt a D-01–D-07 kanonikus követelményeit a `docs/evidence/feature-traceability.json` stabil ID-ivel, a forrásfájlok hashével és a már meglévő evidence-szel kell egyeztetni. Előbb a legfrissebb exact-SHA teszt-/release-bizonyítékot kell újrahasználni; azonos fájlhash és változatlan elfogadási feltétel mellett auditot vagy teljes tesztet nem ismétlünk. Újrateszt csak megváltozott forrás/runtime SHA, korábbi FAIL/BLOCKED, illetve korábban nem fedett követelmény esetén indokolt; egyébként a következő bizonyított nyitott kritériumra kell továbblépni. Egy batch egy összefüggő képességcsoport stabil ID-it, kódot, negatív/pozitív regressziót, publikus kimenetet és Save/reload/külön Publish határt fogjon össze; a kapcsolódó teszteket és runtime fájlokat egy ellenőrzött változáscsomagba lehet rendezni. **2026-11-26-tól ez a szabály az Editor teljes A–F és D-01–D-07 munkájára is érvényes:** a munka kezdésekor rögzítsük az elfogadási feltételt, a függőséget, a kizárólagos írási fájlkört és a bizonyíték útját. Párhuzamos végrehajtás csak előre szétválasztott, nem átfedő fájlmódosítási területeken megengedett; ha elérhető és hasznos, az ügynökök explicit elfogadási feltételt, bizonyítékútvonalat és kizárólagos fájlkört kapjanak. Független implementáció, read-only review és külön célteszt párhuzamosítható; közös fájlnak egy kijelölt írója van, átfedő patch-et nem készítünk. Közös terv/traceability frissítés, integráció és konfliktusfeloldás, teljes CI-eredmény értékelése, fast-forward push, Wrangler/deploy, production D1/R2-művelet és végső acceptance mindig egyetlen integrált forrásállapotból, sorrendben történik. Változatlan forrás-hash és elfogadási feltétel mellett a sikeres tesztet/auditot újrahasználjuk, nem indítunk redundáns teljes CI-rerunt; módosításnál csak az érintett célteszteket futtatjuk újra, a kiadási kapu pedig a release szabályai szerint továbbra is kötelező. Minden összefüggő batch tartalmazzon pozitív és negatív regressziót, publikus renderelést, Save/reload/külön Publish határ ellenőrzést és pontos státusz/evidence frissítést; a részbatch státusza nem öröklődik belőle D-06-ra, a teljes D-re vagy a teljes Editorra. Árva assetek vizsgálata read-only; production R2-törlés, migráció vagy adatírás külön előellenőrzés és jóváhagyás nélkül tilos. Ez a végrehajtási módszer nem módosítja a kanonikus A–F/D-01–D-07 sorrendet, függőségeket vagy a teljes Editor acceptance kapuját.
- **Következő aktív munka:** a jelenlegi D-06 és az első felhasználói eredmény igazolt akadályainak lezárása a fenti sorrendben. A V3 vizuális alap egységes, de az Editor nem része az admin-redesignnak.

## Munkaszervezés

1. Egy elsődleges eredmény, egy integrátor, legfeljebb két független részmunka ugyanazon eredményben. Kiadás és állapotos műveletek sorosak.
2. Először kód, teszt és futó állapot; a terv nem bizonyítja a funkció meglétét. Meglévő forrást újrahasználunk, nem kezdünk újra megoldott feladatot.
3. Csak az aktuális eredményhez szükséges fejlesztés. Kritikus éles/biztonsági hiba és már megkezdett release biztonsági rendezése kivétel; egyéb célok várnak.
4. Normatív változás a vonatkozó részfejezetbe; hosszú teszt/kiadás/futás napló a docs/evidence/ alá; itt csak rövid aktuális állapot. A frozen referencia nem módosítható.
5. A forrásleltár 396 ID-ja változatlan. A forrásmegfeleltetés (158 PARTIAL_SOURCE, 238 UNVERIFIED a 2026-12-13-i olvasatban) nem készültség. A külön acceptance nyilvántartás egy ID-hoz egy státuszt és bizonyítékot rendel; ismeretlen állapotot nem nevezünk hiánynak.
6. 0 Ft új költség, csak v2/foundation ág, meglévő biztonságos release eljárás, tenant- és adatvédelem, kötelező kapuk. Nincs force push vagy rutinszerű destruktív migráció.
7. Mérjük a lezárt felhasználói folyamatokat, a megmaradt kritikus hibákat és a tényleges release eredményét, nem a commitok mennyiségét.

## Végrehajtási és lezárási rend

**Egy szakasz, egy aktuális átadható eredmény.** A hat szakasz csak függőségi sorrend, nem hat óriási, egyben kiadandó csomag. Egy szakaszon belül a meglévő ID-kból válassz egy végponttól végpontig használható folyamatot. Az eredmény lezárása után azonnal a következő, függőség szerint készre vihető folyamattal haladj; nem kell a teljes szakasz befejezésére várni az egyes biztonságos kiadásokhoz. Az összes eredeti elfogadási kapu továbbra is kötelező.

**Kiválasztás:** először kritikus adatvesztés, jogosultsági vagy éles működési hiba; utána a folyamatot megakasztó hiányzó/részleges funkció, majd a nem blokkoló használhatósági hibák. Új ötlet és kozmetikai finomítás csak akkor kerül sorra, ha az aktuális eredményhez szükséges. A még nem igazolt 396 ID teljes újraauditja nem előfeltétele a következő használható eredménynek.

**Indítás és átadás:** a futás elején legfeljebb egy rövid aktuális feladatleírás az érintett ID-kkal, reprodukálható hibával vagy igazolt hiánnyal, konkrét sikerfeltétellel és a következő művelettel. Ne hozz létre új adminisztratív alblokkot, új tervet vagy külön backlogot. A munka végén ugyanitt csak a valóban nyitott következő műveletet frissítsd; a bizonyíték az evidence-ben és a meglévő acceptance-nyilvántartásban legyen. Kész csak akkor, ha a teljes érintett szerződés, pozitív/negatív teszt, szükséges böngészős/tenant és éles elfogadás igazolt. A már igazolt részfolyamat átadható, de nem örökíti a kész státuszt a teljes ID-ra vagy szakaszra.

**Elakadás:** ha ugyanaz a konkrét akadály két egymást követő futásban érdemben változatlan, ne ismételd ugyanazt a próbát. Rögzítsd a reprodukciót, az utolsó bizonyított állapotot, a hiányzó jogosultságot/függőséget vagy a sikertelen parancsot, és válassz másik függőségkész részfolyamatot ugyanazon célon belül. Ha nincs ilyen, csak a szükséges tulajdonosi döntést kérd vagy a dokumentált kurzorváltási szabály szerint lépj tovább. A biztonsági kaput vagy a készültségi feltételt nem kerülheted meg.

**Készültségi bizonyíték:** a feature-acceptance.json v2 VERIFIED státusza az ID teljes elfogadásához kötött. Kötelező a vizsgált forrás pontos 40 hexadecimális karakteres Git commit SHA-ja, a pozitív és negatív teszt, illetve a kiadás vagy igazoltan nem runtime jellegű elfogadás bizonyítékfájlja a docs/evidence/ alatt; a külső blokkolóhoz pontos ok és feloldási feltétel kell. A strukturális ellenőrzés a mezőket és a bizonyítékfájlok létezését vizsgálja, nem igazolja önmagában a tartalmuk valódiságát. Érintett kód vagy követelmény változásakor a korábbi igazolást felül kell vizsgálni; a változatlan, releváns eredmény újrahasználható.

**Haladás:** a jelentésben a frissen átadott részfolyamat, a VERIFIED-re változott vagy visszanyitott ID-k, az éles hibák és a kiadás állapota szerepeljen. A NOT_REVIEWED nem hibajegy, a forrásleltár nem készültségi százalék. Ne jelents haladást puszta újabb tervszövegtől, ismételt audittól vagy commitdarabszámtól. A heti összesítés a meglévő acceptance-adatokból és release-evidence-ből készüljön, új kézi nyilvántartás nélkül.

## A MASTER 12 része

- [1/12 – MASTER fejezetek](creator-master/part-01-of-12.md)
- [2/12 – MASTER fejezetek](creator-master/part-02-of-12.md)
- [3/12 – MASTER fejezetek](creator-master/part-03-of-12.md)
- [4/12 – MASTER fejezetek](creator-master/part-04-of-12.md)
- [5/12 – MASTER fejezetek](creator-master/part-05-of-12.md)
- [6/12 – MASTER fejezetek](creator-master/part-06-of-12.md)
- [7/12 – MASTER fejezetek](creator-master/part-07-of-12.md)
- [8/12 – MASTER fejezetek](creator-master/part-08-of-12.md)
- [9/12 – MASTER fejezetek](creator-master/part-09-of-12.md)
- [10/12 – MASTER fejezetek](creator-master/part-10-of-12.md)
- [11/12 – MASTER fejezetek](creator-master/part-11-of-12.md)
- [12/12 – MASTER fejezetek](creator-master/part-12-of-12.md)

A 24. fejezet 396 funkcióazonosítója és a 63.0.2 szerződésmátrix változatlan. A referencia és az eredeti részek minden régi követelményét meg kell őrizni; a régi naplóban szereplő állapot nem írhatja felül az aktuális elfogadást.
