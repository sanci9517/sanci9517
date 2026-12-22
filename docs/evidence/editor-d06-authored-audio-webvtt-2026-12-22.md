# D-06 — authored Audio WebVTT átirat

**Állapot:** megvalósított részfunkció; EDT-018, D-06 és a teljes Visual Editor továbbra is OPEN / NOT CERTIFIED.

## Változás

- Az authored Audio Inspector a saját Médiatárból választhat `text/vtt` átiratot, és megadhatja a BCP 47 nyelvkódot.
- Az authored és legacy Audio Canvas a tracket a bejelentkezett, tenant-scoped Editor médiaútvonalán jeleníti meg. A publikus legacy és authored renderer az Audio `<track kind="captions">` elemét kizárólag a külön publikált, azonos webhelyi WebVTT-re állítja.
- A szerveroldali Save, Publish, usage és publikus médiahozzáférés megköveteli a validált médiaforrást, nyelvet, `text/vtt` szerepet és tenant-azonosságot. A Save nem publikál.
- Meglévő D1/R2 séma, migráció, tárolási költség, jogosultsági modell és szolgáltatás változatlan.

## Ellenőrzés

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-d-content-contract.test.js tests/editor-content-initial-publication-contract.test.js` — **30/30 PASS**; mezőszerződés, BCP 47 validáció és authored Audio privát/publikus renderer.
- `npm run test:media` — **148/148 PASS**; WebVTT MIME, ugyanazon tenant publikált media-node hivatkozás, draft-private és idegen tenant elutasítás.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-legacy-media-parity.test.js` — **4/4 PASS**; legacy és authored Video/Audio, privát Picker, Save, újratöltés, külön Publish, publikus track és Audio-forrás felülírás.
- `npm run test:editor` — **770/770 PASS**.
- `python3 scripts/run-with-linux-subreaper.py node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — **1/1 PASS**; két önálló Creator, külön D1/R2 scope, authored Audio WebVTT Picker, Save, újratöltés, külön Publish, Bravo publikus Audio track `en-US`, Alpha privát/publikus cross-tenant hozzáférés tiltva.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `python3 tests/plan-contract.test.py`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, traceability 396 mapping és `git diff --check` — **PASS**.

## Éles kiadás

- Production D1 preflight kizárólag `SELECT name, applied_at FROM d1_migrations ORDER BY id DESC LIMIT 5`; **0 rows written**, a legfrissebb migration `0078_media_asset_caption.sql`.
- `npx wrangler deploy --dry-run` — **PASS**, 562 public asset; nem telepített.
- A release előtti Worker deployment `c949087d-383e-4b86-95fa-2d82c03b9c58`, verzió `f9736cbf-38e2-4ba2-b3e0-75f018157d60`, traffic **100%**.
- Forráscommit: `e226b9eddba88c06456d837461de7e2580134be4` (`feat(editor): add authored audio WebVTT transcripts`), `v2/foundation` ágra pusholva.
- `npm run deploy:safe` — **PASS**; nem futott D1 migration. Worker verzió `ff7dbc43-3e45-4074-b487-b704b8e256c9`, deployment `c7062617-8008-445a-8894-8f49697e54e8`, traffic **100%**.
- Production `/api/health?release=e226b9eddba88c06456d837461de7e2580134be4` — **HTTP 200**, `ok: true`.
- `Production Worker source smoke`, exact commit `e226b9eddba88c06456d837461de7e2580134be4`, Actions run `50966352769` — **PASS**, telepített publikus asset hash-ek ellenőrizve.
- A release utáni D1 preflight ugyanazzal a csak olvasó SELECT-tel lefutott: `0078_media_asset_caption.sql` a legfrissebb, **0 rows written**.
- Exact-SHA Actions futások: F0 baseline `50966352761` — **PASS**; canonical plan `50966352767` — **PASS**; active-point audit `50966352770` — **PASS**; production source smoke `50966352769` — **PASS**; Editor Core `50966352788` — **PASS**; Twitch integration `50966352823` — **PASS**.

## Korlát

Ez nem bizonyítja a teljes Editor funkciókészletét, az EDT-018-at, a D-06-ot vagy a Visual Editor végső elfogadását. A konszolidált kézi acceptance-et a teljes Visual Editor scope után kell kérni.
