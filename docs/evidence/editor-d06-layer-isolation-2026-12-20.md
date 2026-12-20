# D-06 rétegfa UI-only elkülönítés — 2026-12-20

**Státusz: részfunkció / SOURCE CANDIDATE.** A 38.4 „UI-only isolation” nyitott feltételéhez a Layers nézete ideiglenesen a kijelölt node-ok, leszármazottaik és a szükséges szülőútvonal megjelenítésére szűkíthető. Nem minősíti késznek az EDT-011 teljes hierarchiaszerződést, D-06-ot vagy a Visual Editor teljes acceptance-ét.

## Viselkedés

- A `Kijelöltek elkülönítése` és `Teljes rétegfa visszaállítása` kizárólag a Layers UI-t módosítja. A kiválasztott részfák maradnak láthatók; a testvérek és más ágak ideiglenesen elrejtődnek.
- Search és isolation együtt működik; a kereső csak az izolált hierarchia látható találatait jelzi. Search törlése megőrzi az izolációt.
- Az izoláció oldalanként a memóriában marad, frissítéskor visszaáll a teljes fa, fiókváltáskor törlődik. Nincs szerver-preference, localStorage, Page Model vagy publikált dokumentum írás.
- A helper ismétlődő/hibás szülő- és gyermekhivatkozásnál körkörös bejárás ellen véd. A node-ok leszármazott-bejárása deduplikált; a szülőútvonalak költsége legfeljebb a 1000 node × 128 mélység felső korlátja.

## Tesztbizonyíték

- `node --test public/editor-v2/tests/layer-isolation.test.js`: **3/3 PASS** — egy node és több kiválasztás scope-ja, hiányzó ID/ciklus, Page Model változatlanság.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-layer-tree-persistence.test.js`: **15/15 PASS** — valódi Chromium, Save/Publish írás nélkül, search×isolation, reload-visszaállás, két Creator session elkülönítése.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-layer-duplicate.test.js`: **3/3 PASS** — rétegmásolás, lock és natív húzás; a húzás előtt a forrás/cél látható pozícióba kerül.
- `npm run typecheck`: **PASS**.
- `npm run test:editor`: **743/743 PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**.
- `npm run test:web013:migration-gate`: **PASS**; nem futtattunk migrációt.
- `npx wrangler deploy --dry-run --outdir /tmp/sanci-layer-isolation-dry-run`: **PASS**, 557 asset beolvasva; ez build/preflight, nem éles kiadás.
- Production D1 preflight SELECT-only: pages **46**, editor revisions **793**, media **42**, legutóbbi migration ledger **80**; **882 rows_read / 0 rows_written**.
- Runtime commit-ek: `e310cbf00cf526ef4b579fbe5780e8db57b6c4b1`, majd `517ac2ef2e0f14495cca0adbf4dcba9715021be5` a kizárólagos `v2/foundation` ágon; remote HEAD egyezik. A második a vezérlők összecsukható elhelyezését, stabil drag-próbát és pontos cache-kulcsokat rögzíti.
- Végleges Cloudflare deployment: `5b432482-da11-428b-9851-839de0ce08ca`; Worker version `8aeeb0c0-b3ce-4839-b1c6-9a12847c4972`, forgalom **100%**, usage model `standard`.
- Production health: `GET /api/health?release=517ac2e` **HTTP 200**, `ok:true`.
- Exact production source SHA-256, helyi és éles bájtok egyeznek:
  - `public/editor-v2/app.js`: `6c2aa1198ad92dcb83d6812faaf8abbaa223692aedf51066ba7403b78b822aa7`.
  - `public/editor-v2/editor-layer-drop.css`: `24287992e5657cec4aac699ca815d5430a6524713a7a47d994340c206fad8c20`.
  - `public/editor-v2/core/layer-isolation.js`: `e3bb3db9524ccde6bc0e0422b8e02453100afbfd44f23f2eca52b3b31878873c`.
- Éles D1 elő- és utóellenőrzés azonos: pages **46**, editor revisions **793**, media **42**, legutóbbi migration ledger **80**; mindkét SELECT **882 rows_read / 0 rows_written**. D1 migráció nem futott.
- A végleges `517ac2e` production source smoke **PASS** (`#982`), F0 baseline **PASS** (`#2717`), Canonical Creator Platform Plan **PASS** (`#1712`), Canonical Plan Active Point Audit **PASS** (`#1267`), Editor Core **PASS** (`#4443`, benne mind a 12/12 browser layout shard és az izolált Worker/D1/R2 médiaellenőrzés), Twitch Integration **PASS** (`#3814`). Az előző `e310cbf` Editor Core `#4442` natív drag próbája az off-screen célpont miatt bukott; a végleges commit a teszt célpontját a húzás előtt látható pozícióba görgeti és az elkülönítés vezérlőit összecsukható blokkba rendezi.
- Nem jött létre új Cloudflare-erőforrás vagy előfizetés, és a release nem változtatta meg a használati modellt. A számlázási endpoint nem része ennek az ellenőrzésnek.

## Fennmaradó határ

Ez a UI isolation nem valósítja meg a rétegfa virtualizációját vagy a nagy oldalas bounded drag/resize/fókusz munkát. Group/wrap, bulk rename, dependency preview és a teljes EDT-011/D-06 elfogadás továbbra OPEN; kéttenantos bejelentkezett és fizikai kézi acceptance nincs ezzel igazolva.
