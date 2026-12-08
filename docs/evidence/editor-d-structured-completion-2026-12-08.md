# 77.44.7.D / D-03 — Authoring table cell and structure editing (2026-12-08)

**Status: implementation slice; local unit PASS; browser acceptance blocked in the local environment, full D-03/D/Editor remains OPEN.**

## Verified gap and implementation

- Before this slice only the legacy structured-table Inspector exposed row controls; a newly authored table only exposed a quoted-TSV field. The latter remains available for Excel imports and bulk edits, but the new visual Inspector can select a row and column, edit that exact cell, insert, duplicate, move, or delete arbitrary rows/columns, and visibly report the current bounded dimensions. Where the first row is configured as a heading it cannot be accidentally removed or moved, and no table may remove its final row/column.
- Both views write the same scoped `content.properties.set` command, use the canonical authored table validator (100 rows, 16 columns, 2,000 cell characters, 120,000 serialized characters), and synchronize without rebuilding the active cell input or silently deleting unfinished paste/IME data. Locked nodes disable the new controls. Structural edits have independent history entries; no persistence or publication is automatic.
- Fixed a lossless TSV edge: a final empty record in a one-column authored table is quoted, distinguishing an intentional blank cell/row from a spreadsheet's terminal record delimiter. Existing Excel CR/LF imports stay compatible.
- Native controls are semantically grouped, with a bounded cell editor instead of up to 1,600 mounted text inputs, plus responsive 44px tool targets. No schema migration, third-party dependency, public renderer replacement, or D1/R2 operation is involved. Authored content continues through the existing renderer and each site's existing editor persistence/authorization.

## Local focused verification

- `node --test public/editor-v2/tests/element-content.test.js` — **PASS, 49/49**, including two added tests for explicit empty one-cell row serialization and lossless visual operations with invalid indexes, protected header, final row/column, maximum dimensions, persisted size budget, public markup, and command Undo/Redo.
- `node --check public/editor-v2/ui/element-content-controls.js`, `node --check public/editor-v2/core/table-tsv.js`, `git diff --check` on the changed files — **PASS**.
- Added real Editor/public mobile Chromium regression `authored table offers bounded visual cell and structure editing without losing TSV or published rows`: visual cell and structure edits, synchronization, Undo/Redo, invalid TSV recovery, bounds, Save/reload, unchanged old public snapshot until separate Publish, and public mobile rows. Attempted `node --test --test-name-pattern='authored table offers bounded visual' tests/browser/editor-structured-content.test.js`; **BLOCKED before browser start**: `/usr/bin/chromium` launcher cannot find `/usr/lib/chromium/chromium` (exit 127). No browser PASS is claimed.
- Existing authored model-field test expects `.content-schema-field` to map every declared property exactly once: the alternative cell view intentionally does not advertise a duplicate schema-field key; canonical bulk rows field still uses `props.rows[][]`. Existing legacy content controls remain unchanged.

This completes a bounded implementation, not the complete D-03/D/Visual Editor. Hosted Editor Core result, production deployment and hash verification, and consolidated manual acceptance are separate release/acceptance gates. Save ≠ Publish; no new cost.
