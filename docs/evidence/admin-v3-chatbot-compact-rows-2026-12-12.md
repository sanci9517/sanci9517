# SANCI Admin v3 — Parancsok és Időzítők
**49.UX.5:** megvalósított részblokk; teljes v3 elfogadás nyitott.

- Referencia a jóváhagyott v3 videó Parancsok és Időzítők munkanézete. A korábbi éles Parancstár szerkesztőmezőket nyitott minden rekordhoz. Az új első webhelyes nézetben oszlopos összefoglaló mutatja a jelölést, a valódi piszkozatparancsot, a válasz előnézetét, a nézői szerepkört és az engedélyezettséget. A sor mobilon tördelődik, a Részletek gomb nyitja a korábbi szerkesztőt. A szűrés, kijelölés, változók, duplikálás, hivatkozások, törlés, külön mentés/aktiválás és az Új parancs ablak megmarad. A sikeres kompatibilitási tájékoztató nem előzi meg a listát; igazolt kiadási akadály igen.
- Egy időzítősor lenyitás nélkül mutatja a piszkozatból vett nevet/üzenetet, az ütemezést és az engedélyezettséget. A parancsot futtató időzítő belső azonosító helyett a létező parancs nevét mutatja. Sem a böngészés, sem a nyitás nem küld Twitch-üzenetet. A szimulátor és a valós ütemezés marad a meglévő vezérlők mögött.
- A 38 Chromium-próba lefedi a billentyűs nyitást/zárást, a 320/390 px tördelést, a helyi piszkozatot, a párhuzamos második tenantot tesztadatokkal, valamint a Twitch/YouTube admin regresszióját. Ez nem fizikai telefonos vagy két valódi ügyfeles elfogadás. A korábbi provider-regresszió pontos színmintája a már meglévő grafit CSS-hez igazodott; a futás nem módosította a közös arculatot.
- A teljes v3 többi nézete nyitott. Visual Editor, publikus oldal, szolgáltató, adatmodell és adatbázisséma változatlan. D1 előellenőrzés kizárólag SELECT, 77 migráció és 0 írott sor.

## Éles ellenőrzés

- Runtime `84a175225f2fe93a6799a7aadba9a0403afafe98`, build `8a98dac2-b873-48a3-a6ff-118db61685c5` sikeres; Worker `dba6577b-83bd-4151-93ba-7a83b9f850f9`, 100% forgalom. Mindkét verziózott JS/CSS eszköz egyezett az éles forrással, health 200, anonim admin 302. A 17 tervteszt, 396 leképezés, 3 hozzáférési szerződés, typecheck és dry run PASS.
- Hitelesített asztali nézet: 14 sor, 14 mérhető válasz-előnézet, vízszintes túlcsordulás nélkül, 0 nyitott szerkesztő. Egy kiválasztott sor nyitása/zárása ellenőrizve; 3 valódi időzítőnél 3 ütemezési összefoglaló. Nem történt éles adatmentés, aktiválás vagy üzenetküldés.
