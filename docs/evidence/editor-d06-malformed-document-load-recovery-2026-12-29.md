# D-06 / EDT-042 — hibás Editor-dokumentum betöltésének helyreállítása

**2026-12-29, részfunkció: automatizált elfogadás PASS; runtime éles kiadás PASS; test-only CI follow-up függő.** Aktív kurzor `77.44 / WEB-011 → 77.44.7.D`; a D-06, teljes D és Visual Editor továbbra OPEN / NOT CERTIFIED.

## Felhasználói hiány és változás

Az oldalváltási útvonal az új Page Model aktiválása előtt ellenőrizte a canonical dokumentumot, de a hibás vagy nem támogatott szerverpéldány általános kivételt adott. A felhasználó nem kapott stabil hibakódot és konkrét státuszt arról, hogy az előző oldal és helyi piszkozata megmaradt.

Most a dokumentumazonosító, revision és teljes Editor-state validáció egyetlen, az állapotcsere előtti fail-closed szakaszban fut. Hibánál a UI egy `SANCI-VALID-DOC-E001` diagnosztikát rögzít; a bejegyzés nem tartalmaz nyers dokumentumot, oldalszöveget, oldalkulcsot vagy technikai exceptiont. A státusz jelzi, hogy az aktív oldal és helyi módosításai megmaradnak, és újrapróbálás lehetséges. Érvényes válasznál a korábbi explicit oldalváltási útvonal folytatódik. Nincs implicit Save, Publish, Restore, D1-írás vagy R2-művelet.

## Regresszió és ellenőrzés

- A böngészőteszt egy valódi, nem mentett aktív oldalt tart meg.
- Az első oldalbetöltés hálózati hibája és két külön hibás szerverválasz (rossz aktív oldalazonosító; hibás node-fa) fail-closed marad.
- Mindkét dokumentumhiba stabil diagnosztikát és biztonságos státuszt ad; a diagnosztikából nem olvasható ki az elutasított dokumentum belső mezője vagy oldalkulcsa.
- A következő érvényes explicit retry betölti a másik oldalt; az eredeti nem mentett szöveg nem szivárog át, POST-szám nulla.
- `node --test tests/browser/editor-page-load-recovery.test.js`: 1/1 PASS.
- `npm run test:editor`: 870/870 PASS; `npx tsc --noEmit`: PASS; cache-contract: 31/31 PASS; plan-contract: 22/22 PASS; traceability: 396/396 source mapping PASS; migration safety gate: PASS; `git diff --check`: PASS.
- Production előkapu: D1 kizárólagos SELECT az utolsó migrációs naplósorokra PASS, `rowsWritten=0` (legutóbbi 0142); `npx wrangler deploy --dry-run`: PASS. Minden deploy előtti adatbázisellenőrzés csak olvasás volt.

## Runtime kiadás és exact-SHA CI utókövetés

- Runtime commit: `04caaf3fc9fc612cb3839225f9019fe288b69418`, normál fast-forward a `v2/foundation` ágra.
- Cloudflare deployment: `094dee4e-3425-4732-b540-02bf67dfc1dc`; Worker version `48348b99-6d06-4319-9d26-99d6772b1752`, 100% forgalom.
- Production `/api/health`: HTTP 200, SHA-256 `0313b3785c7394ec3f0adc7f7664115116822aed017561b931eb834be156d49b`.
- Production `/editor-v2/app.js`: HTTP 200, 659743 byte, SHA-256 `82f41dfd2f090388ecff9b6eacf8f0a6bcdf3e3c55db4c858dda1a4da1f1d9a5`; megegyezik a commitban lévő assettel. Production Worker source smoke run `52614009866` PASS.
- Az exact-SHA Editor Core run `52614009680` egy meglévő D-07 regresszióban FAIL-elt: a `tests/browser/editor-malformed-public-text-links.test.js` belső validációs részletek megjelenítését várta, miközben az EDT-042 fail-closed loader már biztonságos, általános státuszt ad. A D-07 teszt most a stabil `SANCI-VALID-DOC-E001` diagnosztikát, a helyi oldal megőrzését és a hibás dokumentumrészletek redaktálását ellenőrzi. Célzott böngészőteszt 2/2 és teljes `npm run test:editor` 870/870 lokálisan PASS.
- A CI-hiba javítása teszt-/dokumentáció-only követő commit; nem változtat runtime asseten, ezért nem igényel új Worker rolloutot. Ennek az exact-SHA Editor Core CI-je még nem futott/le nem zárult; a korábbi Twitch CI run `52614009595` is külön futásként követendő. Az exact-SHA full CI jelenleg NEM PASS.
- A test-only követő commit előtti ismételt production D1 SELECT ugyanazt a legutóbbi `0142_managed_obs_visual_presets.sql` sort adta vissza; `rowsWritten=0`.

## Korlátok

Ez a változtatás nem igazolja a teljes malformed-document/permission/renderer hibaállapot-mátrixot, a diagnosztika teljes Editor-integrációját vagy a szerveroldali telemetriai korrelációt. A kézi/fizikai, két-Creator és teljes Save/reload/separate Publish elfogadás külön kapu marad. A production D1 és R2 változatlan.
