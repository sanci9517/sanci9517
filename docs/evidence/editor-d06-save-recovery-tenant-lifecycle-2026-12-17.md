# D-06: explicit save recovery in a second Creator tenant

## Result

The Bravo Creator's authenticated Editor route was given a single controlled 503 response for its next document save. The failed request did not change Bravo's D1 draft. The Editor displayed the uncertain-save recovery panel, retained the local caption in the downloadable draft export, and sent no automatic second write. After the Creator explicitly selected “Ellenőrzés és mentés újrapróbálása”, the application checked the real Worker snapshot and successfully saved through the local Worker/D1 path. The recovery panel closed, and subsequent Save and Publish checks continued independently.

## Checks

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, 163298 ms; two Creator accounts, local Worker + D1/R2 + Chromium; Bravo tenant route, a route-intercepted one-shot 503, unchanged D1 draft, local JSON export, zero automatic retry, explicit checked retry and later draft/publish lifecycle.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-save-recovery.test.js` — **2/2 PASS**, including offline, timeout, ambiguous commit, stale lifecycle, explicit recovery, local export and two-tab conflict behavior.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/persistence-recovery.test.js` — **4/4 PASS**.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**; `python3 scripts/build-feature-traceability.py --check` — **396 mappings PASS**.
- Development measurement: **393 seconds**, partial test block; record `docs/evidence/dev-metrics/runs/2026-12-17/20261217090940-89b5fb12.json`.

## Acceptance boundary

This is partial automated evidence for EDT-042 on a second tenant. It exercises a transient 503 delivered by the isolated browser test route, not a production outage. Other failure categories and end-to-end hand/device acceptance remain open. EDT-042, D-06, 77.44.7.D, and the Visual Editor remain OPEN / NOT CERTIFIED. No runtime source, production data, or deployed Worker was changed.
