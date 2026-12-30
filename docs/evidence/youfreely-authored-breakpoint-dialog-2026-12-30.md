# Authored breakpoint review dialog — local browser regression (2026-12-30)

Active plan remains `77.44 / WEB-011 → 77.44.7.D`, OPEN / NOT CERTIFIED. This test-only slice follows the already integrated authored breakpoint foundation at `0a7723dd4f1289ebf919c74ba654a33d4c574019`.

## Evidence

- Added a Chromium test that mounts the actual authored breakpoint dialog and uses the real page review and one-use apply commands against isolated synthetic pages.
- Removing a scope with a saved responsive value leaves Apply disabled until the owner selects a destination. Changing that mapping invalidates the old review; a fresh review enables exactly one undoable draft change.
- The test verifies that review alone leaves the document unchanged, applying leaves the prior saved revision unchanged, and the separate public snapshot remains untouched. It also opens a second tenant state while the dialog is open, verifies that `sync()` closes the stale review, and confirms that no old review applies to the new tenant. It does not call a Save or Publish API.
- `node --test tests/browser/authored-breakpoint-dialog.test.mjs`: 1/1 PASS, including stale-tenant closure and no-mutation assertions.
- `npm run test:editor:authored-breakpoints`: 36 core tests PASS; server/projection/security/token group 9 PASS, 1 isolated freeze-only case SKIP by design; browser renderer + dialog 3 PASS.
- `git diff --check`: PASS. TypeScript check was run in the same local verification command; no diagnostics were emitted.
- Exact parent SHA `0a7723dd4f1289ebf919c74ba654a33d4c574019` GitHub workflows (Canonical Plan, F0, Editor Core, Twitch Integration): all 4 completed SUCCESS. The added test is wired into the Editor Core authored-breakpoints package command; its own exact-SHA CI still must complete after integration.
- The first exact-SHA Plan run caught the maintained summary at 64,762 bytes against its 64,000-byte ceiling. Redundant detail was shortened while retaining the evidence links and exact active cursor; the local plan-contract suite now passes 22/22 at 63,995 bytes. The cap itself was not changed.
- Cloudflare deployment readback: deployment `23fee1e1-5de1-4eb8-8fc3-845dd8e97140`, Worker version `ef582053-902d-4b3e-bfd0-58f80ae63d36`, 100%. Public health check returned HTTP 200. No Worker change/deploy, D1 query/write/migration, R2 access, live page save, or publication was performed for this slice.

## Limits and next gate

This is isolated UI/command regression evidence, not a full authenticated Editor acceptance or two-Creator tenant test. It does not prove visual quality at the new widths, live Save/reload, Publish/rollback, or Aszi's browser access. Those remain separate manual/acceptance work. Global Visual Editor and D-06 status remain OPEN / NOT CERTIFIED.

## Follow-up — stale account/page scope closure (runtime)

- The dialog now binds its local review to the verified account scope, site, active page, document/page revisions, and expected lifecycle token. A change to any of those closes the open dialog; both review and Apply re-check the same context. The app supplies the already loaded owner scope and active account preference owner. This uses the native dialog and existing Editor state; no dependency or database change was added.
- The Chromium regression now covers a tenant-state replacement, a page switch within the same Editor state object after a review is approved, and an account-scope change while that same object remains. In each stale-context case the dialog closes and the previously approved action cannot mutate the new page/scope. Save and Publish remain untouched.
- Focused browser test: 1/1 PASS. Authored-breakpoint suite: 36/36 core; 9 PASS + 1 intentional freeze-only SKIP; 2/2 browser. TypeScript check PASS. Public-asset cache-contract test: 33/33 PASS. Plan-contract is rerun after updating the exact app.js source fingerprint and concise plan entry.
- Runtime files changed: public/editor-v2/ui/authored-breakpoints.js and public/editor-v2/app.js; the dialog module cache key is bumped. Exact-SHA `72a79c4d92fd04a325b6dbd8ed95ff6cdce0977d` checks (Canonical Creator Platform Plan, Canonical Plan Active Point Audit, F0 baseline, Production Worker source smoke, Editor Core, Twitch Integration) all PASS. Cloudflare deployment `cfd644f1-7103-49b5-a6fb-a0404e574de7` / Worker version `98040dc0-9a3a-4992-9fd6-73acc335a63b` is at 100%. Production health returned HTTP 200. Live `app.js` SHA-256 `e69e9bcc5edfc60809664e94fe0c633db39f2e5d6f212551c500d4182b71a70c` and live `ui/authored-breakpoints.js` SHA-256 `a45be155e72f69601f76c5816f5122a1161660b81ecf1f6061f4bdd8a8600307` match the local source byte-for-byte.
- Release preflight on 2026-12-30 04:05 UTC: Cloudflare D1 REST query contained SELECT-only statements; result 133 tables / 95 migrations and `rows_written=0` (776 rows read). D1 insights for the current UTC day through 04:05 showed 67,818 rows read and 408 rows written, within the documented Workers Free daily 5 million / 100,000 quotas. The configured database was 29,044,736 bytes. `npx wrangler deploy --dry-run` passed and read 735 local public assets; it did not deploy or apply migrations. Current Worker deployment `3b9504fb-2ae6-4eae-bfc2-86ed4843ba51` / version `4a556ef4-9540-4f4f-84fa-23f3e0304c6d` is at 100%; `/api/health` returned HTTP 200. No production D1 write or migration occurred.
- No production D1 write/migration, R2 operation, live Save, Publish, or manual acceptance was performed. The prior exact-SHA CI for parent `0b7c4b4f1134ba34d669269f3397826209e30c59` does not cover this runtime follow-up.

## Test-only follow-up — stale Apply without sync notification

- Added negative browser regressions proving the Apply handler itself rejects an already-approved review after the active page changes without calling `sync()`, and after the same page's revision changes while the Editor state and page ID stay the same. Neither stale action invokes the apply callback or mutates the new page/revision. The existing positive draft-only remap and separate Save/Publish assertions remain.
- Focused Chromium: 1/1 PASS. Full authored-breakpoint package: core 36/36 PASS; projection/security/token 9 PASS + 1 intentional freeze-only SKIP; browser 2/2 PASS. TypeScript, public asset-cache contract 33/33, plan contract 22/22 and diff check PASS.
- This follow-up changes only the browser test plus plan/evidence text. It does not change runtime assets, Worker, D1 or R2; no new deployment is expected. Exact-SHA CI for this new test-only commit is pending.
