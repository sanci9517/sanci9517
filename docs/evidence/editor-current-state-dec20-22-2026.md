## Részkiadások és kézi ellenőrzések, 2026. december 20–22.

A rövid kanonikus tervből változtatás nélkül áthelyezett bizonyítéki részletek. Nem változtatják meg a követelményeket vagy a kurzort.

**2026-12-21 — EDT-041 éles részkiadás:** a SANCI tulajdonosi Editorban a Creator-only 10 oldalas UI-korlát miatti újpiszkozat-tiltást javító `46f7406` exact-SHA hat GitHub workflow-ja PASS. A production D1 preflight kizárólag SELECT volt (`0078_media_asset_caption.sql`, 0 írás); migration gate, Wrangler dry-run és `deploy:safe` PASS. Worker `65e147e8-330d-4652-bcdb-57465a94042b` 100%-on, `/api/health` 200; az `app.js` és Editor HTML production SHA-ja egyezik. A tulajdonos kézzel igazolta az új piszkozat létrehozását, mentését és újranyitását a 10 oldal feletti saját munkatérben, publikálás nélkül. [Bizonyíték](editor-sanci-owner-page-cap-2026-12-21.md). D-06 OPEN.

**2026-12-22 — Tulajdonosi korlátok szétválasztása:** a SANCI tulajdonosi/Admin útvonalán az oldalszám nincs korlátozva; az új Creator tenantokra érvényes 10 oldalas szerveroldali korlát változatlan. A tulajdonosi webhely médiatárának 5 GB alkalmazásszintű kvótája a tulajdonos döntése szerint megmarad; az új Creator munkaterek 100 MB-os keretet kapnak. A fájlonkénti és szerkezeti validáció, illetve a request-rate védelem technikai/biztonsági korlát, nem szerepköri csomaglimitet jelent. [Részletes állapot](editor-sanci-owner-page-cap-2026-12-21.md).

**2026-12-22 — EDT-011:** Tina éles próbája PASS: a fejléc/lábléc sora `/tina#manual-probe-heading` célt mutatott query nélkül; a próbalinkeket törölte, az eredeti menüpiszkozatokat visszaállította, publikálás nélkül. A tesztelt runtime asset az aktív production Workerben van; `/api/health` 200, a `public/editor-v2/app.js` és `index.html` SHA-ja egyezik. A Worker újraellenőrzött kiadása `65e147e8-330d-4652-bcdb-57465a94042b`, 100%. [Evidence](editor-d06-layer-navigation-published-route-references-2026-12-22.md). D-06 OPEN.

**2026-12-20 — EDT-011 / rétegfa izolálás (részkiadás):** a kijelölt részfa session-only elkülönítése és keresése kiadva; Core 743/743, Chromium 18/18, cache 19/19, isolation 3/3 és CI PASS. Runtime `517ac2e`, Worker `8aeeb0c0` 100%; [részletek](editor-d06-layer-isolation-2026-12-20.md). A teljes EDT-011 és D-06 acceptance OPEN.

**2026-12-20 — EDT-011 törlési függőségi előnézet (részkiadás):** Page Action célfüggőségek láthatók; hibás hierarchiánál fail-closed. `d4bdf6c`, Worker `013a68c1` 100%, CI és kiadásellenőrzések PASS. [Bizonyíték](editor-d06-layer-deletion-preview-2026-12-20.md). Teljes referencia-katalógus OPEN.

**2026-12-20 — EDT-011 törlési preview (részkiadás):** hibás Action-lista leállítja a törlést. `9007774`, Worker `7d4e4bfe` 100%, tesztek és CI PASS. [Bizonyíték](editor-d06-deletion-preview-fail-closed-2026-12-20.md). Teljes Editor OPEN / NOT CERTIFIED.
