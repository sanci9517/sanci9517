# D-06 INS-18 typed Inspector boundary validation — local evidence

**Scope:** the typed Inspector field-value boundary slice in `INS-18`. This is a local-only test/evidence candidate based on deployed `v2/foundation` `8ae5b4eb3cd1b2e32932d5aa40cb2e94ce1bb1a5`. It does not change application code, the canonical row status, saved content, or published content.

## Verified behavior

- Every registered numeric Inspector property accepts its declared minimum and maximum, rejects values immediately beyond both bounds, and rejects an empty required value. An unknown property fails closed with a readable error.
- After a valid desktop opacity value (`0.75`) is present, attempting an out-of-range value (`2`) through the real Page Model command throws and leaves the prior node/document unchanged.
- The real Chromium Inspector test exercises invalid number, dimension, color, select, and URL values at 390px and desktop widths. Rejected edits do not call the change callback; the inline status is linked with `aria-describedby` and `aria-invalid=true`. Correcting scale from `4.1` to its valid maximum `4` clears the error and commits only `4`.

## Checks

- `node --test public/editor-v2/tests/capability-contract.test.js public/editor-v2/tests/visual-effects.test.js public/editor-v2/tests/inspector-richtext.test.js` — 56/56 pass, including the new INS-18 boundary/preservation regression.
- `node --test tests/browser/editor-inspector-richtext-controls.test.js` — 2/2 pass in Chromium at mobile and desktop widths, using the existing lock-compatible Playwright 1.64.1 already present in the workspace.
- `git diff --check` — pass.
- The deployed Worker's `/api/health` returned HTTP 200 during this check. Exact `8ae5b4e` CI is now 6/6 green: Plan `52991087547`, Active Point Audit `52991087534`, F0 `52991087406`, Editor Core `52991087306`, production source smoke `52991091189`, and Twitch integration `52991087413`.

## Remaining acceptance boundary

This verifies the typed value and validation-feedback slice only. The aggregate `INS-18` row remains **PARTIAL** until its remaining field/fallback evidence and the original owner criteria are reviewed. Overall D-06 remains **OPEN / NOT_CERTIFIED**; this local candidate has not been pushed or deployed.
