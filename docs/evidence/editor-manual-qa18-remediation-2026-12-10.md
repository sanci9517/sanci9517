# Visual Editor — kézi QA 18. kör, javítási és visszatesztelési napló (2026-12-10)

Forrás: tulajdonosi SANCI_Visual_Editor_tesztfuzet_18_2026-12-10.docx, 41 oldal, privát QA v98–v142. Az eredeti összesítés 379 sor: 312 PASS, 11 FAIL, 34 RÉSZLEGES, 22 BLOCKED. A FAIL tesztsorok nem azonosak az önálló hibajegyekkel. Kiinduló kód: 4173ebdce3ced883a1c631ec927ddf74ebff49cf. A forrásváltozás nem kézi PASS és nem kiadásigazolás.

| Hiba | Állapot | Kötelező visszateszt |
|---|---|---|
| W2-01 / P1 — VE-01, LAYER-06 | Kódjavítás: authored Dropdown gyermek az első details panelben mindkét rendereren; üres panel esetén megőrzött fallback. | Search és Gomb, mentés, újranyitás, nyit/zár, asztali/tablet/mobil, Undo/Redo, gyökér és Accordion kontroll. |
| W4-01 / P1 — Tooltip gyermek | Kódjavítás: a publikus renderer megőrzi a gyermekeket, a tooltip ARIA szerepkörön kívül, mint a vászon. | Szöveg és interaktív gyerek, mentés/újranyitás mindhárom méretben; tooltip hover/fókusz/érintés, Escape. |
| W3-01 / P2 — PAGE-03 | Kódjavítás: optionok beszúrása után a tényleges oldal ID explicit kiválasztása; bővített browser fixture. | Mégse esetén aktuális oldalnév, URL, kijelölés és mentetlen draft megmarad, nincs mentés vagy publikálás; párhuzamos válaszok. |
| W2-02 / UX — VE-03, CMP-01, PAL-080 | Kódjavítás: Kiválasztás badge és pontos hozzáférhető név. | Paletta és kedvenc, billentyűzet, kész szekció kiválasztása. |
| W2-04 / UX — VE-04 | OPEN: clip/ellipsis és nowrap prioritás egyértelmű Inspector súgója; line-clamp kölcsönhatás. | 160px, hosszú szó/mondat, desktop/tablet/mobile, normál/clip/ellipsis/clamp. |
| W15-01 / P2 — A11Y-04 | OPEN: sötét Adásrendbe ágyazott panel színöröklése; ne írjuk felül az explicit authored színt. | v139/v140 reprodukció, legalább 4.5:1 normál szövegkontraszt, több háttér és nézet. |
| W8-01 / P2 — SPON-01 | OPEN: szöveges felhívás szünetben kézi görgetés, folytatás; logós mód külön. | 1440/390 CSS px, egér/érintés/billentyűzet, fókusz, CTA, reduced motion. |
| W12-01 / P3 — A11Y-05 | OPEN: 240/260px menü túlcsordulás; 280/320 kontroll. | Gomb széle a viewporton belül, nincs vízszintes görgetés, Space/Escape/fókusz. |
| W13-01 / P3 | OPEN: mentés utáni egyszeri preview 409, ok nem igazolt. | Azonnali előnézet aktuális revisionnel, késői válasz, 409 hibaág, frissítés nélkül. |
| W2-03 — VE-02/CAN-08 | OPEN: 10 geometriai eltérés, nem 10 igazolt termékhiba. | v102 1440px, azonos viewport és snapshot, egyenként ok/osztályozás, fail-closed. |

## Részleges ellenőrzések (34; forrás szerinti státusz megőrzendő)
SET-03/04, VE-02/05/06/07, AUTH-01/02, PAGE-04, CAN-03/08, PAL-048–055, FORM-E2E-04, WS-03/06, A11Y-01/02/03/06/07, ANIM-01, CAR-02/03, PLAT-02, SEO-01, REL-02/04. A platform embed helyőrző és a privát Carousel kézi indulás nem automatikusan bug: a privacy/reduced-motion szerződés alapján ellenőrizendő. Rácsot szabad pozíciós elemen, timeline nagyítást és képernyőolvasót külön tesztelni. Helyi profil és cache második fiókkal, űrlap paletta hozzárendelt tesztűrlappal; SEO diff valódi publikált és draft verzióval, explicit megerősítés nélkül nincs kiadás.

## Blokkolt ellenőrzések (22)
VE-08/I18N-01: teljes lokalizáció/SEO; AUTH-03, TPL-05, TEN-01–10: elkülönített fiókok és szerepkörök; PAGE-06/07, REL-03, TPL-04: elkülönített kiadási cél; CAN-12: izolált hálózati hiba; FORM-E2E-01/02/05: elkülönített tesztvégpont. Nincs éles tesztpublikáció, valós form submission vagy OAuth módosítás. Fizikai telefon, rendszer reduced motion és 200% zoom külön kapu.

## Kiadási kapu
Nincs új teljes checkout, Node/Chromium teszt vagy Cloudflare readback ebben a körben. A négy kódjavítás célzott böngészős regresszióra vár; a QA-18 egyetlen sora sem lett PASS-ra átírva. A REL-06, 77.44.7.D, D-06 és teljes Editor OPEN / NOT CERTIFIED. A javítások nem módosítanak adatbázist, tenant-határokat vagy publikációs jogosultságot.


## Második javítási blokk — 2026-12-10
- W8-01: szöveges felhívás szüneteltetve natív vízszintes görgetésre vált; két valódi billentyűzetes görgetőgomb, folytatáskor visszaállítás, díszítő ismétlés leválasztva. A böngészős fixture bővült. Logós mód változatlan.
- W12-01: 280px alatt tördelhető fejléc, zsugorodó márka, nem zsugorodó Menü gomb; asztali megjelenés változatlan.
- W15-01: a saját sötét alapfelületű legacy Adásrend világos alapértelmezett előtérszínt kap; explicit háttér/szín megmarad. Egyedi színek kontrasztját és v139/v140-et külön kell ellenőrizni.
- W2-04: az Inspector három érintett mezőjének súgója pontosan megadja az egysoros vágás, sortörés és többsoros korlát prioritását. Meglévő stílusértékeket nem módosít.
- Az adc84474 Editor Core bukása a Twitch broadcast és channel schedule lejárt 2026-12-10 dátum-fixture-jeiből származott; a WEB-013 hibája a korábbi renderer cache-token elvárása. Tesztadat és elvárás javítva, jogosultsági kapuk változatlanok. A W13-01 és W2-03 okát ez a kör nem igazolta; OPEN. Az új regressziók futása és a production deploy/readback külön igazolandó. Egyetlen eredeti kézi QA sor sem kap új PASS-t.

## W13-01 automatizált utóellenőrzés — 2026-12-16

A két-Creator regisztrációs/Editor Chromium regresszió kiegészült az azonnali, popupot használó „Mentés és előnézet” esettel: a mentési válasz revíziója egyezik a megnyíló kötött iframe URL-jével, az iframe 200-zal a mentett tartalmat adja, a nyilvános oldal pedig publikálatlan marad. A popup-blokkolt fallback és egy előző kötés 409-es elutasítása is PASS a célzott 1/1 Worker+D1/R2+Chromium futásban. [Bizonyíték](editor-w13-immediate-save-preview-2026-12-16.md). Ez az automatizált jelenlegi viselkedést igazolja, nem a 2026-12-10-i eredeti kézi 409 gyökérokát és nem a fizikai eszközös acceptance-t; az eredeti W13-01 kézi státusz továbbra OPEN.

## W2-03 automatizált fail-closed védelem — 2026-12-18

A publikus összevetés most már csak tiszta, elmentett vászonnal indul, és a mérés közben mentési állapotot váltó munkamenet késői publikus válaszát elveti. A célzott böngészőteszt az azonos mentett pillanatképet, az eleve nem mentett állapot tiltását, a késői válasz elutasítását, a viewport-váltást és a Save/Publish hiányát ellenőrzi. Részletes forrás-, teszt- és release-bizonyíték: [Canvas/publikus összevetés tiszta pillanatképpel](editor-d06-public-parity-clean-snapshot-2026-12-18.md).

Ez megelőzi a nem azonos mentési állapotból eredő hamis eltéréslistát; nem osztályozza utólag a 2026-12-10-i v102 teszt tíz geometriai eltérését. Az eredeti W2-03 kézi státusz és a D-06 acceptance továbbra OPEN.

## W2-04 automatizált Canvas/publikus regresszió — 2026-12-18

A meglévő Inspector-súgó és `textPresentationStyle` szabály automatikus visszatesztet kapott a `tests/browser/editor-responsive-layout.test.js` és `public/editor-v2/tests/visual-effects.test.js` alatt. A Chromium 160 px-es szövegmezővel, hosszú mondattal és törhetetlen szóval ellenőrzi a normál desktop tördelést, a tablet `clip` és mobil `ellipsis` egysoros viselkedését, valamint a kétsoros clamp elsőbbségét. A három érintett Inspector-súgót a szövegkorlátozás szabályaival együtt ellenőrzi. Az eredeti teljes szöveg megmarad a vásznon, piszkozatban és publikus DOM-ban; a külön Mentés és Publikálás a 390/768/1366 px nézetek publikus számított CSS-ét is egyezteti a Canvas állapotával. [Gépi bizonyíték](editor-w2-04-text-overflow-2026-12-18.json).

A Chromium-eset **1/1 PASS**, a vizuális-effect unit teszt **12/12 PASS**, a teljes Editor Core **735/735 PASS**, a TypeScript-, plan-contract (**22/22**), kanonikus terv-, aktívpont- és 396-ID traceability ellenőrzés, valamint `git diff --check` **PASS**. Ez automatizált regresszió, nem az eredeti kézi/fizikai W2-04 acceptance; a W2-04 sor és a `77.44.7.D`, D-06, valamint a teljes Visual Editor státusza **OPEN / NOT CERTIFIED** marad. A változás teszt- és bizonyítékfájlokra korlátozódik; runtime-forrás és Worker nem változott, ezért éles kiadást ez a blokk nem igényel.

## W15-01 Adásrend színöröklési regresszió — 2026-12-18

A publikus renderer a legacy heti Adásrend világos alapértelmezett színét akkor is beállította, ha egy ős elem szerző által megadott előtérszínt örökített volna rá. A javítás az ősök feloldott színeit is figyelembe veszi; az Adásrend saját színe és a sötét felület alapértelmezett világos szövege megmarad. A böngészős fixture a színöröklést 320/700/768/1280 px-en, az explicit Adásrend-színt és az alapállapotot ellenőrzi. Az eredeti v139/v140 oldalsnapshot nem állt rendelkezésre, ezért a fixture régi modellű, reprezentatív reprodukció; nem bizonyítja az eredeti sor kézi visszatesztjét.

A célzott böngészőteszt **2/2 PASS**, az Editor Core **735/735 PASS**, az Editor privát előnézeti tesztjei **2/2 PASS**, a cache-verzió **19/19 PASS**, a tenant előnézet és fix shell **11/11 PASS**, a TypeScript és tervkapuk **PASS**. A D1 migration-ledger éles, kizárólag olvasó lekérdezése **0 írást** végzett; e változáshoz új D1 migráció nincs. Részletes bizonyíték és kiadási eredmény: [W15-01 Adásrend örökölt szín](editor-d06-w15-01-schedule-color-inheritance-2026-12-18.md). Az eredeti kézi W15-01 sor továbbra **OPEN**; a `77.44.7.D`, D-06 és a Visual Editor **OPEN / NOT CERTIFIED**.

## W12-01 keskeny menü billentyűzetes regresszió — 2026-12-18

A 240/260/280/320 CSS px-es Editor shell-teszt most Space-szel nyitja és Escape-pel zárja a Továbbiak menüt; a teljes menüdoboz a viewporton belül marad, nincs vízszintes oldal-túlcsordulás, a fókusz pedig Escape után visszatér a triggerre. Az érintett `editor-layout.test.js` teljes tesztfájlja a négy célmérettel **5/5 PASS**, a shell geometriai audit natív, 125% és 150% effektív nagyítás alatt is futott. [Részletes bizonyíték](editor-w12-narrow-menu-keyboard-2026-12-18.md). Ez automatizált, emulált Chromium ellenőrzés; az eredeti W12-01 kézi/fizikai QA sor és a teljes D-06 elfogadás **OPEN / NOT CERTIFIED** marad. Runtime és Worker nem változott.
