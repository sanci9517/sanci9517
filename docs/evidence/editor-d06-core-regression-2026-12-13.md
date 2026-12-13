# WEB-011 / 77.44.7.D – D-06, Editor Core regresszió

A tesztek alapja a v2/foundation b219fd30884be613c2827fa6f7c9df4e13aa6b16 commitja.
A runtime változatlan a 2d833928663e2c3ce0ce75f56ae3a7803f86a488 kiadáshoz képest.
A [49125298711 futás](https://github.com/sanci9517/sanci9517/actions/runs/49125298711)
46 hibája 12 fájlt érintett. Két fájl már javítva volt a kiinduló HEAD-en.

Az Admin tesztkiszolgálók a Worker /admin/media útvonalát szimulálják.
A korábbi közvetlen HTML-címen a közös navigáció eltávolította az Editor-hivatkozást.
A V3 lapfülek váltása és az aszinkron fókuszmegőrzés külön ellenőrzött.
Az izolált D-06 próba a mentés utáni újratöltést, a publikált kép megőrzését,
az archiválás tiltását, a külön publikálást és az idegen site elutasítását vizsgálja.
A Brand Kit megerősítés előtt változatlan, utána eggyel növelt revíziót követel meg.
Az EDT-015/016 esetben az újratöltött Flex és Grid réteg kiválasztását a vásznon is ellenőrizzük.
A közvetlen fejléc-kattintást a vászon elfogta, ennek önálló használhatósága nyitott.

## Helyi Chromium, Node 24

A tests/browser könyvtárban a következő .test.js fájlok futottak a node --test paranccsal.
Az editor-fluid-design a megszakított npm run test:editor:layout futásban fejeződött be.

| Teszt | Sikeres / összes |
|---|---:|
| editor-fluid-design | 1/1 |
| editor-richtext-save-publish | 2/2 |
| editor-inspector-lifecycle | 1/1 |
| d06-media-archive-save-publish | 1/1 |
| editor-media-source-switch | 5/5 |
| editor-design-tokens | 1/1 |
| editor-structured-content | 14/14 |
| admin-media-library | 3/3 |
| admin-media-pagination | 1/1 |
| admin-media-retention | 23/23 |
| admin-media-integrity | 11/11 |
| editor-element-insertion | 10/10 |

Sikeres az npm run typecheck, npm run test:editor, npm run test:media (139),
python3 tests/plan-contract.test.py (22), python3 scripts/build-feature-traceability.py --check (396).
A forráskövetésben két tesztfájl hashértéke változott.

## Éles állapot és határok

Worker ff7b8b0e-d858-4908-9003-07b19561ef44 100%, deployment 4fd3d7b3-1be5-479f-b44d-4abb8d16a1db.
GET /api/health ok=true. Az admin-shell.js, assets/admin-media.js és editor-v2/app.js
éles SHA-256 értéke egyezik a forrással. A D1 migrációs napló SELECT eredménye 77 sor,
max(id)=77, rows_written=0. Ez nem teljes sémaaudit.
Nincs új kiadás, migráció vagy archiválás. A teszt/evidence commit a projekt
CI-kihagyási szabályát követi. A teljes 101 fájlos futás és az új hosted CI nincs igazolva.
A megosztott böngészős éles Admin/Editor ellenőrzés, a teljes tenant- és fizikai
elfogadás nyitott. D-06 OPEN. Az időmérés csak a munka későbbi részét fedi.
