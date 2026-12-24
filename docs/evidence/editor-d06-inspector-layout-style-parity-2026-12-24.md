# D-06 — Inspector layout CSS-paritás

## Eredmény

Az Editor Canvas–Public összehasonlítás most a CSS Inspector teljes layout-katalógusát is méri: méretek, fizikai és logikai margók/paddingek, képarány, overflow/scroll snap, flex és gap, grid elhelyezés/sávok, szövegkörvonal, átmenetek és animációs CSS-értékek. Az authored/responsive mezők csak akkor kerülnek összevetésre, ha a dokumentumban kifejezetten szerzői értékük van; az alapértelmezett témaértékek nem okoznak hamis eltérést. A registry-teszt mindegyik Inspector CSS kulcshoz megköveteli a paritásmérést, vagy egy külön deklarált geometriai mérési útvonalat.

A böngészőteszt rácsoszlop- és overflow-eltérést állít elő, és ellenőrzi a magyar Inspector-címkéket. A UI továbbra is legfeljebb öt eltérést nevez meg, és jelzi a továbbiak számát. A paritásmérés olvasási művelet; mentési és publikálási viselkedés nem változott.

## Helyi ellenőrzések

- `npm run test:editor`: 795/795 PASS.
- `node tests/browser/editor-public-parity-compare.test.js`: 9/9 Chromium PASS.
- `node tests/editor-public-asset-cache-bust.test.js`: 20/20 PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/sanci-fixed-shell.test.js`: 3/3 PASS.
- `python3 .github/workflows/scripts/run-editor-layout-shard-part.py --shard 2`: teljes shard PASS a Twitch consent UI állapotának megvárásával.
- `npm run typecheck`: PASS; `npm run test:web013:migration-gate`: PASS.
- `npm run deploy:safe -- --dry-run`: PASS; 577 publikus assetet ellenőrzött, deploy nem történt a dry-run parancsból.
- `python3 scripts/build-feature-traceability.py --check`: 396/396 PASS.
- Canonical plan, active-point audit és `git diff --check`: PASS.

## Exact-SHA CI és éles állapot

Runtime commit: `d4bbedbdbe0f3fb5f5a81a0fb9be2fab35c4e533`, fast-forward a `v2/foundation` ágon.

- Runtime commit `d4bbedbdbe0f3fb5f5a81a0fb9be2fab35c4e533`; Editor Core #4615, F0 #2888, Twitch Integration #3985, Production Worker source smoke #1084, Canonical Creator Plan #1845 és Active Point Audit #1387.
- A Core #4615 sikertelen volt a `creator-editor-page-lifecycle-regression` teardown versenyénél: `mf.dispose()` megsemmisíthette a még élő Playwright route által használt D1 stubot. A layout-parity shard és a többi workflow PASS.
- A teardown sorrend javítása három egymást követő helyi futáson PASS. A fix exact-SHA CI-je a javító commit után következik; addig a CI kapu nincs lezárva.
- Javító tesztcommit `d6f78e313154c111f4e15c7b77243c0a81eaccb6`: a Core újrafutott; a Canonical Plan kapu a terv 60,052 bájtos méretét utasította el (felső határ 60,000). A rövid állapotsor csökkentése után a következő exact-SHA CI még függő.
- A d6 SHA Core #4616, F0 #2889, Twitch #3986 és Active Point Audit #1388 PASS; Canonical Plan #1846 a bájtméret miatt FAIL. A méretjavítás `be1aa31dd560844879a5e2056ebd70236a6742e1` alatt helyben 59,984 bájt, a Canonical Plan #1847 és Active Point Audit #1389 PASS, F0 #2890 és Twitch #3987 PASS. Core #4617 a consent/cross-tab shardben a `deny` állapotot egy azonnali olvasásban `allow`-nak látta; a hibás job egyszeri retry-ja is ezt reprodukálta, miközben a teszt önállóan átment.
- A `be1aa31` SHA shard 2 retry-ja ismét ugyanazt a pillanatnyi `allow` értéket adta. A `da6744e8f6ee7d7ba789fa35b196c8223999c1ad` változtatás után a teljes shard még egyszer hibázott `waitForFunction` timeouttal, tehát a hiányzó lépés a megnyitott panel kifejezett láthatóságának megvárása volt.
- A teszt most a consent-panel láthatóságát megvárja a döntés előtt, utána a `localStorage`-ban a várt `deny` módot (5 s korláttal), majd ellenőrzi a média bezárását. A módosított teljes shard helyben PASS. Az új exact-SHA CI a follow-up commit után esedékes.
- Automatikus Worker deployment `526f70f6-9bd3-490b-aad9-18ccac5a98f2`: verzió `246329b7-5459-4ea5-91c0-3a8f6fa0d6d0`, 100% forgalom.
- Production `/api/health`: HTTP 200, `ok:true`.
- Éles és helyi SHA-256 egyezés: `structure-diagnostics.js` `507c5c5f330b0267901ed9676b3e16b8eb54a7cfbd721c69a3761f6639c8c930`; `app.js` `6c29b41e4a05d3fbb72fdfd963a2c6ad811a7421ec3f66f36d6f4c854c5013cc`; `page-renderer.js` `b59b15d592748a65c4f9ea36b2654606beabb6d7d1939257be96a0d16c0929af`.
- D1-migráció és production adatírás nem történt. A kiadás a meglévő Workerre ment; új szolgáltatás vagy ismert új költség nem keletkezett.

## Elfogadási határ

Ez forrás- és tesztbizonyítékkal ellenőrzött D-06 részkiadás. A teljes D-06, `77.44.7.D` és a Visual Editor továbbra OPEN / NOT CERTIFIED; a kézi, két-Creator acceptance még hiányzik.
