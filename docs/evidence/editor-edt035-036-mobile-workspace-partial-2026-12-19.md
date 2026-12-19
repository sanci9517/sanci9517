# EDT-035–036 — mobil eszköztár és panelváltás

**Eredmény:** a Chromium mobil viewportos fókusz- és panel-életciklus PASS; EDT-035 és EDT-036 PARTIAL marad a fizikai eszközös, élő fiókos elfogadásig.

## Éles forrás

- Runtime source SHA `3fcd572650953ab7ec5a815578b172b987fe7237`; aktuális `v2/foundation` HEAD `511f575536447f22161a16bda684709943d0318d`.
- Editor Core Test #50513825327: 13/13 job PASS; F0 #50513825277, Twitch #50513825334 és Worker source smoke #50513825287 PASS.
- Worker deployment `7156ead4-6382-495d-a6ea-1d175a311e71`, version `57df6362-8a11-49b4-944b-16e26a37f4ca`, forgalom 100%; `/api/health` HTTP 200.
- Éles/local SHA-256 egyezés: `app.js` `ce3023a9…`, `editor-refresh.css` `499eb63f…`, `mobile-workspace.css` `c8ad1333…`, `ui/shell.js` `2532743d…`.

## Teszt

`tests/browser/editor-mobile-workspace-focus.test.js` 1/1 PASS, Chromium mobile emulációban:

- panelnyitás után rejtett panelek Tab/Shift+Tab fókuszába nem kerülnek;
- Layers ↔ Inspector váltás megőrzi a kijelölést és szövegmező fókuszpozíciót;
- `visualViewport` billentyűzet-szituációja elrejti az alsó eszköztárat és a lapot a látható viewport fölé méretezi;
- Escape és backdrop visszaállítja a fókuszt a megnyitó gombra;
- panel és viewport művelet nem ment, nem ír Page Modelt, hiba nélkül fejeződik be.

## Nyitott elfogadás

A Chromium teszt szándékosan esemény-duplázó `visualViewport`-ot használ, és nem indít valódi Android/iOS IME-t. Nem ellenőrzi a fizikai kijelző biztonsági zónáját/notch-ét, forgatását, továbbá nem futtatja végig mindkét élő Creator belépési útvonalát. Ezek a 48.A szerinti mobil/funkcióparitási próbák maradnak nyitva. Kódmódosítás vagy új deploy ehhez a részhez nem szükséges; a meglévő UI a 100%-os éles Workerben fut.
