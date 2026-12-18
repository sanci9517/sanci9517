# D-06 / EDT-019 — beágyazott tab deep-link CI-stabilizálása

Dátum: 2026-12-18
Ág: `v2/foundation`
Aktív tervpont: `77.44 / WEB-011 → 77.44.7.D`; D-06 és Visual Editor OPEN / NOT CERTIFIED.

## CI-hiba és ok

A `7e4e618` runtime commit teljes Editor Core CI-je sikeres volt. Az utána következő, runtime-forrást nem változtató `f8e341c` dokumentációs commit ismételt Editor Core futásában a layout shard 4 EDT-019 browser esete azonnal olvasta a `creator-tab` deep-link állapotot a publikus oldal `goto()` navigációja után. A renderer az oldal/presentation aszinkron betöltésének végén alkalmazza az URL állapotát; ezért a közvetlen olvasás futási időzítés szerint még a kezdeti `aria-selected="false"` értéket kaphatta.

A produkciós logika nem változott. A teszt most megvárja, hogy a modern és legacy tab egyaránt a deep linkben kért ARIA állapotba kerüljön. A lekérdezés a Page Model saját node-ját és a tab szerepét használja, ezért a legacy `.visual-structured-tabs` és a modern `.creator-tabs` megjelenítési osztályait nem keveri össze. A mélyebb sectionnek megadott második URL-bejegyzés nem írhatja felül a saját leszármazott tabját.

## Ellenőrzés

- `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 --test-name-pattern='EDT-019 modern and legacy component options' tests/browser/editor-structured-content.test.js` — **1/1 PASS**.
- A CI logban rögzített hiba: `Editor Core Test #4421`, `Editor layout shard 4`, az azonnali deep-link assertnél `false !== true`; a többi Editor layout shard és az Editor Core főjob sikerült.
- A futás nem módosít runtime-kódot, adatbázist, migrációt vagy publikált tartalmat; új Worker kiadás nem szükséges.

Ez a böngészős ellenőrzés egy aszinkron betöltési versenyét javítja, nem teljes EDT-019 vagy D-06 acceptance. A deep-link/back-forward, billentyűzetes és touch viselkedés meglévő tesztjei, valamint a parent státusz OPEN / NOT CERTIFIED marad.
