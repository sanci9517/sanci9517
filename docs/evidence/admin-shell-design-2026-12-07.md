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

A böngészős CI, push, automatikus Worker-kiadás, 100%-os forgalom, production health és assethash ellenőrzés csak a távoli fast-forward után igazolható. A kanonikus terv 54.1 pontja **OPEN / részben megvalósított**, mert az összes Admin oldal egyedi tartalmi nézete és teljes kézi/böngészős elfogadása még hátravan. A `77.44.7.D`, a teljes D-blokk és a Visual Editor állapota ettől változatlanul **OPEN / NOT CERTIFIED**; Save ≠ Publish.
