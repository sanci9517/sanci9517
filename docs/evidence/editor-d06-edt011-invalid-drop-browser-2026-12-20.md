# D-06 / EDT-011 — hibás rétegmozgatás UI-mátrix

## Scope

A hierarchiamozgatás böngészős regressziója a ciklust okozó ancestor→descendant dropot, a zárolt cél belsejébe ejtést, a root drag-source tiltását és a zárolt szülő alatti source tiltását ellenőrzi. Az érvényes kereszt-szülős reparent desktop drag és touch long-press úton is működik, ugyanazon history-paranccsal. A hibás drop nem mutat céljelölőt, nem változtat hierarchiát, és nem küld Save/Publish kérést.

## Ellenőrzések

- `public/editor-v2/tests/layer-drop.test.js`: **13/13 PASS**; cycles, locked/missing/invalid targets, malformed child lists, depth cap, same-site ID collisions, no-op és history atomicitás.
- `tests/browser/editor-element-insertion.test.js`: **10/10 PASS**; desktop és touch reparent, root és locked-descendant source refusal, locked target anchor policy, Save/Undo/Publish határ.
- `node --check tests/browser/editor-element-insertion.test.js`: PASS.
- `scripts/check-canonical-plan.py`, `tests/plan-contract.test.py` (**22/22**), `scripts/plan_contract.py`, `scripts/audit-active-plan-point.py`, feature-traceability check, `git diff --check`: PASS.

## Kiadás és határ

Csak browser teszt és traceability változott; runtime, D1 és R2 nem. Worker deployment nem indokolt. Az aktuális production Worker változatlan, health HTTP 200. Exact-SHA hosted CI nem fut ehhez a test/evidence-only commithez a `[skip ci]` convention miatt. Az invalid-drop mátrix részfunkciója jobb bizonyítást kapott, de EDT-011, D-06 és `77.44.7.D` továbbra OPEN / NOT CERTIFIED; a teljes két tenantos/fizikai Editor acceptance későbbi, összesített kapu marad.
