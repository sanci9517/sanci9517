# Visual Editor — célzott éles QA visszateszt, 2026-12-09

## Jelentett eredmény (felhasználói/QA beszámoló, nem függetlenül megismételt teszt)

- Privát egyszerű piszkozatból sablon létrehozása és megjelenése a választóban: PASS. Űrlapos piszkozat: az ellenőrzés jelzi az űrlapot, a mentőablak általános hibaüzenete pontatlan.
- Komponensmentés és JSON-import: PASS, téves kapacitáshiba nélkül. A két tesztkomponens archiválva.
- Adásrendben beágyazott Fülek és Harmonika: PASS PC-s és mobil előnézetben; Harmonika nyitása PASS. Valós adatok lekérési ideje és üres állapot jelzése PASS.
- Gomb beszúrható jelölése, Egyedi elem előfeltétele, publikálás visszavonásának tiltása sosem publikált piszkozatnál: PASS.
- A beszámoló szerint a célzott sablon- és komponenstesztek 61/61 PASS. Nem teljes regressziós vagy fizikai eszközös elfogadás.
- A visszateszt nem publikált és nem módosította a meglévő éles oldalakat.

## Utójavítás

- 61b395ebe397a7de790dfe17a18c365a888cf3c1: külön, cselekvésre alkalmas hibaüzenet hiányzó űrlap-hozzárendeléshez és nem publikált/nem elérhető űrlaphoz. A meglévő hibakód és tenant-határ marad.
- a6efb1b62029edaa513c01c4c0ece75875187e94: a mentőablak a konkrét hibára fókuszál és görget; bizonytalan kimenetnél nem állítja, hogy biztosan nem készült sablon.
- c7abe291bee41d3cd201c540cf75f818c7254a56: cache-verzió frissítése.
- 00c31c3ec1e98fd7e5184b0b1a01dd60168bc97d: regressziós teszt a hiányzó kötés, a nem publikált űrlap, a publikált űrlappal sikeres mentés és a változatlan forrásoldal ellenőrzésére.

Az új javítás éles deployja és tesztfutása: NOT VERIFIED. A jelentett 61/61 az utójavítás előtti eredmény.

## Nyitott elfogadási kapuk

- Űrlapos sablon hibájának ismétlése és javíthatósága az éles mentőablakban.
- Mentés és előnézet mentetlen változtatással, sikertelen mentés és változatütközés; publikálás nem indulhat.
- Két böngészőlap ugyanazon piszkozatának párhuzamos mentése, mindkét változat tényleges megőrzése és visszanyerése.
- Kezdő alkotó önálló, fizikai mobiltelefonos sablon → kép/szöveg → mobilnézet → mentés → újranyitás folyamata, majd második alkotói fiók és tenant elkülönítés.
- Teljes Editor elfogadás és regresszió külön futtatandó; a fenti részleges visszateszt alapján nem jelölhető késznek.

## Párhuzamos mentés és helyi változat megőrzése — 2026-12-09

### Feltárt hiányosság és javítás

A már meglévő tranzakciós revision CAS megakadályozta az elavult mentés felülírását, a konfliktuspanel azonban csak a memóriahelyi változat JSON-exportját kínálta. A javítás külön, nem publikált oldalba menti a felhasználó által jóváhagyott helyi változatot:

- 243214a6313fecea9ed1a0366627a16372e4bd59: a mentett sablon önálló Page Model másolási logikája újrahasználható; új oldal- és node-azonosítók, belső interakciók átkötése, kapcsolt komponensek leválasztása, kanonikus publikációs kötés eltávolítása.
- b6f1eb0213b29be593f9ca8df2d09ae55d030974: opcionális expectedOwnerUserId ellenőrzés a Pages írási útvonalakon, meglévő session/tenant fence mellett.
- 02fe47b69c276404d9bbc6af61716a163d4cbd0c és 763146315398978dfa9f4eaf26518f919207a37f: konfliktuspanel külön piszkozat mentése, eredeti dokumentum változatlanul hagyása, explicit megerősítés és cache-verzió.
- 1c2769a553ed834d803193306a94966bbaf91a32: fiók-, webhely- és tartalomegyezés ellenőrzése külön szerveroldali visszaolvasással; bizonytalan válasznál ugyanazon másolatazonosító ellenőrzése ismételt kattintáskor. Nincs automatikus publikálás, forrásfelülírás vagy háttérben újrapróbált írás.
- 5ca0da863309c1537d15041859f4b5e86a8394eb: valódi SQLite route-regresszió két azonos base revision írására, a nyertes megőrzésére, a vesztes külön piszkozatára, fiókhatárra és változatlan publikus snapshotra.
- fe55754d4533ceee48ccea92a9a447310f7acfb0: Playwright két böngészőlapos teszt izolált HTTP fixture-rel: 409, helyi JSON, külön oldal, mindkét változat újranyitása; nem production UI teszt.
- afa2af991dbc6462fcb76d12194937eb7518ed79: pontos cache-token elvárások frissítése a ténylegesen módosított függőségekre.

### CI evidence

Első futás (48391492768 / 48391492960): typecheck és tenant route PASS; 7 Editor cache-contract ellenőrzés FAIL, ezért böngészős fázis nem indult.
Javított forrásref: afa2af991dbc6462fcb76d12194937eb7518ed79. F0 baseline workflow 48391837094: SUCCESS.
- test:web013: 153/153 PASS (benne az új párhuzamos mentési teszt).
- Editor fő Node tesztblokk: 723/723 PASS; a teljes npm run test:editor lépés SUCCESS.
- Sablon route és migration: 26/26 és 27/27 PASS; a hiányzó űrlap-hozzárendelés és nem publikált űrlap hibaüzenetének új tesztje PASS.
- Editor Core Test 48391837132: a typecheck és editor core lépés SUCCESS; a böngészős fázis még futott az ellenőrzéskor. A kétlapos UI teszt teljes eredménye egyelőre nem igazolt.
- Nem történt production oldalírás, publikálás, vagy önálló deployment ebben a körben.

### Korlátok

A helyi ütköző tartalom külön szerkeszthető, webhelyi piszkozat lesz, nem személyes titkos tároló. A linked instance kapcsolatok a másolatban leválnak; az eredeti teljes modell JSON-exportja továbbra is rendelkezésre áll. A helyi automatikus crash recovery továbbra is opt-in. Éles, hitelesített kétlapos QA, fizikai telefonos és második alkotói fiókos elfogadás: OPEN.
