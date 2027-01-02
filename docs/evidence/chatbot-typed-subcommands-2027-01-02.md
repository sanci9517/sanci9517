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

Friss ellenőrzés: `npm run test:chatbot` **565/565 Node és 162/162 Chromium** PASS, benne a két shellben a létrehozás/átnevezés mindkét iránya, case-insensitive `STATUS`/`status`, diszjunkt child, legacy public opt-in és typed public checkbox regressziók. `npm run typecheck`, migration safety, 22/22 plan contract, 396 source trace, canonical plan, active-point audit, érintett JS syntax és `git diff --check` PASS. A futtatáshoz használt átmeneti `node_modules` symlinket a teljes csomag befejezése után eltávolítottam. Ez a kiegészítés még nincs kiadva; D-06 és a tulajdonosi elfogadás nyitva marad.

Kiadás előtti ellenőrzés: a hivatalos Twitch GraphQL nyilvános státusz `2027-01-02 06:40:28 UTC`-kor `stream: null` (offline) volt; nincs aktív streamre vagy hitelesített Helix-olvasásra vonatkozó állítás. A Wrangler `deploy --dry-run` csomagolása PASS. Az éles D1 preflight öt külön SELECT volt: `d1_migrations=95`, `pages=48`, `editor_revisions=822`, `media=55`, `audit_log=1580`; minden lekérdezés `rows_written=0`, `changes=0`, `changed_db=false` eredménnyel tért vissza. Ez a követés rögzítésekor még nincs automatikus release-bizonyítéka.

## Follow-up release verification

- Friss, hivatalos Twitch GraphQL nyilvános lekérés `2027-01-02 05:21 UTC`-kor `user.stream: null` értéket adott. Ez nem autentikált Helix-próba, és nem történt provider-írás.
- A `50b3786c3b53455ea1e260d82d350879e82b17f2` normál fast-forward pushhoz tartozó hat pontos workflow mind SUCCESS: Editor Core `53253834520` (19/19 job, beleértve a `shard0` filter regression PASS-t), Canonical Plan `53253834443`, Active Point `53253834461`, F0 `53253834531`, Worker source smoke `53253834428`, Twitch Integration `53253834467`. A Twitch teszt job `164917008891` SUCCESS; az explicit Twitch deploy job `164923572997` SKIPPED.
- A Worker automatikusan élesedett: deployment `07b98487-49b6-4404-b16a-a5c702d7d6bf`, version `4c8e708b-5530-4897-9729-05becf9ef6ab`, 100% forgalom, `2027-01-02 05:24:49 UTC`. Kézi deploy nem történt.
- A production source-smoke job `164917008879` PASS: `/api/health` HTTP 200, az összes ellenőrzött public asset SHA-256 pontosan egyezett. Az első mintában a négy módosított asset még a korábbi bytes-t adta; a smoke újraellenőrizte a terjedés után, majd exact egyezést igazolt.
- Production D1 SELECT előtte és utána azonos: `d1_migrations=95`, `pages=48`, `editor_revisions=822`, `media=55`, `audit_log=1580`; `rows_written=0`, `changes=0`, `changed_db=false`.

Az exact source/CI/release ellenőrzések ezt a szűk BR-02 szeletet igazolják. Tulajdonosi aktív chat-szimuláció és a teljes BR-02 elfogadása nincs állítva; a Visual Editor D-06 továbbra OPEN / NOT CERTIFIED.
