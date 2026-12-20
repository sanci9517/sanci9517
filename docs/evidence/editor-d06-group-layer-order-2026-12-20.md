# D-06 — rétegcsoportosítási sorrendvédelem

## Eredmény

A `hierarchy.group` csak azonos parent alatt lévő, egymás melletti rétegeket csoportosít. Ha a kijelölésbe nem szomszédos rétegek esnek, a parancs a Page Model, kijelölés, history és redo állapot módosítása előtt hibával visszatér. Ezzel nem változik meg egy közbeeső, nem kijelölt réteg nyilvános fedési sorrendje. A szomszédos rétegek csoportosítása az eredeti sorrendet tartja; a meglévő ungroup és Save ≠ Publish lifecycle változatlan.

## Automatizált ellenőrzés

- `public/editor-v2/tests/element-insertion.test.js`: **24/24 PASS**, benne nem szomszédos kijelölés negatív atomikussága és szomszédos pozitív sorrendje.
- `tests/browser/editor-layer-duplicate.test.js` + `tests/browser/editor-element-insertion.test.js`: **17/17 PASS**, beleértve a desktop/telefon group–ungroup, undo/history és Save/reload/külön Publish regressziókat.
- Teljes lokális Editor Core: **755/755**; TypeScript: PASS; cache-closure regresszió: **19/19**; production-source smoke: **9/9**; `node --check` a módosított runtime JS-fájlokra: PASS.
- `scripts/check-canonical-plan.py`, `scripts/plan_contract.py`, `scripts/audit-active-plan-point.py`, feature-traceability ellenőrzés és `git diff --check`: PASS; a 396 ID-s forrásleltár érintetlen marad, az acceptance továbbra `NOT_CERTIFIED`.
- `npm run deploy:safe -- --dry-run`: safety gate PASS; Wrangler 560 assetet olvasott, deploy nem történt a dry-runban.

## Kiadás

- Runtime commit: `d9749958a3b5f1fc7d89fef57f42ccf7494c24af`, normál fast-forward a `v2/foundation` ágra.
- Pontos SHA CI: Editor Core Test, Twitch Integration Check, F0 baseline checks, Canonical Creator Platform Plan, Canonical Plan Active Point Audit és Production Worker source smoke **6/6 PASS**. Editor Core a 12/12 layout shardot is lefuttatta.
- Cloudflare deployment: `84bd406c-7db4-47a3-bf78-dda0c58dcd31`; Worker version `610f3230-9b08-4852-947c-569384bf28a9`, **100%** forgalom.
- Publikus `/api/health`: HTTP 200, `ok=true`, `version=2.0.0`.
- Éles `public/editor-v2/app.js` és `public/editor-v2/core/commands.js` SHA-256-ja bájtról bájtra egyezik a commitban lévő assetekkel.
- Production D1 csak SELECT-lel ellenőrizve a rollout előtt és után: 115 table, 299 index, 143 trigger és 4 view mindkét alkalommal; `rows_written=0`, `changed_db=false`. A migration-ledger lekérdezés legújabb ID-je 80. DDL, migration és adatírás nem történt.
- A batch nem változtatott D1/R2 adatot és nem vezetett be új fizetős szolgáltatást.

## Hatókör és nyitott státusz

Ez a batch a rétegsorrend biztonságát fedi le, nem a teljes EDT-011-et vagy D-06-ot. Az authored/Rich Text keresés, bounded virtualizáció, bulk rename és csoport/ungroup csak részbatchként vannak igazolva. A teljes rétegfa/Editor ID-mátrix, két tenant teljes acceptance-je és a kézi/fizikai Editor elfogadás továbbra is nyitva. **77.44.7.D / D-06: OPEN / NOT CERTIFIED.**
