# 49.UX.5 – A főoldali V3 menü az aloldalakon

A felhasználó által jóváhagyott Admin főoldal maradt a referencia. Az aloldalak korábban eltérő grafitkezelést használtak, mobilon bármely viewport-méretváltozás bezárta a menüt (a magasságváltozás is), a bezárógomb pedig a menü mögé kerülhetett. Az aloldali menü egyes opciókat az aktuális webhely jogosultságától függetlenül mutatott.

- **Megjelenés és mobil:** a főoldallal egyező grafit és kijelölés, egyoszlopos, görgethető csoportok, webhelyjelzés, érintésbarát belső bezárógomb. Androidos címsor- vagy billentyűzetmagasság-változás nem zárja be; Escape, háttér és asztali töréspont továbbra is lezárja. A Tab nem kerül zárt csoportba, bezáráskor visszatér a nyitógombra.
- **Navigáció:** a közvetlen Chatbot- és Közösség-nézet linkje kiválasztja a megfelelő alcímet és almenüt. A legutóbbi munkaterületek a fő modulra mutatnak, nem az utolsó, véletlenül azonos útvonalú fülre.
- **Elérhetőség:** ugyanaz a szerveroldali YouTube és Közösség feltétel szolgálja ki a főoldalt és az aloldalakat. A menü és kereső a hitelesített webhely szerepeihez igazodik; a letiltott két modul első webhelyi adminnál olvasható, de nem kattintható. Más webhelyen nincs SANCI-logó vagy első webhelyhez kötött alcsoport. Ez nem ad új hozzáférést vagy új funkciót.
- **Határok:** a Visual Editor forrása és a meglévő főoldali menü HTML-je változatlan. Nem módosult adatbázisséma, adminisztratív beállítás vagy nyilvános tartalom. A teljes Admin-videóparitás nincs lezárva, a fizikai telefonos elfogadást nem helyettesíti a böngészős teszt.
