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
- `node --test tests/browser/creator-workspace.test.mjs` — INCOMPLETE: the full registration and isolation scenario reached its 240-second test timeout. It is not counted as a pass.

## Current operational state

Tina's site remains at the 10-page limit. Creating another page requires deleting an unneeded page; archived pages continue to count. No production mutation or deployment is recorded in this evidence file.
