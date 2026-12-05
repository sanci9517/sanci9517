# SANCI natív sablonválasztó, 2026-12-05

**Aktív tervpont:** EDT-041 / 76.06.A. A három sablon bekötése PASS; nem zárja le a teljes Editort vagy a SANCI-migrációt.

**Admin:** Új oldal → Sablonválasztó → SANCI márka: Főoldal, Rólam és Adásrend. Csak az aktív SANCI-webhelyen jelenik meg. Az új oldal alapból piszkozat, nem vált ki egy meglévő oldalt vagy URL-t. A szerkeszthető, natív blokkok egy közös forrásból jönnek; nincs új API, migráció vagy függőség.

**Ellenőrzés:** 15/15 előzetes és 438/438 fő Editor-teszt, 4/4 célzott Worker/D1/Chromium próba, TypeScript, 17/17 tervteszt, 396 traceability és safe dry-run PASS. Chromium: mindhárom kiválasztása és létrehozása a valódi Admin útvonalon, a főoldal módosítása, mentése, mentett előnézete és külön helyi publikálása, 1440/390 px; a meglévő általános sablonfolyamat regressziós próbája is sikeres. Nem történt éles piszkozatlétrehozás vagy próbapublikálás.

**GitHub és éles kiadás:** `v2/foundation`, `769bc62270c8c61495906f640668c6a16378215d`, pontos build `2cc76bd8-969b-4a25-bc39-66135d54e2de` sikeres; deployment `770ed7ff-a7cf-46b0-9033-095e302428d2`, verzió `c28d2ca2-5406-4246-8b1b-8758b94d8135` 100%. A négy Admin/Editor asset bájtra egyezik; a meglévő publikus főoldal bájtra egyezik, health 200 és `ok:true`. A Twitch kódja és a publikus SANCI-útvonalak forrása változatlan. Az előzetes D1 SELECT 40 ledgerbejegyzést talált, 0 írással; új költés vagy manuális CI nem indult.

**Következő lépés:** további oldalak és a teljes közös SANCI-márkakeret. A mostani három változat még próbasablon, nem teljes dizájnparitás. A publikus címek átállítása külön, ellenőrizhető lépés.
