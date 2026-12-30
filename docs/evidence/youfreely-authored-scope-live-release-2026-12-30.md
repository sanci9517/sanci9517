# Youfreely Editor – szerkesztett töréspont és csoportművelet, éles visszateszt (2026-12-30)

## Éles kiadás
- Kód: `6c9acfad516fd042b03aa57189519721d9eaa062`; szülő: `49d6a56b47abc128c690b55a2360c7053fcc2ed0`.
- Cloudflare build `1bad9634-c1f3-4b2d-a822-04ff3999309d` sikeres 12:08 CET; deployment `268e5623-ecaf-4eb5-8ae2-312605e7c191`; 100% version `9c698885-476d-4349-85c5-4fb8e4f44005`.
- A hét módosított publikus fájl egyezik az ellenőrzött builddel (7/7 SHA-256); health HTTP 200. A D1 csak olvasott ellenőrzése: ledger 95, séma 476 (sqlite_autoindex nélkül), 48 oldal, CMS 0; adatbázismódosítás 0.
- Helyi kapuk: Editor 874/874, F0 mind a 18 parancs sikeres, WEB013 180/180, publish guard 81 PASS + 2 szándékos skip, cache/rollback 36/36, terv 22/22, trace 396/396. Natív Chromium régi és új szerzői súgó, csoportos másolás, független három-eszközös Save/Publish, WEB013 és Rive tartalom 2/2 sikeres. Wrangler dry-run pontos worker SHA-256 `bfc6ff440a77c066b3238bafc66f36f18adf07214ffee3ab3a0061d223c3f1d2`.

## Tulajdonosi, valódi éles böngésző (12:10–12:13 CET)
A kijelölt QA D06 újrateszt 2026-12-27 oldalon, mentett revízió 56, Asztali 1440 px, szerkesztett Tablet felső határ 900 px, Telefon 700 px. Nem élő SANCI/Tina oldalon történt.
1. Helyi piszkozat: Tablet felső határ 900 → 880; előnézetben 880 Tablet→Tablet, 881 Tablet→Asztali, 899/900 Tablet→Asztali, 901 Asztali→Asztali.
2. 881 px: a fizikai Tablet előnézet aktív, az elérhető címke „Tablet képernyőminta · 881 × 900 px · Szerkesztett töréspont: Asztali”, toolbar „881px · Stílus: Asztali”. A kiválasztott Heading másolat Inspector „Geometria Asztali”.
3. A szélességi 320 px próbaérték a forrás Asztali saját értéke. Csoportpanel előnézet: „Asztali → Tablet · 1 mező · 1 módosítandó réteg · 0 kihagyott mező”; Heading másolat · Szélesség, örökölt/nincs saját → 320px. Jóváhagyott helyi alkalmazás.
4. 880 px: Tablet fizikai és szerkesztett hatókör, Inspector „Geometria Tablet”, szélesség 320, „Saját érték · Tablet”. Első Undo után „Örökölt · Asztali” 320, második után alapértelmezett szélesség, harmadik után Mentve.
5. Végállapot: Asztali 1440 px, Tablet határ ismét 900, Telefon 700, Mentve, 56. Save/Publish nem történt, QA mentett revízió változatlan. Böngésző konzolhiba: 0.

## Hosted CI pillanatkép – 12:13 CET
Canonical plan 52737166477 PASS; active audit 52737166444 PASS; F0 52737166365 PASS; production source smoke 52737166490 PASS. Editor Core 52737166517 és Twitch 52737166419 még futnak.
Ez a konkrét D06 javítás élesen visszatesztelt. A teljes D06/Editor lezárása még nem állítható; hosted CI lezárás és további terv szerinti ellenőrzések nyitottak.

12:20 CET utóellenőrzés: az exact runtime Editor Core 52737166517 SUCCESS; Twitch 52737166419 még fut. A tulajdonosi részteszt és Editor kiadási kapu sikeres.

12:29 CET: mind a hat exact runtime GitHub Actions workflow SUCCESS, beleértve a Twitch Integration 52737166419-et. A D06 konkrét hatókör-/másolási részkiadás ellenőrzése lezárva, a teljes Editor acceptance továbbra is OPEN.
