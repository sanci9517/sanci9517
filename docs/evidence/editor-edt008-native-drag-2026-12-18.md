# EDT-008 native drag follow-up — 2026-12-18

## Result

The existing Layers drag/reparent browser regression passes with the repository's synthetic `DragEvent` path (**1/1 PASS**). An additional Playwright mouse experiment using both `locator.dragTo` and explicit pointer movement did not produce `dragenter`, `dragover`, `drop` or `dragend` on the application rows; the observed target was the intended layer row after the drag. The same Chromium instance completed all five native drag events in a minimal two-button control, so this is not evidence that native drag is unavailable in the browser generally.

The experiment was removed from the passing suite. No runtime or test-source change remains from it. The Editor's native mouse DnD path is **UNVERIFIED**; this result does not prove whether the app's event path or the app-specific automation setup is responsible. Do not mark EDT-008 or 77.44.7.D accepted.

## Checks and unblock condition

- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 --test-name-pattern='Layers hierarchy reparent works' tests/browser/editor-element-insertion.test.js` on the unchanged test source — **1/1 PASS** (synthetic desktop drop, hierarchy/lock/cycle checks, touch long-press, Undo/Redo, Save and separate Publish).
- Minimal Chromium native drag probe — `dragstart`, `dragenter`, `dragover`, `drop`, `dragend` observed.
- The native app drag attempt was repeated with target hit-testing and scroll positioning; it consistently emitted only `dragstart`.

Unblock by verifying the same drag with physical pointer input in the shared browser, or by instrumenting/fixing the Editor's native drag event path after reproducing the missing target events. The user may perform that manual probe without sharing credentials.

## Release

No source/runtime modification, Worker deploy, migration, production data write or new spending occurred. Existing exact-SHA checks and deployed Worker remain unchanged.
