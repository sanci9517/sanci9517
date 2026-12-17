# D-06: motion és reduced-motion tenant-életciklusa

## Eredmény

Az EDT-040 mozgásbeállítását a frissen regisztrált Bravo Creator saját Editorában, mobil breakpointon ellenőriztem. A heading Inspectorja az alapértelmezett `none` értékről a megengedett `sanci-entry-rise`, `420ms` és ellenőrzött cubic-bezier értékekre változott. A beállítás a Bravo oldal piszkozatába került, és újratöltés után a korábbi Editor-beállítás megőrzése mellett is megmaradt. Külön Publish után a mobil publikus oldalon a várt véges animáció, időtartam és easing jelent meg. `prefers-reduced-motion: reduce` alatt a publikus animáció `none`, az opacity `1`, a transform `none`, aktív entry animáció nélkül.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, helyi Worker + D1/R2 + két Creator + Chromium; Bravo mobile Inspector → Save → reload → külön Publish → mobil publikus motion/reduced-motion; 164860 ms.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/motion.test.js` — **2/2 PASS**, EDT-040 allowlist, véges stílusértékek, trigger és reduced-motion CSS.
- A meglévő `tests/browser/editor-page-interactions.test.js` két Chromium-próbája **2/2 PASS** az előző, változatlan runtime source-on (`85c9dacf`): Page Action plusz Editor motion Save/reload/Preview/Publish/reduced-motion életciklus.

## Elfogadási határ

Ez az EDT-040 részleges, második tenanton futó automatizált igazolása. Nem zárja le a teljes desktop/tablet/mobil, cross-browser, accessibility és performance mátrixot, D-06-ot, a teljes D-blokkot vagy a Visual Editort. A teljes kézi/fizikai acceptance a teljes Editor-scope végére halasztott.
