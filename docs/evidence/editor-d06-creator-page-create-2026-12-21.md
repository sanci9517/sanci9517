# 77.44.7.D / WEB-011 — második Creator Editor-oldallétrehozás

**Részpont:** EDT-041, két tenanton közös Editor-folyamat. Ez a részkiadás nem zárja le az EDT-041 teljes elfogadását, a D-06-ot vagy a teljes Visual Editort.

## Változás

- Az új oldal párbeszédablakának beküldése az aktuális Inspector aktív mezőjét és hibás mezőállapotát ellenőrzi még a szerveroldali létrehozás előtt.
- A szerver által igazolt piszkozat után a felület megvárja az oldallistát, és csak akkor jelzi az új oldal megnyitását, ha az Editor valóban átváltott rá. Sikertelen betöltésnél a már létrejött piszkozatot nem hozza létre újra; az oldallistát frissíti és egyértelmű állapotot mutat.
- A valós Worker útvonalat használó Chromium-integráció a második tenant `bravo` fiókjával létrehoz egy új oldalt az Editor UI-ból, ellenőrzi a kapott `pageId` URL-t, a D1 `site_id` tulajdonost és azt, hogy külön publikálás nélkül a publikus slug 404 marad. A teszt lokális Miniflare D1-t használ; production D1/R2 nem módosult.

## Ellenőrzések

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — **1/1 PASS** (két Creator, izolált D1 + Chromium, 198.9 s).
- `node --test tests/browser/editor-template-start.test.js` — **1/1 PASS** (új piszkozat készítése, tulajdonoshoz kötött sablon, külön publikálás).
- `npm run test:editor` — **759/759 PASS**, beleértve az Editor route/template- és preferencia-teszteket.
- `npm run typecheck` — **PASS**.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, a 396 stabil feature-ID változatlan; az EDT-041 forrásujjlenyomat frissült.
- Production D1 D1 Studio előellenőrzés: 80 migrációs sor, legutóbbi `0078_media_asset_caption.sql`; oldalszámok: SANCI 27/19 publikált, Tina 10/9 publikált; 1 verified domain. Minden query SELECT-only, minden eredménynél `rowsWritten=0`.
- `npx wrangler deploy --dry-run` — **PASS**, Wrangler 4.130.0, 560 asset; deploy nem futott a dry-run lépésben.
- Production `/api/health` a kiadás előtt — **HTTP 200**.

## Kiadási állapot

- Runtime/test/evidence commit: `86b3e1554dc312b06896479f29f373d6c7b1c12d`, normál fast-forward push a `v2/foundation` ágra. A terv méretkorlátját javító dokumentációs commit: `1b495a861a7652cc394b4c0f6bf323a49ff79680`; a kanonikus terv 51 980 bájt, a tervellenőrzés alatt marad.
- Runtime exact-SHA GitHub Actions: [Editor Core](https://github.com/sanci9517/sanci9517/actions/runs/50734326624), [Twitch Integration](https://github.com/sanci9517/sanci9517/actions/runs/50734326510), [F0 baseline](https://github.com/sanci9517/sanci9517/actions/runs/50734326468), [aktívpont-audit](https://github.com/sanci9517/sanci9517/actions/runs/50734326653) és [production source smoke](https://github.com/sanci9517/sanci9517/actions/runs/50734326553) — **PASS**. A méretjavító commit [Canonical Creator Platform Plan](https://github.com/sanci9517/sanci9517/actions/runs/50734638183) workflow-ja **PASS**. Az első runtime-commit tervfutása a rövid terv 52 603 bájtos küszöbátlépése miatt hibázott; a következő commit 51 980 bájtra csökkentette, majd az exact-SHA kapu átment. A kizárólag dokumentációs, duplikált Editor Core futás cancelálva lett; a runtime SHA Editor Core futása PASS.
- Cloudflare Worker `sanci9517-streamer-brand`: version `46d7fa27-d0ba-4e3d-9e2c-1b56d659499e`, verziószám `4893`, deployment `96945878-e7da-4bc7-ac80-a6001d1a8243`, **100%** forgalom (2026-12-21 05:19:55 UTC).
- `/api/health` **HTTP 200**. A `public/editor-v2/app.js` helyi és publikus produkciós SHA-256 értéke egyezik: `ca18e755456163a373534cefcd57dc51f34a0dc4296e8cbb803d1daab25d57ea`. A production source smoke is igazolta a health és pontos asset hash egyezést.
- Production D1 utóellenőrzés kizárólag SELECT-tel: 80 migráció, legfrissebb `0078_media_asset_caption.sql`; SANCI 27 aktív/19 publikált oldal, Tina 10 aktív/9 publikált oldal, 1 verified domain. Minden lekérdezés `rowsWritten=0`; migráció, D1-írás, R2-változtatás és fizetős szolgáltatás nem történt.

A teljes Visual Editor/D-06 kézi elfogadása továbbra nyitott. Ez a slice bizonyítja az automatikus két-tenant útvonalat; nem tanúsítja a teljes D-01–D-07 képességkészletet, a minden viewporton végzett tulajdonosi vizuális ellenőrzést vagy a teljes 48.A elfogadást.

## 2026-12-21 — második Creator Editor Save/reload kiegészítő próba

A Bravo fiók az Editorból létrehozott, üres saját piszkozatába beszúrt és átírt egy címsort. A valós Creator Worker útvonalon végrehajtott Save után a lokális Miniflare D1-ben a címsor pontos Page Model szövege a Bravo `site_id`-jú oldal `props.text` mezőjében szerepelt. A `published_content_json` továbbra is üres maradt. Editor újratöltés után ugyanazon tenant saját oldala és címsora jelent meg, a publikus `/bravo/bravo-uj-oldal` továbbra is HTTP 404 volt. Utána a teszt visszaváltott az Alpha fiókra, és a korábbi Alpha munkafolyamat folytatódott.

- Friss kétfiókos Chromium/Worker/Miniflare D1 regresszió: **1/1 PASS (232.2 s)**. A Bravo által újonnan létrehozott oldal saját címsorának Save/reload útja után a teszt exact revisionnel tenant-scoped privát előnézetet is nyitott, majd külön Publish során ellenőrizte a publikus címsort és a mentett snapshotot. A visszavonás után `is_published=0`, a korábbi snapshot megmaradt, a publikus URL 404-et adott. A teljes `registration, isolation, revocation and rollback` forgatókönyv és minden új assertion PASS.
- A módosított teszt JS-szintaxisa, kanonikus tervkapu, aktívpont-audit, 396 ID traceability és `git diff --check` PASS.
- A `f725226a97e3d59e7d38f1552153c5e5e54a3f8e` exact-SHA GitHub CI: Editor Core [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50748398430), Twitch [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50748398369), F0 [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50748398322), Canonical Plan [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50748398463). Az Editor Core workflow nem futtatja a külön `creator-workspace.test.mjs` kétfiókos regisztrációs tesztet; annak friss 1/1 PASS eredménye a fenti lokális Chromium/Miniflare futás.
- Az előnézet/publikálás/visszavonás tesztet tartalmazó `1c1d0922d83ffdc2c990981a301de8ee68e5030c` exact-SHA GitHub CI: Editor Core [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50753034781), Twitch [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50753034812), F0 [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50753034961), Canonical Plan [PASS](https://github.com/sanci9517/sanci9517/actions/runs/50753034927). A külön kétfiókos `creator-workspace.test.mjs` továbbra sem része az Editor Core workflow-nak; ez az exact kétfiókos próba helyben Chromium/Miniflare alatt PASS.
- Ez test/evidence változás. Nincs production D1/R2 művelet, migration, runtime asset-módosítás vagy Worker deploy. A fennmaradó teljes D-06, 48.A, Editor és kézi fizikai eszközös elfogadás OPEN / NOT CERTIFIED.
