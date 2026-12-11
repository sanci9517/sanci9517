# Admin párbeszédablakok és mobil billentyűzet — 2026-12-11

## Hatókör és státusz

Ez a részkiadás az Admin-only natív `<dialog>` elemeket teszi követhetővé a mobil vizuális viewporthoz, amikor a képernyő-billentyűzet megnyílik. A javítás a jóváhagyott v3 munkanézet és a 49.UX.5 feladatspecifikus interakciós elveihez igazodik; a cél a mezők és elsődleges művelet elérhetősége keskeny képernyőn is. A közös Admin shell tölti be a viewport-segédet, a megnyitott dialógus belsőleg görgethető marad, és a fókuszban lévő mezőt a látható területre görgeti.

Az érintett routed Admin oldalak: `admin-chatbot.html`, `admin-community.html`, `admin-design.html`, `admin-forms.html`, `admin-integrations.html`, `admin-media.html`, `admin-pages.html`, `admin-schedule.html`, `admin-tenant-chatbot.html`, `admin-tenant-home.html`, `admin-tenant-twitch.html` és `admin-youtube-studio.html`. A közös Admin Home navigációja továbbra is a saját meglévő shelljét használja. A `public/editor-v2/**`, a teljes Visual Editor és a publikus webhely nem módosult.

**49.UX státusz: OPEN / PARTIAL / NOT CERTIFIED.** Ez a javítás nem zárja le a teljes Admin redesign-t, az összes útvonal funkcionális auditját, a két független tenant élő elfogadását vagy a fizikai 320/390 px eszköztesztet.

## Megvalósítás

- Új `public/assets/admin-dialog-viewport.js`: figyeli a `visualViewport` méretét és eltolását, frissíti a dialog CSS-változóit, és a fókuszált vezérlőt a billentyűzet feletti látható tartományba görgeti.
- `public/admin-shell.js`: egyszer, a meglévő shell-ág előtt tölti be a segédet a routed Admin oldalakon; a Visual Editor útvonal korai kizárása a betöltés előtt marad.
- `public/admin-shell.css`: a megnyitott Admin dialógus felső/alsó korlátját, belső görgetését és maximális magasságát a vizuális viewportból számolja.
- A 12 routed Admin HTML shell cache-kulcsa frissült; `tests/admin-shell-contract.test.js` ellenőrzi a lefedett útvonalakat és az Editor kizárását.
- `tests/browser/admin-dialog-viewport.test.mjs`: 320 px, 390 px és 1366 px szélességen vizsgálja a billentyűzet feletti láthatóságot, a hosszú ablak belső görgetését, a vízszintes túlcsordulás hiányát, az Escape/Mégse bezárást, a fókusz visszaállítását, az írásmentességet és az Editor kihagyását.

## Helyi ellenőrzések

- PASS — `npm run test:admin-shell` (`CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`): 5 contract és 10 Chromium próba.
- PASS — `npm run test:admin-home`: 2 contract/migráció és 1 preferences route próba.
- PASS — `npm run test:admin-access`.
- PASS — `npm run typecheck`.
- PASS — `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test tests/browser/admin-dialog-viewport.test.mjs`.
- PASS — `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/chatbot-studio-new-command-dialog.test.mjs`: meglévő létrehozási folyamat és mobil nézet.
- PASS — `node --test tests/browser/admin-v3-brand-styles.test.mjs tests/browser/admin-v3-catalogs.test.mjs tests/browser/admin-v3-provider-workspaces.test.mjs`: 7 próba, helyi fixtures, külső írás nélkül.
- PASS — korábbi, azonos forrásfán futott Admin modul Chromium regressziók: shell, shell-experience, home navigation, chatbot, community, forms inbox, integrations, media organization/workspace és schedule layout; izolált fixtures.
- PASS — `git diff --check`, `python3 scripts/plan_contract.py`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check` és `npm run test:web013:migration-gate`.
- PASS — `npx wrangler deploy --dry-run --outdir /tmp/sanci-admin-runtime-dryrun`: `--dry-run: exiting now`, élesítés nélkül. Wrangler egy nem blokkoló logfájl-`EROFS` figyelmeztetést adott a read-only `/home/agent` útvonalon.
- PASS — friss, csak olvasó production D1 előellenőrzés: `SELECT name FROM d1_migrations ORDER BY name`; 77 sor olvasva, 0 sor írva. D1 migráció/írás, R2 művelet, provider írás és éles tesztadat nem történt.

Első `npm run test:admin-shell` próbálkozáskor környezeti Chromium útvonal nem volt átadva; az újrafuttatás a fenti beállítással PASS lett. A chatbot browser teszt első, loader nélküli futtatása TS importfeloldási hibával állt meg; a repository loaderével újrafuttatva PASS lett. Ezek nem termékkód-hibák. A teljes Admin kézi, bejelentkezett útvonal- és tenant-mátrix, valamint a valódi Android/iOS billentyűzet-ellenőrzés **nem futott le**.

## Kiadás és remote CI

Kód commit: **függőben**. A `v2/foundation` push, a Cloudflare Worker verzió/forgalom, az exact-SHA GitHub CI, a production health és a deployolt publikus assetek SHA-256 összevetése csak a commit után igazolható; ezt a szakaszt a `[skip ci]` utókövetési evidence frissíti. Nem állítunk még éles kiadást vagy CI-pass eredményt.

Nincs új szolgáltatás, előfizetés, új költség vagy automatikus migration.
