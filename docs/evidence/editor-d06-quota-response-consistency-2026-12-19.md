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

Runtime commit `fef3102c7e100d523407341e5313a03a5c7f2d0e` was pushed fast-forward to `v2/foundation`.

- Cloudflare Workers Build `46e41af3-0c06-4739-b60e-bd5d6fa1eb86` completed **success** for the exact commit with `npm run typecheck` and `npm run deploy:safe`.
- Worker version `90865602-828c-47d8-beb8-7155f2b1f693` is at **100%** under deployment `3f995a0f-c88f-4f72-88f0-aaff55686263`.
- Production `/api/health` returned **HTTP 200**. Production `/assets/admin-media.js` SHA-256 is `3f059bd9c5048cbb904598ccdd108e6f56511c8a9ee2790a4ae1edda46b9b167`, exactly matching the committed source. The exact-SHA source smoke passed after its first read observed the previous asset during rollout propagation. Direct access to `public/admin-media.html` correctly returned **410**; the same source-smoke job verified this auth-gated behavior.
- All six exact-SHA GitHub workflows completed **success**: Editor Core `50412182458` (12/12 layout shards), Twitch Integration `50412182446`, F0 `50412182383`, Production Worker source smoke `50412182550`, Canonical Plan `50412182420`, and Active Point Audit `50412183181`.

No D1 migration or R2 operation was needed. The media quota slice is a partial D-06 correction; D-06, `77.44.7.D`, and full Visual Editor remain **OPEN / NOT CERTIFIED**. Save and Publish remain separate.
