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
- A production parent runtime `2fbbad107563503277249d5bf5b897af4c0fccf0` exact-SHA F0, canonical plan, active-point audit és Worker source smoke — **PASS**; Editor Core és Twitch CI az ellenőrzéskor még **IN_PROGRESS**. Ezek nem a jelen jelölt CI-eredményei.

## Release és elfogadási határ

Az éles Worker legutóbbi deploymentje `078207e1-f35e-4103-a678-25fea3fad116`, Worker-verzió `293c0160-7734-4ba1-a3ee-4c5f17367dca`, 100%; a parent `2fbbad107` source-smoke workflow PASS, `/api/health`, `/` és `/tina` HTTP 200. A kijelölés-illesztés még nincs ebben a verzióban. A friss D1 preflight kizárólag három SELECT-et futtatott (migrációk 95, schema objektumok 681, oldalak 48), mindháromnál `rows_written=0`, `changes=0`, `changed_db=false`; production D1/R2 írás nem történt. A Wrangler dry-run exit 0 (5083.97 KiB feltöltés / 1069.07 KiB gzip). A jelen módosítás nincs pusholva vagy kiadva.

**Következő lépés:** a jelölt-SHA exact CI, majd automatikus Worker-build/100%-os rollout ellenőrzése. Ezután kézi Creator-próba szükséges: kijelölés nélküli tiltás; egy és több elem illesztése; viewport- és kijelölésmegőrzés; Mentés/Publikálás változatlanságának ellenőrzése. Kézi PASS nincs rögzítve.
