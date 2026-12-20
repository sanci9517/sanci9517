# D-06 / EDT-011 — törlési előnézet fail-closed határai

Scope: `77.44 / WEB-011 → 77.44.7.D`, Creator Master §38.4. Ez a részkiadás az Editor törlés előtti Page Action függőségi leltárát teszi teljességbiztosan fail-closed működésűvé.

## Változás

- Hiányzó `interactions` mező továbbra is a szokásos, üres állapot. Ha a mező jelen van, de nem tömb, vagy bármely sora nem rekord/string `targetId` szerkezetű, a törlési előnézet nem ad részleges listát és leállítja a törlést.
- Az oldal összes Page Action sorának vizsgálata legfeljebb 50 000 elemig fut. E fölött a teljes előnézet elutasításra kerül, függetlenül attól, hogy a hibás adatok érintik-e a kijelölt törlési célokat.
- A meglévő hivatkozási lista, anchor-függőség előnézet, megerősítés, atomic törlés, Undo/Redo és külön Publish viselkedés változatlan.

## Ellenőrzés

- `node --experimental-vm-modules --test --test-concurrency=1 public/editor-v2/tests/core.test.js`: **111/111 PASS**, beleértve az objektumként tárolt listát, null sort, hiányzó célazonosítót és 50 001 nem kapcsolódó Action sort.
- `npm run test:editor`: **759/759 PASS**.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-canvas-keyboard-move.test.js`: **4/4 PASS**, a meglévő valódi Editor törlés-megerősítés, draft-only határ és Undo útvonal is sikeres.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**; `npm run typecheck`: **PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**; `python3 scripts/plan_contract.py`, `python3 scripts/audit-active-plan-point.py` és `python3 scripts/build-feature-traceability.py --check`: **PASS**, 396 mapping, elfogadás továbbra NOT CERTIFIED.
- `npx wrangler deploy --dry-run`: **PASS**, 560 public assets; D1 migráció nem futott.

## Kiadás és élő ellenőrzés

- Runtime commit `90077741e0b97e039118c5db62baa282b32020cb` (`fix(editor): fail closed on incomplete deletion references`) normál fast-forwarddal a `v2/foundation` ágra került.
- Exact-SHA GitHub Actions: Editor Core [50695140757](https://github.com/sanci9517/sanci9517/actions/runs/50695140757) — 13/13 job PASS; F0 [50695140895](https://github.com/sanci9517/sanci9517/actions/runs/50695140895), Canonical Plan [50695140737](https://github.com/sanci9517/sanci9517/actions/runs/50695140737), Active Point Audit [50695140736](https://github.com/sanci9517/sanci9517/actions/runs/50695140736), Twitch [50695140980](https://github.com/sanci9517/sanci9517/actions/runs/50695140980), Production Worker source smoke [50695140891](https://github.com/sanci9517/sanci9517/actions/runs/50695140891): **PASS**.
- Cloudflare deployment `ddf86ef0-2cee-4165-b447-2d65fd179eb5`, Worker version `7d4e4bfe-68e0-4258-99e7-5572678cb0e0`, **100%** traffic. Production `/api/health`: HTTP 200. Élő `core/hierarchy-deletion-preview.js` SHA-256 `7f13b5d311813bea87e81daccf3d61c5badfc76d86b225bce2e93eb1b0564ca5`, megegyezik a lokális kiadott assettel.
- Kiadás előtti és utáni read-only D1 `SELECT COUNT(*) FROM d1_migrations`: mindkét eredmény 80; mindkét kérés `rowsWritten=0`. Nincs D1/R2 írás, migráció vagy új fizetős szolgáltatás.

Ez a forrás- és release-bizonyíték egyetlen törlési előnézet slice-ra. A teljes Designer referencia-katalógus, a két tenantos kézi/fizikai Editor acceptance, a teljes D-06 és a `77.44.7.D` továbbra **OPEN / NOT CERTIFIED**.
