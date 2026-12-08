# EDT-043 — native Rich Text table size and explicit rectangular range merge

Date: 2026-12-08. Development baseline: `v2/foundation` at `7d9780e`. Scope: one bounded Rich Text authoring increment; no deployment, production content edits, dependencies, or Page Model schema migration.

## Implemented

- Configure a new native table with 1–100 rows, 1–24 columns and an optional first header row (backward-compatible defaults: 2 × 2, header row). Integer and logical-slot-budget checks apply in both availability and the immutable transaction. The 5,000-slot limit includes all tables, including covered span slots. Invalid prospective sizes prevent insertion but do not change document content or block saving unrelated changes.
- An explicit two-corner range selector works without a drag gesture: set a starting physical cell, move the caret to the opposite physical cell, and merge the complete logical rectangle. The inspector previews the chosen origin and valid selected cells, and announces the rectangle's dimensions and origin-cell count. Cancellation does not create history. The selection is scoped to the current editor state/page/site/owner/node and exact unchanged Rich Text content; it is discarded on changed model/scope.
- Merge includes all complete existing spans within the rectangle, refuses partial spans, cross-table/stale/identical targets, mixed header/data roles and nonidentical cell alignment. Content in nonempty cells is kept in physical row-major order with unmarked newline separators. The merge retains marks, links, run styles and cell semantics; unrelated cells/blocks remain unchanged. The resulting grid is validated before command execution. Existing split, adjacent merge and row/column tools continue to work.
- Both insertion and merge are one native `richtext.content.set` Page Model command apiece; Undo/Redo restores the exact content and geometry. No browser-only content mutation, raw HTML storage, publishing side effect, or alternative persistence path. Selection-preview data attributes are transient and confined to the inspector; no public renderer changes were needed for the pre-existing validated spans/roles.
- Reuses the existing native Rich Text table logical-slot map (already documented as inspired by the ProseMirror Tables MIT TableMap pattern), without importing external source or adding a package.

## Evidence

- `node --test public/editor-v2/tests/richtext-tables.test.js`: **17 passed, 0 failed** (five additional tests: configured insertion/default/maximum and source immutability; forged/invalid values and exact 5,000-slot boundary; reverse-corner merge across complete existing spans, marked/link/style preservation and split; adversarial partial/mixed/stale/cross-table operations; distinct Page Model history operations).
- `node --check public/editor-v2/app.js` and `node --check tests/browser/editor-richtext-table-operations.test.js`: passed.
- `git diff --check` for focused Rich Text modules and browser fixture: passed.
- Extended existing browser fixture `tests/browser/editor-richtext-table-operations.test.js` at 390px/1366px: invalid sizes rejected; custom 3×4 data table and canvas parity; cross-table range rejection/cancellation; stale range on typing; reverse corner keyboard selection; local-only visual preview; merged content, spans, Undo/Redo; Save/reload and separate Publish/public renderer parity. **Execution blocked before any UI assertions**: installed `/usr/bin/chromium` wrapper exits 127 because `/usr/lib/chromium/chromium` does not exist; both browser cache and /opt/codex/browsers are empty. No browser pass or production certification claimed.

## Boundaries

EDT-043 remains **OPEN / NOT_CERTIFIED** as a whole; this increment covers the specified native table authoring flows, not a full Rich Text capability audit. Rectangles cannot partially cover spans or silently reconcile conflicting header roles/alignments. It does not add nested tables, spreadsheet formulas/macros, a new nested-list schema, or cross-table merges. A real Chromium CI run is required for end-to-end/mobile/publication verification.
