# D-06 / EDT-011 — oldal-slug hivatkozási előnézet

## Friss folytatás — 2026-12-21

Az első bejelentett Creator workspace teszt után a böngészőteszt most olyan piszkozat-hivatkozást is létrehoz, amely a betöltött oldallista régi cache-ében még nem szerepelt. A slug-előnézet a tenant minden másik oldalmodelljét az API-ból frissen kéri le; így a stale workspace cache nem hagyhat ki új belső útvonalat. A megerősítő dialógus egy publikált és egy piszkozat-hivatkozást mutat, a query értéket kitakarja, elutasításakor pedig a slug változatlan.

A hosted Editor Core layout shard 4 korábbi `2443b6c` hibáját célzottan megszüntettem: a Countdown teszt a címmező `aria-invalid=true` állapotára vár, nem azonnal olvassa ki. `npm run test:editor` **761/761 PASS**, célzott New York Countdown teszt **1/1 PASS**, Creator route/integrációs Chromium teszt **1/1 PASS (234.4 s)**, clipboard izolációs Chromium teszt **3/3 PASS**, page-path teszt izolált újrafuttatása **2/2 PASS**. A page-path próba egy előző, több Chromium-teszttel párhuzamos futásban időtúllépett; önálló, soros futásban zöld.

Pontos forráscommit: `93128c1aec8a539cbc6d64e5daab41d4eedac532`, `v2/foundation`, normál fast-forward push. `npm run typecheck`, tervszerződés, aktívpont-audit, 396-ID traceability, `git diff --check` és Wrangler 4.130.0 `deploy --dry-run` PASS; 561 asset. Production `/api/health` HTTP 200; az élő `editor-v2/app.js` SHA-256 `6ded868b1d85563921541a1b5ab1afc2d598f24ae398a1e3403e3c0b0f6d9b07`, azonos a forráséval. Cloudflare deployment `125d908a-6ce6-41d3-b326-55faee092e41`, Worker verzió `63c19232-02fb-4101-bdf9-28302e9b583a`, **100%**. Exact-SHA production source smoke **PASS** ([run 50798134454](https://github.com/sanci9517/sanci9517/actions/runs/50798134454)), F0 ([50798134441](https://github.com/sanci9517/sanci9517/actions/runs/50798134441)), Canonical Plan ([50798134332](https://github.com/sanci9517/sanci9517/actions/runs/50798134332)), Active Point Audit ([50798134345](https://github.com/sanci9517/sanci9517/actions/runs/50798134345)), Twitch Integration ([50798134363](https://github.com/sanci9517/sanci9517/actions/runs/50798134363)) és Editor Core ([50798134393](https://github.com/sanci9517/sanci9517/actions/runs/50798134393)) mind **PASS**; Editor Core mind a 12 layout shardja zöld, a korábban hibás 4-es is.

Ez a részkiadás nem tanúsítja a teljes Editort vagy D-06-ot. Tulajdonosi, bejelentkezett UI-ellenőrzés továbbra is nyitott.

## 2026-12-21 — publikált pillanatképek leltára (kiterjesztés)

A slug-változás előtti előnézet már a tenant összes megőrzött publikált Page Model-pillanatképét is átvizsgálja, nem csak a betöltött piszkozatokat. Az autentikált `/api/admin/pages?publishedRouteUsages=1&slug=…` útvonal a már meglévő tenant/membership-fence-en belül fut; Creator workspace-en át is ugyanazt a kanonikus szerverútvonalat használja. A szerver csak a forrásoldal/réteg nevét és query-adatoktól tisztított útvonalat küldi vissza, a publikált tartalom és nyers href nem kerül a válaszba.

Az inventory legfeljebb 1000 pillanatképet és összesen 16 MB-ot dolgoz fel. Hibás vagy más site-hoz/slughoz tartozó Page Model, duplikált publikált útvonal, hibás typed link, túl nagy vagy csonka katalógus esetén a kérés fail-closed; nincs részleges lista. Az üres publikált katalógus érvényes, teljes nulla-találat. A slug figyelmeztetés külön mutatja a piszkozat és publikált találatokat. Sem automatikus linkjavítás, sem mentés/publikálás nem következik.

Ellenőrzés: published snapshot helper 1 új Core-próba; `public/editor-v2/tests/core.test.js` 113/113 PASS; `tests/web013-tenant-pages-editor.test.js` 41/41 PASS (membership denial, query-redaction, no raw snapshot, read-only és sérült snapshot fail-closed); `tests/browser/editor-page-paths.test.js` 2/2 PASS; `tests/browser/creator-workspace.test.mjs` 1/1 PASS (első új UI-integráció 212.3 s; Creator útvonal, publikált találat, query-redakció, megerősítés elutasítása és változatlan slug); `npm run test:editor` 761/761 PASS; `npm run test:editor:publish-guard` 48/48 PASS; cache-bust 19/19 PASS; `npm run typecheck`, tervszerződés, aktívpont-audit, 396-ID traceability és `git diff --check` PASS. A teljes bejelentkezett tulajdonosi/mobil elfogadás továbbra sem történt.

Release status: a runtime `fef55b24caa17c0587077f9b6d0390ab4f3c9a29` és a teszt/traceability follow-up `050731e4f36c43b13df7ca5a347e8752a2c168ac` commit a `v2/foundation` ágon megjelent. A Cloudflare `sanci9517-streamer-brand` deployment `da9afc3f-4bb2-47a6-8c06-58b8fb19a9c2`, Worker verzió `6b404aba-a06a-43cd-bd9a-4a47ff249f7e`, 100% traffic (2026-12-21T11:22:45Z); `/api/health` HTTP 200. Exact-source smoke run [50789552403](https://github.com/sanci9517/sanci9517/actions/runs/50789552403) PASS. Az élő forráshash-vizsgálatba bevont fájlok: `app.js` `831343f4d9ff58f69dfeb75651aed187bc1714af98600e16c99eab9fb6da3c0e`; `core/design-audit.js` `0a347b2e05f972aba7528ecc594c6c27192c5926331528150851e4701fb9b113`; `core/page-reference-usages.js` `df4b6d0af36a29bdd4081d149d32822b97249362ebdb3c6b665e69ba33f6c305`. A `050731e` exact-SHA Canonical Plan, Active Point Audit, F0 baseline, Editor Core és Twitch Integration futás mind PASS.

A most ellenőrzött, még nem kiadott Creator-integrációs korrekció az Editorből hiányzó publikált-slug API route mappinget javítja, és a piszkozat-katalógust az aktuális Editoron kívüli oldalmodellek tenant-scope-olt GET betöltésével teszi teljessé. A módosított runtime `public/editor-v2/app.js` SHA-256: `aa09b76d92efb20285acbc0e236936982668facc6d199a48fe249a3c39102a0e`; a helyi böngészőteszt és teljes Editor teszt sikeres, de ehhez az új hashhez CI és éles forrásellenőrzés még szükséges.

No D1/R2 write, migration, new service, or new paid subscription. Wrangler 4.130.0 `deploy --dry-run` PASS, 561 assets; billing/overage usage was not queried.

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

Runtime commitok: `58323af5117b18a7603d5a09c18e807162175509` és a katalógus-slug azonosságot szigorító `853865cfc24c4660d63b2602f7286c31242976e9`, normál fast-forward push a `v2/foundation` ágra.

Az első `58323af` Canonical Plan futása `50779006679` a rövid terv 52,116 bájtos CI-méretküszöbe miatt fail lett. A státusz sorokat tömörítő `853865c` commit a tervet 51,996 bájtra csökkentette; az exact-SHA Canonical Plan újrafutás `50779680415` PASS. A funkciót nem változtató korrekció után az exact-SHA kapuk mind PASS:

- [Editor Core](https://github.com/sanci9517/sanci9517/actions/runs/50779680526) — 13/13 job, 12/12 layout shard PASS.
- [F0 baseline](https://github.com/sanci9517/sanci9517/actions/runs/50779680532), [Canonical Plan](https://github.com/sanci9517/sanci9517/actions/runs/50779680415), [aktívpont-audit](https://github.com/sanci9517/sanci9517/actions/runs/50779680338), [Twitch Integration](https://github.com/sanci9517/sanci9517/actions/runs/50779680390) és [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/50779680440) — PASS.

Cloudflare `sanci9517-streamer-brand`: Worker verzió `6b5d3135-797b-458e-ba92-735ec87f0be4`, 100% traffic (2026-12-21 10:24:40 UTC). `/api/health` HTTP 200. A production smoke és közvetlen byte-ellenőrzés szerint a live assetek az exact forrás SHA-256 értékeit adják: `app.js` `37f15a8bf5ec7e65ce3480233f566243c35692de2dde06239c6320af9c10524f`; `core/design-audit.js` `b2c1f7ba1f9849f8939eb000fdb2891fb5a2d652b45e207de2822bac44d435a4`; `core/page-reference-usages.js` `6746eb4d1ed540ff6067d2294fcab126296e11201b8a0598cb8971bd200c5142`.

A Cloudflare D1 Studio SELECT-only elő- és utóellenőrzés egyaránt 80 migrációt, legutóbbi `0078_media_asset_caption.sql` sort és `rowsWritten=0` értéket adott. D1 írás/migráció, R2-művelet és új fizetős szolgáltatás nem történt.

## Állapot és nyitott elfogadás

Ez az EDT-011 slug-függőségi részkiadás. Nem zárja le a teljes linkkatalógust, a 38.4 szerződést, a D-06-ot, a `77.44.7.D` kurzort, a két tenant teljes Editor-elfogadását vagy a tulajdonosi mobil/desktop kézi ellenőrzést. Állapot: OPEN / NOT CERTIFIED.
