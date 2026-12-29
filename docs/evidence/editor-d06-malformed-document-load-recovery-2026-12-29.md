# D-06 / EDT-042 — hibás Editor-dokumentum betöltésének helyreállítása

**2026-12-29, két részfunkció:** malformed document runtime és az e124 teszt-only follow-up CI PASS; a korábbi malformed-load runtime éles kiadása PASS. A mostani network/permission recovery kód lokális és exact-SHA CI-je PASS, runtime kiadva. Aktív kurzor `77.44 / WEB-011 → 77.44.7.D`; a D-06, teljes D és Visual Editor továbbra OPEN / NOT CERTIFIED.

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
- Az e124 teszt-/dokumentáció-only követő commit nem változtatott runtime asseten; ezért nem igényelt új Worker rolloutot. Exact-SHA CI PASS: Editor Core `52616988091`, Twitch `52616988112`, F0 `52616987950`, Active Point Audit `52616988201`, Canonical Plan `52616988003`.
- A test-only követő commit előtti ismételt production D1 SELECT ugyanazt a legutóbbi `0142_managed_obs_visual_presets.sql` sort adta vissza; `rowsWritten=0`. A mostani runtime slice külön friss preflightja 2026-12-29: migrációs sor 0142, `rowsWritten=0`; dry-run PASS.

## Hálózati és jogosultsági oldalbetöltési recovery (következő runtime slice)

- **Hiány:** `loadPage` API-hibája korábban közvetlenül a nem megbízható HTTP error textet adta a diagnosztikai buffernek. Egy hostile 403 üzenet e-mailt, Bearer tokent és page ID-t tartalmazhatott.
- **Változás:** `loadPage` biztonságos API-diagnosztikai módban kér adatot; HTTP/network részletek nem kerülnek a diagnosztikai `Error` mezőbe vagy üzenetbe. 401/403 esetén `SANCI-EDITOR-PERM-E001`, más betöltési hibánál `SANCI-EDITOR-LOAD-E001` ad redaktált, felhasználható státuszt. Az aktív oldal/draft megmarad; másik oldal betöltése csak explicit retry után történik.
- **Pozitív/negatív regresszió:** a korábbi network/malformed és out-of-order recovery teszt megmarad; új hostile 403 válasz ellenőrzi a stabil permission kódot, az e-mail/token/pageId teljes kizárását, a draft megőrzését, sikeres explicit retry-t és a nulla POST-ot. `node --test tests/browser/editor-page-load-recovery.test.js`: 1/1 PASS; `npm run test:editor`: 870/870 PASS; `npx tsc --noEmit`: PASS; cache-contract: 31/31 PASS.
- **Kapuk:** traceability 396/396 és `plan-contract` 22/22 PASS; migration-safety PASS; utolsó D1 preflight SELECT a migrációs naplón, `rowsWritten=0` (utolsó sor 0142); Wrangler deploy dry-run PASS. A runtime commit exact CI és live Worker release még nincs végrehajtva.
- **Kiadás-előkészítés:** a kód/teszt/cache-busting módosítás és a regenerated traceability csak az érintett fájlokra korlátozódik. Az e124384572cc3f07cea298e1370bdae468ce7856 teszt-only commit exact CI-je már PASS: Editor Core `52616988091`, Twitch `52616988112`, F0 `52616987950`, Active Point Audit `52616988201`, Canonical Plan `52616988003`. A jelen runtime slice exact-SHA CI-je teljes: Editor Core `52622493545`, Twitch `52622493284`, F0 `52622493384`, Canonical Plan `52622493205`, Active Point Audit `52622493288`, Worker source smoke `52622493213` — mind PASS.
- **Korlát:** nincs felhasználó által végrehajtott kézi teszt és nincs kézi PASS állítás. Save/Publish nincsen hívva. D-06, az összesített EDT-042 és a két tenant kézi/fizikai elfogadás OPEN.

## Jelen runtime commit és éles kiadás

- Commit `9aa9647b8e2b0407af47dad6602f125519d7de73` normál fast-forwarddal a `v2/foundation` ágra került.
- Automatikus Worker deployment `ab59dee6-1b42-4d9c-9a31-d1158acc148a`; verzió `4adf1180-bf86-4d7a-bcd5-ab03c5201bb7`, 100% forgalom.
- `/api/health`: HTTP 200. `/editor-v2/app.js`: HTTP 200, 660836 bájt; SHA-256 `bd74fe96dc32c155d1191f5f91227a632762019e7b4c9120f0a1b8102c80b14f`, byte-for-byte egyezik a helyi committed assettel. GitHub Worker source smoke `52622493213` PASS.
- Exact commit checks: Editor Core `52622493545`, F0 `52622493384`, Canonical Plan `52622493205`, Active Point Audit `52622493288`, Worker source smoke `52622493213` PASS. A felsorolt exact-SHA workflow-k mind sikeresen lezárultak; nincs függő CI-ellenőrzés ehhez a commit SHA-hoz.

## Korlátok

Ez a változtatás nem igazolja a teljes malformed-document/permission/renderer hibaállapot-mátrixot, a diagnosztika teljes Editor-integrációját vagy a szerveroldali telemetriai korrelációt. A kézi/fizikai, két-Creator és teljes Save/reload/separate Publish elfogadás külön kapu marad. A production D1 és R2 változatlan.
