# EDT-007 Canvas viewport, zoom and Fit selection preservation — 2026-12-18

## Scope

Extended the existing real-Chromium Canvas alignment/geometry regression. With a selected page element, the test changes zoom and invokes Fit, then verifies that Canvas selection, the Layers `aria-selected` state and Inspector context remain synchronized. It also checks that the authored Page Model and Save/Publish request count do not change. The assertions run after pointer geometry work so viewport fitting cannot alter that test's drag coordinates.

This verifies a focused viewport-only invariant for EDT-007. The acceptance register remains `NOT_RECERTIFIED`; this does not certify the full viewport or Editor acceptance.

## Verification

- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-canvas-alignment.test.js` — **1/1 PASS**.
- `git diff --check` — **PASS**.
- Runtime code/assets and production data were unchanged. No deployment, migration, or data write was performed.
- The already deployed Worker remains `6b9edd47-30e5-4dfa-97d3-69a32e609125` at 100%; `/api/health` returned HTTP 200.

## Related sequential evidence

- [EDT-003/004/005 transaction recovery](editor-edt003-005-transaction-recovery-2026-12-18.md).
- [EDT-006 multi-selection synchronization](editor-edt006-multiselection-sync-2026-12-18.md).

## Limitations

This browser slice does not establish full EDT-007 semantics, tenant acceptance, the overall Visual Editor acceptance, or 77.44.7.D / D-06 closure. No new spending occurred.
