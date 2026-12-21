# D-06 — Editor layer clipboard purge on account identity change

**Status:** IMPLEMENTED LOCALLY / OPEN / NOT CERTIFIED. This is a focused tenant-privacy correction; it does not close D-06, 77.44.7.D, or the Visual Editor acceptance.

## Change

The Editor's in-memory layer clipboard contains a private snapshot of authored page content. On an account identity change, the Editor now clears that snapshot and refreshes the paste controls immediately. This prevents content copied under one account from becoming available again if the session later returns to the original account. The operation is local to the browser and does not write a page, save, or publish.

The regression checks that a copied layer is pasteable in its original account, becomes unavailable after a second account is detected, and does not reappear after switching the mock session back. It runs at 390, 768, and 1366 CSS pixels and also retains the pre-existing stale media-navigation/no-write assertions.

## Verification

- `node --test tests/browser/editor-media-picker-pagination.test.js` — 7/7 PASS.
- `node --test public/editor-v2/tests/clipboard-selection.test.js` — 4/4 PASS.
- `npm run typecheck` — PASS.
- `node --check public/editor-v2/app.js` and the browser test — PASS.
- `python3 scripts/plan_contract.py` — PASS; 13 master files, 396 feature IDs, cursor remains `77.44 / WEB-011` → `77.44.7.D`, functional acceptance NOT CERTIFIED.
- `python3 scripts/audit-active-plan-point.py` and `python3 scripts/build-feature-traceability.py --check` — PASS.
- `git diff --check` — PASS.
- `npx wrangler deploy --dry-run --outdir work/clipboard-scope-dry-run` — PASS; package only, no deployment.

The first browser attempt exposed a test-trigger issue: Ctrl+C was sent while the mobile Inspector's media picker retained focus. The regression was corrected to use the visible “Elemek másolása” action, then the complete browser file passed.

## Release and remaining gates

No production D1 or R2 operation occurred. No Worker was deployed. The Cloudflare account GET remained available, but the read-only billing/usage endpoint twice required renewed authentication and did not return a free-quota result. In keeping with the no-new-cost requirement, the candidate was not pushed to the production branch, and exact-SHA hosted CI was not started. This evidence therefore records local implementation and test results only. Production rollout, exact-SHA CI, and the full two-tenant Editor acceptance remain open.
