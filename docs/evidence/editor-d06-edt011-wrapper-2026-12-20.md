# D-06 / EDT-011 — szomszédos rétegek becsomagolása

## Megvalósítás

A Layers panelen a `Becsomagolás` művelet a legalább két, szomszédos, közös szülő alatti kijelölt réteget új `container` node-ba helyezi. A forrás rétegsorrendje marad irányadó; az új wrapper a korábbi első kijelölt elem helyére kerül. Vegyes szülő, nem szomszédos kijelölés, root vagy zárolt érintett réteg esetén a művelet elutasított és atomikus. Egyetlen history-bejegyzés készül, a módosítás visszavonható és újra elvégezhető.

A desktop Layers panel és a mobil hosszú nyomásos többkijelölő sáv ugyanazt a commandot használja. Az explicit Save újratöltés után is megőrzi a wrapper és a gyermekek sorrendjét; a nyilvános oldal kizárólag külön Publish után változik. A művelet saját, egyedi akcióikont, magyar segédleírást és verziózott assetláncot kapott.

## Ellenőrzések

- `public/editor-v2/tests/element-insertion.test.js`: **26/26 PASS**, köztük szomszédos sorrendtartás, nem szomszédos atomikus elutasítás, vegyes szülő/zárolt elutasítás és Undo/Redo.
- `tests/browser/editor-layer-duplicate.test.js`: **7/7 PASS**, köztük a wrapper funkció 390 px érintéses és 1366 px desktop útvonalon, mentés, újratöltés és külön publikálás.
- `tests/browser/editor-action-help.test.js`: **8/8 PASS**.
- `tests/editor-action-catalog.test.js` + `tests/editor-public-asset-cache-bust.test.js`: **24/24 PASS**.
- `npm run test:editor`: **757/757 PASS**; `npm run typecheck`: PASS.
- Canonical plan, plan contract, active-point audit, generated traceability and `git diff --check`: PASS.
- D1 preflight: egy read-only `SELECT COUNT(*) FROM d1_migrations`; **80** rekord olvasva, **0** sor írása, `changed_db=false`. D1 migration és R2 művelet nem történt.
- `npm run deploy:safe -- --dry-run`: PASS; migration safety gate PASS, 560 asset olvasva, 3326.72 KiB csomag (722.81 KiB gzip). A dry-run nem deployolt.

## Kiadás és határ

Runtime-változás: igen (`app.js`, commands, Editor UI, action catalog/icon és stílus). A D-06/EDT-011 összesített elfogadása ettől továbbra OPEN / NOT CERTIFIED; a teljes invalid hierarchy/drop acceptance, a két fiókos elfogadás és a fizikai eszközteszt nyitott. A commit, automatikus deployment, Worker rollout, production health és asset hash a push utáni kiadási bizonyítékkal kerül ide rögzítésre.
