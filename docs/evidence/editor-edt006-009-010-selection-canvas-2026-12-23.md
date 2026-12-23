# EDT-006 / EDT-009 / EDT-010 — selection and canvas interaction slice (2026-12-23)

## Result

The selection and canvas interaction slice passed on the current Editor source. The targeted browser coverage includes layer hierarchy selection/keyboard/touch, retaining uncommitted Inspector and Canvas drafts during focus changes, authored resize constraints and the session-only aspect lock, plus grid, smart guides, snapping, keyboard pan, zoom/Fit selection retention, undo, Save and viewport-change cancellation.

## Verification

- \`CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-selection-breadcrumb.test.js tests/browser/editor-selection-draft-guard.test.js tests/browser/editor-canvas-alignment.test.js tests/browser/editor-canvas-resize-geometry.test.js\`: **12/12 PASS**.
- \`CHROMIUM_PATH=/usr/bin/chromium node --test --test-name-pattern='keyboard Pan scrolls only' tests/browser/editor-action-help.test.js\`: **2/2 PASS** at 390px and 1366px; arrow and Shift+arrow pan only the focused canvas, select mode removes the pan shortcut, and no document write occurs.
- The selection draft guard covered desktop and 390px mobile flows, including Inspector-to-layer/canvas, canvas drag/inline edit and mobile long-press.
- The command ran against branch HEAD \`1a9c0e4e294b0b3194d56cd538c0d2a0781daa93\`. No source file, Page Model data, production Worker, D1 or R2 resource changed. The runtime stays on its already verified deployment.

## Acceptance boundary

EDT-006, EDT-007, EDT-009 and EDT-010 are recorded as **PARTIAL**. The browser slice does not establish all canvas/layer/Inspector states, complete geometry and pointer/keyboard matrices, every viewport, the full public lifecycle or physical-device behavior. EDT-008 remains unreviewed by this slice. The overall 77.44.7.D, D-06 and Visual Editor acceptance stays OPEN / NOT CERTIFIED. Owner-controlled combined manual/device acceptance remains deferred until requested.
