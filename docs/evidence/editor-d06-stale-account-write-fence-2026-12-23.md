# D-06 stale-account write fence — 2026-12-23

## Reported failure and scope

The owner-provided D-06 test report recorded that an Editor tab loaded for Creator Alpha could remain stale after the shared browser session switched to Creator Bravo. The API correctly denied the old tab's write, but the client sent the request first. This change fences every mutating API request from a scoped Editor against the currently authenticated user before the write request is sent. A missing, changed, or unreadable session fails closed for this client write; server-side ownership and authorization checks remain authoritative.

The regression models the same browser profile switching accounts while the old Editor tab remains loaded. Ctrl+C/Ctrl+V still edits only its in-memory draft. On Ctrl+S the old tab verifies the live session, hides the previous workspace, and sends no Editor POST. Save and Publish remain separate. This does not claim that every account-switch, permission-revocation, or D-06 manual acceptance path is complete.

## Verification

- `npm run test:editor:clipboard-browser`: **3/3 PASS**. Includes the scoped Alpha → Bravo stale-tab case and asserts zero Editor write requests.
- `npm run test:editor`: **790/790 PASS**.
- `npm run test:editor:publish-guard`: **48/48 PASS**.
- `npm run typecheck`: **PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- `npm run test:web013:migration-gate`: **PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**.
- `python3 scripts/build-feature-traceability.py --check`: **396 mappings PASS**; acceptance remains NOT CERTIFIED.
- `git diff --check`, `node --check public/editor-v2/app.js`, and `npx wrangler deploy --dry-run`: **PASS**.
- Read-only production D1 preflight and postflight: both returned 80 ledger rows, latest `0078_media_asset_caption.sql`, 0 rows written, `changed_db:false`. No migration or database mutation was run.

## Commit, CI, and production

- Runtime commit: `f3df431cfeec6479b7da2685c144699167875e98` (`fix(editor): fence stale account writes before request`), fast-forward pushed to `v2/foundation`.
- Exact-SHA required GitHub workflows all **PASS**: Editor Core Test #4588, F0 baseline checks #2861, Twitch Integration Check #3958, Production Worker source smoke #1066, Canonical Plan Active Point Audit #1365, and Canonical Creator Platform Plan #1820.
- Worker deployment: `d85dd9e7-57a6-47fa-b39d-2632e62f4363`; version `5dded924-3f2c-4525-b50b-d44877cff19b`, **100%** traffic.
- Production `/api/health`: HTTP 200, `ok:true`.
- Live `/editor-v2/app.js` SHA-256 `b0edcb63d9c9eb3ba0d0576d5e2a161624dde3afbc418691141e41c275e3b702` matches the committed source exactly.
- No schema change, migration, production page edit, publication, or R2 operation.
- This uses the already configured Worker and standard public-repository CI; no new paid service, plan, or known charge.

## Acceptance boundary

The attached manual report's aggregate result remains **117 PASS / 8 FAIL / 8 BLOCKED** as recorded before this fix. This release addresses the stale-tab write request behavior, but the exact production account-switch scenario has not yet been rerun by the owner after deployment. Other reported failures, the blocked live second-Creator path, the physical-device checks, and bundled D-06 acceptance remain open. `77.44 / WEB-011 → 77.44.7.D`, D-06, and full Visual Editor acceptance are still **OPEN / NOT CERTIFIED**.
