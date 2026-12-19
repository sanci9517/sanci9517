# EDT-008 — Desktop pointer based Layer drag — 2026-12-19

## Scope and implementation

The earlier native HTML drag experiment reliably emitted `dragstart` but no target events from the application Layer rows, while Chromium's native drag worked in a minimal control. Repeating that same probe would not unblock the Visual Editor. This scoped fix adds a direct mouse Pointer Events path to the existing visible Layer drag handle and retains the existing HTML drag event handlers as a fallback.

The new path starts only for a primary mouse press on a movable, unlocked, non-root Layer handle. A six-pixel movement threshold distinguishes a drag from a click. Pointer capture keeps movement/release delivery stable; target discovery uses `elementFromPoint`, then the existing validated `layerDropIntent` / `resolveLayerDrop` logic. Accepted changes still go through the canonical hierarchy commands and history. Invalid targets, pointer cancellation, and a page/Layer-tree rerender do not commit a partial move. Touch long-press and keyboard reorder behavior are unchanged. The HTML asset query is bumped so production clients fetch the updated module.

No dependencies, schema or database migration, API, tenant permission, R2 object, published page, or new service was introduced. Save remains separate from Publish.

## Verification

- Real Chromium mouse input: drag a root sibling before a container, verify the rendered tree order, then drag it after the container and verify the original order is restored.
- Existing Layer E2E in `tests/browser/editor-element-insertion.test.js`: desktop drag/reparent, locked/invalid cases, Undo/Redo, touch long-press, keyboard reorder and range selection, Save/reload, and separate Publish.
- Focused browser test: **1/1 PASS**.
- Full `tests/browser/editor-element-insertion.test.js`: **10/10 PASS**.
- Full Editor Core `npm run test:editor`: **736/736 PASS**.
- `npm run typecheck`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/plan_contract.py`, `node scripts/web013-migration-safety-gate.mjs`, `python3 scripts/build-feature-traceability.py --check`, `git diff --check`, and `npx wrangler deploy --dry-run`: **PASS**.
- Read-only production D1 preflight through Cloudflare's query API: **80** applied migrations, **46** pages, **42** media rows; **168 rows read, 0 written, `changed_db=false`**. A schema-list SELECT also returned **564 rows read, 0 written, `changed_db=false`**. An initial preflight attempted a nonexistent `media_v2` name; it returned a read error without writes, the live schema was then checked through `sqlite_master`, and the corrected query above succeeded.
- Exact-source GitHub push workflows for commit `188381d8d5fa05f01d078f2c1ae3ff382a68d445`: F0 baseline run **50419818678**, canonical plan run **50419818808**, active-point audit run **50419818713**, Worker source smoke run **50419818759**, Twitch Integration run **50419818715**, and Editor Core run **50419818751** — all **SUCCESS**.
- Production Worker deployment `cb885a84-72c8-48d0-928e-904396fa68f3`, version `e3c105b7-4f69-4444-94e2-fc09dc9997de`, **100% traffic**. The deployed version metadata reports a Wrangler upload; its public asset SHA-256 independently matches this commit's `public/editor-v2/app.js`: `d2920b680ba0d6956cb616636bcbfc3271eed6f6fcae8ac1465deb0cce27c9b0`.
- Production `/api/health`: **HTTP 200**. The updated versioned Editor app asset: **HTTP 200**, exact SHA-256 match.
- D1 remained unchanged; no migration or data write. No new spending or paid service.

## Status and limits

This is an EDT-008 implementation slice only. The verified desktop pointer path complements the existing HTML drag fallback; touch long-press and keyboard alternatives are unchanged. It does not certify all Canvas gestures, full EDT-008 acceptance, D-06, 77.44.7.D, or the Visual Editor. Full two-tenant and physical-device acceptance remains open at the canonical end-of-Editor gate.
