# Meghívás a második Creator saját webhelyére

77.44 / WEB-011 → 77.44.7.D, a kétfiókos próba előfeltétele. PARTIAL. A 7282049142eaee4f252710395a37befb04169111 egyetlen üzemeltetői meghívást támogat egyszerre. Az első webhelyen nincs regisztráció. A második webhelyen az új fiók helyi admin és globálisan viewer. Az elfogadás nem hoz létre munkamenetet. Az Editor, a médiatár és az előnézet külön hozzáférési feltételei változatlanok.

## Üzemeltetői lépések

1. A tulajdonossal egyeztetett, külön HTTPS-címhez előbb igazold a domain feletti rendelkezést és a Worker útvonalát. Új, saját azonosítójú aktív sites sor és az ehhez rendelt, ellenőrzött site_domains sor szükséges. A verified_at és verification_method valós ellenőrzést dokumentáljon. Ne rendelj át már foglalt címet vagy webhelyet. A webhelynek korábbi tagsága sem lehet.
2. A SITE_HOST_BINDINGS JSON meglévő elemeinek megőrzésével add hozzá a pontos gépnév → webhelyazonosító párt. Az adott környezetben a SITE_MEMBERSHIP_ENFORCEMENT, SITE_SCOPED_SETTINGS_ENABLED és SITE_TENANT_ADMIN_ENABLED értéke enabled legyen. Az utóbbi a többi másodlagos adminútvonalat is érinti, aktiválás előtt ellenőrizd az engedélyezett modulokat. A kiadás nem végzi el ezeket a lépéseket.
3. Privát interaktív terminálban futtasd a `node scripts/creator-invite.mjs` parancsot. A meghívott ellenőrzött e-mail-címét használd. A kimenetből kizárólag a CREATOR_INVITE konfigurációt állítsd be az adott Worker környezetben. Ez az azonosítót, gépnevet, lejáratot és a lenyomatot tartalmazza. A kódot ne tedd konfigurációba, fájlba, URL-be vagy naplóba. Az új beállítás felülírja az előző meghívást.
4. A meghívott privát csatornán kapja meg az /admin/creator-invite címet és a kódot. A kód a kiadástól 24 óráig használható. A meghívott maga adja meg a jelszavát, majd az /admin/login címen lép be. Bizonytalan válasznál előbb ellenőrizd a belépést és a creator.invite.accepted eseményt.
5. Lejárat, visszavonás vagy elfogadás után távolítsd el a CREATOR_INVITE beállítást. Ez nem vonja vissza a már kiosztott tagságot. Ellenőrizd a másik webhely és az első fiók elválasztását. A Visual Editor kétfiókos elfogadása csak a külön modulkapuk teljesítése után zárható.

## Ellenőrzés

- Helyi PASS – npm run typecheck, npm run test:web013 (158 eset a futáskor), wrangler deploy --dry-run, 22 tervteszt, 396 leképezés, aktív tervpont audit.
- PASS 5/5 – CREATOR_INVITE_BROWSER=1 node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern=invitation tests/web013-tenant-auth-lifecycle.test.mjs. Helyi SQLite, Worker útválasztás és 390 px Chromium. Párhuzamos elfogadás, hibás adatok, lejárat, idegen cím és munkamenet, visszavonás, audit hiba, meglévő felhasználó és korábbi tagság. Az utolsó eset a teljes futás után került be.
- Éles SELECT ellenőrzés – egy webhely, egy domain, egy tagság, 77 migráció, 0 írt sor. Nem történt éles fióklétrehozás, domainaktiválás vagy meghívóküldés.
- Kiadás – 20ece57b-5d5c-47de-9ff4-abccf4671935 automatikus build sikeres, deployment 541b4412-f944-4008-85c4-0ce2ea745967, Worker dbc7f8c9-de87-40c0-80ba-89c009ee64b1 100%. Health OK, az első cím /admin/creator-invite válasza 403. Nincs módosított publikus statikus fájl. Kiegészítő auth-session-contract és web013-tenant-auth-lifecycle tesztek 20/20 sikeresek.
