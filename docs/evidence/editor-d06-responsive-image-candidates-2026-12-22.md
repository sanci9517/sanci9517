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

## Éles kiadás és exact-SHA CI

- A `v2/foundation` runtime commit `cd7254cdb90f90e33c46a15c1de1a44ec2655f03` automatikusan kiadásra került. A böngészős schema-teszt első CI-futása feltárta, hogy az addigi mezőlefedettség-ellenőrzés nem kezelte a nested repeater-szintet; a teszt a következő commitban javult. A `tests/twitch-managed-bot-timer-store.test.mjs:545` egyetlen állítása az első futásban elbukott, de a teljes fájl helyi futása 26/26 PASS, majd a következő exact-SHA Editor Core futás is PASS lett.
- A `v2/foundation` ellenőrző commit `1f495d39ea6cc37e909254add135307aab3ed6c9` pontos GitHub eredményei: Editor Core #4534 **PASS**, a fő job és mind a 16 layout shard sikeres; Twitch Integration Check #3904 **PASS**; F0 #2807 **PASS**; Canonical Creator Platform Plan #1788 **PASS**; Canonical Plan Active Point Audit #1336 **PASS**; Production Worker source smoke #1037 **PASS**.
- A végső éles Worker-verzió `2cebf4bc-da2f-47b4-b4d7-05c51740c65e`, **100%** forgalmon. A production `/api/health` HTTP **200**. Az `element-content-controls.js` éles SHA-256 `c7e0fa4c8a9e9a4c8b743d435371d447989d9e1a667ef214c2fa8c93b2db2df4`, pontosan egyezik a `1f495d3` commit forrásával. A CI production source smoke is ugyanezt az exact-SHA kiadást igazolta.
- A két runtime commit előtt futtatott `npx wrangler deploy --dry-run` **PASS**, 562 statikus assettel; a deploy automatikus Worker-buildként érkezett, nem volt szükség külön kézi telepítésre. A kiadások előtt és után is csak SELECT olvasta a D1 migration ledgert (`rows_written: 0`); legutóbbi migráció `0078_media_asset_caption.sql`. D1 migráció vagy adatírás nem történt.
- Új fizetős szolgáltatás, csomagváltás, ismert díj vagy billable overage nem történt.
