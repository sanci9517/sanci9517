# 49.UX.5 – Fejlécmenü előnézet és kiadási áttekintés

**Megvalósított részblokk; teljes v3 elfogadás nyitott.** Referencia: a fagyasztott V3 `navigation` és `releases` nézete (a videó 00:45–01:00 körüli szakasza). A tesztadatok nem kerülnek a felületre.

- **Menükezelő:** a valódi rekordok felirat, hely, cél és láthatóság szerint olvashatók. A fejléchez tartozó helyi vagy mentett piszkozat és a közzétett fa egymás mellett vagy keskeny képernyőn egymás alatt látható; az aktuális sorrend, mélység és célútvonal szerepel. Ez szerkezeti előnézet, nem a teljes nyilvános fejléc renderelése. Nem küld mentést vagy közzétételt, és nem nyitja meg a linkeket.
- **Kiadási sor:** az egy oldalt érintő kiadás áttekintése középre kerül, az ismert mentett és éles állapotot, útvonal- és struktúraeltérést mutatja. A tartalmi összevetésre a két tényleges előnézet áll rendelkezésre. A publikálás meglévő szerkesztői útja megmarad, de nem történt publikálás, data-migráció vagy Visual Editor-módosítás. Tömeges közzététel, teljes tartalmi diff és kiadás-visszaállítás nincs a részblokkban.
- **Lábléc:** a külön kezeléshez nincs bekötve önálló, hitelesített tárolás és közzététel; a V3 elv szerint csak nem kattintható „Fejlesztés alatt” státuszt kap. A nyilvános lábléc változatlan.

Helyi Chromium: 320, 390, 1366 px, valós útvonalak, két eltérő menüverzió, nincs API-írás, Escape, fókuszvisszaadás. A tesztadatok nem két éles fiókból származnak.
## Éles ellenőrzés

- Kiadott forrás: `bc959edcd7216ad7d819c09c8325ed3a36248bbe` (`v2/foundation`). Cloudflare-build `a8647647-5d58-4203-a09d-5ef49edb195d`: sikeres. Deployment `731145fc-5f8c-45cd-8bfe-d27cce907a6f`, Worker `65b6b370-f73a-41b1-9f3b-54ffdda319c1`, 100% (07:53:49 UTC). A három verziózott JS/CSS fájl SHA-256 egyezett. Health 200, anonim admin 302.
- Bejelentkezve a Menükezelő két, tényleges v16-os fát mutatott, összesen 20 sorral. A Lábléc nem kattintható státusz. A Kiadási sorban 7 piszkozat jelent meg; kiválasztva egyet a középre nyíló összesítésben megjelent az egyoldalas hatókör és a mentett előnézet. A két ablak bezárható. Az éles ellenőrzés nem mentett, nem publikált és nem töltötte be a Visual Editort.
- 26 célzott teszt, 17 tervteszt, 3 hozzáférési szerződésösszevetés, 396 forráshivatkozás, TypeScript, migrációs kapu, Wrangler dry run: PASS. A csak SELECT D1 preflight 77 migrációt, 115 táblát és nulla írást jelzett. Production source smoke, F0 és kanonikus terv CI sikeres; a teljes Editor és Twitch CI az ellenőrzési jegyzet írásakor még nem lezárt. A teljes adminparitás nyitott.

