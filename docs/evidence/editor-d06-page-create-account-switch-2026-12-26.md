# D-06 / EDT-041 — fiókváltás az oldal létrehozásának válasza közben

**Állapot:** részfolyamat javítva; az EDT-041, a D-06 és a 77.44.7.D továbbra is OPEN / NOT CERTIFIED.  
**Forráscommit:** `522fc3bf0d88fedfcd61cf0b7e27d8fd13ca52b3`  
**Érintett runtime:** `public/editor-v2/app.js` SHA-256 `e0036192bcab1bf4bd10af6efdbd11180509fb78bd2ed7ff7ea752721afda191`; `public/editor-v2/index.html` SHA-256 `6d893912804a0e8290c730937ee5ae449843ae650632b6dcdc3e3fccffd8d7ae`.

## Igazolt probléma és javítás

Az oldal létrehozása előtti munkamenet-ellenőrzés önmagában nem zárja ki, hogy a megosztott böngésző fiókja a szerver feldolgozása közben váltson. A szerver már elfogadhatta az eredeti fiók piszkozatát, mire a választ az új fiók Editor lapja megkapja. A kliens korábban rögtön frissítette az oldallistát és megnyitotta az új azonosítót.

Az Editor a létrehozás válasza után, az oldallistázás vagy az oldal megnyitása előtt frissen ellenőrzi a hitelesített fiókot és a nyitva tartott webhelyet. Fiókcsere, munkamenet-vesztés, másik Editor állapot vagy sikertelen friss munkamenet-ellenőrzés esetén account-changed védőfelületet nyit, és nem próbálja betölteni az új oldalt az eltérő munkamenetben. A szerveroldali tenant- és oldaljogosultság-ellenőrzés változatlanul kötelező. Ha a létrehozást a szerver már végrehajtotta, az eredeti fiók piszkozatát csak annak a fióknak a friss munkaterületéből szabad ellenőrizni.

## Automatizált bizonyíték

- `node --test tests/browser/editor-template-start.test.js` — 1/1 PASS; a böngésző fixture a POST feldolgozása alatt `alice`-ról `bob`-ra vált, igazolja, hogy a régi fiók válaszából nem indul Editor-oldalbetöltés, az account-change felület megjelenik, és a publikált dokumentum bájtazonos marad.
- `npm run test:editor` — 863/863 PASS.
- `npm run typecheck` — PASS.
- `npm run test:web013:migration-gate` — PASS; nincs D1-migráció.
- `python3 scripts/build-feature-traceability.py --check` — PASS; 396 ID forrás-hozzárendelése érvényes.
- `python3 scripts/check-canonical-plan.py` — PASS; a kurzor és az acceptance státusz változatlan.
- `git diff --check` — PASS.
- `npx wrangler deploy --dry-run` — PASS; feltöltés nem történt.

## Kiadás és fennmaradó kapu

Az exact-SHA GitHub CI a `522fc3bf0d88fedfcd61cf0b7e27d8fd13ca52b3` commithoz teljesen PASS: `Editor Core Test` #4725, `Twitch Integration Check` #4095, `Canonical Creator Platform Plan` #1941, `Canonical Plan Active Point Audit` #1478, `F0 baseline checks` #2998 és `Production Worker source smoke` #1158. A production Worker read-only státusza `npx wrangler deployments status --json` alapján `adfb5d36-6b7b-4571-9542-d323d06d6172`, 100% a `38538bbb-75ab-413e-88c1-03558196e3bf` verzióra. `/api/health` HTTP 200; az éles `app.js` SHA-256 egyezik a fenti runtime-hash-sel. A rollout 21:07:22Z-kor történt, az exact Editor CI végleges PASS eredménye előtt; ehhez a blokkhoz nem tartozik általunk indított deploy. A teszt és a live-byte egyezés most igazolt, de a rollout indítója/sorrendje külön nem azonosítható. Új deploy nem szükséges és nem indult. A későbbre halasztott Rive kézi próba és a teljes D-06 kézi elfogadása nyitott marad.
