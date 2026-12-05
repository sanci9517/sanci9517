# SANCI: három natív Visual Editor próbasablon

**2026-12-05, Sablonválasztó-bekötés:** a natív csomag már ugyanazt a forrást használja, mint az Új oldal → Sablonválasztó → SANCI márka menü. Az alábbi próbaállapot a bekötés előtti körre vonatkozik. A közös katalógus nem mutatja ezeket másik webhelyen; a három opció új, nem publikált oldalt hoz létre egy külön sluggal.

**Tervhivatkozás:** 76.06.A / WEB-001 / EDT-001, 003, 028. Ez kipróbált, leválasztott sabloncsomag, nem új terv és nem kiadás. Alap: `4b83a43c69787e3a5c73bb9440c90b3735a80107`.

| Sablon | Mi szerkeszthető? | Mi adja az aktuális adatot? |
| --- | --- | --- |
| `home` | Logó forrása, Sanci főcím és belépő animáció, nyitószöveg, adáskártya, naplóajánló, YouTube/TikTok hely, három közvetlen csatornalink és szponzorációs rész. Az adás és napló PC-n egymás mellett, mobilon egymás alatt. | A következő adás az aktuális webhely Adásrendjéből jön, nem a sablonban megadott dátumból. A naplóajánló ebben a körben kézzel választható link és szöveg. |
| `about` | Bemutatkozás, játék és közösség kártyák, hivatkozás, töréspontonkénti elrendezés. | Nincs külső adat. |
| `schedule` | Címsor, bevezető, következő adás és heti blokk, az üres állapot szövege és a Twitch-link. | A meglévő natív Adásrend-komponens, `next` és `week`. |

A sablonokban külön kijelölhető, elnevezett elemek vannak. Nincs nyers HTML, egyedi CSS/JS vagy új függőség. A készítő minden példányhoz friss azonosítókat ad. A bemenet tudatosan csak új `sanci-sablon-…` címet enged, a kimenetben mindig `isPublished:false`. Nem tesz kérést az adminhoz, nem használ hitelesítést és nem kapcsol át útvonalat. A logó a SANCI telepítés meglévő statikus képére mutat; másik webhelyre átvitelhez annak saját Médiatárából kell képet választani.

## Még nem az éles dizájn teljes másolata

- A kézírás helyén jelenleg szerkeszthető, mozgó szöveg áll. Az animált SVG vonalrajzolást nem váltottuk ki rejtett kóddal.
- A szponzorációs alapállapot valódi partner nélkül nem mutat kitalált logókat, és nem imitál mozgó partnersort. A jelenlegi natív szponzorsáv csak valós bejegyzésekkel használható, és másként mozog, mint a márkaoldal egyedi végtelenített sávja.
- A YouTube és TikTok kiemeléshelyek külön szerkeszthetők; nem állítják, hogy az automatikus videófeed kész. Ez a csomag nem módosítja a Twitch API-t, nem tesz ki Twitch-klipet a főoldalra.
- A menü, lábléc, rejtett merch-utalás, élő jelzés és a többi oldal még nincs átültetve ebbe a csomagba. A főoldal logója külön elem, de a teljes, minden oldalon közösen szerkeszthető márkakeret külön bekötés.
- Az Admin meglévő, jogosultság-ellenőrzött oldal-létrehozó útvonala fogadja a natív dokumentumot. A csomag **még nem látszik az éles Új oldal / Sablonválasztóban**, és az éles adminban sem hoztunk létre SANCI-próbaoldalt. A közös katalógus és az Editor belépési pontjai változatlanok, hogy a párhuzamos fejlesztést ne ütköztessük.

## Újrapróbálás kizárólag helyi környezetben

```sh
node docs/evidence/sanci-native-templates/build.mjs home > /tmp/sanci-home-template.json
node_modules/.bin/esbuild src/index.ts --bundle --platform=node --format=esm --outfile=/tmp/sanci-kit-worker.mjs
SANCI_FIXTURE_WORKER=/tmp/sanci-kit-worker.mjs CHROMIUM_PATH=/path/to/chromium \
  node --test docs/evidence/sanci-native-templates/check.test.mjs
```

A generált JSON az Admin oldal-létrehozó API meglévő formátuma. A db- és böngészőteszt saját ideiglenes Miniflare/D1 példányt használ. A teszt számára a publikus URL is csak helyi. A csomag nem fut automatikusan produkcióban. Kézi éles publikálás, valódi mobileszközös elfogadás és alkalmazásszintű kiadás nem volt.

## Bizonyíték és folytatás

Mindhárom modell átment a tényleges Worker/D1 útvonalakon: jogosulatlan és más site-ra címzett létrehozás elutasítva, új piszkozat, mentés és visszatöltés, az előnézet hitelesített/noindex, a mentés nem publikál, külön publikálás és visszavonás. A Chromium az Adminban módosította a főcímet, mentette, visszatöltötte és megnyitotta a privát előnézetben, majd a publikus helyi renderen 1440 és 390 képponton ellenőrizte a kártyák helyét, a logó betöltését és a vízszintes kilógás hiányát. A meglévő SANCI kezdőlap érintetlen maradt. Nincs új költség.

Az integrációs átvétel sorrendje: közös sablonválasztóba bekötés a jelenleg futó Editor-munka végleges szerződésével; egy izolált példány privát előnézete; a natív márkakeret és a további oldalak átültetése; végül az eredeti címek átállítása csak paritáspróba és visszaállítási terv után. Ilyenkor előbb a cserélni kívánt tartalmat kell ellenőrizni, nem átírni a meglévő fix útvonalak tulajdonosát.

### Sablonválasztó ellenőrzése

Célzott Chromium-próba a tényleges Admin útvonalon és lokális D1-en: a SANCI márka szűrő pontosan három sablont ad; mindhárom új piszkozatként létrehozható; a kitöltött tartalom azonnal látható; mentés után a publikus URL nem elérhető; az Admin Előnézete, a későbbi külön helyi publikálás, valamint a 1440/390 px megjelenés ellenőrizve. A közös sablonválasztó regressziós próbája és a más webhelyekre vonatkozó negatív teszt is sikeres. A produkciós kiadás csak az Admin választóját bővíti: nem hoz létre éles oldalt, nem migrál adatot, nem módosítja a publikus útvonalakat vagy az integrációkat.
