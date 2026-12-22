# D-06 — A dekoratív kép explicit kezelése

**Állapot:** EDT-018 hozzáférhetőségi részblokk. A `77.44.7.D`, a teljes D-06 és a Visual Editor elfogadása OPEN / NOT CERTIFIED.

## Változás

- Az Image, Gallery, Carousel és lenyitható tartalmak képelemei explicit `decorative` kapcsolót kaptak. Bekapcsolva a kép üres alt szöveget és `aria-hidden` jelölést kap; az adat csak boolean `true` esetén érvényes.
- A nem dekoratív képhez továbbra is leírás vagy képaláírás kell. Hibás szöveges flag nem kerüli meg a publikálási ellenőrzést; a galéria és Carousel képnél a forrás, a tenant-azonosság és a MIME kapu változatlan.
- A piszkozat mentése továbbra sem publikál. Nem módosult séma, D1/R2 adat vagy díjköteles szolgáltatás.

## Ellenőrzés

- `node --test public/editor-v2/tests/element-content.test.js` — **71/71 PASS**, díszítő/nem díszítő, hibás flag, hiányzó és idegen tenant média.
- `node --test tests/editor-accessible-icon-label.test.js` — **PASS**, hiányzó alt és hibás díszítő flag megakadályozza a publikálást.
- `node --test tests/browser/editor-media-source-switch.test.js` — **6/6 PASS**, Image/Gallery/Carousel dekoratív állapot mentése, újratöltése, piszkozat/public verzió szétválasztása és külön Publish.
- `npm run test:media` — **148/148 PASS**.
- `npm run test:editor` — **768/768 PASS**.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `python3 tests/plan-contract.test.py` (**22/22**), traceability (396 mapping), canonical-plan ellenőrzések és `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 562 asset; nem töltött fel és nem deployolt.
- A prod D1 legutóbbi read-only ledger preflightja `0078_media_asset_caption.sql` mellett 0 írást mutatott. Ehhez a kódblokkhoz nem kell adatbázismigráció.

## Kiadás

- Runtime commit: `ffc59ada3944c092478550e30c8d0be136385204` (`v2/foundation`).
- Cloudflare Worker #4922, version `ce1e1a3f-8a4d-426a-984e-fe97b023bd3a`, deployment `986e1d32-a131-4eeb-bbdc-3256f5fca72c`: **100%**.
- Production `/api/health?release=<SHA>` — HTTP **200**; Worker source-smoke #1031 **PASS** a commit módosított publikus assetjeire.
- Exact-SHA Editor Core #4527 — **PASS**, a főjob és mind a 16 böngészőshard sikeres. F0 #2800, Twitch Integration #3897, Canonical Creator Platform Plan #1781 és Active Point Audit #1330 — **PASS**. A Twitch workflow deploy-lépése kihagyottként szerepelt; a külön Cloudflare ellenőrzés igazolta a legfrissebb 100%-os verziót és a módosított publikus assetek egyezését, ezért deployt nem ismételtem.
- `docs/evidence/dev-metrics/runs/2026-12-22/20261222003050-77f0fe16.json` — 547 másodperces fejlesztési blokk.

## Korlát

Ez a blokk nem igazolja az Editor teljes D-06 elfogadását, a két tenant teljes paritását vagy a Visual Editor lezárását. A kézi teljes acceptance kapu nyitva marad.
