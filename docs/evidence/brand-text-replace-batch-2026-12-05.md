# Page-scoped literal text replacement — 77.44.7.D / EDT-017, EDT-038, EDT-043

Partial implementation evidence within the brand authoring batch; no assertion that the full Visual Editor or D-block has reached acceptance.

## Source and design

- Reviewed the existing canonical command engine (`element.content.set`, `richtext.content.set`, `executeBatch`), schema/normalization, structured Rich Text inline/list/table model, and the 180,000-byte Save/Publish cap in `src/routes/admin/editor.ts`.
- Reviewed the CodeMirror open-source search implementation ([source](https://github.com/codemirror/search/blob/main/src/search.ts), [MIT license](https://github.com/codemirror/search/blob/main/LICENSE)). Its separation of query, bounded match collection, and replacement was the reference design. Its state system is for a text document, not a Page Model tree, so this implementation uses project-native literal matching, Page Model traversal, and canonical commands instead. No external code is vendored; no package/dependency added. The repository's existing BSD-3-Clause GrapesJS Block Manager reference is unrelated to text mutation.
- New pure planner: `public/editor-v2/core/page-text-replace.js`. It accepts a canonical current page, a literal search value, replacement, case-sensitive setting, and optional selection roots. Preorder traversal produces deterministic node previews and counts. Selected descendants are included only once; selection or layer order is not mutated.
- Supported stable fields: heading/text/button/link display text, and individual Rich Text runs in paragraphs, headings, quotes, lists, and tables. No rewriting URLs in href/link metadata, IDs, node names, page titles/slugs, dynamic/provider/embed content, or other unsupported field types. Rich Text preserves marks, inline styles, links and table/list structure. A replacement spanning different runs is intentionally not matched. A previously noncanonical Rich Text object that would lose information through the normalizer is not edited.
- The planner exposes locked, invalid/admission, unchanged, and ready node statuses. Locked nodes and descendants of locked nodes remain intact. Bound data/provider content is not changed. All planned action output is validated against the existing canonical document validator. Search up to 256 and replacement up to 2,000 UTF-16 code units; up to 5,000 matches/1,000 actions; plain text capped at 20,000 characters, Rich Text at 120,000, projected standalone document capped at 180,000 UTF-8 bytes. The entire result is rejected if the standalone document limit is exceeded; no silently truncated text.
- Apply is intentionally separate, and must recompute from the live page immediately before calling `executeBatch` with `atomic:true`. A successful batch creates one history step, not an automatic Save or Publish. Actual persistent document size and server/ownership gates remain authoritative.

## Local verification

`node --test public/editor-v2/tests/page-text-replace.test.js` — **7/7 PASS**.

Verified literal regex-looking search and replacement metacharacters, Hungarian Unicode casefold/case-sensitive option, no-op counts, deterministic reading order, duplicate-root selection, missing selection rejection, blocked/locked/dynamic/oversized nodes, preservation of Rich Text inline links/styles and merged-table geometry, old unknown metadata protection, read-only preview, actual canonical atomic batch, one Undo/Redo, serialized model validation, input/match/UTF-8 size caps, malformed hierarchy, and an empty replacement.

Browser, UI integration, server persistence roundtrip, combined cache-bust verification and production release are the parent batch's responsibility and are not claimed here. No server API called, no D1/R2 changes, no paid dependency or service.
