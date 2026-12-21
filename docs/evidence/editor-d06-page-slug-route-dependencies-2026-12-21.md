# D-06 / EDT-011 — oldal-slug hivatkozási előnézet

## Eredmény

Az Editor oldallista-metaadat művelete slugváltozás előtt olvasható függőségi előnézetet készít a betöltött, tenant-scope-olt piszkozatoldalakból. Megmutatja a belső `/p/<slug>` hivatkozók számát, forrásoldalát és query-adatoktól megtisztított útvonalát. A hivatkozásokat nem módosítja automatikusan; a slugváltozás továbbra is piszkozat-metaadat, a publikus URL csak külön publikáláskor változhat.

A leltár a relatív URL-eket és kizárólag az Editor aktuális originjét, illetve a szerver által ugyanahhoz a webhelyhez visszaadott ellenőrzött saját domaineket kezeli belső útvonalként. Idegen host, port vagy hitelesítő adatot tartalmazó URL nem kerül a tenant belső listájába. Hiányos vagy hibás oldal-katalógus, nem egyedi útvonal, hibás typed hivatkozás vagy túllépett scan-budget esetén a művelet fail-closed módon leáll; részleges találatot nem mutat.

Az ellenőrzött domain-leltár elérhetetlenségét a figyelmeztetés jelzi, mert ilyen állapotban a másik hoston tárolt abszolút URL-ek nem bizonyíthatók. Keresztoldali hivatkozás frissítése, több fülből való egyidejű módosítás és valódi bejelentkezett tulajdonosi elfogadás nem része ennek a részkiadásnak.

## Implementáció és ellenőrzések

- `collectPageSlugUsages` a teljes, bounded tenant-katalógust ellenőrzi és read-only módon összegyűjti a bejövő route-hivatkozásokat.
- A slug-módosítás előtt a UI megszakítja az írást, ha a katalógus nem teljes. Találatoknál explicit megerősítést és példákat kér; nincs automatikus Page Model átírás vagy publikálás.
- Egységteszt: relatív/ellenőrzött domain útvonalak, query-redakció, idegen host kizárás, hibás link és hibás/hiányos/ütköző katalógus — PASS.
- `npm run test:editor` — PASS (760/760; a route-leltárteszt része a 112/112-es `core.test.js` fájlnak).
- `npm run test:editor:publish-guard` — PASS (48/48).
- `npm run typecheck`, `tests/editor-public-asset-cache-bust.test.js` (19/19), `scripts/plan_contract.py`, `scripts/audit-active-plan-point.py`, `scripts/build-feature-traceability.py --check`, `git diff --check` — PASS.
- E2E Chromium: `tests/browser/editor-layer-tree-persistence.test.js` — PASS (18/18; 63.1 s; verified-domain/Social cross-page route navigation remains read-only).
- `WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run` — PASS, 560 asset.
- Cloudflare D1 Studio előellenőrzés kizárólag `SELECT COUNT(*), MAX(name) FROM d1_migrations`: 80 migráció, legutóbbi `0078_media_asset_caption.sql`, `rowsWritten=0`.

## Kiadás

Runtime módosítás. A dry-run és SELECT-only D1 előellenőrzés PASS; a távoli commit, GitHub exact-SHA CI, Worker rollout/health/live asset SHA ellenőrzés még PENDING. D1-en nem történt írás vagy migráció, R2-művelet és új fizetős szolgáltatás nem része a módosításnak.

## Állapot és nyitott elfogadás

Ez az EDT-011 slug-függőségi részkiadás. Nem zárja le a teljes linkkatalógust, a 38.4 szerződést, a D-06-ot, a `77.44.7.D` kurzort, a két tenant teljes Editor-elfogadását vagy a tulajdonosi mobil/desktop kézi ellenőrzést. Állapot: OPEN / NOT CERTIFIED.
