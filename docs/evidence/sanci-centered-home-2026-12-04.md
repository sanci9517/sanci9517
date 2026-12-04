# SANCI: középre zárt főoldal és ikonos menü (2026-12-04)

Aktív szakasz: SANCI DARK DEPTH P02/P03, QA-005, WEB-010, WEB-015. Ez a publikus felület javítása, nem a teljes Visual Editor elfogadása.

- A „Sanci” nyitóblokk, az első tartalmi helyre került következő adás, a két csatornakiemelés és az együttműködési sáv közös, középre zárt keretbe kerültek. A főoldalról kikerült a Twitch-klip, a Twitch-aloldalon megmaradt. Az Adásrend üres állapota a Twitch-aloldalra mutat, nem a megszűnt főoldali klipre.
- A YouTube és a TikTok kiemelése a hivatalos profilra mutat, amíg nincs integráció és valódi kiválasztott videó. A szponzorsáv kézírásos feliratot és diszkrét fényanimációt használ, logók vagy kitalált partnerek nélkül; reduced motion esetén nincs animáció.
- A közös lenyíló menü egyoszlopos, 9 ikonos, feliratos sorral. Az első kettő Adásrend és Shop. A főoldali Menü mellé került a meglévő Twitch-adatból frissülő, nem kattintható jelzés. API-hiba/elavult adat nem ad hamis Offline jelzést. A Twitch saját oldalának meglévő külön visszajelzése változatlan.
- Chrome: 320/390/768/1024/1440/1920 px keret (305/375/753/1009/1425/1905 CSS px). Középvonal és az azonos szakaszszélek eltérése < 1 CSS px. Nem volt vízszintes túlfutás. A menü ARIA neve, mind a kilenc ikon, egyoszlopos törés, első két menüelem és az Escape ellenőrizve. Mobilon a keskeny fejlécben státuszpont, szöveges képernyőolvasó-címkével.
- Célzott tesztek 34/34, TypeScript, tervszerződés 17/17, 396 követési bejegyzés, SELECT-only migration ledger 40 sor/0 írás. A Twitch Élő/Offline/ismeretlen állapot tesztadatokkal is ellenőrizve. Wrangler safe dry run PASS. Új függőség, költség, integráció, jogosultság- vagy adatbázis-változás nincs.

## Éles visszaellenőrzés

- Runtime 465771acc4ddb96eef8f61056c342b10f9523d75 (tree 7afdb39e6ebc31b26109b34babfda7bda8ae62dc), Workers Builds 173ab93e-0adb-4a04-b04a-3836106f62a7, outcome success. Worker deployment 2c911f6d-ef34-49c1-95bf-e89ba9935298, version 18a4fc9c-4eba-49ad-a703-d574f53b04b4 100% (2026-12-04T17:45:42.587251Z).
- 32/32 éles SHA-256 egyezés: 29 oldaldokumentum és 3 módosított eszköz. Health OK. Éles Chrome: egyetlen oszlop, 9 ikonos sor, Adásrend majd Shop, valódi Offline állapot, következő adás 13:00, Twitch-videó nélkül, helyes csatorna- és együttműködési linkek.
- Távoli: kanonikus terv és aktív pont, F0, Twitch, production source smoke PASS; a teljes Editor Core futás még folyamatban volt, az Editor teljes elfogadását nem állítjuk.
