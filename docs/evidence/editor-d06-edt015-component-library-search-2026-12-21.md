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
- GitHub exact-SHA Editor Core, F0, Twitch, Canonical Plan, Active Point Audit és Production Worker source smoke: **PENDING a push után**.

## Kiadás és korlát

Runtime csak az Editor-paletta keresője és az app asset cache-key változott. Előzetes production D1 SELECT: **80** migráció, legutóbbi `0078_media_asset_caption.sql`, `rowsWritten=0`, `changed_db=false`. Wrangler dry-run **561 asset**; migrációt nem alkalmazott. A release előtti Worker-verzió és utóellenőrzés még rögzítendő.

Az EDT-015, D-06, `77.44.7.D` és a teljes Visual Editor továbbra **OPEN / NOT CERTIFIED**. Kézi/fizikai Editor-elfogadás a teljes Visual Editor terv szerinti kapuig halasztott. Nincs D1/R2 módosítás, új szolgáltatás vagy ismert új díj.
