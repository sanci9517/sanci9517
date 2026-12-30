# EDT-041 account-bound page creation: in-flight tenant switch (2026-12-30)

**Status: local regression and runtime release PASS; 5/6 exact-SHA workflows PASS with Twitch Integration still in progress. D-06 / 77.44.7.D remain OPEN / NOT CERTIFIED.** This is one scoped owner-fence correction, not overall Editor or two-Creator acceptance.

## Reproduction and correction

The page-create endpoint already rejects an `expectedOwnerUserId` that does not match the authenticated user, but the Editor's template-start POST omitted that field. An in-flight create could therefore lose the account binding that had been checked when the dialog opened. The browser fixture pauses the POST, switches the authenticated session from Alice to Bob, then releases it. Before the client correction, the regression failed because the expected owner was absent and the stale request was not rejected by the fixture.

The Editor now includes the owner captured from the verified session on the create POST. If the server responds `EDITOR_ACCOUNT_CHANGED`, the Editor immediately fences and hides the prior account workspace, closes open dialogs, and asks for reload instead of silently returning. The app bundle's `create-account-fence` cache token is incremented to `v2` so clients do not keep the older request behavior.

## Verification

- `tests/browser/editor-template-start.test.js`: **1/1 PASS**. The positive path sends the initiating owner and creates an unpublished draft without Save or Publish. The in-flight Alice→Bob switch receives the server's 409 owner denial; the page is not created or loaded, and the existing published snapshot stays byte-identical.
- `tests/f0-3-route-integration.test.js` account-binding test: **1/1 PASS**; a mismatched expected owner on page creation returns `EDITOR_ACCOUNT_CHANGED` and leaves the DB-backed fixture state unchanged.
- `npm run test:editor`: **872/872 PASS**. `npm run test:editor:publish-guard`: **81 PASS, 2 intentional fixture-only skips**. `npm run test:editor:templates`: **28 PASS, 1 intentional fixture-only skip**. `npm run typecheck`: PASS. `tests/editor-public-asset-cache-bust.test.js`: **33/33 PASS**.
- Preflight used only SELECT statements: 95 migration rows, 475 schema objects, verified domain count 1, zero active users missing membership, zero default-setting mismatches, zero snapshot tables, zero rows written, no foreign-key violations, and `quick_check=ok`. No D1 migration/write or R2 operation.
- `npm run test:web013:migration-gate`: PASS. `npx wrangler deploy --dry-run`: PASS, no upload. This runtime was deployed and verified below. No new paid service or known new charge.
- Exact CI for runtime commit `29346da46b068c0f028d1d476c07a54d894432b6`: Canonical Plan, Active Point Audit, F0, Editor Core, and Production Worker source smoke **PASS**; Twitch Integration run `52692130459` remains **IN_PROGRESS**, with no reported failure. Production deployment `70a3bc7d-a2e7-4114-8714-b80078f950e5` serves Worker version `0b7682d8-80bd-4912-9d41-b0a4f12c2d99` at 100%; `/api/health` is HTTP 200. Live Editor entry and app bytes match the exact local SHA-256s: `public/editor-v2/index.html` `5c2ffcd15f316277a5eee58d2fe4d3fecd6892ba70843ac4f7ac008f67e7ae18`; `public/editor-v2/app.js` `102ce4dd84f5e7de8c2e8124547a88dc5c2e36147c2555c1d772fe2034a8dfa3`.

The owner's full consolidated, live two-Creator and physical-device acceptance remains deferred; no manual result is inferred here.
