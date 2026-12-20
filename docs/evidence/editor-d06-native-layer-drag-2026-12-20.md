# D-06 — Native layer drag and drop regression

Date: 2026-12-20
Scope: bounded EDT-010/EDT-011 layer reordering slice within 77.44.7.D.
Acceptance: partial evidence only; 77.44.7.D and D-06 remain OPEN / NOT CERTIFIED.

## Defect and correction

The layer tree lives inside the shared Editor workspace. The workspace dock's bubbled `dragstart` handler treated a layer row as an invalid dock drag source and called `preventDefault()`, cancelling native HTML5 layer dragging before the layer row handlers could complete the drop. `public/editor-v2/ui/shell.js` now lets `#layersTree` own its native drag lifecycle while retaining the existing dock behavior for dock and canvas sources. The entry page cache token was advanced for the changed shell module.

## Regression coverage

`tests/browser/editor-layer-duplicate.test.js` exercises a real Chromium drag and asserts the native `dragstart`, `dragover`, and `drop` sequence; ordering, locked source rejection, Undo/Redo, Save without publication, reload persistence, explicit Publish, and public renderer order. This is isolated browser coverage, not full Editor acceptance.

## Local checks

The following completed successfully against the source containing this change:

- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/editor-layer-duplicate.test.js` — 3/3 passed.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-sanci-fixed-shell.test.js` — 1/1 passed.
- `node --test --test-concurrency=1 tests/editor-public-asset-cache-bust.test.js` — 19/19 passed.
- `npm run test:editor` — 737/737 passed.
- `npm run typecheck` — passed.
- `python3 scripts/plan_contract.py` — passed (396 source mappings; functional acceptance remains uncertified).
- `python3 scripts/check-canonical-plan.py` — passed.
- `python3 scripts/audit-active-plan-point.py` — passed; active point remains 77.44 / WEB-011 → 77.44.7.D, NOT_CERTIFIED.

## Release evidence

Pending exact-source commit, GitHub Actions, automatic Worker deployment, and production asset/health checks. No database or other production data writes are in scope. Record the released SHA and exact CI/Worker results here after verification.
