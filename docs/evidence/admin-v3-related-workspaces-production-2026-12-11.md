# Admin v3: kapcsolódó munkaterületek és közvetlen feladatkeresés

2026-12-11. Részleges éles Admin-átültetés, nem a teljes v3 elfogadása.

- Forrás: `424258b0bc79c2bfe4e2fcea754ed5a5c07ddb98`, `v2/foundation`. Cloudflare build `deffee99-b751-4ccf-83a6-d9933c89bddc` ehhez az SHA-hoz; Worker deployment `bf4c5fd4-1a57-4fc9-813f-de416c88a895`, verzió `c85d5e39-e529-4fcc-b2a5-c3a54f1a6072`, 100% a visszaellenőrzéskor.
- Éles visszaolvasás: `/api/health` 200; `/admin`, `/admin/design` és `/admin/editor` névtelen kérésnél 302; `/admin-media.html` 410. A kiadási cache-kulccsal kért két publikus shell asset bájtra egyezett az ellenőrzött forrással.
- `admin-shell.js` SHA-256 `b75fb8574aa3ed435fd22ccfe55600922f54623f65150d0a33fe92d2f0ccb27d`; `admin-shell.css` SHA-256 `f277c4745544bee103e6d8260dce3734be1bc0477ea8d39abe8fb044bd9c5bf9`.
- Helyi tesztek: 5 shell-szerződés, 10 böngészős suite-ellenőrzés, 3 Admin-hozzáférési szerződés, 17 tervteszt, 396 forráshivatkozás, TypeScript, migrációs kapu, Wrangler dry-run. A böngészős próba helyi tesztmunkaterületekkel történt, fizikai telefonos vagy hitelesített éles UI-elfogadás nem történt.
- A Visual Editor forrásai és assetjei, a Worker alkalmazáskódja, a migrációk és a kötéskonfiguráció nem változtak. Nem futott éles adatmódosítás vagy publikálás az Admin műveleteivel. A navigáció csak meglévő, a fiók szerepkörének menüjében elérhető műveleti felületet nyit meg.
