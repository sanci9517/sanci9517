# EDT-024 — Responsive override, öröklés és visszaállítás

**Állapot:** VERIFIED az EDT-024 stabil funkcióazonosító követelményeire. A 77.44.7.D és a D-06 teljes acceptance-e OPEN marad.

## Elfogadási feltételek és bizonyíték

- A szélesebb nézetből örökölt érték és az aktuális nézet saját override-ja külön állapotként látható; egy reset kizárólag az aktuális breakpoint saját értékét törli.
- Egyedi és csoportos reset egy-egy visszavonható művelet; más tulajdonság, breakpoint, tartalom vagy publikált változat nem változik.
- Hibás typed value nem kerül be a Page Modelbe és nem menthető; hibásan tárolt legacy override nem maszkolja a működő örökölt értéket, és van biztonságos reset útja.
- Külön ellenőriztük a Save/reload és külön Publish határt, valamint a Canvas és publikus render breakpoint-paritását.

## Tesztek

A fenti követelményeket a [EDT-023 részletes release és tesztbizonyítéka](editor-edt023-resolved-viewport-value-2026-12-19.md) pontos source SHA-hoz kötve dokumentálja. A közös responsive életciklustesztcsomag eredménye:

- Lokális: 139/139 responsive/Inspector fókuszú Node teszt, 4/4 Chromium teszt PASS.
- Exact-SHA CI: Editor Core Test #50513825327, source commit `3fcd572650953ab7ec5a815578b172b987fe7237`, mind a 13 job PASS.
- Éles: a resetet és feloldást kiszolgáló `app.js`, `core/responsive.js`, `ui/responsive-origin.js`, `core/commands.js` asset SHA-256 hash-e egyezik a helyi, tesztelt forrással; Worker health HTTP 200, 100% forgalom.

## Hatókör

Ez a tanúsítás EDT-024-re korlátozódik; a teljes responsive szerkesztő, D-06 és 77.44.7.D ettől nem válik elfogadottá.
