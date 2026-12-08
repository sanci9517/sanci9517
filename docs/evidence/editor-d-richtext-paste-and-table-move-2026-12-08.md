# EDT-043 — Explicit plain clipboard paste and native table row/column movement

Date: 2026-12-08. Source base: `2ff12b7`. Bounded Rich Text implementation slice; this is intentionally not a claim that EDT-043, the whole D block, or the full Editor has completed all acceptance stages.

## Verified gaps in the source base

The importer chose clipboard HTML whenever available (or detected TSV from text/plain), giving authors no way to deliberately paste only unformatted, literal text. The Inspector supported native tables, insert/delete, merge/split and cell metadata, but lacked movement of existing rows or columns. Both changes use the existing typed Page Model and command history, not arbitrary HTML or an alternative editor state.

## Implemented behavior

- `importRichTextClipboard({plainText:true,...})` reads only the clipboard's actual `text/plain`, normalizes CRLF, keeps literal tabs and text, and does not infer a table from TSV or parse any HTML. Existing size/block limits still apply. HTML-only clipboard content is rejected before deleting a selection; plain `<...>` text is escaped by the existing renderer.
- `createRichTextPasteMode` is one-shot and surface-local. A Ctrl/Cmd+Shift+V keydown does not cancel the OS-native paste, retains at most two seconds of shortcut intent, and clears on another nonmodifier key, blur or consumption. An explicit next-paste choice is consumed on success or failure independently of keyboard intent, allowing the Inspector pointer/touch control to work without requesting clipboard-read permissions. The ordinary safe HTML/TSV behavior resumes afterward.
- Four table actions swap the selected physical origin's logical row or column with its adjacent neighbor. The planner maps every covered logical slot, refuses a noncontiguous merged-cell interval, validates the resulting exact rectangular geometry, and preserves each cell's complete rich content/links/semantic header/alignment/spans. It does not duplicate or discard cells. Edge actions, merge conflicts and identical/fully-covered no-op mutations are unavailable. The command returns a relocated physical target and preserves its cell-local text selection.
- `remapRichTextTableMoveBookmark` looks for an exact, uniquely compatible adjacent permutation of the canonical table and checks that every other document block is identical. It maps the moved local range and direction back on Undo/Redo, never guesses if multiple distinct destinations match or if other content changed. A swap between duplicate texts with different semantic styles is not treated as metadata-only history.
- Existing schema and native TH/TD renderer contracts remain unchanged: table moves and paste are editor-stage content transactions with separate draft Save and Publish. No new dependency, schema version, migration, production mutation or release in this isolated slice.

## Verification

- PASS — `node --experimental-vm-modules --test public/editor-v2/tests/inspector-richtext.test.js public/editor-v2/tests/core.test.js public/editor-v2/tests/richtext-tables.test.js`: 142/142. New positive/negative checks cover literal clipboard text, no markup or TSV promotion, absent plain data, existing budgets, surface-local one-shot and shortcut timeout, both row/column directions with spans/header/style/link preservation, source immutability, no-op/edge/discontinuous merged span conflicts, relocated range target, exact and ambiguous bookmark recovery, and real command Undo/Redo.
- PASS — syntax checks on modified core/test modules and targeted `git diff --check`.
- BLOCKED before browser runtime — `node --test tests/browser/editor-richtext-nested-paste.test.js tests/browser/editor-richtext-table-operations.test.js`. The local `/usr/bin/chromium` wrapper cannot execute `/usr/lib/chromium/chromium` (missing executable, exit 127). Extended existing fixtures cover 390px/1366px Inspector pointer/touch plain choice and native keydown/paste handler paths, formatted and HTML-only negative cases, no accidental TSV import, one-step Undo/Redo, one-shot ordinary paste follow-up, draft Save and reload, a distinct Publish and matching public render, desktop Canvas plain shortcut without revision writes, and valid/invalid table movement with merge spans, exact backward range restoration across Undo/Redo, canvas and public output equality. Hosted Chromium verification remains required before empirical browser acceptance.

Remaining consolidated browser/accessibility/physical gates are not waived.
