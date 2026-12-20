# EDT-011 réteg csoport/felbontás böngészős regresszió — 2026-12-20

## Cél és állapot

A desktop `hierarchy.group` → Save → reload → külön Publish → `hierarchy.ungroup` → Undo/Redo → Save → külön Publish útvonal korábbi böngészős ellenőrzése időnként úgy várt a rétegsor eltűnésére, hogy az Editor még nem jelezte a frissen kijelölt csoportot. A csoport sorának `aria-selected=true` állapotára várás után a billentyűzetes Enter művelet a ténylegesen fókuszálható `#ungroupSelection` gombon futtatja a parancsot; ezzel a teszt megvárja a választott réteg aktuális UI-állapotát, és az akadálymentes billentyűzetes aktiválást ellenőrzi.

Ez tesztstabilizálás. A Page Model, Editor runtime, API, Worker, D1 és R2 nem változott. Nem állítja, hogy az egérkattintás desktop hit-target viselkedése teljes körűen elfogadott.

## Ellenőrzések

- `node --test public/editor-v2/tests/layer-drop.test.js`: **13/13 PASS**; ciklus, hibás parent, zárolás, határmélység, Undo/Redo, atomikus elutasítás és tenant-azonosító ütközés.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-element-insertion.test.js`: **10/10 PASS**; desktop/touch reparent és átrendezés, zárolási/gyökér-elutasítás, Save/reload/külön Publish.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-layer-duplicate.test.js`: **7/7 PASS**; duplikálás, csoport/felbontás 390 px és 1366 px-en, lock, native drag, tömeges átnevezés, külön Save/Publish.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-layout.test.js tests/browser/editor-node-clipboard.test.js`: layout **5/5 PASS** (az overflow/layout eset 123.8 s), clipboard/tenant-izoláció **3/3 PASS**.
- Teljes `npm run test:editor`: **758/758 PASS**, benne a korábbi Editor Core regressziókkal.
- `tests/browser/editor-richtext-save-publish.test.js`, `tests/browser/editor-richtext-selection.test.js`, `tests/browser/editor-richtext-nested-links.test.js`: **4/4 PASS**; formázás/link kiválasztása, mentés, újratöltés, külön publikálás, listák és táblázatcellák mobil/desktop paritása.
- Pointer follow-up és javítás: a desktop 1366 px kattintási koordináta az `#ungroupSelection` külső dobozába esett, de a böngésző a szomszédos `#wrapSelection` vezérlőt találta el; pointer capture nem volt aktív. A gombokon futás közben beállított `position:relative; z-index:1` ugyanazon a lapon azonnal a helyes hit-test célpontot adta, ezért az EDT eszköztár ezt a rétegzést most CSS-ben kapja meg. A browser regresszió az egérrel kattintást használja; desktop és mobil projekt-nézetben **7/7 PASS**.
- A teljes `npm run test:editor` ellenőrzés **758/758 PASS** a CSS-javítással és a cache-bust v2 váltásával; `node --test tests/editor-public-asset-cache-bust.test.js` **19/19 PASS**.

## Kiadási kapuk

Az Editor CSS, a hozzá tartozó cache-bust verzió és a réteg böngészőtesztje változott. A tesztelt `v2/foundation` build kiadása CI/Worker ellenőrzésig függőben van. A kanonikus kurzor `77.44 / WEB-011 → 77.44.7.D`; EDT-011 teljes acceptance, D-06 és a teljes Visual Editor továbbra **OPEN / NOT CERTIFIED**. A teljes invalid hierarchy/drop acceptance, a két fiókos és fizikai elfogadás, illetve a korábbi exact-SHA Editor Core CI-futás eredménye változatlanul nyitott.
