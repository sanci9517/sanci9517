# D-06 réteg törlési függőségi előnézet

Scope: `77.44.7.D` / WEB-011, a Creator Master 38.4 szerinti node/page-action referenciafüggőség.

## Eredmény

- A rétegtörlés megerősítése előtt az Editor most teljes, csak olvasó előnézetet készít a kiválasztott gyökerek és teljes al-fájuk alapján.
- A jelenleg támogatott Page Model node-hivatkozásokat az oldalinterakciók `targetId` mezője hordozza. Az előnézet megadja a forrásréteget, célelemet és műveletet, valamint az összes érintett hivatkozás számát; nagy listánál az első nyolc sort mutatja és jelzi a fennmaradó darabszámot.
- Hiányos, körkörös, túlméretes vagy hiányzó node-hierarchia esetén a törlés megerősítése fail-closed módon leáll. Az előnézet nem módosítja a Page Modelt.
- Megerősítés után a meglévő `element.delete` parancs atomi módon távolítja el a célhivatkozásokat; zárolt hivatkozó réteg esetén a parancs visszautasítja az egész műveletet. Undo/Redo, Save ≠ Publish és a publikus snapshot külön tartása megmarad.
- A vizsgált függőségi típusok köre szándékosan pontos: a jelenlegi törlési parancs által kezelt Page Action `targetId` hivatkozások. Ez nem igazolja a teljes Designer node-/resource-/anchor referencia-katalógust vagy a D-06 lezárását.

## Ellenőrzés

- `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js`: **103/103 PASS**; olvasási előnézet, pontosan listázott hivatkozás, változatlan modell és hiányos hierarchia elutasítása.
- `node --test tests/browser/editor-page-interactions.test.js`: **2/2 PASS**; hivatkozás előnézete, megszakításkor változatlan piszkozat, elfogadott törlés, Undo/Redo, Save, reload és külön Publish.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- `npm run test:editor`: **746/746 PASS**.
- `npm run typecheck`, `python3 scripts/build-feature-traceability.py --check` (**396 mapping**), `python3 tests/plan-contract.test.py` (**22/22**), aktívpont-audit és `git diff --check`: **PASS**.
- A régi delete-promptot ellenőrző tesztvárakozások a felhasználói munkaterületben és a vásznon az új, pontos rétegszámú szöveghez lettek igazítva. A célzott böngészőfutások: keyboard delete **4/4 PASS**, Creator workspace **1/1 PASS**. A traceability ujjlenyomat a végleges tesztforrásra frissítve; plan contract **22/22 PASS**.

## Kiadás és adatvédelem

- Runtime: `65991b3d313a74e833e8c5ab5077b3570520e06a` (`v2/foundation`, normál fast-forward); traceability-korrekció: `84296b3c382f24bae1af91ea5a2704318eb00ad2`; régi tesztüzenet-assertion javítások: `57ff067dd64370c80876f5b17334a9e767f7bde9` és `d4bdf6c0f0428314de531984ff5cbdeaaec3f3ac`.
- Wrangler deployment `013a68c1-b828-4869-aa50-9e530ad2c418`, aktív Worker version `013a68c1-b828-4869-aa50-9e530ad2c418`, **100%**. Health és `/editor-v2/`: HTTP 200; az éles `app.js` és `core/hierarchy-deletion-preview.js` SHA-256 egyezik a lokális, kiadott forrással.
- Read-only D1 preflight és postflight: pages **46**, editor_revisions **793**, media **42**, utolsó migráció `0078_media_asset_caption.sql`; minden SQL 0 sort írt.
- Wrangler 4.130.0 `deploy --dry-run`: **PASS**, 558 asset, 3326.72 KiB összesen / 722.81 KiB gzip, nincs D1 migráció.
- A `65991b3` első Canonical Plan és Active Point Audit futását az elavult forráslenyomat miatt javítottuk; `84296b3`-on a Canonical Plan, Active Point Audit, F0 és Twitch workflow PASS. `57ff067`-on az exact-SHA Editor Core, F0 és Twitch workflow PASS; Editor Core run [50609688539](https://github.com/sanci9517/sanci9517/actions/runs/50609688539). `d4bdf6c`-on az exact-SHA Editor Core [50610071274](https://github.com/sanci9517/sanci9517/actions/runs/50610071274), F0 [50610071260](https://github.com/sanci9517/sanci9517/actions/runs/50610071260) és Twitch [50610071257](https://github.com/sanci9517/sanci9517/actions/runs/50610071257) workflow PASS. Az első Editor Core `84296b3` futásában a két régi prompt-assertion bukott, továbbá terhelés alatti layout/countdown timeoutok voltak; a javított assertion tesztek lokálisan sikeresek, a későbbi exact-SHA Editor Core futások zöldek. A teljes D-06, két-tenantos kézi/fizikai acceptance és a szélesebb reference-mátrix továbbra is OPEN / NOT CERTIFIED.

## 2026-12-20 follow-up — same-page anchor dependencies

- Runtime commit `0c59f7aa49d7a31d5a963021292bc11f882c03eb` (`fix(editor): detach same-page anchor references on delete`) adds a bounded inventory for same-page fragment `href`/`url` fields, structured Rich Text links, repeated-item links and Card action links. The deletion preview lists source, target and anchor. Cyclic/oversized or ambiguous models fail closed. Delete and ungroup atomically detach supported references; paired CTA labels are cleared and a standalone Link becomes Text so invalid required-link content cannot block Publish. Locked sources reject the entire command. Undo/Redo restores the snapshot; Save still does not publish.
- Scope is deliberately the typed link locations already remapped by `remapDuplicateAnchors`. This slice does not claim coverage for external/page-qualified fragments, resource dependencies or the complete reference catalogue. D-06 remains OPEN / NOT CERTIFIED.
- Tests: Editor Core + public-asset cache contract **127/127 PASS**; `npm run test:editor` **751/751 PASS**; targeted real Chromium `EDT-039 page actions` **1/1 PASS**, covering preview, delete, Undo/Redo, save/reload and explicit Publish; `npm run typecheck` PASS. The full Editor and two-tenant physical acceptance remain outstanding per the canonical gate.
- Repository gates: plan contract **22/22 PASS**; active plan point audit PASS; feature traceability **396/396**; migration safety gate PASS; `npm run deploy:safe -- --dry-run` PASS (559 assets, 3326.72 KiB / 722.81 KiB gzip, no D1 migration). No new service or cost.
- Release: pushed by normal fast-forward on `v2/foundation`. Exact-SHA Canonical Plan (run [50616095191](https://github.com/sanci9517/sanci9517/actions/runs/50616095191)), Active Point Audit ([50616095167](https://github.com/sanci9517/sanci9517/actions/runs/50616095167)), F0 ([50616095173](https://github.com/sanci9517/sanci9517/actions/runs/50616095173)) and Production Worker source smoke ([50616095207](https://github.com/sanci9517/sanci9517/actions/runs/50616095207) — live health and exact changed public-source SHA-256) PASS. At evidence capture, Editor Core [50616095180](https://github.com/sanci9517/sanci9517/actions/runs/50616095180) and Twitch [50616095241](https://github.com/sanci9517/sanci9517/actions/runs/50616095241) were still running; do not infer their result from the local suite.
- Cloudflare deployment `3c4922b6-bf44-4454-b088-8fd3e1d74ab0` routes **100%** to Worker version `12628744-ae14-46ff-8021-806c5ad88820`. The exact-SHA production smoke reports health and changed asset hashes matching the deployed source. Read-only D1 preflight and postflight matched: pages **46**, editor revisions **793**, media **42**, last applied migration `0078_media_asset_caption.sql`; zero rows written and no schema change.
