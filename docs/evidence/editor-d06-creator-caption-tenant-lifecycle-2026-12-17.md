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

## Exact-SHA CI és éles kiadás

- Forráscommit: `c0f2a405b3ae6f48564154ef728371ec7ba1b881` (`fix(creator): allow tenant media captions`), push a `v2/foundation` ágra.
- Exact-SHA GitHub Actions — **minden futás PASS**: Editor Core Test `49971450951` (mind a 4 browser shard sikeres), F0 baseline `49971450875`, Canonical Plan Active Point Audit `49971451072`, Canonical Creator Platform Plan `49971450992`, Production Worker source smoke `49971450935`, Twitch Integration Check `49971450873`.
- Éles kiadás: `WRANGLER_SEND_METRICS=false npm run deploy:safe` **PASS**; a migration safety gate lefutott, D1 migrációt nem alkalmazott, új assetet nem töltött fel. A `v2/foundation` pontos forrás kiadási verziója `c5b84a79-fb29-448e-bc5d-1f824bd5ec7a`, 100%-os forgalmi súllyal; deployment `aee8c0f3-681f-4b16-bf63-d2bfbae9ef66`.
- Kiadás utáni `/api/health?release=c0f2a405b3ae6f48564154ef728371ec7ba1b881` — **HTTP 200**, Worker `2.0.0`.
- Kiadás utáni production D1 csak olvasási lekérdezés: a legutóbbi migráció `0078_media_asset_caption.sql`; `rows_written=0`, `changes=0`, `changed_db=false`.

## Kiadási határ

Ez a bizonyíték csak a caption Creator-route mentését és két tenant közti izolációját igazolja. A D-06, RES-007 és a teljes Visual Editor elfogadása **OPEN / NOT CERTIFIED** marad.

## Felhasználó által végzett éles ellenőrzés

2026-12-17-én a felhasználó visszajelzése szerint mind az öt kézi ellenőrzés PASS volt a második, Tina Creator-fiókkal: a kép és caption látszott Tina médiatárában; az Editor átvette a captiont; újratöltés után is megmaradt; a publikus Merch oldal csak külön közzétételkor változott; a módosítás visszaállítása után a SANCI médiatárban Tina képére nem volt találat. A böngésző kezelése nem volt elérhető ebben a chatben, ezért az eredményt a felhasználó beszámolója rögzíti, nem önálló képernyőfelvétel vagy automatizált production trace. Ez a caption-lifecycle részfolyamat production PASS, nem a teljes D-06 vagy RES-007 elfogadása.
