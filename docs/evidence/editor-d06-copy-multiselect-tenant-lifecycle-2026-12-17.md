# D-06: Copy/paste, többes kijelölés és duplikálás tenant-életciklusa

## Eredmény

Az EDT-038 kanonikus témája a copy/paste és a többes kijelölés ott, ahol engedélyezett. A Bravo Creator saját, hitelesített Creator Editor útvonalán a billentyűzetes Ctrl+D egyedi azonosítójú rétegmásolatot hoz létre; Ctrl+Z és Ctrl+Shift+Z ezt lokálisan visszavonja/újraalkalmazza. A tényleges Layers listában két Bravo réteg Ctrl+kattintásos kijelölése, Ctrl+C és Ctrl+V két külön azonosítójú testvércsomópontot illeszt be. A duplikálás és a többgyökerű beillesztés sem ír dokumentumot önmagában; Undo/Redo ugyancsak helyi marad. Az explicit Save a másolatokat kizárólag Bravo D1-piszkozatába menti, az újratöltés megőrzi őket, és a publikus dokumentumba csak külön Publish után kerülnek.

A szélesebb, izolált Editor-próbák lefedik a nested subtree ID-remappelését és belső interakciós célpontjainak átvezetését, a billentyűzetes és Shift-alapú többszörös kijelölést, a másolást/beillesztést több kiválasztott gyökérrel, a site-on belüli oldalváltást, Undo/Redo-t, mobil/desktop kezelést, valamint a piszkozat és publikus revízió különbségét. Ezek az izolált tesztek önmagukban nem helyettesítik a teljes kétfiókos és kézi acceptance-t; ezért az EDT-038 státusz csak PARTIAL.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, helyi Worker + D1/R2 + két Creator + Chromium; Ctrl+D és többgyökerű Ctrl+kattintás/Ctrl+C/Ctrl+V → Undo/Redo → külön Save → reload → külön Publish ellenőrzéssel; 172803 ms.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-node-clipboard.test.js` — **1/1 PASS**, nested subtree és több gyökér keyboard copy/paste, ID-remap, cross-page site clipboard, Undo/Redo, Save/reload/Publish.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-layer-duplicate.test.js` — **2/2 PASS**, subtree duplikálás, új azonosítók, belső target-remap, locked-guard, Undo/Redo és draft/public elkülönítés.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-multi-validation.test.js` — **2/2 PASS**, mobile + desktop breakpoint többes kijelölés.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-layer-rename-draft.test.js` — **2/2 PASS**, 390/1366 px keyboard Layers navigáció, Shift-range, Ctrl/Meta+Space, focus, group és history.

## Elfogadási határ

Ez az EDT-038 részleges automatizált igazolása, nem a teljes D-06 vagy a teljes Visual Editor acceptance. A valódi, kézi PC/telefon acceptance a teljes Editor-scope lezárásáig halasztva marad. Save és Publish külön művelet.
