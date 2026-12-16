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

További lokális gate-ek és pontos commit/CI/deploy eredmény a commit után frissítendő.

## Elfogadási határ

Ez a `38.13` biztonságos SVG/MIME követelmény egy részszeletének kód- és integrációs bizonyítéka. Nem valós két-Creator acceptance, nem teljes asset picker/icon registry, nem teljes RES/EDT elfogadás. A D-06, a teljes Visual Editor és az Editor mobil/desktop acceptance OPEN / NOT CERTIFIED marad; mentés nem publikál.
