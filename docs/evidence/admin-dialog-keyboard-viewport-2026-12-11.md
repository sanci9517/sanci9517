# Admin párbeszédablakok és mobil billentyűzet — 2026-12-11

## Hatókör és státusz

Ez a részkiadás az Admin-only natív `<dialog>` elemeket teszi követhetővé a mobil vizuális viewporthoz, amikor a képernyő-billentyűzet megnyílik. A javítás a jóváhagyott v3 munkanézet és a 49.UX.5 feladatspecifikus interakciós elveihez igazodik; a cél a mezők és elsődleges művelet elérhetősége keskeny képernyőn is. A közös Admin shell tölti be a viewport-segédet, a megnyitott dialógus belsőleg görgethető marad, és a fókuszban lévő mezőt a látható területre görgeti.

Az érintett routed Admin oldalak: `admin-chatbot.html`, `admin-community.html`, `admin-design.html`, `admin-forms.html`, `admin-integrations.html`, `admin-media.html`, `admin-pages.html`, `admin-schedule.html`, `admin-tenant-chatbot.html`, `admin-tenant-home.html`, `admin-tenant-twitch.html` és `admin-youtube-studio.html`. A közös Admin Home navigációja továbbra is a saját meglévő shelljét használja. A `public/editor-v2/**`, a teljes Visual Editor és a publikus webhely nem módosult.

**49.UX státusz: OPEN / PARTIAL / NOT CERTIFIED.** Ez a javítás nem zárja le a teljes Admin redesign-t, az összes útvonal funkcionális auditját, a két független tenant élő elfogadását vagy a fizikai 320/390 px eszköztesztet.

## Megvalósítás

- Új `public/assets/admin-dialog-viewport.js`: figyeli a `visualViewport` méretét és eltolását, frissíti a dialog CSS-változóit, és a fókuszált vezérlőt a billentyűzet feletti látható tartományba görgeti.
- `public/admin-shell.js`: egyszer, a meglévő shell-ág előtt tölti be a segédet a routed Admin oldalakon; a Visual Editor útvonal korai kizárása a betöltés előtt marad.
- `public/admin-shell.css`: a megnyitott Admin dialógust a vizuális viewport közepére igazítja, a saját maximális magasságát és belső görgetését megtartva. Ez a pozícionálás nem feszíti ki a képernyő teljes magasságára az oldalanként eltérő méretű natív ablakokat.
- A 12 routed Admin HTML shell cache-kulcsa frissült; `tests/admin-shell-contract.test.js` ellenőrzi a lefedett útvonalakat és az Editor kizárását.
- `tests/browser/admin-dialog-viewport.test.mjs`: 320 px, 390 px és 1366 px szélességen vizsgálja a billentyűzet feletti láthatóságot, a hosszú ablak belső görgetését, a vízszintes túlcsordulás hiányát, a speciális médiahasználati ablak saját méretének megőrzését, az Escape/Mégse bezárást, a fókusz visszaállítását, az írásmentességet és az Editor kihagyását.

## Helyi ellenőrzések

- PASS — korábbi v15-ös forrásfán `npm run test:admin-shell` (`CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`): 5 contract és 10 Chromium próba.
- RERUN BLOCKED — ebben a folytatott Cloud környezetben a `npm run test:admin-shell` és a célzott Chromium teszt indításakor a `/usr/bin/chromium` `SIGTRAP` hibával leállt (`setsockopt: Operation not permitted` a crashpad socketnél), még mielőtt böngésző-állítás futott volna. A közvetlen újrafuttatás nem PASS és nem termékkód-hibának minősített eredmény; a korábbi, azonos v15 forrásfán rögzített sikeres böngészőfutás külön megmarad.
- PASS — a mostani folytatásban külön `tests/admin-shell-contract.test.js`, typecheck, canonical-plan, active-point és traceability ellenőrzés sikerült.
- PASS — `npm run test:admin-home`: 2 contract/migráció és 1 preferences route próba.
- PASS — `npm run test:admin-access`.
- PASS — `npm run typecheck`.
- PASS — `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test tests/browser/admin-dialog-viewport.test.mjs`.
- PASS — `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/chatbot-studio-new-command-dialog.test.mjs`: meglévő létrehozási folyamat és mobil nézet.
- PASS — `node --test tests/browser/admin-v3-brand-styles.test.mjs tests/browser/admin-v3-catalogs.test.mjs tests/browser/admin-v3-provider-workspaces.test.mjs`: 7 próba, helyi fixtures, külső írás nélkül.
- PASS — korábbi, azonos forrásfán futott Admin modul Chromium regressziók: shell, shell-experience, home navigation, chatbot, community, forms inbox, integrations, media organization/workspace és schedule layout; izolált fixtures.
- PASS — a legutóbbi CSS-javítás után `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 ...` (Admin community, Forms inbox, Media organization és Media workspace). A futtató a közös V3 katalogizáló/provider workspace browser fájlokat is lefuttatta az érintett csoportokban. A célzott viewport-próbák minden érintett csoportban átmentek.
- NOT PASS — `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:media:storage`: az izolált Worker–D1–R2 teszt a 282. sornál nyitva hagyott „Média használati helyek” modális ablak mögött próbál archíválás gombot kattintani. A natív modal helyesen blokkolja az alatta lévő oldalt. Ugyanez a teszteset bukott az exact-SHA Editor Core CI-ben; a tesztforrást és a Visual Editort ebben a slice-ban érintetlenül hagytuk. A teljes lifecycle teszt ezért nem minősül PASS-nak.
- PASS — `git diff --check`, `python3 scripts/plan_contract.py`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check` és `npm run test:web013:migration-gate`.
- PASS — `npx wrangler deploy --dry-run --outdir /tmp/sanci-admin-runtime-dryrun`: `--dry-run: exiting now`, élesítés nélkül. Wrangler egy nem blokkoló logfájl-`EROFS` figyelmeztetést adott a read-only `/home/agent` útvonalon.
- PASS — friss, csak olvasó production D1 előellenőrzés: `SELECT name FROM d1_migrations ORDER BY name`; 77 sor olvasva, 0 sor írva. D1 migráció/írás, R2 művelet, provider írás és éles tesztadat nem történt.

Első `npm run test:admin-shell` próbálkozáskor környezeti Chromium útvonal nem volt átadva; az újrafuttatás a fenti beállítással PASS lett. A chatbot browser teszt első, loader nélküli futtatása TS importfeloldási hibával állt meg; a repository loaderével újrafuttatva PASS lett. Ezek nem termékkód-hibák. A teljes Admin kézi, bejelentkezett útvonal- és tenant-mátrix, valamint a valódi Android/iOS billentyűzet-ellenőrzés **nem futott le**.

## Kiadás és remote CI

Runtime kód commit: [`6ce80d9c0148b234954e013232141c11981af28d`](https://github.com/sanci9517/sanci9517/commit/6ce80d9c0148b234954e013232141c11981af28d), a `v2/foundation` ágon. A kiadás Cloudflare automatikus Worker builddel megjelent: deployment `105d76ca-3b7f-4cfe-a3bd-5ea280a054ca`, verzió `71d27fcd-8319-4e55-9022-70bdb801f1a2`, 100% forgalom, 2026-12-11 18:14:31 UTC.

A GitHub fallback commit építése közben a nagy, generált `feature-traceability.json` blob átadása az eszköz kimeneti korlátja miatt csonkult; a runtime commit pontos SHA-ján a canonical plan és active-point workflow emiatt UTF-8/JSON olvasási hibával megbukott. A teljes, helyi fájl hashével egyező blobot a [`8bb24977ca8811854b1fcfd7c1d7c77a5c9727ff`](https://github.com/sanci9517/sanci9517/commit/8bb24977ca8811854b1fcfd7c1d7c77a5c9727ff) `[skip ci]` dokumentációs fast-forward commit helyreállította; a canonical plan, cursor, 396 elemű crosswalk és aktív tervpont ellenőrzését a javított checkouton újra lefuttattuk és PASS lett. A javítás nem tartalmaz runtime forrást, ezért nem kért redundáns Worker deployt. A hibás exact-SHA workflow státusz nem lett PASS-nak átírva.

A `6ce80d9` exact-SHA runtime commit GitHub Actions eredményei: F0 baseline — PASS; Twitch Integration Check — PASS; Editor Core — FAIL a külön izolált Worker media-upload teszt fent leírt, nyitott modális ablak mögötti kattintásánál (az addigi typecheck, Editor core, Admin navigáció, forms, offline D1, private R2 és showcase lépések PASS-ok); Canonical Plan és Canonical Active Point Audit — FAIL a csonkult fallback crosswalk miatt. A teljes crosswalk helyreállítása után a helyi canonical/active-point/crosswalk ellenőrzések újra PASS-ok. A `6ce80d9` Production Worker source smoke a follow-up push közben **cancelled** lett, ezért nem számít PASS-nak. Helyi `curl` ellenőrzés nem sikerült, mert a shell proxy nem volt elérhető; a régi `/tmp` válasz nem érvényes bizonyíték. Ezért a `6ce80d9` production source hash-ellenőrzése **UNVERIFIED**.

A második Admin-only runtime változás a shell CSS-t és a 12 routed Admin shell cache-key-t igazítja a javított, természetes méretet megtartó pozícionáláshoz. A folytatásban a D1-preflight újra lefutott közvetlenül a kiadás előtt: 77 sor olvasva, 0 írás. A `npx wrangler deploy --dry-run --outdir /tmp/sanci-admin-runtime-dryrun-v15-final` exit 0-val, `--dry-run: exiting now` eredménnyel végzett. A runtime változás GitHub- és Worker-kiadása, valamint az exact-SHA production source smoke eredménye a v15 commit után kerül ide egy `[skip ci]` dokumentációs utókövetésben. A teljes GitHub CI **nem PASS**.

Nincs új szolgáltatás, előfizetés, új költség vagy automatikus migration.
