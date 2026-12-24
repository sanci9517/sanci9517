# D-06 — Canvas és publikus oldal box-model paritás

## Eredmény

A Visual Editor „Publikus összevetés” diagnosztikája a stabil Page Model ID-val egyező rétegeknél a geometrián túl a számított box-model és alapvető elrendezési értékeket is összeveti: `box-sizing`, padding, grid/flex gap és igazítás, láthatóság, opacity és z-index. Az eltérő értékek a megfelelő réteg mellett magyarul megjelennek.

A mérési üzenet csak az összevetéshez szükséges, legfeljebb 500 csomópontot és property-nként legfeljebb 96 karaktert tartalmazó, ideiglenes BroadcastChannel-adat. A normalizáló hibás vagy túlméretes mérést elutasít. A külső margók szándékosan kimaradnak, mert a mobil alapstílus adhat automatikus, nem szerzői eltérést. Az összevetés továbbra is read-only; Save és Publish viselkedése nem változott.

## Ellenőrzések

- Célzott struktúra- és cache-bust tesztek: 36/36 PASS.
- Teljes `npm run test:editor`: 793/793 PASS.
- `tests/browser/editor-public-parity-compare.test.js`: 9/9 PASS (külön böngészőlap, stíluseltérés, legacy/authored, más site, dynamic/week/next/failed/horizontal visitor mód és viewport-resize).
- `npm run typecheck`: PASS.
- Migration safety gate, Workerd lock, 22 plan contract teszt, traceability (`396` forrás-hozzárendelés), canonical plan és active-point audit: PASS. Az audit a funkcionális elfogadást továbbra `NOT_CERTIFIED`-nek jelzi.
- `wrangler deploy --dry-run`: PASS.
- Éles D1 előellenőrzés: kizárólag `SELECT name, applied_at FROM d1_migrations ORDER BY name DESC LIMIT 10`; 10 sor olvasva, 0 sor írt, legutóbbi migráció `0078_media_asset_caption.sql`.

## CI és éles kiadás

Exact SHA `c342e0099ee6682d2c6241448951bd3598933ab5` a `v2/foundation` ágon. GitHub Actions: Editor Core #4607 PASS, F0 #2880 PASS, Twitch Integration #3977 PASS, Canonical Creator Platform Plan #1838 PASS, Active Point Audit #1380 PASS, Production Worker source smoke #1079 PASS.

A Cloudflare Worker `sanci9517-streamer-brand` deploymentje `7e413395-2a1e-48a2-ab87-5640b1aaccc6`; a version `f2221b41-df2a-4c06-8e7e-5ed82b62749e` 100%-os forgalmon. `/api/health` HTTP 200. Az éles `app.js`, `core/structure-diagnostics.js` és `page-renderer.js` SHA-256 értéke egyezik a commit forrásával.

## Állapot és elfogadási határ

Ez egy D-06 részfejlesztés, automatizált és éles forrásbizonyítékkal. Nem igazolja a teljes Editor A–F/D-01–D-07 követelményrendszert, a több-Creator teljes kézi elfogadását vagy a kész Visual Editort. `77.44 / WEB-011 → 77.44.7.D` OPEN / NOT CERTIFIED marad. D1/R2 adat nem íródott; új szolgáltatás vagy díj nem keletkezett.
