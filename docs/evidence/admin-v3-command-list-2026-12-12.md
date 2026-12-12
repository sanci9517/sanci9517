# Admin v3 — Parancstár, lista az első helyen

**49.UX.5 — részjavítás, a teljes v3 elfogadása nyitott.**

- Referencia: a jóváhagyott v3 videó 3:53-tól. Az éles, hitelesített Parancsok nézet 1363 px szélesen az Új parancs gombot 476 px-nél, a parancslistát 2650 px-nél kezdte; sablonok, import és haladó eszközök kerültek közéjük.
- A Parancstárban a keresés, az állapotszűrő és a találatszám vezeti a listát. A csoport/címke/sorrend, illetve a kötegelt műveletek külön nyílnak; a sablonok, import, haladó JSON és a fenntartott chatparancsok tájékoztatója a lista után, közvetlen ugróponttal érhető el. A meglévő mentés, próbaválasz, aktiválás és jogosultság nem változik. Nincs új adatbázis-művelet vagy Visual Editor-változás.
- A regresszió ellenőrzi a lista és a másodlagos eszközök sorrendjét, a zárt kezdőállapotot, a mobilos túlcsordulást, a szűrők és kötegelt műveletek működését, az Új parancs felugró ablakot és a szimulációt. Nem állítunk minden v3 képernyőre, fizikai mobilra vagy második valódi fiókra elfogadást.
