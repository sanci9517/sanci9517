# EDT-014 lock and visibility acceptance evidence — 2026-12-19

## Scope and result

This is a scoped automated result on `v2/foundation`, not complete EDT-014, D-06, or Visual Editor acceptance.

- `public/editor-v2/tests/element-insertion.test.js` — **PASS, 10/10**: insertion and hierarchy commands preserve locked parent/ancestor boundaries; invalid mutations preserve state and history.
- `public/editor-v2/tests/layer-drop.test.js` — **PASS, 13/13**: invalid drop targets, locks, cycles, malformed hierarchy references, depth limits, and atomic command rejection.
- `tests/browser/editor-layer-duplicate.test.js` — **PASS, 2/2**: subtree duplication and lock controls remain draft-only, undoable, and keyboard-accessible.
- `tests/browser/editor-structural-parity.test.js` — **PASS, 1/1**: actual Canvas and public renderer preserve authored structural semantics through responsive state, Undo/Redo, Save and separate Publish.

The broad `tests/browser/editor-inspector-partial-types.test.js` matrix was started with the surrounding EDT-014 checks. It was manually interrupted after 24 minutes without a test result. No assertion failure was observed; the runner reported the case as cancelled with a pending Promise. **This test is unverified and is not counted as a pass.** It remains a follow-up to investigate or run in the hosted test environment.

No runtime source, production data, or provider state changed. No deployment was made.

**OPEN / NOT CERTIFIED:** complete EDT-014 and full D-06 / `77.44.7.D`; the full Editor scope and consolidated manual/physical-device acceptance remain open. Manual acceptance remains deferred until the complete Visual Editor scope is implemented, per `AGENTS.md`.
