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

### Éles forrásellenőrzés és további browser CI, 2026-12-09

- Cloudflare Workers deployments read-only API: `sanci9517-streamer-brand`, 2026-12-09 19:56:53 UTC, deployment `0c0b030c-c2c9-4f65-b406-46fd27445aa0`, version `240ad605-fc67-475e-9e47-9d7e99e46c08`, 100% traffic.
- Production Worker source smoke workflow [48391677714](https://github.com/sanci9517/sanci9517/actions/runs/48391677714), checked-out source `1c2769a553ed834d803193306a94966bbaf91a32`: SUCCESS; 19:57:17 UTC live /api/health HTTP 200 and checked public source SHA-256 match. This is a read-only deployment/source verification, not authenticated production editor E2E.
- Editor Core Test [48391837132](https://github.com/sanci9517/sanci9517/actions/runs/48391837132): typecheck, core, Chromium installation, admin navigation/mobile browser regressions, forms schema/routes, forms Inspector/publication/public-page Chromium regressions, offline ledger, private R2 API, public showcase unit/browser all SUCCESS at inspection. Isolated real Worker media upload was still in progress; Editor browser layout step (including two-tab save recovery and local recovery account isolation) had not yet run.
- Physical phone and actual second production creator login remain OPEN; emulated viewport and isolated fixture are not proof of actual-device or real-account acceptance. No production content mutation or additional deployment performed by this read-only verification.

## Flex/Grid beszúrási QA — 2026-12-09

Felhasználói böngészős beszámoló: új Flex és Grid blokk normál blokként indul, saját Inspector beállítások csak kézi display váltás után jelennek meg. Átváltás után a kipróbált értékek mentés és újranyitás után működtek. Tabletes háttér, szegély és túlcsordulás a mentett látogatói előnézettel egyezett. Publikálás nem történt, kézi QA még folyamatban.

- 7be39ab876716b422dfbfe572590a9bfcf94a6a4: új Flex/Grid node saját display módot kap a központi element.add parancsban, ha nincs explicit display. Régi Page Model és explicit érték változatlan.
- c2ef862079b07959686d3213154cabc08dcc35f3, f6b1c26e996d2d7d0d101fa09a3737177a2397f5, 134edde2e834f7ddda098b6cd986ce86c72e671a: cache closure frissítése.
- edeaf523907512d7dbcfef9aab62bbd3bf214307: unit regresszió minden nézet, serializálás/újranyitás, explicit override és normál container.
- 50422bd8ae2dd7e49f72b1a291dc2ef156d5fdca: külön Chromium palette→Inspector→Save→reload teszt, nem publikál.
- F0 baseline workflow [48402571273](https://github.com/sanci9517/sanci9517/actions/runs/48402571273) SUCCESS; új Flex/Grid test PASS, Editor fő Node tesztblokk 724/724 PASS. Editor Core Test 48402571350 core step SUCCESS. Az új böngészős teszt futása és éles forrásellenőrzés még nem igazolt a rögzítéskor.

## Második kézi visszateszt: Flex/Grid PASS, gomb/táblázat/idővonal — 2026-12-09

Felhasználó által jelentett éles browser QA: Flex/Grid a saját módjában indul és saját beállításai azonnal elérhetők (PASS). Fordított római listaszámozás; táblázat cella-, sor-, oszlopműveletek és mindkét rendezési irány (mentett látogatói előnézet PASS). Közös animáció lejátszás/szünet PASS. Próbaoldal visszaállítva, publikálás nem történt, teljes kézi QA még OPEN.

Három reprodukált hiba javítása, forráscommitok:
- `0286370bb78e201636bde785a33a2a2c7b7a7cd9`: hivatkozás törlésekor/beírásakor csak a gomb interakciós panelje épül újra, a fókuszált URL-mező, IME és más mezők megmaradnak.
- `2deebdaeba462c69b4b7003775fc0b0673fd1b55`: új authored table hiányzó rows esetén [['']] kezdeti érvényes téglalap; szándékosan megadott rows nem íródik felül. Üres tartalom továbbra sem publikálható.
- `1f3b04a1ca78567418f83f148e8a72e19045938c`: közös idővonal a scrollport tényleges belső szélességéhez viszonyítva 1/2/4/8× pixeles sávot kap; ResizeObserver, maxWidth feloldás és cleanup. A nagyítás nem változtatja az időmodellt vagy a dokumentumot.
- Cache-verzió: `20261209-editor-qa-round2-v1`; regressziók: 87f0feb, 64ebdd3, c374efa, 9c47f9a, 0c0894b, d423aff (valós sávgeometria, gomb live inspector, üres tábla palettából/cella/oszlop, unit és publikációs gate).

CI: első futás 48406239894 az előző százalékos inline-width mock elvárás miatt FAIL; a mockot pixeles scrollport modellre frissítettük. [F0 baseline 48406394398](https://github.com/sanci9517/sanci9517/actions/runs/48406394398) SUCCESS, fő Editor blokk 725/725 PASS (blank table és shared timeline controller is). Az utólag hozzáadott browser/publikációs regressziók pontos head-jének CI-je még nem lezárt; [Editor Core 48406677267](https://github.com/sanci9517/sanci9517/actions/runs/48406677267), [production source smoke 48406677453](https://github.com/sanci9517/sanci9517/actions/runs/48406677453). A három új javítás éles, hitelesített kézi elfogadása OPEN. E körben production tartalomírás nem történt.

## Média és nyolc widget kézi QA — 2026-12-09

Felhasználó által jelentett browser QA mentéssel, újranyitással, privát előnézettel:
- Kép: leírás, képaláírás, illesztés, kivágás megmaradt (PASS).
- Médiatári videó: borítókép betöltése, kézi indítás és megállítás PASS; automatikus indítás NOT VERIFIED.
- Hang: nincs alkalmas tesztfájl a Médiatárban (BLOCKED).
- Twitch és közösségi blokkok renderelése PASS; élő adatlekérés/chat kapcsolat nem tesztelt, privát előnézet szándékosan nem kapcsolódik (OPEN).
- Szöveges szponzorációs felhívás mozgása és Kapcsolat célja PASS; megállító vezérlő láthatósága FAIL.
- Próbaoldal visszaállítva, publikálás nem történt, kézi teljes elfogadás OPEN.

Javítás a v2/foundation ágon:
- 163ee99769439bacab5c9284253f3de0857cab58: az existing native checkbox / label pause vezérlő jól látható kerettel, explicit checkbox megjelenítéssel, 44px érintési cél és fókuszjelzéssel. A dekoratív sáv hover és a CTA fókusz továbbra is szüneteltet; a pause kapcsoló fókusza nem akadályozza a folytatást. Reduced motion statikus; nincs új JS vagy élő lekérés.
- 6c1910469e6ff021b0c50dc232f5752707042a33, d7c55afb3d7df42ad6285d94c2fa5690c217b958, b8add8f6b9a570ce61cbfdcca53a88cb983d55ed: Editor/public CSS cache release `20261209-sponsor-pause-v1` és pontos tesztelvárás.
- fe9f8f96e1f41fbae43d3dcc45b1972cfbd9d1c5: Chromium regresszió valódi authored visitor/preview markup és stylesheet fixture, 1366px keyboard és 390px touch; látható checkbox, 44px cél, pause/resume megtartott fókusznál, CTA href, reduced motion. Nem bejelentkezett production QA.
- [F0 baseline 48417712579](https://github.com/sanci9517/sanci9517/actions/runs/48417712579), [Editor Core 48417712537](https://github.com/sanci9517/sanci9517/actions/runs/48417712537): ellenőrzés folyamatban a rögzítéskor. Éles javítás visszaellenőrzése OPEN; nem írtunk production tartalmat.

## Hátralévő elfogadási próbák — 2026-12-09

A felhasználó beszámolója szerint a mobilos böngésző-előnézet tesztelve; a fizikai telefonos működés és a Twitch-widgetek valódi élő adatokkal történő próbája még nyitott. A két külön valódi alkotói fiók tesztje szándékosan kimaradt a kézi QA-ból; nem PASS, hanem EXCLUDED/NOT RUN.

A forrás ellenőrzése: a privát preview szándékosan hálózat-inert a Twitch feed/chat/live widgeteknél. Nyilvános, megfelelően konfigurált és publikált oldalon, a látogatói aktiválási szabályok mellett kell az élő adatot és a chat működését igazolni. Élő adás hiányában az offline/not_listed állapot igazolható, a valós live nézőszám nem. A publikus lekérések jelenleg ebből a chatből nem elérhetők; nem áll rendelkezésre hitelesített produkciós böngésző-munkamenet vagy fizikai készülék. Nem publikáltunk próbaoldalt, nem kapcsoltuk ki a privát előnézet védelmét, nem küldtünk Twitch chat üzenetet.

Automatikus bizonyíték: [Twitch Integration Check 48417712492](https://github.com/sanci9517/sanci9517/actions/runs/48417712492) SUCCESS: OAuth, site ownership, expanded Helix, chatbot foundation/storage, célzott Twitch/managed-chatbot Chromium és izolált Worker/D1 integrációs lépések. [Editor Core 48417712537](https://github.com/sanci9517/sanci9517/actions/runs/48417712537): Admin navigation/mobile browser regressions SUCCESS, teljes layout még fut. Ezek nem helyettesítik a valódi Twitch-adatot vagy a fizikai készülékpróbát. A korábbi [production source smoke 48406677453](https://github.com/sanci9517/sanci9517/actions/runs/48406677453) SUCCESS (forrás-egyezés, health 200; nem az új szponzor CSS kiadás igazolása).

## Újabb kézi QA beszámoló — 2026-12-10

Felhasználó által jelentett PASS: komponensváltozat létrehozás/visszaállítás, rétegcsoportosítás/bontás, tömeges szöveg/kép csere, carousel kézi Play utáni léptetés és megállás az utolsó dián. Carousel automatikus publikus indulás NOT VERIFIED; privát előnézetben szándékosan manuális. Szöveges felhívás: mozgás PASS, szünetvezérlő láthatósága FAIL mindkét előnézetben. Logós sponsor lista NOT VERIFIED. Piszkozat visszaállítva, tesztkomponensek archiválva, nincs publikálás; teljes kézi elfogadás OPEN.

Utójavítás: külön, a mozgó szalagon kívüli natív gomb, látható szünet/folytatás felirat, aria-pressed, minimum 44px cél, explicit JS inicializálásig álló animáció. Csökkentett mozgás esetén statikus. A logós sáv vezérlői és carousel szerződés változatlan. Teljes publikus renderer + privát előnézet fixture (desktop/mobile) regresszió hozzáadva; teszt/deploy eredmény még nem igazolt.
