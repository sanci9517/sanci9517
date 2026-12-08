# Admin navigáció és közös felületi keret — 2026-12-07

## Hatókör

Az Admin aloldalak közös navigációs és keretrendszere elkészült az 54.1 meglévő Admin UX követelmény részeként, beleértve a tenant specifikus Twitch és chatbot nézeteket. Ez egy felületi alapréteg, nem a teljes Admin tartalmi újratervezésének vagy a Visual Editor elfogadásának lezárása. A vezérlőpult megtartja a saját navigációját, a teljes képernyős Editor pedig továbbra is dedikált munkaterület.

## Megvalósítás

- Reszponzív, csoportos oldalsáv a valós Admin útvonalakhoz, aktív oldaljelzéssel, ugróhivatkozással és mobil navigációs fiókkal.
- Egységes fejléc és kenyérmorzsa, mobilon helytakarékos elrendezéssel; a meglévő mentés, publikálás, kilépés és egyéb oldalműveletek DOM-elemei áthelyezéskor megőrzik eseménykezelőiket.
- Csak a tenant munkaterületnek átadott `viewer`/`editor` szerepkör szűkíti a navigációt. Ez UX-szűrés, nem jogosultsági határ: a szerveroldali route- és tenant-hozzáférés az irányadó.
- Billentyűzetes bezárás, mobil fiókban fókuszcsapda és fókusz-visszaadás, zárt állapotban `inert`, 44 px-es alap vezérlőmagasság és csökkentett mozgás támogatása.
- A közös CSS/JS közvetlenül a projekt meglévő Admin oldalaiba került. Új csomag, külső szolgáltatás, adatbázis-változás és R2-művelet nem kellett.

## Tervezési hivatkozások

- A meglévő Creator Platform vezérlőpult szolgált a termék saját navigációs, kontraszt- és márkajelzési alapjául.
- A GitHub Primer (MIT) nyílt forrású design system dokumentációja ellenőrzött referencia a navigáció, fókuszjelzés és komponens-konvenciók áttekintéséhez: <https://github.com/primer/react>.
- Primerből kódot vagy függőséget nem másoltunk át; az új keret a SANCI komponenseihez és útvonalaihoz igazodik.

## Ellenőrzések

- PASS: `node --test tests/admin-shell-contract.test.js`
- PASS: `npm run test:admin-home`
- PASS: `npm run test:admin-access`
- PASS: `npm run typecheck`
- PASS: `npm run test:design`
- PASS: `node --test tests/integrations-admin-contract.test.js`
- PASS: `git diff --check`
- PASS: `npm run deploy:safe -- --dry-run` (exit 0; a Wrangler sandbox naplófájlra vonatkozó EROFS figyelmeztetése mellett a dry-run beolvasta az asseteket, bindingokat, majd `--dry-run: exiting now` állapottal kilépett; tényleges deploy nem történt)
- NOT VERIFIED helyben: `tests/browser/admin-shell.test.js`. A helyi Chromium a konténer tiltott `setsockopt` művelete miatt `SIGTRAP` hibával nem indul. A böngészős regresszió az Editor Core hosted CI lépéséhez van kötve; csak a konkrét commit workflow-eredményét lehet PASS-ként rögzíteni.

## Kiadás és fennmaradó feladat

- A közös Admin-shell runtime kód a `8c7fc62bb1230c0fc0d9a8d097342258c8c7e591` commitban került a `v2/foundation` ágra. A későbbi `b371cf47da1653a43ccd8457f10ecfbe3ddf8ffb` Twitch runtime commit az Admin-oldalakat is tartalmazó aktuális éles forráson áll.
- A Worker deployment API legutóbbi állapota: deployment `55290541-7b73-4f68-8cca-15b7bb3d5733`, verzió `6ccfc2fa-c7b9-4bc0-bec4-c7418347172b`, forgalom `100%`.
- A b371-es forrás production smoke-ja sikeres: `/api/health` HTTP 200 és az adott commitban módosított publikus fájlok SHA-256 ellenőrzése egyezett.
- A kanonikus terv workflow a b371-es forráson sikeres (`47940891802`), az aktív tervpont audit is sikeres (`47940892343`), valamint az F0 baseline is sikeres (`47940892326`).
- A teljes Editor Core workflow nem zöld: `47940891814` és a Twitch Integration workflow `47940891836` ugyanazon meglévő integrations böngészőteszt assertionnél bukott. A teszt még a régi megerősítő szöveget várja; a jelenlegi, célazonosítót is megjelenítő megerősítés ettől eltér. Emiatt az Admin-shell mobil Chromium lépés a hosted CI-ben nem futott le. Ezt nem jelöljük sikeresnek; az Admin-shell browser acceptance helyben is blokkolt a Chromium sandbox `setsockopt/SIGTRAP` hibája miatt.
- A 8c7-es exact-source smoke újrafuttatása ebben a körben nem adott záró eredményt. A shell fájlok közvetlen éles SHA-256 kiolvasása megegyezett a forrással: `public/admin-shell.css` `8f105d5c94898b913d4d4be76be320b0d4bd3fca0a4ca4dd8c0118173a64be50`, `public/admin-shell.js` `452fa23911003c9d29faccea465b010a2782354854910f3ba8f69c66c5c207c3`. A tenant HTML backing útvonalak a Worker szándékos 410-es védelmét adják; a felhasználói `/admin/twitch` és `/admin/chatbot` route-ok bejelentkezést kérő 302-t adtak.

A kanonikus terv 54.1 pontja **OPEN / részben megvalósított**, mert az összes Admin oldal tartalmának felhasználói felülvizsgálata és teljes böngészős elfogadása még hátravan. A `77.44.7.D`, a teljes D-blokk és a Visual Editor állapota ettől változatlanul **OPEN / NOT CERTIFIED**; Save ≠ Publish.


## 2026-12-08 follow-up — mobil navigáció és kiadási ellenőrzés

- A böngészős regresszió feltárta, hogy a mobil menü láthatósági átmenete alatt az azonnali fókuszváltás még rejtett elemre eshet. A fókusz átadása a következő képkockára került; a zárt menü láthatóságát a nyitó animáció végére késlelteti a CSS, nyitáskor pedig azonnal láthatóvá válik.
- A mobil teszt most megvárja az első menühivatkozás fókuszát, majd ellenőrzi a Shift+Tab / Tab fókuszkört. A backdrop és a menügomb azonos „bezárás” neve nem okoz többé kétértelmű lekérdezést; a teszt a menügombot választja. Az editor szerepkör elvárt útvonalai között az Adásrend is szerepel.
- Hosted Admin elfogadás: Editor Core run 47974117009, „Run Admin navigation and mobile browser regressions” lépés PASS; test:admin-home, test:admin-shell és test:web013:browser együtt sikeres. A böngészős admin-shell fájl mindkét mobil és desktop tesztje átment. A Twitch Integration Check 47974117039, F0 47974116946, Canonical Plan 47974117084 és Active Point Audit 47974116917 PASS.
- Production Worker source smoke 47974116963 PASS: /api/health HTTP 200, minden módosított publikus asset pontos SHA-256 egyezése. public/admin-shell.css: a3564fde5df0e825733cc075ec237364a9bcd45fed045ca2490374815eb698b1; public/admin-shell.js: d7aacca2002369394e946ab0c5898d3cbc63fab37e948c7cfd806187e3082f7a.
- Aktuális Worker-deployment: 4c9c453b-8347-49e6-82f6-4a855a3aae99, verzió a8014a76-ed5e-4fa6-9cf0-c0be8116057d, forgalom 100%.
- Kiadási kapu: a production D1 API-n kizárólag SELECT 1 AS release_preflight futott; eredmény 1, rows_read=0, rows_written=0, changes=0, changed_db=false. A npm run deploy:safe -- --dry-run exit 0-val lefutott; Wrangler beolvasta az asseteket/bindingokat és --dry-run: exiting now állapotban állt meg. Migráció, R2-művelet, fizetős szolgáltatás és új költség nem volt.
- A teljes Editor Core run 47974117009 még fut, jelenleg a széles Editor layout böngészős regressziójánál. Ezért a teljes Editor és a terv 54.1/Admin-tartalmi felülvizsgálat továbbra sem minősül lezártnak; kizárólag az Admin közös shell és mobil/asztali navigáció elfogadása igazolt.

Változások: 733a5df3 javította a régi integrációs megerősítő szöveget és előrehozta az Admin elfogadást; 779b53a6 korrigálta a mobil menü és a szerkesztői menüpont tesztjét, valamint a workflow-fingerprintet; 1fa3c7cb javította a fókusz időzítését; 10f7ca6d kezelte a nyitó/bezáró CSS visibility időzítését. A 10f7ca6d utáni evidenciafrissítés dokumentáció-only [skip ci] commitként kerül fel, Worker-újradeploy nélkül.
