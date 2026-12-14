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
