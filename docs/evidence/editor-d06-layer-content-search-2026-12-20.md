# D-06 rétegfa tartalmi keresés — 2026-12-20

**Státusz: részfunkció / SOURCE CANDIDATE.** A 38.4 szerződés nyitott „név- és tartalmi kereső” pontjához a meglévő Layers kereső bővült. A változás nem igazolja a 38.4 összes követelményét, az EDT-011 teljes acceptance-ét, D-06-ot, a két tenantos éles elfogadást vagy a Visual Editor befejezését.

## Viselkedés

- A kereső az ékezetet és kis-/nagybetűt figyelmen kívül hagyva névben, canonical node-típusban, strukturált authored copyban, alternatív szövegben, képaláírásban/feliratban és Rich Text tartalomban keres. Több keresőkifejezés mindegyikének egyeznie kell.
- A találat szülőútvonala látható marad; az egyező szülőket a nézet kibontja. A keresés nem írja át az oldalmodellt, kijelölést vagy eltárolt összecsukási beállításokat. Escape törli a szűrőt és visszaállítja a korábbi összecsukott nézetet.
- URL-eket, stílusokat, assetazonosítókat és belső node-azonosítókat nem indexel. A csomópontonként feldolgozott szöveg 8192 karakterre, a bejárási mélység 8 szintre korlátozott.
- Save és Publish nem indul keresésből.

## Tesztbizonyíték

- `node --test public/editor-v2/tests/layer-search.test.js`: **3/3 PASS**; ékezetfüggetlen authored/Rich Text keresés, szerkezetes tartalom, privát azonosító/URL/stílus kizárása, valamint túlméretes tartalom korlátozása.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-layer-tree-persistence.test.js`: **14/14 PASS**; valós Chromium kereső, név/típus/tartalom, kijelölés, collapse, account preference, két Creator eltérő szövege azonos node ID mellett, és Save/Publish elkülönítés.
- `npm run test:editor`: **740/740 PASS**.
- `npm run typecheck`: **PASS**.
- `npm run test:editor:layout`: a helyi, teljes 101 fájlos browser suite a releváns rétegfa-csomag előtt futásidő miatt megszakítva; ez nem PASS és nem helyettesíti a célzott **14/14** eredményt. Exact-SHA GitHub Editor Core browser CI release után ellenőrzendő.
- `git diff --check`: PASS.

## Kiadás és fennmaradó elfogadás

Runtime SHA, GitHub exact-SHA checks, Wrangler dry-run, D1 csak olvasási elő-/utóellenőrzés, Worker build és 100%-os rollout, valamint éles health és asset hash még nincs e lapon igazolva. A release után pontos eredményekkel kell frissíteni.

A teljes rétegfa virtualizációja, nagy oldalakon a fókusz/drag/resize bounded munkája, bulk átnevezés és dependency preview, grouping/wrapping és az EDT-011 teljes rétegfa-szerződése továbbra is OPEN. A felhasználói, két tenantos, mobil/fizikai acceptance külön kapu marad. Nincs D1/R2 vagy más termékadat-módosítás.
