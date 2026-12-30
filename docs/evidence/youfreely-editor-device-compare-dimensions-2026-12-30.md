# D-06 – pontos háromnézetes összehasonlítás és mentési választás (2026-12-30)

EDT-025 / EDT-032 / RES-001 részforrás. A mentett eszköz-összehasonlítás a három szimulált képernyő szélességét továbbította, de a másik két eszköz magasságát elvesztette. Valódi Worker + Chromium regresszió javítás előtt 1920×900-at mért a kért 1920×1080 helyett (FAIL, a tényleges bug). Az Editor most mindhárom eszköz szélességét és magasságát továbbítja; a szerzői nézet aktuális egyedi mérete felülírhatja az eszköz saját értékét. A renderer csak validált, 240–2560 közötti egész CSS px magasságot fogad el, az érvénytelen értéket alapértékre cseréli. Az outer paraméterek az embedded URL-ből törlődnek; az eredeti szigorú Creator query-grammar, kötött mentett revízió és tenant határok változatlanok. Nem kerül új mező a Page Modelbe, nincs új route, adatbázis vagy fizetős szolgáltatás.

A dirty Editor összehasonlítás nem nyit észrevétlenül régi piszkozatot: valódi modális választás Mégse, Mentett verzió összehasonlítása (0 írás) vagy Mentés és összehasonlítás (egyetlen `publish:false` Save, csak a visszaigazolt revízió nyílik); a meglévő single-preview és popup fallback megmarad. A mentés soha nem publikál. A teljesen mentés nélküli lokális visitor-renderer side-by-side továbbra is külön, nyitott követelmény.

## Ellenőrzések
- Natív Worker+Chromium bound preview: három eltérő viewport 1920×1080, 834×1194, 430×932; pontos kötés, outer height paraméterek nélkül az egyes embedekben, korábbi stale/anonymous rejection megmarad: 2/2 PASS (a Creator query grammar külön negatív tesztje is).
- Natív Editor UI: három külön viewport-szélesség/magasság, Mégse, régi mentés megnyitása 0 írással, majd pontos új revízió explicit 1 `publish:false` POST; tényleges Chrome popup URL és 0 konzolhiba: PASS.
- Viewport guide unit 7/7; új és régi cache identity és teljes gate a futtatási bizonyíték szerint. Éles és teljes D-06 acceptance még nem igazolt ebben a részforrás-jegyzőkönyvben.

## Pontos folyamatkapuk (12:23 CET)
- `npm run test:editor`: 874/874 PASS, beleértve a 3 aktualizált, nem lazított cache-key assertions-t. A fresh cache key megőrzi az összes korábbi release tokent, a közös viewport helper kliens és renderer azonos új verziót tölt.
- F0 workflow mind a 18 runtime ellenőrző parancsa: 18/18 exit 0; typecheck PASS. Canonical plan 22/22, trace 396, 13 master, active audit OPEN/NOT_CERTIFIED.
- Natív responsive layout teljes suite 7/7; új popup teszt 2362 ms, a régi független layout, scroll snap, recipe, container rule tesztek is PASS. Natív Worker preview 2/2 (Creator grammar + valódi kötött preview), fixed-shell 1/1 PASS, együtt 10/10.
- Wrangler dry-run: 5,082,292 bytes, `49f00d6cb55566e3814d9c65b75333800e7e5132546c43a006438bc08a08e5c5`; távoli D1 előellenőrzés kizárólag SELECT: ledger95, marker0143=1, 0073=1, schema476, pages48, changes0. Nincs új migration, R2 írás vagy fizetős szolgáltatás. Eredeti runtime smoke PASS és Worker build sikeres, nincs aktív versengő build.
