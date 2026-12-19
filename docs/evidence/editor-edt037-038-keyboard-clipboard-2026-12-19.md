# EDT-037–038 — billentyűzetes vászon és tenant-scope-olt vágólap

**Állapot:** VERIFIED a két stabil feature ID-re. Ez nem igazolja a teljes Editor, D-06 vagy 77.44.7.D acceptance-et.

## Pontos forrás és release

- Runtime forrás SHA `3fcd572650953ab7ec5a815578b172b987fe7237`; aktuális `v2/foundation` HEAD `9f6cc2200c388fe591864de788811429dce8538e`.
- Editor Core Test #50513825327: 13/13 job PASS; F0 #50513825277, Twitch #50513825334, Worker source smoke #50513825287 PASS.
- Worker deployment `7156ead4-6382-495d-a6ea-1d175a311e71`, version `57df6362-8a11-49b4-944b-16e26a37f4ca`, forgalom 100%; `/api/health` HTTP 200.
- Live/local SHA-256 egyezés: `app.js` `ce3023a9…`, `core/commands.js` `ed5e55be…`, `core/node-clipboard.js` `f594d011…`, `core/canvas-engine.js` `6ae85239…`.

## EDT-037 — keyboard-accessible canvas alternatives

- `tests/browser/editor-canvas-keyboard-move.test.js`: 4/4 PASS 390 és 1366 px-en; nyílbillentyűs mozgatás és resize, Undo, clamp, mobil/desktop breakpoint, implicit Publish nélkül.
- `tests/browser/creator-workspace.test.mjs`: 1/1 PASS, helyi Worker + D1/R2 + két Creator + Chromium; regisztráció, izoláció, jogosultság-visszavonás, rollback, valódi Creator route, réteg billentyűzetes aktiválása, mozgás, Undo/Redo, Delete/Undo, Save/reload és külön Publish.
- A rétegszerkesztés billentyűparancsai nem veszítik el a kijelölést vagy a már mentett D1-piszkozatot; a publikus dokumentum csak külön Publish után változik.

## EDT-038 — copy/paste és multi-select

- `tests/browser/editor-node-clipboard.test.js`: 3/3 PASS. Ctrl+C/Ctrl+V nested subtree-t másol a piszkozatba; explicit Save és külön Publish marad. Tenant-scope nélkül a paste/copy tiltott.
- Két tab és account reload között, azonos logikai site/page/node ID-kkal az Editor saját vágólapja izolál: Alpha másolata Bravo-ban nem illeszthető be, a Bravo-vágólap saját marad. A próba akkor is működik, ha a böngésző natív Clipboard API-ja nem elérhető; ez az Editor által kezelt rétegvágólap, nem OS-szintű rich clipboard.
- `public/editor-v2/tests/clipboard-selection.test.js`: 4/4 PASS; a site-scope pontos egyezése kötelező, ütköző page ID vagy hiányzó tenant scope nem jogosít beillesztésre; hibás másolás nem részleges.

## Elfogadási határ

A két Creator route-ot használó Worker/Chromium integráció és a tenant-azonosítókkal ütköző clipboard negatív teszt a jelenlegi runtime kódot igazolja; a jelenlegi éles Editor assetek hash-e is egyezik. A Tina korábbi kézi rétegduplikálás/Save/reload próbája további valós Creator visszaigazolás. Az EDT-038 Ctrl+C/V útja nem függ a böngésző `navigator.clipboard` engedélyétől, ezért a felhasználó által korábban tapasztalt browser clipboard korlátozás nem blokkolja az Editor saját rétegvágólapját.

Éles D1/R2 írás és publikus oldal módosítása nem történt ebben az ellenőrzésben; kódváltozás nem kellett, mert a képességek már a 100%-os éles Workerben vannak.
