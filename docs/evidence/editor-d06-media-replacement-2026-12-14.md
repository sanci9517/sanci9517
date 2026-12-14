# 77.44 / WEB-011 → 77.44.7.D D-06 – médiacsere, 2026-12-14

Állapot PARTIAL. A v2/foundation ágon a 72749732cf18c90919e25b2e205124ebcfb5017f keresést ad réteg, mező és azonosító szerint. Egy találat Enterrel választható ki. Megszakítás, 15 másodperces időkorlát vagy fiókváltás után a késői válasz nem módosíthatja a dokumentumot. Az újrapróbálás ismételt jóváhagyást igényel.

A 53fe12d6481c6cf848564bc229ee7593693eccb2 a mentés és közzététel visszaigazolásakor frissíti a médiahasználati listát. Előtte a közvetlenül ezután indított csere tévesen megváltozott hivatkozásokat jelzett. A hibát a helyi Workerrel reprodukáltuk, majd azonos műveletsorral ellenőriztük a javítást.

## Helyi PASS

- node --test --test-concurrency=1 tests/browser/d06-media-archive-save-publish.test.js tests/browser/editor-media-picker-pagination.test.js – 8 sikeres eset. Visszavonás, ismétlés, újranyitás, archiválás, fiókváltás, érintéses emuláció és billentyűzet 390, 768 és 1366 px szélességen.
- npm run test:media:storage – 3 sikeres eset, izolált D1/R2 és Chromium. A másik tenant hozzáférése és a másolt privát előnézeti link névtelen használata tiltott. A verzió visszaállítása új piszkozatot készít. A publikus kép kizárólag újabb publikáláskor vált, a korábbi publikus elérés 404-et ad.
- 33 célzott média- és gyorsítótárteszt, npm run typecheck, npm run test:editor, migrációs ellenőrzés, wrangler deploy --dry-run, tervszerződés (22), traceability és aktív tervpont audit sikeres.

## Automatikus kiadások

Mindkét kiadás előtt a D1 migrációs táblában 77 sor, max(id) 77, az ellenőrzés 0 sort írt. Mindkét build az npm run deploy:safe parancsot futtatta.

- 7274973 – build be1f7dd2-d6ef-4df9-8bce-7d3349d4a768, Worker e8e07217-1d51-42d1-be84-4257a57b63f3 100%.
- 53fe12d – build b76a5ae5-3fd6-4faf-93b0-d69ac0f5ec01, deployment e4a3b899-2546-4f71-953b-3247a8f28d2f, Worker a5e44651-027a-45fc-8b2c-ca8b92302532 100%.

Mindkét kiadás után /api/health ok, /editor-v2/, /editor-v2/app.js és /editor-v2/ui/media-reference-replacement.js SHA-256 egyezett az adott forrással. A bejelentkezett éles Admin és Editor, a teljes tenant- és fizikai eszközmátrix továbbra is nyitott. Éles tartalmat a tesztek nem módosítottak.

## GitHub Actions és F0

Az 53fe12d forráson a két tervellenőrzés, a Twitch és a Production Worker source smoke sikeres. Az Editor Core 49204616873 még futott a rögzítéskor, a Worker médiatesztje már átment. Az F0 49204616879 hibáját a publikálási teszt izolált környezetéből hiányzó médiapanel okozta. A hiba helyben reprodukálható volt. A teszt már ellenőrzi a 2. és 3. revízió megjelenését a frissítéskor. A javítással a 25 érintett teszt és az F0 munkafolyamat mind a 19 ellenőrző parancsa helyben sikeres. A tesztjavítás nem indít új távoli futást.

## Publikálás visszavonása és újraközlés

A 8c5ff3b206a97b373e2820ca6470ce472cf8b5bd alapon, az 53fe12d változatlan futtatott kódjával a helyi Worker, D1, R2 és Chromium célzott próbája sikeres.

`node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='D-06 bulk' tests/browser/media-worker-storage.test.mjs`

A További szerkesztőműveletek menüben a megerősítés elutasítása változatlan adatbázis-pillanatképet és nyilvános képet hagyott. Elfogadás után külön névtelen munkamenetben mindkét kép 404-et adott. A revíziószám és a piszkozat tartalma megmaradt. Újranyitáskor a szerkesztő megjelenítette a képeket, de csak a kifejezett újraközlés tette az aktív képet ismét nyilvánossá. A leváltott kép 404 maradt.

A 7274973 Editor Core futása (49201953190) sikeres. Az éles verzió változatlan, D1 77 migráció, 0 írt sor. A bejelentkezett éles próba továbbra is nyitott.

## Többszavas keresés a piszkozat médiahasználati helyein

Forrás 3b81f0d4c994781deb84aa0f2aacb7f57519f158. A kereső magyar ékezetek nélkül, eltérő szórenddel, mezőnévvel és azonosítórészlettel együtt is használható. Az „assetId MASODIK” korábban üres találati listát adott, most megjelenik a „Második kép”. Az egyes szavak ugyanahhoz az előforduláshoz tartoznak. A találat kiválasztása az összes érintett helyet megmutatja. Másik réteg vagy azonosító szavai nem kapcsolhatók hozzá. A keresés helyi, fiókváltáskor törlődik.

- PASS 27/27 – node --test --test-concurrency=1 tests/editor-public-asset-cache-bust.test.js tests/browser/editor-media-picker-pagination.test.js tests/browser/d06-media-archive-save-publish.test.js (390, 768, 1366 px).
- PASS – npm run typecheck, npm run test:editor (728 JS teszt a záró csomagban), npm run test:web013:migration-gate, wrangler deploy --dry-run, 22 tervteszt, 396 leképezés, aktív tervpont audit. D1 SELECT 77 migráció, max(id) 77, 0 írt sor.
- Az előző 53fe12d Editor Core 49204616873 sikeres. A teljes D-06 elfogadás továbbra is nyitott.
- Cloudflare build f3a3796d-1479-4e5e-93df-825a1d9c0c95 (npm run deploy:safe) sikeres, deployment 886bce62-a664-41f8-83bb-ac0e706892a3, Worker 2587cee5-d96d-49c8-809d-5d4f26dc4247 100%. /api/health ok, a szerkesztő HTML, app.js és media-reference-replacement.js SHA-256 egyezett. GitHub F0 és két tervellenőrzés sikeres, Editor Core 49214031581 a méréskor futott.
