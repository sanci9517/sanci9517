# D-06 Social Weboldal hivatkozások a réteg-használati leltárban

Scope: `77.44 / WEB-011 → 77.44.7.D`, EDT-011. A Social Links komponens érvényes Weboldal célja ugyanúgy megjelenik a kijelölt horgony forrásai között, mint a közvetlen `href` és Rich Text útvonal.

## Implementáció és biztonsági határok

- A közös leltár a `props.socialLinks.items[].href` értékét csak a meglévő `socialLinkUrl` biztonságos platform-szerződésének elfogadása után vizsgálja. Ezért egy Weboldal `/p/<slug>#<id>` cél bekerül, míg egy Twitch típushoz megadott, annak URL-szerződése által tiltott belső útvonal nem minősül élő hivatkozásnak.
- Hibás social-link-lista, hibás elem vagy nem szöveges URL esetén a teljes leltár zártan, részleges találat nélkül leáll. Az útvonal/fragment ellenőrzése, biztonságos origin allowlistje, query-redakciója és bejárási limitek változatlanok.
- A böngészős próba igazolja, hogy az egyedi doménről érkező Social Weboldal hivatkozás forrásoldalra navigál és a Social réteget kijelöli; mentés és publikálás nem történik. Új függőség, adatbázis-változás vagy tárolási művelet nincs.

## Helyi ellenőrzés

- `node --experimental-vm-modules --test --test-concurrency=1 public/editor-v2/tests/core.test.js` — **111/111 PASS**.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-layer-tree-persistence.test.js` — **18/18 PASS**; tartalmazza a korábbi ellenőrzött domaine-es linket, az új Social hivatkozást és a Save/Publish nélküli navigációt.
- `npm run test:editor` — **759/759 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `npm run typecheck` — **PASS**.
- `npm run test:editor:publish-guard` — **48/48 PASS**.
- `python3 scripts/plan_contract.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check` és `git diff --check` — **PASS**; a forrástérkép 396 bejegyzését ellenőrizte.
- `WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run` — **PASS**, 560 assettel; éles írás nélkül.
- A production D1 friss, csak olvasó preflightja: 80 migrációs sor, legutóbbi `0078_media_asset_caption.sql`, 1 ellenőrzött domain; `rowsWritten=0`.
- Egy kezdeti böngészőteszt a Social fixture célhorgonyának hiánya miatt 17/18 lett; a fixture javítása után a célteszt 1/1, a teljes Chromium fájl 18/18 PASS.

## Commit, exact-SHA CI és éles ellenőrzés

- Runtime commit: `496efb0b9d2aa935e3f9dcb90f35546695b83e85` (`Track social website route usages in editor`), normál fast-forward push a `v2/foundation` ágra.
- GitHub Actions exact-SHA: [Editor Core](https://github.com/sanci9517/sanci9517/actions/runs/50722788665), [Twitch Integration](https://github.com/sanci9517/sanci9517/actions/runs/50722788657), [F0](https://github.com/sanci9517/sanci9517/actions/runs/50722788643), [Canonical Plan](https://github.com/sanci9517/sanci9517/actions/runs/50722788646), [Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/50722788700) — mind **PASS**.
- Worker `sanci9517-streamer-brand`: `06ed1c9a-ec43-4855-a6c2-64b051b48bab`, deployment **100%** (2026-12-21 03:41:17 UTC). A [production source smoke](https://github.com/sanci9517/sanci9517/actions/runs/50722788644) PASS: `/api/health` HTTP 200 és a commitban változott public assetek pontos SHA-256 egyezése.
- Nem történt D1 migráció/írás, R2 művelet vagy fizetős szolgáltatás-hívás.

Ez az EDT-011 hivatkozásleltár egy szelete. A teljes hivatkozáskatalógus, EDT-011, D-06, 77.44.7.D és a teljes Visual Editor továbbra **OPEN / NOT CERTIFIED**.
