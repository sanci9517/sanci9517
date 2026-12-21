# D-06 réteghivatkozás-használati lista

Scope: `77.44.7.D` / WEB-011, a Creator Master 38.4 szerinti kiválasztott réteghez tartozó referenciahasználat.

## Eredmény

- Az Editor a kijelölt réteg Page Action céljait és az ugyanazon aktív oldali támogatott horgonyhivatkozásokat listázza. A sor a forrásréteget, műveletet vagy horgonymezőt mutatja; a hivatkozó réteghez lehet navigálni.
- A vizsgálat csak olvasó, korlátozott és fail-closed. Hibás vagy túlméretes Page Model esetén nem jelenít meg részleges listát. A navigáció a használat előtt frissen újraellenőrzi a referenciát. Keresztoldali és teljes Designer erőforrás-katalógust ez a szelet nem állít.
- A lista nem ment és nem publikál. A teszt ellenőrzi a Page Action és horgony közös leltárát, a forrásréteg megnyitását és a változatlan mentésszámot.

## Ellenőrzés

- `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js`: **109/109 PASS**, beleértve a negatív malformed/scan-limit eseteket és a modell változatlanságát.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- Valós Chromium, `tests/browser/editor-page-interactions.test.js` célzott EDT-039/040 teszt: **1/1 PASS**, 166.97 s; két referencia, navigáció a hivatkozó réteghez, nincs Save, a meglévő mentés/preview/Publish ellenőrzés sikeres.
- `npm run test:editor`: **752/752 PASS**; `npm run typecheck`: **PASS**; `git diff --check`: **PASS**.
- `python3 scripts/build-feature-traceability.py --check`: **396/396 PASS**; `python3 tests/plan-contract.test.py`: **22/22 PASS**; aktívpont-audit: **77.44.7.D / NOT_CERTIFIED**, a kanonikus teljes elfogadás megőrzésével.
- `npm run deploy:safe -- --dry-run`: **PASS**, Wrangler 4.130.0, 560 asset, 3326.72 KiB / 722.81 KiB gzip; migráció nem futott.

## Kiadás és adatvédelem

- Runtime: `2dde65c224cdb8914e6c9e78de17fa7b2f271ab4`, normál fast-forward a `v2/foundation` ágra.
- Cloudflare deployment `e21b6eef-3550-4ab8-8861-7d8b55d17a58`, Worker version `647528ea-41c2-4cfb-999a-177f3e62fba8`, **100%**. Az éles `/editor-v2/` HTTP 200; `app.js` SHA-256 `5b3d134d001abeb7e9f6bfdb02ec34918060dfeb6531b2bbc2e6f586862b480a`, új `core/page-reference-usages.js` SHA-256 `8b6244d4c466b9c49f9fcd8f36fc89f90f8db143f6c6b4bc40c23663d735ef12`; mindkettő egyezik a commit lokális fájljaival. Production Worker source smoke run [50618860719](https://github.com/sanci9517/sanci9517/actions/runs/50618860719) **PASS**.
- Kiadás előtti és utáni remote D1 SELECT preflight/postflight azonos: pages **46**, editor_revisions **793**, media **42**, utolsó migráció `0078_media_asset_caption.sql`; mindkét lekérés `rows_written=0`, `changed_db=false`.
- Exact-SHA Canonical Plan [50618860531](https://github.com/sanci9517/sanci9517/actions/runs/50618860531), Active Point Audit [50618860575](https://github.com/sanci9517/sanci9517/actions/runs/50618860575), F0 [50618860636](https://github.com/sanci9517/sanci9517/actions/runs/50618860636), Twitch Integration [50618860614](https://github.com/sanci9517/sanci9517/actions/runs/50618860614), Production Worker source smoke [50618860719](https://github.com/sanci9517/sanci9517/actions/runs/50618860719) és Editor Core [50618860558](https://github.com/sanci9517/sanci9517/actions/runs/50618860558) (**12/12 coverage-checked layout sharddal**) **PASS**.
- A teljes D-06, a keresztoldali/teljes referencia-mátrix és a teljes Editor acceptance továbbra **OPEN / NOT CERTIFIED**; két tenantos kézi/fizikai elfogadás a teljes Editor kapunál esedékes. Nem történt D1/R2 adatírás vagy fizetős szolgáltatás/upgrade/overage.

## Frissítés — elavult oldalkatalógus védelme (2026-12-21)

A réteg-hivatkozás leltár a megnyitásakor most frissíti a tenant oldallistát, majd az aktív oldalon kívüli modelleket a tenant-fenced Editor GET útvonalon olvassa be. Minden oldal modelljének sikeres frissítése szükséges; bármely hiányzó vagy hibás oldal esetén a lista üresen, hibaállapottal marad. A forrásréteg megnyitása előtt friss ellenőrzés fut, oldalváltás után pedig ismét ellenőrzi a célhorgonyt és a hivatkozást. A zárás érvényteleníti a függőben lévő UI-frissítést. Mentést vagy publikálást egyik ellenőrzés sem indít.

- Chromium `tests/browser/editor-layer-tree-persistence.test.js`: **20/20 PASS**; tartalmaz elavult oldal-katalógust, frissen megtalált keresztoldali hivatkozást, kattintás utáni friss újraellenőrzést, hiányos API miatti fail-closed viselkedést, valamint domain és Social útvonal regressziókat.
- `npm run test:editor`: **761/761 PASS**; `npm run test:editor:publish-guard`: **48/48 PASS**; `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- `node --check public/editor-v2/app.js`, `npm run typecheck`, `python3 scripts/plan_contract.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check`, `git diff --check` és `npm run test:web013:migration-gate`: **PASS**; a terv állapota továbbra `77.44 / WEB-011 → 77.44.7.D`, elfogadás `NOT_CERTIFIED`.
- Wrangler 4.130.0 `npx wrangler deploy --dry-run`: **PASS**, 561 fájl ellenőrizve; D1 migration futtatása nélkül. Production D1 Studio kizárólagos `SELECT` előellenőrzése 80 `d1_migrations` sort és `0078_media_asset_caption.sql` legfrissebb markert adott, `rowsWritten=0`.
- A commit, exact-SHA CI, automatikus Worker rollout, 100%-os verzió és élő asset hash ellenőrzése a kiadás után kerül ide. Addig a release **PENDING**, éles forrás nem állítva.

## Exact-SHA CI race korrekció — 2026-12-21

Az `d394dea` exact-SHA Editor Core run `50802946363` shard 3-ban egy EDT-039 réteg-hivatkozás teszt azonnal olvasta a `#layerReferenceStatus` mezőt, miközben a mostantól kötelező friss tenant-katalógus aszinkron betöltése még tartott. A hiba nem adat- vagy UI-runtime regresszió: az assertion tényleges értéke a szándékos „friss oldalmodelljeinek ... töltődnek” státusz volt. A teszt most a két elvárt találat megjelenésére vár.

- Célzott `tests/browser/editor-page-interactions.test.js` teszt: **1/1 PASS**, 154.6 s. A korábbi exact-SHA futásban ugyanezen fájl második tesztje PASS volt.
- A tesztforrás frissített, projekt-generált 396 ID traceability fingerprintje; tervszerződés, aktívpont-audit, traceability és `git diff --check`: **PASS**.
- A test-only/evidence follow-up exact-SHA CI még **PENDING**. Nem módosít runtime assetet; új Worker deploy nem szükséges.

## Design Check: friss keresztoldali útvonal-leltár (2026-12-21)

A Design Check már nem a korábban betöltött `pages[].content` snapshot alapján ítéli meg a másik oldali anchorokat: az ellenőrzés frissíti tenant oldallistát, az aktív oldalon kívüli Page Modelt pedig az autentikált, tenant-fenced Editor GET-tel olvassa be. Hiányzó vagy hibás teljes katalógusnál a lokális vizsgálat részleges státuszt és route-katalógus figyelmeztetést jelez, nem mond tévesen „nincs találatot”. A válasz csak a még aktív oldalobjektumra alkalmazható; oldalváltás közben a korábbi eredmény eldobódik. Sem Save, sem Publish nem fut.

- A valós Editor Chromium teszt elavult `pages[].content` snapshotban hiányzó, friss GET-tel igazolt `destination#present-anchor` célt ellenőriz; a Design Check a friss célt használja. Második esetben a tenant-fenced GET 503-ra fail-closed, „részleges vizsgálat” jelzéssel, stale anchor ítélet nélkül: `tests/browser/editor-design-audit.test.js` **2/2 PASS**.
- `npm run test:editor` **761/761 PASS**; `npm run test:editor:publish-guard` **48/48 PASS**; cache-bust **19/19 PASS**.
- JavaScript syntax, `npm run typecheck`, tervszerződés és aktívpont-audit **PASS**; traceability **396/396**, státusz `NOT_CERTIFIED`; `git diff --check` **PASS**.
- Éles D1 friss SELECT-only preflight: **80** migration marker, legutóbbi `0078_media_asset_caption.sql`, `rowsWritten=0`. `npm run test:web013:migration-gate` **PASS**. Wrangler 4.130.0 `deploy --dry-run` **PASS**, 561 asset, D1 módosítás nélkül.
- Runtime commit `75df938035ed205878e2e5dd8ddc24622a8a22ce` Worker verziója `88449892-b213-45e8-8041-0bc582674d5a`, **100%**. A `/api/health` HTTP 200; a lokális és éles `app.js`, `ui/design-audit.js` és `index.html` SHA-256 egyezik. A runtime exact-SHA Production Worker source smoke, F0, Canonical Plan, Active Point Audit, Twitch és Editor Core futás **PASS**.
- A munkafa D1/R2 írást, új szolgáltatást vagy díjköteles műveletet nem tartalmaz.

## Breadcrumb exact-SHA CI race utókövetése (2026-12-21)

A Design Check-batch első exact-SHA Editor Core futásában (`50805650016`, `75df938`) a Breadcrumb browser teszt egyszer azonnal ellenőrizte a palettagomb engedélyezett állapotát a keresés után. A célszelet helyi próbája azonnal sikerült, azonos teszt három ismételt teljes Chromium-futása is **3/3 PASS** volt; a kudarc csak terhelt shard alatt jelentkezett. A teszt most megvárja a látható és használható Breadcrumb bejegyzést, majd ugyanazt a funkcionális ellenőrzést végzi el. Az Editor futó állapotát módosító kód nem változott.

- `tests/browser/editor-breadcrumb.test.js` célzott valós Chromium futás a javítás előtt **3/3 PASS**, utána **1/1 PASS**; a teljes teszt a `scripts/run-with-linux-subreaper.py` izolált Chromium wrapperen futott.
- A tesztforrás ujjlenyomatát a gépi 396-ID traceability frissítette; plan contract, aktívpont-audit, traceability check, typecheck és `git diff --check` **PASS**.
- Test-only commit: `aa269ecdded4a1877d78af5bd740ab83fd552be7`. Exact-SHA GitHub Actions: Editor Core [50807486608](https://github.com/sanci9517/sanci9517/actions/runs/50807486608) **PASS**, a főjobbal és **12/12** coverage-checked layout sharddal; F0 [50807486595](https://github.com/sanci9517/sanci9517/actions/runs/50807486595), Canonical Plan [50807486615](https://github.com/sanci9517/sanci9517/actions/runs/50807486615), Active Point Audit [50807486766](https://github.com/sanci9517/sanci9517/actions/runs/50807486766) és Twitch Integration [50807486643](https://github.com/sanci9517/sanci9517/actions/runs/50807486643) **PASS**.
- A commit csak böngészőtesztet és generált traceabilityt módosított; a `75df938` runtime maradt éles, új Worker build/deploy nem történt. A korábbi Worker source smoke és élő assethash egyezés változatlanul érvényes. D1, R2, új szolgáltatás és új díj **0**.

Ez a race-korrekció nem bővíti a referencia-katalógus funkciókörét, és nem zár le D-06/77.44.7.D/Visual Editor acceptance-t. A teljes Designer-erőforrás-mátrix és az összevont két-Creator kézi/fizikai próba továbbra **OPEN / NOT CERTIFIED**.
