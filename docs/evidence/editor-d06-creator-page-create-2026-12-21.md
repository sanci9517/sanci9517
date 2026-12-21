# 77.44.7.D / WEB-011 — második Creator Editor-oldallétrehozás

**Részpont:** EDT-041, két tenanton közös Editor-folyamat. Ez a részkiadás nem zárja le az EDT-041 teljes elfogadását, a D-06-ot vagy a teljes Visual Editort.

## Változás

- Az új oldal párbeszédablakának beküldése az aktuális Inspector aktív mezőjét és hibás mezőállapotát ellenőrzi még a szerveroldali létrehozás előtt.
- A szerver által igazolt piszkozat után a felület megvárja az oldallistát, és csak akkor jelzi az új oldal megnyitását, ha az Editor valóban átváltott rá. Sikertelen betöltésnél a már létrejött piszkozatot nem hozza létre újra; az oldallistát frissíti és egyértelmű állapotot mutat.
- A valós Worker útvonalat használó Chromium-integráció a második tenant `bravo` fiókjával létrehoz egy új oldalt az Editor UI-ból, ellenőrzi a kapott `pageId` URL-t, a D1 `site_id` tulajdonost és azt, hogy külön publikálás nélkül a publikus slug 404 marad. A teszt lokális Miniflare D1-t használ; production D1/R2 nem módosult.

## Ellenőrzések

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — **1/1 PASS** (két Creator, izolált D1 + Chromium, 198.9 s).
- `node --test tests/browser/editor-template-start.test.js` — **1/1 PASS** (új piszkozat készítése, tulajdonoshoz kötött sablon, külön publikálás).
- `npm run test:editor` — **759/759 PASS**, beleértve az Editor route/template- és preferencia-teszteket.
- `npm run typecheck` — **PASS**.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, a 396 stabil feature-ID változatlan; az EDT-041 forrásujjlenyomat frissült.
- Production D1 D1 Studio előellenőrzés: 80 migrációs sor, legutóbbi `0078_media_asset_caption.sql`; oldalszámok: SANCI 27/19 publikált, Tina 10/9 publikált; 1 verified domain. Minden query SELECT-only, minden eredménynél `rowsWritten=0`.
- `npx wrangler deploy --dry-run` — **PASS**, Wrangler 4.130.0, 560 asset; deploy nem futott a dry-run lépésben.
- Production `/api/health` a kiadás előtt — **HTTP 200**.

## Kiadási állapot

Ezt a fájlt a kód és teszt commitjával együtt kell frissíteni a commit SHA, exact-SHA CI, Cloudflare Worker deployment/100%-os verzió és a változott assetek produkciós SHA-256 ellenőrzése után. A vizuális kézi acceptance továbbra nyitott; az automatikus második-tenant próba önmagában nem bizonyít mobil/desktop, hozzáférhetőség, vagy az Editor összes D-01–D-07 képességének teljességét.
