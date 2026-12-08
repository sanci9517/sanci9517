# EDT-043 — Rich Text native table cell formatting and keyboard lifecycle

Date: 2026-12-08. Source base: 65349773. This is a bounded implementation slice of the existing structured Rich Text Page Model, not complete EDT-043/D-block/Editor acceptance.

## Verified missing behavior

The canonical Rich Text table cells already had validated `header` and optional `align` metadata and the native editor/public renderers honored them. The toolbar exposed only row/column/table and merge/split geometry operations; paragraph alignment was deliberately disabled in tables, so an author could not set these legitimate cell properties. It also lacked keyboard traversal between physical cells. Flattened whole-document text offsets do not uniquely identify empty cells or offset zero at the next cell's boundary.

## Implemented

- Explicit physical-cell role commands (header/data) and alignment commands (left, center, right, justify, default/reset). Header changes the native TH/TD semantics, alignment uses the existing canonical allowlist, and reset removes only the local override. All use the existing single Rich Text content command. Marks, links, spans, unaffected rows/cells and text remain intact. Missing/cross-cell/stale/locked targets expose no applicable write; repeated current metadata actions are disabled and produce no new transaction.
- The Inspector table controls reflect current pressed/disabled state and the active cell's role/alignment; the root integration uses existing toolbar focus and command lifecycle rather than creating a parallel state.
- Exact cell-local UTF-16 Range bookmarks restore collapsed and backward/noncollapsed selections at the same physical cell after metadata edits, including empty cells. Metadata-only Undo/Redo can reattach the local bookmark across a changed model object only if the entire canonical structure and inline data remain equal (ignoring cell header/alignment); changed geometry, text, block count or links invalidate it.
- Tab / Shift+Tab traverse each actual native cell once, including merged cells, on Inspector and desktop in-canvas editable Rich Text. The helper moves the caret without modifying the model and scrolls the next cell into view. At the first/last cell it returns false and leaves normal browser navigation unconsumed; no keyboard trap or implicit extra row.
- Existing native TH/TD and cell style serialization, public renderer, schema, table geometry budgets and separate Save/Publish contracts remain in place. No dependency, schema version, migration, production mutation, commit or release performed by this isolated slice.

## Verification

- PASS — `node --experimental-vm-modules --test public/editor-v2/tests/inspector-richtext.test.js public/editor-v2/tests/core.test.js public/editor-v2/tests/richtext-tables.test.js`: 138/138. The new unit tests verify cell roles/all alignments/default reset, immutable rich runs and spans, no-op/invalid-target/invalid-action rejection, individual command Undo/Redo, and conservative compatibility of cell-local history bookmarks.
- PASS — syntax checks on modified core/browser files and targeted `git diff --check`.
- BLOCKED before browser runtime — `node --test --test-name-pattern='Native Rich Text table controls' tests/browser/editor-richtext-table-operations.test.js`. Local `/usr/bin/chromium` wrapper cannot execute missing `/usr/lib/chromium/chromium` (exit 127). The extended existing browser fixture exercises 390px/1366px keyboard traversal through merged rows/cells, both edge exits, empty cells, disabled out-of-cell/cross-cell controls, role conversion both directions, keyboard-triggered alignment, reset, exact backward selection and metadata Undo/Redo, Editor/canvas matching, separate Save/reload/Publish/public TH/TD/span/style parity, and desktop Canvas keyboard traversal without new revision writes. Actual hosted Chromium confirmation is still required.

All previously open consolidated browser/security/accessibility/physical acceptance gates remain open.
