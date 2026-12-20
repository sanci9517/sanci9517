# Rétegfa kijelölés-visszaállítás — D-06 / EDT-011

## Eredmény

A rétegkereső törlése után az Editor a korábban kijelölt réteget visszagörgeti a virtualizált rétegfa ablakába, és visszaállítja tab-stopként. Az Escape billentyű ugyanazt az útvonalat használja. A keresés közbeni és utáni műveletek nem mentenek és nem publikálnak.

A böngészős regresszió pontosan 1000 csomópontos, érvényes Page Modellel ellenőrzi a korlátozott DOM-ablakot, End billentyűs elérést, fókusz és húzás közbeni sor-megtartást, a kijelölés szűrését és visszaállítását, valamint a mentési/publikálási írás hiányát.

## Ellenőrzések

- `npm run test:editor`: **752/752 PASS**.
- `tests/browser/editor-layer-tree-persistence.test.js`: **16/16 PASS**, Chromium.
- `tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- `npm run typecheck`: **PASS**.
- `tests/plan-contract.test.py`: **22/22 PASS**; canonical plan **PASS**; aktív pont **77.44.7.D / NOT_CERTIFIED**.
- Wrangler `deploy:safe --dry-run` és migrációs safety gate: **PASS**, D1 migration nem futott.
- Remote D1 pre/postflight öt SELECT result-sora azonos; minden lekérdezés `rows_written=0`; foreign-key és quick check hibátlan.

## Kiadás

- Runtime commit: `ee8a207a8ac8e5199a17b6eb6a2696120b69cffb`, `v2/foundation`.
- Worker deployment: `6ed040c6-214c-42dd-ac82-8b64a451c984`, version `4686a2d8-92c1-4039-9666-a99d904668bd`, **100%**.
- Éles `app.js` SHA-256: `c87ff837a0a1bdb7f4969de27d8272efafa23f9681a25ebf0ad41863126d39ad`, egyezik a commit fájljával; az éles Editor belépő az új cache-kulcsot adja vissza; health endpoint HTTP 200.
- Exact-SHA GitHub Actions: Canonical Plan, Active Point Audit, F0, Production Worker source smoke, Twitch Integration és Editor Core **PASS**; Editor Core coverage-checked layout shard lefedettség **12/12 PASS**.
- Nincs új szolgáltatás, D1/R2 adatírás vagy fizetős upgrade/overage.

## Nyitott elfogadás

Ez a blokk nem zárja le a teljes `77.44 / WEB-011 → 77.44.7.D` vagy a D-06 feladatot. A teljes referencia-leltár, a keresztoldali függőségek, bulk rename és delete/replace dependency preview, valamint a teljes Visual Editor acceptance továbbra OPEN / NOT CERTIFIED.
