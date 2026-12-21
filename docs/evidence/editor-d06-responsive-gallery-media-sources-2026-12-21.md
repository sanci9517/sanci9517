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
- A `tests/browser/editor-content-system.test.js` ismételt célfuttatása és a remote exact-SHA CI/release a kiadás előtti folytatásban rögzítendő.

## Korlát

Ez a részblokk nem igazolja a két-tenant teljes médiatár- és Editor-paritást, a kézi gallery variáns acceptance-t, a teljes D-06-ot vagy a Visual Editor lezárását. A termékadatokat és user piszkozatokat a fejlesztési tesztek nem publikálták.
