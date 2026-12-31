# D-06 QA-W2-01 Accordion gyermekbeszúrási regresszió — `f9685f51` ellenőrzés

## Hatókör és állapot

A célzott hibajavítás a valódi palettás Accordion-gyermekbeszúrást és az explicit Save/Preview/Publish útvonalat védi. Ez nem teljes Editor-elfogadás, nem hosted CI, és nem production release. `77.44 / WEB-011 → 77.44.7.D`, D-06 és QA-W2-01 továbbra OPEN / NOT CERTIFIED.

## Javítás

- Az Accordion eltávolítva a leaf node típusok közül, ezért modellezett gyermekei fogadhatók.
- Authored Accordion/Dropdown gyermekei a Canvasban és a publikus rendererben az első `<details><div>` disclosure panelbe kerülnek.
- Az Editor app, renderer, publikus oldal és szerver által generált brand route cache-identitása frissült.
- Nincs D1 migráció, Page Model-sémaváltás vagy új függőség.

## Ellenőrzés

Pontos tesztelt alap: helyi `v2/foundation` `f9685f51f5782eb14d57ee57c26cb9d45b5340ab`.

- `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-qa-w2-01.test.js`: **1/1 valós Chromium PASS**. Valódi palette Search child, Layers indent, Alt+Right, pointeres drop, Undo/Redo, Inspector, Save/reload, Safe Preview, külön Publish és üres root/fallback 1440/768/390px.
- Célzott regressziós csomag `tests/editor-public-asset-cache-bust.test.js`, `public/editor-v2/tests/editor-blocks.test.js`, `public/editor-v2/tests/element-insertion.test.js`, `public/editor-v2/tests/layer-drop.test.js`, `public/editor-v2/tests/capability-contract.test.js`: **5/5 PASS**.
- `npm run test:editor`: sablon 3/3, preferencia 36/36, subreaper runner 6/6, Editor unit 77/77 — **minden rész PASS**.
- `npm run typecheck -- --pretty false`: PASS.
- `python3 scripts/check-canonical-plan.py`: PASS, egy 13 fájlos master és 396 source mapping.
- `python3 tests/plan-contract.test.py`: PASS, 15/15.
- `npm run test:web013:migration-gate`: PASS.
- `python3 scripts/build-feature-traceability.py --check`: PASS, 396/396 source mapping; acceptance státusz változatlan.
- `git diff --check`: PASS.

Az első Chromium indítás a sandbox `listen EPERM` hibája miatt fixture szerver előtt megállt. Ugyanaz a parancs a helyi `127.0.0.1` tesztszerver indítására adott engedély után 1/1 PASS lett; az első kísérlet nem számít sikeres tesztnek.

## Kiadási kapuk

A production D1 Cloudflare API-n futó, SELECT-only preflightja 95 migration markert, 48 oldalt, 812 Editor revíziót és 55 médiabejegyzést olvasott; minden lekérdezés `rows_written=0`. Nincs production adatírás.

Az exact `f9685f51` előtti párhuzamos commit GitHub Actions eredményei 4/4 PASS, de ezek nem a QA-W2-01 jelölt SHA-jának eredményei. A QA-jelölt commit, exact-SHA CI, Wrangler dry-run, push és production release még nyitott.

A PAGE-05 külön, live `64ab64c` r62 Windows Chrome pointeres visszamérése row registerben szerepel. Ezen nem történt Save/Publish, ezért PAGE-05 PARTIAL marad.

## Határok

A `docs/evidence/feature-acceptance.json` 396 stabil ID-státusza nem változott. A soronkénti owner evidence nem jelent szélesebb funkció-elfogadást. D-06, a teljes D-blokk és a Visual Editor továbbra **OPEN / NOT CERTIFIED**. Nincs új költség (0 Ft).
