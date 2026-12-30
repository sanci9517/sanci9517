# D-06 Rive picker label and tenant lifecycle — 2026-12-30

## Scope

This is a narrow D-06 implementation candidate. It fixes a real Inspector usability defect: after reload, a saved Rive reference was labelled “Kiválasztott Lottie animáció.” The generic picker treated the Rive `application/octet-stream` as an unspecified application and the Rive field reused the Lottie `animation` label.

The earlier Rive runtime, admission, CSP, playback and security contract remains in [the 2026-12-26 runtime evidence](editor-d06-rive-runtime-2026-12-26.md).

The Rive field now has its own `rive` media kind. The shared picker presents “Rive állapotgép” for that kind; JSON/Lottie continues to present “Lottie animáció.” This does not change file admission, playback, permissions, publication rules, or the runtime contract.

## Automated evidence

The real Worker/Chromium test uses only an isolated local Miniflare D1/R2 workspace and the repository MIT `.riv` fixture. It seeds a private Rive row for each of two site scopes, verifies the other site's Rive is omitted from the Editor picker and denied by direct private/public reads, selects the current site's row, checks the local unsaved state, saves, reloads, and separately publishes. Public media delivery remains unavailable after Save and succeeds only after Publish. The published route retains the expected Rive asset identity.

The same browser test covers the valid local Rive file with `MissingStateMachine`: it remains unavailable, does not play, reports an error, and keeps explicit retry available. Fixture source and license are recorded in `tests/fixtures/rive/NOTICE.md`.

Checks on the integrated local `v2/foundation` tree based on remote `29e52f7b06852a42b6ded37d7c7f4cddf47c348b` (Rive candidate not yet pushed):

- `npm run test:editor` — **874/874 PASS**.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 --test-name-pattern='Rive Media Library and Editor picker' tests/browser/media-worker-storage.test.mjs` — **1/1 PASS** on the integrated local tree.
- `node --test --test-concurrency=1 tests/browser/editor-media-picker-pagination.test.js` — **7/7 PASS**, including distinct persisted Lottie and Rive accessible names.
- `node --test --test-concurrency=1 tests/browser/rive-vector-runtime.test.mjs` — **3/3 PASS**.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 --test-name-pattern='Rive media admission' tests/media-api.test.js` — **1/1 PASS**.
- `npm run typecheck` — PASS.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**.
- `python3 scripts/build-feature-traceability.py --check` — **396/396 PASS**.
- `npm run test:web013:migration-gate`, `npx wrangler deploy --dry-run`, and `git diff --check` — PASS.

## Release boundary at evidence creation

The immediately preceding remote runtime `29e52f7b06852a42b6ded37d7c7f4cddf47c348b` has Canonical Plan, Active Point Audit, F0, and production source-smoke checks complete successfully; its Editor Core and Twitch Integration checks are still running. Its Worker deployment `2a6f055b-ed9f-4fee-a5b5-8e36ca7d9b7f` serves version `d1681799-cee1-4973-a8f6-4df6d04505cb` at 100%, and production `/api/health` returned HTTP 200. Those are baseline facts, not release evidence for this Rive candidate.

A read-only production D1 preflight used one SELECT statement and returned 95 applied migrations, 2 sites, 48 pages and 52 media rows; `changed_db=false`, `rows_written=0`. There is no migration in this candidate. Wrangler dry-run read 735 public assets and exited successfully. No production D1/R2 write, media publish, service creation, or paid operation was performed.

The candidate source/test/docs delta is not certified as delivered until it is integrated from the latest `v2/foundation` HEAD, the exact candidate CI completes successfully, and any automatic Worker build, 100% rollout, health and changed-asset hash checks are read back. D-06 and the Visual Editor remain **OPEN / NOT CERTIFIED**. Licensed-user playback, current two-account manual denial, and physical-device acceptance remain owner checks.

## Parallel chatbot/integration boundary

Chatbot and Twitch/Chatbot source ownership remains with Aszi. No chatbot source or integration configuration was changed in this slice. The `d2e5e18f` Twitch Integration exact-SHA CI run passed; this does not certify the full INT-011 or two-real-channel acceptance.

## Production receipt – 2026-12-30 13:16 CET
Runtime `da295b002ea49e9d4225f98d6296d4b1a905e6a7`, Cloudflare build `a570b530-7fef-4728-9c6f-c2899e64cb1c` SUCCESS, deployment `3a074c87-54e4-4a43-a23f-106612714c49`, version `8acbad07-d8b7-47a2-996e-54714c80d2bc` at 100%; `/api/health` HTTP200. Live changed files 2/2 exact: `authored-rive.js` SHA-256 `56b29693cc11e68a6f33e9f182b14ed1af705019bce9464d10993a3ab329985d`, `element-content-controls.js` SHA-256 `f6551600f515dbe6d4a54b019ae744ea049a3ddb73c39dc5a0687732bdeacb27`. Existing actual importer URLs also serve those exact bytes and `Cache-Control: public, max-age=0, must-revalidate`; the existing authored-content import URL matches its current source. No need for gratuitous global cache-token churn. Canonical Plan, Active Audit, F0, Production Smoke exact runtime SUCCESS; Editor Core and Twitch Integration still running. No production owner playback or manual acceptance claimed. D06 OPEN.
