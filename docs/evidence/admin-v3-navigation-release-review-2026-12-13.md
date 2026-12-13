# 49.UX.5 – Fejlécmenü előnézet és kiadási áttekintés

**Megvalósított részblokk; teljes v3 elfogadás nyitott.** Referencia: a fagyasztott V3 `navigation` és `releases` nézete (a videó 00:45–01:00 körüli szakasza). A tesztadatok nem kerülnek a felületre.

- **Menükezelő:** a valódi rekordok felirat, hely, cél és láthatóság szerint olvashatók. A fejléchez tartozó helyi vagy mentett piszkozat és a közzétett fa egymás mellett vagy keskeny képernyőn egymás alatt látható; az aktuális sorrend, mélység és célútvonal szerepel. Ez szerkezeti előnézet, nem a teljes nyilvános fejléc renderelése. Nem küld mentést vagy közzétételt, és nem nyitja meg a linkeket.
- **Kiadási sor:** az egy oldalt érintő kiadás áttekintése középre kerül, az ismert mentett és éles állapotot, útvonal- és struktúraeltérést mutatja. A tartalmi összevetésre a két tényleges előnézet áll rendelkezésre. A publikálás meglévő szerkesztői útja megmarad, de nem történt publikálás, data-migráció vagy Visual Editor-módosítás. Tömeges közzététel, teljes tartalmi diff és kiadás-visszaállítás nincs a részblokkban.
- **Lábléc:** a külön kezeléshez nincs bekötve önálló, hitelesített tárolás és közzététel; a V3 elv szerint csak nem kattintható „Fejlesztés alatt” státuszt kap. A nyilvános lábléc változatlan.

Helyi Chromium: 320, 390, 1366 px, valós útvonalak, két eltérő menüverzió, nincs API-írás, Escape, fókuszvisszaadás. A tesztadatok nem két éles fiókból származnak.
