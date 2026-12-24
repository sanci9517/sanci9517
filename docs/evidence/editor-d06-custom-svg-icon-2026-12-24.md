# D-06 — egyéni SVG ikon a Visual Editorban

## Eredmény

Az Icon Inspector a beépített, kereshető ikonok mellett a webhely saját Médiatárából választható SVG-t kezel. A már létező, szerveroldalon tisztított SVG-fájlok szerkesztési vásznon, mentett előnézetben és publikus oldalon is képként jelennek meg; a hozzáférhető név az ikon címkéje marad. Beépített ikon kiválasztásakor a saját asset-hivatkozás törlődik.

A kód a közös, webhelyhez kötött médiatárra és `/media` útvonalra támaszkodik. Nincs új tároló, adatmodell, Worker secret vagy D1-migráció. Az asset-azonosítót az Editor validálja, a publikált használati vizsgálat csak `icon` elem `props.iconAssetId` mezőjéből, SVG MIME mellett ad publikus hozzáférést, az archiválási őr pedig a piszkozat és a publikált oldal hivatkozását is megőrzi. A más típusú elemben tárolt hasonló mező nem válik publikált hivatkozássá.

## Ellenőrzések

- Az egyéni SVG hivatkozás site- és MIME-típushoz kötött; a réteghez navigálható és biztonságosan cserélhető.
- Media API integráció: feltöltött és megtisztított SVG megjelenik; a draft/published használat blokkolja az archiválást; a publikált médiaútvonal 200-at ad SVG MIME-mel.
- Cache-contract és új referencia-szerződés tesztek: 23/23 PASS.
- SVG sanitizer és média API regressziók: 91/91 PASS; az új custom-icon API/archive/public-delivery integráció külön 1/1 PASS.
- Teljes Editor Core: 792/792 PASS; az Inspector Save/Publish böngészős regresszió 1/1 PASS.
- TypeScript, traceability, canonical-plan, aktívpont- és tervméret-kapu, `deploy:safe --dry-run`: PASS.

## Állapot és elfogadási határ

Ez kód- és automatizált tesztbizonyíték, nem kézi éles elfogadás. Az Inspector → saját SVG feltöltés/választás → Save/reload → privát előnézet → külön Publish → másik Creator-tenant negatív ellenőrzése még kézi próbát igényel. Az összevont D-06 / `77.44.7.D` státusz OPEN / NOT CERTIFIED marad. Ebben a változásban D1/R2 éles adat nem íródott.
