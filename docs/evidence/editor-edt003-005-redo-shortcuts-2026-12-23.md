# EDT-003–005 — Redo shortcut parity in the real Editor shell (2026-12-23)

## Scope

The Editor document listener already handled `Ctrl/⌘+Z` and `Ctrl/⌘+Shift+Z`, but did not handle the common Windows/Linux redo shortcut `Ctrl+Y`. The listener now maps unmodified `Ctrl/⌘+Y` to the same canonical `history.redo` command and ignores Alt-modified shortcuts. No history state or persistence rule changed.

The Chromium test drives real keyboard events through the Editor shell at 390px and 1366px. It checks `Ctrl+Z`, `Ctrl+Shift+Z`, `Ctrl+Y`, `⌘+Z`, `⌘+Y`, and the visible desktop Undo/Redo buttons against the Canvas position. The request log stays empty: history operations change only the local draft and do not Save or Publish. The same existing test also exercises responsive move/resize controls and confirms those remain local.

## Verification

- `tests/browser/editor-canvas-keyboard-move.test.js`: **4/4 PASS** (390px and 1366px, move and resize scenarios).
- `npm run test:editor`: **792/792 PASS**.
- `npm run typecheck`: **PASS**.
- Canonical plan contract, feature-source traceability, plan cursor audit, JavaScript syntax, and `git diff --check`: **PASS** after source fingerprints are refreshed.
- Wrangler 4.130.0 dry-run: **PASS**, 577 public assets; 3488.05 KiB upload estimate / 760.95 KiB gzip.
- Production D1 preflight used read-only SELECTs: latest ledger `0078_media_asset_caption.sql`; schema inventory 114 tables, 131 indexes, 143 triggers, 4 views; 0 rows written.

## Acceptance boundary

This closes one keyboard-parity slice only. EDT-003–005 stay **PARTIAL**; UI-write-handler coverage, all composite flows, durable Save/reload and separate Publish acceptance remain open. D-06, `77.44.7.D`, and the full Visual Editor remain **OPEN / NOT CERTIFIED**. Hosted exact-SHA CI and the production release are pending at this evidence revision. Owner-controlled combined two-Creator/device acceptance remains deferred.
