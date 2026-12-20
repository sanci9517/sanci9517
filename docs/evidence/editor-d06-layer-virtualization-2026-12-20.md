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

Runtime commit és kiadás ellenőrizve; a feature teljes elfogadása továbbra is nyitott.

- Helyi Editor Core (`npm run test:editor`): 743/743 PASS.
- Rétegfa és duplikálás böngészőteszt: 19/19 PASS; a 900 testvérelemes próba igazolja a korlátozott DOM-ablakot, billentyűzetes elérést, keresést, fókuszmegőrzést és aktív drag alatti görgetést.
- A rétegreparentálást, drag/touch és Save/Publish izolációt fedő `editor-element-insertion.test.js`: 10/10 PASS; a teljes `editor-layout.test.js`: 5/5 PASS.
- Rétegfához tartozó magtesztek (keresés, izoláció, kijelölés, drag/drop, Page Model): 123/123 PASS.
- Cache/asset verziószerződés: 19/19 PASS.
- TypeScript, `node --check public/editor-v2/app.js`, feature crosswalk, tervszerződés 22/22, aktívpont-audit és `git diff --check`: PASS.
- Migration safety gate PASS; Wrangler deploy dry-run PASS (557 asset, 3326.72 KiB teljes / 722.81 KiB gzip).
- Production D1 csak olvasó előellenőrzés: `pages` 46, `editor_revisions` 793, `media` 42; legújabb ledger-sor a 80. `0078_media_asset_caption.sql`. A SELECT-ek összesen 882 sort olvastak, 0 sort írtak; nincs séma- vagy adatváltozás.
- Runtime commit: `c18f991cabd75cb2a985f628171b2faecaf4c483`; teszt-only korrekciós HEAD: `a6e35680eb6c2ef14d684b0667a475d6ebc0b414`. A második commit nem változtatott runtime fájlt.
- Exact-HEAD `a6e3568` GitHub Actions: Editor Core **#4445 PASS**, Twitch Integration **#3816 PASS**, Canonical Plan **#1714 PASS**, Active Point Audit **#1269 PASS**, F0 **#2719 PASS**. A shard 4 első próbája terheléses timeouttal leállt, az elkülönített job újrafuttatása **PASS**; a teljes workflow sikeres. A korábbi `c18f991` Editor Core #4444 a régi beágyazott-DOM tesztelvárás miatt hibázott; ezt a tesztet a flat tree `data-parent-id`/`aria-level` szerződésére állítottuk át.
- Automatikus Cloudflare deployment `ae7636d2-72a7-4a44-ba3a-e741e7f8d00f`, 2026-12-20 07:33 UTC; Worker version `cc1743e7-61a3-4c76-ae14-f5f1bd55e6c1` (#4871), **100%**. `/api/health` HTTP 200. A production source smoke **#983 PASS** a runtime commitre.
- Éles asset SHA-256 egyezés: `app.js` `7dba90e896d915baa414f7d0214f835ded78401479ed475be6f84b82859eadb0`; `editor-refresh.css` `2051aeaf1de76165223f2f56055541868d3cfcb09bb56f51b27ce0f6df412047`. Bejelentkezés nélküli `/editor-v2/index.html` GET 410-et ad; az HTML/route ellenőrzést az exact-source smoke végezte.

## Nyitott elfogadási kapuk

- Bejelentkezett, kézi desktop/mobil acceptance; hosszú drag-görgetés utáni tényleges drop még külön nincs igazolva.
- A 38.4 többi nyitott része: grouping/wrapping teljes folyamata, bulk rename és dependency preview; a teljes Editor-funkcióparitás, két tenantos acceptance és D-06 zárás.
