# Admin navigáció és közös felületi keret — 2026-12-07

## Hatókör

Az Admin aloldalak közös navigációs és keretrendszere elkészült az 54.1 meglévő Admin UX követelmény részeként, beleértve a tenant specifikus Twitch és chatbot nézeteket. Ez egy felületi alapréteg, nem a teljes Admin tartalmi újratervezésének vagy a Visual Editor elfogadásának lezárása. A vezérlőpult megtartja a saját navigációját, a teljes képernyős Editor pedig továbbra is dedikált munkaterület.

## Megvalósítás

- Reszponzív, csoportos oldalsáv a valós Admin útvonalakhoz, aktív oldaljelzéssel, ugróhivatkozással és mobil navigációs fiókkal.
- Egységes fejléc és kenyérmorzsa, mobilon helytakarékos elrendezéssel; a meglévő mentés, publikálás, kilépés és egyéb oldalműveletek DOM-elemei áthelyezéskor megőrzik eseménykezelőiket.
- Csak a tenant munkaterületnek átadott `viewer`/`editor` szerepkör szűkíti a navigációt. Ez UX-szűrés, nem jogosultsági határ: a szerveroldali route- és tenant-hozzáférés az irányadó.
- Billentyűzetes bezárás, mobil fiókban fókuszcsapda és fókusz-visszaadás, zárt állapotban `inert`, 44 px-es alap vezérlőmagasság és csökkentett mozgás támogatása.
- A közös CSS/JS közvetlenül a projekt meglévő Admin oldalaiba került. Új csomag, külső szolgáltatás, adatbázis-változás és R2-művelet nem kellett.

## Tervezési hivatkozások

- A meglévő Creator Platform vezérlőpult szolgált a termék saját navigációs, kontraszt- és márkajelzési alapjául.
- A GitHub Primer (MIT) nyílt forrású design system dokumentációja ellenőrzött referencia a navigáció, fókuszjelzés és komponens-konvenciók áttekintéséhez: <https://github.com/primer/react>.
- Primerből kódot vagy függőséget nem másoltunk át; az új keret a SANCI komponenseihez és útvonalaihoz igazodik.

## Ellenőrzések

- PASS: `node --test tests/admin-shell-contract.test.js`
- PASS: `npm run test:admin-home`
- PASS: `npm run test:admin-access`
- PASS: `npm run typecheck`
- PASS: `npm run test:design`
- PASS: `node --test tests/integrations-admin-contract.test.js`
- PASS: `git diff --check`
- PASS: `npm run deploy:safe -- --dry-run` (exit 0; a Wrangler sandbox naplófájlra vonatkozó EROFS figyelmeztetése mellett a dry-run beolvasta az asseteket, bindingokat, majd `--dry-run: exiting now` állapottal kilépett; tényleges deploy nem történt)
- NOT VERIFIED helyben: `tests/browser/admin-shell.test.js`. A helyi Chromium a konténer tiltott `setsockopt` művelete miatt `SIGTRAP` hibával nem indul. A böngészős regresszió az Editor Core hosted CI lépéséhez van kötve; csak a konkrét commit workflow-eredményét lehet PASS-ként rögzíteni.

## Kiadás és fennmaradó feladat

- A közös Admin-shell runtime kód a `8c7fc62bb1230c0fc0d9a8d097342258c8c7e591` commitban került a `v2/foundation` ágra. A későbbi `b371cf47da1653a43ccd8457f10ecfbe3ddf8ffb` Twitch runtime commit az Admin-oldalakat is tartalmazó aktuális éles forráson áll.
- A Worker deployment API legutóbbi állapota: deployment `55290541-7b73-4f68-8cca-15b7bb3d5733`, verzió `6ccfc2fa-c7b9-4bc0-bec4-c7418347172b`, forgalom `100%`.
- A b371-es forrás production smoke-ja sikeres: `/api/health` HTTP 200 és az adott commitban módosított publikus fájlok SHA-256 ellenőrzése egyezett.
- A kanonikus terv workflow a b371-es forráson sikeres (`47940891802`), az aktív tervpont audit is sikeres (`47940892343`), valamint az F0 baseline is sikeres (`47940892326`).
- A teljes Editor Core workflow nem zöld: `47940891814` és a Twitch Integration workflow `47940891836` ugyanazon meglévő integrations böngészőteszt assertionnél bukott. A teszt még a régi megerősítő szöveget várja; a jelenlegi, célazonosítót is megjelenítő megerősítés ettől eltér. Emiatt az Admin-shell mobil Chromium lépés a hosted CI-ben nem futott le. Ezt nem jelöljük sikeresnek; az Admin-shell browser acceptance helyben is blokkolt a Chromium sandbox `setsockopt/SIGTRAP` hibája miatt.
- A 8c7-es exact-source smoke újrafuttatása ebben a körben nem adott záró eredményt. A shell fájlok közvetlen éles SHA-256 kiolvasása megegyezett a forrással: `public/admin-shell.css` `8f105d5c94898b913d4d4be76be320b0d4bd3fca0a4ca4dd8c0118173a64be50`, `public/admin-shell.js` `452fa23911003c9d29faccea465b010a2782354854910f3ba8f69c66c5c207c3`. A tenant HTML backing útvonalak a Worker szándékos 410-es védelmét adják; a felhasználói `/admin/twitch` és `/admin/chatbot` route-ok bejelentkezést kérő 302-t adtak.

A kanonikus terv 54.1 pontja **OPEN / részben megvalósított**, mert az összes Admin oldal tartalmának felhasználói felülvizsgálata és teljes böngészős elfogadása még hátravan. A `77.44.7.D`, a teljes D-blokk és a Visual Editor állapota ettől változatlanul **OPEN / NOT CERTIFIED**; Save ≠ Publish.
