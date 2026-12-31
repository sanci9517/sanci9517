# D-06 QA-W2-01 Accordion gyermekbeszúrási regresszió — `8ae5b4eb`

## Hatókör és állapot

A célzott hibajavítás a valódi palettás Accordion-gyermekbeszúrást és az explicit Save/Preview/Publish útvonalat védi. Ez nem teljes Editor-elfogadás vagy teljes D-06 elfogadás. `77.44 / WEB-011 → 77.44.7.D`, D-06 és QA-W2-01 továbbra OPEN / NOT CERTIFIED.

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
- `python3 tests/plan-contract.test.py`: PASS, 22/22.
- `npm run test:web013:migration-gate`: PASS.
- `python3 scripts/build-feature-traceability.py --check`: PASS, 396/396 source mapping; acceptance státusz változatlan.
- `git diff --check`: PASS.

Az első Chromium indítás a sandbox `listen EPERM` hibája miatt fixture szerver előtt megállt. Ugyanaz a parancs a helyi `127.0.0.1` tesztszerver indítására adott engedély után 1/1 PASS lett; az első kísérlet nem számít sikeres tesztnek.

## Production és exact-SHA kapuk

A runtime commit `8ae5b4eb3cd1b2e32932d5aa40cb2e94ce1bb1a5` normál fast-forwarddal került `v2/foundation`-re. A production rollout `eebbbcab-215e-4ea5-836f-bbe4813bcdec`, Worker `223dc479-bf16-440d-93ad-f9a9161083c8` (#5258), 100% forgalom. Exact-SHA source-smoke run `52991091189` PASS: `/api/health` HTTP 200 és mind a 33 megváltozott publikus asset/forrás byte-hash egyezik. A Cloudflare exact-source Build `a58e686a-72ef-43d2-9dff-4098e0ff2eaf` SUCCESS; az automatikus deployment sikeres volt, kézi deploy nem kellett.

A production D1 Cloudflare API-n futó, SELECT-only preflightja és az automatikus rollout utáni postflight ugyanazokat az értékeket olvasta: 95 migration marker, 48 oldal, 812 Editor revízió, 55 médiabejegyzés. Minden egyes lekérdezés `rows_written=0`; production D1 írás/migráció nem történt.

Exact-SHA `8ae5b4eb` GitHub Actions **6/6 SUCCESS**: Canonical Creator Platform Plan `52991087547`, Active Plan Audit `52991087534`, F0 `52991087406`, Production Worker source smoke `52991091189`, Editor Core `52991087306` (19/19 jobs), Twitch Integration `52991087413`. A dry-run Wrangler 4.130.0 alatt 776 assetet olvasott, `--dry-run: exiting now`; a sandbox log path írására figyelmeztetett, de a dry-run sikeresen kilépett.

Owner live r62 Windows Chrome QA (16:43 CET) Search és Gomb Accordion-gyermeket adott hozzá a palettából; mindkettő az első `<details>` panelen belül jelent meg. Alt+Left/Right és pointeres Layers drop reprodukálhatóan változtatta/visszaállította a nestinget. Hét Undo, hét Redo, hét végső Undo és reload pontos ID-/állapot-visszaadást igazolt: az Editor az r62 revíziót `Mentve` állapotban mutatta, az oldallistában pedig 38 opció volt; 0 diagnosztika. No Save, Publish or production write. A 16:47 CET browser zoom ellenőrzés 125% és 150% esetét, fókusz-visszatérést, az r62 mentett revíziót, a 38 oldallista-opciót és Ctrl+0/reload visszaállást rögzített; nincs teljes WCAG/280/320/touch állítás. UI-07 és A11Y-04 PARTIAL marad. INS-14 célzott nested Accordion interakciói igazoltak, a teljes sor PARTIAL. Részletek a sorregiszterben.

## Határok

A `docs/evidence/feature-acceptance.json` 396 stabil ID-státusza nem változott. A soronkénti owner evidence nem jelent szélesebb funkció-elfogadást. D-06, a teljes D-blokk és a Visual Editor továbbra **OPEN / NOT CERTIFIED**. Nincs új költség (0 Ft).
