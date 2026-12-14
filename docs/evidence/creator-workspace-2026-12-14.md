# Önkiszolgáló Creator-munkatér • 2026-12-14

77.44 / WEB-011 → 77.44.7.D, 48.A. PARTIAL. A ba944340e854066c9245d5a9146ec93cafb1bf21 forrásban a regisztráció alapértelmezésben zárt. A felhasználónév foglalása, a felhasználó, helyi adminjog, beállítások, kezdőoldal, első revízió, munkamenet és naplóbejegyzés egy D1 batch része. A névütközés nem írja felül a meglévő fiókot. A kezdőoldalon a kiválasztott webhelynév a címsor. A bejelentkezett felület a saját piszkozatok és médiafájlok számát mutatja. A regisztráció nem ad szolgáltatói engedélyt és nem publikál.

## Helyi próbák

- PASS – node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs. Chromium 390 px, Worker útválasztás, Miniflare D1 a tárolt sémával. A Turnstile böngésző- és szerveroldali szolgáltatása szimulált. A próba két tulajdonost hoz létre, ellenőrzi a fiókok saját címsorát, a címütközést, párhuzamos regisztrációt, a sikertelen revízióírás visszagörgetését, a létszámkorlátot, a másolt munkameneteket, a visszavont jogosultságot és az ismételt belépést. A másik gépnévhez vagy művelethez tartozó igazolást elutasítja.
- PASS – npm run typecheck, npm run test:web013 (159), wrangler deploy --dry-run, 22 tervteszt, 396 leképezés, aktív tervpont audit. D1 SELECT 77 migráció, 0 írt sor.

## Aktiválás előtt

Az /creator belépési pont egyszeri környezeti beállítást igényel. A CREATOR_SIGNUP_ORIGIN az elsődleges ellenőrzött HTTPS-eredet záró perjel nélkül. A CREATOR_TURNSTILE_KEY a gépnévre korlátozott widget nyilvános kulcsa, a CREATOR_TURNSTILE_SECRET kizárólag Worker-titok. A CREATOR_SIGNUP_LIMIT a lefoglalható Creator-munkaterek teljes felső határa, nulla mellett az új regisztráció zárva marad. A limitet mért ingyenes kapacitás alapján kell meghatározni. A meglévő SITE_MEMBERSHIP_ENFORCEMENT és SITE_SCOPED_SETTINGS_ENABLED egyaránt szükséges. A valódi robotellenőrzés, terhelési és visszaélési korlátok ellenőrzése még nyitott.

Az azonosítás felhasználónévvel és jelszóval történik. A régi kötelező e-mail mezőbe véletlen azonosítójú .invalid cím kerül, amelyet nem szabad levelezéshez vagy helyreállításhoz használni. Nincs ellenőrzött e-mail vagy jelszó-visszaállítás. A privát /creator/{név} összesítő külön munkamenetet használ. A /{név} publikus útvonal, a megosztott eredetű Admin, Editor és médiatár teljes bekötése, illetve a két valódi fiókos elfogadás még hátravan. A meglévő domainalapú kapuk változatlanok.

## Kiadás

Cloudflare build 71b77ad1-46f9-4160-9ae9-dd229cc6a02a sikeres (npm run deploy:safe), deployment 0c8fc5e3-933c-4513-951c-19bdefbe4989, Worker 33ea9fd7-815b-42f1-88b5-aa3dd4b0bd03 100%. Health OK, /admin/login 200, /creator 404, editor-v2/core/schema.d.ts SHA-256 egyezett. Éles regisztráció nem történt.

## Kezdőlap szerkesztése és közzététele

A 991cb98922ae46a558970cddd23965b42c5f3a1a forrás az önkiszolgáló munkatérben az egyetlen címsorból álló kezdőlapot kezeli. A korábbi nyitott tételek közül az egyszerű kezdőlap /{név} útvonala és a címsor szerkesztése helyben igazolt. A teljes Visual Editor, a médiatár és az éles önkiszolgáló aktiválás nyitott.

A címsorhoz azonnali előnézet, külön mentés, megerősített publikálás és visszavonás tartozik. A szerver a munkamenethez és webhelyhez kötött dokumentumot olvassa be, kizárólag a címsort módosítja, és a közös Editor műveletet hívja meg. A webhely, a tagság és a munkamenet érvényességét az írás SQL-feltétele is ellenőrzi. Az aktív webhely publikus nézete kizárólag a publikált pillanatkép látható címsorát jeleníti meg, szövegként. Összetett oldalhoz nem alkalmazza ezt az egyszerűsített megjelenítést.

- PASS – node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs. Helyi Chromium, Worker és D1, szimulált Turnstile. Két fiók, jogosulatlan módosítás tiltása, foglalt rendszerútvonalak, privát előnézet, mentés és újratöltés, ütköző revízió, nyilvános cím, eltérő új piszkozat, visszavonás és elavult publikálási kísérlet.
- PASS – npm run typecheck, npm run test:web013 (160), npm run test:editor:publish-guard (45), npm run test:admin-home (29 + 8), npm run test:editor (záró JS csomag 728), migrációs kapu, wrangler deploy --dry-run, 22 tervteszt, 396 leképezés, aktív tervpont audit. D1 SELECT 77 migráció, 0 írt sor.
- Cloudflare build a4731eb8-ddeb-4873-8450-4742e71bf3df sikeres, deployment 3485e62e-4581-43be-81ec-013b18687235, Worker 18c0226f-7398-43f2-af23-d0559ab182d0 100%. Health OK, főoldal és belépő 200, /admin és /admin/platform névtelenül 302 a belépőre, /creator 404. Statikus asset nem változott. Bejelentkezett éles próba nem történt.

## Visual Editor a saját kezdőlaphoz

A d2a1bc70e1e27e73dbc5f271e988f8a86ca1ddd6 forrás a munkatérből megnyitja a Visual Editort. A mentett privát előnézet és a nyilvános oldal ugyanazzal a megjelenítővel dolgozik, külön dokumentumváltozatból. A regisztráció éles engedélyezése, a saját média, a többoldalas kezelés és a bejelentkezett éles ellenőrzés még nyitott. Ez részleges D-06 eredmény.

- Helyi Worker, D1 és Chromium, szimulált Turnstile, két fiók. A tests/browser/creator-workspace.test.mjs sikeres. A szerkesztőben címsor duplázása, mentés, újranyitás, privát előnézet, közzététel és visszavonás történt. Idegen munkatér és idegen oldal elérése elutasítva.
- Sikeres typecheck, test:web013 (160), test:editor:publish-guard (45), test:editor (26 + 27 + 3 + 728), migrációs ellenőrzés, Wrangler próbakiadás, 22 tervteszt és 396 leképezés. Éles D1 előellenőrzés SELECT lekérdezéssel, 77 migráció, 0 írt sor.
- Sikeres Cloudflare build 0e304e72-1bf4-476e-a6ae-7548f2955b42, deployment 842a1541-eb3c-4af3-a8e2-3329b219688f, Worker 5fb15bba-c5d9-4c6b-92ec-2b13d40fbe9e 100%. A négy módosított éles statikus fájl SHA-256 értéke egyezik a forrással. Health OK, /admin és /admin/platform átirányít a belépőre, /admin/login 200, /creator 404.

## Meglévő munkamenet Turnstile-konfiguráció változásakor

A 6cb0d71068ff36d2ce1e3b0ff89cb15cc96dfdf1 javítás megőrzi a már bejelentkezett felhasználó munkatér- és Editor-hozzáférését, amikor a Turnstile-konfiguráció hiányos. A belépés és a regisztráció ilyenkor továbbra is lezárt. A host, origin, aktív tagság, tulajdon és érvényes munkamenet ellenőrzése változatlan.

- PASS — npm run typecheck; tests/browser/creator-workspace.test.mjs teljes helyi D1/Chromium kétfiókos folyamat, hiányzó challenge-secret mellett saját munkatér és Editor 200, másik fiók és névtelen kérés 403, regisztráció és login 404.
- PASS — npm run test:web013 160 teszt, 22 tervteszt, 396 forrásleképezés, aktív tervpont audit, migrációs kapu, Wrangler deploy --dry-run. SELECT-only éles D1 preflight 77 migráció, 0 írt sor.
- Saját médiatár, nyilvános regisztráció aktiválása és bejelentkezett éles ellenőrzés továbbra is nyitott. D-06 OPEN. Új függőség, fizetős szolgáltatás és éles adatírás nem történt.
- Cloudflare automatikus build 8ba9d1a6-58df-477a-9827-05d744ca5fe6 sikeres, deployment 02bb7e23-7e79-4ed4-a807-60a2d031d86e, Worker 092c7828-6fe2-40a4-853d-761258433231 100%. Health PASS, /admin és /admin/platform a belépőre irányít, /creator továbbra 404. Statikus fájl nem változott. CI F0 és Production Worker source smoke PASS, Editor Core és Twitch az ellenőrzéskor még futott.

## Saját média a Visual Editorban

77.44 / WEB-011 → 77.44.7.D D-06 OPEN. A c076b70a92893ebc56d467e1d2ed0f278ce87dd5 kiadásban a Creator a saját munkaterébe tölthet fel képet. A mentés és közzététel külön művelet. A nyilvános fájlelérés a közzétett hivatkozáshoz kötött.

- Sikeres helyi Chromium, Miniflare D1 és R2 próba szimulált Turnstile mellett (tests/browser/creator-workspace.test.mjs). Két tulajdonos, külön médiatár, idegen fájl tiltása, érvénytelen fájl elutasítása, hozzáférés visszavonása feltöltés közben, kiválasztás, mentés, újranyitás, privát előnézet, közzététel és visszavonás.
- A 49237032653 Editor Core futásban hibás Escape-próba most ellenőrzi a hibás mező fókuszát a billentyűesemény előtt. A tests/browser/editor-countdown.test.js mindkét esetben sikeres (Budapest 390 px és New York 1366 px). Az új 49274696378 CI-futás eredménye a kiadás ellenőrzésekor még függőben volt.
- Sikeres typecheck, test:media (139), test:web013 (160), test:editor (26 + 27 + 3 + 728), test:editor:publish-guard (45), cache-bust (19), tervtesztek (22), aktív tervpont audit, forrásleképezés (396), Wrangler próbakiadás. Éles D1 SELECT 77 migráció, 0 írt sor.
- Sikeres Cloudflare build 24bab107-4a2f-464c-a2aa-973066f1bf28, deployment 340d2b36-7532-4461-84be-d7e81b4de5de, Worker 1364c49a-46c9-458d-a027-beee7f4aa662 100%. Mind a nyolc módosított publikus fájl SHA-256 értéke egyezik. Health OK, /admin és /admin/platform 302 a belépőre, /admin/login 200, /creator 404. Az éles regisztráció konfigurálása, a bejelentkezett éles ellenőrzés és a többoldalas kezelés nyitott.

## Korlátozott önkiszolgáló indulás és saját aloldalak

A 9dcdd19051b861edd54f451b32d1c9b65a37d62f forrás a /creator oldalon két új munkateret enged a meglévő első webhely mellett. A regisztrációhoz az elsődleges gépnévre korlátozott, managed Cloudflare Turnstile tartozik. A privát kulcs a Cloudflare szolgáltatáson belül került Worker-titokba. A regisztrációs felső korlát a D1 tranzakcióban érvényesül. Az új munkaterek egyenként 100 MB médiát és a kezdőlappal együtt 10 oldalt kaphatnak. Ezek induló üzemi korlátok. A meglévő első webhely beállításai változatlanok.

A 2026-12-14-i Cloudflare Analytics lekérdezéskor az aznapi D1 használat 198 023 olvasott és 1 110 írt sor, a Worker 2 030 kérés, az R2 havi 3 026 művelet és az elmúlt napban mért legnagyobb adatmennyiség 30 541 271 bájt volt. A [D1](https://developers.cloudflare.com/d1/platform/pricing/), [Workers](https://developers.cloudflare.com/workers/platform/limits/), [R2](https://developers.cloudflare.com/r2/pricing/) és [Turnstile](https://developers.cloudflare.com/turnstile/plans/) ingyenes keretébe belefért az ellenőrzés. A mérés pillanatfelvétel, a későbbi forgalom költségét nem igazolja. Fizetős csomagváltás nem történt.

A helyi tests/browser/creator-workspace.test.mjs Chromium, D1 és R2 próbában szimulált Turnstile mellett két munkatérben ugyanaz az aloldalcím használható. Sikeres a külön piszkozat, mentés, újranyitás, előnézet, közzététel, visszavonás, másik fiók hozzáférésének tiltása, párhuzamos címfoglalás és a 11. oldal tiltása. Sikeres a typecheck, test:editor (784), test:media (139), test:web013 (160), test:editor:publish-guard (45), cache-bust (19), Admin asset (3), tervteszt (22), forrásleképezés (396), aktív tervpont audit és próbakiadás. A kiadás előtti éles D1 SELECT 77 migrációt, 0 új Creatort és 0 írt sort jelzett.

Sikeres Cloudflare build 49dd3a68-1ce6-49be-9493-23e527ad0011, deployment 3c969d35-16ea-4b8d-b675-547159dcaeec, Worker 77903180-4903-4d0d-9ac4-ec3c001aaef3 a forgalom 100%-án. Az átállás közben az app.js első lekérése még a korábbi fájlt adta, az átállás után az app.js és az index.html SHA-256 értéke egyezik a forrással. A 49276406084 éles ellenőrzés sikeres. Health OK, /admin és /admin/platform a belépőre irányít, /admin/login és /creator 200. Éles Chromium 390 px méretben betöltötte a Turnstile klienskódját és működött a regisztráció és belépés közötti váltás. Érvénytelen ellenőrzésre a Worker 403 ACCESS_DENIED választ adott, munkamenet nélkül az Editor 403. Utóellenőrzéskor 0 új Creator, 77 migráció, 0 írt sor. Éles tesztfiók nem készült.

A 49276406118 F0 ellenőrzésben a beállítások engedélyezett listája elavult volt. A fa9305c9e7c75a6f4646a6237400c7ebc7bd0f4e tesztjavítás ellenőrzi a három új nyilvános beállítást és a privát kulcs hiányát a verziózott konfigurációból. A 49276883259 futás WEB-013 lépése sikeres. A további 6 publikus navigációs és 17 oldalkezelési teszt helyben sikeres. A 49276883390 Editor Core még futott az ellenőrzéskor. Az éles, sikeres emberi robotellenőrzés utáni regisztráció és bejelentkezett kétfiókos próba igazolása nyitott. 77.44 / WEB-011 → 77.44.7.D D-06 OPEN.

## Regisztráció az Admin belépési oldaláról

A dc0d9a3ce10c4f258d3a22a91a533fd998c2d707 javítás az elsődleges webhelyen az e-mailes belépés alatt külön regisztrációs és felhasználóneves belépési hivatkozást ad. Hiányos Creator-konfigurációnál a hivatkozások rejtve maradnak. Sikeres a helyi kétfiókos Chromium-próba, a typecheck, 160 WEB-013, 29 Admin és munkamenet teszt, 22 tervteszt, 396 leképezés, aktív tervpont audit és próbakiadás. A D1 SELECT 77 migrációt és 0 írt sort jelzett.

Cloudflare build 5f731dbc-b145-4181-a146-44abf1938211 sikeres, deployment 286f0f56-715d-4d8c-ae4e-d13045dbfc40, Worker 982571df-486e-4060-93da-92259228592d 100%. Health OK. Az átállás közben az első böngészőpróba még a régi oldalt kapta. A kiadás után éles Chromium 390 és 1366 px szélességen mindkét linket végigjárta az /admin útvonalról. Az e-mailes űrlap megmaradt, a megfelelő Creator-mód nyílt meg mind a négy próbában. Éles adatmegadás és belépés nélkül. D-06 OPEN.

## Közös bejelentkezés és egyszeri fiókfoglalás

A 94a3e930da3538efad7e21b805554b3f0b4d94c8 forrás a 48.A fiókazonossági követelményéhez tartozik. Az első webhelyen az /admin/login közös azonosítómezőt használ az e-mail-címhez és a felhasználónévhez. A SANCI9517 név a beállított első felhasználóhoz kötött. A normál jelszó- és tagságellenőrzés rá is vonatkozik. A Cloudflare oldalon az aktív első fiók kötésének egyezését csak olvasó lekérdezéssel ellenőriztem, az eredmény egyezés volt. A Creator saját munkamenetével az /admin visszatér a megfelelő munkatérre.

A regisztrációhoz külön jelszó és megerősítés kell. Az e-mail-cím és a felhasználónév foglalása egy tranzakcióban történik. Az ütközésvizsgálat kezeli a szóközöket, a kis- és nagybetűket és a fogyasztói Gmail pontozott és pluszjeles változatait. A belépéshez a regisztrált cím vagy név használható. A felhasználói rekord e-mail-címe ellenőrizetlen azonosító. A Cloudflare-fiókban nem található saját zóna. Levélküldés, postafiók-ellenőrzés és helyreállítás nincs bekapcsolva. Különböző címek mögött álló személyek azonossága nincs igazolva.

Helyi Chromium, D1 és R2 próba szimulált Turnstile mellett sikeres. A tests/browser/creator-workspace.test.mjs lefedi a párhuzamos regisztrációt azonos és eltérő nevekkel, a hibás jelszót, a fiókváltást, a visszavont szerepkört, az Admin visszatérést és a másik oldalhoz átmásolt munkamenet elutasítását. Sikeres a typecheck, a test:web013 (160), az Admin és munkamenet tesztek (29), a tervtesztek (22), az aktív tervpont audit, a 396 forrásleképezés és a Wrangler próbakiadás. A kiadás előtti D1 SELECT 77 migrációt, 0 korábbi önkiszolgáló Creatort és 0 írt sort jelzett.

Sikeres Cloudflare build 39bb3981-80dc-4b3c-8f54-8ec013cb974f, deployment e077a28e-4d58-45f1-ac36-40b8c13120c8, Worker 2bba14b8-5878-4249-878a-8873551ae066 100%. Health OK. Az átállás közben az első ellenőrzés időtúllépéssel leállt. A kiadás után kétszer sikeres az éles Chromium 390 és 1366 px szélességen. Az /admin belépője, a Turnstile kliens betöltése, a regisztrációs mezők, a visszalépés és a /creator#login működtek. Bejelentkezett éles próba és tesztfiók létrehozása nem történt. A 77.44 / WEB-011 → 77.44.7.D D-06 nyitott.

## Jelszócsere és más munkamenetek lezárása

A f8540743f2e57fdc686e24affbc840397a9bdbae kiadás a meglévő első Admin és a saját Creator-munkatér Fiókbiztonság oldalán megmutatja a többi aktív munkamenet számát. A jelenlegi jelszóval a felhasználó lezárhatja a többi munkamenetét. Jelszócserekor a saját fiók összes munkamenete lezárul, beleértve a jelenlegit. A változtatás az aktuális munkamenethez és webhelyhez kötött. A jogosultság, a munkamenet és a jelszóverzió ismételt ellenőrzése, az audit és a módosítás egy tranzakcióban történik.

A tests/browser/creator-workspace.test.mjs helyi Chromium és D1 próbája igazolta a hibás jelszó, a másik fiók, a külső eredet, az elavult űrlap és a visszavont hozzáférés elutasítását. Szándékosan megszakított tranzakcióban az audit is visszagördült. A párhuzamos első fiókos jelszócserék közül egy sikerült. A Creator új jelszóval újra be tudott lépni. Az egyik fiók jelszócseréje nem zárta le a másik fiók munkamenetét.

Sikeres a typecheck, a test:web013 (160), a test:admin-home (29 + 8), a részben átfedő Admin és munkamenet tesztek (29), a 22 tervteszt, a 396 forrásleképezés, az aktív tervpont audit és a Wrangler próbakiadás. A kiadás előtti éles D1 SELECT 77 migrációt és 0 írt sort jelzett. Nem kellett adatbázissémát módosítani.

Sikeres Cloudflare build a5bb8f56-a21e-42e8-961e-bd7c89476c27, deployment 8e36822e-0024-448b-b5fb-b6c541977ee9, Worker 4cdf6572-26b8-48d3-baa8-265c716c51af 100%. Health OK. Mindkét biztonsági útvonal 403 választ adott bejelentkezés nélkül. Sikeres az éles belépési és regisztrációs űrlapok, valamint a jelszócsere utáni üzenet ellenőrzése 390 és 1366 px szélességen. Éles fiókon nem történt jelszócsere vagy munkamenet-lezárás. A Cloudflare-fiókon a lekérdezés 0 zónát jelzett. Az e-mailes helyreállítás előtt küldésre beállított saját domain és postafiók-ellenőrzés szükséges. A 77.44 / WEB-011 → 77.44.7.D D-06 nyitott.
