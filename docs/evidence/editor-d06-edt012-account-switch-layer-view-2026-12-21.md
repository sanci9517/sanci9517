# EDT-012 — Rétegfa nézetének törlése fiókazonosító-váltáskor

## Hibamegfigyelés és javítás

Az EDT-012 célzott böngészős próbájában a rétegfa összecsukott állapota a fiók preferenciaútvonalán maradt. Ha az aktív session tulajdonosa a késleltetett PUT előtt megváltozott, a szerver helyesen `PREFERENCES_OWNER_CHANGED` választ adott, de az Editor csak jelzést mutatott: a régi fiók összecsukott nézete és a korábbi Editor-munkamenet élő maradt.

A `handleEditorAccountChanged` most törli a rétegfa és a workspace késleltetett szinkronját, fiókhoz kötött nyitott/zárt nézetét és a még nem szinkronizált lapjelöléseit; a látható fa akkor is újrarenderelődik, ha a korábbi lokális piszkozat-scope nem volt feloldva. A rétegfa preferenciaútvonalán érkező owner mismatch minden aktív Editor-munkamenetet lezár és letiltja a Save-ot, akkor is, ha a lokális piszkozat-scope nem volt feljegyezve. A `public/editor-v2/index.html` új cache-kulcsot használ az új app.js bájtokhoz.

Az automata regresszió user-a alatt összecsuk egy réteget, majd a böngésző session cookie-ját user-b-re váltja a késleltetett preferenciaírás előtt. Ellenőrzi a fiókütközés észlelését, az előző fiók nézetének törlését, mindkét tenant preferenciájának változatlanságát, valamint hogy Save/Publish kérés nem indul.

## Ellenőrzések

- `node --test tests/browser/editor-layer-tree-persistence.test.js` — **26/26 PASS**.
- `node --test --test-name-pattern='session owner change' tests/browser/editor-layer-tree-persistence.test.js` — **1/1 PASS**.
- `npm run test:editor` — **763/763 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `python3 tests/plan-contract.test.py` (22/22), `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, feature-traceability check és `git diff --check` — **PASS**.
- `npm run deploy:safe -- --dry-run` — migration safety gate és Wrangler 4.130.0 asset dry-run **PASS**; migráció nem futott.

## GitHub és production

- Commit: [`ecdd86e0b0a2d581cce85d759201ffe4e514bb50`](https://github.com/sanci9517/sanci9517/commit/ecdd86e0b0a2d581cce85d759201ffe4e514bb50), normál fast-forward a `v2/foundation` ágra.
- Exact-SHA: F0 baseline `50840921806` **PASS**; Canonical Plan `50840921649` **PASS**; Active Point Audit `50840921648` **PASS**; Production Worker source smoke `50840921640` **PASS**; Twitch Integration `50840921589` **PASS**. Editor Core `50840921583` továbbra is fut: a teszt, isolated D1/R2 médiafeltöltési regresszió és layout shardok még aktívak. A végleges Editor Core eredményt külön frissíteni kell, és ez a részbatch addig CI szempontból nyitott.
- Cloudflare deployment `e9963af7-db81-43e4-ab26-53becc3ce772`, Worker version `fd22bfd0-6356-4e56-b0aa-599c67dcc977`, **100%** traffic.
- Production `/api/health`: HTTP 200. A `/editor-v2/` válasz SHA-256 `c0ef00c840bc56bc473c1a71fbe6fb29508361fe0131f8e35923fc97e7c4dd68` egyezik a `public/editor-v2/index.html` forrással; a cache-verziós `app.js` SHA-256 `a7888cddb16e0600cd215d518b4c8945f4124cf2ed48bef8e5924c3d156fbb2a` egyezik a forrással.
- Production D1 preflight és postflight csak a migrációs ledger SELECT-lekérdezését futtatta; mindkettő 80 sort jelzett a legutóbbi 0078 migrációval és `rowsWritten=0` értékkel. Nem történt D1-migráció, adatírás vagy R2-művelet.

## Státusz és korlátok

Ez az EDT-012 fiókváltási életciklus egy részfunkciója. Nem tanúsítja az EDT-012 teljes elfogadását, D-06-ot, a teljes D-blokkot vagy a Visual Editort; ezek OPEN / NOT CERTIFIED maradnak. Save ≠ Publish. A konszolidált kézi/fizikai Editor-elfogadás a teljes Visual Editor elkészültekor esedékes.
