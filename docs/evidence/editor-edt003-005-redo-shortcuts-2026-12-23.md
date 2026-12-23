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
- Exact-SHA GitHub workflows all **PASS** for `15b4187c25830ca87277de74df2ce4a1f2db03fb`: Editor Core `51424474450` (#4600), F0 `51424474503` (#2873), Worker source smoke `51424474540` (#1076), Twitch `51424474465` (#3970), Canonical Plan `51424474487` (#1831), and active-point audit `51424474457` (#1374). The Editor Core consent-browser shard 2 first failed on an `allow`/`deny` race; the local suite passed 4/4 and only hosted job `158907250277` was rerun, then passed. All other Editor Core jobs passed on the first attempt.
- `npm run deploy:safe`: **PASS**, without applying D1 migrations. Worker `7d898d55-3f3c-4f6b-ad63-148e8da6a0e2` is at **100%**. `/api/health` returned 200, `/admin` redirected 302 to `/admin/login`, and login returned 200. Live `/editor-v2/app.js` SHA-256 `76c39b6b0444927c525d671903d0c90e9d9873bc0f316314bfd81d1cc618532b` matches the local asset.

## Acceptance boundary

This closes one keyboard-parity slice only. EDT-003–005 stay **PARTIAL**; UI-write-handler coverage, all composite flows, durable Save/reload and separate Publish acceptance remain open. D-06, `77.44.7.D`, and the full Visual Editor remain **OPEN / NOT CERTIFIED**. Exact-SHA CI and the production release are now PASS. Owner-controlled combined two-Creator/device acceptance remains deferred.
