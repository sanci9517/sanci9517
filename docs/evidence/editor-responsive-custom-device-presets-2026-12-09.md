# EDT-025 részfunkció: fiókhoz kötött saját képernyőminták

**Állapot:** a funkció kódja és a célzott regressziós kapuk PASS; a `63bfdb4986738fbd0b0389f0949ce2c81c447c97` runtime commit a `v2/foundation` ágon kiadva és az exact-SHA publikus assetek igazolva. Az exact-SHA `Editor Core Test` még fut; ez nem teljes EDT-025, WEB-011, 77.44.7.D vagy Visual Editor acceptance.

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
- Production D1 SELECT preflight: `SELECT COUNT(*) AS row_count FROM editor_preferences` → 1; `rows_read=1`, `rows_written=0`, `changes=0`, `changed_db=false`; a D1 méret 9,973,760 bájt maradt. Production séma- vagy adatírás, R2-művelet nem történt.
- `npm run test:web013:migration-gate` — PASS; a `deploy:safe` nem alkalmaz D1-migrációt. `npx wrangler deploy --dry-run` — PASS, 527 asset; a Wrangler diagnosztikai naplója az írásvédett `/home/agent/.config/.wrangler/logs` útvonal miatt `EROFS` figyelmeztetést adott, de a dry-run és a deploy parancs sikeres kóddal zárult.
- Kiadás: `npm run deploy:safe` a `63bfdb4` forrásról sikeresen feltöltötte a módosított asseteket. A Worker verzió `d420d497-56f1-413a-970c-4c21ae2d26ae` 100%-os forgalmat kapott; a Cloudflare által közvetlenül utána létrehozott legújabb verzió `e2dd0b68-5b4e-4ee5-a96a-e28ae16ad9ed` is 100%-os forgalmon van. A forgalmat a legújabb változat szolgálja ki.
- Production health: `/api/health?release=63bfdb4986738fbd0b0389f0949ce2c81c447c97` → HTTP 200, `ok=true`. A `/editor-v2/`, `/editor-v2/app.js`, `/editor-v2/core/viewport-width.js`, `/editor-v2/editor-refresh.css`, `/assets/page-renderer.js` és `/visual-page` SHA-256 egyezik a `63bfdb4` commit publikus asseteivel; az editor kanonikus útvonala `/editor-v2/` (az alias `/editor-v2` 410-et ad vissza).
- Exact-SHA remote CI, megfigyelés 2026-12-09 15:40 UTC: [Canonical Creator Platform Plan](https://github.com/sanci9517/sanci9517/actions/runs/48338157073) PASS; [Canonical Plan Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/48338157250) PASS; [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/48338157042) PASS; [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/48338157018) PASS; [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/48338157071) PASS; [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/48338157229) IN_PROGRESS az izolált Worker media-upload tesztnél. A teljes exact-SHA CI-t ezért még nem jelöljük sikeresnek.

## Hatókör és hátralévő munka

Ez az account preference alapú, felhasználói saját device preset szelet kész. Nem állít szerzői responsive breakpoint-szerkesztést, eszközök közti élő/szinkron összehasonlítást, tartalom-változás nélküli draft preview-t, valós fizikai eszköztesztet, teljes EDT-025/38.9 paritást vagy teljes Editor auditot. A globális plan cursor (`77.44/WEB-011 → 77.44.7.D`) változatlanul OPEN / NOT CERTIFIED marad.
