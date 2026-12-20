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

Az Editor CSS, cache-bust verzió és browser regresszió változott; a live Worker és asset ellenőrzött. Az új exact-SHA Editor Core layout futás szükséges a teljes hosted kapuhoz. A kanonikus kurzor `77.44 / WEB-011 → 77.44.7.D`; EDT-011 teljes acceptance, D-06 és a teljes Visual Editor továbbra **OPEN / NOT CERTIFIED**. A teljes invalid hierarchy/drop acceptance, a két fiókos és fizikai elfogadás változatlanul nyitott.

## Hosted layout CI follow-up

- A `0921f2a` és az azt követő `8d2b8be` Editor Core futás a 240/360 px layoutmátrixnál azt jelezte, hogy az overflow summary nem kapott fókuszt. A mobil Inspector panel nyitása ugyanabban az eseménykörben, a következő frame-ben a panel bezáró gombjára ad fókuszt; a teszt ezt az aszinkron fókuszbeállítást nem várta meg. A product fókuszviselkedés marad, a regresszió most megvárja az átadást, majd igazolja a felső menü fókuszálhatóságát.
- A módosított, teljes `tests/browser/editor-layout.test.js` **5/5 PASS**, az összes desktop/mobil/nagyítási méret és a 240 px, 200%-os effektív szélesség is lefutott. Az új exact-SHA hosted Editor Core futás még szükséges.
- A `0921f2a` automatikus Worker-verzió `3bd9c802-74f3-4716-bb9b-eb5e85b3a96a` **100%** forgalmon; production `/api/health` **HTTP 200**. A cache-keyes live `editor.css` SHA-256 `22f6a8787cbf25a9325c0a6598cc1780f6515ed509d7e2bce0ced5302e123c07`, bájtpontosan egyezik a forrással. D1 csak read-only `SELECT count(*) FROM d1_migrations` preflightot kapott (**80**, `rowsWritten=0`); Wrangler 4.130.0 dry-run PASS.
