# EDT-025 — közvetlen, billentyűzetes vászon-átméretezés

**Állapot:** a viewport-méretező részfunkció automatizáltan PASS; EDT-025, D-06 és `77.44.7.D` továbbra is OPEN / NOT CERTIFIED. Éles kiadás és manuális eszközelfogadás még nincs igazolva.

## Megvalósítás

A vászon jobb szélén megjelent egy húzható, függőleges méretező fogantyú. Húzás közben a szélesség a vászon zoomjához igazodik, 240–2560 CSS px tartományban marad, és a képernyőnézet a meglévő desktop/tablet/mobile breakpoint-szabályhoz igazodik. A nézetváltás az Editor munkamenetéhez tartozik; nem módosítja a Page Modelt, nem indít Save-t vagy Publish-t. Az eszköz jelenlegi magassága és fold-beállítása megmarad.

A fogantyú hozzáférhető `slider` vezérlőként jelenik meg: a nyilak 10 px, Shift+nyíl 100 px, Home/End a két határérték között állít. Ugyanazt a validált viewport-alkalmazási útvonalat használja, mint a pontos méretmezők. Pointer megszakítás vagy fiók/oldal állapotváltás visszaállítja a korábbi nézetet. A változás CSS/Editor vászonra korlátozott, a publikus renderelő érintetlen.

## Bizonyíték és ellenőrzés

- `tests/browser/editor-responsive-layout.test.js` — 4/4 PASS. A Chromium-próba méri a zoom-korrigált húzást, a szélességmező és `aria-valuenow` szinkronját, a 10 px billentyűlépést, a 240/2560 px határokat, valamint azt, hogy nincs Save/Publish kérés.
- `npm run test:editor` — 863/863 PASS, a cache-bust és production source smoke regressziókkal együtt.
- `npm run typecheck` — PASS; `git diff --check` — PASS.
- `python3 scripts/build-feature-traceability.py --check` — PASS, 396 forrás-hozzárendelés.
- `python3 scripts/check-canonical-plan.py` és `python3 scripts/audit-active-plan-point.py` — PASS; `77.44.7.D` változatlan.
- `npm run test:web013:migration-gate` — PASS; a módosításhoz nem tartozik séma- vagy D1-migráció.
- `npx wrangler deploy --dry-run` — PASS; a Worker-feltöltés nem történt meg.
- Éles D1 csak olvasható előellenőrzés: az utolsó 10 migrációs bejegyzés között 0082 a legújabb; `rowsWritten=0`.

## Fennmaradó kapuk

Az exact-SHA GitHub CI, az automatikus Worker rollout utáni forrás-/health visszaolvasás és a valódi eszközön végzett teljes responsive elfogadás még pending. A három breakpoint, custom viewport, side-by-side összevetés, öröklési modell, overflow diagnostics és a teljes 38.9 szerződés ettől nem válik késznek. Ezt a slice-ot nem használjuk a teljes EDT-025, D-06 vagy Editor lezárására.

Forráshashe-k a méréskor:

- `public/editor-v2/app.js`: `9620d0df7b4495d96007f63598fb35e29bb8d5d475b11d1b72d80f1174a1353c`
- `public/editor-v2/editor.css`: `f49ccfeffe5acd345ffd2250366c54d1f58fa949355e73aa0dc1c43796e36922`
- `public/editor-v2/index.html`: `3e5e1ac0b2c06b5a539ad155834d2565750208c6b8b13c51276385289a3e5ceb`
- `tests/browser/editor-responsive-layout.test.js`: `b1d396d89de9c326c04396c2cba4529f994501b8e996d1ee3547344a4e521181`
