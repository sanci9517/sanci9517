# 77.44.7.D / D-06 – A használati helytől a mentett piszkozatig

A vizsgált runtime forrása a v2/foundation c470d4b8ef2eb81dc1a65955ac5d36e4eaca31ef commit.
A módosított tests/browser/media-worker-storage.test.mjs SHA-256 értéke
`2ee24934977f633c8acf98fa629b2656da76671d0119e74a8e16e6c6e9c8c8bc`.
Az npm run test:media:storage a Worker forrásával futott, szintetikus fiókkal,
helyi Miniflare D1 és R2 tárolókkal, Node 24.19.0 és Chromium 154 alatt.

A korábbi közös teszt helyben túllépte a 240 másodpercet. A méréshez használt
hosszabb diagnosztikai futás nem része a sikeres eredménynek. A két külön
teszt saját tárolókkal, böngészővel, tesztenként 240 másodperces időkorláttal
futott. A teljes végleges futás 246,8 másodperc, 2/2 sikeres, kihagyás nélkül.
A két munkamenet között nincs közös adatbázis vagy megmaradó lejátszási állapot.

| Részleges követelmény | Helyi bizonyíték | Nyitott határ |
|---|---|---|
| RES-008 – használati helyek | A piszkozatban használt kép archiválását a Worker elutasítja. A megnyíló párbeszédablak hivatkozására kattintva az Editor a várt oldal adatait kapja, a vásznon az eredeti privát háttérkép jelenik meg. | Más forrástípusok összes hivatkozása és éles bejelentkezett útvonalak. |
| RES-009 – médiaéletciklus | A navigáció után a tárolt piszkozat, a publikált tartalom és a publikációs állapot változatlan. A publikus kép 404 marad, majd külön publikálás után az eredeti bájtok elérhetők. A teszt ellenőrzi a korábbi hivatkozás miatti tiltást és a hiányzó objektum visszaállításának elutasítását is. | A teljes visszavonási, gyorsítótár- és megőrzési mátrix. |
| RES-010 – Editor médiaválasztó | Mindkét teszt két külön webhelyet tölt fel adatokkal. A második webhely médiaazonosítói nem olvashatók az elsőn. A lista API pontos azonosítói és a betöltött kártyák egyeznek az elvárt eredménnyel. A hang- és videóválasztó kizárja az idegen fájlokat. | Független felhasználók, szerepkör-visszavonás, teljes fájltípus- és jogosultsági mátrix. |

A képfolyamat 159,8 s, a hang és videó mentése, újranyitása, külön publikálása
és lejátszása 85,1 s. Mindkét környezetben ellenőrzött a D1 integritása és a
390 px széles elrendezés. A teszt nem érintett éles adatot. A megosztott
böngészős éles ellenőrzés és a teljes 77.44.7.D elfogadás nyitott.

## Editor Core ellenőrzés

A [49159560999 GitHub Actions futás](https://github.com/sanci9517/sanci9517/actions/runs/49159560999)
a c470d4b8ef2eb81dc1a65955ac5d36e4eaca31ef commiton sikeres. Ez a korábbi,
46 hibával zárult Editor Core futás javításainak igazolása. A GitHub az eredeti
Worker-tesztet futtatta. A fent részletezett két új teszteset eredménye helyi.

Az npm run test:editor:layout helyben sikeresen befejeződött. A 101 fő és
2 kiegészítő fájl 344 tesztje átment, 0 hiba, 0 megszakítás, 0 kihagyás.
A futtató két fájl között várakozott az elkülönített Worker-tesztekre.
A korábbi [EDT-015/016 bizonyíték](editor-d06-core-regression-2026-12-13.md)
teljes böngészős és hosted CI hiánya ezzel a vizsgált SHA-ra rendeződött.
A fejlécet az editor-refresh.css pointer-events szabálya kizárja a kattintási
célpontok közül. A rétegsor kijelölését, a vászon és az Inspector egyezését
a teszt ellenőrzi. Ez nem igazolja az összes elem- és konténertípust.
