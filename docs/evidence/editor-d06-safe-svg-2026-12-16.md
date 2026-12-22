# D-06 részkiadás: biztonságos SVG médiatár (2026-12-16)

## Hatókör

Az Admin médiatár most `image/svg+xml` feltöltést fogad, de csak egy kicsi, explicit SVG-részhalmazt enged át. A Worker a feltöltés előtt UTF-8-ként dekódolja, ellenőrzi és kanonikus XML-ként újraépíti az SVG-t; az eredeti bájtok nem kerülnek D1-be vagy R2-be. A renderer csak a kanonikus binárist kapja. Az SVG-ből kizártuk a scripteket, eseménykezelőket, CSS-t, URL/hivatkozás-alapú erőforrásokat, ismeretlen elemeket és attribútumokat, külső namespace-eket, XML-deklarációkat és entitásokat. Méret-, elemszám- és mélységkorlát védi a parser útvonalát. A privát és publikus SVG-válasz szigorú `default-src 'none'` CSP-t kap.

Az Editor médiafeltöltői és javító-feltöltői engedélyezik az SVG MIME-típust. Minden érintett Editor-import cache tokenje frissült; az asset-cache szerződésteszt ellenőrzi a verziózott függőségi gráfot. Az SVG továbbra is ugyanazon site-scope-olt médiatár/asset-ID útvonalon halad.

## Bizonyíték

- `node --experimental-strip-types --test tests/svg-sanitizer.test.js` — 3/3 PASS.
- `npm run test:media` — 143/143 PASS, beleértve a D1/R2 route-integrációt és a káros SVG elutasítását írás nélkül.
- `npm run typecheck` — PASS.
- `npm run test:editor` — 730/730 PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js` — 19/19 PASS.
- `CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/admin-media-integrity.test.js` — 11/11 PASS.
- `CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/admin-media-workspace.test.js` — 1/1 PASS.
- `CHROMIUM_PATH=/usr/bin/chromium npm run test:media:storage` — 4/4 PASS; a valódi Worker+D1/R2+Chromium SVG-teszt mellett a képfeltöltés/draft/publication/archive, audio/video Save-reload-Publish/playback, valamint a D-06 bulk replacement és revision restore regresszió is zöld.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 --test-name-pattern='real Worker sanitizes uploaded SVG' tests/browser/media-worker-storage.test.mjs` — 1/1 PASS, valódi Worker + izolált D1/R2 + Chromium; ellenőrzi a kanonizált tárolást és kiszolgálást, a publikus URL publikálás előtti 404-ét, a scriptes SVG elutasítását és az írásmentességet.

## 2026-12-22 biztonsági regresszió-utóellenőrzés

- A kanonizációs teszt idempotenciát is követel; a negatív mátrix lefedi a `foreignObject`, animáció, xlink/namespace, lokális URL/hivatkozás, duplikált attribútum, beágyazott SVG, hibás XML-entitás/zárás és trailing comment eseteket, valamint a BOM-ot és a túlméretes path attribútumot.
- A médiaroute-integráció az aktív script, `foreignObject`/iframe, xlink és lokális URL payloadot egyaránt 415-tel elutasítja; a próbák után D1-ben és R2-ben csak az egy korábban elfogadott canonical asset marad.
- `npm run test:media` — 149/149 PASS. A traceability generator `RES-012` pontos forrásai a sanitizer, feltöltési route, unit teszt és médiaroute-integráció; ez csak részleges forráskövethetőségi jelzés, nem elfogadási státusz.

## Kiadás és exact-source CI

- Commit: `86c6b467a4c3c9c96ad19feafcf79df86c3382be`, fast-forward a `v2/foundation` ágra.
- Production D1 előellenőrzés: kizárólag `SELECT name FROM d1_migrations ORDER BY name DESC LIMIT 5`; 5 sor olvasva, 0 sor írva.
- `node scripts/web013-migration-safety-gate.mjs`, traceability check, `tests/plan-contract.test.py` (22/22), canonical plan és active point audit — PASS; kurzor 77.44 / WEB-011 → 77.44.7.D maradt.
- `npx wrangler deploy --dry-run` — PASS, 553 asset fájl, deploy nem történt a dry-run parancsból.
- Cloudflare production deployment `d473fc81-eb53-49a4-8a01-df18db858bda`, version `c349d2d2-3121-4f6c-8b57-90bdca7ce301` (#4823), 100% traffic. `/api/health` 200. Éles `/editor-v2/app.js` SHA-256 `160baa09360762e45fa2be2edcbe64698a7ba44fd47d7181008883c4de94cc91` és `/assets/admin-media.js` SHA-256 `14d1682df20c092833cd0efe45bcd80b953d5b51ce69efa7da1cc3f5e38d7b5d` egyezik a commit assetjeivel.
- Exact-SHA GitHub: F0 baseline (`49710752843`), canonical plan (`49710752951`), active-point audit (`49710752883`), Production Worker source smoke (`49710753003`) és Twitch (`49710752890`) — PASS. Editor Core (`49710752880`) még fut; a módosított Worker media-storage lépése PASS, a teljes Editor layout és záró lépések befejezése még szükséges.

## Elfogadási határ

Ez a `38.13` biztonságos SVG/MIME követelmény egy részszeletének kód- és integrációs bizonyítéka. Nem valós két-Creator acceptance, nem teljes asset picker/icon registry, nem teljes RES/EDT elfogadás. A D-06, a teljes Visual Editor és az Editor mobil/desktop acceptance OPEN / NOT CERTIFIED marad; mentés nem publikál.
