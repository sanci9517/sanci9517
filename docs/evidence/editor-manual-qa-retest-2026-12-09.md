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
