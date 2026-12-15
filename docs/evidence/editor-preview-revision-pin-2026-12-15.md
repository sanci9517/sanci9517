# Editor saved preview revision pin — 2026-12-15

## Change

The Visual Editor now includes the last acknowledged saved revision in each saved-preview URL. The Creator preview route compares that revision with the current page revision before rendering. If another save lands between the Editor acknowledgement and preview read, the route returns the existing private, no-store 409 page instead of silently showing a different draft. The route retains its Creator session and membership fence; old preview URLs without a revision continue to work for compatibility. No automatic reload, save, publish, or data write is performed by a stale preview request.

This closes the silent version-switch race. The original QA-18 W13-01 report did not establish the cause of its one-time 409, so that manual reproduction remains OPEN and this change is not recorded as a pass for that original report.

## Local verification

- `npm run typecheck` — PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='registration, isolation' tests/browser/creator-workspace.test.mjs` — PASS, 1/1; real Worker/D1 and Chromium coverage verifies the emitted revision, stale-revision 409, tenant denial, explanatory response, and unchanged revision ledger.
- `npm run test:editor:preview-browser` — PASS, 2/2; Worker preview binding and fixed-shell browser regressions.
- `node --test tests/editor-public-asset-cache-bust.test.js` — PASS, 19/19; the Editor entry asset uses a new cache key.
- `node --check public/editor-v2/app.js` and `git diff --check` — PASS.

The two earlier exact-SHA Editor Core workflow runs from `89bf34e` and `7ed7b64` were still active in the long Editor browser-layout step at the time of this record. This local change has not yet been pushed, deployed, or production-read back. The next release requires its own exact-SHA workflows and production asset verification.

## Acceptance boundary

`77.44.7.D`, D-06, the full Visual Editor, and QA-18 W13-01 remain OPEN / NOT CERTIFIED. This is a local implementation and regression slice, not production release or manual acceptance evidence.
