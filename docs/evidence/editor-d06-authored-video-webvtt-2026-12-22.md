# D-06 — WebVTT felirat az authored Video elemen

**Állapot:** EDT-018 és a közös Asset Picker/renderer részblokk. `77.44.7.D`, EDT-018, D-06 és a teljes Visual Editor OPEN / NOT CERTIFIED.

## Változás

- Az authored Video Inspector a tenant saját Médiatárából választhat `text/vtt` feliratot és BCP 47 nyelvkódot. A kiválasztott ID-val `<track kind="captions">` kerül az Editor Canvasra hitelesített privát útvonalon.
- A publikus renderer csak a publikált videó pontos, site-scoped VTT-hivatkozását jeleníti meg. A mentett piszkozat nem ad publikus hozzáférést; a külön Publish után a Worker csak az aktív, azonos webhelyhez tartozó `text/vtt` assetet szolgálja ki. Hiányzó/hibás azonosító, nyelv, MIME, videoforrás és idegen tenant továbbra is blokkolt.
- Nincs séma-, D1- vagy R2-módosítás; nem jött létre fizetős szolgáltatás vagy új díj.

## Ellenőrzés

- `node --test public/editor-v2/tests/element-content.test.js tests/editor-content-initial-publication-contract.test.js` — **PASS**; WebVTT mező, BCP 47 pozitív/negatív, Editor/public renderer.
- `npm run test:media` — **148/148 PASS**, privát WebVTT, MIME-szerep, publikált azonos site, archív és draft usage.
- `node --test tests/browser/editor-legacy-media-parity.test.js` — **4/4 PASS**, authored Inspector Picker, Save, újratöltés, privát preview és külön Publish.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — **1/1 PASS** (~206 s), izolált D1/R2 + Worker + Chromium két-Creator folyamat. A Bravo által feltöltött VTT-t Alpha sem privát útvonalon, sem Alpha Médiatárából nem olvashatja; a Save piszkozat marad; az újratöltés megőrzi a tracket; a külön Publish csak Bravo oldalán teszi elérhetővé; a publikus track nyelve `hu`.
- `npm run test:editor` — **769/769 PASS**.
- `npm run typecheck`, `npm run test:web013:migration-gate`, plan contract **22/22**, traceability **396 mapping**, canonical-plan és `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 562 asset; deploy nem történt.
- Production D1 ledger SELECT: `0078_media_asset_caption.sql` a legfrissebb bejegyzés, `rowsWritten: 0`.

## Kiadás

- Runtime commit: `d683362256b8b5af3e7b06c7f9281de8cca7adef` (`feat(editor): support authored video captions`), `v2/foundation` push PASS.
- `npm run deploy:safe` PASS; a kapu ellenőrizte a migrációkat, és nem futtatott D1-migrációt.
- Production Worker version `f9736cbf-38e2-4ba2-b3e0-75f018157d60`, deployment `c949087d-383e-4b86-95fa-2d82c03b9c58`, traffic **100%**.
- `/api/health?release=d683362256b8b5af3e7b06c7f9281de8cca7adef` — HTTP 200, `ok: true`.
- Exact-SHA GitHub workflows: Editor Core #4528 PASS; F0 baseline #2801 PASS; Twitch Integration #3898 PASS; Canonical Plan #1782 PASS; Active Point Audit #1331 PASS; Production Worker source smoke #1032 PASS.
- A source-smoke az éles publikus fájlok pontos SHA-256 értékét ellenőrizte a commit ellen.

## Korlát

Ez a részblokk nem zárja le a teljes médiatár/Editor tenant-paritást, D-06-ot vagy a Visual Editort. A két-Creator WebVTT ellenőrzés automatizált, izolált tesztfixture; nem éles fiókok kézi acceptance-e. Teljes kézi acceptance-t még nem kértünk.
