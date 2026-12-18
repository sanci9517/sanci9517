# D-06 Media Picker late upload selection fence — 2026-12-18

## Gap and scope

The December 17 Media Picker upload slice already guarded `onSelect` with a local selection revision: if the Inspector field changes while an upload is in flight, a successful late response should leave the uploaded asset in the tenant Media Library without replacing the new selection. The implementation existed, but its browser regression was missing.

This test-only follow-up adds the race to the existing Media Picker upload test at both 390 px and 1366 px. It starts an upload, changes the picker selection through the same external synchronization API used by the Editor, and then resolves the upload with a valid persisted-asset response. It checks the new asset remains selected, the stale upload does not call the Page Model selection callback, and the request stays on the tenant-scoped Media route. The user must explicitly choose the newly uploaded file from the Media Library to use it in the changed field.

## Verification

- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 --test-name-pattern='reports upload progress' tests/browser/editor-media-picker-pagination.test.js` — **1/1 PASS**, both mobile and desktop cases.
- `git diff --check` — **PASS**.

No runtime source, database schema/data, R2 object, or Worker deployment changed. No feature or acceptance status was advanced. `77.44.7.D`, D-06, D-01–D-07, the full D block, and Visual Editor remain **OPEN / NOT CERTIFIED**.
