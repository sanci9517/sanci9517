# D-06 / EDT-040 — típusos mozgásképesség-szerződés

**Állapot:** lokális részfunkció igazolva; EDT-040, D-06, 77.44.7.D és a teljes Visual Editor továbbra is OPEN / NOT CERTIFIED.

A 38.10.B előírja, hogy minden szerkeszthető elemhez legyen egyértelmű animálhatósági leírás vagy dokumentált statikus indok. A korábbi Editor ezt a szöveg-reveal és SVG presetek külön szűrőivel kezelte; a lehetséges belépési hatások és timeline triggerek így nem egyetlen, minden Page Model típusra vizsgált szerződésből származtak.

Az új `public/editor-v2/core/motion-capabilities.js` minden aktuális `NODE_TYPES` elemtípushoz fagyasztott képességjegyzéket ad. Rögzíti az engedélyezett belépési preseteket, az idővonal triggereket, a statikus reduced-motion módot és a szemantikus tartalmat megtartó fallbacket. A szövegreveal csak `heading`/`text`, az SVG-útvonal mozgás csak `icon` típuson engedett. Kattintás, hover, vízszintes görgetés és Sticky trigger a már meglévő node-őrszabályokból származik; az ismeretlen típus nem kap képességet. Az Inspector választék, a szerzői stílusvalidáció és a motion audit ugyanazt a preset-szűrőt használja.

A piszkozatok korábbi helyreállíthatósága megmarad: az ismeretlen/hibás régi animációérték nem blokkolja a draft olvasását vagy szerkesztését, és nem fut le; az ismert, de más elemtípushoz tartozó presetet a mentési/publikálási validáció elutasítja. A változás nem ír Page Modelt, D1/R2 adatot vagy publikált tartalmat. A Save/Preview/Publish útvonal változatlan.

## Helyi ellenőrzés

- `public/editor-v2/tests/motion.test.js` + `capability-contract.test.js`: 21/21 PASS; lefedi az összes node-típust, minden engedélyezett név/triggert, a szöveg/SVG határokat, reduced-motion fallbacket és az ismeretlen típus elutasítását.
- `tests/browser/editor-motion.test.js`: 4/4 PASS.
- `tests/browser/editor-motion-keyframes.test.js`: 34/34 PASS, valódi Chromium; a mentés/újratöltés és a Publish csak külön művelet marad.
- `tests/editor-motion-state-validation.test.js`: 31/31 PASS; hibás legacy draft javítható, de idegen típusú animáció nem menthető/publikálható.
- `tests/editor-public-asset-cache-bust.test.js`: 30/30 PASS; az új modul az Editor és a publikus renderer cache-generációjához tartozik.
- `npm run test:editor`: 869/869 PASS, 0 fail / 0 skipped on the reconciled `f87f7b934b935e478d2532cd476b8e27d325f6f4` source tree.
- `npx tsc --noEmit`: PASS; `git diff --check`: PASS.

Az integrációs futások feltárták, hogy a hibás legacy draftot továbbra is javíthatónak kell hagyni, és az új modulnak a meglévő közös Cache-generation lánc minden verzió-/kategóriajelzését követnie kell. A validációs határt és a pontos transzitív cache-kulcsokat ehhez igazítottuk, majd az érintett célcsomagokat újrafuttattuk; nincs kihagyott vagy gyengített assertion.

## Release- és CI-állapot

A `f87f7b934b935e478d2532cd476b8e27d325f6f4` runtime commit éles Worker-verziója `c4eb16cc-5308-4e53-8eb2-979e56a524ba`, 100% forgalommal (Cloudflare deployment `abab92d3-5cc1-475a-a04a-2ce2ca3b2d1d`, 2026-12-29 16:30:01Z). A GitHub Production Worker source smoke #1284 PASS: `/api/health` HTTP 200 és a négy módosított Editor runtime asset pontos SHA-256 egyezése igazolt.

A f87 exact CI-jában a F0, Active Point Audit és Production Worker source smoke PASS; a Canonical Plan és Editor Core a dokumentált tervméret- és 320 px modal-mérés miatt bukott. A javítások a `27137a7204fdebc2cf51ed8f488b1423b42d4c63` SHA-n vannak: 63,980 bájtos terv, stabil modal-mérés két animációs frame után. A 27137a7 exact CI-jében a F0, Canonical Plan, Active Point Audit és Editor Core PASS; a Twitch Integration Check még fut. A következő pontos állapot a GitHub Actions exact-SHA futásából ellenőrzendő.

Bejelentkezett, két-Creator kézi acceptance-t ez a release nem igazol; a teljes Editor és D-06 továbbra OPEN / NOT CERTIFIED. A 27137a7 kizárólag tervet, evidence-t és tesztet módosított, Worker runtime-ot nem; nem indult új éles kiadás.
