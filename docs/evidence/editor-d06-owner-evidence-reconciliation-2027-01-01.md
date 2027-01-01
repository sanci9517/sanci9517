# D-06 owner evidence reconciliation — 2027-01-01

## Scope and evidence source

This note reconciles the owner’s later concrete observations against the existing 133-row register. The 133 rows remain present. Historical 21:32 evidence-class totals are not current acceptance totals, and the exact later “42 open rows” ledger is still unavailable. Nothing here changes the 396-ID traceability map or the overall D-06 state: **OPEN / NOT CERTIFIED**.

## INS-04 — owner PASS for the stated row

The register’s complete criterion is: the owner’s WOFF2 font loads in Canvas/preview, while another tenant’s file or an unpublished file is not publicly available.

- Earlier owner evidence: a 532-byte WOFF2 was uploaded to the owner’s own media, selected, loaded in the private preview, then undone; this is recorded in [the WOFF2 owner evidence](editor-d06-woff2-implicit-root-2026-12-29.md).
- 17:05 CET, 2027-01-01: Tina’s cross-site WOFF2 request was denied.
- 17:18 CET, 2027-01-01: the signed-in owner’s public request for the synthetic WOFF2 `/media/<id>` returned the exact `MEDIA_NOT_FOUND` result.
- The owner reported no writes for either denial. No identifier or response details beyond those supplied are inferred here.

These observations jointly satisfy the row’s own-font load and foreign/unpublished public-denial criterion. **INS-04 is PASS, evidence class OWNER.** This is a row-level result only; it does not promote TEN-04, TEN-05, TEN-09, ACC-04, or D-06.

## A11Y-04 — additional scoped 280 CSS-pixel evidence

At 18:15 CET, 2027-01-01, native Chrome at 200%/DPR2 with the 560×868 device-pixel viewport capability displayed a 280×434 CSS viewport. With the compact dialog closed, the header measured 101px and root `scrollWidth` was exactly 280px. Menu, page selector, Save, Publish, More and Inspector stayed visible, hit-testable and at least 44×44px. Space opened More at x=8/y=108, 264×210px; its 360px content area scrolled within a 208px client area, the header stayed 101px, and seven menu actions were at least 44×44px. Tab traversed Clipboard → Command Palette → Design Audit → Workspace Appearance → Local Recovery; Shift+Tab returned to Recovery. Escape closed the menu and restored the visible More summary. No command was invoked.

Chrome was reset to DPR1/native 1396×359; QA `r68` remained saved, unselected and at zero diagnostics. No Save, Publish or workspace setting changed. Together with the 17:50 native 320×500 compact-menu check and the earlier 200%/278px and 320px measurements, this satisfies the register’s exact 200%/280–320px viewport, no-overflow, reachable-controls and uncut-scrollable-menu criterion. **A11Y-04 is PASS, evidence class OWNER.** This does not claim physical touch-device acceptance, spoken Narrator output, or broader A11Y/D-06 completion; those remain in their separate rows.

The 17:50 compact-dialog result is separately recorded in the [More-menu release receipt](editor-d06-dual-creator-session-media-export-2027-01-01.md#native-windows-retest-after-the-focus-repair). This 18:15 result adds the exact 280×434 CSS viewport and its complete keyboard path; it is distinct from the earlier 320×500 check.

## Smallest deduplicated remaining action groups

Az alábbi lista az aktuális 133 soros registerből készült, **nem** a történeti 42 nyitott sor rekonstruálása. A már igazolt natív próbákat nem kell megismételni. Csak a még megnevezett, biztonságosan elvégezhető tulajdonosi részfeladat, fizikai eszköz vagy külön engedély maradjon a checklistben; meglévő tesztet ne futtassunk újra változatlan forrás mellett.

| Csoport | Sorok és állapot | Következő, korlátozott lépés |
|---|---|---|
| Elvégzett natív utóellenőrzés; nem ismétlendő | Tina r28 címsor-szerkesztő gomb 16:15; SANCI r68 More/dialog 17:50; pontos 280×434 CSS viewport 18:15; TEN-02/ACC-02 közös shell és parancskatalógus 37/37 | A bizonyíték az [egyidejű Creator receiptben](editor-d06-dual-creator-session-media-export-2027-01-01.md) és a [tulajdonosi 280px receiptben](editor-d06-owner-evidence-reconciliation-2027-01-01.md#A11Y-04--additional-scoped-280-css-pixel-evidence) van. Csak a rögzített részkört tekintsd elvégzettnek; a teljes INS-01/TEN-02/ACC-02 sor nincs lezárva. |
| Még elvégezhető, csak olvasási próba | ACC-03; MED-05 részmaradék | ACC-03: a két már nyitott Creator-profil meglévő üres és adatos állapotát csak tekintsd meg. Ne válassz parancsot, ne szerkessz, ne ments és ne publikálj. Ha valamelyik profilon nincs megfelelő meglévő üres állapot, rögzítsd BLOCKED-ként; ne hozz létre oldalt vagy sort. MED-05: a meglévő saját asset használati listáján csak az előző evidence szerinti draft/published/historical összesítést olvasd; ne nyiss szerkesztést és ne archíválj/cserélj assetet. A 11 referencia és a QA assetek 61 korábbi revision-countja már megfigyelt; ezt ne ismételd, az egyetemes, minden előzményre kiterjedő garancia ettől még nem igazolt. TEN-02/ACC-02 37/37 közös leírás/parancskatalógus ellenőrzése már megtörtént; ezt ne ismételd. |
| Nem biztonságos valódi produkcióban | PRE-08; TEN-05/07/09/10; ACC-04 késleltetett/import/helyreállítás; INS-05; PAGE-11 határ/hibás bemenet; MED-03/08/11; SAVE-04/08; PRE-04; PUB-07 | Használd a már meglévő izolált Worker/D1/R2/Chromium próbákat. Ne küldj hibás, idegen ID-s, lejárt sessiones vagy nem engedélyezett író kérést produkcióra. A PRE-08 pontos késői válaszérkezése külön tabban nem vezérelhető biztonságosan az élő tulajdonosi UI-ban; marad PARTIAL, ne utánozd vagy ismételd a 3G próbát. TEN-06 logout és TEN-08 alacsonyabb jogosultság csak tulajdonosi session/role jóváhagyással végezhető. |
| Fizikai vagy hallható tulajdonosi próba | A11Y-02 Narrator beszéd; A11Y-06 telepített IME; A11Y-08 Android/iOS swipe/drag; ACC-05 fizikai mobilos szerkesztés | Valódi eszköz és felhasználói hallás kell. Emuláció, Chrome keyboard vagy jelenlegi hangot fogadni nem tudó modell nem helyettesíti. Minden eredményt csak a ténylegesen végzett részkörre rögzíts. |
| Külön engedélyt igénylő takarítás | PUB-10, ACC-08 | Csak a név szerint kijelölt SANCI szintetikus QA piszkozatokat/eszközöket töröld külön, szűk tulajdonosi engedély után. Eredeti SANCI/Tina tartalom és valódi média maradjon érintetlen; nincs közvetlen D1/R2 törlés. |

Az aktuális register ellenőrzése az elvégzett, de továbbra is scope-olt TEN-02/ACC-02 mellett két külön, csak olvasási részfeladatot hagy meg: ACC-03 üres/adatos UI-állapot összevetését és MED-05 meglévő media-use összesítésének szűk visszaolvasását. A MED-05 alapmegfigyelést nem kell megismételni. A PRE-08 produkcióban nem biztonságosan vezérelhető race-próba, az izolált-only negatív sorok, a fizikai és cleanup kapuk külön maradnak. Nem találtunk új önálló produkciós író próbát, amelyhez a korábbi kifejezett QA-engedély automatikusan kiterjeszthető lenne. Nincs új automatikus teszt vagy feature; D-06 továbbra is OPEN / NOT CERTIFIED, a sorok státusza nem emelkedett.
