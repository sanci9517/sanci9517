# EDT-008/009 canvas geometry browser evidence — 2026-12-19

## Scope and result

This is scoped automated acceptance for canvas movement and resizing, not full EDT-008/009 or D-06 certification. The combined local browser run passed **5/5 cases** across the existing movement/keyboard-resize 390 px and 1366 px tests plus the pointer/touch resize lifecycle case. The resize lifecycle case also opens the actual public page renderer at desktop and mobile viewport sizes and measures the rendered node's computed border box. It confirms the prior published geometry remains visible after draft Save and reload, then both public breakpoints update to the saved geometry only after explicit Publish.

- **EDT-008 movement:** mouse drag at 50% zoom, touch drag, pointer-cancel restoration, locked/root guards, inactive breakpoint isolation, Undo/Redo and draft Save/reload; Publish remains explicit.
- **EDT-009 resize:** authored min/max bounds, border-box geometry, pointer and keyboard sizing, aspect-ratio lock and Shift override, one-axis snapping, no-op history, viewport-switch cancellation, touch cancel/retry, breakpoint isolation, Save/reload and explicit Publish. The public projection and actual rendered desktop/mobile border boxes stay unchanged after Save and update only after Publish.

Earlier pointer-handle and production-release details remain in [EDT-008 evidence](editor-edt008-pointer-handle-50pct-2026-12-19.md). No runtime source changed in this follow-up.

## Checks and release boundary

- `node --test tests/browser/editor-canvas-keyboard-move.test.js tests/browser/editor-canvas-resize-geometry.test.js` — PASS, 5/5.
- `git diff --check` — PASS.
- The public renderer locates the published node through its production `data-node-id` contract; the test does not substitute Editor-only markup or styles.
- The prior runtime `9d9dc35571e2e668b1c072f5bd03529d35b95219` remains deployed as Worker version `23c0ac3c-dfdd-444b-a3d4-dfbcf041634e` at 100%. This test-only change did not trigger a deployment.
- No production data or provider state was changed.

**OPEN / NOT CERTIFIED:** full EDT-008/009 acceptance, native HTML5 drag-and-drop, full D-06, `77.44.7.D`, and the complete Visual Editor. Physical-device acceptance remains deferred until the complete Editor scope is ready for the consolidated acceptance pass.
