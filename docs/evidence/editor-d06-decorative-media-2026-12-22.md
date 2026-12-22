# D-06 — A dekoratív kép explicit kezelése

**Állapot:** EDT-018 hozzáférhetőségi részblokk. A `77.44.7.D`, a teljes D-06 és a Visual Editor elfogadása OPEN / NOT CERTIFIED.

## Változás

- Az Image, Gallery, Carousel és lenyitható tartalmak képelemei explicit `decorative` kapcsolót kaptak. Bekapcsolva a kép üres alt szöveget és `aria-hidden` jelölést kap; az adat csak boolean `true` esetén érvényes.
- A nem dekoratív képhez továbbra is leírás vagy képaláírás kell. Hibás szöveges flag nem kerüli meg a publikálási ellenőrzést; a galéria és Carousel képnél a forrás, a tenant-azonosság és a MIME kapu változatlan.
- A piszkozat mentése továbbra sem publikál. Nem módosult séma, D1/R2 adat vagy díjköteles szolgáltatás.

## Ellenőrzés

- `node --test public/editor-v2/tests/element-content.test.js` — **71/71 PASS**, díszítő/nem díszítő, hibás flag, hiányzó és idegen tenant média.
- `node --test tests/editor-accessible-icon-label.test.js` — **PASS**, hiányzó alt és hibás díszítő flag megakadályozza a publikálást.
- `node --test tests/browser/editor-media-source-switch.test.js` — **6/6 PASS**, Image/Gallery/Carousel dekoratív állapot mentése, újratöltése, piszkozat/public verzió szétválasztása és külön Publish.
- `npm run test:media` — **148/148 PASS**.
- `npm run test:editor` — **768/768 PASS**.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `python3 tests/plan-contract.test.py` (**22/22**), traceability (396 mapping), canonical-plan ellenőrzések és `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 562 asset; nem töltött fel és nem deployolt.
- A prod D1 legutóbbi read-only ledger preflightja `0078_media_asset_caption.sql` mellett 0 írást mutatott. Ehhez a kódblokkhoz nem kell adatbázismigráció.

## Kiadás

Runtime commit, exact-SHA CI, Worker verzió/forgalom és production source-smoke adatai a kiadás ellenőrzése után kerülnek ide.

## Korlát

Ez a blokk nem igazolja az Editor teljes D-06 elfogadását, a két tenant teljes paritását vagy a Visual Editor lezárását. A kézi teljes acceptance kapu nyitva marad.
