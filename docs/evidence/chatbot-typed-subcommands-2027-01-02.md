# Típusos compound subcommand — release evidence (2027-01-02)

## Eredmény és határ

Friss, elszigetelt `v2/foundation` worktree-ben elkészült egy korlátozott típusos argumentumút a már támogatott, pontos két-tokenes szöveges alparancsokhoz. A parancs kötelező, típusos word, integer vagy choice mezőkből 1–3-at fogad; a sablon csak az ezekhez tartozó `{{args[0]}}`–`{{args[2]}}` változókat használhatja. A beérkező értékek a meglévő közös normalizálón és policy-ellenőrzésen mennek át. A pontosabb, három-tokenes útvonal elsőbbséget élvez a két-tokenes útvonal lehetséges argumentumai előtt.

A régi két- és három-tokenes, argumentum nélküli parancsok megmaradnak. Más argumentum-policy, opcionális mező, alias, költséges vagy action parancs nem megengedett. A timer és flow hivatkozás továbbra is blokkolt. A portable V1–V4 kifejezetten skipeli a compound route-ot; export/import nem alakítja át szabad bemenetű paranccsá. Aktiválás nem része a helyi admin-előnézetnek.

## Ellenőrzés

- `npm run test:chatbot`: **562/562 Node**, **158/158 Chromium** PASS.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS; D1-migrációt nem alkalmaz.
- `python3 tests/plan-contract.test.py`: **22/22** PASS.
- `python3 scripts/build-feature-traceability.py --check`: **396/396** forrás-hozzárendelés PASS.
- `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`: PASS; cursor `77.44 / WEB-011 → 77.44.7.D`, funkcionális elfogadás továbbra is NOT CERTIFIED.
- Az érintett JavaScript szintaxisellenőrzése és `git diff --check`: PASS.

Kiemelt regressziók: hibás, hiányzó vagy többlet argumentum; pontos nested route precedence; szerepkör- és cooldown-kapu; private runtime és managed bot közös resolver; szintetikus előnézet; két admin szerkesztője; timer/flow és portable kizárás. A teljes Chromium suite mindkét adminhéjban explicit draft mentést ellenőriz.

## Release evidence

- A friss hivatalos nyilvános Twitch csatornaoldal közvetlen, nem autentikált lekérése 2027-01-02 02:45:17 UTC-kor `stream: null` állapotot adott; kiadás előtt a csatorna offline volt. Nincs állítva hitelesített Helix-megfigyelés vagy tulajdonosi aktív-csatornás próba.
- A runtime `1cf0e33b84d3bbe810df23433ad1d130a59a7a42` normál fast-forward commitként került fel. GitHub exact-push workflow-k: F0 `53237668441`, canonical plan `53237668299`, active-point audit `53237668340`, source smoke `53237668264`, Twitch integration `53237668289`, Editor Core `53237668275`; mind a hat végül SUCCESS. Az Editor Core shard 0 első futása egy, a chatbot-változástól független local-filter `PUT` assertionön bukott; ugyanennek a jobnak az egyetlen célzott retry-ja sikeres lett. A teljes Editor Core így PASS.
- Az automatikus Cloudflare release 2027-01-02 02:46:25.227 UTC-kor létrehozott `43206051-1331-4d17-a111-b2490f0390e0` versiont szolgálta ki 100%-os forgalommal; kézi deploy nem futott. A Production Worker source-smoke `164865370725` 02:46:55.123 UTC-kor HTTP 200 health és minden ellenőrzött publikus asset exact SHA-256 egyezés mellett PASS lett.
- Éles D1 preflight és postflight kizárólag SELECT volt; mindkét oldalon azonos számlálók: `d1_migrations=95`, `pages=48`, `editor_revisions=822`, `media=55`, `audit_log=1580`. A postflight olvasás minden lekérdezésénél `rows_written=0`; a release nem hajtott végre D1 írást vagy migrációt.

Az új képesség a fenti source/CI/release kapukat teljesítette. Tulajdonosi kézi aktív-csatornás parancspróba, tényleges szolgáltatói megjelenés és a Visual Editor D-06 acceptance nincs állítva; a D-06 továbbra OPEN / NOT CERTIFIED. R2-műveletet vagy valós chat-akciót nem hajtottam végre.

## 2027-01-02 follow-up: overlapping child route domains

A további forrásaudit megmutatta, hogy a típusos kéttokenes parent első mezője egy sibling háromtokenes exact child útvonalra is illeszkedhetett. A fordító most mindkét regisztrációs sorrendben visszautasítja az átfedést, akkor is, ha a child letiltott vagy role-korlátozott. Mindkét admin szerkesztője még a piszkozat módosítása előtt jelzi ezt. Az exact child precedence és a fallback hiánya külön tesztelt; a korábban érvényes, argumentum nélküli public-listed compound megmaradt, a típusos compound továbbra sem listázható nyilvánosan.

Utókövető helyi ellenőrzés: célzott compiler 26/26; mindkét adminhéj szerkesztője 4/4; teljes chatbot teszt 563 Node + 159 Chromium; portable import kapu 35/35; timer capability kapu 8/8; TypeScript, migration safety, 396 source trace, canonical plan, active-point audit és helyi Wrangler dry-run PASS.

## 2027-01-02 follow-up: reverse route authoring and public-list guard

A route-conflict ellenőrzés most a két admin normál parancsűrlapján is kétirányú. Új exact child létrehozása és meglévő parancs átnevezése blokkolódik, ha az útvonal tokenje a meglévő typed parent mezőjébe esik; typed parent átnevezése is blokkolódik, ha már van vele átfedő exact child. A vizsgálat a resolver kisbetűs útvonal-egyezését követi. Az elutasított műveletek nem változtatják a helyi draftot és nem küldenek mentési kérést. A nem átfedő child továbbra is létrehozható.

A korábban érvényes `publicListed` legacy compound parancs mindkét adminban megmarad listázhatónak. Típusos compound parancs nem kapcsolható nyilvános listára; egy már listázott legacy command typed policy-ra váltása előbb explicit unlistinget igényel. A gate nem törli csendben a beállítást.

Friss ellenőrzés: `npm run test:chatbot` **565/565 Node és 162/162 Chromium** PASS, benne a két shellben a létrehozás/átnevezés mindkét iránya, case-insensitive `STATUS`/`status`, diszjunkt child, legacy public opt-in és typed public checkbox regressziók. `npm run typecheck`, migration safety, 22/22 plan contract, 396 source trace, canonical plan, active-point audit, érintett JS syntax és `git diff --check` PASS. A futtatáshoz használt átmeneti `node_modules` symlinket a teljes csomag befejezése után eltávolítottam. A release-receipt a következő szakaszban szerepel.

Kiadás előtti ellenőrzés: a hivatalos Twitch GraphQL nyilvános státusz `2027-01-02 06:40:28 UTC`-kor `stream: null` (offline) volt; nincs aktív streamre vagy hitelesített Helix-olvasásra vonatkozó állítás. A Wrangler `deploy --dry-run` csomagolása PASS. Az éles D1 preflight öt külön SELECT volt: `d1_migrations=95`, `pages=48`, `editor_revisions=822`, `media=55`, `audit_log=1580`; minden lekérdezés `rows_written=0`, `changes=0`, `changed_db=false` eredménnyel tért vissza.

## Follow-up release verification — reverse route guard (`fdc4c19`)

- A `fdc4c19f808c00d8dbacaebeb159be4b07f531fe` commit normál fast-forward pushként került fel, nem történt force push. A hozzá tartozó hat pontos GitHub push workflow mind SUCCESS: Editor Core `53261519987` (19/19 job), Canonical Plan `53261519912`, Active Point Audit `53261519920`, F0 `53261519944`, Worker source smoke `53261519877`, Twitch Integration `53261519937`. A Twitch teszt job `164941416789` SUCCESS; a külön Twitch-stage deploy job `164948294820` SKIPPED.
- A Worker pushra automatikusan élesedett: deployment `471ee5bd-c394-48d6-a977-f49267fe9a35`, version `7a521bee-e78d-4e43-93c7-4fcb7c6188b2`, `100%` forgalom, 2027-01-02 06:41:45 UTC. Kézi deployt nem futtattam.
- A source-smoke job `164941416579` 06:42:03 UTC-kor PASS: `/api/health` HTTP 200 és minden exact public source SHA-256 egyezett. A három változott asset hash: `admin-chatbot-arguments.js` `3504d4fe859bd36ec60375d9c92285ef28f899a1dc088d12eea0e0622b14c12c`; `admin-chatbot.js` `e9f6541aaca3b7bd92db17b9f5a8271c084b6ab968846b13f4e1162836acc54e`; `assets/admin-tenant-chatbot.js` `424b025cb0b9158440f090e3653e22d34784f913c8cb4c438598cd7c8419f837`.
- A D1 postflight öt külön SELECT-jének számlálói változatlanok: `d1_migrations=95`, `pages=48`, `editor_revisions=822`, `media=55`, `audit_log=1580`; minden lekérdezés `rows_written=0`, `changes=0`, `changed_db=false`. Nem volt éles adatírás vagy migráció.

Ez a follow-up a szűk typed-subcommand route- és szerzői UI-regressziót a teljes release kapuig igazolja. A Visual Editor D-06, a fizikai eszközös próbák és a tulajdonosi elfogadás ettől továbbra is OPEN / NOT CERTIFIED.

## Follow-up release verification

- Friss, hivatalos Twitch GraphQL nyilvános lekérés `2027-01-02 05:21 UTC`-kor `user.stream: null` értéket adott. Ez nem autentikált Helix-próba, és nem történt provider-írás.
- A `50b3786c3b53455ea1e260d82d350879e82b17f2` normál fast-forward pushhoz tartozó hat pontos workflow mind SUCCESS: Editor Core `53253834520` (19/19 job, beleértve a `shard0` filter regression PASS-t), Canonical Plan `53253834443`, Active Point `53253834461`, F0 `53253834531`, Worker source smoke `53253834428`, Twitch Integration `53253834467`. A Twitch teszt job `164917008891` SUCCESS; az explicit Twitch deploy job `164923572997` SKIPPED.
- A Worker automatikusan élesedett: deployment `07b98487-49b6-4404-b16a-a5c702d7d6bf`, version `4c8e708b-5530-4897-9729-05becf9ef6ab`, 100% forgalom, `2027-01-02 05:24:49 UTC`. Kézi deploy nem történt.
- A production source-smoke job `164917008879` PASS: `/api/health` HTTP 200, az összes ellenőrzött public asset SHA-256 pontosan egyezett. Az első mintában a négy módosított asset még a korábbi bytes-t adta; a smoke újraellenőrizte a terjedés után, majd exact egyezést igazolt.
- Production D1 SELECT előtte és utána azonos: `d1_migrations=95`, `pages=48`, `editor_revisions=822`, `media=55`, `audit_log=1580`; `rows_written=0`, `changes=0`, `changed_db=false`.

Az exact source/CI/release ellenőrzések ezt a szűk BR-02 szeletet igazolják. Tulajdonosi aktív chat-szimuláció és a teljes BR-02 elfogadása nincs állítva; a Visual Editor D-06 továbbra OPEN / NOT CERTIFIED.

## Admin edit regression follow-up — local verification from `81da9db`

Az admin szerkesztő teljesítette az alparancs-ütközés-kapukat, de a pozitív szerkesztési útban két lokális regresszió maradt. A private shell az üres hivatkozáslistát truthy tömbként kezelte, ezért minden compound átnevezést letiltott; most csak a tényleges hivatkozások száma tilt. Mindkét shell a compound route validációját egyszavas, általános típusos parancsokra is alkalmazta; most csak compound útvonalra fut. A típusos alparancs nyilvános listára váltása továbbra is blokkolt, amíg a tulajdonos a public-list opt-in mezőt külön ki nem kapcsolja; legacy public-listed compound viselkedése változatlan.

Valós Chromium adminfelületen, mindkét adminhéjban ellenőrizve:

- meglévő unrestricted, argumentum nélküli compound átnevezése és metaadat-módosítása, explicit draft save;
- egyszavas, típusos parancs átnevezése és metaadat-módosítása, explicit draft save;
- üres compound-hivatkozáslista mellett a rename engedélyezett; disabled timer valódi referenciájánál a rename elutasított és mentés nem indul;
- public-listed egyszavas typed command compound typed route-ra váltása explicit unlisting nélkül elutasított, a korábbi local draft változatlan;
- meglévő diszjunkt typed-parent és exact-child create/rename, overlap/legacy-public regressziók továbbra is a korábbi browser tesztekben fedettek.

Friss, lokális ellenőrzés: az érintett browser fájl `10/10`, a teljes chatbot csomag `565/565` Node és `165/165` Chromium PASS; `npm run typecheck`, migration safety, `22/22` plan contract, `396/396` source trace, canonical plan, active-point audit, módosított JS syntax és `git diff --check` PASS. A Wrangler deploy dry-run csomagolása PASS. Az exact release előtt, 2027-01-02 `07:37 UTC`-kor a hivatalos Twitch GraphQL nyilvános lekérése `user.stream: null` állapotot adott; ez nem autentikált Helix-olvasás. Az éles D1 preflight kizárólag öt külön SELECT volt, számlálói változatlanok: migrations `95`, pages `48`, editor revisions `822`, media `55`, audit log `1580`; minden lekérdezés `rows_written=0`, `changes=0`, `changed_db=false`.

Ez a follow-up itt még csak helyi ellenőrzés: az `81da9db` utáni admin regressziójavítás release-a és production smoke-ja ebben a szakaszban nincs állítva. A chatbot tulajdonosi/élő parancspróbája, a teljes BR-02, valamint a Visual Editor D-06 acceptance továbbra is OPEN / NOT CERTIFIED.

## Editor Core CI follow-up — isolated authored-scope fixture waiter

Az `1a1705976df8220c24439a94a4e8b6f3b99c591e` exact-push CI Editor Core első futásában (job `164959935365`) a 16 layout shard mind sikerült, köztük a korábban ingadozó shard 0; a hibás lépés a külön izolált authored-breakpoint fixture volt. A browser teszt a `namedPresetRecentIds` mező bármely korábbi, még folyamatban lévő mentésére illeszkedett, majd rögtön a vizsgált responsive preset azonosítóját várta az adatbázisban. A CI ténylegesen egy korábbi `property-e724aecd-9302-45da-85a8-bf51d79668f8` azonosítót olvasott, miközben az elvárt responsive preset `responsive-style-fa2ad41f-1b46-499d-8556-b235f12022ae` volt.

A fixture most kizárólag arra a PUT válaszra vár, amelynek `namedPresetRecentIds[0]` értéke a vizsgált responsive preset pontos azonosítója; a mentett adatbázisérték ellenőrzése változatlanul megmarad. Az `npm run test:editor:authored-breakpoints:enabled-fixture` ismételt helyi futása PASS: 6 teszt, 1 külön freeze-only skip, 0 hiba. Ez egy teszt megfigyelési versenyének szűkítése; nem változtatott szerkesztői runtime-on vagy production gate-en. A javított fixture exact-push CI igazolása és a végleges kiadási bizonylat még függőben van.

Az `1a1705976df8220c24439a94a4e8b6f3b99c591e` runtime exact push receiptje: F0 `53267400465`, canonical `53267400464`, active-point `53267400482`, source smoke `53267400477` és Twitch `53267400462` SUCCESS; Editor Core `53267400486` kizárólag a fenti isolated fixture waiter miatt FAIL, mind a 16 layout shard SUCCESS. A Worker ettől függetlenül automatikusan 100%-ra élesedett `9976f501-2391-4b72-9388-af5787b0ad5c` deployment / `e0f3b080-dfab-4ba3-aa49-93a525d2e57b` version alatt; a source smoke a változott admin assetek pontos hashét és health 200-at igazolta. Nem történt kézi deploy.

A teszt-only `4e74dcc7c6e816292c03df33f65dc558a6396ecc` exact push mind a négy alkalmazható workflow-ja PASS: F0 `53269614330`, canonical `53269614082`, Editor Core `53269614139` (16/16 layout shard), Twitch Integration `53269614009`. Ez a commit nem változtatott Worker source-on; az `1a1705976df8220c24439a94a4e8b6f3b99c591e`-hez tartozó 100%-os Worker és exact source-smoke eredmény maradt érvényben, új deploy nem futott. Production D1-nél nincs új query vagy írás ebben a teszt-only follow-upban. A hotspot Editor Core fixture-hibája rendezve; D-06 owner/device acceptance továbbra OPEN / NOT CERTIFIED.
