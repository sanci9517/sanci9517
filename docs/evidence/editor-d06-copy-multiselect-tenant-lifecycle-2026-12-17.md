# D-06: Copy/paste, többes kijelölés és duplikálás tenant-életciklusa

## Eredmény

Az EDT-038 kanonikus témája a copy/paste és a többes kijelölés ott, ahol engedélyezett. A Bravo Creator saját, hitelesített Creator Editor útvonalán a billentyűzetes Ctrl+D egyedi azonosítójú rétegmásolatot hoz létre; Ctrl+Z és Ctrl+Shift+Z ezt lokálisan visszavonja/újraalkalmazza. A művelet nem ír dokumentumot önmagában. Az explicit Save a másolatot kizárólag Bravo D1-piszkozatába menti, az újratöltés megőrzi, és az eredmény csak külön Publish után kerül a publikus dokumentumba.

A szélesebb, izolált Editor-próbák lefedik a nested subtree ID-remappelését és belső interakciós célpontjainak átvezetését, a billentyűzetes és Shift-alapú többszörös kijelölést, a másolást/beillesztést több kiválasztott gyökérrel, a site-on belüli oldalváltást, Undo/Redo-t, mobil/desktop kezelést, valamint a piszkozat és publikus revízió különbségét. Ezek az izolált tesztek önmagukban nem helyettesítik a teljes kétfiókos és kézi acceptance-t; ezért az EDT-038 státusz csak PARTIAL.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, helyi Worker + D1/R2 + két Creator + Chromium; Ctrl+D → Undo/Redo → Save → reload → külön Publish ellenőrzéssel; 150710 ms.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-node-clipboard.test.js` — **1/1 PASS**, nested subtree és több gyökér keyboard copy/paste, ID-remap, cross-page site clipboard, Undo/Redo, Save/reload/Publish.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-layer-duplicate.test.js` — **2/2 PASS**, subtree duplikálás, új azonosítók, belső target-remap, locked-guard, Undo/Redo és draft/public elkülönítés.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-multi-validation.test.js` — **2/2 PASS**, mobile + desktop breakpoint többes kijelölés.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-layer-rename-draft.test.js` — **2/2 PASS**, 390/1366 px keyboard Layers navigáció, Shift-range, Ctrl/Meta+Space, focus, group és history.

## Elfogadási határ

Ez az EDT-038 részleges automatizált igazolása, nem a teljes D-06 vagy a teljes Visual Editor acceptance. A valódi, kézi PC/telefon acceptance a teljes Editor-scope lezárásáig halasztva marad. Save és Publish külön művelet.
