# EDT-018 / 77.44.7.D — Önálló képek egyedi reszponzív aránya

Helyi részellenőrzés, alap: `v2/foundation` `b0d6681faf805895fae09e43f574c09d26d50203`. A teljes EDT-018 és D-06 elfogadás nyitott.

A tartalmi kép beállításai között van általános egyedi képarány és külön tablet-, illetve mobilérték. A kiválasztott eszköz értéke elsőbbséget élvez, utána az általános arány, majd a korábbi előre beállított vagy eredeti arány. Az editor és a nyilvános renderer ugyanazt a két egész számra és 1:20–20:1 tartományra szorított szabályt használja; a meglévő Carousel változatlanul ezt alkalmazza. A hibás régi JSON nem kerülhet CSS-be. Nem kell egyedi CSS, adatbázis-migráció vagy webhelyenkénti fejlesztés, és nem változik meglévő kép opt-in nélkül.

- Teljes `npm run test:editor`: 766 fő teszt, 26 sablon, 28 preferencia, 3 cookie, 6 folyamatkezelési próba PASS.
- `npm run test:web013`: 164/164; migrációbiztonsági kapu PASS. TypeScript, 396 strukturális trace, `git diff --check`: PASS.
- `tests/browser/editor-content-system.test.js`: valódi Chromium, Tartalom mezők, `720:580`, `4:3`, `3:4`, elutasított CSS-szerű beadás, privát mentés és újranyitás, külön helyi publikálás, tényleges keretméret 1440/768/390 px-en, korábbi publikus változat mentéskor érintetlen.
- `tests/browser/editor-legacy-media-parity.test.js`: külön futás 4/4 PASS; a régi kép mellett a képkivágás, alt, képaláírás és médiakezelés működése, a külön mentés/publikálás és mindhárom szélesség igazolt. A típus- és cache-ellenőrzéssel együtt a fókuszált unit/mezőszerződés/caching próbák 96/96.
- Éles kiadás, fizikai kétalkotós elfogadás és a hét SANCI-kép átírása e helyi jelöltben nem történt.

## Éles kiadás és SANCI-piszkozatok — 2026-12-21 22:12 CET

- Integrációs alap `0a7abde92e84a5a3ad20e46f1cb48a6ceab63403`, runtime `1ad2fb7a3956d0e5e9c00078f06d78ac89da3e1a`. Integrált Editor főcsomag 766/766; SELECT-only D1 preflight 80 migrációs bejegyzés, 0 írás; Wrangler dry-run PASS.
- Cloudflare build `ac057aea-3e66-4010-b26c-fe0fd3809869` success, Worker `8f9ccfcd-1d88-4c19-a620-71a23c3aa1d0` 100%; az app.js, page-renderer.js és media-aspect-ratio.js éles bájtjai egyeznek a kiadással; health 200; /shop/ maradt Dark Depth V3. F0, kanonikus terv, aktív audit és production smoke zöld; az Editor Core és Twitch Integration zárása ekkor folyamatban.
- Hét termékpiszkozat natív Kép → Tartalom → Egyedi képarány mezője 720:580; v3: Grafit póló, Emblémás sapka, Grafit egérpad, Matricaszett, Fémjelvény, Matt fekete bögre, Aszi-plüss. Forrás és vágás nélküli illesztés maradt. Póló újranyitás után 720 / 580; privát előnézetben 1440/768/390 CSS px mellett 627×505 / 345×278 / 321×259, mindenütt tényleges 720 / 580. A pulóver natív Carousel változatlan.
- Főoldal v7: a kétszintes kártyarács YouTube és TikTok címei egy vonalban (előzőleg 13 px eltérés), kiemelt Napló címe 30,4 px / 34,96 px az éles referenciához igazítva; 320 px-nél nincs vízszintes túlcsordulás. Minden oldalváltozás a Visual Editor felületén történt; publikálás, egyedi oldalkód, éles adatmigráció és tenant-specifikus kód nélkül. A 29 oldal teljes vizuális egyezősége továbbra is nyitott.
