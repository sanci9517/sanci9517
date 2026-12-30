# D-06 — Canvas kijelöléshez igazítása (2026-12-30)

**Aktív tervpont:** `77.44 / WEB-011 → 77.44.7.D`, D-06 továbbra OPEN / NOT CERTIFIED. Ez a 38.3 Canvas-vászon eszköztár egyetlen részfunkciója; nem zárja le a tervpontot vagy az Editor elfogadását.

## Megvalósítás

A Canvas eszköztárban és a „További szerkesztőműveletek” menüben megjelent a „Kijelölés igazítása”. Csak megjelenített tartalmi réteg kijelölésekor aktív. Többszörös kijelölés esetén a látható kijelölt gyökérelemek egyesített befoglaló téglalapját méri; az oldal gyökéreleme és nem renderelt/stale elemek nem kerülnek a mérésbe. A nagyítást a meglévő `0.35–1.5` zoomtartományba és a vászon belső margójába illeszti, majd a kiválasztás környezetét a vászonon belülre görgeti.

A művelet szerkesztő-vászon nézetbeállítás: nem hív Page Model parancsot, nem ír piszkozatot, nem ment és nem publikál. A teszt a kiválasztást, Rétegek/Inspector kontextust, a Page Model változatlanságát, valamint az írások számát is ellenőrzi. Az „Igazítás” gomb továbbra is külön, az egész vászonra vonatkozó művelet.

## Ellenőrzések

- `npm run test:editor` — **909/909 PASS** on the locally rebased candidate.
- Canvas alignment, Editor action-catalog és cache-bust célzott tesztek — **68/68 PASS**.
- `tests/browser/editor-canvas-alignment.test.js` Playwright/Chromium — **1/1 PASS**; a fit után a kijelölt elem látható, a kiválasztás megmarad, a piszkozat és az írásszám nem változik.
- `npm run typecheck` — **PASS**.
- Aktív terv, audit és 396 ID-s crosswalk ellenőrzése — **PASS**; funkcionális elfogadás továbbra NOT CERTIFIED.
- A jelölt `de1a197a69e9fb12a7fdd7fea59de809154b820d` exact-SHA F0, active-point audit és Worker source smoke — **PASS** (runok: `52784706933`, `52784706721`, `52784706868`). A Canonical Plan run `52784706951` **FAIL**: a korábbi 64,000 byte-os teszthatár ütközött a 64,432 byte-os, még 64 KiB alatti kanonikus tervvel; az új 65,536 byte-os határ helyi contract tesztje **22/22 PASS**. Editor Core `52784706727` végül **FAIL**-lal zárult: a `200px/150%` böngészőnézetben a Canvas eszköztár fókusz- és zoomgombjai kilógtak. A Twitch run `52784706810` az utolsó ellenőrzéskor még **IN_PROGRESS** volt.

## Keskeny, nagyított nézet regressziókorrekció

A `tests/browser/editor-layout.test.js` hibáját helyben reprodukáltam. A teszt 200 CSS px-es eszköznézetet 150%-os oldalskálával `133×900` effektív viewportként futtat; a vászon toolbarban a fókusz- és nagyítógombok kilógtak és az egyik hit-testje elbukott. Az `editor-refresh.css` legfeljebb 150 px effektív szélességnél elrejti a duplikált középső eszköztárcsoportot, az alsó mobil action sávba teszi a fókusz/zoom vezérlést, két érinthető oszlopot tart és a sáv teljes magasságának megfelelő helyet hagy. A Page Model, mentés, publikálás és D1/R2 nem változik. Az `index.html` stylesheet cache-tokenje és a cache-contract is frissült.

- `EDITOR_LAYOUT_WIDTHS=200 node --test --test-name-pattern='Editor shell has no inaccessible' tests/browser/editor-layout.test.js` — **1/1 PASS**.
- `node --test tests/browser/editor-layout.test.js` — **5/5 PASS**, teljes szélesség/nagyítás-mátrixszal.
- `npm run test:editor` — **909/909 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **49/49 PASS**.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**; canonical plan, active-point audit és 396 ID source crosswalk ellenőrzés **PASS**; `npm run typecheck` **PASS**.
- Wrangler deploy dry-run: exit 0, 5,083.97 KiB feltöltés / 1,069.07 KiB gzip. Production D1 előellenőrzés literal SELECT-ekkel: ledger 95, legutóbbi migráció `0143_editor_component_authored_breakpoint_history.sql`, SQLite objektumok 681, oldalak 48; minden query `rows_written=0`, `changes=0`, `changed_db=false`.
- E tesztjavítás új runtime jelöltjének exact-SHA hosted CI-je és Worker rolloutja még nincs igazolva. Az előző deployment marad éles; kézi/valódi Creator acceptance nincs rögzítve.

## Release és elfogadási határ

Az exact runtime commit `de1a197a69e9fb12a7fdd7fea59de809154b820d` Cloudflare Buildje `6035bf10-8ca0-41f7-a1e1-4970b041589f` SUCCESS; production deployment `2a6f3d41-b0ef-4faa-a758-9cc78b1d20dd`, Worker-verzió `cb7e8f05-cea4-4ed6-8523-4c1dd7b3de74`, 100%. Az exact-SHA production source-smoke PASS; `/api/health`, `/`, `/tina` és `/editor-v2/` HTTP 200. A friss D1 pre/postflight kizárólag ugyanazt a három SELECT-et futtatta (migrációk 95, schema objektumok 681, oldalak 48), mindhárom fázisban `rows_written=0`, `changes=0`, `changed_db=false`; D1/R2 írás nem történt. A Wrangler dry-run exit 0 (5083.97 KiB / 1069.07 KiB gzip). Új fizetős szolgáltatás vagy ismert új költség nincs. A hosted Editor Core/Twitch eredmény és a kézi D-06 acceptance még nincs lezárva.

**Következő lépés:** az új runtime jelölt pushja után az exact-SHA Plan/F0/audit/Editor Core/Twitch/production-smoke CI és a Worker-build/rollout/asset-hash kapu ellenőrzése. A teljes Editor kézi/fizikai elfogadása az összes tervezett Editor-scope elkészülte után, egy összevont próbában történik; a kijelölés nélküli, egy- és többelemes illesztés, viewport/kijelölés-megőrzés és Save ≠ Publish ott szerepel. Kézi PASS nincs rögzítve.
