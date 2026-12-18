# D-06 W15-01 — Adásrend örökölt színe

Dátum: 2026-12-18
Ág: `v2/foundation`
Aktív tervpont: `77.44 / WEB-011 → 77.44.7.D`; D-06 és Visual Editor továbbra **OPEN / NOT CERTIFIED**.

## Hibajelenség és javítás

A `public/assets/page-renderer.js` korábbi fallbackje fehér szövegszínt adott a legacy `schedule` elemre, ha annak nem volt saját színe/háttere. Nem vette figyelembe a stílust adó szülőelemeket, így felülírta a normál CSS-öröklést. A helper a szülőlánc feloldott, aktuális breakpoint szerinti színét vizsgálja; a világos fallback csak akkor marad, ha sem az elem, sem az őslánc nem állít színt, és a fallback a sötét panelt szolgálja.

A regresszió eredetileg elbukott: a szülő `#ffd700` színe helyett a renderer `rgb(247, 249, 255)` értéket állított be. A javítás után a teszt ellenőrzi az őstől örökölt színt 320, 700, 768 és 1280 px-en, a saját Adásrend-színt, valamint a sötét panel világos alapértelmezését. A `#ffd700` foreground a tesztben ellenőrzött `#221218` és `#0a0a0e` háttérszínekkel egyaránt meghaladja a normál szöveg 4.5:1 AA küszöbét.

Ez reprezentatív, régi modellű automatizált reprodukció. Az eredeti QA18 v139/v140 Page Model/screenshot nem volt elérhető, ezért ez nem állítja, hogy az eredeti kézi eset fizikailag megismétlődött. A QA18 W15-01 sora OPEN marad.

## Ellenőrzések

- `tests/browser/sanci-schedule-fallback.test.js`: 2/2 PASS
- `tests/editor-public-asset-cache-bust.test.js`: 19/19 PASS
- `tests/sanci-fixed-shell.test.js` + `tests/web013-tenant-preview.test.js`: 11/11 PASS
- `npm run typecheck`: PASS
- `npm run test:editor`: 735/735 PASS
- `npm run test:editor:preview-browser`: 2/2 PASS
- `python3 scripts/check-canonical-plan.py`: PASS, 13 fájl / 396 mapping
- `python3 tests/plan-contract.test.py`: 22/22 PASS
- `python3 scripts/audit-active-plan-point.py`: PASS; partial/unverified státusz megmaradt
- `python3 scripts/build-feature-traceability.py --check`: PASS, 396/396
- `git diff --check`: PASS
- Éles D1 `d1_migrations` readback: kizárólag `SELECT`, 0 írás; a legutóbbi ledger sorokban 0076, 0077 és 0078 sovábbi migration már alkalmazott. A javítás maga adatbázist nem módosít.

## Kiadás

Kódcommit: `7e4e61845f19465e60b1ec28211b33c57dddb183`, normál fast-forward push a `v2/foundation` ágra. A Worker 100%-os éles verziója `71008be7-e0c3-486c-a34c-675a466cd7fe` (2026-12-18 07:28 UTC). A `/api/health` HTTP 200-at adott; az éles `page-renderer.js` SHA-256-ja `bda6f0313870b0fb9c61ab34dd84dd7334fc5abfbbb92dcbc3ce8dc7e7a03720`, egyezik a commit asset hashével. A GitHub `Production Worker source smoke` exact-SHA futása sikeres, a public shell cache-key readbackdal együtt.

Az exact-SHA GitHub Actions eredmények mind sikeresek: Editor Core Test #4420 (beleértve mind a 12 layout shardot és az isolated D1/R2 médiafeltöltést), Twitch Integration Check #3791, F0 baseline checks #2694, Canonical Creator Platform Plan #1692, Canonical Plan Active Point Audit #1248, Production Worker source smoke #965. A Cloudflare dry-run 553 assetet csomagolt, a D1 readback csak SELECT-et használt és 0 írást végzett. A runtime forrás ki lett adva; nincs kézi publikálás, D1 változtatás vagy migráció.

A QA18 eredeti v139/v140 elfogadási lépése ettől még kézi visszatesztet kér, ezért az eredeti W15-01 sor továbbra OPEN, a `77.44.7.D`, D-06 és Visual Editor státusza **OPEN / NOT CERTIFIED** marad.
