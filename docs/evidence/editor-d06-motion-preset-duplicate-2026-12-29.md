# D-06 / EDT-040 — saját mozgásminta duplikálása (2026-12-29)

**Lokális részfunkció; éles kiadás, teljes acceptance és D-06 továbbra OPEN / NOT CERTIFIED.**

A fiókhoz kötött Motion Studio könyvtárban a minta mentése, átnevezése, frissítése és importja mellett most közvetlen duplikálás is elérhető. A kijelölt idővonal mély másolata a megadott, egyedi névvel és friss, kriptográfiailag véletlen azonosítóval kerül ugyanabba a saját könyvtárba. A másolat a meglévő legfeljebb 8 elemű lista- és 6000 bájtos JSON-korlátot, a szigorú timeline-validációt és a meglévő owner/revision CAS-mentést használja. Az NFKC-normalizált névütközés, hiányzó forrás, hibás azonosító, túl hosszú név, telített lista vagy túlméretes eredmény elutasított.

A duplikálás nem módosít Page Modelt, kijelölést vagy publikált oldalt. A művelet a fiókbeállítást menti; az új timeline csak külön „Minta betöltése a helyi idővonalba” művelettel kerül a helyi szerkesztési piszkozatba, utána a szokásos Apply/Undo/Save/Publish határok érvényesek. A mentési és fiókváltási ellenőrzés a meglévő tenant-azonosító és revision ellenőrzésen marad.

## Helyi bizonyíték

- `node --test public/editor-v2/tests/motion-keyframes.test.js`: 40/40 PASS; a duplikálás pozitív, leválasztott másolatot és friss ID-t ad, negatív esetben név-/ID-ütközést, hiányzó forrást és korlát-túllépést utasít el.
- `node --test --test-name-pattern='EDT-040 private account motion presets' tests/browser/editor-motion-keyframes.test.js`: 1/1 PASS, Chromium; saját fiók mentése, átnevezés, duplikálás, normalizált ütközés, export/import, CAS-konfliktus és másik fiókra váltás. A teszt minden lépésben ellenőrzi, hogy a Page Model mentési írásai és a publikus állapot változatlan.
- `node tests/editor-public-asset-cache-bust.test.js`: 31/31 PASS; a két érintett Editor-modul új cache-generációja és teljes függőségi lánca ellenőrzött.
- `npx tsc --noEmit`: PASS; `git diff --check`: PASS.
- `npm run test:editor`: 870/870 PASS, 0 fail / 0 skipped.
- Exact-SHA GitHub CI, Worker rollout és éles asset-hash ellenőrzés ezen a forrásállapoton még nincs.

## Határok

Ez egy könyvtár-életciklus részfunkció, nem bizonyítja a központi/shared preset registryt, a presetek teljes Apply/Replace/Merge/Reset/Archive/Restore UX-ét vagy a teljes M1–M4 szerződést. Nincs adatbázis-migráció, production adatírás, media/provider művelet, új külső szolgáltatás vagy új költség.
