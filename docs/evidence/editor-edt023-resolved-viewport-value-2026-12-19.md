# EDT-023 — Inspector feloldott nézetérték

**Állapot:** VERIFIED az EDT-023 stabil funkcióazonosító követelményeire. Ez nem zárja le a 77.44.7.D vagy a teljes D-06 acceptance-et.

## Elfogadási feltételek

- Az Inspector a kiválasztott desktop/tablet/mobile nézet effektív értékét mutatja, és egyértelműen jelöli, hogy a mező saját breakpoint értékből vagy egy szélesebb nézetből öröklődik.
- Hibás responsive érték nem írható a Page Modelbe; a hibás örökölt saját érték nem takarja el a használható szélesebb nézetet, de visszaállítható.
- A piszkozat mentése, újratöltése és publikálása külön művelet marad; a Canvas és a publikus render azonos breakpoint-geometriát ad.

## Pontos forrás és release

- Runtime forrás commit: `3fcd572650953ab7ec5a815578b172b987fe7237`.
- Elfogadási nyilvántartást tartalmazó branch HEAD: `14352e02139599f1a83448cc89e344705fc593b4`; ez dokumentációs commit, az EDT-023 runtime forrását nem változtatja.
- A helyi és éles assetek SHA-256 egyeztek a 2026-12-19-i ellenőrzéskor:
  - `public/editor-v2/app.js`: `ce3023a917acd8f4b2ef48663784d5318016d91ba21fd7c644b6a580f6d43d26`
  - `public/editor-v2/core/responsive.js`: `3127d8f978abf75f078bd4601b2cf3dde46bcc3ca906cee7cbe98c2efe5e10ff`
  - `public/editor-v2/ui/responsive-origin.js`: `709a5bf8955f6e628581bdf02860c3f4fd37160ce671b2911fd2d4ed7f7f9f76`
  - `public/editor-v2/core/commands.js`: `ed5e55be629496f5003271299fb10d163bad294f7363b087c6c792467a5d85c2`
- Éles Worker deployment `7156ead4-6382-495d-a6ea-1d175a311e71`, version `57df6362-8a11-49b4-944b-16e26a37f4ca`, forgalom 100%. `GET /api/health` HTTP 200.
- GitHub Editor Core Test run [50513825327](https://github.com/sanci9517/sanci9517/actions/runs/50513825327), pontosan a runtime forrás commitra: PASS, minden 13 job (alap job + 12 layout shard) sikeres.

## Tesztbizonyíték

- Pozitív: `public/editor-v2/tests/inspector-richtext.test.js` — „responsive property origin is canonical, device-scoped and describes base fallback”.
- Pozitív: `tests/browser/editor-inspector-lifecycle.test.js` — „real Inspector layout survives selection, undo, save/reload and separate publish with canvas/public parity”. Desktop/tablet/mobile érték, saját/örökölt státusz, reset, mentés és külön publikálás.
- Pozitív és negatív: `tests/browser/editor-responsive-layout.test.js` — 3/3 PASS. Flex/Grid eltérő breakpoint értékek, tablet → mobile öröklés, mezőérték és eredet egyezése, hibás tört érték mentésének és nézetváltásának blokkolása, Save utáni piszkozat/pubikus elkülönítés, reload és külön Publish.
- Negatív: `public/editor-v2/tests/style-snapshot.test.js` — „responsive malformed legacy values retain a reset path without masking usable parent values”.
- Negatív: `public/editor-v2/tests/core.test.js` — responsive prototype keys rejected; invalid viewport returns no value/source.
- Lokális parancsok: `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js public/editor-v2/tests/inspector-richtext.test.js public/editor-v2/tests/style-snapshot.test.js` — 139/139 PASS; `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-inspector-lifecycle.test.js tests/browser/editor-responsive-layout.test.js` — 4/4 PASS.

## Korlát

Ez az igazolás az EDT-023 Inspector-feloldására vonatkozik. Nem helyettesíti az EDT-024 további override/reset követelményeit, a D-06 teljes elfogadását, a teljes Editor acceptance-et vagy a 77.44.7.D zárókaput.
