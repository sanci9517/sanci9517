# SANCI szerkeszthető sablonok: Napló, Együttműködés és Kapcsolat

**Tervpont:** EDT-041 / 76.06.A. A három új sablon a korábbi Főoldal, Rólam és Adásrend mellé kerül. Az Adminban az **Új oldal → Sablonválasztó → SANCI márka** alatt jelennek meg.

- **Napló:** önálló szerkeszthető bevezető, kézzel választható kiemelt írás és négy cikkajánló. A linkek a valóban meglévő öt SANCI-cikkre mutatnak. Ez még nem automatikus cikkfeed.
- **Együttműködés:** három ajánlati formátum, kampányminta és reklámjelölési vállalás, valamint a már nyilvános üzleti címre mutató gomb. Nem állít futó kampányt, nézettséget vagy márkapartnerséget.
- **Kapcsolat:** a közösségi oldal, az üzleti megkeresés és a hibajelzés külön kártyát kap. Az e-mailes gombok kész tárgyat adnak, nem küldenek automatikusan levelet, és nincs új űrlap vagy bekötendő adatfolyam.

Minden szöveg és hivatkozás külön natív elem. A blokkok egyenként mozgathatók és módosíthatók. A rácsok mobilon egy oszloposak. A közös keresés és katalógus site-scope ellenőrzése változatlan. Az új oldal külön URL-re kerül, először mindig piszkozat. Nem változik a meglévő publikus SANCI-dizájn, a Twitch-kód, az adatbázisséma vagy az eredeti oldalak tartalma. Ez nem igazolja a teljes márkaoldal átállítását vagy a teljes Editor elfogadását.

A tesztek a hat sablont valódi helyi Worker/D1 útvonalakon és Chromium Adminon hozzák létre, ellenőrzik a piszkozat elkülönítését és a látható natív elemeket, továbbá fut a meglévő generikus sablonregresszió is.

**Eredmény:** 15/15 előzetes és 450/450 fő Editor-teszt, 4/4 célzott Worker/D1/Chromium, 17/17 tervteszt, 396 traceability, TypeScript és safe dry-run PASS. D1 előellenőrzés: 40 alkalmazott tétel, 0 írás; a Cloudflare ingyenes buildkerete nem fogyott el. Az új adagban nincs új fizetős szolgáltatás.

**Éles:** runtime `1ce3b97b59dc2376bf8e6fe5f99cc28532949ca9`, build `f8efde3c-76d7-4129-acac-59fa47804f41` sikeres; deployment `eb099728-aeb1-4c68-9b60-37d1672e63ce`, `94c82584-17bb-4a75-aa31-ee860ed603c1` verzió 100%. A négy kapcsolódó Editor asset és a korábbi publikus Főoldal, Napló, Együttműködés és Kapcsolat bájtra egyezik az elvárt forrással; health `ok:true`. Az éles adminban nem hoztunk létre tesztoldalt és nem publikáltunk tartalmat.
