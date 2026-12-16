# D-06 médiatári jogállapot és lejárat — 2026-12-16

## Eredmény

A médiatári elemekhez rögzíthető a jogengedély lejárata és állapota. A mezők tenanton belüli médiabejegyzéshez tartoznak, módosításukat az Admin media PATCH útvonal tagsági, tulajdonosi és írási ellenőrzései védik. Az állapotértékek: `unknown`, `pending`, `granted`, `not_required`, `revoked`. A lejárat üres vagy valós ISO naptári dátum lehet; az adatbázis triggerek és az API is elutasítják az érvénytelen értéket.

A médiatár jelzi az ismeretlen vagy függő engedélyt, a visszavont engedélyt, a lejáratot és a 30 napon belüli lejáratot. Az UI kimondja, hogy ez belső nyilvántartás, nem ellenőrzi a dokumentumokat vagy a jogalapot, nem távolít el már közzétett médiát és nem blokkol publikálást. A szolgáltató vagy alkotó felelőssége a nyilvántartás pontossága.

## Production D1

- Adatbázis: `sanci9517-db` (`5a4a5e96-fdad-421a-a33c-143daaf33e98`), account `64bbd6a12ac732ed2cac4ca25d8bfa7e`.
- Migráció: `scripts/pending/0077_media_rights_lifecycle.sql`.
- SHA-256: `270341e18776c0ba56bcc67c2ed6b1dcd7b0da5fc40b004dcdb3203707551614`.
- A production előtt futtatott SELECT-only előellenőrzés: [production-d1-preflight-0077-2026-12-16.json](production-d1-preflight-0077-2026-12-16.json). Az előellenőrzés 42 médiabejegyzést talált, 0077 mezők nélkül; 0 adatot írt.
- A migráció négy additive DDL utasítása külön-külön futott le: két oszlop és két validáló trigger. A 42 korábbi sor üres lejáratot és `unknown` állapotot kapott a sémadefaultokból; üzleti médiabejegyzést nem frissítettünk, R2-t nem érintettük. Egyetlen adatírás a migráció 0077-es ledger markere volt.
- A SELECT-only utóellenőrzés megőrizte a 42 sort, megtalálta a két oszlopot és a két triggert, 79 ledger sort / 0077 utolsó markert, 76 egyeztetett releváns sématárgyat, üres foreign-key ellenőrzést és `quick_check=ok` eredményt adott: [d1-ledger-postflight-2026-12-16-0077.json](d1-ledger-postflight-2026-12-16-0077.json). Az utóellenőrző olvasások 0 írást végeztek; a DB mérete nem változott. Ledger reconciliation: PASS.
- A kiadás előtti friss SELECT-only preflight szintén PASS, 0 írás, üres FK-ellenőrzés, `quick_check=ok`, 76 releváns sémaobjektum: [production-d1-preflight-0077-2026-12-16-release.json](production-d1-preflight-0077-2026-12-16-release.json).
- Nincs R2-művelet, új függőség, szolgáltatói hívás vagy új költés.

## Ellenőrzések

- `npm run test:media`: 145/145 PASS.
- `npm run test:media:storage`: 4/4 PASS, valódi Worker + D1/R2 + Chromium médiafolyamat.
- `node --test tests/browser/admin-media-library.test.js`: 3/3 PASS, desktop/mobil, mentés, állapotjelzések és túlcsordulás.
- Média API + rights migration + migration allowlist + live activation: 96/96 PASS.
- `npm run typecheck`: PASS.
- Cache-contract: 22/22 PASS.
- `node scripts/web013-migration-safety-gate.mjs`: PASS, 0077 pontos hash és applied ledger alapján.
- D1 ledger reconciliation tesztek 11/11 PASS az új, elvárt 76-os sémaszámmal.
- `python3 tests/plan-contract.test.py`: 22/22 PASS; canonical plan, aktív kurzor audit és 396 source mapping ellenőrzés PASS; `git diff --check` PASS.

## Kiadási állapot

Runtime commit és push: `c9c33736bd508c97b72719fe7512237eacebd310` (`v2/foundation`, fast-forward). Wrangler `deploy:safe` sikeres; az éles Worker verzió `110e560f-96ea-49d8-aba9-6042dacc3ad7` 100% forgalommal fut. `/api/health` HTTP 200. Az `/assets/admin-media.js?v=20261216-media-rights-lifecycle-v3` élő bájtjainak SHA-256 értéke `383372599731374732684fc398505fb2aa5184baa401a7719e5f3abac151212f`, megegyezik a commitban lévő assettel. Exact-SHA production source smoke, F0, canonical plan, active-point audit és Twitch Integration PASS. [Editor Core run 49743749604](https://github.com/sanci9517/sanci9517/actions/runs/49743749604) az Editor browser layout lépésén még fut. D-06 / RES-007 OPEN / NOT CERTIFIED marad, és a globális cursor nem lép tovább.
