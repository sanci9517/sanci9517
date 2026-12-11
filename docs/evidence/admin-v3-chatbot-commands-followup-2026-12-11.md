# Admin v3 — Chatbot Parancsok követő javítása (2026-12-11)

## Videó-referencia és ellenőrzött hiány

A `SANCI_Studio_v3_teljes_bemutato.mp4` teljes bemutatóban: a 143 mp-es desktop Twitch-kezelés szűrt listanézetet és oldalra rendezett funkciókat mutat; a 250 mp-es Időzítők képernyő tömör munkalista; a 293 mp-es termékfelvétel rövid lépéses modal; az 500 mp-es 390 px Parancsok képernyőn a Parancsok az alapnézet, a fő „+ Új parancs” művelet azonnal látszik, és a chatbot feladatváltó a tartalom felett helyezkedik el.

A `v2/foundation` kiadott `9f6110b1311b5a4ee04ed18676eaefa528f06ad2` fájljai alapján a Chatbot már tartalmazott munkanézeteket és működő parancs/automatizáció/mobil kódot, de az alapnézet Áttekintés volt, a chatbot funkcióváltó külön bal railben állt, és a helyi Áttekintés közvetlen Twitch/Közösség modulugrást ajánlott. Ez jól magyarázza, miért maradt a valódi adminfelület szemmel láthatóan más a bemutatóvideótól.

## Változás

- A `#bot-commands-panel` az üres fragmentű Chatbot route alapnézete. A deep linkek, azonosító-nevek, panelgruppírozás és hash-váltás/böngésző-előre-vissza működés megmaradt.
- A Chatbot funkciók navigációja a munkaterület fölötti vízszintes task switcher. A keresés és mind a kilenc funkció elérhető maradt; a tablist vízszintes ARIA-orientációt és nyíl/Home/End billentyűs navigációt használ.
- A Parancsok maradt a dedikált feladatnézet; a + Új parancs gomb, meglévő piszkozat/mentés, lista szűrők, kijelölés, tömeges szerkesztés és minden parancsművelet az eredeti adatfolyamot használja. A sűrűbb sorok desktopon 3 oszloposak, 700 px alatt két oszlopra, 420 px alatt mobil sorokra váltanak.
- Kikerültek a chatbotból a Közösség/Twitch keresztmodul-gyorslinkek; az Admin shell közös menüje marad az oldalváltás módja.
- Visual Editor és publikus webhely assetjei nem változtak.

## Tesztek

- Chromium: `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/admin-chatbot.test.js tests/browser/admin-chatbot-flow.test.js tests/browser/chatbot-studio-command-library.test.mjs tests/browser/chatbot-studio-command-organization.test.mjs` — **23/23 PASS**. A Playwright tesztet a sandboxolás nélküli Chromium futtatási engedélyezett környezetében hajtottuk végre, mert az alap sandbox a Crashpad socketnél SIGTRAP-pel leállt.
- `node --check public/admin-chatbot.js` — PASS.
- `python3 scripts/check-canonical-plan.py` — PASS, 13 master fájl, egy aktív kurzor, 396 mapping; funkcionális elfogadás NOT CERTIFIED.
- `python3 scripts/build-feature-traceability.py --check` — PASS, 396 source mapping.
- `git diff --check` — PASS.
- `XDG_CONFIG_HOME=/tmp/sanci9517-wrangler-config WRANGLER_SEND_METRICS=false ./node_modules/.bin/wrangler deploy --dry-run` — PASS; 544 asset, 3116.13 KiB / 666.35 KiB gzip.

## Adat- és kiadási kapuk

- D1 API kizárólag két SELECT-et fogadott: schema összesítés `rows_read=973`; migrációs ledger `rows_read=154`; mindkét kérés `rows_written=0`, `changes=0`, `changed_db=false`. Sem séma-, sem adatváltozás nem történt.
- Runtime forrásváltozásnál a release még **PENDING**. A bevezetés után a commit, pontos Worker verzió/100% traffic, health HTTP és a módosított publikus assetek SHA-256 hash-egyezése rögzítendő.
- Jelenlegi baseline Worker: deployment `43ae1ffc-8090-4800-bdb2-6cb94933ab13`, verzió `9dc8a59a-92be-496b-bcfc-6898017afcc3`, 100% (2026-12-11 20:51:45 UTC).

## Hatókör és maradék

Ez egy Chatbot munkanézet szelet, nem a teljes v3-bemutató megvalósítása. A többi Admin oldal, a többi chatbot panel teljes layout-paritása, minden oldalon világos/sötét screenshot-elfogadás, teljes jogosultsági/tenant-mátrix és két-felhasználós integráció továbbra nyitott. A fő admin dizájn állapota **OPEN / PARTIAL / NOT CERTIFIED**.
