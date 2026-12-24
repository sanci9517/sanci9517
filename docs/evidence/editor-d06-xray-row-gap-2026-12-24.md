# D-06 X-ray — rácsoszlop- és sorköz Chromium regresszió

## Eredmény

A valódi Visual Editor böngészőteszt kontrollált, két soros CSS Gridet állít be a vásznon 16 px oszlopközzel és 20 px sorközzel. Az X-ray mindkét sávot a megfelelő X/Y tengelyen méri, képernyőpixelben, a jelölés nem fog pointer eseményt. A státusz mindkét mért elemközt összesíti. A kikapcsolás eltávolítja a sávokat és a diagnosztikai adatot. A teljes teszt változatlanul ellenőrzi a stacking contextet, a vízszintes túlcsordulást, a billentyűzetet és a Save/Publish írásmentességet is.

## Ellenőrzés

- `python3 scripts/run-with-linux-subreaper.py node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-design-audit.test.js`: **2/2 Chromium PASS**.
- `git diff --check`: PASS.

## Korlát és kiadás

Csak a böngészőteszt fixture-je és ellenőrzése változott; X-ray runtime, Worker, production D1/R2, publikált tartalom és konfiguráció nem változott. Deploy nem történt. A legutóbbi igazolt X-ray runtime-kiadás a [korábbi exact-source evidence](editor-d06-xray-diagnostics-live-2026-12-17.md); a mostani tesztforrás módosításához új hosted CI-teszt nem állítunk.

D-06 és `77.44.7.D` **OPEN / NOT CERTIFIED**; ez egy további automatizált mérési eset, nem teljes feature-elfogadás. A kézi/fizikai Visual Editor próbát továbbra is a teljes Editor zárókapujára hagyjuk.
