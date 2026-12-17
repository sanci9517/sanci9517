# D-06: oldalinterakciós időzítő érvényességi életciklusa

## Eredmény

Az EDT-039 időzített Page Action művelete az indításkori gombállapothoz kötődik. A határidő lejártakor nem fut le, ha a gomb azóta lekerült az oldalról, megváltozott a művelet konfigurációja, letiltottá/rejtetté vagy vizuálisan láthatatlanná vált, illetve a dokumentum háttérbe került. Az érvényes, változatlan gomb továbbra is végrehajtja a megengedett same-page műveletet. Tetszőleges script vagy action nem került be; a Save és a Publish útvonala változatlan.

A közös `authored-content.js` runtime és minden azt importáló kiadott útvonal új cache-kulcsot kapott, hogy az Editor, az előnézet és a publikus oldal azonos javított forrást töltsön be.

## Ellenőrzések

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/page-interaction-timer-lifecycle.test.js public/editor-v2/tests/page-interactions.test.js` — **32/32 PASS**; a frissített, kizárólag életciklustesztes fájl önmagában **8/8 PASS**.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-page-interactions.test.js` — **2/2 PASS**; Page Action draft, reload, Preview, külön Publish, billentyűzetes és carousel folyamat.
- `npm run test:editor` — **733/733 PASS**.
- `npm run typecheck` — **PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**; `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py` és `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396/396 ID; az aktív kurzor nem változott.
- `npm run test:web013:migration-gate` és `npx wrangler deploy --dry-run` — **PASS**.
- Production D1 csak `SELECT` előellenőrzés: 80 migráció, utolsó alkalmazott `2026-12-16 08:13:32`, `rows_written=0`, `changes=0`, `changed_db=false`.

## Éles kiadás és exact-SHA CI

- Forráscommit: `2357bcbb7eaa085a26becbe23f6e27ac64d77622`, normál fast-forward a `v2/foundation` ágon.
- Cloudflare Worker Build `0fa1978c-522b-492d-bac4-1729c19fe829`: `success`, `npm run typecheck` és `npm run deploy:safe`; Worker deployment `f6cb053c-a878-4904-8ca5-86dfbb26d6b4`, verzió `7c4d559f-fe99-442b-89be-be78683f6e48`, **100%** forgalom.
- Éles `/api/health`: HTTP 200, `ok=true`, `version=2.0.0`.
- A commitban megváltozott 19 publikus JavaScript-asset egyenkénti, cache-kerülő éles SHA-256 összevetése: **19/19 egyezés**.
- Exact-SHA GitHub Actions mind **SUCCESS**: Production Worker source smoke `50134728801`; F0 baseline `50134728925`; Canonical Plan `50134729096`; active point audit `50134728989`; Editor Core `50134728840`; Twitch Integration `50134728946`.

## Elfogadási határ

Ez az EDT-039 egyik automatizált, éles forrásra kiadott életciklus-részbizonyítéka. Nem zárja le a teljes EDT-039 trigger/action/URL/form/accessibility/performance mátrixát, a D-06-ot, a `77.44.7.D` blokkot vagy a Visual Editort. Ezek státusza **OPEN / NOT CERTIFIED** marad. A teljes Editorra előírt kétfiókos kézi/fizikai acceptance **DEFERRED**; új költség **0 Ft**, D1-írás/migráció és R2-művelet nem történt.
