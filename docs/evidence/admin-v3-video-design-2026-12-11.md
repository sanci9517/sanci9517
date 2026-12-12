# SANCI Studio Admin v3 teljes videó — vizuális irány és aktuális admin-eltérés

Dátum: 2026-12-11
Állapot: részleges, nem kiadott
Kanoni­kus irány: a `docs/SANCI9517-CREATOR-PLATFORM-PLAN.md` Admin-dizájn része és a `docs/creator-master/part-02-of-12.md` 49.UX fejezete. Ez a fájl bizonyíték, nem külön fejlesztési terv.

## Jóváhagyott vizuális referenciák

- Tulajdonosi referenciavideó: `SANCI_Studio_v3_teljes_bemutato.mp4` (2026-12-11-i feltöltés; 1440×944; kb. 8 perc 34 mp; hang nélkül). A videó az egyetlen aktuális vizuális irány, és a teljes Admin-képernyőfolyam referenciája.
- A `SANCI_Studio_Admin_v3.html` kiegészítő interakciós minta, kizárólag akkor, ha nem mond ellent a videónak.
- A bemutató tesztadatokat tartalmaz. Műveleti állapotot, jogosultságot és API-funkciót nem igazol.
- A terv korábbi, e döntéssel ellentétes, még nem elfogadott elrendezési javaslatai nem párhuzamos vizuális irányok. Funkcióazonosítók, tenant-határok, megvalósítási kurzor és elfogadási kapuk változatlanok.

## Videó alapján rögzített vizuális tulajdonságok

- Grafit oldalsáv és modulhierarchia; világos, semleges munkafelület; visszafogott piros elsődleges műveletek.
- Tömör felső sáv útvonallal/kereséssel, értesítéssel, fiókművelettel és témaváltással.
- Az adott modul legyen az oldal fő tárgya: lista, naptár vagy állapotnézet vezesse a munkát. A fő művelet a megfelelő nézetben látszódjon.
- Rövid hozzáadási művelet középre zárt dialógus; a teljes munkanézeten belül maradó űrlap csak összetett feladatnál szükséges.
- A mobilnézet megőrzi a modul nevét és a fő műveletet, a navigációt fiókoldali panelként, a dialógust pedig a látható képernyőhöz igazítja.
- Világos és sötét téma ugyanazt a navigációt és komponensrendszert használja; a beállítás a hitelesített felhasználóhoz és aktuális webhelyhez kötött.
- Modulváltás a jogosultság szerint szűrt közös menüvel (és felső keresővel) történik. Az oldal fő tartalma nem ismétel más modulra mutató kapcsolódó-workspace sávot.

## Megvalósított változás ebben a részleges blokkban

- Az Admin közös shell megszüntette az általános „Kapcsolódó munkaterületek” sávot és a modul fő tartalmán belüli, másik `/admin` route-ra mutató anchorokat. Az ugyanazon modul, oldalon belüli horgony, publikus webhely és jogosultságszűrt menü megmarad.
- A Főoldal fő nézete rövid, olvasási összesítésre szorítkozik. A státuszok és a következő adás megmaradnak; a keresztnavigációs kártyákat, feladatutakat és capability katalógust a nézet nem mutatja. Az integrációs összegzés csak lekérdez, és státuszcímkét használ, nem másik modulra navigáló linket.
- Javítva a shell és a Home státuszfrissítése közötti hiba: a shell korábban jogszerűen eltávolította az Integrációk route-linkjeit a főoldali tartalomból, a Home script pedig a törölt link `dataset` mezőjét érte el. A kapcsolatjelvény most nem navigációs elem; az API-ból származó státuszfrissítés megmarad.
- A belső webhelylink-vizsgáló a Home aljáról az Oldalak modul saját, összecsukható ellenőrző eszközébe került. Az API és az ellenőrző kliens változatlan; a státusz marad csak olvasható.
- A routed Admin oldalak témaváltója szerveroldali felhasználó–webhely preferenciát használ; a Főoldal már meglévő témaváltója is megmarad. A Visual Editor és a publikus webhely forrásai nem módosultak.

## Ellenőrzések

## Production and branch baseline (read-only, 2026-12-11 19:56 UTC)

- GitHub metadata: repository default branch `v2/foundation`; branch HEAD `12c610ff304b0dc26d26711a9361f596f4811e68`; the active ruleset is `Only v2/foundation development`.
- Cloudflare Deployments GET: deployment `eeb71fda-5095-40bd-8cb4-fc5dbc652c7c` routes 100% to Worker version `5e8621a2-f56b-4dbb-8d87-4ba473b6acea` (version number 4711; created 2026-12-11 18:44:49–50 UTC). This is the observed live baseline, not the current worktree delta.
- Cloudflare Worker Version GET did not expose a Git source SHA, so the baseline version cannot be attributed to branch commit `12c610f…` from these API fields alone.
- Worker health was not verified: the Cloudflare tool denies direct requests outside `api.cloudflare.com`, and direct network access is restricted in this workspace.
- No branch push or Worker deployment was done for this change.

PASS:

- `node tests/admin-shell-contract.test.js` — 5/5.
- `node tests/admin-home-contract.test.js` — 20/20.
- `node tests/web013-link-report-contract.test.js` — 13/13.
- `node --check public/admin-shell.js`.
- `node --check public/assets/admin-link-report.js`.
- `node --check tests/browser/admin-home-mobile-navigation.test.js`.
- `node --check tests/browser/web013-admin-link-report.test.js`.
- `git diff --check`.
- `npm run test:web013:migration-gate` — PASS (static release safety gate; no migration/deploy performed).
- `XDG_CONFIG_HOME=/tmp/sanci-wrangler-config npx wrangler deploy --dry-run --outdir /tmp/sanci-admin-v3-dry-run` — PASS; Wrangler 4.130.0 read 544 public assets (3116.18 KiB upload, 666.35 KiB gzip) and exited in dry-run mode.
- `python3 scripts/check-canonical-plan.py` — PASS (13 master files; one cursor; 396 source mappings; acceptance not certified).
- `python3 scripts/build-feature-traceability.py --check` — PASS (396 mappings current).
- `python3 scripts/audit-active-plan-point.py` — PASS, cursor remains `77.44 / WEB-011 → 77.44.7.D`; no Editor acceptance claimed.
- `python3 tests/plan-contract.test.py` — PASS, 17/17.

BLOCKED / NOT VERIFIED:

- Chromium-alapú böngészős Home/320–390 px és linkjelentés-teszt nem futtatható ebben a munkamenetben: `/usr/bin/chromium` indítása `SIGTRAP` hibával leállt. Az indítási napló `crashpad ... Operation not permitted` üzenetet adott; a konténerben 1,141 zombie Chromium folyamat volt. Ez környezeti akadály, nem sikeres böngészős ellenőrzés.
- A teljes Admin oldalak funkcionális, billentyűzetes és tenant-szintű auditja nem történt meg. Ez a diff nem jelöl késznek 49.UX-et.
- Push, GitHub exact-SHA CI, Cloudflare Worker deploy, production health és asset-hash ellenőrzés ebben az állapotban nincs igazolva. Az Admin változások élesbe kiadottnak nem tekinthetők.

## Következő kapu

1. A célzott böngészős suite-okat Chromiumot indítani képes tiszta runneren futtatni, beleértve a Home menü/fókusz/tema, 320/390 px megjelenés és az Oldalak linkjelentés-működés tesztjét.
2. Ezután a változást a v2/foundation pontos fejére normál fast-forwarddal felvinni; runtime release előtt SELECT-only D1 preflight és Wrangler dry-run; majd exact-SHA CI, Cloudflare Worker-verzió/100% rollout, health és módosult Admin assetek hash-egyezése.
3. E bizonyíték és gate után folytatódik a videóhoz mért, modulonkénti Admin-paritás. A Visual Editor és publikus webhely scope-on kívül marad.

## 2026-12-11 follow-up — plan wording aligned to the sole reference

The canonical plan's opening Admin-design paragraph and the older decision note inside 49.UX.2 now both state the same order: the complete v3 video is the only visual direction; the HTML prototype is supplementary only when consistent with it. The previous HTML-first wording is explicitly historical. The 22 domains, 396 feature IDs, tenant boundaries, active `77.44.7.D` cursor, acceptance gates, and Visual Editor/public-site exclusions are unchanged. Plan consistency checks passed after this text-only correction.

A fresh Cloudflare deployments API GET at approximately 20:14 UTC still showed deployment `eeb71fda-5095-40bd-8cb4-fc5dbc652c7c` with Worker version `5e8621a2-f56b-4dbb-8d87-4ba473b6acea` at 100% traffic. This remains the pre-change baseline; the local Admin delta is not deployed. Local browser capability remains unavailable: this workspace reports 1,065 Chromium processes, and the previous Chromium launch failed with `SIGTRAP`/`crashpad ... Operation not permitted`. No browser result is claimed.

## 2026-12-11 continuation — Chromium blocker rechecked

A canonical Admin design note was deduplicated so its executive statement and detailed acceptance paragraph no longer repeat the same decision. A one-shot Chromium smoke using `--disable-crash-reporter`, `--disable-breakpad`, a dedicated `/tmp` profile and `about:blank` still terminated with `SIGTRAP`; its log reported `crashpad ... setsockopt: Operation not permitted`. Browser-based UI validation remains NOT RUN. The repo's v2/foundation ref remains `12c610ff304b0dc26d26711a9361f596f4811e68`; the active ruleset blocks all branch changes except fast-forward updates to that branch. The current Worker deployment remains version `5e8621a2-f56b-4dbb-8d87-4ba473b6acea` at 100%; this worktree delta is not deployed.

Git delivery recheck: GitHub's authenticated read-only API confirmed `v2/foundation` still at `12c610ff304b0dc26d26711a9361f596f4811e68` and the active branch ruleset still permits only fast-forward updates to that branch. Shell `git ls-remote` cannot reach GitHub because the configured proxy on port 8080 is unavailable. No push was made. The authenticated file-write fallback was not used because it cannot safely transport the complete oversized master-plan source from this workspace; no partial Contents API rewrite was attempted.

## 2026-12-11 browser and role-navigation follow-up

The system Chromium binary runs in the approved test environment. The earlier sandbox SIGTRAP was a runner restriction, not a remaining test blocker. Browser regressions exposed one genuine display defect: a broad Home hide rule included `.v3-tasks`, suppressing the actual draft-status summary. That selector was corrected; the compact task status is visible while cross-module shortcuts, task paths, catalog and duplicate home workspaces stay suppressed. The Pages menu route is now consistently available to the existing `admin`/`editor` route set and absent for `viewer`.

The Pages report browser fixture now visits the real route `/admin/pages` and returns an authenticated Editor with an ID, as required by the shared shell's server-identity check. The Home fixture now answers the actual metadata request `/api/admin/pages?meta=1`. The account-change test waits for the terminal fail-closed status rather than the transient disabled state at request start.

PASS on the final source inputs (individual focused runs):

- `tests/browser/admin-home-mobile-navigation.test.js` — 5/5, including 320/390 px layouts, keyboard/touch search and the compact status summary.
- `tests/browser/admin-shell.test.js` — 10/10, including the Pages menu role route and the no-duplicate-navigation boundary.
- `tests/browser/admin-shell-experience.test.js` — 3/3, including user/workspace preference ownership and account-change conflict handling.
- `tests/browser/web013-admin-link-report.test.js` — 1/1 at 360, 390, 430 and 1280 px.
- `npm run test:admin-home` — PASS (Home contract, preference migration contract and route).
- Shell and link-report contract tests, `npm run typecheck`, `npm run test:web013:migration-gate`, canonical plan/crosswalk/cursor checks, `tests/plan-contract.test.py` (17/17), and `git diff --check` — PASS.

`wrangler deploy --dry-run` passed before the final two-line navigation correction; it must be repeated on the exact commit before release. A production D1 read-only preflight used one `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name` query and listed the existing `sanci9517-db` schema; there were no production writes or migrations. The current delta remains local and undeployed at this note's edit time. The overall 49.UX / complete Admin audit and acceptance remain OPEN / NOT CERTIFIED; the full Editor, its manual/physical acceptance, and the public site were not touched.

## 2026-12-11 — exact-SHA kiadás és utólagos CI-eredmény

Az Admin v3 Home/navigáció/link-riport runtime-változás `5c069988733b080daec162db50c74a02784a72d8` commitként normál fast-forwarddal került a `v2/foundation` ágra (előző fej: `12c610ff304b0dc26d26711a9361f596f4811e68`). A Cloudflare exact-commit build sikeres volt; a deployment `43ae1ffc-8090-4800-bdb2-6cb94933ab13`, Worker version `9dc8a59a-92be-496b-bcfc-6898017afcc3` (#4712) 100% forgalommal fut. A Production Worker source smoke (`48872948042`, job `150294019728`) PASS: `/api/health` HTTP 200, és az exact source SHA-256 összehasonlítás minden érintett publikus asseten egyezett. A naplóban rögzített elvárt hash-ek: `public/admin-design-system.css` `59b9ac633e3a875c711f3969e9ad1adcb5e140f9d27b8b4859397cb9af6fc3ad`; `public/admin-shell.css` `b8f6da14261643a5f2578f356d87e7e903d77457613deff5c193f4952204a99d`; `public/admin-shell.js` `8a132d9477dc42f45bb34b708d69d6b1683702af15434890e7eac3f8dc1c1a36`. Smoke polli a rollout/cache átmenete alatt; a végső attempt mindhárom hashre PASS lett.

A test/evidence-only `e423a303f566c30dd277b8046387cbcc50b2df9b` push utáni Cloudflare Deployments GET (2026-12-11 21:05 UTC) ugyanazt a legfrissebb `43ae1ffc-8090-4800-bdb2-6cb94933ab13` deploymentet és a `9dc8a59a-92be-496b-bcfc-6898017afcc3` Worker-version 100%-os forgalmát mutatta; redundáns Worker-deploy nem történt. Az új test-only SHA-hoz GitHub push workflow lista üres.

Az exact-SHA GitHub futásokból a Canonical Plan Active Point Audit, Canonical Creator Platform Plan, F0 baseline checks, Production Worker source smoke és Twitch Integration Check PASS. Az Editor Core Test `48872947878` összességében FAIL, mert a `tests/browser/media-worker-storage.test.mjs` egy média-életciklus böngészőtesztje az archiválást a még nyitott „Média használati helyei” natív modal mögött próbálta kattintani. Ugyanebben a CI-futásban az Admin navigáció, mobil regresszió, Forms és publikus oldal suite-ok PASS; a bukás nem runtime vagy kiadási hiba.

A teszt-harness javítása a draft-archiválás tiltása és hivatkozás-ellenőrzése után explicit bezárja a natív használati-helyek modált, mielőtt a teszt másik Admin oldalon folytatódik. A runtime-kód változatlan; a teszt-harness javítása csak a `tests/browser/media-worker-storage.test.mjs` fájlt érinti. Ellenőrzések: `node --check tests/browser/media-worker-storage.test.mjs`, Admin shell contract 5/5, WEB-013 contract 13/13 és `git diff --check` PASS. A teljes Miniflare/Chromium teszt ebben a workspace-ben nem fejeződött be: a lokális futás több mint két percig nem adott kimenetet, ezért leállítottam; ezért e teszt javított változata még NOT RUN/PARTIAL, nem PASS. Nincs új Worker-deploy, production adatírás vagy R2-művelet ehhez a test-only utánkövetéshez. A v3-videó szerinti teljes Admin-paritás, a tenant-wide audit és a `77.44 / WEB-011 → 77.44.7.D` elfogadási kapu továbbra OPEN / NOT CERTIFIED.

## 2026-12-12 — videó szerinti egysoros mobil Admin-eszköztár (részleges)

A teljes v3-bemutató mobilnézetén (kb. 510 mp) a hamburger, az útvonal/breadcrumb és a globális műveletek egyetlen felső sorban maradnak. Ennek megfelelően a közös Admin shell 560 px alatt már nem tördel második sorba: a breadcrumb szükség esetén rövidül, a keresés és téma ikonként marad látható. A személyes Kezdő/Haladó/Pro sűrűségbeállítás a mobil eszköztárról az oldalsó navigáció „Saját megjelenés” lenyitható részébe került; a beállítás továbbra is szerveroldali, user/site-scoped preferencia. Minden Admin oldal közös shell cache-verziója frissült. Visual Editor, publikus webhely, domain/API és D1-adat nem változott.

Ellenőrzések: `node --check public/admin-shell.js`, a két érintett tesztfájl szintaxisellenőrzése és `node --test tests/admin-shell-contract.test.js` PASS; `git diff --check` PASS. A mobil böngészőteszt kódja 320 és 390 px-en is ellenőrzi a sortörésmentes eszköztárat és a vízszintes túlcsordulás hiányát, de helyben nem futott le: a `node --test tests/browser/admin-shell-experience.test.js`, a projekt subreaperes futtatója és az önálló `/usr/bin/chromium --headless ... about:blank` indítás is a konténer Chromium `crashpad ... setsockopt: Operation not permitted` hibájával állt le (exit 133). A browser acceptance ezért NOT RUN, nem PASS.

A `wrangler deploy --dry-run` PASS (Wrangler 4.130.0; 544 asset, 3116.13 KiB / gzip 666.35 KiB). Friss production D1 előellenőrzés kizárólag `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`: 115 táblasor, 670 sor olvasva, 0 sor írva. A Cloudflare GET még a módosítás előtti `d7bb8c7a-0383-4416-bfbf-b2118b332ae5` deploymentet és a `55b7a49e-3e2b-499e-9eca-eabd574b955d` Worker-verziót mutatta 100% forgalommal. A távoli `v2/foundation` pontos fej továbbra `ae841cda3259d5d4079697a0cc901bdbe54609a3`; e bejegyzés írásakor push és release még nem történt.

Ez a shell-mobilnézet egy ellenőrzött részfeladata, nem a teljes videó szerinti Admin-paritás. A videóban látható értesítési/súgó/fiók funkciókhoz a kanonikus tervben külön ADM/NTF ownership és teljes funkcionális kapuk tartoznak; nem kerültek be működés nélküli ikonként. A teljes 49.UX Admin-audit és elfogadás OPEN / NOT CERTIFIED. A Visual Editor és a publikus webhely scope-on kívül maradt.

## 2026-12-12 — mobil fejléc CI-hibajavítás (v18, kiadás előtt)

A v17 pontos forrású CI valódi mobil regressziókat talált: az Admin shell élmény böngészőtesztje a nyitva hagyott mobil navigációs fiók miatt nem érte el a globális témaváltót (a backdrop fogta a kattintást), az Admin navigációs teszt pedig 320 px-en vízszintes túlcsordulást jelzett. A globális felső sávban ezért csak a navigáció, breadcrumb, keresés, téma és globális műveletek maradnak; az `#save`, `#publish` és `data-admin-page-action` vezérlők az eredeti DOM-csomópontjaikkal, tehát a meglévő eseménykezelőkkel együtt, a saját oldal `main` elemének tördelhető műveleti sorába kerülnek. A böngészőteszt a nézetsűrűség beállítása után bezárja a mobil menüt, majd a témaváltást külön ellenőrzi. Az érintett oldalak shell cache-verziója v18.

A v17 exact-SHA futásban az F0 baseline, Twitch Integration és Production Worker source smoke PASS; az Editor Core Test a mobil navigáció/viewport regressziónál FAIL, a Canonical Creator Platform Plan a v17 HTML-ek elavult forráslenyomatai miatt FAIL lett. A `docs/evidence/feature-traceability.json` a v18 HTML-hashekkel újragenerálódott, és a crosswalk ellenőrzése PASS. Ez a commit a két hiba forrásjavítása; az új exact-SHA CI még nem futott.

v18 előpush kapuk PASS: `node --check public/admin-shell.js`; az `admin-shell-contract` teszt; `python3 scripts/build-feature-traceability.py --check` (396 mapping); `python3 tests/plan-contract.test.py` (17/17); `python3 scripts/check-canonical-plan.py`; `python3 scripts/audit-active-plan-point.py`; `npm run test:web013:migration-gate`; `npm run typecheck`; `git diff --check`; `npx wrangler deploy --dry-run` (Wrangler 4.130.0, 544 asset, 3116.13 KiB / gzip 666.35 KiB). A két Chromium böngészőteszt ebben a workspace-ben nem futott le: a `/usr/bin/chromium` korábban `SIGTRAP`/`crashpad ... setsockopt: Operation not permitted` hibával állt le; a Playwright alfolyamat is csak általános launch hibát adott. A browser pass ezért az exact-SHA GitHub CI-re vár, nem jelölöm PASS-nak.

Közvetlenül push előtt ellenőrizve a `v2/foundation` fej `700cd08e42f28bfb01d780a2c282eeb2087081f3`. A production `sanci9517-db` előellenőrzése csak `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name` lekérdezést futtatott: 115 tábla, 670 sor olvasva, 0 sor írva. A Cloudflare GET szerint a jelenlegi v17 deployment `4bd93059-dcd4-460e-b46a-d4e9a9c31a15`, Worker-verzió `c5b60c12-e4a9-450a-b3f6-e1765861c329`, 100% forgalom. v18 még nem került ágra vagy productionre; push, exact-SHA smoke és rollout-igazolás függőben van. A teljes Admin-videó paritás és a 49.UX elfogadás továbbra OPEN / NOT CERTIFIED; a Visual Editor és a publikus webhely nem változott.

## 2026-12-12 — crosswalk feltöltés javítása

A v18-as exact-SHA Canonical Active Point Audit a `docs/evidence/feature-traceability.json` UTF-8 dekódolásánál a 393216. bájtnál hibát jelzett. A lokális, ellenőrzött fájl 1,014,221 bájt; a GitHub API-s fájlátadás ennél nagyobb blobnál csonkolt adatot hozott létre. A forráskód és a Worker kiadása nem érintett; a javítás kizárólag a teljes, lokálisan validált crosswalkot és ezt a bizonyítékot adja hozzá docs-only utánkövetésként, `[skip ci]` jelöléssel, új Worker-deploy nélkül. Lokális újraellenőrzés: crosswalk 396/396, tervteszt 17/17, aktív kurzor `77.44.7.D`; a GitHub korábbi hibáját ez a dokumentációs adatjavítás nem minősíti sikeres CI-nek.

## 2026-12-12 — v18 pontos forrású kiadás és CI-utókövetés

A mobil shell runtime `05a51cb4a191b1a2f1886e00329d7d8e75a6be52` commitként fast-forwarddal felkerült a `v2/foundation` ágra, és a Cloudflare automatikus buildje `13e583f9-45ad-4b6a-87fb-14d44c67e7b2` deploymentet hozott létre. A `d8e0d36f-aed0-44d2-b1f6-8d69a0ed9a3b` Worker-verzió 100% forgalmat kapott. A Production Worker source smoke run `48960041666`, job `150586883970` PASS: `/api/health` HTTP 200 és az exact v18 source SHA-k egyeznek. A cache átmenete alatt az első négy smoke-kísérlet még a régi shell asseteket látta, az ötödik próbálkozás PASS lett; végső hash: `public/admin-shell.css` `d67856a5c65d9cb28eeede68ad40fb5c827fb655b0224c0190779827db9437c0`, `public/admin-shell.js` `cd919591d22768e72ebe8063e96a54a50b3f5d0bc21c35a479beabc4b76d4582`.

Az exact-SHA Editor Core Test `48960041691` unit/typecheck részei PASS, de a mobil Admin regressziós csomag 12/13 teszttel FAIL: az új élménysuite a menü megnyitása után a globális fejléc hamburgerét próbálta kattintani, miközben a modal-szerű navigáció szándékosan `inert`-té teszi a fejlécet; a helyes bezárási művelet a `Escape` vagy a backdrop. A shell saját mobil művelet-tesztje és a többi Admin böngészőteszt PASS. A teszt lezárását Escape billentyűre javítottam, de a Chromium itt nem indítható és e tesztmódosításra nincs új böngészőeredmény; ezt NOT RUN-nak kell tekinteni. A v18 Canonical Plan Active Point Audit hibájának oka az API-átadás során csonkolt crosswalk volt, nem a kanonikus terv vagy a runtime. A teljes crosswalk `d76f1787076508a001924a9df73ba485310ae43b` Git-blob SHA-val igazolt helyreállítása és a bizonyíték `[skip ci]` docs-only commitban kerül az ágra; új Worker-deployt nem igényel.

## 2026-12-12 — tervezett menücsoportok láthatósága (helyi, nem kiadott)

A tulajdonos új döntése szerint a videón megjelenő, még nem elkészült funkciók láthatók lehetnek, de nem kattinthatók. A közös Admin aloldali navigációban az Üzlet, Analitika, Automatizálás és Beállítások szöveges „Fejlesztés alatt” állapotként szerepel, link és gomb nélkül; a meglévő viewer/editor szerepszűrést megőrzi. Ez csak a négy csoportot érinti, a teljes prototípus összes alfunkcióját és a kezdőlap külön navigációját még nem fedi le. Shell cache v19. `node --check public/admin-shell.js`, `node --test tests/admin-shell-contract.test.js`, crosswalk generálás és `git diff --check` PASS. A `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test tests/browser/admin-shell.test.js` nem jutott el a böngészőtesztekhez ebben a környezetben; CI és vizuális elfogadás NOT RUN. E munkablokk nem került ágra és nem éles; a távoli v18 kiadását nem érinti.

## 2026-12-12 — videó szerinti menücsoportok és Médiatár (részleges, kiadás előtt)

A v3 videó 50–400. másodpercén látható lenyitható oldalsávhoz igazodva a kezdőlap kilenc modulcsoportot kapott. A már működő útvonalak és a Közösség/YouTube szerveroldali jogosultsági megjelenítése megmarad; a hiányzó részek admin számára „Fejlesztés alatt” szöveggel, művelet nélkül láthatók. A közös aloldali navigációban az Üzlet, Analitika, Működtetés és Beállítások tervezett elemei külön sorok; az admin/editor/viewer útvonalak változatlanok. A Médiatár négy működő munkanézete a korábbi nagy kártyák helyett kompakt, vízszintesen görgethető fülsávot kapott. Nincs felvett mintaadat vagy új API.

A böngésző a sandboxon kívüli tesztkörnyezetben már elindult. `tests/browser/admin-shell.test.js` 10/10, `tests/browser/admin-shell-experience.test.js` 3/3, `tests/browser/admin-home-mobile-navigation.test.js` 5/5 és `tests/browser/admin-media-workspace.test.js` 1/1 PASS; az utóbbi 320, 390, 768, 1366 és 1920 px, billentyűzet, history és reduced motion ellenőrzéseket tartalmaz. A 320 px-es Médiatár túlcsordulás oka az abszolút pozíciójú akadálymentes leírás volt; a fül pozicionálásával javítva. Shell és Home contract 5/5 illetve 20/20 PASS; typecheck, migrációs biztonsági kapu, 396-os crosswalk, tervteszt 17/17 és `git diff --check` PASS. Két valódi felhasználós éles adatelfogadás és a videó összes oldalának összevetése továbbra NOT RUN; 49.UX OPEN / NOT CERTIFIED. A kiadás és annak ellenőrzése a bejegyzés írásakor még függőben van.

Az ellenőrzött runtime `756bc32a7da423eb28da1948ed2e0a480f0d497c` commit a `v2/foundation` ágra került. Az automatikus Cloudflare deployment `d9196261-e8d9-42b5-b80f-57964c4e640c`; Worker-verzió `d3439d65-b066-4110-beb0-8299ee36c0ac`, 100% forgalom. A Production Worker source smoke `48962277195` PASS: `/api/health` HTTP 200, a vizsgált publikus források SHA-256 egyeznek, köztük `admin-shell.css` `5f05a314dc02ae9b26c6eda000afa504eb4807c53b9e934ab09ca1e151a065d9`, `admin-shell.js` `938de95bd2a8388e04d87375278953d3ac5f946b531bba3e3a33f7e990b23fc5`. A bejelentkezést igénylő Home és Médiatár HTML éles byte-hash-e e smoke alapján külön nem igazolt. Canonical Plan, Active Point és F0 CI PASS, az Editor Core és Twitch Integration futás a bejegyzéskor még folyamatban. Production D1 preflight: kizárólag sémalistázó SELECT, 115 tábla, 670 olvasott, 0 írott sor; Wrangler dry-run PASS; nincs D1-migráció vagy R2-művelet.

## 2026-12-12 — Adásrend, Chatbot és bővített aloldali menü (részleges)

Az Adásrend Hét/Lista nézetváltója azonos hetet és adatokat jelenít meg, írás nélkül; a Chatbot Parancsok címe és a meglévő Új parancs gomb közös, reszponzív fejlécbe került. Az aloldali Weboldal, Tartalom és Adás és csatornák csoportban a referenciából ismert, még hiányzó nézetek nem kattintható „Fejlesztés alatt” sorok. A működő útvonalak és a szerepkörszűrés változatlan. A shell asset verziója v20.

Emelt jogosultságú helyi Chromium: `tests/browser/admin-shell.test.js` 10/10; `tests/browser/admin-v3-schedule-layout.test.js` 1/1 (320/390 px és desktop, írás nélküli nézetváltás, szerkesztési folyamat); `tests/browser/admin-chatbot.test.js` célzott draft/szimuláció teszt 1/1; `tests/browser/chatbot-studio-command-library.test.mjs` 3/3 PASS. Shell contract 5/5, typecheck, migrációs kapu, tervszerződés 17/17 és 396 source mapping PASS. A production D1 preflight sémalistázó SELECT volt, 115 táblasor, 670 olvasott és 0 írott sor; Wrangler dry-run PASS. A teljes videó szerinti minden oldalas összevetés és a két valós felhasználós elfogadás NOT RUN; 49.UX továbbra OPEN.

Az előző runtime `756bc32a` teljes Editor Core CI-je utólag FAIL lett: a `tests/browser/media-worker-storage.test.mjs:293` a korábbi verzió használati linkjének megjelenésére várva időtúllépett. Az Admin böngészős suite és a Forms kapuk ugyanebben a CI-ben PASS. A hiba oka még nincs bizonyítva; a korábbi CI nem tekinthető teljesen sikeresnek, az Editor layout és a további lépések emiatt kimaradtak. A Twitch Integration CI PASS. E bejegyzés írásakor az új blokk push/Worker eredménye függőben van.

A `90c3c1d8ab029c9e14129a71506388ebf0ab2843` runtime a `v2/foundation` ágra került; Cloudflare deployment `a895b83d-21b0-40ce-9a6e-73ee4b7e4515`, Worker version `850393a3-98b6-46a4-8f3f-21b443e0d678`, 100% forgalom. Production Worker source smoke `48974556184` PASS: `/api/health` HTTP 200, és az ellenőrzött publikus fájlok hash-e egyezik az exact commit tartalmával, beleértve a `public/admin-chatbot.css`, `public/admin-chatbot.js`, `public/admin-shell.js`, `public/assets/admin-schedule.js` fájlokat. A bejelentkezést igénylő HTML-eket ez a smoke nem hasonlítja össze. A Canonical Plan, Active Point és F0 CI PASS, a Twitch Integration és az Editor Core a feljegyzéskor még fut; a teljes elfogadás ezért nem igazolt. A két tenant különállása és a videó összes oldalának összevetése továbbra nyitott.

## 2026-12-12 — Média-hivatkozás és űrlap mobil eszköztár (részleges)

A `90c3c1d8` Editor Core CI végül ugyanazon a média Worker-életciklus teszten FAIL: a történeti referencia Editor-linkjére várt. A hibát izolált D1/R2 és valós Worker/Chromium futtatással reprodukáltuk. A közös shell tartalomszűrője eltávolította a `/admin/editor?pageId=…` linket a Médiatár használati dialógusából; a szűk javítás kizárólag `/admin/media` útvonalon, az adott `dialog.v3-media-usage-dialog` belsejében, azonos eredetű és pontos `/admin/editor` útvonalú linket hagy meg. Más modulra vezető és idegen eredetű link a dialógusból eltűnik; más kontextus Editor-linkje nem kivétel. A jogosultság szerveroldalon változatlan. A fókuszált shell Chromium-regresszió 2/2 PASS, a teljes izolált életciklus újrafuttatása folyamatban a bejegyzéskor.

Az Űrlapok beérkező oldalán 760 px alatt az űrlap és állapot szűrők két hasábban, a kereső alattuk, a műveletek egymás mellett jelennek meg. A meglévő DOM-sorrend, mentett nézet, tenant-határ és szerveres lekérések változatlanok. `tests/browser/admin-forms-inbox.test.js` Chromium PASS 1/1, 320/390 px, szűrés, lapozás, export és billentyűzet ellenőrzéssel. Shell contract 5/5, 396-os crosswalk, tervteszt 17/17, migrációs biztonsági kapu, typecheck, `git diff --check` és Wrangler dry-run PASS. A friss production D1 SELECT 115 táblát, 670 olvasott és 0 írott sort jelzett. A munkablokk push, új Worker-verzió és exact-SHA CI eredménye a feljegyzéskor függőben.

Utókövetés: a javított teljes izolált Worker/D1/R2 életciklus teszt 240 másodpercnél időtúllépett, így eredménye NOT COMPLETE; a fókuszált shell Chromium regresszió 2/2 és a tényleges `/admin/media` útvonalat használó Médiatár-suite 3/3 PASS. A kiadási ág változatlanul `05cbf84dabe3e739990797afa4f6fdbf450f1453`: a nagyméretű crosswalk GitHub blob feltöltését két próbálkozásnál a connector futtatókörnyezete megszakította, és a hagyományos Git kapcsolat sem éri el a GitHubot (proxy port 8080 nem elérhető; közvetlen 443 kapcsolat is sikertelen). Az új v21 kód, tesztek és bizonyíték a munkafában maradnak, nem kiadottak; nem állítunk új CI vagy production eredményt. Következő lépés: teljes veszteségmentes crosswalk blob feltöltése helyi Git-hash egyezéssel, ágvég ellenőrzése és fast-forward, majd automatikus Worker és exact-SHA CI igazolása.

Folytatás: a javítás célzott böngészős ellenőrzése ismét 2/2 PASS; a tényleges `/admin/media` útvonalon futó Médiatár-suite ismét 3/3 PASS. A 396-os crosswalk és shell contract 5/5 helyben PASS. A távoli branch és Worker előző állapota változatlan; az izolált teljes Worker-életciklushoz továbbra nincs sikeres eredmény. A v21 forrás élesítése továbbra függ a teljes crosswalk veszteségmentes átvitelétől és a kiadási kapuktól.

### 49.UX.5 — Mobil szűrők és OAuth-beállítások, igazolt kiadás

A v2/foundation 3690a03e állapotára illesztett cb493e8e kiadással az Űrlapok kompakt szűrősora és az Integrációk lenyitható üzemeltetési részletei élesek. Chromium, izolált adatokkal: beérkező űrlaplista 1/1, integrációs csomag 3/3 PASS. Tervteszt 17/17, crosswalk 396/396, typecheck, migrációs kapu és Wrangler dry-run PASS. A production D1 sémalistázó SELECT 670 sort olvasott, 0 sort írt. Worker 2ba5f5ec-91d0-4b6a-9d56-8fe8ae149b77 kapta a forgalom 100%-át. Az exact-SHA production source smoke 49013355450 PASS, az /api/health HTTP 200, az admin-integrations.css éles SHA-256 értéke egyezik a forrással (8ea99b483306c879d37606142c44a28a1b6c5e533923dc1aa54bb111b7fc7071). A két bejelentkezett felhasználós éles elfogadás nyitott.

### 49.UX.5 – Időzítőlista és a piszkozat állapota

A c0451f7e runtime az /admin/chatbot#bot-timers munkanézetben a lista elé helyezi a piszkozat összes és engedélyezett időzítőjének számát. A próbához és a sablonokhoz kapcsolódó segédeszközök a lista után következnek. Az előző cb493e8e Editor Core futása a korábbi OAuth CSS-verzióra rögzített teszten állt meg; az elvárás most a kiadott kulcsot ellenőrzi. Az integrációs szerződés 4/4, a Chromium időzítőkönyvtár és heti próba 5/5, a tervteszt 17/17, a mérvadó forrásleképezés 396/396. A produkciós SELECT 670 olvasott és 0 írt sort jelentett. Wrangler dry-run sikeres. Worker 45baad45-e014-4fc5-b083-d7e25b02a0e9, 100% forgalom. GitHub production source smoke 49013862722 PASS; /api/health HTTP 200, admin-chatbot.js SHA-256 cedf8cd63bc80505f625674b9c2e03e6af614825d742ef2299a910dbfa3cf09a. A hitelesített kétfelhasználós kézi elfogadás nyitott.
