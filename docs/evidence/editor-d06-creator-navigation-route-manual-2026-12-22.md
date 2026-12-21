# Creator navigációs réteghivatkozások — kézi acceptance és release follow-up

## Eredmény

Tina kézi, éles Editor-próbája **PASS**. A fejléc és a lábléc piszkozatában mentett `/tina?manual=probe#manual-probe-heading` linkek külön sorként megjelentek a Hivatkozások ablakban. Mindkét sor a `/tina#manual-probe-heading` célt mutatta; a `manual=probe` query nem jelent meg.

A tulajdonos ezután törölte a két próbalinket, visszaállította és elmentette a fejléc/lábléc eredeti menüpontjait, és nem publikált. A `manual-probe-heading` csak az oldal piszkozatában maradt. Ezt a felhasználó által közölt kézi eredményt fogadjuk el; a production D1-t vagy menüket nem módosítottuk.

## A korábbi sikertelen próba oka

- A kiválasztott „Nagy főcím” rétegnek nem volt publikus horgonyazonosítója; ezért a route `#fragment` nem volt réteghez köthető.
- A Creator publikus oldalak `/tina` és `/tina/<slug>` alakú útvonalát a korábbi hivatkozásleltár csak `/p/<slug>` útvonalként ismerte fel.

Az Editor most pontosan a friss tenant-oldalkatalógusból felépített Creator route-okat vizsgálja. A `?` előtti útvonalat és a `#fragment` értéket használja egyeztetésre, a queryt a megjelenített hivatkozásból kihagyja. Horgony nélküli rétegnél a Hivatkozások ablak megnevezi a szükséges Inspector mezőt, és kéri az oldal piszkozatának külön mentését.

## Automatizált ellenőrzés

- Editor Core: `public/editor-v2/tests/core.test.js` és cache-contract együtt **134/134 PASS**.
- Chromium `tests/browser/editor-layer-tree-persistence.test.js`: **25/25 PASS**, köztük Creator `/tina` route és a hiányzó anchor útmutató.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `npm run deploy:safe -- --dry-run`, canonical plan, active-point audit, 396-mapping traceability és `git diff --check`: **PASS**.

Exact-SHA GitHub futások a `fd6c475c92484015f284b40fca3a38ae4a707ad7` commitra mind PASS:

| Ellenőrzés | Run ID |
| --- | ---: |
| Editor Core Test | 50830178235 |
| Twitch Integration Check | 50830178212 |
| F0 baseline checks | 50830178333 |
| Canonical Creator Platform Plan | 50830178428 |
| Canonical Plan Active Point Audit | 50830178531 |
| Production Worker source smoke | 50830178367 |

## Kiadás és adatvédelem

Runtime commit: `fd6c475c92484015f284b40fca3a38ae4a707ad7`, normál fast-forward a `v2/foundation` ágra. A Worker deployment `d89f0379-02ad-4715-b657-75c4c14c68b1`, verzió `c825a0af-4f33-4e86-be63-9fb9d2c78ef9`, 100% traffic. `/api/health` HTTP 200. Az élő `/editor-v2/` HTML, `app.js`, `core/page-reference-usages.js` és `core/design-audit.js` SHA-256 egyezik a commitban levő fájlokkal.

Az éles D1-ben a kiadás után végzett egyetlen lekérdezés read-only `SELECT` volt: 80 migráció, utolsó `0078_media_asset_caption.sql`, `rowsWritten=0`. Nem alkalmaztunk migrációt, nem írtunk D1-adatot és nem módosítottunk R2-t. A Worker automatikus kiadása a push után történt; ehhez a pushhoz kiadás előtti, friss D1-SELECT preflight nincs rögzítve. A postflight ezt nem helyettesíti; adatbázis-változás nem történt, a migrációs kapu és a Wrangler dry-run sikeres volt.

Ez az EDT-011 réteghivatkozási részfolyamat kézi acceptance-e. **Nem** tanúsítja a teljes EDT-011-et, a D-06 teljes mátrixát, a `77.44.7.D`-t vagy a Visual Editor egészét; ezek OPEN / NOT CERTIFIED maradnak.
