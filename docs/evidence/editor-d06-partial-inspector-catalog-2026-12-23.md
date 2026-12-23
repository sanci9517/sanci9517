# D-06 — teljes PARTIAL Inspector-katalógus regresszió (2026-12-23)

## Futtatás

- Forrás checkout: `228c4add95598e0789c6b314aa46499cb4d0b618` a `v2/foundation` ágon; legutóbbi runtime forrás commit: `6df6afc5e4f62601c6d3286da8dd28f32c24d7fe`.
- Teszt: `node --test tests/browser/editor-inspector-partial-types.test.js`.
- Eredmény: **1/1 PASS**, **74/74 PARTIAL Inspector-típus**; időtartam **4,477 másodperc**.
- Tesztfájl SHA-256: `651d077e5d6e67a103ea9960506c90dfa6e3842e995f21eec2b32bce61bebe3b`.
- Playwright Chromium helyi, izolált HTTP fixture-rel futott. Nem valódi production session, nem Worker/D1/R2 teszt, nincs production tartalomírás vagy publish.

## Lefedés

A jelenlegi registry összes 74 PARTIAL elemén ellenőrzi a típushoz tartozó Inspector útvonalat és mezőszerződéseket, a névmező validációját, a közös responsive háttér-/szövegszín és tipográfiai mezőket, desktop és mobil értékeket, Save/reload és külön Publish viselkedést, valamint a publikus fixture számított stílusát. Az üres név hibája az érvénytelen mentést blokkolja és hozzáférhető validációt ad; Save a publikált snapshotot nem módosítja; külön Publish viszi át az értéket.

A parancs shard nélkül futott, ezért a teljes 74-es katalógust járta végig. A CI workflow ezeket a típusokat 8 shardban futtatja; ez az egyfutásos teljes lokális lefedés jóval tovább tartott, mint a korábbi kisebb katalógusfutás.

## Acceptance-határ

A futás keresztmetszeti Inspector/Save–Publish regresszió, nem teljes elem-specifikus vagy teljes két-Creator acceptance. Az érintett EDT ID-k a meglévő nyilvántartásban **PARTIAL** maradnak; ez a bizonyíték egy részszeletet támaszt alá, nem teszi az ID-t VERIFIED-dá. Nincs új Worker-deploy, D1-migráció, production D1/R2 művelet vagy fizetős szolgáltatás.
