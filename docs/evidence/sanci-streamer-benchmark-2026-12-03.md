# SANCI DARK DEPTH: részletes streameroldal-audit
2026. december 3. · Dizájn, tartalom, marketing és látogatói útvonalak

## Vezetői összefoglaló

A SANCI már vizuálisan felismerhető: az eredeti embléma, a kézírásos aláírás, a sötét grafit és a vörös hangsúly jó alap. A szűk keresztmetszet most a tartalom felfedezése és frissessége. A főoldal az audit elején megmutatta, **hol található Sanci**, de nem adott kézzelfogható választ arra, **miért nézzek bele éppen most**. Az állapotlekérdezés és a három platform külön oldala jó alap, de egy linkgyűjtemény nem helyettesíti a gondosan kiválasztott tartalmat.

A javítás sorrendje ezért: **legyen azonnal valami megnézhető → legyen egyszerű visszatérni → csak utána érdemes több animációval és több kategóriával bővíteni**. A főoldali első élményt ebben a körben javítottam; a többi alábbi javaslat nem kész funkció.

## Mit mutatnak a referenciaoldalak?

| Referencia | Ellenőrzött minta | Mit érdemes átvenni, és mit nem |
|---|---|---|
| [TheVR főoldal](https://thevr.hu/) és [Végigjátszások](https://thevr.hu/thevrapps/VOD/index.php) | Az élő és következő adás külön helyet kap. A sorozatszerű visszanézések önálló, műfajjal és státusszal böngészhető gyűjteményben élnek. | Egyértelmű adásrend és visszanézési út. A teljes archívum-szűrés csak akkor éri meg, ha a SANCI-n már van hozzá elég saját videó. |
| [CohhCarnage központja](https://cohhlinks.com/) és [VOD-archívuma](https://vodchat.cohhilition.com/) | Egy erős Twitch-belépő után külön nézés, közösség és támogatás. A VOD-oknál játék szerint is el lehet indulni. | Minden gomb mondja meg, mit kap a látogató; ne legyen a közösség és a nézés ugyanabban a listában. Az ő linkmennyiségét, számait és ritmusát nem kell átvenni. |
| [Pokimane nyilvános profiloldala](https://linktr.ee/poki) | A platformlista előtt egy konkrét videót ajánl. | Megnevezett, ténylegesen megnézhető első tartalom. A SANCI-ajánló válogatott tartalom, nem „legfrissebb”, amíg ezt nem garantálja adatforrás. |
| [Nessaj mercholdala](https://nessaj.hu/) és [AvidIsOdd saját Kick-csatornája](https://kick.com/avidisodd) | A kereskedelmi felület külön útvonal. Avid aktuális honlapját nem tudtam közvetlenül ellenőrizni; a korábbi képernyőképek a külön rövidvideós és menetrendi nézethez használhatók referenciának. | A kapucnis SANCI-utalás lehet rejtett vizuális jutalom. Nem kell bolt, ár vagy rendelési gomb, amíg nincs valós termék. Az aktuális Avid-animációkról nem teszek állítást. |

Ezek struktúrák és szerkesztési minták, nem százalékos bizonyítékok. Nincs adatunk arról, hogy náluk melyik megoldás mennyivel növelte a kattintást, vagy hogyan teljesít majd a SANCI-n.

## Oldalankénti audit és következő döntés

| Oldal | Ami már működik | Korlát és javasolt következő lépés |
|---|---|---|
| Főoldal | „Egy kör még.”, saját nyitóvizuál és aláírás, Twitch és Adásrend már a nyitásnál | A nyitás után legyen meg az első konkrét élmény. **Elkészült:** „Kezdd itt.”, egy hatmásodperces Fortnite-klippel és egy duós olvasnivalóval. A három csatorna és a közösség továbbra is külön fejezet. |
| Twitch | Valódi, kattintásra lekérhető állapot, két tényleges Fortnite-klip és hivatalos archívumlink | A „Fortnite: Slow” és a gombok általános feliratai kevés támpontot adnak. A következő szerkesztési körben csak a ténylegesen végignézett klipek kapjanak magyar, konkrét címet és szituációt. Élő adás nélkül legyen egyértelműen látható, merre tovább. |
| YouTube | Videók, Shorts és teljes adások külön lapfülön | Jelenleg a lapfülek a YouTube megfelelő részére visznek. A bekötés után típusonként legalább egy valódi válogatott kezdőtartalom kell; addig ne legyen üres lejátszó vagy kitalált kártya. Kis áttűnés jelezheti a kategóriaváltást, a fókusz maradjon meg. |
| TikTok | Külön oldal, álló formátumú vizuál és valós profilútvonal | Tényleges videó és automatikus kiemelés még hiányzik. A bekötés után a 9:16 kiemelés legyen az oldal fő eleme; ha nincs ellenőrzött adat, maradjon a profillink. |
| Adásrend | Heti naptár, archívumlink és külön Twitch-menetrend. Az ellenőrzött héten nem volt meghirdetett nyilvános adás. | Az üres héten a látogató ne zsákutcát kapjon: jelezze az oldal, hogy nincs meghirdetett időpont, és mutasson kézzelfogható visszanézhető alternatívát. Nem adunk meg kitalált időpontot vagy visszaszámlálót. |
| Napló | Hét saját írás, témaszűrés, az újabb cikkekben kapcsolódó olvasnivaló | Ez a platformoktól független saját tartalom. Folytatni érdemes konkrét próbahelyzetekkel (meccsvisszanézés, vágás, stream-munkafolyamat), nem általános hírszövegekkel. A „Napló” név legyen egységes a böngésző címében és a navigációban is. |
| Közösség | Valós Discord-meghívó és három kérdésből álló belépési útmutató | A második értéke a csatlakozás utáni eligazítás legyen: első csatorna, játéktárs-keresés, értesítések beállítása. Konkrét csatornanevet csak ellenőrzés után írjunk ki. |
| Rólam | Rövid, közvetlen bemutatkozás, link az adáshoz és a Naplóhoz | Egy konkrét alkotói döntés vagy kedvenc adásformátum jobban megmarad, mint még egy bekezdés általános bemutatkozás. Ide illik egy későbbi diszkrét merch-utalás, nem a főmenübe. |
| Együttműködés, Kapcsolat | Külön partnerút („közös adás”, „szerkesztett videó”) és külön elérhetőség. | Következő: egy valós munkaminta és egy rövid partneri teendőlista. Nézettség, együttműködés vagy más referenciák csak ellenőrzött adatokkal. A Kapcsolat maradjon rövid és egyértelmű. |
| Merch | Nincs a főmenüben, a korábbi oldal nem lett törölve. | A rejtett teasernél a jóváhagyott kapucnis kép és rövid szöveg elég. A jóváhagyott kép nyilvános cseréjét ebben a körben nem végeztem el. |

## Mozgás, olvashatóság és sikerfeltételek

- **Márkajel:** az egyszeri kézírásos aláírás maradjon az első találkozás emlékezetes része. Nem szükséges minden kártyára új animáció.
- **Visszajelzés:** a megnyitott menü, az aktív videófül és a fókuszált kártya változzon egyértelműen. A „Kezdd itt.” kártyái kis elmozdulást használnak a blokk megérkezésekor, de a tartalom scroll-animáció nélkül is olvasható. A mozgáscsökkentett mód nem rejti el a tartalmat. [W3C: csökkentett mozgás](https://www.w3.org/WAI/WCAG22/Techniques/css/C39), [Chrome: animációs teljesítmény](https://web.dev/articles/animations-guide).
- **Videó:** ne induljon magától, ne tegye kötelezővé az iframe-et. A főoldali ajánló lokális borítót használ, a választás a nézőé. A Twitch, YouTube és TikTok külön út maradt.
- **Első gyakorlati ellenőrzés:** egy új látogató telefonon menünyitás nélkül megtalálja a klipet, az adásrendet és a Naplóból kiemelt írást. Egy visszatérő látogató megtalálja az élő adást vagy a visszanézési utat. Egy lehetséges partner érti, milyen megkeresésre kap választ.
- **Későbbi mérés:** érdemes külön figyelni a főoldali klipmegnyitást, az Adásrend megnyitását és a Discord-belépőre kattintást. Ezek a weboldal útvonalát mérik, nem igazolnak Twitch-követést vagy Discord-csatlakozást. Új követőkódot nem telepítettem.
- **Korlát:** a publikus dokumentumokból 11 oldal szerkezetét néztem végig, és 390 px-en ellenőriztem a renderelt szerkezetet. Az új blokk 320/390/768/1280 px-en és csökkentett mozgással is átment a böngészős próbán. Ez nem fizikai telefonos elfogadási teszt, nem teljes akadálymentességi audit, és nem látogatottságmérés.

Az első prioritás elkészült. A következő legjobb befektetés a Twitch-klipek és az Adásrend üres állapotának tartalmi pontosítása; utána a két videós integráció, amint a kapcsolatok készen vannak.

## Kiadási jegyzet

A főoldali natív, szerkeszthető ajánló mentése és publikálása külön lépésben történt. A kártyák a filmes nyitókép után, a három csatorna és a közösségi rész előtt jelennek meg. A valódi klip lokális borítója betöltött; az olvasnivaló linkjét élő oldalon megnyitottam; a két eredeti nyitógomb és az aláírás megmaradt. Új külső beágyazás és automatikus videólejátszás nincs. Csatornaintegrációt nem módosítottam.

- Hatókör: DSN-008–018 / publikus főoldali belépő. A teljes márkaoldal elfogadási kapuja továbbra is nyitott.
- Fejlesztői ág: `v2/foundation`; futtatási commit `af1a8f747d95bb96cc0a24a83bb86b1dae80af42`. Cloudflare build `bdc43b5d-48f5-46fb-b2de-053c8b4327de` sikeres; deployment `81fa3dc4-1a42-4770-a11f-1fe535e59640`, Worker `87881c1f-c28f-4894-b957-fa87713336b7` 100%.
- PASS: typecheck, brand (11), showcase (11), tenant navigation (3), native polish (7), migration gate, Git diff check, Wrangler dry run, 16 natív elem szerkesztői szerződése. Pontos éles asset-egyezés, Worker és D1 health rendben. SELECT-only D1 preflight: nincs írás vagy migráció. Új költés nem történt.
