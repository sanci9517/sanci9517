# EDT-018 / 77.44.7.D — Önálló képek egyedi reszponzív aránya

Helyi részellenőrzés, alap: `v2/foundation` `b0d6681faf805895fae09e43f574c09d26d50203`. A teljes EDT-018 és D-06 elfogadás nyitott.

A tartalmi kép beállításai között van általános egyedi képarány és külön tablet-, illetve mobilérték. A kiválasztott eszköz értéke elsőbbséget élvez, utána az általános arány, majd a korábbi előre beállított vagy eredeti arány. Az editor és a nyilvános renderer ugyanazt a két egész számra és 1:20–20:1 tartományra szorított szabályt használja; a meglévő Carousel változatlanul ezt alkalmazza. A hibás régi JSON nem kerülhet CSS-be. Nem kell egyedi CSS, adatbázis-migráció vagy webhelyenkénti fejlesztés, és nem változik meglévő kép opt-in nélkül.

- Teljes `npm run test:editor`: 766 fő teszt, 26 sablon, 28 preferencia, 3 cookie, 6 folyamatkezelési próba PASS.
- `npm run test:web013`: 164/164; migrációbiztonsági kapu PASS. TypeScript, 396 strukturális trace, `git diff --check`: PASS.
- `tests/browser/editor-content-system.test.js`: valódi Chromium, Tartalom mezők, `720:580`, `4:3`, `3:4`, elutasított CSS-szerű beadás, privát mentés és újranyitás, külön helyi publikálás, tényleges keretméret 1440/768/390 px-en, korábbi publikus változat mentéskor érintetlen.
- `tests/browser/editor-legacy-media-parity.test.js`: külön futás 4/4 PASS; a régi kép mellett a képkivágás, alt, képaláírás és médiakezelés működése, a külön mentés/publikálás és mindhárom szélesség igazolt. A típus- és cache-ellenőrzéssel együtt a fókuszált unit/mezőszerződés/caching próbák 96/96.
- Éles kiadás, fizikai kétalkotós elfogadás és a hét SANCI-kép átírása e helyi jelöltben nem történt.
