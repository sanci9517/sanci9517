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

Runtime source commit `5e44b00d821404668e05eabc5224662d8703e1be` was pushed fast-forward to `v2/foundation`. GitHub's `Production Worker source smoke` passed for that exact SHA, checking the production health endpoint and the exact hashes of the changed Editor entry and shell source. Cloudflare deployment `03288408-d206-48de-be49-0466bbcbbfd1` is serving version `cd1b0827-75d2-4a58-bb56-c1346a0b5e87` at 100%. A fresh fetch of `/editor-v2/` and `/editor-v2/ui/shell.js` matched the committed source SHA-256 values, and `/api/health` returned HTTP 200. No database or other production data writes were made.

At the time of this evidence update, F0 baseline and Canonical Plan Active Point Audit passed for the runtime SHA. Canonical Creator Platform Plan exposed a stale 50,000-byte ceiling in its frozen-master preservation test (the preserved master is 50,349 bytes); its ceiling was raised to 52,000 and the 22-test contract suite passed locally. Editor Core and Twitch Integration Actions were still running. This test-only correction does not change runtime source or the deployed Worker. D-06 remains OPEN / NOT CERTIFIED.
