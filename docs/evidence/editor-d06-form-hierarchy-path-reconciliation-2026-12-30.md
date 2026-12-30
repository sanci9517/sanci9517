# EDT-039 — Form hierarchy and Creator public path reconciliation (2026-12-30)

**Result: prior gap already closed in the current production source; documentation/test evidence only.** This does not mark EDT-039, D-06, or the Visual Editor complete. The active point remains `77.44 / WEB-011 → 77.44.7.D`, OPEN / NOT CERTIFIED.

## Reconciled finding

The 2026-12-25 native-collapsed note called the bound-Form child insertion/public parity issue the next fix. That note is stale for the current branch: commit `64c9431f0a` already made service Forms non-containers, routed palette insertion to a sibling, added an explicit recovery action for historical children, and blocked publishing while unrecovered children remain. The current integration test also exercises this recovery and the registered Creator path-scoped Forms lifecycle. No new runtime fix was needed in this block.

## Current-source evidence

- `public/editor-v2/core/schema.js`: `canContain()` rejects registered service Forms; `public/editor-v2/core/element-insertion.js` resolves a selected service Form to its unlocked sibling container.
- `public/editor-v2/core/commands.js`: legacy-child recovery is an atomic undoable command; reparenting new children back into the service Form is rejected. `public/editor-v2/app.js` exposes the explicit Inspector recovery action and blocks publication until recovery.
- `src/routes/auth/creator-workspace.ts` resolves `/creator/{slug}/published-forms` and `/published-form-uploads` through a registered-site lookup and an exact `creatorFormScope` before calling the shared public handlers.
- `tests/browser/creator-native-interaction-states.test.mjs`: the actual two-Creator isolated Worker/Chromium scenario verifies sibling insertion, historical-child recovery, Save/reload/publish guard, registered-path reads, upload/discard/submission, and cross-site/default-host rejection. Exact current-HEAD Editor Core run `52716630921` succeeded; its `Creator interaction and motion regressions` job `163151830832` step 8 succeeded.
- Local current-HEAD checks: `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/forms-public-uploads.test.js` **21/21 PASS**; `node --test tests/browser/editor-form-field-palette.test.js` **3/3 PASS**; `node --test public/editor-v2/tests/element-insertion.test.js` **28/28 PASS**. These include positive and negative checks for publication scope, mutation races, upload ownership, sibling placement, and atomic recovery.
- The direct local invocation of `tests/browser/creator-native-interaction-states.test.mjs` stopped before the test body with Node `ERR_MODULE_NOT_FOUND` for the extensionless `src/core/managed-obs-test-receipt` import. No result from that local attempt is counted; the corresponding isolated Creator CI job above is the passing evidence.

## Release boundary

Current branch/HEAD is `v2/foundation` / `3b9e6014f0e7d4281aca24a4b50e5dbdc5e1a240`. Its applicable hosted CI is **5/5 PASS**: Editor Core `52716630921`, F0 `52716630877`, canonical plan `52716630870`, active point audit `52716631068`, and Twitch `52716630873`. Commit `3b9e601` is test/docs-only relative to its runtime parent; no new deployment was requested or performed.

Read-only production verification: `/api/health?release=3b9e601` returned HTTP 200. Cloudflare reports Worker deployment `dc53b480-2faf-47f2-914a-c8616606b643`, version `50a4162e-9f7b-475c-8dd6-263163ab4416`, at 100%. Cache-bypassed live SHA-256 matches the current committed runtime files for `app.js` (`2581409ab3b20da3979d8005a4eaf23c7f6c3a3b080a57bf7b60d9a32e13a19e`), `ui/property-controls.js` (`092bc3dbbc338fa013e31c31487ebd8b2bdc842cdea199ca503cccc40c3da85a`), and `workspace-color-mode.css` (`eab2120c21fc7d475f687dcea2fc308d5f2a273d47d667268836bf5870a022f2`). No production D1/R2 operation, account sign-in, user-data write, or new paid resource was used.

This reconciliation only removes the stale Form hierarchy/public-path candidate from the next-code-fix queue. It does not certify physical-device or owner manual acceptance, all Creator Form variants, or the remaining EDT-039 matrix.
