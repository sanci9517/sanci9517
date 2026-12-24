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

- Runtime commit `d4bbedbdbe0f3fb5f5a81a0fb9be2fab35c4e533`; Editor Core #4615, F0 #2888, Twitch #3985, Worker source smoke #1084, Canonical Plan #1845 és Active Point Audit #1387. A kódhoz tartozó CI Core #4615 egyszer a lifecycle teszt Miniflare/Playwright teardown sorrendjén bukott. A teardown javítása (`d6f78e3`) után Editor Core #4616, F0 #2889, Twitch #3986 és Active Point Audit #1388 PASS; Canonical Plan #1846 csak a 60,000 bájtos méretkorlát miatt bukott.
- A kanonikus fejléc 59,984 bájtra tömörítve (`be1aa31`); a Plan #1847, Active Point Audit #1389, F0 #2890 és Twitch #3987 PASS. Editor Core #4617 a cross-tab consent shardben időzítési hibát talált. A shard-runner ugyanott reprodukálta; a panel láthatóságának megvárása után a teljes 2. shard kétszer helyben PASS.
- Végső docs/teszt commit `4d2a0b879d47fc8f9080c9bb7a01997115c696bf`: Editor Core #4619, F0 #2892, Twitch #3989 és Canonical Creator Plan #1849 mind exact-SHA PASS. A runtime commit d4 óta nem változott, ezért a teszt/docs commitokhoz nem kellett új Worker kiadás.
- Automatikus Worker deployment `526f70f6-9bd3-490b-aad9-18ccac5a98f2`: verzió `246329b7-5459-4ea5-91c0-3a8f6fa0d6d0`, 100% forgalom.
- Production `/api/health`: HTTP 200, `ok:true`.
- Éles és helyi SHA-256 egyezés: `structure-diagnostics.js` `507c5c5f330b0267901ed9676b3e16b8eb54a7cfbd721c69a3761f6639c8c930`; `app.js` `6c29b41e4a05d3fbb72fdfd963a2c6ad811a7421ec3f66f36d6f4c854c5013cc`; `page-renderer.js` `b59b15d592748a65c4f9ea36b2654606beabb6d7d1939257be96a0d16c0929af`.
- D1-migráció és production adatírás nem történt. A kiadás a meglévő Workerre ment; új szolgáltatás vagy ismert új költség nem keletkezett.

## Elfogadási határ

Ez forrás- és tesztbizonyítékkal ellenőrzött D-06 részkiadás. A teljes D-06, `77.44.7.D` és a Visual Editor továbbra OPEN / NOT CERTIFIED; a kézi, két-Creator acceptance még hiányzik.
