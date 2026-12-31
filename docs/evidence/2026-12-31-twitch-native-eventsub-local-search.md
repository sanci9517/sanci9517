# 2026-12-31 — P0.3 natív EventSub helyi keresés jelölt (LOCAL ONLY)

## Hatókör és állapot

Az alap: `730cb0ba0a59659ce24d4f14fb993ccfb45be31b` (`v2/foundation`). A változtatás a natív EventSub áttekintés meglévő, kizárólag helyi szűrőit egészíti ki kereséssel. Nem érinti a közös chatbot öt riasztásforrását, az EventSub API-t, tárolást, webhookot, előfizetés-írást, jogosultságot vagy az Editor forrásait. Ez izolált, nem commitolt munkafa-jelölt; nincs push, Worker-deploy, D1-írás vagy manuális elfogadás.

## Változás

- Új, billentyűzettel elérhető kereső a natív EventSub leltár és tárolt előzmény már megjelenített adataihoz. A keresés ékezetfüggetlen, a meglévő eseménytípus-, állapot- és nézetszűrőkkel együtt működik, valamint visszaállításkor ürül.
- A szűrés kizárólag a felületen már látható típus, státusz, verzió, transport, kvótaegység, dátum és eseményrészlet értékeken fut. Provider/receipt azonosító és nem megjelenített identity/metaadat nem kerül a keresési mezőbe vagy eredménybe.
- Az admin-integrációs és saját Twitch oldalon a JS/CSS cache-bust `v=2-local-search` lett. A generált `docs/evidence/feature-traceability.json` újraépült a jelenlegi tényleges forrásujjlenyomatokból; ez source crosswalk, nem acceptance.

## Helyi bizonyíték

- `node --test tests/native-eventsub-review.test.mjs`: **4/4 PASS** (projection + negatív validáció + kereső működési + shell cache/mobile méret regresszió).
- `node tests/worker-production-source-smoke.test.mjs`: **10/10 PASS**.
- `python3 scripts/build-feature-traceability.py --check`: **PASS**, 396 mapping.
- `python3 scripts/check-canonical-plan.py`: **PASS**, 13 master fájl, egy aktuális kurzor, 396 source mapping; a funkcionális acceptance továbbra sem certified.
- `python3 scripts/plan_contract.py`: **PASS**; aktív kurzor `77.44 / WEB-011 → 77.44.7.D`, acceptance `NOT_CERTIFIED`.
- `git diff --check`: **PASS**.
- Egy nagyobb helyi Twitch futtatási próbát ez a checkout nem tudott végigértékelni: a Workerd tesztindítás hiányzó `miniflare` csomagnál, néhány route-fixture betöltés pedig a `src/core/response` importfeloldásánál állt meg. Ebből nincs teljes Twitch-suite PASS állítás. A pontos `730cb0b` hosted Twitch Integration CI még fut; Editor Core exact CI **FAIL** állapotban van, másik fejlesztési blokk.

## Kiadási kapu

A 730cb0b Cloudflare build `5d9d905b-95b8-42c0-b133-61ca5efd812b` sikeres; Worker deployment `a429107f-49a7-4e3b-b7c2-1c35e83642d2` a `5a8a7f06-88f3-4599-a726-06a7d0dc43d4` verzióra 100%-on van; nyilvános `/api/health` 200. Exact SHA CI: Canonical Plan `52863971043` PASS; Active Point Audit `52863971024` PASS; F0 `52863970973` PASS; Worker source smoke `52863970990` PASS; Twitch Integration `52863971007` még fut; Editor Core `52863970985` FAIL, másik fejlesztési blokk. Ez a jelenlegi éles állapot, nem a keresésjelölt. A jelöltet nem lehet release-re késznek tekinteni, amíg minden exact CI zöld, friss HEAD-egyeztetés, SELECT-only D1 preflight, migration safety és Wrangler dry-run nem zöld, valamint nincs versengő build. P0.3 és a teljes 49.7.A acceptance továbbra **PARTIAL / OPEN / NOT CERTIFIED**; valós Twitch-életciklus és tulajdonosi kézi acceptance nincs állítva.

## 2026-12-31 friss helyi teszt és upstream kapu

A fenti részek az eredeti `730cb0b` helyzetet őrzik. A helyi keresőjelölt kiegészült a generikus chatbot tenantoldal látható Youfreely márkacímkéivel; a személyes SANCI publikus főoldal (`public/_sanci-v3-pages/home.page`) változatlan. API/action ID-k, route-ok, entitlementek, exportértékek és protokollértékek változatlanok.

- `node --test tests/native-eventsub-review.test.mjs tests/chatbot-tenant-brand-labels.test.mjs`: **5/5 PASS**.
- `CHROMIUM_EXECUTABLE_PATH="$CHROMIUM_PATH" node --test --test-concurrency=1 tests/browser/admin-integrations.test.js`: **3/3 PASS**; tartalmazza a látható mezők keresését, a rejtett provider-azonosítók kizárását és a mobil EventSub helyreállítási regressziót.
- Fókuszált route/Worker csomag (natív review, EventSub helper, admin route, Worker korreláció, managed bot és tenant ownership): **32 PASS / 5 SKIP / 0 FAIL**. Az 5 kihagyás feltételes, helyi D1-integrációt igényel; production D1 írás nem történt.
- `node tests/worker-production-source-smoke.test.mjs`: **10/10 PASS**; traceability check, canonical plan check, plan contract és `git diff --check`: **PASS**. A terv kurzora `77.44 / WEB-011 → 77.44.7.D`, funkcionális elfogadás **NOT_CERTIFIED**.
- A frissített upstream `7d1cc2844511562282f9008a9b601b9d5e891481` exact CI-jának első ellenőrzésén F0, canonical plan, active-point audit és production-source smoke **PASS**; Editor Core `52882632491` és Twitch `52882632590` **IN_PROGRESS**. Ez nem a helyi jelölt exact CI-ja.
- A chatbot címketeszt új explicit lépésként szerepel a Twitch Integration workflowban, mert a meglévő fájlnévglob nem tartalmazza az `.mjs` tesztet. A workflow YAML helyileg parse-olható; az `7d1cc284` már futó workflow-ja még nem tartalmazza ezt az új lépést.
- Read-only Cloudflare deployment lista szerint a legutóbbi Worker deployment `02c1dabf-47f2-489e-af0a-28151a6a2b35`, 100%-on a `5c1e546b-f5e5-4572-a343-5b164ed96a63` Worker-verzióval; publikus `/api/health`: **HTTP 200**. A kereső és chatbot címke-változás nincs ebben a kiadásban.
- A jelölt lokális commitja `322caa4373c4dacd1b2280563c77161a5f7b61e7`, a `730cb0b` régi base-re épül; a helyi ág 6 upstream commit mögött van. Nincs push vagy Worker-release. Új exact-SHA CI, friss HEAD-re egyeztetés, SELECT-only D1 preflight, migration-safety, Wrangler dry-run és versengő build hiányának ellenőrzése szükséges a kiadáshoz.

P0.3, 49.7.A, Visual Editor D-06 és minden kézi acceptance továbbra **OPEN / NOT CERTIFIED**.

## 03:45 CET — Codex lease, 9b7 bridge fölötti friss jelölt

Az új branch HEAD `9b7d994f550e3cca99ab434fe815c445215f5733`; a korábban tesztelt változtatások ezt követően helyben, normál lokális rebase-szel lettek ráegyeztetve. A lokális jelölt commit közvetlen szülője az exact 9b7 HEAD. A remote ref változatlan, a jelölt nincs pusholva.

- Friss local check: native review és chatbot brand **5/5 PASS**; integrációs browser **3/3 PASS**; fókuszált EventSub route/Worker **32 PASS / 5 feltételes D1 SKIP / 0 FAIL**; production source smoke **10/10 PASS**; typecheck **PASS**; `test:web013:migration-gate` **PASS**; `deploy:safe --dry-run` **PASS**; traceability/canonical plan/plan contract **PASS**.
- 9b7 exact CI: F0 `52887301171`, plan `52887301238`, active point audit `52887301190` **PASS**; Editor Core `52887301170` és Twitch Integration `52887301242` még **IN_PROGRESS** a friss ellenőrzéskor. A docs/test bridge-re hosted production source-smoke nem indult; a külön helyi source-smoke 10/10 PASS. Nem volt push, ezért a saját `8a7e8fe`-re még nincs remote exact-SHA CI.
- A Cloudflare deployment-lista latest `ea051a2e-a1a4-40fa-9549-5403eba31498`, 100% `50714c97-0a74-4708-83fb-36dedb4b351d`; a friss publikus `/api/health` GET **HTTP 200**. Ez az Aszi által integrált upstream runtime, nem a Codex jelöltje.
- Következő kapu: várni a 9b7 exact Editor/Twitch CI befejezésére, megerősíteni, hogy nincs aktív Cloudflare build vagy újabb branch HEAD, friss SELECT-only D1 preflightet futtatni, majd csak a szabályos, várt HEAD-es fast-forward után megvárni a saját exact CI-t és a Worker release/hash/health kapukat.

## Friss kiadás-előtti kapuellenőrzés

- A remote ref újraolvasva változatlanul `9b7d994f550e3cca99ab434fe815c445215f5733`. A pontos five-run CI teljesen zöld: Plan `52887301238`, audit `52887301190`, F0 `52887301171`, Editor Core `52887301170`, Twitch `52887301242` — **5/5 PASS**.
- Cloudflare Worker build API a Workerhez **0 aktív buildet** adott vissza; Workers Build-minute limit `has_reached_build_minutes_limit=false`. A legutóbbi 100%-os Worker továbbra `50714c97-0a74-4708-83fb-36dedb4b351d`, health HTTP 200.
- Közvetlen Cloudflare D1 query API-n futó egyetlen SQL kizárólag `SELECT` utasításokat tartalmazott: pages **48**, d1_migrations **95**, schema_objects **475**; meta **824 rows_read, 0 rows_written, changed_db=false**. Nincs migration, írás vagy séma-módosítás. Cloudflare jelenlegi D1 pricing táblája 5 millió olvasott sor/napot tartalmaz a Workers Free csomagban; free-limit felett a lekérdezés meghiúsul, nem overage-et számláz. Ez az egy ellenőrzés 824 sort olvasott.
- Az új jelölt a 9b7 exact HEAD közvetlen gyermeke, tesztelt local candidate. Következő művelet normál fast-forward push; a push utáni exact CI, automatikus Worker-build, 100%-os verzió, health és minden módosított publikus asset SHA ellenőrzése még hátravan.

## 2026-12-31 — exact release és cache-fixture corrective closeout

- A tényleges branch HEAD `958f57fa30eb951b878161cb85a2c9749fac0637`. A runtime változtatás `a637032a0cb9cad01e1ea64742cede0a6057459e` SHA-n került ki; a `958f57f` csak a `tests/twitch-native-eventsub-correlation-worker.test.mjs` elavult cache-bust elvárását igazítja a két admin shell tényleges `v=2-local-search` URL-jéhez. A teszt-only commit nem tartalmaz publikus runtime-fájlt.
- Az `a637032` első Twitch exact CI-futása egyetlen stale fixture assertion miatt FAIL lett (`v=1` helyett az új `v=2-local-search` URL). A javított állítás mindkét shellben ellenőrzi az exact HTML URL-t és ugyanazzal a cache-bust értékkel kéri le a JS/CSS asseteket. A helyi, exact Wrangler dry-run bundle-lel futtatott valós Worker+D1 teszt **5/5 PASS**, 0 skip, 0 fail.
- `958f57f` exact hosted CI: F0 `52911158376` **PASS**, Editor Core `52911158392` **PASS**, Twitch Integration `52911158424` **PASS**. A runtime SHA `a637032` exact runjai: Canonical Plan `52904075077`, Active Point Audit `52904075029`, F0 `52904075103`, Production Worker source smoke `52904074988`, Editor Core `52904074981` **PASS**; Twitch `52904075115` volt az egyetlen hibás run, amelyet a `958f57f` javítása követett.
- A production Worker automatikus deploymentje `f9c622bb-e96b-458b-a0b0-f1e3592ed147`, Worker-verzió `30996790-dd41-4d4a-a8e6-250401cf7d5e`, **100%**. Az exact source-smoke `52904074988` a módosított publikus források SHA-256 ellenőrzését és a health útvonalat **PASS**-ra zárta; közvetlen utóellenőrzés: `/api/health` **HTTP 200**. A `958f57f` teszt-only commit után nem indult új Worker-build, és a deployment/verzió változatlan maradt.
- D1 preflight és postflight kizárólag SELECT-et futtatott: `d1_migrations` **95**, sémaobjektum **475**, FK-ellenőrzés üres, `quick_check=ok`; mind az öt query `rows_written=0` és `changed_db=false`, az előtte/utána leltár egyezett. D1 írás, migráció, R2-módosítás vagy új fizetős szolgáltatás nem történt.
- A kereső, a márkafeliratok és az exact release-ellenőrzés automatizált bizonyítéka zöld. Tulajdonosi kézi elfogadás nincs állítva; a P0.3 teljes funkcionális elfogadása, a valódi Twitch-életciklus és a Visual Editor D-06 kézi elfogadása továbbra is **OPEN / NOT CERTIFIED**.
