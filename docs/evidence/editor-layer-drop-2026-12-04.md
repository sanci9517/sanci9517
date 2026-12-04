# Visual Editor: positional layer drops (EDT-011)
2026-12-04 UTC. Canonical point **77.44.7.D / EDT-011**, full acceptance remains **OPEN / NOT CERTIFIED**.

The Layers panel now distinguishes dropping before a row, inside a container, or after a row based on pointer position. Relative drops work across parents. Desktop and touch reuse one placement planner. The hint differentiates a sibling slot from a container, clears after invalid/cancelled or successful drops, and does not change model state by itself. Roots, locks, invalid descendants and no-op moves are rejected; supported moves still delegate to the existing hierarchy/history commands. No changes were made to SANCI brand pages, Twitch, database schema, dependencies, or the user's live content.

- Unit suite: 405 PASS in the main Editor stage, plus its separate preference and runner checks. Tested cross-parent ordering, exact undo/redo, malformed parent chains, root, own-descendant and lock denial, desktop/touch shared placement and static cache contract.
- TypeScript, 17 plan contract tests, 396 traceability mappings, diff check and Wrangler safe dry-run passed.
- New real browser cases are in `tests/browser/editor-element-insertion.test.js`. They were **not run by the local Playwright binary**: this environment's Chromium download returned 403. A static, synthetic-data browser fixture is prepared for the intended independent Chromium check; no real user data is needed.
- Read-only release preflight observed the remaining build allowance and 40 ledger entries with zero D1 writes. The runtime has **not** been pushed or deployed pending browser verification. Run the exact release checks and lease against the current remote branch after browser verification; never displace concurrent Codex work.

## Browser check and source-branch delivery (2026-12-04 UTC)

- **Browser fixture PASS (Chrome):** actual Editor runtime at 1366 px and 390 px with synthetic data. Desktop moves a row into another parent immediately before and after the target, rejects a parent-to-descendant drop, clears the hint, and restores the original position via one Undo. The narrow viewport exercises the touch pointer/long-press route and inserts after the target. Touch input in this fixture is emulated; no physical-device claim or full Playwright-suite claim.
- **Fresh release checks PASS:** Wrangler safe dry-run; Cloudflare free Builds limit not reached; read-only D1 query returned 40 applied migrations, zero rows written and `changed_db=false`. No new CI was manually triggered.
- **Source branch VERIFIED:** `v2/foundation` fast-forwarded from `c89eb0110ffc805615ca8f77472874e87bc87fc9` to `851c47d45f6912a61a646fcb00e5ef68b21aae1e` with expected-head protection and exact tested tree `1aba96a68d092f6f14dea4da450ee80a6d3b4455`. The branch readback matched. Cloudflare automatic build `800a437f-dc1a-4d22-9f3b-24255dd5631a` started; production is not asserted before exact build, rollout and byte-level smoke checks.

## Production readback (2026-12-04 19:57 UTC)

- **Cloudflare build PASS** for exact source `851c47d45f6912a61a646fcb00e5ef68b21aae1e` (`800a437f-dc1a-4d22-9f3b-24255dd5631a`, stopped/success at 19:57:29 Z). Deployment `87f62359-b034-43d5-8f64-7151a47ac94b`; Worker version `7491b63e-5f1e-4c45-9f4d-1966c8585265` at 100% traffic.
- **Production smoke PASS:** homepage returned HTTP 200; `/api/health` returned HTTP 200 and `ok:true`. All four HTTP 200 Editor routes byte-matched the source: `/editor-v2/`, `/editor-v2/app.js`, `/editor-v2/core/layer-drop.js`, `/editor-v2/editor-layer-drop.css`. The main Editor test stage rerun reported 405 passed / 0 failed.
- No brand, Twitch or database mutation. CI was not dispatched manually; no CI result is asserted here. No new spend was enabled. This verifies the EDT-011 release only; full Editor acceptance remains OPEN / NOT CERTIFIED.
