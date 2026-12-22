# D-06 — Galéria reszponzív Médiatár-képek

**Állapot:** megvalósított EDT-018 részblokk. A 77.44.7.D, a teljes D-06 és a Visual Editor elfogadása OPEN / NOT CERTIFIED marad. A teljes Editorial/Creator kézi acceptance a közös, tervezett lezáró kapu.

## Változás

- A galéria minden képéhez külön, opcionális Tablet és Mobil Médiatár-választó került. Üres értéknél a kiválasztott alapképet használja.
- Az Editor privát, ugyanazon webhelyhez kötött `/api/admin/media` útvonalakat, a publikus renderer csak publikált `/media/{id}` hivatkozásokat bocsát ki. A nagyított nézet továbbra is az alapképet használja.
- A közös Save/Publish validátor hibás pickerazonosítót elutasít; a publikálás site- és MIME-követelménye a variánsokra is érvényes. A médiahasználati index az egyes galériasorok tablet/mobil hivatkozását is mutatja, és az archiválás ugyanúgy tiltott, amíg hivatkozás létezik.
- A piszkozat mentése nem módosítja a publikus galériát. A változás nem igényel D1-migrációt, éles D1/R2 műveletet, új szolgáltatást vagy díjat.

## Ellenőrzés

- `node --test public/editor-v2/tests/element-content.test.js` — **70/70 PASS**: responsive picture renderelés, alapképes lightbox, hibás/private pickerértékek elutasítása.
- `npm run test:media` — **148/148 PASS**: site/MIME publish gate, pontos tablet/mobil usage path, archiválási védelem.
- `node --test tests/browser/editor-media-source-switch.test.js` — **6/6 PASS**: 390px és 1366px, picker, Save/reload, a külön Publish előtti publikus változatlanság és publikált galéria `<picture>` források.
- `npm run test:editor` — **767/767 PASS**.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `python3 tests/plan-contract.test.py` (**22/22**), traceability (`396 mappings`) és canonical-plan ellenőrzés — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 562 asset; nem történt feltöltés vagy deploy.
- Production D1 preflight a Cloudflare D1 query API-n keresztüli SELECT volt: utolsó nyolc ledger-bejegyzés között `0078_media_asset_caption.sql`, `rows_written: 0`, `changed_db: false`.
- `tests/browser/editor-content-system.test.js` — **2/2 PASS** az új picker-mezők mellett.

## Éles kiadás

- Runtime commit: `72e45f89d07df886da04acc6206575f4cc22aaab` a `v2/foundation` ágon.
- Cloudflare Worker #4920, version `53316a2c-a16a-47f1-a1fb-c2a505f90ab6`, deployment `243ff285-8a2d-4b4f-bf4d-567d280ee12d`, **100%** forgalom.
- Production `/api/health` — HTTP **200**. Az élő `public/editor-v2/core/authored-content.js` SHA-256 (`3f5e70699eff2c45dcf6fbf33cef61eaa80eaa2282490c406eb8358e0ad7d75e`) egyezik a lokális assettel. Production Worker source-smoke #1029 **PASS**.
- Exact-SHA Editor Core #4524 **PASS**, a main job és mind a 15 böngészőshard sikeres; F0 #2797, Twitch Integration #3894, Canonical Plan #1779, Active Point Audit #1328 és Production Worker source smoke #1029 mind **PASS**.

## Korlát

Ez a részblokk nem igazolja a két-tenant teljes médiatár- és Editor-paritást, a kézi gallery variáns acceptance-t, a teljes D-06-ot vagy a Visual Editor lezárását. A termékadatokat és user piszkozatokat a fejlesztési tesztek nem publikálták.

## Carousel-diák kiterjesztése (2026-12-21)

A következő, összefüggő részblokk ugyanazt az opcionális tablet/mobil médiaválasztást a Carousel minden diájára is kiterjesztette. A shared Save/Publish validátor, a publikált `<picture>` renderer és a médiahasználati/archive guard már közös volt, ezért a változás nem igényelt API- vagy sémamigrációt. A piszkozat mentése önmagában továbbra sem változtatja meg a publikus oldalt.

- `node --test public/editor-v2/tests/element-content.test.js` — **70/70 PASS**, Carousel tablet/mobil `<picture>` renderelés.
- `npm run test:media` — **148/148 PASS**, tenant/MIME publication gate, Carousel item-szintű használati útvonal és archiválási védelem.
- `node --test tests/browser/editor-media-source-switch.test.js` — **6/6 PASS**, 390px és 1366px, kép/galéria/Carousel picker, Save/reload, külön Publish előtti publikus változatlanság és mindhárom renderer.
- `npm run test:editor` — **767/767 PASS**; `npm run typecheck` — **PASS**; `npm run test:web013:migration-gate` — **PASS**.
- Plan contract **22/22**, traceability **396 mappings**, canonical-plan és `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 562 asset; nem töltött fel és nem telepített.

A fenti tesztek automatizáltak; nem helyettesítik a később esedékes, egyesített kézi Editor acceptance-t. A Carousel-részblokk önmagában nem zárja le az EDT-018-at, a D-06-ot, a 77.44.7.D-t vagy a Visual Editort.

### Carousel runtime-kiadás és exact-SHA utókövetés

- Runtime commit `4d2b1806b3b2be53fc21d89eba25273e40ec372e`, branch `v2/foundation`. A meglévő Cloudflare automatikus Worker Build kiadta; aktuális production version `ea492bd5-5240-4261-a136-dac759015c49`, **100%** forgalom. A teszt-only `2db00302875b3b6797fa3e4cad593eb93c226e84` commit nem indított új kiadást.
- Production Worker source smoke #1030 **PASS**: health **200**, a módosított publikus Editor assetek élő SHA-256 értékei pontosan egyeztek a runtime commit tartalmával.
- Exact-SHA Editor Core #4525 először **FAIL** lett, mert a régi typed-content browser regression a galériasorban egyetlen pickerre szűkítetlen lokátort használt. A tesztet az alap `assetId` mezőre szűkítettem; `node --test tests/browser/editor-content-system.test.js` **2/2 PASS**, majd Editor Core #4526 **PASS**, main job és mind a 15 layout shard sikeres.
- Exact-SHA F0 #2798 és teszt-only SHA #2799, valamint Twitch #3895 és #3896 **PASS**. A runtime SHA-n a Canonical Creator Platform Plan #1780 és Active Point Audit #1329 is **PASS**.
- Az éles D1 migration ledger SELECT-only preflightja a `0078_media_asset_caption.sql` bejegyzést mutatta utolsóként (`rows_written: 0`); migráció, D1/R2-írás és adatváltoztatás nem történt.

Az EDT-018, a teljes D-06, a `77.44.7.D` és a teljes Visual Editor továbbra is **OPEN / NOT CERTIFIED**. A teljes scope kézi, egyesített acceptance-próbája továbbra is a későbbi lezáró kapu.
