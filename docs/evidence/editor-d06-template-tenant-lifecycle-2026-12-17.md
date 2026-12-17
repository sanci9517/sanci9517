# D-06: közös Editor kezdősablon a második tenantban

## Eredmény

A frissen regisztrált Bravo Creator saját, sessionnel védett Editor útvonalán megnyitotta a közös `creator-schedule` kezdősablon előnézetét, majd abból új oldalt hozott létre. A szerver a Bravo `site_id` értékét kötötte a piszkozat dokumentumához; a sablon neve draft provenance-ként megmaradt, minden node új, egyedi azonosítót kapott, a menetrendhez pedig csak szerkeszthető, nem kitalált időpontot vagy csatorna-URL-t tartalmazó helyőrző került. Az új oldal a létrehozás után unpublished maradt. A SANCI/Alpha oldal- és tenantadat nem változott.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, helyi Worker + D1/R2 + két Creator + Chromium; Bravo template preview → new unpublished draft → site fence, provenance, új node ID-k és biztonságos placeholder; 166839 ms.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/editor-templates.test.js` — **19/19 PASS**, explicit site scope, template catalog, ID-remap, safe schedule draft, tenant-separated saved templates.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-template-start.test.js` — **1/1 PASS**, preview/cancel, starter creation, slug-conflict state retention, Save/Publish distinction.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**; canonical plan and 396-ID traceability **PASS**; `git diff --check` **PASS**.

## Elfogadási határ

Ez az EDT-041 részleges, második tenanton futó automatizált igazolása. A desktop/mobil teljes template-search, cancel, slug-conflict, törlés/restore, site/design-system registry és teljes Editor acceptance továbbra is nyitott. A teljes D-06, a 77.44.7.D blokk és a Visual Editor OPEN / NOT CERTIFIED marad; a kézi/fizikai acceptance a teljes Editor-scope végére halasztott.
