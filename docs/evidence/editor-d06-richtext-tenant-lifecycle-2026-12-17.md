# D-06: Rich Text save and public rendering in the second Creator tenant

## Result

The Bravo Creator opened a Rich Text node from the authenticated `/creator/bravo/editor` route, selected text in the Inspector, and applied bold formatting. The canvas reflected the same Page Model edit. Save persisted the structured mark to Bravo's D1 draft while the published snapshot remained empty. The mark survived a full Editor reload. Only the separate Publish populated the published snapshot; the mobile-width public Bravo page then rendered the selected text as `<strong>`.

The same second-tenant workflow also verifies the Rich Text Inspector's accessible multiline textbox and arrow-key navigation between labeled formatting tabs. It pastes hostile HTML containing a script, an event-handler image, and a `javascript:` link; the unsafe nodes and URL are absent from the Editor, saved draft after reload, and published page, while safe bold text remains structured and visible. The test uses the existing Editor and public renderer with isolated Worker/D1/R2 and Chromium; no new dependency or runtime change was introduced.

## Checks

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, 171605 ms; two Creators, local Worker + D1/R2 + Chromium; Bravo Inspector formatting, tenant-scoped draft persistence, reload, Save/Publish distinction, public Rich Text rendering, plus existing tenant isolation and lifecycle checks.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-richtext-save-publish.test.js` — **2/2 PASS**, including Inspector draft preservation, reload, explicit Publish, and malformed saved Rich Text handling.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-richtext-table-operations.test.js` — **1/1 PASS** at mobile and desktop widths; bounded insert, native spans, merge/split, history, and publication.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-richtext-nested-paste.test.js` — **1/1 PASS**, safe paste boundaries and published parity.
- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/web013-public-richtext.test.js` — **1/1 PASS**, safe links in the actual public shell.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test public/editor-v2/tests/richtext-tables.test.js` — **25/25 PASS**; `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js` — **100/100 PASS**.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**; `python3 scripts/build-feature-traceability.py --check` — **396 mappings PASS**.
- Follow-up: `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, 184187 ms; tenant Rich Text accessibility, keyboard tabs, hostile paste sanitization, Save/reload/Publish and public no-executable-content assertions.
- Development measurements: **507 seconds** for the initial tenant Rich Text block (`docs/evidence/dev-metrics/runs/2026-12-17/20261217094205-842323d0.json`) and **426 seconds** for the accessibility/security follow-up (`docs/evidence/dev-metrics/runs/2026-12-17/20261217105046-6f09b3c9.json`).

## Acceptance boundary

This is partial automated evidence for EDT-043 in a second Creator tenant. Existing scoped tests cover broader table and paste behavior, but the complete Rich Text security, accessibility, migration and hand/device matrix has not been accepted. EDT-043, D-06, 77.44.7.D, and the Visual Editor remain OPEN / NOT CERTIFIED. No runtime source, production data, or deployed Worker was changed.
