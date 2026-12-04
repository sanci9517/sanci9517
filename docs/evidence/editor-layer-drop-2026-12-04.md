# Visual Editor: positional layer drops (EDT-011)
2026-12-04 UTC. Canonical point **77.44.7.D / EDT-011**, full acceptance remains **OPEN / NOT CERTIFIED**.

The Layers panel now distinguishes dropping before a row, inside a container, or after a row based on pointer position. Relative drops work across parents. Desktop and touch reuse one placement planner. The hint differentiates a sibling slot from a container, clears after invalid/cancelled or successful drops, and does not change model state by itself. Roots, locks, invalid descendants and no-op moves are rejected; supported moves still delegate to the existing hierarchy/history commands. No changes were made to SANCI brand pages, Twitch, database schema, dependencies, or the user's live content.

- Unit suite: 405 PASS in the main Editor stage, plus its separate preference and runner checks. Tested cross-parent ordering, exact undo/redo, malformed parent chains, root, own-descendant and lock denial, desktop/touch shared placement and static cache contract.
- TypeScript, 17 plan contract tests, 396 traceability mappings, diff check and Wrangler safe dry-run passed.
- New real browser cases are in `tests/browser/editor-element-insertion.test.js`. They were **not run by the local Playwright binary**: this environment's Chromium download returned 403. A static, synthetic-data browser fixture is prepared for the intended independent Chromium check; no real user data is needed.
- Read-only release preflight observed the remaining build allowance and 40 ledger entries with zero D1 writes. The runtime has **not** been pushed or deployed pending browser verification. Run the exact release checks and lease against the current remote branch after browser verification; never displace concurrent Codex work.
