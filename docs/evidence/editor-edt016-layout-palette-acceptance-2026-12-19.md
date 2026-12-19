# EDT-016 — Layout palette lifecycle részellenőrzés

Dátum: 2026-12-19
Ág: `v2/foundation`
Első kör HEAD: `36d8899f44cbb685f54be8553a05e94d181f501d`
Publikálási kör HEAD: `ff0f21a6d24056b26f8c4938c611f09a110ddf1c`

## Ellenőrzött elfogadási rész

A meglévő Chromium teszt kiterjesztése a tényleges Elemkönyvtárból történő beszúrásra: Section, Container, Stack, Row, Columns, Flex és Grid. A teszt ellenőrzi, hogy minden elem a Canvasba kerül, a Page Model menti, majd újratöltés után a Layers nézetből újra kiválasztható a vásznon. Flex és Grid esetén a megfelelő Inspector vezérlők és a `layout.display` érték is ellenőrzött. Mentés után a nyilvános oldal továbbra is az előző publikált dokumentumot adja; a külön Publish után mind a hét új layout elem megjelenik a publikus rendererben. A meglévő Táblázat beszúrási, szerkesztési, mentési és újratöltési ellenőrzések változatlanul futnak.

## Eredmény

`node --test --test-name-pattern='layout primitives, Flex, Grid and blank Table' tests/browser/editor-element-insertion.test.js` — **PASS, 1/1**, Chromium; palette insertion, Save, reload, Save ≠ Publish, explicit Publish and public-renderer visibility.

`node --test --test-name-pattern='server publication rejects unknown node types' tests/editor-content-initial-publication-contract.test.js` — **PASS**, server-side publication rejects `input`, prototype names and unknown node types without mutating the draft.

A mért teszt a felhasználói paletta-utat fedi le; a külön `editor-structural-parity.test.js` továbbra is a strukturális node-ok Save/Undo/Redo/Publish és desktop/tablet/mobile publikus paritásának bizonyítéka. Az ismeretlen node publikálásának elutasítását a szerveroldali regresszió is igazolja; a privát domainadat tiltásának önálló tesztje, az összes kapcsolódó lifecycle, a tenant-szintű éles ellenőrzés és a teljes 77.44.7.D acceptance továbbra is nyitott.

## Kiadás és költség

A következő D-06 biztonsági határ regressziója: az érvényes alakú, de másik site-ra mutató linked component hivatkozást a Publish-validáció korábban elfogadta. A `src/core/editor-validation.ts` most elutasítja, ha a linked component `siteId` értéke nem egyezik a hitelesített Page Model `siteId` értékével (`COMPONENT_SITE_SCOPE_MISMATCH`). A közvetlen validációs teszt igazolja, hogy az azonos site továbbra is elfogadott, a másik site elutasított.

A valódi admin Publish-route regressziója idegen site-os hivatkozással HTTP 409-et és `COMPONENT_SITE_SCOPE_MISMATCH` hibát vár, majd összehasonlítja az adatbázis állapotát: a piszkozat, revízió, audit és publikált snapshot változatlan. A publikus renderernek továbbra is csak a külön publikált dokumentumot kell kiszolgálnia.

## Ellenőrzések

- Kapcsolt komponens scope regresszió: **PASS 1/1**.
- Teljes `tests/editor-content-initial-publication-contract.test.js`: **PASS 20/20**.
- Admin Publish-route és kapcsolódó route kapu (`npm run test:editor:publish-guard`): **PASS, 47 route teszt**.
- `npm run test:editor`: **PASS, 736/736**.
- `npm run test:components`: **PASS, 43/43**.
- `npm run typecheck`, `python3 scripts/build-feature-traceability.py --check`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/plan_contract.py`, `npm run test:web013:migration-gate`, `git diff --check`: **PASS**. A traceability crosswalk újragenerálva; 396 source mapping maradt, acceptance nincs tanúsítva.
- `wrangler deploy --dry-run` Wrangler 4.130.0-val: **PASS**, 553 asset, 3324.57 KiB (gzip 722.29 KiB).

## Éles állapot, CI és költség

A módosítás runtime-kódot érint, de nem történt Worker-deploy vagy GitHub-push. A vizsgálatkor a Worker 100%-os forgalma a `4d452b5b-3cd0-41ac-adcf-7de23608e6c0` verzión maradt. A produkciós D1 előellenőrzés egy SELECT volt: 80 migráció (legutóbbi azonosító 80), 2 site, 46 oldal, 793 editor-revízió; 922 sor olvasva, 0 sor írva, 0 adatbázis-változás. R2-művelet nem történt.

A Cloudflare API `billing:read` jogosultság hiányában elutasította a subscription és account billing usage GET kéréseket, ezért a csomag és az aktuális számlázható használat **UNVERIFIED**. Költséges műveletet nem indítottam; a kódot nem toltam ki. GitHub Actions futás nincs ehhez a módosításhoz, mivel nem történt push; a CI státusz **NOT RUN**. A fenti ellenőrzések helyi eredmények. A tenantok közötti teljes, bejelentkezett kézi elfogadás és a teljes `77.44.7.D` továbbra is nyitott; ez a regresszió automatizált API-útvonalat igazol, nem a teljes kézi acceptance-t.
