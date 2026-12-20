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

### Éles release

- Commit: `dbd75a0d673534167341a0255ae87bb0ec2cc896` a `v2/foundation` ágon; a remote HEAD az ellenőrzéskor egyezett.
- Wrangler `deploy --dry-run`: PASS; automatikus Cloudflare Worker deployment ID `aa54d74b-e085-4799-9f4f-72737935a9c6`; verzió `aa9d1d31-f335-441a-a320-9138a49b24ac`, forgalom **100%**.
- `GET /api/health`: HTTP 200, `ok:true`.
- Production hash összevetés: `public/editor-v2/app.js` SHA-256 `23964ab1f81a7fab083a2c4ce939d07707f0311f7e1b05f8a506063e450476c1`; `public/editor-v2/core/layer-search.js` SHA-256 `c05e754cb08a0da8e2fb2e54ad3d8f774560b2fd386d062937ca261d3c03f8d7`. Mindkét élő asset bájtról bájtra egyezett a commit forrásával.
- Éles D1 SELECT-only elő- és utóellenőrzés azonos eredménnyel: pages **46**, editor revisions **793**, media **42**, legutóbbi migration ledger **80**. Mindkét query **882 rows_read / 0 rows_written**. D1, R2, titok vagy alkalmazásadat nem módosult; migráció nem futott.
- Költségkapu: új Cloudflare-erőforrás vagy csomag nem jött létre, Worker usage model `standard`. A D1 elő-/utólekérdezés együtt **1 764** sort olvasott, ami a Cloudflare hivatalos pricing oldala szerinti Workers Free **5 millió/nap**, illetve Workers Paid **25 milliárd/hó included** keret alatt van. A GitHub repository public; CI Action futás kapcsán számlázható privát repository perc nem merül fel. A billing endpoint ehhez a kapcsolathoz nem olvasható; nem történt plan/előfizetés változtatás.
- Exact-SHA GitHub a `dbd75a0d673534167341a0255ae87bb0ec2cc896` runtime commiton: Editor Core Test `#4441` **PASS**, benne mind a 12 layout shard; Canonical Creator Platform Plan `#1710` **PASS**; Canonical Plan Active Point Audit `#1265` **PASS**; F0 baseline checks `#2715` **PASS**; Production Worker source smoke `#980` **PASS**; Twitch Integration Check `#3812` **PASS**. A teljes helyi, 101 fájlos browser suite-et nem futtattam végig; a módosított rétegfa csomag helyben **14/14**, távolról pedig a teljes 12 shard **PASS**.

A teljes rétegfa virtualizációja, nagy oldalakon a fókusz/drag/resize bounded munkája, bulk átnevezés és dependency preview, grouping/wrapping és az EDT-011 teljes rétegfa-szerződése továbbra is OPEN. A felhasználói, két tenantos, mobil/fizikai acceptance külön kapu marad. Nincs D1/R2 vagy más termékadat-módosítás.
