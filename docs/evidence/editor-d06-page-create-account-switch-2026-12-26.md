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

Az exact-SHA GitHub CI a `522fc3bf0d88fedfcd61cf0b7e27d8fd13ca52b3` commiton még nem került teljesen kiértékelésre ebben a bizonyítékverzióban; éles Worker kiadás, health és live asset-hash egyezés itt még nincs igazolva. Ezeket csak sikeres exact-SHA CI és a normál release-kapu után lehet PASS-ként rögzíteni. A későbbre halasztott Rive kézi próba és a teljes D-06 kézi elfogadása nyitott marad.
