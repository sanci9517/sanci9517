# D-06 group and ungroup lifecycle regression

Date: 2026-12-20
Scope: `77.44.7.D` / WEB-011, normative Creator Master section 38.4.
Branch: `v2/foundation`.

This block adds a browser regression for grouping and ungrouping two same-parent layers at 390 px and 1366 px. It exercises the Layers panel actions, local Undo/Redo, draft Save, reload, and explicit Publish against the public page renderer.

Verified behavior:

- Grouping is initially local and does not write to the server.
- Save writes the group and preserves child order in the draft; reload restores that group.
- The public page remains ungrouped after Save and changes only after Publish.
- Ungrouping is a single undoable draft operation. Undo restores the group; Redo restores the ungrouped state.
- Saving the ungrouped state and reloading preserves it without changing the public page; explicit Publish then updates the public structure.
- No browser page errors were observed in either viewport.

Checks:

- `node --test tests/browser/editor-layer-duplicate.test.js` — 5/5 passed, including the new lifecycle at both viewport sizes.
- `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js` — 100/100 passed.
- `python3 tests/plan-contract.test.py` — 22/22 passed.
- `python3 scripts/build-feature-traceability.py --check` — 396 mappings passed; acceptance remains uncertified.
- `git diff --check` — passed.

This is test and evidence work only. No Worker or D1 changes were made, so no production rollout was run. D-06 remains open; this result does not replace full Editor, tenant-isolation, or deferred manual acceptance.
