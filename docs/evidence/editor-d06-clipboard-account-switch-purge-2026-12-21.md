# D-06 — Editor layer clipboard purge on account identity change

**Status:** IMPLEMENTED LOCALLY / OPEN / NOT CERTIFIED. This is a focused tenant-privacy correction; it does not close D-06, 77.44.7.D, or the Visual Editor acceptance.

## Change

The Editor's in-memory layer clipboard contains a private snapshot of authored page content. On an account identity change, the Editor now clears that snapshot and refreshes the paste controls immediately. This prevents content copied under one account from becoming available again if the session later returns to the original account. The operation is local to the browser and does not write a page, save, or publish.

The regression checks that a copied layer is pasteable in its original account, becomes unavailable after a second account is detected, and does not reappear after switching the mock session back. It runs at 390, 768, and 1366 CSS pixels and also retains the pre-existing stale media-navigation/no-write assertions.

## Verification

- `node --test tests/browser/editor-media-picker-pagination.test.js` — 7/7 PASS.
- `node --test public/editor-v2/tests/clipboard-selection.test.js` — 4/4 PASS.
- `npm run typecheck` — PASS.
- `node --check public/editor-v2/app.js` and the browser test — PASS.
- `python3 scripts/plan_contract.py` — PASS; 13 master files, 396 feature IDs, cursor remains `77.44 / WEB-011` → `77.44.7.D`, functional acceptance NOT CERTIFIED.
- `python3 scripts/audit-active-plan-point.py` and `python3 scripts/build-feature-traceability.py --check` — PASS.
- `git diff --check` — PASS.
- `npx wrangler deploy --dry-run --outdir work/clipboard-scope-dry-run` — PASS; package only, no deployment.

The first browser attempt exposed a test-trigger issue: Ctrl+C was sent while the mobile Inspector's media picker retained focus. The regression was corrected to use the visible “Elemek másolása” action, then the complete browser file passed.

## Release and remaining gates

The focused three-viewport media usage regression is now included in Editor Core CI by `--test-name-pattern="page media usage navigator"`; hosted exact-SHA CI will verify the same 3/3 cases after push.

Before release, the production D1 query API ran only `SELECT` and `PRAGMA foreign_key_check`: 80 migrations, latest marker `0078_media_asset_caption.sql`, 46 pages, 793 Editor revisions, and 42 media rows; foreign-key check returned zero rows. Both queries reported `rows_written=0` and `changed_db=false`. The latest existing Worker deployment was `96945878-e7da-4bc7-ac80-a6001d1a8243`, Worker version `46d7fa27-d0ba-4e3d-9e2c-1b56d659499e` at 100%, and `/api/health` returned HTTP 200. No D1 migration or R2 operation is part of this change.

The read-only Cloudflare billing/usage endpoint still returns HTTP 403 (`Authentication error`) for the environment token, and the Cloudflare billing OAuth request asks for reauthentication. The owner has since explicitly authorized normal CI and releases to the existing Worker by default. This change uses no new service, plan, billing binding, migration, or R2 operation. The Worker dry-run packages successfully. At this evidence update, the change is committed locally but not yet pushed; hosted CI and rollout remain pending.
