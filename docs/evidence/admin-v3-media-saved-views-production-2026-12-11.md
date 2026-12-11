# Admin v3 – Médiatár mentett nézetek

- 2026-12-11, `105f2c5f292940cb2503415551a53456392ff66e` (`v2/foundation`), Cloudflare build `79e01426-35f0-48e1-ba0b-5a51b7898f6d`, telepítés `9da19eea-6c77-4690-86d6-b2708f4d1eca`, Worker `f4eb1400-089a-4354-9a45-bf73f4b8380c`, 100% a visszaellenőrzéskor.
- A két éles JS-fájl bájtra egyezik a forrással: `admin-media.js` SHA-256 `529f7a9b13766e368a3b883c98a8e1119a7d2d2bdfce8e4b781c631662bbef86`; `admin-media-saved-views.js` `595cea78c238f39b87b9f3710dd0372623b949b7420803ec77e0317b5cac0d79`.
- Éles határellenőrzés: health 200; névtelen adminlap 302, a közvetlen háttér-HTML 410, a preferencia API 401. Nincs éles tesztmentés vagy fájlművelet.
- 6 API-szerződés, 4 böngészős Médiatár-próba, 17 tervteszt, 396 forráshivatkozás, TypeScript, migrációs kapu, dry-run: PASS. A böngészős próba helyi tesztmunkaterületekkel futott, nem éles felhasználói fiókkal vagy fizikai telefonnal.
- A régi böngészős tesztfixture immár belépett munkamenetet és az upload fül útvonalát szimulálja. A Visual Editor futtatási fájljai és a migrációk érintetlenek; az egy közös cache-tesztben kizárólag az Admin média belépő kulcsa változott. A teljes Admin redesign továbbra is nyitott.
