# SANCI: asztali dizájn- és marketingaudit

## Hol veszett el a látogató?

A főoldal három egymás melletti kártyával indult: az egyetlen rögtön lejátszható repülőrajtot egy naplóbejegyzéssel és egy külső archívummal azonos rangon mutatta. A Videók oldalon ugyanez a klip csak a csatornaválasztó után jött. Az Adásrendben a nagy kép és szöveg kitolta a heti beosztást. Az Együttműködés kapcsolati pontját több képernyőnyivel mélyebben kellett megkeresni. Nagy kijelzőn a fejezetcímek és a kártyák eltérő méretaránya az egyes oldalakon más ritmust adott.

## Referenciák és a SANCI-döntés

| Referencia | Megfigyelés | SANCI-döntés |
| --- | --- | --- |
| [Avid is Odd](https://avidisodd.hu/) | A kezdőlapon az aktuális anyagok szerkesztett „Legújabb” blokkban jelennek meg, valódi videócímekkel. | A klip az első tartalom; az Adások és a Napló egyetlen billentyűzettel is használható váltóba kerül. Nem másolunk grafikát vagy közönségszámot. |
| [TheVR](https://thevr.hu/) | A néző már a nyitóoldalon lát külön következő adásjelzést, a teljes menetrend külön céloldal. | Marad a következő adás külön kártyája; az Adásrend elején ugrás a tényleges heti beosztásra. A háttérkép megkülönbözteti az aktív adáshirdetést és az üres állapotot. |
| [CohhCarnage](https://cohhlinks.com/) | A nézés, a közösség és a támogatás külön látogatói szándékokat szolgál. | A csatornasáv a kiemelés után jön, nem szorítja ki. A Shop, a közösségi programok és a partnerek nem kerülnek egyetlen vegyes első blokkba. |
| [100 Thieves](https://100thieves.com/pages/creators) | A kereskedelmi, tartalmi és alkotói utak külön megjelenést kapnak. | A Shop saját termékrácsa asztali gépen négyoszlopos; a partneroldalon első képernyős megkeresés és külön formátumpéldák. Nincs imitált készlet, vásárlás, partnerség vagy nézettség. |

## Hatókör és ellenőrzés

- Közös PC-s méret- és tördelési szabályok mind a 30 publikus oldalon; külön megjelenés a menetrendhez, videóhoz, közösségi programhoz, Naplóhoz, együttműködéshez és Shophoz. A meglévő lenyíló, lapos ikonmenü megmaradt.
- Videók: valós kiemelés a csatornaválasztó előtt. A YouTube és TikTok továbbra is két külön oldal, működő hivatalos kimenő linkekkel; új integráció nem indult. A YouTube vízszintes fülkezelése és a lejátszó natív vezérlői megmaradtak.
- Az elsődleges gomb asztali Chrome-ban másik fülről is visszahozza a kiemelt klipet. Nyíl, böngésző-vissza, reduced-motion CSS és közvetlen platformlink; a főoldali kártyában nincs autoplay. A főoldalnak valós magyar kereső- és megosztási leírása lett.
- 28 célzott publikus teszt, TypeScript, 17 tervszerződés-ellenőrzés és a 396 forrástérkép helyben sikeres. A 30 oldalhoz közös Chrome-asztali szélességi ellenőrzés, plusz 320/768/1024/1920 px főoldal; a Shop nyolc terméke, a menetrend ugrólinkje és a partneri megkeresés külön ellenőrizve. Kiadás előtt D1 SELECT: 40 olvasott, 0 módosított sor. Adat-, fiók-, Admin- és Visual Editor-módosítás nincs.
- Nyitott: valódi YouTube/TikTok-feed és több saját tartalom. A kialakítás felületet és útvonalakat javít, nem igazol közönségnövekedést.

## Éles visszaellenőrzés

- Runtime: `32fe8f9f7efe1def48dd04be363a2f0c7ab484e5`, ellenőrzött tree `39c072f5f4d45a51507f15f73239600f9343faaa`. A Workers Builds rekordja stopped, a Workers deployment API viszont a `dfc1c179-b0cd-4b63-b1d3-e31b3d0855af` kiadást és `35da7c6b-a124-4023-a170-25011237bb38` verziót mutatja 100% forgalommal, 16:51:14 UTC-tól. Nem indult ismételt kiadás.
- 33/33 egyező SHA-256: mind a 30 publikus HTML, valamint a három módosított CSS/JS eszköz. Health 200. Éles Chrome: fül és főoldali klipgomb, 6,088 mp-es WebM tényleges lejátszás, 13:00-s következő adás, működő TikTok-cél, 1348 CSS px-nél nincs vízszintes túlfutás. A staged belső auditban 1512 link-, fragment- és ikonhivatkozás, 0 hiba.
- A F0 alapellenőrzés, a kanonikus terv, az aktív tervpont, Twitch integráció és a production source smoke sikeres. A jelentés nem állít teljes Visual Editor-elfogadást.
