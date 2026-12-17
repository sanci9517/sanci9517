# D-06: oldalinterakció tenant-életciklusa

## Eredmény

Az EDT-039 oldalinterakciós szeletét a frissen regisztrált Bravo Creator saját, sessionnel védett `/creator/bravo/editor` útvonalán ellenőriztem. Az Inspector egy azonos oldalon lévő, egyedi hozzáférhető horgonyt kínált célként. A billentyűzetes Enterrel aktiválható gombhoz beállított `click` → `jump-to-anchor` művelet a Bravo piszkozatába mentődött, újratöltés után is megmaradt, és a külön Publish után jelent meg a publikus Bravo oldalon. Publikusan az Enter frissítette a Bravo oldal hash-ét `#bravo-tartalom` értékre, a fókuszt a célelemre vitte, és görgetést indított. A másik Creator route-ja és adata nem módosult.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, helyi Worker + D1/R2 + két Creator + Chromium; Bravo Inspector → Save → reload → külön Publish → publikus Enter/hash/fókusz/görgetés; 166555 ms.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/page-interactions.test.js` — **24/24 PASS**, same-page target, allowlist, hibás target és unsafe action elutasítása, Inspector validáció.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-page-interactions.test.js` — **2/2 PASS**, Editor javítás, draft/preview/publish, billentyűzetes action, URL/história és carousel.

## Elfogadási határ

Ez az EDT-039 részleges automatizált igazolása. Nem zárja le a teljes esemény-, action-, URL/form-, biztonsági, akadálymentességi vagy teljesítménymátrixot. A `state` esemény szemantikája továbbra sincs specifikálva, ezért nem került bevezetésre. A teljes EDT-039, D-06, a 77.44.7.D blokk és az Editor acceptance OPEN / NOT CERTIFIED marad; a kézi/fizikai Editor elfogadás a teljes tervezett Editor-scope végére halasztott.
