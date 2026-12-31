# D-06 viewport slider keyboard focus retention (2026-12-31)

## Scope and status

The fix was committed as `1c6bf24a36ef675765af5ba5bcdd063e1707012b`, a normal
fast-forward from exact parent `e1169d18bb11681978e506daceab7371f368e560` on
`v2/foundation`. The canonical cursor remains `77.44 / WEB-011 → 77.44.7.D`;
D-06 and the full Editor remain OPEN / NOT CERTIFIED. No new physical/manual
acceptance is claimed here.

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

The source crosswalk was regenerated locally and checked against 396 mappings.
No production D1 write/migration or R2 deletion occurred. Owner-reported manual
slider focus-loss behavior motivated the regression; this browser/CI slice
does not replace the owner’s physical-device acceptance or close D-06.
