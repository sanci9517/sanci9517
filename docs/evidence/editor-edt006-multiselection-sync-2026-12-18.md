# EDT-006 Canvas, Layers and Inspector multi-selection sync — 2026-12-18

## Scope

Extended the existing real-Chromium selection breadcrumb flow. Its single-selection checks already covered Canvas, Layers, Inspector and keyboard/touch ancestor selection. The added multi-selection assertions prove that selecting the same two nodes on Canvas exposes both as `aria-selected` in Layers, marks only the primary node as the active row, and renders a two-node Inspector state. The test returns to a single selection before continuing its mobile and Save/Publish-boundary checks.

This closes one focused test gap for EDT-006/EDT-013. The acceptance register remains `NOT_RECERTIFIED`; this does not certify the full selection feature or D-06.

## Verification

- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-selection-breadcrumb.test.js` — **1/1 PASS**.
- `git diff --check` — **PASS**.
- Runtime code/assets and production data were unchanged. No deployment, migration, or data write was performed.
- Exact deployed Worker remains `6b9edd47-30e5-4dfa-97d3-69a32e609125` at 100%; `/api/health` returned HTTP 200.

## Limitations

This focused browser regression does not establish full EDT-006/013 semantics, two-tenant acceptance, the overall Visual Editor acceptance, or 77.44.7.D / D-06 closure. No new spending occurred.
