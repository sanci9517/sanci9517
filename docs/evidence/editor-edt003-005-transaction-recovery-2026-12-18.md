# EDT-003/004/005 staged transaction recovery regression — 2026-12-18

## Scope

Add one targeted regression to the existing canonical Editor command-history suite. During an explicit history transaction, it stages a valid command, corrupts the staged hierarchy, and attempts to commit. The assertion proves that a rejected commit leaves the transaction checkpoint available; explicit rollback restores the exact pre-transaction document, selection, persistence state, and redo branch. Redo then proves the pre-existing history remains usable.

This verifies the EDT-003 command pipeline and the EDT-004/005 transaction/history recovery contracts. The 396-ID acceptance register remains `NOT_RECERTIFIED` for these IDs; this focused test does not certify the full feature or the D-06 acceptance.

## Verification

- `node --experimental-vm-modules --test public/editor-v2/tests/command-history-regression.test.js` — **15/15 PASS**.
- `git diff --check` — **PASS**.
- Runtime sources/assets and production data were unchanged. No deployment or migration was performed.
- Production health GET — **HTTP 200**. Latest Worker deployment readback: version `6b9edd47-30e5-4dfa-97d3-69a32e609125`, 100% traffic (2026-12-18 09:42 UTC); it is the existing release, not this test-only change.
- `v2/foundation` and remote default HEAD were `f019beed5b5a8e98aa29be590b8840488ccdbba5` before this change. The active ruleset permits only this branch and has no bypass actors.

## Limitations

This test-only follow-up does not change runtime code, recertify EDT-003/004/005, prove two-tenant browser behavior, or close 77.44.7.D / D-06. No new spending or production data writes occurred.
