# EDT-043 — Rich Text inline paste, structured caret and Undo lifecycle

Date: 2026-12-08. Scope: the existing editable Rich Text Page Model, Inspector and canvas clipboard pipeline. This slice is based on branch source 65234923; it does not claim complete EDT-043/D-block acceptance or production deployment.

## Verified missing behavior

The previous same-block/LI/TD/TH paste directly inserted a DOM fragment at the native Range. Inside a styled or linked destination span, this inherited the destination's formatting and could create an anchor inside an existing anchor. The resulting editor DOM could therefore differ from the serialized and public model. Top-level list/table paste collapsed its caret at the structural wrapper's end, not at an editable item/cell. The DOM reader and clipboard CSS parser also discarded the alpha channel when a supported canonical hex color was represented as rgba(). The existing paste input was grouped with adjacent typing, rather than a separate history operation.

## Implemented

- Exact immutable canonical UTF-16 inline-run replacement: selected text only is replaced; untouched prefix/suffix retain existing safe links, marks and styles; inserted runs use their own formatting. Unsafe incoming links are reduced to inert text, and empty/invalid ranges are rejected before mutating the DOM.
- Same text paragraph/heading/quote/code block and same LI/TD/TH use the same splice path, leaving the outer block metadata, list and table geometry intact. Nested multi-block clipboard payloads remain flattened as text in a single item/cell according to the preexisting contract. Sanitize/render first, then replace the one inline container and restore a collapsed caret at the exact boundary after pasted runs, outside the anchor wrapper.
- A top-level pasted table/list places its caret inside the final physical cell/list item. Existing cross-structure, cross-cell, missing-selection and table-budget safety guards remain intact.
- Shared bounded CSS color decoding for both import and DOM round-trip preserves alpha, including transparent RGBA; validates only supported safe hexadecimal/RGB(A) forms.
- Integration in the existing canvas and Inspector input handlers uses the explicit `insertFromPaste` input type to create a discrete non-coalesced Rich Text command; ordinary typing retains its existing coalescing group. No separate domain or publication action is introduced.
- No new dependency, schema version, migrations, production writes, commit or deploy performed by this slice.

## Verification

- PASS: `node --experimental-vm-modules --test public/editor-v2/tests/inspector-richtext.test.js public/editor-v2/tests/core.test.js public/editor-v2/tests/richtext-tables.test.js` — 135/135. New pure tests cover exact selected-run boundaries, safe links, old/new marks and alpha, hostile URL fallback, empty/invalid range rejection, UTF-16 and line-break offsets, immutable inputs, a real Rich Text command plus Undo/Redo, and RGBA bounds.
- PASS: syntax checks on changed modules and browser suite; targeted `git diff --check`.
- BLOCKED before browser runtime: `node --test --test-name-pattern='Rich Text paste stays inside' tests/browser/editor-richtext-nested-paste.test.js`. Installed `/usr/bin/chromium` wrapper cannot execute missing `/usr/lib/chromium/chromium` (exit 127). The extended existing browser lifecycle fixture now verifies, at 390px and 1366px, typing and paste in the same JavaScript task, exactly one semantic paste event, one Undo preserving previous typing, Redo, split old/new safe anchors without nested markup or inherited styles, alpha preservation, heading and table-cell splicing, valid structured caret, canvas match and separate Save/reload/Publish/public rendering. Hosted Chromium gate required; no browser PASS asserted.

Production source/cache-token release checks and full Visual Editor acceptance are outside this isolated implementation slice.
