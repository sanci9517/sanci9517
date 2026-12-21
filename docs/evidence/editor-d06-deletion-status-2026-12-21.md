# D-06 / EDT-011 — preserve the fail-closed deletion reason

Scope: `77.44 / WEB-011 → 77.44.7.D`, Creator Master §38.4. This increment fixes the browser UI result of the previously released incomplete Page Action inventory guard.

## Change and verification

- An incomplete deletion preview now returns a distinct `null` result from user cancellation. The UI keeps the specific reason from the preview and does not replace it with the generic cancellation message.
- A real Chromium regression corrupts an unrelated locked layer's Page Action inventory in the draft, selects a different layer, and presses Backspace. At 390 px and 1366 px it verifies the exact visible error, no confirmation, no Save/Publish write, and the target remains. After the malformed test fixture is repaired, the existing keyboard move/resize tests run as before.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-canvas-keyboard-move.test.js`: **4/4 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- `npm run test:editor`: **759/759 PASS**; `npm run typecheck`: **PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**; `python3 scripts/plan_contract.py`: **PASS**; `python3 scripts/audit-active-plan-point.py`: **PASS**, cursor unchanged and acceptance `NOT_CERTIFIED`.
- `python3 scripts/build-feature-traceability.py --check`: **PASS**, all 396 mappings present; this inventory is not feature acceptance. `git diff --check`: **PASS**.
- `WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run`: **PASS**, 560 public assets. No migration was run.
- Fresh production D1 query was `SELECT COUNT(*) AS migration_count, MAX(name) AS latest_migration FROM d1_migrations`: 80 rows, latest `0078_media_asset_caption.sql`, `rows_written=0`, `changes=0`, `changed_db=false`.

## Release state

The code is ready for normal fast-forward delivery to `v2/foundation`. Exact-SHA GitHub CI, Worker rollout, production health and public asset hash are recorded only after they are observed. No new paid service or D1/R2 write was used.

This UI correction is one EDT-011 deletion-preview slice. The reference catalog, complete two-tenant/manual acceptance, D-06 and the full Visual Editor remain **OPEN / NOT CERTIFIED**.
