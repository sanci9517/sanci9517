# Visual Editor kézi próbák összesített eredménye — 2026-12-10

Ez a bizonyíték a tulajdonostól kapott, Chromiumban és privát QA-oldalon végzett kézi tesztlista eredményeit őrzi meg. A forrásmelléklet SHA-256 értéke: `acfd56be9030f9d3a25aae6bdd53d0ee6398a8524a3c9c1e9daa6db1d43b68a5`.

## Rögzített eredmény

- 81 palettaelem beszúrása/visszavonása; 23 gyári szekció beszúrása/visszavonása; 14 űrlapmező-típus; 154/154 ismert Inspector-mező módosítása és visszaolvasása. Ez a felhasználó által jelentett kézi próba, nem önálló gépi újrafuttatás, nem teljes értékkombinációs lefedettség és nem teljes Editor-elfogadás.
- Külön kézi műveletek (piszkozat, konfliktus, archiválás, rétegek, vászon, profil, komponensek, sablon, navigáció, űrlap, szponzor) a forrásnapló 5. fejezetében vannak felsorolva. A tesztoldal újratöltés után a 82. verzión maradt; Publish nem történt.
- Javítandó/újraellenőrizendő tételek: **VE-01** Dropdown-gyerekek eltűnése (igazolt hiba); **VE-02** 1440 px-es Canvas/látogatói eltérések (vizsgálandó, nem igazolt renderhiba); **VE-03** komponens-könyvtár „Beszúrható” felirata (igazolt szövegezési hiba); **VE-04** `white-space` és `text-overflow` ütközése (igazolt beállítási ütközés, a javítási UX még eldöntendő). Mind a négy nyitott.
- Külön végponttól végpontig nyitott marad: Carousel első automatikus indulása; eltérő nevű profil importja; teljes többnyelvű és SEO-folyamat; gyári szekciók belső interakciói; valódi platformadatok. Kihagyott: videó automatikus indítása, hang, valódi Twitch-adat/chat, fizikai telefon, második felhasználó.
- A feljegyzés nem módosítja a kanonikus terv kurzorát: `77.44 / WEB-011 → 77.44.7.D`; `77.44.7.D`, D-06/D és a teljes Visual Editor **OPEN / NOT CERTIFIED**. A teljes kézi/fizikai acceptance a teljes Editor végső kapujára halasztott.

## Tulajdonosi forrásnapló

## SANCI Visual Editor v2 – szerkesztési próba és teljes javítási lista

**2026. december 10. · Chromium · privát QA-oldal**

## Javítható és visszatesztelendő feladatok

| Azonosító | Prioritás | Állapot | Teendő és elfogadási feltétel |
| --- | --- | --- | --- |
| VE-01 | P1 | Igazolt látogatói hiba | **Dropdown-gyerekek megjelenítése.** Search és Gomb mentés után a rétegfában látszik, a megnyitott Dropdownban asztali, tablet- és mobilnézetben eltűnik. Jelenjenek meg, vagy legyen a beszúrás/másolás egyértelműen tiltva és a meglévő gyerekek megmenthetők. Az Accordion és a főszint maradjon működő kontroll. |
| VE-02 | P2 | Vizsgálandó, nem igazolt renderhiba | **Vászon és látogatói méretek.** Az összevetés 1440 px-en 10 eltérést jelzett. Ismétlés azonos tartalommal, kerettel és nézetmérettel; csak a fennmaradó, látogatót tényleg érintő eltéréseket javítsuk. |
| VE-03 | P3 | Igazolt feliratozási eltérés | **Komponens bejegyzése.** A „Beszúrható” gomb a könyvtárat nyitja. Legyen „Válassz komponenst” vagy azonos jelentésű kezelőszöveg, ne ígérjen azonnali beszúrást. |
| VE-04 | P2 | Igazolt beállítási ütközés; UX / prioritás eldöntendő | **Sortörés és hosszú sor levágása.** Két azonos típusú szövegelem kontrollpróbáján: a mentett `white-space: normal` önmagában ténylegesen `normal`; ugyanaz `text-overflow: clip` mellett a látogatói elemben `nowrap` lesz. A szerkesztő mindkettőt saját értékként mutatja. Jelezze, hogy a levágás felülírja a tördelést, vagy tegye választássá az egysoros levágást és a sortörést. Visszateszt: nincs levágás, clip, ellipsis, hosszú szöveg és több eszközszélesség. |

## Az új szerkesztési próba

- **154/154 ismert Inspector-mezőn** módosítottam legalább egy szerkeszthető értéket, majd visszaolvastam. 117 a Gomb beállításaiban, 35 további a Flex/Grid konténerek, a megfelelő gyerekeik és a sima szöveg saját paneljein, 2 a szöveg és a hivatkozás mezőjében. Ez nem jelenti azt, hogy minden választható érték-kombinációt, minden elemtípuson, három nézetben kipróbáltam.
- A 117 viselkedéséhez nem mentettem tömegesen egymással ütköző értékeket. Külön mentett és újranyitott próbával igazoltam a szöveget, a linket és a reszponzív öröklést. A 240 px-es tablet beállítást a telefonra másoltam, majd a telefon saját értékét töröltem: a telefon ezután a tablet 240 px-ét örökölte. Az asztali nézetben 0 px maradt.
- **Egyedi elem:** munkameneten belüli saját blokk mentése után a palettagomb elérhetővé vált, és független másolatot szúrt be. A próba mentés nélkül került elvetésre.
- A korábban ellenőrzött 81 katalógustétel, 23 gyári minta és 14 űrlapmező a mellékletben tételesen szerepel. A korábbi 154 mezős gépi vizsgálat elkülönített bizonyíték, nem a mostani kézi kattintások helyettesítője.
- Nem publikáltam. A tesztoldal eredeti tartalmát újratöltés után a 82. verzión ellenőriztem.

**Még külön végponttól végpontig igazolandó:** képlapozó magától való első indulása, eltérő nevű munkaterület-profil sikeres importja, a teljes többnyelvű és SEO-folyamat, az összes gyári minta saját interakciói és a valódi platformadatok. A megbeszélt kihagyások: automatikus videóindítás, hanglejátszás, élő Twitch-adat/chat, fizikai telefon, második felhasználó.

## 2. Alapkatalógus – 81 tétel

| # | Kategória | Elem | Böngészős eredmény | További igazolás / határ |
| --- | --- | --- | --- | --- |
| 1 | Layout | Section | Beszúrtam, visszavontam | — |
| 2 | Layout | Container | Beszúrtam, visszavontam | — |
| 3 | Layout | Stack | Beszúrtam, visszavontam | — |
| 4 | Layout | Group | Beszúrtam, visszavontam | — |
| 5 | Layout | Row | Beszúrtam, visszavontam | — |
| 6 | Layout | Columns | Beszúrtam, visszavontam | — |
| 7 | Layout | Flex | Beszúrtam, visszavontam | A beállítócsoport javítását is visszateszteltem. |
| 8 | Layout | Grid | Beszúrtam, visszavontam | A beállítócsoport javítását is visszateszteltem. |
| 9 | Layout | Slot | Beszúrtam, visszavontam | — |
| 10 | Layout | Spacer | Beszúrtam, visszavontam | — |
| 11 | Layout | Divider | Beszúrtam, visszavontam | — |
| 12 | Layout | Panel | Beszúrtam, visszavontam | — |
| 13 | Layout | Overlay | Beszúrtam, visszavontam | — |
| 14 | Layout | Absolute | Beszúrtam, visszavontam | — |
| 15 | Layout | Sticky | Beszúrtam, visszavontam | — |
| 16 | Szöveg | Heading | Beszúrtam, visszavontam | — |
| 17 | Szöveg | Szöveg | Beszúrtam, visszavontam | — |
| 18 | Szöveg | Rich Text | Beszúrtam, visszavontam | Szövegcsere és horgonyfókusz a privát nézetben is. |
| 19 | Szöveg | Link | Beszúrtam, visszavontam | — |
| 20 | Szöveg | Gomb | Beszúrtam, visszavontam | Oldalműveletek és konténerbe másolás igazolt; Dropdownban VE-01. |
| 21 | Szöveg | Breadcrumb | Beszúrtam, visszavontam | — |
| 22 | Szöveg | Badge/Tag | Beszúrtam, visszavontam | — |
| 23 | Szöveg | Quote | Beszúrtam, visszavontam | — |
| 24 | Szöveg | Tooltip | Beszúrtam, visszavontam | — |
| 25 | Média | Kép | Beszúrtam, visszavontam | Médiatári csere, kivágás és megjelenés külön igazolt. |
| 26 | Média | Galéria | Beszúrtam, visszavontam | 4/3/2 oszlop, nagyítás, billentyűzet. |
| 27 | Média | Videó | Beszúrtam, visszavontam | Kézi lejátszás és megállítás igazolt; automatikus videóindítás kihagyva. |
| 28 | Média | Audio | Beszúrtam, visszavontam | Csak beszúrás; hang lejátszása kihagyva. |
| 29 | Média | Ikon | Beszúrtam, visszavontam | Tíz választás, Kamera mentve és előnézetben ellenőrizve. |
| 30 | Média | Carousel | Beszúrtam, visszavontam | Kézi indítás után időzített váltás és megállás; első automatikus indulás nem igazolt. |
| 31 | Média | Embed | Beszúrtam, visszavontam | — |
| 32 | Média | Iframe | Beszúrtam, visszavontam | — |
| 33 | Média | Code | Beszúrtam, visszavontam | — |
| 34 | Tartalom | Card | Beszúrtam, visszavontam | — |
| 35 | Tartalom | Lista | Beszúrtam, visszavontam | Fordított római számozás és sorrend. |
| 36 | Tartalom | Táblázat | Beszúrtam, visszavontam | Szerkesztés, számsorrend, üres táblázat javítása. |
| 37 | Tartalom | Tabs | Beszúrtam, visszavontam | Függőleges nézet, kezdő fül, nyilak és Enter. |
| 38 | Tartalom | Accordion | Beszúrtam, visszavontam | Egy/több kezdeti nyitás és manuális váltás. |
| 39 | Tartalom | Dropdown | Beszúrtam, visszavontam | Saját tartalom nyílik; két beágyazott gyermek eltűnik: VE-01. |
| 40 | Tartalom | Pagination | Beszúrtam, visszavontam | A következő link célja igazolt; nem navigáltam el. |
| 41 | Tartalom | Search | Beszúrtam, visszavontam | Főszinten ismert és üres találat; Accordionban látható; Dropdownban hibás. |
| 42 | Tartalom | Modal | Beszúrtam, visszavontam | Enter, Escape és fókusz-visszaadás. |
| 43 | Navigáció | Navbar | Beszúrtam, visszavontam | — |
| 44 | Navigáció | Menu | Beszúrtam, visszavontam | — |
| 45 | Navigáció | Sidebar | Beszúrtam, visszavontam | — |
| 46 | Navigáció | Footer | Beszúrtam, visszavontam | — |
| 47 | Űrlapok | Form | Beszúrtam, visszavontam | Külön szerkesztési modell; valódi beküldés nélkül. |
| 48 | Űrlapok | Input | Űrlapkontextusban kipróbáltam | — |
| 49 | Űrlapok | Textarea | Űrlapkontextusban kipróbáltam | — |
| 50 | Űrlapok | Checkbox | Űrlapkontextusban kipróbáltam | — |
| 51 | Űrlapok | Radio | Űrlapkontextusban kipróbáltam | — |
| 52 | Űrlapok | Select | Űrlapkontextusban kipróbáltam | — |
| 53 | Űrlapok | Slider | Űrlapkontextusban kipróbáltam | — |
| 54 | Űrlapok | File | Űrlapkontextusban kipróbáltam | — |
| 55 | Űrlapok | Submit | Űrlapkontextusban kipróbáltam | Fókuszálja a meglévő gomb feliratát; nem ad mezőt. Az új felirat megjelent a helyi előnézetben. |
| 56 | Social / Web | Social Links | Beszúrtam, visszavontam | — |
| 57 | Social / Web | Discord | Beszúrtam, visszavontam | — |
| 58 | Social / Web | Twitch | Beszúrtam, visszavontam | Csak beszúrás; valódi Twitch-adat vagy chat nincs igazolva. |
| 59 | Social / Web | YouTube | Beszúrtam, visszavontam | Csak beszúrás; csatorna-integráció nincs ebben a tesztben. |
| 60 | Social / Web | TikTok | Beszúrtam, visszavontam | Csak beszúrás; csatorna-integráció nincs ebben a tesztben. |
| 61 | SANCI | Élő állapot | Beszúrtam, visszavontam | — |
| 62 | SANCI | Countdown | Beszúrtam, visszavontam | — |
| 63 | SANCI | Adásrend | Beszúrtam, visszavontam | Valódi betöltés és üres állapot korábban ellenőrizve. |
| 64 | SANCI | Stream számláló | Beszúrtam, visszavontam | — |
| 65 | SANCI | Követők | Beszúrtam, visszavontam | — |
| 66 | SANCI | Feliratkozók | Beszúrtam, visszavontam | — |
| 67 | SANCI | VOD | Beszúrtam, visszavontam | Csak beszúrás; forrás és lejátszás nem igazolt ebben a körben. |
| 68 | SANCI | Twitch klipek és adások | Beszúrtam, visszavontam | — |
| 69 | SANCI | Twitch chat | Beszúrtam, visszavontam | — |
| 70 | SANCI | Közösségi program állapota | Beszúrtam, visszavontam | — |
| 71 | SANCI | Támogatás | Beszúrtam, visszavontam | — |
| 72 | SANCI | Közösség | Beszúrtam, visszavontam | — |
| 73 | SANCI | Játékkártya | Beszúrtam, visszavontam | — |
| 74 | SANCI | Játéklista | Beszúrtam, visszavontam | — |
| 75 | SANCI | Shorts | Beszúrtam, visszavontam | Csak beszúrás; forrás és lejátszás nem igazolt ebben a körben. |
| 76 | SANCI | Sponsor | Beszúrtam, visszavontam | Szöveges és logós szalagsáv szünet/folytatás ellenőrizve. |
| 77 | SANCI | Business Contact | Beszúrtam, visszavontam | — |
| 78 | SANCI | About Me | Beszúrtam, visszavontam | — |
| 79 | SANCI | Sanci Button | Beszúrtam, visszavontam | — |
| 80 | SANCI | Komponens | Könyvtár megnyílt | Kattintásra megnyitotta a könyvtárat. Kapcsolt és független példány korábbi próbája külön átment. |
| 81 | SANCI | Egyedi elem | Saját blokk után kipróbálva | Előfeltétel nélkül letiltott; saját blokk mentése után független példányt adott. |

## 3. Gyári szekciók – 23 tétel

| # | Gyári szekció | Eredmény |
| --- | --- | --- |
| 1 | Creator nyitóblokk | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 2 | Élő menetrend | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 3 | Tartalomkártyák | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 4 | Bemutatkozás | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 5 | Közösségi felhívás | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 6 | Partneri és üzleti blokk | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 7 | Gyakori kérdések | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 8 | Creator lábléc | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 9 | Alkotói médiacsomag | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 10 | Kiemelt tartalmak – magazin | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 11 | Közösségi útmutató | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 12 | Stream hírek és következő adás | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 13 | Üzleti megkeresés – brief | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 14 | Szolgáltatások – áttekintés | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 15 | Ajánlat- és csomag-összehasonlítás | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 16 | Portfólió – esettanulmány | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 17 | Folyamat – három lépés | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 18 | Szponzor- és partnerlogó helyek | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 19 | Eredmények és mérőszámok | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 20 | Termékbemutató – kiemelés | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 21 | Eseményprogram – napirend | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 22 | Hosszú cikk – tartalomjegyzék | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |
| 23 | Kapcsolati információk | Beszúrtam, visszavontam; külön látogatói próba nem része ennek a sorozatnak. |

## 4. Űrlapmező-típusok – 14 tétel

| # | Mezőtípus | Ellenőrzés |
| --- | --- | --- |
| 1 | Rövid szöveg | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 2 | E-mail | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 3 | Telefonszám | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 4 | Webcím | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 5 | Szám | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 6 | Hosszú szöveg | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 7 | Legördülő választás | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 8 | Választógombok | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 9 | Több válasz (jelölőnégyzetek) | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 10 | Dátum | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 11 | Dátum és idő | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 12 | Jelölőnégyzet | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 13 | Csúszka | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |
| 14 | Fájl csatolása | Kiválasztás és visszaolvasás a mentetlen mezőszerkesztőben. |

A hét palettás mező valóban hozzáadott hét sort; a Submit a meglévő gombmezőre fókuszált. Újratöltés után az eredeti két mező maradt. Valódi feltöltés, beküldés és űrlappublikálás nem történt.

## 5. Külön kézzel ellenőrzött működés

| Terület | Kézi próba |
| --- | --- |
| Oldal | Piszkozat mentése, újranyitása, privát előnézet és korábbi mentés visszaállítása |
| Oldal | Két böngészőlapos mentési ütközés, konfliktusmásolat és export |
| Oldal | Elkülönített tesztoldal korábbi publikálása, visszavonása, utána 404 |
| Oldal | Archiválás és visszaállítás piszkozatként |
| Réteg | Többes kijelölés billentyűzettel, csoportosítás, bontás |
| Réteg | Gomb beillesztése szomszédként és Adásrend konténerbe; mentett előnézetben három külön elem |
| Réteg | Kis-/nagybetűs és nem érzékeny szövegcsere, 12 találat hat rétegen |
| Réteg | Egy médiafájl-hivatkozás cseréje és visszaállítása |
| Vászon | Rács, illesztés, segédvonalak, lépésköz, X-ray, fókusznézet |
| Vászon | Asztali, tablet, telefon, egyéni méretminta mentése és törlése |
| Vászon | Szerkesztő/látogató összevetése és eltérésből rétegre ugrás |
| Művelet | Horgonyugrás Rich Textre és harmonikára; fókusz követi |
| Művelet | Kétlépéses gomb: azonnali fülváltás, késleltetett, feltételes nyitás |
| Animáció | Kulcskockák, gyári minta, teljes idősáv nagyítása és mobilon tiltás |
| Munkaterület | Téma, sűrűség, panelsorrend, eszközminta, profil mentése/törlése |
| Munkaterület | Export; azonos nevű visszaimport tiltása; más néven sikeres import nem igazolt |
| Munkaterület | Ctrl+K, szűrés, Enter; helyi mentetlen változat visszatöltése és törlése |
| Komponens | Kapcsolt példány beszúrása/leválasztása, Undo/Redo |
| Komponens | Független változat, előzmény, különbségek, régi verzió visszaállítása |
| Sablon | Privát sablonból szerkeszthető, nem publikált oldal; kötött űrlap figyelmeztetése |
| Navigáció | Menüelem hozzáadása, mozgatás, beágyazás és visszaemelés helyileg |
| Űrlap | Feltételes mezőpár másolása megtartja a kapcsolatot, sorrend és törlés helyileg |
| Szponzor | Szöveges és logós sáv tényleges megállítása, kézi görgetés, folytatás |
| Adat | Helyettesítő adatokkal ellenőrzött platform- és közösségi blokkok; nem éles integráció |

## 6. Határok és nyitott tételek

- A képlapozó magától való első indulása nincs igazolva; a kézzel elindított időzítő továbbváltott és az utolsó dián megállt.
- Másik nevű munkaterület-profil sikeres importja, a teljes többnyelvű és SEO-folyamat nincs igazolva.
- A 23 gyári szekció összes belső interakcióját, valamint a platformblokkok valódi külső adatait nem igazolja a beszúrási próba.
- Korábban egyeztetve kihagyva: videó automatikus indítása, hang lejátszása, valódi Twitch-élő adat és chat, fizikai telefon, második felhasználó.
- Korábbi igazolt javítások: Rich Text horgony, szöveges szponzorsáv szünet, Flex/Grid alapmód, üres táblázat jelzése, gombhivatkozás törlése, animációs idősáv nagyítása.

## 7. Inspector – 154 mező, egyenkénti szerkesztési eredmény

A böngészős szerkesztési próba oszlopa a mostani élő kezelőfelületet jelöli. Az opciók száma a korábbi elkülönített gépi tesztből származik. Egy módosított és visszaolvasott mintaérték nem jelent teljes kombinációs tesztet.

| # | Mező | Belső ID | Vezérlő | Megjelent | Súgó megnyílt | Próbált opció | Böngészős szerkesztés |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Szöveg | content.text | TEXTAREA | Igen | Igen | 0 | Módosítva és visszaolvasva – Tartalom panel |
| 2 | Link / URL | content.href | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Tartalom panel |
| 3 | Szélesség | size.width | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 4 | Magasság | size.height | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 5 | Min. szélesség | size.minWidth | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 6 | Max. szélesség | size.maxWidth | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 7 | Min. magasság | size.minHeight | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 8 | Max. magasság | size.maxHeight | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 9 | Sorirányú méret | size.inlineSize | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 10 | Blokkirányú méret | size.blockSize | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 11 | Min. sorirányú méret | size.minInlineSize | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 12 | Max. sorirányú méret | size.maxInlineSize | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 13 | Min. blokkirányú méret | size.minBlockSize | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 14 | Max. blokkirányú méret | size.maxBlockSize | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 15 | Szöveg és elrendezés tengelye | typography.writingMode | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 16 | Külső térköz | spacing.margin | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 17 | Belső térköz | spacing.padding | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 18 | Megjelenítés | layout.display | SELECT | Igen | Igen | 6 | Módosítva és visszaolvasva – Gomb panel |
| 19 | Túlcsordulás | layout.overflow | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 20 | Pozícionálás | position.position | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 21 | X pozíció | position.x | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 22 | Y pozíció | position.y | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 23 | Z-index | position.zIndex | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 24 | Betűtípus | typography.fontFamily | SELECT | Igen | Igen | 10 | Módosítva és visszaolvasva – Gomb panel |
| 25 | Betűméret | typography.fontSize | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 26 | Vastagság | typography.fontWeight | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Gomb panel |
| 27 | Dőlt betű | typography.fontStyle | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Gomb panel |
| 28 | Sormagasság | typography.lineHeight | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 29 | Betűköz | typography.letterSpacing | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 30 | Igazítás | typography.textAlign | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 31 | Kis- és nagybetűk | typography.textTransform | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 32 | Szöveg aláhúzása | typography.textDecoration | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 33 | Szöveg alapszíne | typography.color | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 34 | Sortörés módja | typography.textWrap | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 35 | Hosszú szavak törése | typography.overflowWrap | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 36 | Szóközök távolsága | typography.wordSpacing | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 37 | Első sor behúzása | typography.textIndent | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 38 | Szövegárnyék | typography.textShadow | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 39 | Háttérszín | background.color | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 40 | Háttérkép | background.image | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 41 | Háttérkép illesztése | background.size | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 42 | Háttérkép fókusza | background.position | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 43 | Háttérkép ismétlése | background.repeat | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 44 | Szegélyvastagság | border.width | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 45 | Szegélystílus | border.style | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 46 | Szegélyszín | border.color | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 47 | Lekerekítés | radius.all | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 48 | Bal felső sarok | radius.topLeft | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 49 | Jobb felső sarok | radius.topRight | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 50 | Jobb alsó sarok | radius.bottomRight | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 51 | Bal alsó sarok | radius.bottomLeft | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 52 | Árnyék | shadow.box | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 53 | Átlátszóság | opacity.value | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 54 | Irány | flex.direction | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 55 | Elosztás a főirány mentén | flex.justify | SELECT | Igen | Igen | 9 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 56 | Elemek igazítása | flex.align | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 57 | Tördelés | flex.wrap | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 58 | Elemköz | flex.gap | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 59 | Növekedés | flex.grow | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 60 | Zsugorodás | flex.shrink | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 61 | Alapméret | flex.basis | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 62 | Saját igazítás | flex.alignSelf | SELECT | Igen | Igen | 6 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 63 | Vizuális sorrend | flex.order | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 64 | Oszlopok | grid.columns | SELECT | Igen | Igen | 27 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 65 | Sorok | grid.rows | SELECT | Igen | Igen | 13 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 66 | Oszlophely / szélesség | grid.column | SELECT | Igen | Igen | 25 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 67 | Sorhely / magasság | grid.row | SELECT | Igen | Igen | 25 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 68 | Sorköz | grid.rowGap | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 69 | Oszlopköz | grid.columnGap | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 70 | Oldalarány | size.aspectRatio | SELECT | Igen | Igen | 10 | Módosítva és visszaolvasva – Gomb panel |
| 71 | Forgatás | transform.rotate | None | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 72 | Vizuális nagyítás | transform.scale | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 73 | Képhatás | filter.effect | SELECT | Igen | Igen | 12 | Módosítva és visszaolvasva – Gomb panel |
| 74 | Állapotváltás | animation.transition | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Gomb panel |
| 75 | Mozgás típusa | motion.entry | SELECT | Igen | Igen | 15 | Módosítva és visszaolvasva – Gomb panel |
| 76 | Mozgás időtartama | motion.duration | SELECT | Igen | Igen | 6 | Módosítva és visszaolvasva – Gomb panel |
| 77 | Mozgás késleltetése | motion.delay | SELECT | Igen | Igen | 8 | Módosítva és visszaolvasva – Gomb panel |
| 78 | Mozgás ritmusa | motion.easing | SELECT | Igen | Igen | 6 | Módosítva és visszaolvasva – Gomb panel |
| 79 | Mozgás indítása | motion.trigger | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Gomb panel |
| 80 | Háttérátmenet | background.gradient | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 81 | Forgatás és nagyítás középpontja | transform.origin | SELECT | Igen | Igen | 9 | Módosítva és visszaolvasva – Gomb panel |
| 82 | Vizuális eltolás | transform.translate | SELECT | Igen | Igen | 9 | Módosítva és visszaolvasva – Gomb panel |
| 83 | Üveghatás / mögöttes szűrő | filter.backdrop | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Gomb panel |
| 84 | Elem színkeverése | filter.mixBlend | SELECT | Igen | Igen | 8 | Módosítva és visszaolvasva – Gomb panel |
| 85 | Háttérrétegek színkeverése | background.blend | SELECT | Igen | Igen | 8 | Módosítva és visszaolvasva – Gomb panel |
| 86 | Színkeverési csoport elkülönítése | filter.isolation | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Gomb panel |
| 87 | Szövegdíszítés vastagsága | typography.decorationThickness | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Gomb panel |
| 88 | Aláhúzás távolsága | typography.underlineOffset | SELECT | Igen | Igen | 6 | Módosítva és visszaolvasva – Gomb panel |
| 89 | Vízszintes túlcsordulás | layout.overflowX | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 90 | Függőleges túlcsordulás | layout.overflowY | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 91 | Görgetési illesztés | layout.scrollSnapType | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 92 | Görgetési belső eltartás | layout.scrollPadding | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 93 | Illesztési pont a görgetéshez | layout.scrollSnapAlign | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Gomb panel |
| 94 | Illesztési pont átugrása | layout.scrollSnapStop | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Gomb panel |
| 95 | Görgetési külső eltartás | layout.scrollMargin | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Gomb panel |
| 96 | Sor kezdete – görgetési belső eltartás | layout.scrollPaddingInlineStart | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 97 | Sor kezdete – görgetési külső eltartás | layout.scrollMarginInlineStart | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Gomb panel |
| 98 | Sor vége – görgetési belső eltartás | layout.scrollPaddingInlineEnd | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 99 | Sor vége – görgetési külső eltartás | layout.scrollMarginInlineEnd | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Gomb panel |
| 100 | Blokk kezdete – görgetési belső eltartás | layout.scrollPaddingBlockStart | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 101 | Blokk kezdete – görgetési külső eltartás | layout.scrollMarginBlockStart | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Gomb panel |
| 102 | Blokk vége – görgetési belső eltartás | layout.scrollPaddingBlockEnd | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 103 | Blokk vége – görgetési külső eltartás | layout.scrollMarginBlockEnd | SELECT | Igen | Igen | 11 | Módosítva és visszaolvasva – Gomb panel |
| 104 | Automatikus rácssorrend | grid.autoFlow | SELECT | Igen | Igen | 4 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 105 | Külső térköz a sor irányában | spacing.marginInline | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 106 | Külső térköz a blokk irányában | spacing.marginBlock | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 107 | Belső térköz a sor irányában | spacing.paddingInline | SELECT | Igen | Igen | 19 | Módosítva és visszaolvasva – Gomb panel |
| 108 | Belső térköz a blokk irányában | spacing.paddingBlock | SELECT | Igen | Igen | 19 | Módosítva és visszaolvasva – Gomb panel |
| 109 | Szótörési szabály | typography.wordBreak | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 110 | Elválasztás | typography.hyphens | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 111 | Felső szegélyvastagság | border.topWidth | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 112 | Jobb szegélyvastagság | border.rightWidth | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 113 | Alsó szegélyvastagság | border.bottomWidth | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 114 | Bal szegélyvastagság | border.leftWidth | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 115 | Többsoros igazítás | flex.alignContent | SELECT | Igen | Igen | 8 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 116 | Rácselemek vízszintes igazítása | grid.justifyItems | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 117 | Egyetlen rácselem vízszintes igazítása | grid.justifySelf | SELECT | Igen | Igen | 10 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 118 | Implicit sor magassága | grid.autoRows | SELECT | Igen | Igen | 10 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 119 | Implicit oszlop szélessége | grid.autoColumns | SELECT | Igen | Igen | 9 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 120 | Számjegyek típusa | typography.fontVariantNumeric | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Gomb panel |
| 121 | Betűpárok optikai igazítása | typography.fontKerning | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 122 | Szövegdíszítés vonalstílusa | typography.decorationStyle | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 123 | Szövegdíszítés színe | typography.decorationColor | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 124 | Háttér pozicionálási területe | background.origin | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 125 | Háttér rajzolási területe | background.clip | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Gomb panel |
| 126 | Felső szegélystílus | border.topStyle | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 127 | Felső szegélyszín | border.topColor | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 128 | Jobb szegélystílus | border.rightStyle | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 129 | Jobb szegélyszín | border.rightColor | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 130 | Alsó szegélystílus | border.bottomStyle | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 131 | Alsó szegélyszín | border.bottomColor | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 132 | Bal szegélystílus | border.leftStyle | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Gomb panel |
| 133 | Bal szegélyszín | border.leftColor | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
| 134 | Sor kezdő külső térköze | spacing.marginInlineStart | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 135 | Sor kezdő belső térköze | spacing.paddingInlineStart | SELECT | Igen | Igen | 19 | Módosítva és visszaolvasva – Gomb panel |
| 136 | Sor záró külső térköze | spacing.marginInlineEnd | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 137 | Sor záró belső térköze | spacing.paddingInlineEnd | SELECT | Igen | Igen | 19 | Módosítva és visszaolvasva – Gomb panel |
| 138 | Blokk kezdő külső térköze | spacing.marginBlockStart | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 139 | Blokk kezdő belső térköze | spacing.paddingBlockStart | SELECT | Igen | Igen | 19 | Módosítva és visszaolvasva – Gomb panel |
| 140 | Blokk záró külső térköze | spacing.marginBlockEnd | SELECT | Igen | Igen | 20 | Módosítva és visszaolvasva – Gomb panel |
| 141 | Blokk záró belső térköze | spacing.paddingBlockEnd | SELECT | Igen | Igen | 19 | Módosítva és visszaolvasva – Gomb panel |
| 142 | Írásirány | typography.direction | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Gomb panel |
| 143 | Optikai betűméretezés | typography.fontOpticalSizing | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Gomb panel |
| 144 | Kiskapitális betűk | typography.fontVariantCaps | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Gomb panel |
| 145 | Betűkapcsolatok | typography.fontVariantLigatures | SELECT | Igen | Igen | 9 | Módosítva és visszaolvasva – Gomb panel |
| 146 | Utolsó sor igazítása | typography.textAlignLast | SELECT | Igen | Igen | 7 | Módosítva és visszaolvasva – Gomb panel |
| 147 | Szóközök és sortörések | typography.whiteSpace | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 148 | Hosszú sor levágása | typography.textOverflow | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 149 | Látható sorok száma | typography.lineClamp | SELECT | Igen | Igen | 9 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 150 | Betűk körvonalának vastagsága | typography.strokeWidth | SELECT | Igen | Igen | 5 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 151 | Betűk körvonalának színe | typography.strokeColor | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 152 | Betűkitöltés és körvonal sorrendje | typography.paintOrder | SELECT | Igen | Igen | 2 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 153 | Függőleges szöveg betűiránya | typography.textOrientation | SELECT | Igen | Igen | 3 | Módosítva és visszaolvasva – Megfelelő elem vagy szülőpanel |
| 154 | Elem neve | advanced.nodeName | INPUT | Igen | Igen | 0 | Módosítva és visszaolvasva – Gomb panel |
