# EDT-013 — accountváltáskor a korábbi Editor-munkaterület lezárása

## Igazolt probléma és javítás

Az EDT-012 session-owner regressziója reprodukálta, hogy az Editor felismerte az accountütközést és letiltotta a Save-ot, de az előző fiók oldala látható maradt. A generikus revízióütközés-panel helyi piszkozat-exportot is kínált, ami félrevezető volt az új account számára (az export végpontja külön tulajdonos-ellenőrzést végzett).

A session owner eltérés most lezárja a megnyitott dialógusokat, elrejti és `aria-hidden` állapotba teszi a korábbi fejlécet és workspace-t, letiltja a Save/Publish útvonalakat, eltávolítja a régi piszkozat-export/másolat műveleteit, és az egyetlen folytatási művelet a hitelesített saját munkaterület újratöltése. Mobilnézetben is fedő, fókuszált account-figyelmeztetés jelenik meg. A rejtett Editor adatot nem mentjük és nem publikáljuk.

## Ellenőrzések

- A regresszió előtte FAIL volt: session-owner eltérésnél a workspace `aria-hidden` nélkül maradt.
- `node --test tests/browser/editor-layer-tree-persistence.test.js` — **26/26 PASS**, két Creator tenant, colliding layer ID-k, accountváltás, mobil prompt és Save/Publish/export tiltás.
- `node --test tests/browser/editor-selection-breadcrumb.test.js tests/browser/editor-selection-draft-guard.test.js` — **10/10 PASS**; Canvas/Layers/Inspector selection sync, mobil/desktop és félkész Inspector/Canvas bevitel.
- `node --test public/editor-v2/tests/layer-selection.test.js` — **4/4 PASS**, root/stale/locked target és zárolt ős atomikus elutasítása.
- `npm run test:editor` — **763/763 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**; app.js és editor.css release-kulcs ellenőrzése.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `npm run deploy:safe -- --dry-run` és `git diff --check` — **PASS**.
- Exact-SHA CI `dae84ddf591c41a17bb7ae30518e5cf02d5238cf`: F0 baseline `50845700225` **PASS**, Worker source smoke `50845700404` **PASS**, Twitch `50845700194` **PASS**. Editor Core `50845700195` **FAIL**-elt egy régi local-recovery tesztelvárás miatt, amely még látható A-fiók tartalmat várt accountváltás után. A tesztet a privacy-lock szerződésre igazító test-only follow-up `9df43683b69a6d01c72c256e68e7c7edfa3da279` tartalmazza; az érintett böngészőteszt helyben PASS. A follow-up SHA F0 `50847438545`, Editor Core `50847438613` és Twitch `50847438392` **PASS**; az Editor Core összes 12 layout shardja és az `editor-core` job sikeres. Ez test-only CI-futás, runtime forrást nem változtatott.

## Kiadás és tenant-adatok

- Commit [`dae84ddf591c41a17bb7ae30518e5cf02d5238cf`](https://github.com/sanci9517/sanci9517/commit/dae84ddf591c41a17bb7ae30518e5cf02d5238cf), fast-forward a `v2/foundation` ágra.
- Cloudflare deployment `3742375b-3cc2-4cdc-8991-e032330f2848`, Worker version `7156e4a7-94c5-47bb-907e-d2f6248a027f`, **100%** traffic.
- Production `/api/health`: **HTTP 200**. A live Editor index, cache-keyed app.js és editor.css SHA-256 egyezik a lokális, kiadott forrással: index `950464a4efdc0177854af9ce310a4d02a2b8c23e526f398df6b8844599a55d86`, app `b271a2a06717c41041c5d7889c275cf0c32d74a9288460cf0ca1625bdc201bb3`, CSS `6f533f13ff10ed7dfce9bcb172b37d3d47672c926969e116086c16fd97039294`.
- Production D1 preflight/postflight SELECT-only: **80** migráció, legutóbbi `0078_media_asset_caption.sql`; `rowsWritten=0`. Nem történt migráció, D1/R2 írás vagy törlés.
- Nincs új fizetős szolgáltatás vagy ismert új költség.

## Státusz és korlát

EDT-013 **PARTIAL**. Ez az accountváltási UI-adatvédelmi és selection munkamenet-rész, nem a teljes EDT-013, D-06, a teljes Visual Editor vagy a két-user teljes acceptance igazolása. A konszolidált kézi/fizikai Editor-elfogadás a teljes Visual Editor terv szerinti kapujáig halasztott.

## Vágólap tenant-határának célzott böngésző-ellenőrzése — 2026-12-21

A tulajdonosi kézi próba a böngésző vágólap-engedélye nélkül nem tudta igazolni a Ctrl+C / Ctrl+V-t. A célzott regressziós teszt ezt közvetlenül lefedi: `tests/browser/editor-node-clipboard.test.js` **3/3 PASS**. A Chromium-tesztben a `navigator.clipboard` szándékosan hiányzik; Alpha Ctrl+C után az azonos logikai page/node ID-jű Bravo fiókban a beillesztés tiltott és nem küld Save/Publish írást. Bravo a saját rétegét vágólap-API nélkül másolja/beilleszti a piszkozatba, majd Alpha-ra visszaváltáskor az újratöltött munkamenetben Bravo vágólapja nem áll vissza. A teszt az exact-SHA Editor Core CI `50906113527` sikeres futásában is benne volt.

Ez az automatizált, két-tenant vágólap-ellenőrzés feloldja a böngésző-engedélytől függő **vágólap-próba** blokkolóját; a két fiókos teljes munkafolyamat, szerepjogosultság-, médiatár-, integration-, publikus paritás- és összevont kézi/fizikai elfogadás továbbra is nyitott. Ehhez a vágólap részpróbához külön tulajdonosi kézi beavatkozás nem szükséges.
