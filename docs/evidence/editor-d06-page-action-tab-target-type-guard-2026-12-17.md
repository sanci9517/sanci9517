# D-06: Page Action Tabs cél típusellenőrzése

## Eredmény

Az EDT-039 `select-tab` Page Action futásidejű ellenőrzése most csak valódi Tabs node-on hajtódik végre. A runtime megköveteli a `data-content-type="tabs"` típust, az adott cél node közvetlen `.creator-tabs` csoportját, és azt, hogy a kiválasztott tab ehhez a csoporthoz tartozzon és ne legyen letiltva. Egy másik komponens belsejébe hibásan ágyazott `.creator-tabs` csoport nem jogosít tabváltásra. A Save/Publish elkülönítés és a többi Page Action változatlan.

## Ellenőrzések

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/page-interaction-timer-lifecycle.test.js public/editor-v2/tests/page-interactions.test.js` — **33/33 PASS**; a hibás célmarkup negatív regressziója is lefedett.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-page-interactions.test.js` — **2/2 PASS**.
- `npm run test:editor` — **734/734 PASS**.
- `npm run typecheck`, `node --test tests/editor-public-asset-cache-bust.test.js` (**19/19**), `npm run test:web013:migration-gate`, `python3 tests/plan-contract.test.py` (**22/22**), `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check` (**396 ID**) és `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 553 asset, 3320 KiB / gzip 722.09 KiB.

## Exact-SHA CI, éles kiadás

- Runtime commit: `69e7814ec5eefff77c2403b9ce769cb6de7e59dd`, fast-forward a `v2/foundation` ágon.
- GitHub Actions exact SHA: Canonical Plan `50147169432`, Active Point Audit `50147169442`, F0 baseline `50147169419`, Production Worker source smoke `50147169308` és Twitch Integration Check `50147169418` — **SUCCESS**. Editor Core `50147169303`: az első futás 5. layout shardja egy Chromium oldalletöltési időzítési ellenőrzésnél elbukott; a célzott újrafuttatás a 2. próbálkozásban **SUCCESS** lett (5. shard job `154644752179`, teljes workflow SUCCESS). Az ismétlés a flaky betöltési/assertion tünetet nem reprodukálta.
- Cloudflare Worker Build `a845e9d9-a31f-4165-bce3-a7a37e7fc653`: `success`, `npm run typecheck` és `npm run deploy:safe`. Deployment `17c7f255-9e28-4ef4-896a-48fa1f249ff7`, Worker version `12797cfa-a29f-400b-b040-4875acb4ae54`, **100%** forgalom.
- Éles `/api/health?release=ed039-select-tab-type-guard-20261217`: HTTP 200, `ok=true`, `version=2.0.0`. Exact-source smoke `50147169308` — **SUCCESS**.
- Nem történt D1 írás vagy migráció, R2-művelet, új fizetős szolgáltatás vagy díjköteles művelet. A D1 migration safety gate és a Wrangler dry-run sikeres volt.

## Elfogadási határ

Ez az EDT-039 egyik szűk runtime regressziós részbizonyítéka. A teljes trigger/action/URL/form/accessibility/performance mátrix, a D-06, a `77.44.7.D` blokk és a Visual Editor továbbra is **OPEN / NOT CERTIFIED**. A teljes kétfiókos kézi Editor-elfogadás a tervezett teljes Editor-scope végére halasztott.

## CI-időzítési utókövetés

Az exact-SHA Editor Core első futásában a publikus load-action próba közvetlenül navigáció után kérdezte le a kiválasztott tabot; lassú hosted Chromiumon ez még a runtime betöltési művelete előtt történt. A sikeres shard-újrafuttatás után a teszt assertionjét állapotfeltételre váltottam: megvárja a konfigurált tab tényleges `aria-selected=true` állapotát. A módosított böngészőteszt helyi Chromium futása **2/2 PASS** (182485 ms és 14676 ms). Ez csak tesztszinkronizálás, runtime-forrás és a már ellenőrzött éles Worker változatlan; a korábbi exact-SHA hosted CI eredmény a runtime commitra vonatkozik, az új tesztsorhoz nincs hosted CI-állítás.
