# Az első Creator és a platformtulajdonos elkülönítése

77.44 / WEB-011 → 77.44.7.D, 48.A. A forrás a2d341d08c4762abe89289945c14aa19bca573db. A felhasználó a jelenlegi első fiókot jelölte meg sajátjaként. A kiadás előtt a D1 lekérdezés egyetlen felhasználót és egyetlen első webhelyen aktív admin tagságot igazolt. A jogosultság nem követi automatikusan a tagságok számát, a fiók nevét, a globális szerepkört vagy a Twitch operátort.

A PLATFORM_OWNER_BINDING értéke a kijelölt fiók belső azonosítójából képzett SHA-256 lenyomat. A nyers azonosító és a belépési adatok nem szerepelnek a beállításban. A lenyomat önmagában nem ad hozzáférést. A PLATFORM_OWNER_ORIGIN szerinti HTTPS-címen, az első webhely saját aktív admin tagságával és érvényes, az adott webhelyhez és eredethez kötött munkamenettel érhető el a GET /admin/platform. A kijelölés visszavonásához a kötés eltávolítható és a Worker újra kiadható.

Az Admin kezdőlapról elérhető összesítő az aktív webhelyek számát, az önkiszolgáló munkaterek számát és a regisztráció konfigurált állapotát mutatja. A felület csak olvasható, nem listáz felhasználókat, és nem jogosít fel idegen munkatér megnyitására. Az első webhely címe, tartalma és belépési módja megmaradt. Nem történt felhasználói vagy tagsági adatírás.

## Helyi ellenőrzés

- npm run test:admin-home – 29 és 8 sikeres eset.
- CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:admin-home:browser – 5 sikeres Admin regressziós eset. A Playwright alapértelmezett böngészője hiányzott.
- npm run test:web013 – 160 sikeres eset. A web013-tenant-auth-lifecycle tesztben a Worker külön ellenőrzi a kijelölt tulajdonost, a második admint, az idegen címet, a másolt és régi munkamenetet, a visszavont szerepkört, a lekérdezési paraméter és a POST tiltását.
- npm run typecheck, migrációs ellenőrzés, wrangler deploy --dry-run, 22 tervteszt, 396 leképezés és az aktív tervpont ellenőrzése sikeres. A D1 SELECT 77 migrációt talált, 0 sort írt.

## Kiadás

Cloudflare build 4f8fa2dd-17b5-428b-bea6-7a44da6f087d sikeres, deployment a6591f96-787c-4eb1-b82e-1ee09126c375, Worker b870cf50-823b-4002-a114-73bf616a4216 100%. Health OK, névtelen /admin/platform és /admin 302 → /admin/login, belépő 200. Statikus asset nem változott. A bejelentkezett tulajdonosi nézet éles kézi ellenőrzése nyitott.
