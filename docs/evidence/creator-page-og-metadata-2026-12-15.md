# Oldalszintű Open Graph Inspector — 77.44.7.D / D-06 részkiadás

## Megvalósítás

Az Editor oldalszintű Inspectorába került egy „SEO és megosztás” csoport. A megosztási cím (legfeljebb 120 karakter) és leírás (legfeljebb 300 karakter) a Page Modelben tárolódik, validált, undo/redo-képes parancson keresztül. A detached page template a mezőket átviszi. A publikus oldal kizárólag a közzétett snapshotból rendereli az Open Graph mezőket, escaped attribútumokkal; az oldal címe és URL-je, a canonical és a publish külön határa változatlan. Az előnézet `noindex`, és nem kap publikált közösségi metaadatot. Nincs séma-, D1- vagy R2-módosítás.

## Pontos forrás és helyi ellenőrzés

Runtime commit: `48d3ce0562c800724bf208a8a459b9e462df6090` (`feat(editor): add tenant-scoped Open Graph page fields`), normál fast-forward a `v2/foundation` ágra.

- `npm run test:editor` — 730/730 PASS.
- `npm run test:web013` — 161/161 PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/web013-runtime.test.js` — 13/13 PASS.
- `npm run typecheck` — PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js` — 19/19 PASS.
- `node --test public/editor-v2/tests/command-history-regression.test.js public/editor-v2/tests/component-instances.test.js` — 37/37 PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — 1/1 PASS, két izolált tenanttal és valós Worker/D1/Chromiummal.
- `python3 tests/plan-contract.test.py` — 22/22 PASS; canonical master 13/13 fájl és 396 mapping; aktívpont-audit `77.44.7.D`, acceptance OPEN; traceability builder és `git diff --check` PASS.
- `npx wrangler deploy --dry-run` — PASS, 552 asset; ez nem élesítés.
- Production D1 előellenőrzés SELECT-only, 0 írt sor; nincs migráció vagy éles adatírás.

## CI, build és éles forrás

Cloudflare Worker Build `8f25a0fe-0b83-424b-917f-15913f346f10` exact-source success. Deployment `38ef73cb-131a-46e6-8b8f-f79eef0f38fc`; Worker version `79138d8a-816c-4b3d-9921-df8d04a55d8c` (#4815), 100% forgalom. Production `/api/health` és `/editor-v2/` HTTP 200. A hat módosított publikus JavaScript asset SHA-256 értéke egyezik a commitban lévő forrással.

Exact-SHA GitHub workflowk: F0 `49578872462`, canonical plan `49578872218`, active point audit `49578872287`, Twitch `49578872248`, és Production Worker source smoke `49578872168` — mind SUCCESS. Az Editor Core `49578872201` a rögzítéskor IN_PROGRESS volt. Típusellenőrzés, Editor unit tesztek és több kapcsolódó Chromium/job lépés már PASS; az `Run Editor browser layout regression` még futott. Nem minősítettük sikeresnek, és nem indítottunk párhuzamos újrafutást.

## Határ és nyitott kapuk

Ez az SEO/social metadata egy részfunkciója. Open Graph kép, Twitter-specifikus kártyabeállítások, teljes SEO-audit és a 38.15-ös további SEO-követelmények ebben a részkiadásban nincsenek lefedve. A teljes `77.44.7.D`, D-06, D-01–D-07, teljes D és Visual Editor továbbra **OPEN / NOT CERTIFIED**. A bejelentkezett fizikai desktop/Android acceptance a teljes scope végén marad.
