# EDT-008 pointer move-handle evidence — 2026-12-19

## Result

The explicit **Mozgatás** handle now starts the existing pointer-captured canvas drag for mouse, pen, and touch. This gives users a reliable drag origin when the selected element contains an interactive text-editing surface that correctly rejects direct canvas dragging. At 50% canvas zoom, the browser regression moves the handle by 20 × 14 screen pixels and verifies a 40 × 28 CSS-pixel document-space move. The browser acceptance also covers touch movement, pointer-cancel restoration without a draft write, locked/root movement guards, inactive-breakpoint preservation, Undo/Redo, Save/reload, and separate Publish.

This is the implemented pointer-handle path only. Native HTML5 drag-and-drop, physical-device verification, full EDT-008 acceptance, D-06, and `77.44.7.D` remain **OPEN / NOT CERTIFIED**.

## Code and checks

- Runtime commit: `9d9dc35571e2e668b1c072f5bd03529d35b95219` (`feat(editor): enable pointer dragging from move handle`), pushed as a normal fast-forward to `v2/foundation`.
- `node --test tests/browser/editor-canvas-keyboard-move.test.js` — PASS after the pointer-cancel and inactive-breakpoint assertions (4 browser cases at 390 px and 1366 px, including resize regressions).
- At evidence refresh, the earlier `tests/editor-public-asset-cache-bust.test.js` result remains exact-SHA PASS (23 cache contracts); no runtime asset changed in the follow-up.
- `npm run typecheck` — PASS.
- `python3 scripts/build-feature-traceability.py --check`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/plan_contract.py`, `node scripts/web013-migration-safety-gate.mjs`, and `git diff --check` — PASS.
- `npx wrangler deploy --dry-run` — PASS (553 assets; expected bindings).
- Read-only production D1 preflight — 80 applied migrations; 0 rows written and no database change.

## CI and production

- Exact-SHA Production Worker source smoke run `50444545896` — PASS: `/api/health` HTTP 200 and exact SHA-256 matches for changed public assets. Its first attempt observed two stale CDN asset responses; a later bounded retry passed.
- Exact-SHA Canonical Plan Active Point Audit run `50444545706` — PASS.
- Exact-SHA F0 baseline run `50444545787` — PASS.
- Exact-SHA Twitch Integration run `50444545739` — PASS.
- Exact-SHA Editor Core Test run `50444545750` — pending at evidence capture; the focused local Editor browser regression passed.
- The source commit's Canonical Creator Platform Plan run `50444545801` failed because the short plan exceeded its 50,000-byte CI limit (50,302 bytes after the prior evidence addition). This follow-up shortens the summary while preserving the reference and adds this detailed evidence separately; the corrected plan is 49,988 bytes. The follow-up plan CI result must be checked before calling that gate green.
- Cloudflare deployment `53664f70-17e3-4d3e-ac80-66ef689debb8` assigns 100% to Worker version `23c0ac3c-dfdd-444b-a3d4-dfbcf041634e`.
- The app JavaScript cache key is `20261219-canvas-move-pointer-handle-v1`; the directory route `/editor-v2/` serves the Editor HTML. The source smoke verified both exact source assets against this commit.

No production D1 writes or manual deployment were performed. The Worker release followed the verified push and automatic Cloudflare deployment.
