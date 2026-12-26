# EDT-025 — közvetlen vászon-viewport átméretezés

**Állapot:** a szélesség- és magasságfogantyú v2 részfunkciója helyi Chromiumban, exact-SHA CI-ben és az éles Worker-forrás smoke ellenőrzésben PASS. Az új `Escape`-megszakítás v3 helyi Chromiumban PASS; annak exact-SHA CI-je és éles kiadása még pending. EDT-025, D-06 és `77.44.7.D` továbbra is OPEN / NOT CERTIFIED; a tulajdonos a teljes kézi eszközpróbát későbbre halasztotta.

## Megvalósítás

A vászon jobb szélén vízszintes, az alsó szélén függőleges fogantyú állítja közvetlenül a viewport szélességét és magasságát. Húzás közben az értékek a vászon zoomjához igazodnak és 240–2560 CSS px tartományban maradnak; a szélesség a meglévő desktop/tablet/mobile breakpoint-szabályt használja. A viewport magasságának változása frissíti a vászon első képernyő segédvonalát és a vászon tartalmi kiterjedését. A nézetváltás az Editor munkamenetéhez tartozik; nem módosítja a Page Modelt, nem indít Save-t vagy Publish-t. A fold-beállítás megmarad.

A két fogantyú külön, hozzáférhető `slider` vezérlő. A vízszintes fogantyú balra/jobbra, a függőleges fel/le nyíllal állítható 10 px lépésekben; Shift+nyíl 100 px, Home/End a tartomány széleit célozza. Ugyanazt a validált viewport-alkalmazási útvonalat használják, mint a pontos méretmezők. Pointer megszakítás vagy fiók/oldal állapotváltás visszaállítja a korábbi nézetet. A változás CSS/Editor vászonra korlátozott, a publikus renderelő érintetlen.

## Bizonyíték és ellenőrzés

- `tests/browser/editor-responsive-layout.test.js` — 4/4 PASS. A Chromium-próba ellenőrzi a szélesség és magasság zoom-korrigált húzását, az input és ARIA értékek szinkronját, a vízszintes és függőleges billentyűkezelést, a szélesség- és magassághatárokat, valamint a Save/Publish nélküli működést.
- `tests/browser/editor-content-system.test.js` — 2/2 PASS; külön ellenőrizve, mert a korábbi `4f00d1bd` exact-SHA Editor Core CI egyik layout shardja az authored list recovery publikálásakor `0 !== 1` hibával elbukott. A javított keretpozicionálással a lokális, teljes böngészőteszt PASS; ez nem helyettesíti a következő exact-SHA CI-t.
- `tests/browser/editor-responsive-layout.test.js` — friss lokális futás 4/4 PASS; a viewport-húzás és Save/Publish izoláció mellett az `Escape` megszakítást mindkét tengelyen ellenőrzi: élő húzási előnézet után az induló méret visszaáll, piszkozat-írás nélkül.
- `npm run test:editor` — 863/863 PASS.
- `npm run typecheck`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check`, `npm run test:web013:migration-gate`, `node --check public/editor-v2/app.js`, `git diff --check` — PASS. A traceability crosswalkot az átnézett EDT-025 forrás-/teszt-hozzárendelések megtartásával frissítettem; a 396 acceptance sor `NOT_CERTIFIED` maradt.
- `npx wrangler deploy --dry-run` — PASS; a Worker-feltöltés nem történt meg.
- Éles D1 csak olvasható előellenőrzés: az utolsó 10 migrációs bejegyzés között 0082 a legújabb; `rowsWritten=0`.
- Exact-SHA GitHub CI a `a2168bfb644fd9e4c3e9537dc63a739f15229bf2` commitra: Editor Core Test `52023292037` PASS (18/18 job; a layout shardok, a Creator interaction/motion és a külön izolált médiaellenőrzés is sikeres); Canonical Plan `52023292129`, Active Point Audit `52023292069`, F0 `52023292038`, Twitch Integration `52023292089` és Production Worker source smoke `52023292018` mind PASS.
- Worker automatikus rollout: deployment `cab51fbf-7c08-4f0f-9ed0-1303dbf165f5`; aktív Worker-verzió `55b7c641-77e6-4d2d-837b-b8d19be2f4de`, 100% forgalom. `/api/health` HTTP 200. A `52023292018` production source-smoke PASS az exact release-jelölt módosított nyilvános forrás-byte-jait ellenőrizte. Külön manuális deploy és éles D1-írás nem történt.
- A v3 `Escape`-megszakítás után cache bust frissült `viewport-resize=edt025-v3` értékre; a fenti `a2168bfb` CI/deploy bizonyíték csak az előző, v2 resize-forrást fedi. A v3-hoz új exact-SHA CI és automatikus Worker rollout kell, mielőtt aktuális éles állapotot állítanánk.

## Fennmaradó kapuk

Az alap resize v2 exact-SHA GitHub CI és a Worker forrás-/health ellenőrzés PASS; a v3 `Escape`-megszakítás exact-SHA CI és kiadása pending. A valódi PC/telefon eszközön végzett teljes responsive elfogadás továbbra is kézi próbaként halasztva. A három breakpoint, custom viewport, side-by-side összevetés, öröklési modell, overflow diagnostics és a teljes 38.9 szerződés ettől nem válik késznek. Ezt a slice-ot nem használjuk a teljes EDT-025, D-06 vagy Editor lezárására.

Forráshashe-k:

- `public/editor-v2/app.js`: `7d2307ca8c93cb1d449aba88769efc30674c1041320b555b0c6ebe86587e7c1a`
- `public/editor-v2/editor.css`: `e0e4d0ca940bd2202703b8770425e088fcfdb9130632b6afa186776aa3d09768`
- `public/editor-v2/index.html`: `1d4d89f419ff2669259535c60a009f6b89688f557e60fc8d5330abe8948d5d13`
- `tests/browser/editor-responsive-layout.test.js`: `7b1f7badf15f54cb44be16b916bbaefa93f3fda5fc2c4118f9b7519f65f8057a`
