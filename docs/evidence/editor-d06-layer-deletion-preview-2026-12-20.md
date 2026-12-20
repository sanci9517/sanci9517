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
