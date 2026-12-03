# SANCI: következő adás és letölthető naptáridőpont

DSN-008–018 / publikus Adásrend. A saját, szerkeszthető heti naptár fölé kerül az egyetlen jövőbeli, meghirdetett adás kártyája: valódi cím, budapesti nap és kezdés, meglévő eseményborító és pontos csatornalink. A rövid beúszás figyelembe veszi a mozgáscsökkentést. Üres, elavult, élő, törölt vagy sikertelen lekérés nem ír ki fiktív következő eseményt. Átütemezést, forrásmódosítást és Twitch- vagy más integrációs módosítást nem végzünk.

A naptárfájl csak a látogató kattintására töltődik le. A webhely nem hoz létre külső naptáreseményt, és nem becsül adáshosszt. A helyi Budapest-időt UTC dátumként írja, a title mezőt escape-eli, a szöveget bájt szerint hajtja az [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545) formátumához.

- Runtime `4c79658ef4f79524c58d7c4b061f6cdc85a8da65`, build `3de5fc36-d247-452e-aa03-a72129f222a9` SUCCESS. Deployment `76e273da-f7dd-4712-b621-6823151d849e`, Worker `68caf843-97a1-4524-bc1f-842670e4031f` 100%.
- PASS: typecheck, brand/showcase, focused schedule unit + Chromium, public mobile grid, migration gate, wrangler dry run és diff. Éles módosított JS/CSS bájtpontosan egyezik, shell új hivatkozásai jelen, health és D1 health 200; SELECT-only előellenőrzés: aktív site, ledger 0034, tényleges esemény 1, 0 írott sor.
- Éles 390/1366 px: a „Szombati Fortnite-adás” pontosan december 5. 13:00 Europe/Budapest; eredeti 1600 px széles borító betöltött; a valós letöltött fájlban DTSTART 20261205T120000Z, nem szerepel DTEND. A heti naptár november 30-ról december 7-re lapozható, közben a kiemelt következő adás és az eredeti Twitch-cél változatlan. Nincs új költés. Fizikai mobilpróba és külső naptárba importálás nem történt.
