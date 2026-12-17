# D-06: personal Editor preferences in a second Creator tenant

## Result

On the authenticated Bravo Creator Editor route, the test saved a custom viewport preset through the visible “Saját képernyőminták” control. The preference was written to `editor_preferences` under Bravo's authenticated user ID, returned after reloading the Editor, and did not change the Bravo Page Model. Alpha could not read Bravo's preference; Alpha's own preference response contained no Bravo preset. A forged preference owner was rejected. This exercises the existing per-user preference route and UI through the local Worker/D1 and Chromium, without runtime code changes or additional dependencies.

## Checks

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, 192935 ms; two Creator accounts, local Worker + D1/R2 + Chromium; Bravo creates and reloads a personal viewport preset, Alpha read is denied, forged owner is rejected, and Page Model bytes remain unchanged.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-preferences-route.test.js` — **28/28 PASS**; per-user/site isolation, field-level CAS, validation/size bounds, malformed legacy recovery, role/session revocation and Page Model independence.
- `npm run test:editor:preferences` — **31/31 PASS** across the 28 preference route checks and 3 saved-template preference checks.
- Development measurement: **312 seconds**, partial test block; record `docs/evidence/dev-metrics/runs/2026-12-17/20261217110001-244a734b.json`.

## Acceptance boundary

This is partial automated evidence for EDT-044 in a second tenant. It does not complete the account deletion lifecycle or physical-device acceptance. EDT-044, D-06, 77.44.7.D, and the Visual Editor remain OPEN / NOT CERTIFIED. No runtime source, production data, or deployed Worker was changed.
