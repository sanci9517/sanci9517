# D-06: Creator caption mentése és tenantonkénti publikálása

## Eredmény

A Creator médiatárának asset PATCH allowlistje kihagyta a `caption` mezőt, ezért a felület meg tudta jeleníteni a képaláírást, de a Creator saját `/creator/{slug}/media?id=…` útvonalán nem tudta elmenteni. Az allowlist most a `caption` egymezős PATCH-et is engedi. A same-origin/session ellenőrzés, a mezőnkénti engedélyezés és a tenant/site szűrés változatlan.

A valódi Worker + izolált Miniflare D1/R2 + Chromium regresszió két külön regisztrált felhasználót futtat. A Bravo-fiók a saját médiatárába tölti fel a képet, elmenti a saját captiont, majd a saját `/creator/bravo/editor` felületén kiválasztja. Az Inspector előtölti a médiatár képaláírását; a piszkozat mentése után a caption újratöltéskor megmarad, és a külön Publish után a publikus kép kizárólag a Bravo oldaláról érhető el. Az Alpha-fiók nem olvashatja a Bravo assetet, nem érheti el a Bravo asset route-ját, és az Alpha médiatár-listája nem tartalmazza a Bravo assetet. A piszkozat mentése önmagában nem teszi nyilvánossá a fájlt.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, teljes Worker/D1/R2 kétfiókos regresszió.
- `npm run test:media` — **146/146 PASS**.
- `npm run test:media:storage` — **4/4 PASS** (Worker/D1/R2 and Chromium; 382 s).
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-media-source-switch.test.js` — **6/6 PASS**.
- `npm run typecheck` — **PASS**.
- `WRANGLER_SEND_METRICS=false npm run deploy:safe -- --dry-run` — **PASS**, Wrangler 4.130.0, 553 asset; a migration safety gate PASS.
- Read-only production D1 lekérdezés: `SELECT name FROM d1_migrations ORDER BY name`; 80 ledger sor, legutóbbi `0078_media_asset_caption.sql`, `rows_written=0`, `changes=0`, `changed_db=false`.
- `git diff --check` — **PASS**.

## Kiadási határ

Ez a bizonyíték csak a caption Creator-route mentését és két tenant közti izolációját igazolja. A D-06, RES-007 és a teljes Visual Editor elfogadása **OPEN / NOT CERTIFIED** marad. Ez a jegyzet a kódmódosítás előkészítésének része; exact-commit CI és a kiadás utáni Worker-verzió/health ellenőrzés külön kerül ide.
