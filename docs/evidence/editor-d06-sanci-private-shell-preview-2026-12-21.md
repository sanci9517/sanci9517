# SANCI natív fejléc- és láblécpiszkozat együtt megtekinthető a mentett oldallal

Alapfájlok: `v2/foundation` `f318c60b7423348cd9d84f9ef51e82418be393cb`. Helyi részellenőrzés a meglévő SANCI-specifikus, natív közös kerethez. A 77.44.7.D / D-06, a teljes EDT-025/035 és a platformszintű Creator paritás továbbra sem lezárt.

Az Editor **Előnézet** gombja a visszaigazolt mentett oldalt nyitja. Az előnézet saját eszköztárában a **Mentett fejléc- és láblécpiszkozat** kapcsoló külön bekapcsolható. Csak a már elmentett test és a már elmentett SANCI-keret jelenik meg együtt. Az alap előnézet, a publikálási selectorok és az éles tartalom változatlanok. Nem jön létre új oldal, publikus URL, megosztási token vagy adatbázis-migráció.

A jelölt a keretet ugyanazon webhely egyetlen megengedett natív piszkozatából olvassa. A két mentett rekord külön rögzül; már rögzített pillanatkép módosulása nem vált át észrevétlenül friss vagy publikált változatra. A végső SQL-ellenőrzés egyben ellenőrzi a két mentett tartalmat és a munkamenet/site/hozzáférés folytonosságát. Az API és az előnézet nem gyorsítótárazható vagy indexelhető. A vizuális jelölés csak a modell szerint igazolt kanonikus úthoz kerül, a látogatói hivatkozások eredeti célja megmarad.

Helyi bizonyíték:
- `npm run test:editor`: 766 főteszt, 26 sablon, 28 workspace, 3 cookie és 6 böngésző-futtató próba PASS.
- `npm run test:web013`: 165/165; az üzemeltetési migrációs kapu PASS. Webhelyazonosság, névtelen és helyi nézői tiltás, eredeti public/default viselkedés, hibás és utólag kicserélt keret ellenőrizve.
- `npm run test:web013:browser`: 6/6. Valódi Worker + Chromium, hitelesített preview útvonal, mentett keret explicit be- és kikapcsolása, 1440/390 CSS px, fókusz és billentyű, változatlan linkcél és kanonikus aktív jelzés. Külön oldal- és keretpillanatkép; egyik oldal mentése sem történt a tesztben.
- `tests/browser/editor-sanci-route-shell.test.js` + `tests/browser/editor-public-parity-compare.test.js`: 2/2. Publikálási, fallback és külön lapos preview regresszió.
- TypeScript, 19 gyorsítótárteszt, 396 strukturális forráskapcsolat és `git diff --check`: PASS.

Nem történt éles írás, kiadás, fizetős használat vagy valódi fiókokon végrehajtott elfogadási próba. Azonos fióktípusok platformszintű elfogadása nem része ennek a SANCI-keretes munkának.

## Éles kiadás és saját fiókos piszkozatpróba — 2026-12-21, 22:24 CET

- Runtime `58754f8be72abd4eafd282af1e2871c630ba5f2d`; Cloudflare build `490cdec4-5413-4e59-a9a3-56afa44ee9ac` success, Worker `9bbb0691-ff09-45e0-802c-f8015be3610f` 100%; az éles page-renderer bájtpontosan egyezik. Wrangler dry-run PASS; SELECT-only D1 előellenőrzés 80 ledger sor, 0 írás. Exact F0, Canonical Plan, Active Audit, Production source smoke zöld; az Editor Core és Twitch Integration még fut a feljegyzéskor.
- A SANCI közös keretének 5-ös mentett piszkozata: a generikus Főoldal-réteg átnevezve, az Admin hivatkozás képernyőolvasó-címkéje egyértelmű. 320 px-nél nincs vízszintes túlcsordulás; tíz lenyíló menüelem és mindkét lábléchivatkozás 44 px.
- Tulajdonosi bejelentkezett böngésző: Főoldal desktop/320 px, Shop és Adásrend (320 px) saját tartalma együtt látszik ugyanazzal a natív kerettel. Space/Escape és fókusz-visszaadás működik, Shop ki-/bekapcsolás visszaadja a korábbi előnézetet; Adásrend hét gombja és a billentyűzetes napváltás működik együtt. Az eredeti kanonikus linkek maradtak, nem jelentkeztem át más fiókba.
- Olvasási utóellenőrzés: sanci-site-shell, sanci-v3-editor-home, sanci-v3-editor-schedule és sanci-v3-editor-shop is_published=0. Nem történt publikálás, egyedi oldalkód vagy migráció. A 29 oldal teljes vizuális paritása és a platformszintű Creator-keret támogatása nem lezárt.
