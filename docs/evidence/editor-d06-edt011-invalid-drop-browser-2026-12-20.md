# D-06 / EDT-011 — hibás rétegmozgatás UI-mátrix

## Scope

A hierarchiamozgatás böngészős regressziója a ciklust okozó ancestor→descendant dropot, a zárolt cél belsejébe ejtést, a root drag-source tiltását és a zárolt szülő alatti source tiltását ellenőrzi. Levél típusú, gyereket nem fogadó cél közepére ejtve a UI testvér-átrendezést jelez, sosem érvénytelen belső célt; az átrendezés Undo-val visszaállítható és nem küld Save/Publish kérést. Az érvényes kereszt-szülős reparent desktop drag és touch long-press úton is működik, ugyanazon history-paranccsal.

## Ellenőrzések

- `public/editor-v2/tests/layer-drop.test.js`: **13/13 PASS**; cycles, locked/missing/invalid targets, malformed child lists, depth cap, same-site ID collisions, no-op és history atomicitás.
- `tests/browser/editor-element-insertion.test.js`: **10/10 PASS**; desktop és touch reparent, cycle refusal, nem-container célból testvér-átrendezés és Undo, root és locked-descendant source refusal, locked target anchor policy, Save/Undo/Publish határ.
- `node --check tests/browser/editor-element-insertion.test.js`: PASS.
- `scripts/check-canonical-plan.py`, `tests/plan-contract.test.py` (**22/22**), `scripts/plan_contract.py`, `scripts/audit-active-plan-point.py`, feature-traceability check, `git diff --check`: PASS.

## Kiadás és határ

Csak browser teszt, evidence és traceability változott; runtime, D1 és R2 nem. Worker deployment nem indokolt. Exact-SHA hosted CI nem fut ehhez a test/evidence-only commithez a `[skip ci]` convention miatt. Az invalid-drop mátrix részfunkciója jobb bizonyítást kapott, de EDT-011, D-06 és `77.44.7.D` továbbra OPEN / NOT CERTIFIED; a teljes két tenantos/fizikai Editor acceptance későbbi, összesített kapu marad.
