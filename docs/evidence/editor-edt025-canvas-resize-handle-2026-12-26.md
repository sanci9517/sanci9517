# EDT-025 — közvetlen vászon-viewport átméretezés

**Állapot:** a szélesség- és magasságfogantyú részfunkciója a helyi Chromium-regresszióban PASS; EDT-025, D-06 és `77.44.7.D` továbbra is OPEN / NOT CERTIFIED. A jelenlegi kódfához tartozó exact-SHA CI és Worker-kiadás még nincs igazolva.

## Megvalósítás

A vászon jobb szélén vízszintes, az alsó szélén függőleges fogantyú állítja közvetlenül a viewport szélességét és magasságát. Húzás közben az értékek a vászon zoomjához igazodnak és 240–2560 CSS px tartományban maradnak; a szélesség a meglévő desktop/tablet/mobile breakpoint-szabályt használja. A viewport magasságának változása frissíti a vászon első képernyő segédvonalát és a vászon tartalmi kiterjedését. A nézetváltás az Editor munkamenetéhez tartozik; nem módosítja a Page Modelt, nem indít Save-t vagy Publish-t. A fold-beállítás megmarad.

A két fogantyú külön, hozzáférhető `slider` vezérlő. A vízszintes fogantyú balra/jobbra, a függőleges fel/le nyíllal állítható 10 px lépésekben; Shift+nyíl 100 px, Home/End a tartomány széleit célozza. Ugyanazt a validált viewport-alkalmazási útvonalat használják, mint a pontos méretmezők. Pointer megszakítás vagy fiók/oldal állapotváltás visszaállítja a korábbi nézetet. A változás CSS/Editor vászonra korlátozott, a publikus renderelő érintetlen.

## Bizonyíték és ellenőrzés

- `tests/browser/editor-responsive-layout.test.js` — 4/4 PASS. A Chromium-próba ellenőrzi a szélesség és magasság zoom-korrigált húzását, az input és ARIA értékek szinkronját, a vízszintes és függőleges billentyűkezelést, a szélesség- és magassághatárokat, valamint a Save/Publish nélküli működést.
- `tests/browser/editor-content-system.test.js` — 2/2 PASS; külön ellenőrizve, mert a korábbi `4f00d1bd` exact-SHA Editor Core CI egyik layout shardja az authored list recovery publikálásakor `0 !== 1` hibával elbukott. A javított keretpozicionálással a lokális, teljes böngészőteszt PASS; ez nem helyettesíti a következő exact-SHA CI-t.
- `npm run test:editor` — 863/863 PASS.
- `npm run typecheck`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check`, `npm run test:web013:migration-gate`, `node --check public/editor-v2/app.js`, `git diff --check` — PASS. A traceability crosswalkot az átnézett EDT-025 forrás-/teszt-hozzárendelések megtartásával frissítettem; a 396 acceptance sor `NOT_CERTIFIED` maradt.
- `npx wrangler deploy --dry-run` — PASS; a Worker-feltöltés nem történt meg.
- Éles D1 csak olvasható előellenőrzés: az utolsó 10 migrációs bejegyzés között 0082 a legújabb; `rowsWritten=0`.

## Fennmaradó kapuk

Az exact-SHA GitHub CI, az automatikus Worker rollout utáni forrás-/health visszaolvasás és a valódi eszközön végzett teljes responsive elfogadás még pending. A három breakpoint, custom viewport, side-by-side összevetés, öröklési modell, overflow diagnostics és a teljes 38.9 szerződés ettől nem válik késznek. Ezt a slice-ot nem használjuk a teljes EDT-025, D-06 vagy Editor lezárására.

Forráshashe-k:

- `public/editor-v2/app.js`: `b5aedaf76ccbbfc11c6f7339513b65de1bf0161d268de86c70a3ef995741b818`
- `public/editor-v2/editor.css`: `e0e4d0ca940bd2202703b8770425e088fcfdb9130632b6afa186776aa3d09768`
- `public/editor-v2/index.html`: `7638ca5d563b3a70968ee3bcb7fee2ef9fc1cd4dfeaf0705d8a6c0230f74fb48`
- `tests/browser/editor-responsive-layout.test.js`: `59c96b4b857c270e12be0ba072dde6a8ddaf792b04f0953976fc0ad3f7ff5678`
