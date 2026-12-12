# Admin V3 webhelyi munkaterület – 2026-12-12

OPEN / SOURCE ONLY / NOT CERTIFIED.

- Az Oldalak munkaterületen a menükezelő és a sablonkönyvtár külön, igény szerint megnyitható párbeszédablak.
- Menü: oldalak, HTTPS-hivatkozások, szerkesztés, sorrend, almenü, levélelem eltávolítása, külön piszkozatmentés és megerősített közzététel; meglévő tenant-scope és revision API. Az új kliens explicit owner/site kontextust és azonos origint használ. A régi Editor kliens szerződése változatlan.
- Sablon: keresés, aktív/archív lista, átnevezés, privát/megosztott másolat, archiválás, visszaállítás; meglévő session-fence és revision API.
- Meglévő Oldalak lifecycle/kiadási áttekintés megmarad. Külön lábléc-kezelés, teljes kiadási központ, sablonból oldalindítás, teljes tartalomkezelés, éles két-tenant és browser acceptance továbbra OPEN.
- Visual Editor és publikus renderer forrása változatlan. Nincs új migráció vagy fizetős szolgáltatás. A futtatható Git checkout hiánya miatt teljes build/deploy és éles elfogadás nem igazolt. A hozzáadott teszt forrásszerződés, nem E2E.
