# EDT-015 — több szavas komponens- és blokkkönyvtár-keresés

## Eredmény

Az Elemek panel keresője most ékezetfüggetlenül, több szó együttes egyezésével találja meg a saját komponenskönyvtár és a leválasztott saját blokk műveleteit. Például a `sajat komponens` egyszerre előhozza a mentett komponenskönyvtárat, a kijelölés saját blokként mentését és a saját blokk beszúrását. Vegyes magyar–angol aliasok is működnek. Nem megfelelő keresés továbbra sem nyit meg könyvtárat. A keresés és a kedvencek továbbra is Editor-workspace műveletek; a Page Modelt, mentést és publikálást nem módosítják.

A Hivatkozások ablak Tina fejléc/lábléc kézi próbája ettől külön, már **PASS**; annak bizonyítéka: [réteghivatkozás acceptance](editor-d06-creator-navigation-route-manual-2026-12-22.md). A jelen szelet csak az EDT-015 keresést módosítja.

## Ellenőrzések

- `node --test tests/browser/editor-element-insertion.test.js` — **10/10 PASS**; új több szavas magyar és vegyes nyelvű keresések, komponens-/blokk-akciók, no-match, beszúrás, reszponzív vászon és Save külön Publish-tól.
- `npm run test:editor` — **763/763 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `node --check public/editor-v2/app.js`, `npm run typecheck`, `npm run test:web013:migration-gate`, `npm run deploy:safe -- --dry-run` — **PASS**.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**; `check-canonical-plan.py`, `audit-active-plan-point.py`, feature traceability **396/396** és `git diff --check` — **PASS**.
- GitHub exact-SHA Editor Core `50851628804`, F0 `50851628803`, Twitch `50851628793`, Canonical Plan `50851628690`, Active Point Audit `50851628797` és Production Worker source smoke `50851628791` — **PASS**. A Worker smoke HTTP 200-at és a push range összes változott publikus assetjének exact SHA-256 egyezését igazolta.

## Kiadás és korlát

Runtime csak az Editor-paletta keresője és az app asset cache-key változott. Commit [`ea7ea045ca704cb13d4498a17c648d03f00839ef`](https://github.com/sanci9517/sanci9517/commit/ea7ea045ca704cb13d4498a17c648d03f00839ef) fast-forwarddal a `v2/foundation` ágon. A pontos commitból Cloudflare build `148cd840-6412-43df-b6a5-0f09adab1e49` **success**, deployment `856a1792-90eb-4674-9c7c-a2528e0c18a8`, Worker `8899149f-5cb7-4c87-9e5c-0c9e985107a5` **100%**. Exact-SHA smoke HTTP 200-at és a változott `app.js`, `index.html`, valamint a push range többi publikus assetjének hash-egyezését igazolta.

D1 elő- és utóellenőrzés SELECT-only: **80** migráció, legutóbbi `0078_media_asset_caption.sql`, mindkettőn `rowsWritten=0`, `changed_db=false`. Wrangler dry-run **561 asset**; migrációt nem alkalmazott. Nem történt D1/R2 írás vagy törlés.

Az EDT-015, D-06, `77.44.7.D` és a teljes Visual Editor továbbra **OPEN / NOT CERTIFIED**. Kézi/fizikai Editor-elfogadás a teljes Visual Editor terv szerinti kapuig halasztott. Nincs D1/R2 módosítás, új szolgáltatás vagy ismert új díj.
