# SANCI V3 – publikus oldal és Visual Editor összevetése

**2026. december 21. · EDT-041, OPEN.** Az éles SANCI oldal marad referencia. A meglévő 29 route forrásának főtartalmát a 29 natív sablon szerkeszthető Page Modeljével vetettem össze. Ez forrásszintű címsor- és linkellenőrzés, nem 29 oldalnyi képernyőképes vagy end-to-end azonosság. Az alábbi böngészős próbákat ezen felül külön végeztem.

## Mi változott, és mi az eltérés?

- **Közös fejléc:** a mentett SANCI-keret 4. verziójában asztalon, tableten és mobilon a fő navigáció egyetlen lenyíló menübe került. Az első pont a Főoldal; a lábléc külön Kapcsolat/Admin változatlan. 320 és 1440 CSS px-en mind a tíz fő hivatkozás mellett 44 px érintési cél és nulla külön fejléc-link igazolt; a panel nem lóg ki. Billentyűzetes nyitás és Escape-zárás ellenőrizve. Csak piszkozat.
- **Főoldali szponzorsáv:** az éles oldal 1024 px széles és az ellenőrzött asztali nézetben 130 px magas. Az éles Caveat szöveg 53,6 px, 28 másodperc a kör, a kapcsolati link és a szünet egymás mellett, a szakaszcím képernyőolvasónak megmarad. A 3. főoldal-piszkozatban igazolt a 1024 px-es keret, átlátszó kártyaháttér, nulla külső szegély és működő szünet/folytatás; az alapértelmezett belső elem azonban még külön címsoros és nagyobb.
- **Új, választható Kézírásos szalag:** külön natív beállítás, egyéni oldal-CSS nélkül. Opt-in; a régi megjelenés és a valódi szponzorlisták alapértelmezése változatlan. Az új változat elszigetelt Chromium-fixture tesztjén 320/390 px-en 102 px, 1440-es nézetben 128 px magas, 28 mp-es a szalag, a saját Caveat betűkészlet betöltődik, a gomb legalább 44 px, Enterrel működik, csökkentett mozgásnál nincs animáció.
- **Főoldali további eltérés:** teljes háttérkompozíció, a Kiemelések és az élő adás kártyájának képarányai még külön képi összevetést igényelnek. Az eredeti címsorok és linkcélok megvannak.
- **Adásrend:** a mobil Lista váltása az előnézetben korábban ellenőrzött. Az egyetlen forráslink, amely külön nem szerepel a sablon adatai között, az éles oldal JavaScript nélküli Twitch-menetrend tartalékhivatkozása. Egy aktív adáson a részletek, eseményállapot és export még külön ellenőrzendő.
- **Twitch, YouTube, TikTok, Shop, Napló és Közösség:** a címsorok/linkcélok egyezése nem bizonyít teljes paritást. A lejátszó/hozzájárulás, a klip- és lapfülállapotok, a termékgaléria, a tördelés, valamint a dinamikus közösségi állapotok külön bejárása nyitott. A YouTube Shorts fül működése a mentett előnézetben már ellenőrzött.

## Útvonalankénti forrásleltár

| Útvonal | H1/H2 | Külön linkcél | Natív réteg | Nem párosított link |
| --- | ---: | ---: | ---: | --- |
| `/` | 5 | 8 | 49 | – |
| `/twitch/` | 4 | 7 | 47 | – |
| `/youtube/` | 4 | 3 | 7 | – |
| `/tiktok/` | 1 | 1 | 9 | – |
| `/adasrend/` | 4 | 4 | 26 | Twitch-menetrend (JavaScript nélküli tartalék) |
| `/kozosseg/` | 4 | 6 | 61 | – |
| `/rolam/` | 3 | 4 | 20 | – |
| `/musorok/` | 5 | 6 | 48 | – |
| `/naplo/` | 3 | 6 | 35 | – |
| `/egyuttmukodes/` | 5 | 5 | 53 | – |
| `/kapcsolat/` | 1 | 5 | 26 | – |
| `/shop/` | 3 | 9 | 79 | – |
| `/shop/kapucnis/` | 4 | 7 | 71 | – |
| `/shop/polo/` | 4 | 4 | 59 | – |
| `/shop/sapka/` | 4 | 4 | 59 | – |
| `/shop/egerpad/` | 4 | 4 | 59 | – |
| `/shop/matrica/` | 4 | 4 | 59 | – |
| `/shop/jelveny/` | 4 | 4 | 59 | – |
| `/shop/bogre/` | 4 | 4 | 59 | – |
| `/shop/aszi-pluss/` | 4 | 4 | 59 | – |
| `/merch/` | 2 | 1 | 24 | – |
| `/jatekter/` | 4 | 6 | 64 | – |
| `/nyeremenyjatek/` | 4 | 6 | 64 | – |
| `/huseg/` | 4 | 7 | 69 | – |
| `/naplo/egy-valtoztatas/` | 4 | 1 | 16 | – |
| `/naplo/harom-masodperc/` | 4 | 1 | 16 | – |
| `/naplo/hearthstone-elso-pakli/` | 4 | 1 | 16 | – |
| `/naplo/indie-elso-este/` | 4 | 1 | 16 | – |
| `/naplo/duo-jelzes/` | 4 | 1 | 16 | – |

Az összevetés a főtartalmat vizsgálta; a globális fejlécet külön teszteltem. A címsoroknál a HTML sortörései normalizáltak. A hivatkozások ellenőrzése célcím-egyezést mér, nem kattintási vagy szolgáltatásoldali eredményt.

## Kiadás és mentett előnézet

A kapcsoló kódja: `01a87de531a221a3d83085926c72b94de9200087`, Worker `d6c2d4aa-c88c-4730-b27d-c11cb688bbd2` 100%; három éles forrásfájl byte-egyezése, health 200, D1 preflight 0 írás és Wrangler dry-run PASS. A 4. főoldal-piszkozatban bekapcsolva és visszaellenőrizve. Asztalon ténylegesen 1024 × 130 px, 28 másodperc, Caveat; mobil 320 px-nél nincs vízszintes kilógás. Szünet/folytatás és az Együttműködés link ellenőrizve. A nyilvános főoldal HTTP 200 és `dark-depth-v3`; sem oldal, sem menü nem lett publikálva.
