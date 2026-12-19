# EDT-008 touch Canvas move handle — 2026-12-19

## Result

Selected unlocked Canvas nodes can now be moved on touch devices by dragging the visible **Mozgatás** handle. The handle starts the existing pointer-captured Canvas drag and uses the canonical responsive geometry command. Existing long-press selection remains on the node body; keyboard arrows remain available. The touch handle is at least 44×44 CSS pixels in the mobile breakpoint.

The mobile Chromium regression exercises touch movement, Undo, Redo, local-only editing, Save, reload and a separate explicit Publish. It checks the saved and published responsive geometry and confirms the public model changes only after Publish. Desktop keyboard movement and mobile/desktop keyboard resize are also covered by the same browser suite.

## Checks

- `node --test tests/browser/editor-canvas-keyboard-move.test.js tests/editor-public-asset-cache-bust.test.js` — **27/27 PASS** (4 Chromium cases and 23 cache-contract tests).
- `npm run typecheck` — **PASS**.
- Canonical plan check, plan contract, traceability freshness, migration safety gate and `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**; 553 static assets and expected D1/R2 bindings resolved.
- Production D1 preflight used SELECT-only queries; **80 migrations**, **0 rows written**, no schema change.
- Exact-SHA GitHub checks for `e7bcdcd997b0a7c06bcef6eba1bae1dd4fb5aa71`: Editor Core Test **PASS** (#4433), Twitch Integration Check **PASS** (#3804), F0 baseline **PASS** (#2707), Production Worker source smoke **PASS** (#974), Canonical Creator Platform Plan **PASS** (#1704), and Active Point Audit **PASS** (#1259). All 12 Editor layout shards passed.

## Production

- Commit: `e7bcdcd997b0a7c06bcef6eba1bae1dd4fb5aa71` (`feat(editor): add touch canvas move handle`).
- Worker version `28e0ca89-4194-4387-96a1-4310ed4bc5f9`, deployment `f76a6d6f-1165-43b1-850e-7b869e3a2182`, **100% traffic**.
- `/api/health` returned HTTP 200.
- Live SHA-256 matches the committed source for:
  - `public/editor-v2/app.js`: `5a52f08a7987051ba8d1676ade67b5699b2414c73145f0f8046e7b8283fc69db`
  - `public/editor-v2/editor-refresh.css`: `499eb63fe92fc2eb4056d6193d1bd25cbd8ba1d829a58938bc32bdb1828f733d`
  - `public/editor-v2/index.html`: `5ec3ba1f49f948a95e6c5c7e1c6e5edcce88204b46cd44560575ed41d2e19d46`

## Remaining acceptance

This proves the touch move-handle path in automated Chromium, including the draft/publication boundary. It does not certify physical-device touch behavior, native mouse drag/drop, every EDT-008 state, cross-tenant acceptance, or full D-06 / 77.44.7.D. Those remain **OPEN / NOT CERTIFIED** under the canonical plan.
