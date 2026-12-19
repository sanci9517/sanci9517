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

A módosítás teszt és bizonyíték dokumentáció; az alkalmazás runtime-ja nem változott. Worker deploy és éles D1/R2 művelet nem történt, új költség nem keletkezett. A `[skip ci]` commit miatt GitHub Actions futás nem indult; Worker-állapot változatlan, új kiadás nélkül.
