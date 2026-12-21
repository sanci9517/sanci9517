# EDT-020 / SCH-011 — Editor heti naptár napválasztása

Alap: `v2/foundation` `f3edeba944e3ce64018a34a511a5eb8b662174ca`. Helyi részellenőrzés, a 77.44.7.D / D-06 és a teljes SCH-011 elfogadás nyitott.

A heti Adásrend widgetben a Tartalom → Adásrend → Napok megjelenítése a naptárban három natív beállítást kapott. Az Alapértelmezett nem változtat a meglévő snapshoton; a Kattintható napok, egy nap részletei hét választógombot és a kiválasztott nap adásait (vagy üres jelzését) mutatja; a Minden nap egyszerre az eredeti hétnapos rácsot jeleníti meg. A Lista, hétváltás, naptárexport és az adatforrás változatlan. A választás nem ír adatot és nem kér új eseménylistát. A kezelő billentyűvel használható; az Editornál a vászon szerkeszthető, a látogatói vezérlők az előnézetben/publikus nézetben működnek. A régi lapmodell nem kap automatikusan új mezőt; nincs migráció vagy tenant-specifikus megjelenítési beállítás.

- `npm run test:schedule`: 70/70.
- `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js tests/editor-public-asset-cache-bust.test.js`: 134/134.
- `npm run test:web013`: 164/164; migrációbiztonsági kapu PASS.
- `npm run typecheck`, traceability `--check`, `git diff --check`: PASS.
- Chromium: `tests/browser/editor-domain-sources.test.js` és `tests/browser/editor-schedule-visibility.test.js`. Valódi Editor útvonal és választómező, kinyitott Adásrend csoporttal; publikus olvasási fixture: alapbeállítás kompatibilis, hét gomb, üres nap, billentyű és fókusz, látogatói Lista, mobil túlcsordulás nélkül. Nincs éles írás, publikálás, új költés.
- Élő belépéses kétalkotós önkiszolgáló próba, karbantartott éles adások, pontos SHA, távoli CI és éles Cloudflare telepítés: nem ellenőrzött ebben a részfeladatban.

## Éles kiadás és hosted ellenőrzés — 2026-12-21

- A közös release pontos SHA-ja `22ce6fd74ff32a1ce68cbd1ca34044ab3c19c715` a `v2/foundation` ágon. Az exact-SHA F0 baseline, teljes Editor Core és 16 layout shard, Twitch integration, Canonical Plan, Active Point Audit és Production Worker source smoke **SUCCESS**.
- Wrangler dry-run **PASS**; az éles Worker `943c548f-a2e8-4804-8b23-ce1f4bd968d3` verziója **100%** forgalmat kap. A Production source smoke health- és publikus asset hash-ellenőrzése PASS.
- **Tulajdonosi kézi production próba: PASS 5/5** (2026-12-21, a felhasználó jelentése). A Kattintható napok mind a hét napot mutatta; az üres nap helyes üzenetet, december 5. a 13:00-s Fortnite-adást mutatta. A nyílbillentyűk, Home és End működtek. A Minden nap egyszerre nézet desktopon hét oszlopot mutatott. A próba után a piszkozat eredeti beállításai vissza lettek állítva; semmi nem lett publikálva. A teljes SCH-011 és Visual Editor/D-06 elfogadás ettől még **OPEN / NOT_CERTIFIED**.
