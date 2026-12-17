# EDT-037 keyboard Canvas Pan regression — 2026-12-17

## Scope

The focused keyboard path for the Editor's Pan tool now has a browser regression. With Pan active and the Canvas focused, Arrow keys scroll its viewport by the announced 48 CSS pixels; Shift+Arrow uses 160 CSS pixels. The browser test checks this at 390 px and 1366 px, verifies that arrow keys on a different Editor control do not invoke the Pan shortcut, and checks that leaving Pan mode removes its shortcut announcement and large-step behavior. It also checks that the page element's style and Editor write log remain unchanged.

Outside Pan mode, Chromium may perform a 1 px native scroll for an arrow key. The check therefore rejects the Pan-specific 48 px step instead of incorrectly requiring all native scrolling to stop.

## Verification

- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-name-pattern='keyboard Pan' tests/browser/editor-action-help.test.js` — **2/2 PASS**.
- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/editor-action-help.test.js` — **7/7 PASS**.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396 mappings.
- `python3 scripts/audit-active-plan-point.py` — **PASS**, `77.44 / WEB-011 → 77.44.7.D`, acceptance remains NOT CERTIFIED.
- `git diff --check` — **PASS**.

This is test/evidence work for the existing Pan behavior; it changes no runtime source, Worker asset, D1 row, or publish state. The preceding runtime source remains on Worker `74fdc950-7aa5-411b-badd-b50ac3008518` at 100%. This slice adds partial automated coverage for `EDT-037`; the broader keyboard-only Editor, complete D-06, and full Editor acceptance remain OPEN / NOT CERTIFIED. This test-only commit is validated locally; no hosted CI run or Worker deployment is claimed for it.
