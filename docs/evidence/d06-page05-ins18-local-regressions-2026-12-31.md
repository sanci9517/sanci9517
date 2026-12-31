# D-06 PAGE-05 and INS18 local regression evidence — 2026-12-31

## Scope and status

This candidate was prepared against the exact remote parent `356d964e5d2e91e6f62c0727465eb3a395f03c55`. The observed production runtime at preparation was `8ae5b4eb3cd1b2e32932d5aa40cb2e94ce1bb1a5`; `356d964e` is documentation-only. No production data write or migration was performed.

The canonical D-06 cursor stays `77.44.7.D`; PAGE-05 and INS18 remain partial. This evidence does not certify D-06, the full Editor, screen-reader speech, IME behavior, or owner acceptance.

## PAGE-05 — save and reload pointer geometry

The existing local Chromium fixture already exercised pointer move and resize, explicit Save, reload, and the separate public-page boundary. Its reload assertion only checked horizontal position. The regression now checks the saved draft’s x, y, width, and height after reload, and checks that all four public geometry fields still equal the original published values. It also retains the assertion that exactly one write occurred and that it was `publish: false`.

Command: `node --test tests/browser/editor-canvas-alignment.test.js`

Result: **1/1 PASS**. This is automated fixture evidence for saved-draft persistence and Save/Publish separation. The owner’s live Windows test exercised reversible pointer geometry and Undo/Redo but did not Save; no manual PAGE-05 Save result is claimed.

## INS18 — native malformed numeric input

Owner-provided live Windows Chrome evidence on the live `8ae5b4e` page reported that typing `e` into the native number field sets `input.validity.badInput === true`, while the Inspector displayed the empty-value/inherit message. The number stayed unchanged, and the value could be restored through Undo. The owner also observed that valid values and configured range boundaries worked, while out-of-range and empty values were rejected.

The local real-Chromium regression creates the same native number input, selects its content, types `e`, and verifies `badInput`, an inline `aria-invalid` error linked by `aria-describedby`, and zero Page Model callback calls. Before the fix, this test reproduced the misleading empty-value message. The control now reports “Adj meg egy érvényes számot.” for native `badInput`; a subsequent valid `24px` entry clears the error and is the only value sent through the callback. The same guard is applied to typed dimensions and box-spacing number controls. A new version token covers both the `app.js` import and the Editor HTML entrypoint, and the cache-contract regression checks both.

Command: `node --test tests/browser/editor-inspector-richtext-controls.test.js`

Result: **2/2 PASS** across the test’s mobile and desktop browser coverage. Related contract, visual-effects, and Rich Text unit tests: **56/56 PASS**, including the separate INS-18 numeric-boundary and last-valid-value preservation regression from the earlier `c3f70ab9f` candidate; its exact hosted-gate status is now recorded by `17bc689ba` evidence. The complete `npm run test:editor` suite also passes **951/951**.

## Remaining release gates

Before integration, the candidate had no hosted CI, Worker rollout, or post-deployment source-hash readback. The production preflight was read-only: migration ledger SELECT returned `changed_db=false` and `rows_written=0`; `PRAGMA quick_check` returned `ok`. No D1 migration, D1 data write, R2 operation, new dependency, paid service, or Save/Publish action against a real user page occurred. PAGE-05, INS18 and overall D-06 acceptance remain partial/open pending the applicable release and owner acceptance gates.
