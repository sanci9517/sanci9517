# 77.44.7.D D-06 — Canvas/publikus összevetés tiszta pillanatképpel

Runtime commit: `8acb7e3c576a3736b147d3991ef9c6f19099133c` (`v2/foundation`). Ez a részfunkció nem zárja le a D-06-ot, a teljes Visual Editort vagy a QA-18 kézi elfogadást.

## Változás

- A Canvas/publikus összevetés nem indul el, ha az oldal piszkos, mentés alatt áll, konfliktusban van, helyreállításra vár, vagy befejezetlen Inspector-bevitel van.
- Ha a mérés megkezdése után változik a mentési állapot, a korábbi szerver-pillanatkép mérését elveti, és kiüríti az eltéréslistát.
- Az összevetés kizárólag olvas; nem ment és nem publikál. A dialógus szövege jelzi az elmentett pillanatkép követelményét.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-public-parity-compare.test.js` — PASS. Tartalmaz egyező mentett állapotú összevetést, mentetlen kezdőállapot tiltását, mérés közbeni módosítás miatti késői válasz elvetését, viewport-váltás miatti elvetést és írás/publikálás hiányát.
- `node --experimental-vm-modules --test public/editor-v2/tests/structure-diagnostics.test.js` — PASS, 7 teszt.
- `npm run test:editor` — PASS, 735 teszt.
- `npm run typecheck -- --pretty false` — PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js` — PASS, 19 teszt.
- `python3 tests/plan-contract.test.py` — PASS, 22 teszt.
- `python3 scripts/check-canonical-plan.py` és `python3 scripts/build-feature-traceability.py --check` — PASS, 396 forrás-hozzárendelés.
- `npx wrangler deploy --dry-run` — PASS; Worker csomag elkészült.

## Éles ellenőrzés

- Éles Worker: `2d682089-effb-4b58-bc0e-fdb9ca2d5b63`, 100%; a push után a Cloudflare Workers Builds kezelte a kiadást.
- `/api/health` — HTTP 200, `ok=true`.
- `public/editor-v2/app.js`: helyi és éles SHA-256 egyezik: `ac120e8d815e272178ef86bbab9e65f81866fdb16158423989820441080ac544`.
- `public/editor-v2/index.html`: helyi és éles SHA-256 egyezik: `43e7f0a633707139462236f649a666d53e7f978bcab7dfcbebca4be43a7dddbb`.
- Éles D1 csak olvasó preflight: `d1_migrations` 80 sor, legnagyobb ID 80, `rows_written=0`. Nem történt migráció vagy D1/R2-módosítás.
- Pontos SHA GitHub Actions mind PASS: [Editor Core `50233862343`](https://github.com/sanci9517/sanci9517/actions/runs/50233862343), [Twitch `50233862329`](https://github.com/sanci9517/sanci9517/actions/runs/50233862329), [F0 `50233862362`](https://github.com/sanci9517/sanci9517/actions/runs/50233862362), [Canonical Plan `50233862274`](https://github.com/sanci9517/sanci9517/actions/runs/50233862274), [Active Point Audit `50233862355`](https://github.com/sanci9517/sanci9517/actions/runs/50233862355), [Production Source Smoke `50233862241`](https://github.com/sanci9517/sanci9517/actions/runs/50233862241). Az Editor Core minden 12 layout-shardja is sikeres.

## Nyitott elfogadási pont

QA-18 W2-03 eredeti tíz geometriai eltérését nem lehet történeti v102 oldal- és viewport-snapshot nélkül egyenként besorolni; ez az automatizált javítás nem állítja, hogy ezeket utólag megmagyarázta. A mostani működés megelőzi a nem azonos mentési állapotból származó hamis eltéréslistát. W2-03, W13-01 és a D-06 teljes funkcionális/emberi acceptance státusza OPEN marad.
