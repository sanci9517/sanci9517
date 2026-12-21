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

- Runtime commit `345998474c21ad3a0c52495d61878c9874273a69` was pushed by normal fast-forward to `v2/foundation`; remote HEAD matches.
- Exact-SHA GitHub Actions all **PASS**: [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/50702208065), [F0 baseline](https://github.com/sanci9517/sanci9517/actions/runs/50702208011), [Canonical Plan](https://github.com/sanci9517/sanci9517/actions/runs/50702208076), [Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/50702208057), [Twitch Integration](https://github.com/sanci9517/sanci9517/actions/runs/50702207993) and [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/50702208104).
- Cloudflare deployment `5d743b0c-2460-46bb-b3d3-31cb31024e81` runs Worker version `5ab122a1-2773-4ce2-9d1d-86b0022087b6` at **100%**. Production source smoke verified `/api/health` HTTP **200** and exact live-source hashes: `app.js` `71c9f2ac8c095a5b6418a534fb02d9cd124b34160ac16ef50e81adcfafc84a2e`, `index.html` `9d1bf6d8dbaa9963ab1511c987861d548447d6a9aabb08da2965820ceb832e78`.
- A post-deployment SELECT-only D1 check still returned 80 migrations, latest `0078_media_asset_caption.sql`, `rows_written=0`, `changes=0`, `changed_db=false`, matching the preflight. No D1 migration/write or R2 operation occurred.
- No new paid service or spending was used. The later evidence-only commit does not change runtime source and does not need a Worker deployment.

This UI correction is one EDT-011 deletion-preview slice. The reference catalog, complete two-tenant/manual acceptance, D-06 and the full Visual Editor remain **OPEN / NOT CERTIFIED**.
