# EDT-025 részfunkció: fiókhoz kötött saját képernyőminták

**Állapot:** a funkció kódja és a célzott regressziós kapuk helyileg PASS; kiadás és exact-SHA éles ellenőrzés még nincs állítva. Ez nem teljes EDT-025, WEB-011, 77.44.7.D vagy Visual Editor acceptance.

## Megvalósítás

- A Vászon képernyőméret eszközmenüjében saját képernyőminta menthető a jelenlegi CSS szélességgel és munkaterület-magassággal, majd alkalmazható vagy törölhető.
- A rekordok a hitelesített `/api/admin/editor/preferences` meglévő, felhasználói fiókhoz kötött mezőjébe (`customDevicePresets`) kerülnek; nincs új D1-séma, localStorage vagy Page Model mentés.
- A maximum 12 minta; az azonosító, egyedi/nem üres, vezérlőkarakter nélküli és legfeljebb 32 karakteres név, valamint a 240–2560 közötti egész CSS-pixel szélesség és magasság szigorúan validált.
- A mező saját revíziója a stale párhuzamos frissítést ütközésként utasítja vissza. A másik creator account üres, külön listát lát; fiókváltás után a régi minta nem marad a kezelőfelületen.
- A kiválasztott saját minta a valódi Editor-vászonméretet, magasságot és szélességből következő responsive breakpointot alkalmazza. A mentett/törölt beállítás nem ment és nem publikál oldalt.
- A Chromium regresszió a minta kiválasztása után letiltott maradó törlés gombot talált. A kiválasztott vászonméret változásakor a kezelőgombok tiltott állapotának szinkronizálását javítottuk.

## Ellenőrzések

- `npm run typecheck` — PASS.
- `npm run test:editor:preferences` — PASS, 27 editor-preference útvonalteszt és 1 sablonpreferencia-teszt.
- `node --experimental-vm-modules --test public/editor-v2/tests/viewport-size.test.js` — PASS, 1 teszt.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-public-asset-cache-bust.test.js tests/sanci-fixed-shell.test.js` — PASS, cache-bust és 2 fix site-shell teszt.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-responsive-layout.test.js` — PASS, 4/4 valódi Chromium-teszt, köztük Save/Publish elkülönítés, fiókhoz kötött mentés, Editor újratöltés, másik fiókra váltás, visszaváltás és törlés.
- Akadálytalanul elvégzett, pusztán olvasási D1 preflight, Wrangler dry-run, remote CI és éles rollout csak a későbbi kiadási bizonyítékban szerepelhet; ha nincs meg, azt UNVERIFIED-ként kell jelölni.

## Hatókör és hátralévő munka

Ez az account preference alapú, felhasználói saját device preset szelet kész. Nem állít szerzői responsive breakpoint-szerkesztést, eszközök közti élő/szinkron összehasonlítást, tartalom-változás nélküli draft preview-t, valós fizikai eszköztesztet, teljes EDT-025/38.9 paritást vagy teljes Editor auditot. A globális plan cursor (`77.44/WEB-011 → 77.44.7.D`) változatlanul OPEN / NOT CERTIFIED marad.
