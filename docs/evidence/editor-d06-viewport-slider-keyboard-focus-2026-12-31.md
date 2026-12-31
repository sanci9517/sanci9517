# D-06 viewport slider keyboard focus retention (2026-12-31)

## Scope and status

The keyboard focus fix was committed as `1c6bf24a36ef675765af5ba5bcdd063e1707012b`, a normal
fast-forward from exact parent `e1169d18bb11681978e506daceab7371f368e560` on
`v2/foundation`. A separate local candidate now covers the next focus-visibility
and pointer-selection slice; it is not committed or deployed. The canonical
cursor remains `77.44 / WEB-011 → 77.44.7.D`; D-06 and the full Editor remain
OPEN / NOT CERTIFIED.

The owner reported from the live Editor that changing the width slider with
ArrowRight (and Shift+ArrowRight) changed its value once, then moved focus to
`summary#canvasMode`; the height slider showed the same behavior for ArrowDown.
That report is recorded as owner-provided manual evidence, not independently
repeated here.

## Change

`public/editor-v2/app.js` now records whether the active control is the width or
height viewport-resize slider before `setDevice` rerenders the canvas. After a
successful resize it focuses the recreated slider for that same axis, without
scrolling. Non-keyboard resizing continues to return focus to the size-menu
summary. `public/editor-v2/index.html` advances the viewport-resize cache token
to `edt025-v4`; the asset-cache contract asserts the new token.

`tests/browser/editor-responsive-layout.test.js` now sends repeated keyboard
events without re-focusing between them. It checks ArrowRight and
Shift+ArrowRight, the reverse width steps, and ArrowDown and Shift+ArrowDown for
height. It checks that each value changes and focus remains on the recreated
slider. The existing assertion that viewport sizing issues no content posts
remains in the test (`posts.length === 0`), preserving the Save/Publish boundary.

## Verification

- Before the app fix, the new assertion failed: the recreated width slider did
  not retain focus.
- After the fix and final test-order adjustment:
  `node --test --test-name-pattern='responsive layout recipes preserve draft/public isolation' tests/browser/editor-responsive-layout.test.js`
  — PASS, 1/1 (80.8 seconds).
- An intermediate ArrowRight-first test ordering reached the pointer-drag
  cancellation check with the canvas still at a different width and failed
  there. The final test sequence exercises both directions before the existing
  drag-cancel check, which then passes at the original width.
- `node --check public/editor-v2/app.js` — PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js` — PASS, 58/58.
- `npm run test:editor` — PASS, 950/950.
- `npm run typecheck` — PASS.
- `npm run test:web013:migration-gate` — PASS; deploy-safe migration policy
  verified, no migration applied.
- `python3 scripts/plan_contract.py` — PASS.
- `python3 scripts/build-feature-traceability.py --check` — PASS, 396 mappings.
- `git diff --check` — PASS.
- `npx wrangler deploy --dry-run` — PASS, 776 public assets read; dry-run exited
  without deploying.

## Exact-source release

All six applicable workflows passed on exact commit
`1c6bf24a36ef675765af5ba5bcdd063e1707012b`:

- Canonical Creator Platform Plan `52955900139` — PASS.
- Canonical Plan Active Point Audit `52955900117` — PASS.
- F0 baseline checks `52955900084` — PASS.
- Production Worker source smoke `52955900070` — PASS; live `/api/health`
  returned HTTP 200 and the workflow verified all exact public source hashes.
- Editor Core `52955900049` — PASS, 19/19 jobs, including all layout shards and
  isolated Worker media integration.
- Twitch Integration `52955900057` — PASS, including focused Chromium,
  isolated Worker/D1 integration, and schema verifier. Its conditional reviewed
  Twitch stage deployment job was SKIPPED; no stage deployment is claimed.

The exact changed public assets read back by source smoke match the commit:

- `public/editor-v2/app.js` — SHA-256
  `4184ce7f120e0eb73617979e0e86e3a29579ea84599bfcc6eb154acf097d2deb`.
- `public/editor-v2/index.html` — SHA-256
  `255103b419e89bcef20ddfb7f436beee873c67f9ab9a63b75df90bff880413ed`.

The Cloudflare Workers Deployments API read after release showed deployment
`86dcc2b2-cefb-409e-924a-2e9d082b68d7`, Worker version
`024808b1-0464-4a62-b575-ac6a0e697e74` at 100%. The API version metadata does
not expose a Git SHA; exact source identity is established by the successful
source-smoke workflow above. The SELECT-only D1 preflight ran before release;
no production D1 write/migration or R2 deletion occurred.

## Follow-up candidate: focus visibility and pointer selection

Aszi's subsequent physical Windows Chrome report says repeated width-slider
keys changed `390→400→410→510→410→400→390` without losing focus, and repeated
height-slider keys changed `844→854→864→964→864→854→844` while retaining focus.
That report also identified two remaining interactions: the focused control can
be outside the visible canvas after scrolling/resizing, and a direct pointer
click on a resize handle can clear the selected node. This is owner-provided
manual evidence; this candidate was not rechecked on Windows.

The uncommitted local candidate calls `scrollIntoView({block:'nearest',
inline:'nearest'})` after focusing the recreated viewport handle, both after a
keyboard resize and after pointer completion. The handle-click guard now stops
later click handlers on the canvas from clearing selection. The browser test
checks a scrolled 390×844 canvas, visible focused width and height handles,
keyboard operation from that focus, selected-node retention, and the existing
invalid-width and cancelled-drag cases. It closes the mobile drawers before
focusing the canvas (the shell correctly makes the canvas inert while a drawer
is open), then restores the desktop viewport for the remaining assertions.

Because `app.js` changed again, the Editor entrypoint cache identity is also
advanced from `viewport-resize=edt025-v4` to `viewport-resize=edt025-v5`. The
feature traceability crosswalk was regenerated from the current source, not
hand-edited.

Candidate checks run locally:

- `node --test --test-name-pattern='responsive layout recipes preserve draft/public isolation' tests/browser/editor-responsive-layout.test.js` — PASS, 1/1.
- After advancing the cache identity and regenerating the crosswalk, the same
  responsive-layout browser case on exact base `25677b7c` — PASS, 1/1
  (106.7 seconds).
- `node --test public/editor-v2/tests/viewport-size.test.js` — PASS, 7/7.
- `node --test tests/editor-public-asset-cache-bust.test.js` — PASS, 58/58.
- `python3 scripts/build-feature-traceability.py --check` — PASS, 396 mappings.
- `node --check public/editor-v2/app.js`, `node --check tests/browser/editor-responsive-layout.test.js`, and `git diff --check` — PASS.

This local candidate is not on the branch or in production. It still needs the
post-deployment exact source-hash readback and a physical pointer/visibility
retest. No production D1 write/migration or R2 deletion occurred. Neither this
candidate nor the prior owner-reported keyboard sequence closes D-06.

## Newest owner report and remote gate snapshot (verified 2026-12-31 12:28 UTC)

The latest physical Windows Chrome handoff reports the repeated keyboard
sequences and Tab-to-slider behavior retaining focus with the selected node
intact. It also reports the remaining cases more precisely: after a focused
width-key step the canvas scroll position can jump from 1503 to 0; after a
focused height-key step it can move from 2993 to 2656 while the focused slider
lands at y=1109–1131, outside the visible Canvas at y=272–852. A direct pointer
click on the width handle after selecting a heading can clear that selection.
These are owner-provided physical results, not a physical retest of this local
candidate.

The next exact remote branch head is `c0df66357da6a37685cf7891de7be4a29374bc3c`.
Its docs-only parent correction reduced the canonical plan summary below the
existing size ceiling. Exact push Plan `52961207473`, Audit `52961207458`, F0 `52961207430`,
Editor Core `52961207437`, and Twitch `52961207531` are all PASS. The
previous runtime commit `25677b7c06c6f59b2c5544513d21a902e15596e8` has a
passing live-source smoke (`52960778999`) and its separate canonical-plan
size failure is corrected by the docs-only `c0df663` commit; no runtime bytes
changed in that correction. The latest Worker API snapshot is still
deployment `4d7db560-a846-4884-8d7d-7c6c39857b74`, version
`4ba65817-f9b3-46f5-9db3-a41b5bcda9c6` at 100%; direct `/api/health`
returned HTTP 200. No branch update or Worker release for this follow-up
candidate is claimed.

The candidate patch applied cleanly to `c0df663` in a detached worktree and
was rechecked there: responsive-layout Chromium **1/1 PASS** (111.8 seconds),
viewport-size **7/7 PASS**, asset-cache contract **65/65 PASS**, traceability
**396 mappings PASS**, plan/cursor scripts PASS, migration safety PASS, and
Wrangler dry-run PASS after reading 776 assets. A fresh production D1 preflight used one SELECT-only statement: 95 migration-ledger rows, 48 pages, 132 user tables, `rows_written=0`, and `changed_db=false`. `wrangler deploy --dry-run` exited without deployment after reading 776 assets. The candidate itself remains local; no branch update or deployment is claimed.
