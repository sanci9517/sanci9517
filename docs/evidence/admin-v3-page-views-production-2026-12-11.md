# Oldalak v3: fiókonkénti mentett nézetek

- Runtime: dc6be7890b483e62c2e67288b9492cbaf2f86dba. Cloudflare build `a845ec59-7791-4ee7-808b-50dd4379d17b` sikeres (`deploy:safe`); deployment `924ea1ce-adb7-482a-b8b3-b976fbbdc729`, Worker `259b3778-f867-4634-aec6-72ed22ac65bf` 100%.
- Éles SHA-256 egyezett az `admin-pages-catalog.js` és `admin-v3-catalogs.css` 3. változatával. Health 200; bejelentkezés nélkül /admin/pages 302, a preferencia API 401, a közvetlen háttér-HTML 410.
- 9 Chromium- és 42 szerződés/jogosultsági teszt, 17 tervteszt és 396 tervleképezés átment. Olvasási D1-preflight, típusellenőrzés és dry-run átment; nincs új migráció. Mentés/újranyitás és elkülönítés szintetikus fiókokkal; a valódi fiókban a szűrőt és oszlopkapcsolót próbáltuk, személyes nézetet nem írtunk.
- A mentett beállítások a listára vonatkoznak, nem szerkesztenek oldalt. A Visual Editor változatlan.
