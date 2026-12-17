# D-06: Billentyűzetes vászonművelet a Creator tenant munkaterében

## Eredmény

A kanonikus `EDT-037` a billentyűzetes vászon-alternatívákról szól. A korábbi izolált Editor-próbák mellett most a valódi Creator route-ot és a második tenantot használó Worker/D1/R2/Chromium folyamatban is ellenőrzött a réteglista billentyűzetes aktiválása, a kijelölt vászonelem mozgatása, a piszkozat mentése, újratöltése és külön publikálása.

A teszt az aktív vászonnézet kulcsát ellenőrzi. Az ArrowRight 1 px, a Shift+ArrowDown 10 px változást ír a helyi Editor modellbe; a billentyűzetes Undo visszaállítja a pontos induló stílust, a Redo pedig újraalkalmazza a mozgatást. A mentés után egy külön rétegcél kiválasztása és Delete megerősítése lokális marad; a már mentett D1-piszkozat nem változik, és a billentyűzetes Undo visszaállítja a törölt réteget és kijelölését. A mozgatás, Undo, Redo és Delete mentés előtt nem küld dokumentumírást. A mozgás Save után a Bravo piszkozatában tárolódik és újratöltéskor megmarad. A publikus dokumentum külön Publish előtt nem változik, és csak a Publish teszi közzé az új geometriát. Az elkülönített másik tenant a tesztben továbbra sem fér hozzá Bravo privát médiájához.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-canvas-resize-geometry.test.js` — **1/1 PASS**: arányzár Space/ARIA, pontos billentyűzetes resize, focus-visszaállítás, korlátok, Undo/Redo, Save és desktop/mobil érintés.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-richtext-table-operations.test.js` — **1/1 PASS**: fizikai cellák Tab/Shift+Tab navigációja, merged cellák kihagyása, táblaszéli fókuszkilépés, keyboard műveletek, Undo/Redo, Save/reload/Publish 390 és 1366 px-en.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-page-anchor.test.js` — **1/1 PASS**; ez az adjacent `EDT-039` typed-anchor acceptance (fókusz, hash/history, breakpoint és reduced-motion), ezért nem számítom EDT-037 részeredményébe.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-canvas-keyboard-move.test.js` — **4/4 PASS**: 390 és 1366 px-en mozgatás/Undo és átméretezés, automatikus publikálás nélkül.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, teljes Worker/D1/R2 kétfiókos Chromium-folyamat, billentyűzetes mozgatással, Undo/Redo-val és Delete/Undo életciklussal; 204855 ms.
- A kéttenantos regresszió külön ellenőrzi a rétegsor Enterrel történő kiválasztását, az egyetlen célréteg Delete előtti kijelölését, a megerősítő szöveget, a D1-piszkozat írásmentességét törléskor és Undo-kor, a módosítás írásmentességét mentés előtt, a kiválasztott responsive nézet saját geometriájának D1-piszkozatba mentését, az újratöltést, a publikált dokumentum változatlanságát Save után és a publikus geometriaváltást külön Publish után.

## Elfogadási határ

Ez az `EDT-037` részleges automatizált igazolása, nem a teljes billentyűzetes vászon- és rétegfunkciók, a teljes D-06 vagy a Visual Editor elfogadása. Kézi éles tenant-elfogadás a teljes Editor-scope lezárásáig ütemezetten vár; jelenleg nincs szükség felhasználói tesztre.
