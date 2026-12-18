# Editor 200 px overflow regression — 2026-12-18

## Finding

GitHub Editor Core run `50265083866` (commit `d1b0cb131a43bb6c6838fd626eae13286dba9c2d`), layout shard 4, failed the existing `tests/browser/editor-layout.test.js` check at 200 px. The open keyboard menu started at x=8 with a 200 px width, extending 8 px past the 200 px viewport. The mobile rule combined fixed 8 px left/right insets with `width: 100%`, overriding the intended inset-based available width.

## Fix and verification

At widths up to 360 px, the fixed menu now uses `width: auto`, has no inherited 220 px minimum, and uses border-box sizing. This lets the existing fixed insets determine the available width and keeps the menu on-screen.

- `EDITOR_LAYOUT_WIDTHS=200 node --test --test-name-pattern='Editor shell has no inaccessible or overlapping controls' tests/browser/editor-layout.test.js` — PASS (covers the 200 px layout at each effective zoom in the existing test).
- The run also checks horizontal overflow, menu placement, keyboard focus retention and Escape focus restoration.
- Updated source fingerprint and plan gates — PASS.
- The original `d1b0cb1` Editor Core run failed only this checked 200 px edge at shard 4. After the fix, exact-SHA Editor Core run **#4423** passed all 12 layout shards and the main job; the full required CI group passed on `e81a7c89d673565606b16205340c3420e2309c93`.
- The cache key now identifies the new stylesheet. Production `editor-refresh.css` and `index.html` responses both match their source SHA-256 values after deployment; Worker version `6b9edd47-30e5-4dfa-97d3-69a32e609125` is at 100%.

This corrects a narrow viewport regression and does not certify full Editor acceptance or D-06.
