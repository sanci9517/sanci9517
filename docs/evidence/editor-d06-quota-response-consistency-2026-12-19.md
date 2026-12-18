# D-06 media quota response consistency — 2026-12-19

## Defect and change

`renderQuota()` cached the server-provided `siteQuotaBytes` before validating that the active, archived, used, and remaining byte totals agreed. A later inconsistent response could therefore replace the last accepted limit and cause an upload failure to display a false capacity. The new regression reproduces a valid 100 MB response followed by internally inconsistent 5 GB data; before the fix, the next quota error incorrectly reported **4768.4 MiB**.

The library now stores the quota limit only after all response invariants pass. Invalid or inconsistent data leaves the limit unknown, so a subsequent quota error tells the user to refresh the library instead of showing a misleading number. The media script cache key was advanced. A pre-existing archive lifecycle browser test was also aligned with the current tabbed workspace by opening its library tab directly.

## Local verification

- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/admin-media-library.test.js` — **5/5 PASS**, including inconsistent-quota recovery, Creator-specific quota messaging, archive/restore and metadata editing.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `npm run typecheck` — **PASS**.
- `node scripts/web013-migration-safety-gate.mjs` — **PASS**; no migration was introduced.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, all 396 source mappings current.
- `python3 scripts/audit-active-plan-point.py` — **PASS**; cursor remains `77.44 / WEB-011 → 77.44.7.D`, functional acceptance NOT CERTIFIED.
- `python3 scripts/check-canonical-plan.py`, `python3 scripts/plan_contract.py`, and `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, packages 553 public assets; no deployment.
- Production D1 preflight used a single SELECT-only D1 API statement: 80 applied migrations, 46 pages and 42 media rows; 168 rows read, 0 written, `changed_db=false`. No D1 or R2 mutation occurred.

## Release state

Runtime commit and hosted workflows are pending. The last verified production Worker version before this change was `f5e18991-2305-4d51-8c6a-7d63c4c4ea4b` at 100% traffic. This evidence does not claim the new source is deployed. The media quota slice, D-06, `77.44.7.D`, and full Visual Editor remain **OPEN / NOT CERTIFIED**; Save and Publish remain separate.
