# Visual Editor: egyedi, reszponzív galériaarány

- **Hatókör:** 77.44.7.D / EDT-018, D-06 OPEN. A SANCI pulcsi publikus galériájának 720:580 aránya az eddigi fix presetekből nem volt beállítható. Ez nem SANCI-oldalkód: az összes Creator ugyanazt a meglévő Carousel-elemet és ugyanazokat a Tartalom-panel mezőket kapja.
- **Szerződés:** `Egyedi diaképarány`, opcionális `Egyedi diaképarány tableten` és `Egyedi diaképarány mobilon`. Az üres, eszközspecifikus érték az általános egyéni értéket, majd a meglévő presetet örökli. Az érték két pozitív egész (1–9999, 1:20–20:1), kettősponttal vagy perjellel; a renderer csak normalizált számokat használhat. A régi lapok presetjei, lapozása és képei változatlanok. Nincs migráció, integráció, új adatút vagy szolgáltatás.
- **Helyi bizonyíték:** 82 Carousel/Editor regresszió, 19 asset cache teszt, TypeScript, 22 tervteszt és 396 source mapping PASS. A teljes `tests/browser/editor-content-system.test.js` Chromium 2/2 PASS: Inspector → Canvas → piszkozat mentése → újbóli megnyitás → külön fixture-publikálás, miközben a régi publikus példány piszkozatmentés után érintetlen marad. A célzott localhost Chromium 1/1 PASS: a 720:580, 4:3 és 3:4 arány asztalon/tableten/mobilon, 390 px-es piszkozat-előnézet és érvénytelen CSS-szerű érték visszautasítása. A célzott ellenőrzés ideiglenes fixture volt, a hosszú Inspector-reteszt a repóban szerepel.
- **Elfogadás:** ezen a fejlesztői munkapéldányon nincs éles kiadás vagy éles fiókon ellenőrzött elfogadás. A két Creatoros, fizikai/mobilos átadás és a teljes D-06 elfogadás külön marad.

## Éles kiadás és hosted ellenőrzés — 2026-12-21

- Forrás: `22ce6fd74ff32a1ce68cbd1ca34044ab3c19c715` a kizárólagos `v2/foundation` ágon.
- Az exact-SHA F0 baseline, Editor Core (minden 16 layout sharddal), Twitch integration, Canonical Plan, Active Point Audit és Production Worker source smoke workflow **SUCCESS**. A live source smoke a health ellenőrzést és a módosított publikus assetek hash-egyezését igazolta.
- Wrangler 4.130.0 `deploy --dry-run`: **PASS**. Éles Worker verzió `943c548f-a2e8-4804-8b23-ce1f4bd968d3`, forgalom **100%**; deployment `647a1142-b1b1-41c8-b984-5d4bea8ef44c`.
- A tulajdonos éles Creator-fiókján a reszponzív egyedi arány mentését/újratöltését, a mobil előnézetet és az invalid értékek visszautasítását még kézzel kell ellenőrizni. Ez és a teljes Visual Editor/D-06 funkcionális elfogadása **OPEN / NOT_CERTIFIED**.
