# D-06 — Publikus Page Model kimeneti vetítés

Dátum: 2026-12-19
Ág: `v2/foundation`
Kezdő commit: `8db2dea5352f6747351570047ef4addb8eae7603`

## Reprodukció és változás

A publikált oldalak `/api/public/pages` útvonala a Page Model teljes oldal- és node-metaadatait visszaadta. Egy lokális `mapPage` reprodukció bizonyította, hogy az oldal- és node-szintű privát metaadatok változatlan sentinelként átjutottak a publikus JSON-válaszba.

`src/routes/public/pages.ts` most mezőlistás publikus vetítést alkalmaz az oldalra, a node-ra, az oldal/node metaadatokra, az Open Graph objektumra és a custom-code szerkezetre. A publikus renderer számára szükséges tartalom, layout, reszponzív stílus, állapot, hozzáférhetőség, interakció, menetrend, média és explicit publikált custom-code mezők megmaradnak. Ismeretlen oldal-/node-szintű mezők, szerzői `dataBindings`, nem publikálható metaadatmezők és a custom-code extra attribútumai nem kerülnek a publikus Page Model API válaszába. A `props`, stílus és interakciók értékei továbbra is publikált tartalomként, meglévő node-validáció mellett kerülnek vissza; ez a részfunkció nem helyettesíti a teljes elem-specifikus sémakaput. Az authoring komponensreferenciák meglévő törlése megmaradt. Az eredeti piszkozat és publikált D1-snapshot nem változik ettől a válaszvetítéstől.

## Ellenőrzések

- `tests/f0-3-route-integration.test.js`: **43/43 PASS**; a publikált route megtartja a látható szöveget, Open Graph címet, Sanci útvonaljelölőt és explicit custom-code-ot, miközben az oldal-, node-, binding-, unknown mezőket és beágyazott magánadat-jelölőket kizárja.
- `tests/public-page-catalog.test.js`, `tests/site-ownership-contract.test.js`, `tests/sanci-fixed-shell.test.js`: **13/13 PASS**.
- `tests/browser/editor-public-parity.test.js` + `tests/browser/editor-sanci-route-shell.test.js`: **2/2 PASS**.
- `tests/browser/editor-element-insertion.test.js` `palette items are inserted beside the selected item` esete: **1/1 PASS**. A próba közben egy elavult UI-szöveg assertion bukott (`fiókodhoz mentve` kontra `szinkronizálva`); az assertiont a két aktuális státuszváltozatra igazítottam.
- `npm run typecheck`, `npm run test:web013:migration-gate`, 396 forrásmegfeleltetés, kanonikus terv, plan-contract és `git diff --check`: **PASS**.
- Wrangler 4.130.0 `deploy --dry-run`: **PASS**, 553 asset, 3326.72 KiB (gzip 722.81 KiB).

## Korlátok és kiadás

Ez az EDT-016 publikus kimeneti szűrésének részfunkciója. EDT-016 **PARTIAL** marad; D-06 és `77.44.7.D` **OPEN / NOT CERTIFIED**. A teljes Editor és két tenant teljes, bejelentkezett elfogadása nincs ezzel igazolva.

Ez a commit `8db2dea` után helyi runtime változás. GitHub push, Actions futás, Worker-deploy és D1/R2-művelet nem történt. A környezet Cloudflare API kapcsolata nem rendelkezik `billing:read` scope-pal, ezért a kvóta-/csomagköltség igazolatlan; a költséget okozható push/deploy a feloldásig blokkolt. Ezt a blokkot csak helyi tesztként rögzítem.
