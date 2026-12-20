# D-06 rétegfa virtualizáció — 2026-12-20

**Státusz: részfunkció / release candidate.** A 38.4 szerinti nagyoldalas rétegfa teljes elfogadását nem jelenti. A D-06 és az EDT-011 továbbra OPEN / NOT CERTIFIED.

## Megvalósítás

- A rétegsorok a hierarchiát megtartó, lapos fa-listában jelennek meg; minden sor megőrzi a `treeitem` szerepet, a mélységet, a testvérpozíciót és a testvérszámot.
- 120 vagy kevesebb, az adott nézetben látható sornál a teljes fát rendereli. Ennél nagyobb fánál fix, 92 px-es sorgeometriát, legfeljebb 580 px-es görgetőablakot és 16 soros overscant használ. A 900 testvérelemes próbán a DOM legfeljebb 56 sor alatt maradt; a viewport geometriája mellett a normál ablak 39 sor, fókuszált vagy mozgatott sor külön hozzáadható.
- A név teljes panel-szélességet kap. A négy rétegakció külön sorban, legalább 44×44 px-es célterülettel marad használható mobilon.
- A keresés és az izolálás az összes érvényes rétegen fut, nem csak a DOM-ban éppen megjelenített sorokon. A szűrésből vagy összecsukásból kieső kijelölés megmarad; fókusz/„Kijelölt megkeresése” az ablakba hozza a célréteget.
- Görgetéskor a meglévő sor DOM-csomópontjait kulccsal újrahasználja, hogy a fókusz és a drag pointer-capture ne vesszen el az ablak eltolásakor. A drag-and-drop helyezési és zárolási ellenőrzései továbbra is a kanonikus hierarchy parancsokat használják.
- Nincs Page Model, D1, R2, session, jogosultság, Save vagy Publish változás.

## Ellenőrzés

Release előtti munkafán ellenőrizve; runtime commit, exact-SHA CI és deploy utáni forrás-egyeztetés még hátravan.

- Helyi Editor Core (`npm run test:editor`): 743/743 PASS.
- Rétegfa és duplikálás böngészőteszt: 19/19 PASS; a 900 testvérelemes próba igazolja a korlátozott DOM-ablakot, billentyűzetes elérést, keresést, fókuszmegőrzést és aktív drag alatti görgetést.
- Rétegfához tartozó magtesztek (keresés, izoláció, kijelölés, drag/drop, Page Model): 123/123 PASS.
- Cache/asset verziószerződés: 19/19 PASS.
- TypeScript: `npm run typecheck` PASS; `node --check public/editor-v2/app.js` és `git diff --check` PASS.
- Migration safety gate PASS; Wrangler deploy dry-run PASS (557 asset, 3326.72 KiB teljes / 722.81 KiB gzip).
- Production D1 csak olvasó előellenőrzés: `pages` 46, `editor_revisions` 793, `media` 42; legújabb ledger-sor a 80. `0078_media_asset_caption.sql`. A SELECT-ek összesen 882 sort olvastak, 0 sort írtak; nincs séma- vagy adatváltozás.
- Éles Worker állapot a változás előtt: `8aeeb0c0-b3ce-4839-b1c6-9a12847c4972`, 100%; `/api/health` HTTP 200. A változás éles forrás- és kiadási ellenőrzése még hátravan.

## Nyitott elfogadási kapuk

- Exact-SHA GitHub CI, éles asset/health/SHA egyeztetés és kiadás.
- Bejelentkezett, kézi desktop/mobil acceptance; hosszú drag-görgetés utáni tényleges drop még külön nincs igazolva.
- A 38.4 többi nyitott része: grouping/wrapping teljes folyamata, bulk rename és dependency preview; a teljes Editor-funkcióparitás, két tenantos acceptance és D-06 zárás.
