# D-06 — Galéria és Lapozható képek reszponzív szélességváltozatai

**Állapot:** implementált, ellenőrzött részblokk. A 77.44.7.D, a teljes D-06 és a Visual Editor elfogadása továbbra is **OPEN / NOT CERTIFIED**. A teljes Editor acceptance és a későbbi egyesített kézi próba továbbra is szükséges.

## Változás

- A Gallery és Carousel minden saját képsorához ugyanaz az opcionális `responsiveAssets` és `sizes` szerződés tartozik, mint az önálló Image elemhez. Legfeljebb nyolc, külön site-hoz kötött Médiatár-asset és 320–7680 px közötti egyedi szélesség adható meg.
- Az Inspector támogatja a képsoron belüli változatlista hozzáadását, kiválasztását, szélességmódosítását és törlését. A strukturális sorfrissítés megőrzi az aktív sor állapotát; az értékek az adott Gallery/Carousel elem alatt maradnak.
- Save/Publish validálja az egyedi asseteket és szélességeket. A használati index felismeri a nested asset útvonalat, ezért az azonos site-on használt kép nem archiválható; idegen site assetje továbbra sem adható ki.
- A piszkozat mentése privát Admin media URL-t használ. Csak külön Publish teszi elérhetővé a nyilvános `/media/{id}` `srcset` értéket. D1-séma vagy migráció nem változott.

## Ellenőrzés

- `node --test public/editor-v2/tests/element-content.test.js tests/editor-d-content-contract.test.js tests/editor-public-asset-cache-bust.test.js` — **102/102 PASS**.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/media-api.test.js` — **87/87 PASS**, benne a Gallery/Carousel variáns médiahasználata, publikus útvonala, kereszt-site tiltása és archiválásvédelme.
- `node --test tests/browser/editor-media-source-switch.test.js` — **6/6 PASS**, 390 px és 1366 px; Image/Gallery/Carousel változatválasztás, Save/reload, Publish határ és nyilvános `srcset` ellenőrzése.
- `npm run test:editor` — **772/772 PASS**; `npm run typecheck` — **PASS**.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**; `python scripts/check-canonical-plan.py`, `python scripts/build-feature-traceability.py --check`, `npm run test:web013:migration-gate` és `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 562 asset; nem indított feltöltést vagy kiadást.
- Kiadás előtti éles D1 preflight: SELECT-only `d1_migrations` olvasás, `rows_written: 0`; legutóbbi ledger `0078_media_asset_caption.sql`. Migráció és éles adatírás nem történt.

## Korlát

Ez a részblokk nem igazolja a két-tenant teljes D-06 paritást, az összes tervezett Editor funkciót, a teljes D-06-ot vagy a Visual Editor lezárását. Az ezzel a blokkban végzett automatizált browser teszt nem helyettesíti a később esedékes, egyesített kézi acceptance-t. A tesztek nem publikáltak felhasználói adatot.
