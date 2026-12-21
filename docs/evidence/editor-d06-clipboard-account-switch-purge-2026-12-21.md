# D-06 — Editor layer clipboard purge on account identity change

**Status:** IMPLEMENTED LOCALLY / OPEN / NOT CERTIFIED. This is a focused tenant-privacy correction; it does not close D-06, 77.44.7.D, or the Visual Editor acceptance.

## Change

The Editor's in-memory layer clipboard contains a private snapshot of authored page content. On an account identity change, the Editor now clears that snapshot and refreshes the paste controls immediately. This prevents content copied under one account from becoming available again if the session later returns to the original account. The operation is local to the browser and does not write a page, save, or publish.

The regression checks that a copied layer is pasteable in its original account, becomes unavailable after a second account is detected, and does not reappear after switching the mock session back. It runs at 390, 768, and 1366 CSS pixels and also retains the pre-existing stale media-navigation/no-write assertions.

## Verification

- `node --test tests/browser/editor-media-picker-pagination.test.js` — 7/7 PASS.
- `node --test public/editor-v2/tests/clipboard-selection.test.js` — 4/4 PASS.
- `npm run test:editor` — 759/759 PASS after correcting the cache-bust regression expectations for the deployed `app.js` token. The production runtime source did not change in this follow-up.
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

The read-only Cloudflare billing/usage endpoint still returns HTTP 403 (`Authentication error`) for the environment token, and the Cloudflare billing OAuth request asks for reauthentication. The owner has explicitly authorized normal CI and releases to the existing Worker by default. This change uses no new service, plan, billing binding, migration, or R2 operation.

Commit `88c896ef13c01f56f79cab8f19e960feae9714c9` was pushed to `v2/foundation`. Cloudflare deployed it as deployment `eb3038ca-de6c-4327-ad8c-636f90e7d4b0`, Worker version `f6943857-66fb-414f-8244-48f4152867e1`, at 100%. `/api/health` returned HTTP 200 and the live `editor-v2/app.js` SHA-256 matched the source (`b5f0546c097544e422152df75bde0426a251d7d71253697e8ed2a1a9b606b369`). The source-fingerprint follow-up `266acc4156ba0e5ae88ac88bf0bfd85862f50e69` passed Canonical Creator Platform Plan and Canonical Plan Active Point Audit. Its F0 and Twitch runs failed because the cache-bust regression test still expected the previous `app.js` token; the same test failure stopped Editor Core's unit-test job. The expectation and generated traceability fingerprint are now corrected, and the complete local Editor suite passes 759/759 with typecheck and all plan checks. This test/evidence-only follow-up will be delivered with the repository's `[skip ci]` convention; the hosted failures on `266acc4` remain historical failures and do not certify the corrected test on GitHub. Runtime source is unchanged, so no additional Worker deployment is required. D-06 and functional acceptance remain OPEN / NOT CERTIFIED pending the full required user-level acceptance.
