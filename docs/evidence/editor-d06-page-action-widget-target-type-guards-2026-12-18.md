# D-06: Carousel és Disclosure Page Action cél típusellenőrzése

## Eredmény

Az EDT-039 futásidejű Page Action-kezelője most a widget markup lekérdezése előtt ellenőrzi a megcélzott oldalcsomópont típusát. A `select-carousel-slide` csak `carousel` célon, az `open-disclosure`, `close-disclosure` és `toggle-disclosure` csak `accordion` vagy `dropdown` célon fut. Hibás típus esetén a művelet nem érinti a DOM-ot, és a natív kattintást sem nyeli el. A korábbi Tabs cél-típusellenőrzés és a tenant- és node-ownership ellenőrzések változatlanok. A közös cache-identitás minden érintett Editor- és publikus renderer-belépési ponton frissült.

## Ellenőrzések

- Page Action célzott tesztek: `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/page-interaction-timer-lifecycle.test.js public/editor-v2/tests/page-interactions.test.js` — **34/34 PASS**.
- Teljes Editor Core: `npm run test:editor` — **735/735 PASS**.
- Chromium életciklus: `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-page-interactions.test.js` — **2/2 PASS** (Save, Preview, Publish elkülönítése és carousel).
- `npm run typecheck`, `node --test tests/editor-public-asset-cache-bust.test.js` (**19/19**), `npm run test:web013:migration-gate`, `git diff --check` és `npx wrangler deploy --dry-run` — **PASS**; a dry-run 553 assetet olvasott, 3320 KiB / gzip 722.09 KiB.

## Exact-SHA CI és CI-idő

- Runtime commit: `7b5547458e70cb550e82ac488a22d23b8e175146`, fast-forward a `v2/foundation` ágon.
- Exact-SHA Editor Core `50217541057` — **SUCCESS**, teljes idő **10:00**, minden 12 layout shard sikeres; a leghosszabb, 4. shard 9:56. Twitch Integration `50217540975` — **SUCCESS** (4:46); F0 baseline `50217541114` — **SUCCESS** (0:49); Production Worker source smoke `50217541020` — **SUCCESS** (1:20).
- A CI-mátrix első újramérése: 8 shard / run `50213895307` **13:49**; 12 kiegyensúlyozott shard / run `50216326297` **8:48**. A runtime SHA teljes futása 10:00 lett, ami az első sikeres 8-shard futáshoz képest **3:49 / 27.7% rövidülés**. A 4. shard maradt a következő szűk keresztmetszet; a mért időadatokhoz tartozó bejegyzéseket a CI-következő optimalizálásnál újra fel kell használni.

## Éles kiadás

- A push automatikusan élesítette a Workert. Aktív verzió: `1488c398-1220-46cd-bd3a-51a41a1348e2`, forgalom **100%**.
- `/api/health?release=ed039-widget-target-type-guards-20261218` — **HTTP 200**, `ok=true`, `version=2.0.0`.
- Exact-SHA source smoke mindegyik megváltozott publikus asset live SHA-256 értékét egyezőnek találta.
- Friss, SELECT-only Cloudflare D1 API preflight: `rows_written=0`, `changed_db=false`; nem történt migráció, D1-írás vagy R2-művelet. Új költség: **0 Ft**.

## Elfogadási határ

Ez az EDT-039 egyik szűk runtime regressziós részbizonyítéka, és nem teljesíti a teljes D-06 vagy `77.44.7.D` kaput. Az aktív tervsorrend változatlan. Az Editor saját Ctrl+C/Ctrl+V vágólapjának két tenant közti izolációját már automatizált, kétfiókos Chromium-próba igazolja, akkor is, ha a böngésző `navigator.clipboard` API-ja nem érhető el; a [részletes EDT-038 evidence](editor-d06-clipboard-cross-tenant-browser-2026-12-17.md) **3/3 PASS** eredményt rögzít. Ez nem Tina éles munkamenetének vagy az operációs rendszer vágólapjának kézi próbája. A teljes A–F / D-01–D-07 és D-06 elfogadás továbbra OPEN / NOT CERTIFIED. A Save/Preview/Publish határ továbbra is különálló.
