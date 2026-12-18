# D-06 page capacity guidance

## Finding

The Creator page limit is 10 rows per site. The server count includes archived rows, so archiving an old page does not make room for another one. A read-only production D1 check found Tina's site at 10/10 page rows when the reported new-page attempt was reviewed. No page row was changed or removed.

## Change

- Creator's regular page creation and Visual Editor draft creation return `PAGE_LIMIT_REACHED` when the atomic 10-row fence blocks an insert.
- The Visual Editor page-start dialog counts active and archived rows, displays the capacity, and disables its create action at 10/10.
- The server remains authoritative; it rechecks the count in the insert fence. The limit is unchanged.

## Verification

- `npm run typecheck` — PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js` — PASS, 19 tests.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='Creator-scoped Editor reports the page cap' tests/web013-tenant-pages-editor.test.js` — PASS, including archived-row accounting and no page/audit writes.
- `node --test tests/browser/editor-template-start.test.js` — PASS, including 9 active plus 1 archived row, visible 10/10 guidance, and disabled create action.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — INCOMPLETE: two attempts reached the test's 240-second timeout, including a retry after removing the added cap scenario. Neither attempt is counted as a pass.
- `Canonical Creator Platform Plan` run `50226737528` and `Canonical Plan Active Point Audit` run `50226737542` — PASS on source-traceability commit `f18df01479d00e72da5fb3c3695f0fa27bbebd6a`. The earlier plan run failed on the stale `app.js` fingerprint; the reproducible fingerprint was refreshed and the follow-up passed.
- `Twitch Integration Check` run `50226737565` and `F0 baseline checks` run `50226737495` — PASS on `f18df01479d00e72da5fb3c3695f0fa27bbebd6a`.
- `Editor Core Test` runs `50226597166` (runtime commit `116c0fa48bad64cad71a0316f1969a61ac0404a7`) and `50226737635` (traceability commit `f18df01479d00e72da5fb3c3695f0fa27bbebd6a`) — PASS; the main Editor job and all 12 layout shards passed on the follow-up run.

## Current operational state

Tina's site remains at the 10-page limit (10 active, 0 archived). Creating another page requires deleting an unneeded page; archived pages continue to count. Production D1 SELECT metadata reported `rowsWritten=0`. The runtime change is deployed in Worker version `7422e794-e0fe-4644-be74-8201face9fb3` at 100%; `/api/health` returned 200 and exact-source smoke run `50226597129` passed for runtime commit `116c0fa48bad64cad71a0316f1969a61ac0404a7`. The source-traceability-only follow-up commit is `f18df01479d00e72da5fb3c3695f0fa27bbebd6a`.
