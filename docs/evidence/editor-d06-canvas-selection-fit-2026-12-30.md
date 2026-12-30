# D-06 — Canvas kijelöléshez igazítása (2026-12-30)

**Aktív tervpont:** `77.44 / WEB-011 → 77.44.7.D`, D-06 továbbra OPEN / NOT CERTIFIED. Ez a 38.3 Canvas-vászon eszköztár egyetlen részfunkciója; nem zárja le a tervpontot vagy az Editor elfogadását.

## Megvalósítás

A Canvas eszköztárban és a „További szerkesztőműveletek” menüben megjelent a „Kijelölés igazítása”. Csak megjelenített tartalmi réteg kijelölésekor aktív. Többszörös kijelölés esetén a látható kijelölt gyökérelemek egyesített befoglaló téglalapját méri; az oldal gyökéreleme és nem renderelt/stale elemek nem kerülnek a mérésbe. A nagyítást a meglévő `0.35–1.5` zoomtartományba és a vászon belső margójába illeszti, majd a kiválasztás környezetét a vászonon belülre görgeti.

A művelet szerkesztő-vászon nézetbeállítás: nem hív Page Model parancsot, nem ír piszkozatot, nem ment és nem publikál. A teszt a kiválasztást, Rétegek/Inspector kontextust, a Page Model változatlanságát, valamint az írások számát is ellenőrzi. Az „Igazítás” gomb továbbra is külön, az egész vászonra vonatkozó művelet.

## Ellenőrzések

- Korábbi lokális jelölt (`5ed60bc8`, f714 előtt): `npm run test:editor` **909/909 PASS**; Canvas/action/cache fókusz **68/68 PASS**; typecheck **PASS**. Ez nem a mostani jelölt exact-SHA bizonyítéka.
- `tests/browser/editor-canvas-alignment.test.js` Playwright/Chromium — **1/1 PASS**; a fit után a kijelölt elem látható, a kiválasztás megmarad, a piszkozat és az írásszám nem változik.
- `npm run typecheck` — **PASS**.
- Aktív terv, audit és 396 ID-s crosswalk ellenőrzése — **PASS**; funkcionális elfogadás továbbra NOT CERTIFIED.
- A jelölt `de1a197a69e9fb12a7fdd7fea59de809154b820d` exact-SHA F0, active-point audit és Worker source smoke — **PASS** (runok: `52784706933`, `52784706721`, `52784706868`). A Canonical Plan run `52784706951` **FAIL**: a korábbi 64,000 byte-os teszthatár ütközött a 64,432 byte-os, még 64 KiB alatti kanonikus tervvel; az új 65,536 byte-os határ helyi contract tesztje **22/22 PASS**. Editor Core `52784706727` végül **FAIL**-lal zárult: a `200px/150%` böngészőnézetben a Canvas eszköztár fókusz- és zoomgombjai kilógtak. A Twitch run `52784706810` az utolsó ellenőrzéskor még **IN_PROGRESS** volt.

## Keskeny, nagyított nézet regressziókorrekció

A `tests/browser/editor-layout.test.js` hibáját helyben reprodukáltam. A teszt 200 CSS px-es eszköznézetet 150%-os oldalskálával `133×900` effektív viewportként futtat; a vászon toolbarban a fókusz- és nagyítógombok kilógtak és az egyik hit-testje elbukott. Az `editor-refresh.css` legfeljebb 150 px effektív szélességnél elrejti a duplikált középső eszköztárcsoportot, az alsó mobil action sávba teszi a fókusz/zoom vezérlést, két érinthető oszlopot tart és a sáv teljes magasságának megfelelő helyet hagy. A Page Model, mentés, publikálás és D1/R2 nem változik. Az `index.html` stylesheet cache-tokenje és a cache-contract is frissült.

- `EDITOR_LAYOUT_WIDTHS=200 node --test --test-name-pattern='Editor shell has no inaccessible' tests/browser/editor-layout.test.js` — **1/1 PASS**; teljes `node --test tests/browser/editor-layout.test.js` — **5/5 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **51/51 PASS**; `python3 tests/plan-contract.test.py` — **22/22 PASS**; canonical plan, active-point audit és 396 ID crosswalk — **PASS**.
- `node --test tests/browser/editor-style-copy.test.js` — **1/1 PASS**. A szélesebb helyi `npm run test:components` futásban egy másik Creator-workspace próba elérte az 5 perces fixture timeoutot; ezt külön rögzítem, nem minősítem a célzott layout/cache tesztek sikerének.
- A 57db2f442 exact-SHA CI-ben Plan, F0, audit és source-smoke PASS. Editor Core először egy nem módosított `editor-style-copy.test.js` szinkron darabszám ellenőrzésen hibázott, majd a teljes Editor Core a shard egyszeri újrafuttatása után **PASS** lett. A Twitch run a legutóbbi lekérdezéskor még futott.
- A release előtti Wrangler dry-run exit 0; SELECT-only D1 preflight: 95 migráció (`0143_editor_component_authored_breakpoint_history.sql` a legutolsó), 48 oldal; minden query `rows_written=0`, `changes=0`, `changed_db=false`. D1/R2 írás nem történt.

## Release és elfogadási határ

Az általunk kiadott `57db2f442da0a26a2b4f654cbe1a9eeedb0588ae` Worker deploymentje `c748db9d-bcb9-4e8e-a945-c43511532b09`, verziója `93f07d17-48d9-484c-a2e2-388c901040e1`, 100%. A source-smoke PASS; `/api/health`, `/`, `/tina`, `/editor-v2/` HTTP 200. Az élő `editor-refresh.css` és `/editor-v2/` SHA-256 megegyezett a 57db2f442 exact tree bájtjaival.

A legfrissebb, Aszi által integrált runtime `a08577017dd8c8d87b785d35539eb328e1af98c5` (direkt komponensvariánsválasztóval); deployment `79beaec2-02a0-4e70-8414-29671e420c94`, Worker-verzió `0982f988-e539-4422-b4e8-58c1b93e39ca`, 100%. Az exact source-smoke PASS. `/api/health`, `/`, `/tina`, `/editor-v2/` HTTP 200; élő `editor-refresh.css` és HTML hash megegyezik az a08577017 fájljaival. a085 F0/plan/audit PASS; Editor Core és Twitch a legutóbbi ellenőrzéskor IN_PROGRESS. Az `ad8bd2f66` HEAD dokumentációs commit.

**Frissített runtime:** a későbbi `17ac21bcab1f9106aa2beacf1b214238057d16cc` a családi szöveghely-deklarációt is tartalmazza. Deployment `1dd7e1b2-da4c-4681-8b2f-8b8fc1452e72`, Worker-verzió `1bb1f9f3-74f3-4d79-b62c-4a28468ee333`, 100%; `/api/health`, `/`, `/tina`, `/editor-v2/` 200. Az új runtime HTML, `app.js`, `component-library.css` és szöveghely-modulok éles SHA-256-e egyezik a `17ac21bc` fájaival; exact source-smoke PASS. Editor Core exact CI PASS, Twitch még fut. Ez a kumulatív runtime a narrow-zoom javítást is tartalmazza; nincs új külön zoom módosítás ebben a commitban.

A `57db2f442` F0 `52790976274`, Plan `52790976246`, audit `52790976267`, production source-smoke `52790976269`, Editor Core `52790976374` PASS (Editor layout shard 1 újrafuttatva); Twitch `52790976232` még folyamatban. a085 futásai: F0 `52791753268`, Plan `52791753299`, audit `52791753281`, source-smoke `52791753307` PASS; Editor `52791753280` és Twitch `52791753252` IN_PROGRESS.

Az új fizetős szolgáltatás vagy ismert új költség nem merült fel. Production D1 preflight csak SELECT volt, minden metaadat `rows_written=0`, `changes=0`, `changed_db=false`; D1/R2 írás vagy migráció nem történt. A teljes D-06 kézi/valódi Creator acceptance **OPEN / NOT CERTIFIED**; kézi PASS nincs rögzítve.

**Következő lépés:** a `17ac21bc` exact Editor Core és Twitch futás completionjének ellenőrzése; utána a teljes Visual Editor összevont kézi acceptance, külön tulajdonosi visszaigazolással. Mentés és publikálás külön marad.
