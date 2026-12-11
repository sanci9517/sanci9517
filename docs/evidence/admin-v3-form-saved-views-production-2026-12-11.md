# Admin v3 – Űrlapok mentett nézetei

- 2026-12-11, `b1d29fbf266dd90e2130648af13cbc21cb820599` (`v2/foundation`), Cloudflare build `59cf0a9a-78f5-4047-8a8f-14ac06d086df` sikeres az exact SHA-ra. Telepítés `0eda8b07-193c-423a-abe8-230bfd3e4c48`, Worker `912ae255-3f13-4bf6-acee-c72d79455cd1`, 100% a visszaellenőrzéskor.
- A két éles JS-fájl bájtra egyezik a forrással: `admin-forms.js` SHA-256 `bb7743f35b1c45ff66a810f073b95acc1a1d022e1a24182ca274593f281a55f2`; `admin-form-saved-views.js` `bf9bfea5094b639c960d0f5173223dcef8c08e3372b54b1167ccbf2a804824b2`.
- Éles határellenőrzés: health 200; névtelen adminlap 302, háttér-HTML 410, preferencia API 401. Nincs éles tesztmentés vagy beküldés.
- TypeScript, 7 verziózott API-próba, a teljes űrlapbeérkező böngészős próbája a 320 px mentés/visszatöltés/törlés úttal együtt, 17 tervteszt, 396 forráshivatkozás, migrációs kapu, dry-run: PASS. A böngészős próbák helyi tesztmunkaterületekkel futottak, nem fizikai telefonon vagy éles fiókból.
- Az izolált próbán a nézetnév, az űrlap ID-ja és az állapot tárolódott, de nem a keresőszöveg és nem a beküldés adatai. A szerkesztői jogosultság és a felhasználó/webhely határ nem változik. Nincs migráció vagy Visual Editor-módosítás. A többi v3-modul átalakítása nyitott.
