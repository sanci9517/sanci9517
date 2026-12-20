# D-06 keresztoldali útvonalhorgony-használat

Scope: `77.44.7.D` / WEB-011, EDT-011 referenciahasználat. Ez a szelet a kanonikus `/p/<slug>#<horgony>` piszkozatoldal-linkeket teszi láthatóvá a kijelölt réteg leltárában, és a forrásrétegre navigál.

## Eredmény

- A rétegre mutató Page Action, aktív oldali horgony és az elérhető tenantoldalakban tárolt útvonalhorgony egy közös, csak olvasó leltárban szerepel. A hivatkozó oldal és réteg neve, útvonala és mezőhelye látszik.
- A leltár korlátozott és fail-closed: hibás/hiányos oldalkatalógus vagy hivatkozásadat esetén részleges eredményt nem mutat. A cél és a forrás friss ellenőrzést kap; átnavigálás csak mentett, nem változó piszkozatnál indul. Az oldalváltás után a forráslinket ismét ellenőrzi és kijelöli a hivatkozó réteget.
- Nem ír Page Modelt, nem ment és nem publikál. A teljes abszolút URL-, publikált oldal-, lábléc-, navigációs és minden egyéb külső hivatkozási mátrix ezzel nem igazolt.

## Ellenőrzés

- Core regresszió: cross-page `/p/cel?from=editor#shared-anchor`, sérült fragment és hibás mező, hiányzó katalógus, duplikált slug, modell változatlansága: **PASS**.
- Chromium `tests/browser/editor-layer-tree-persistence.test.js`: **17/17 PASS**. A második oldal linkje a céloldal hivatkozáslistájában megjelenik; a friss ellenőrzés után a második oldal és forrásréteg megnyílik/kijelölődik. Mentési írás: **0**.
- `npm run test:editor`: **753/753 PASS**; `npm run typecheck`: **PASS**; cache-bust: **19/19 PASS**.
- Feature crosswalk: **396/396 PASS**; `python3 scripts/plan_contract.py`: **PASS**, acceptance továbbra NOT CERTIFIED; `git diff --check`: **PASS**.
- `npm run deploy:safe -- --dry-run`: **PASS**, Wrangler 4.130.0, 560 asset, 3326.72 KiB / 722.81 KiB gzip; migráció nem futott.

## Kiadás és adatvédelem

- Runtime commit: `5aa140a8b632d19901264e9f8c7bc6c284fee749`, normál fast-forward a `v2/foundation` ágra; remote HEAD egyezik. Előtte beérkezett `1ee07e5`, `32556c0` és `1f6c837` párhuzamos commitok fast-forwarddal megőrződtek.
- Cloudflare deployment `a64e3adb-90b5-4bcc-8acd-3aa980613b00`; Worker version `4ac58467-3b2a-498d-a033-af580e390546`, **100%**. `/api/health` HTTP **200**. Éles `app.js` SHA-256 `8185e3e5bc8b9524186baec1e572af2f2a276ead29fcd3df14ebfddc44732700`, a `core/page-reference-usages.js` SHA-256 `22a8cd23873133a89e9250485790da3c035151131823e4318c2d50dc399631da`; mindkettő egyezik a commit lokális assetjével.
- Exact-SHA GitHub CI: Editor Core [50628074521](https://github.com/sanci9517/sanci9517/actions/runs/50628074521) **PASS**, **12/12** layout shard; F0 [50628074519](https://github.com/sanci9517/sanci9517/actions/runs/50628074519), Canonical Plan [50628074429](https://github.com/sanci9517/sanci9517/actions/runs/50628074429), Active Point Audit [50628074500](https://github.com/sanci9517/sanci9517/actions/runs/50628074500), Twitch [50628074489](https://github.com/sanci9517/sanci9517/actions/runs/50628074489) és Worker source smoke [50628074488](https://github.com/sanci9517/sanci9517/actions/runs/50628074488): **PASS**.
- Release előtti/utáni remote D1 SELECT preflight azonos: schema 131 index/114 table/143 trigger/4 view; utolsó migráció `0078_media_asset_caption.sql`; oldalállapot 18 nem publikált és 28 publikált, 37 nem archivált. Mindkét ellenőrzés minden lekérdezésénél `rows_written=0`, `changed_db=false`. D1/R2 írás, migráció, fizetős szolgáltatás, upgrade vagy overage nem történt.

## Fennmaradó kapu

A teljes keresztoldali referencia- és függőségi mátrix, D-06, valamint a teljes Visual Editor acceptance **OPEN / NOT CERTIFIED**. A teljes kapunál előírt két külön tenantos, kézi/fizikai acceptance még szükséges; ez a részbatch nem helyettesíti.
