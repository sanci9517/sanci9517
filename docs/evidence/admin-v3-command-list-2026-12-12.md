# Admin v3 — Parancstár, lista az első helyen

**49.UX.5 — részjavítás, a teljes v3 elfogadása nyitott.**

- Referencia: a jóváhagyott v3 videó 3:53-tól. Az éles, hitelesített Parancsok nézet 1363 px szélesen az Új parancs gombot 476 px-nél, a parancslistát 2650 px-nél kezdte; sablonok, import és haladó eszközök kerültek közéjük.
- A Parancstárban a keresés, az állapotszűrő és a találatszám vezeti a listát. A csoport/címke/sorrend, illetve a kötegelt műveletek külön nyílnak; a sablonok, import, haladó JSON és a fenntartott chatparancsok tájékoztatója a lista után, közvetlen ugróponttal érhető el. A meglévő mentés, próbaválasz, aktiválás és jogosultság nem változik. Nincs új adatbázis-művelet vagy Visual Editor-változás.
- A regresszió ellenőrzi a lista és a másodlagos eszközök sorrendjét, a zárt kezdőállapotot, a mobilos túlcsordulást, a szűrők és kötegelt műveletek működését, az Új parancs felugró ablakot és a szimulációt. Nem állítunk minden v3 képernyőre, fizikai mobilra vagy második valódi fiókra elfogadást.

## Kiadás és visszaellenőrzés

- Runtime: `3792ff96d717662438c6bc1a0cef865e990968cb`, `v2/foundation`. Cloudflare build `0ff5244e-3058-4cc0-8360-23888151e7b8` sikeres; deployment `fe929eeb-a8c5-4228-970e-9c245f75ddcf`, Worker `bccdbf3c-c914-4e6c-944a-a9ed43209fd2`, 100% forgalom. A két verziózott JS/CSS fájl SHA-256 egyezik; health 200, anonim Admin 302.
- 27 célzott Chromium-próba, 17 tervteszt, 3 Admin hozzáférési szerződés, 396 forrásleképezés, migrációs kapu, dry run PASS. D1 SELECT preflight: 77 migráció, 0 írott sor. A bejelentkezett 1363 px éles nézetben a lista 920 px-re került a korábbi 2650 px helyett; 14 valódi parancs, külön nyitható szűrők, működő + Új parancs ablak, adatmentés nélkül.
- A szomszédos katalóguspróbákban az oszlopfejléc és a sor „Műveletek” felirata ugyanarra a tesztlokátorra illeszkedett. A sorszintre szűkített tesztet a `bfe30383bf49b293de808631e5ba89b120eae018` javítja; a 12 katalógus/UI shell próba zöld, az éles sablonok nem módosultak. A menü- és kiadási munkaterületek bejelentkezve megnyíltak; teljes v3 elfogadás továbbra sincs igazolva.
