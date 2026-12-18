# EDT-008 pointer cancellation regression evidence — 2026-12-18

Scope: one deterministic browser check for the documented EDT-008 interruption contract. This does not certify the complete drag feature or substitute for native mouse/touch acceptance.

## Verified behavior

`tests/browser/editor-canvas-alignment.test.js` dispatches a mouse `pointerdown` and `pointermove` on the selected, movable node, confirms that the preview geometry is transient, then dispatches `pointercancel`. It verifies that the canvas re-renders the canonical Page Model position and size, with no save command. The existing test also checks viewport-switch cancellation, locked-node denial, breakpoint selection, explicit Save, reload, and Save/Publish separation.

## Result

- Command: `node --test tests/browser/editor-canvas-alignment.test.js`
- Result: PASS, 1 test, 0 failures (2026-12-18).
- Change: a pointercancel assertion added to the existing EDT-010 canvas browser test. No runtime source or public assets changed.
- Native zoom drag: a separate 50% zoom matrix attempt did not commit position even though the browser emitted `pointerdown`; that experimental test edit was reverted. Native mouse movement at 50% remains OPEN / UNVERIFIED and must not be inferred from this synthetic cancellation check.
- Manual touch/keyboard and full save/reload breakpoint matrix remain open per the canonical EDT-008 acceptance contract.

Base revision: `e1f52d536ce47e9a4f136d0c08714aefc3f1f288`.
