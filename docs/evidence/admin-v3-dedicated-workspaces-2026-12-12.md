# Studio V3 – önálló munkaterületek (2026-12-12)

Státusz: IMPLEMENTED SLICE / DEPLOYED / ACCEPTANCE OPEN.

- V3 videó 00:45, 01:00, 02:15: a hitelesített /admin/pages route három explicit workspace nézete. A menü és sablonlista a fő tartalomban van, a műveleti űrlapok a meglévő dialogban; nincs új backend vagy D1 migráció.
- A kiadási nézet meglévő oldalkatalógus-adatokat, mentett előnézetet és éles linket használ. Kiadás továbbra is Editorban; nincs központi tömeges publish, külön lábléc-kezelés vagy sablonból indítás.
- Runtime commits: 41776437a9a24371ca4071d95711f9eefcb9caa5, 60ac74d638c411c581ef9aaedd638506c01cbb4f, fb904ffc0ec102a9c32731e9a8466baa39cc3282. Canonical plan note: 63700b0dce1da7020e10ffedf7e3e6e9c11e8f8b; old/new blob verified from Git blob and directory metadata, 2332126/2333349 UTF-8 bytes, old source is exact prefix of new.
- Source-only validation: three changed JS files compile in V8; all five site-library contract cases pass when the same assertions are executed with a read-only in-memory source map (not a Node/browser run). F0 and Editor Core GitHub runs on fb904ffc failed on the exact dashboard destination allowlists, which did not include the new authenticated URL variants. Narrow test-only allowlist correction: 90b01545396aaec7bcfe22e7c0ffd256176d93fa. Rerun not yet certified.
- Cloudflare build f42b6fd3-31ec-4b9b-84e0-cc4e55222424: SUCCESS for fb904ffc0ec102a9c32731e9a8466baa39cc3282, v2/foundation, npm run typecheck and npm run deploy:safe. Deployment 51da3b89-5d5c-49fc-9fb5-1b3f0347210f, version d5c0ad6a-3043-471e-bc8d-9f6de4199d3d, 100% traffic.
- Local clone blocked by DNS; local Wrangler dry run, fresh D1 preflight, exact public asset hash and authenticated browser visual checks not performed. Public health fetch through available web endpoint blocked; source-smoke workflow canceled on runtime commit. No manual deployment, no D1 operation, no Visual Editor change, no new paid service. Full release/visual/tenant acceptance remains OPEN.

### 2026-12-13 – Űrlap megszakítása és billentyűzetfókusz

A Menükezelőben az Escape az Új menüpont gombra tér vissza. A Sablonkönyvtárban a Mégse nyitva hagyja a kiválasztott sablon sorműveleteit, és az Átnevezés gombra állítja a fókuszt. A Chromium-próbában az Enter ugyanazt a szerkesztőt nyitotta újra; megszakításkor 0 írás történt. Katalógus-böngészőtesztek 7/7, szerződéstesztek 7/7, tervtesztek 17/17, forrásleképezések 396/396. A D1 SELECT 670 sort olvasott és 0 sort írt. A kiadott forrás a882792f40326b629e89939b1945d11d52e59ea8, a Worker 9e850619-dde8-4ff1-997f-85179e11fbc5 kapta a forgalom 100%-át. Production smoke 49079879789 PASS, health HTTP 200, admin-site-library.js SHA-256 13deb739d77d68117ad9394db19f5018b6fa87173c9bdb2702f4e9045fcf7b40. A bejelentkezett, két valódi tenanttal végzett elfogadás nyitott.

### 2026-12-13 – Menükezelő táblázat keresése

A tulajdonos SANCI Studio v3 éles összehasonlítása szerint a fejléc-táblában hiányzott a videó szerinti keresés. A 1225da91 commit a már betöltött webhelyi menüben felirat, szülő, cél és útvonal alapján keres; a keresés nem ír adatot. A célzott Chromium-menüfolyamat 1/1 PASS, a katalógusszerződés 7/7 PASS, typecheck és Wrangler dry-run PASS. A production D1 SELECT 670 sort olvasott, 0 sort írt. Worker 9e1787b2-46d2-41a1-a08c-c4b08c859991, 100% forgalom; source smoke 49089993660 PASS, health HTTP 200 és az admin-site-library.js éles SHA-256 egyezik (ec4c93620bebae65a9269f49f5a3b8420fc18a73499eef6b37ebdc130955e78f). A lábléc írása, mentett menünézetek, tömeges műveletek és teljes V3 elfogadás nyitott.
