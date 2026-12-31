# D-06: TEN-08 and accessibility regression candidates — 2026-12-31

**State:** release lease handed to this integrator; candidate is tested locally but not yet pushed or deployed. Canonical D-06 acceptance remains OPEN / NOT_CERTIFIED.

**Exact candidate base:** `2955198e81449be3a380b66f3c16b2891e486d85` (`v2/foundation`, docs-only plan metrics commit). The last runtime remains `388e32c8372c783342d98c2669fc00a3d6a6b740`.

## TEN-08 — same-tenant role matrix

Added route regressions covering membership role precedence over legacy global role fields, lack of implicit access without membership, denied-write non-mutation, and site isolation. The tests exercise an admin user whose tenant membership is viewer, a legacy viewer with an editor membership, a legacy editor with an admin membership, and a global admin without a membership.

`node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-components-routes.test.js` — **63 passed, 1 pre-existing isolated-fixture skip, 0 failed**.

This is route/test evidence; the canonical two-creator end-to-end acceptance remains OPEN.

## A11Y-02 — duplicate action-help description reference

Aszi reported that focused toolbar actions exposed both the persistent hidden action description and a visible tooltip with identical copy through `aria-describedby`. The browser DOM showed two IDs; no captured computer audio was available, so duplicate spoken output is **not claimed**.

The local candidate swaps the reference while the tooltip is visible: the control references the tooltip only, then restores its persistent action-description reference on dismissal or blur. Both the Editor entry's shell URL and the shell's action-help module URL carry a new cache key. Save and Publish remain separate controls. The focused browser regression checks the single ID in both states.

`node --test tests/browser/editor-action-help.test.js tests/browser/editor-media-accessibility-safety.test.js` — **9 passed, 0 failed** (includes the action-help single-reference regression and existing public/private media accessibility safety cases).
`node --test tests/editor-public-asset-cache-bust.test.js` — **58 passed, 0 failed**.

## A11Y-06 — IME composition shortcut guard

Added a browser regression ensuring Ctrl+Z and Ctrl+Y are not intercepted during active text composition; the existing Enter/Escape and post-composition behavior remains covered.

`node --test tests/browser/editor-general-fields-ime.test.js` — **2 passed, 0 failed**.

Physical Windows IME validation remains unavailable and the full acceptance row remains PARTIAL.

## Crosschecks and release state

- `npm run typecheck` — PASS.
- `git diff --check` — PASS.
- `python3 scripts/plan_contract.py` — PASS; cursor `77.44 / WEB-011 → 77.44.7.D`; functional acceptance `NOT_CERTIFIED`.
- `python3 scripts/audit-active-plan-point.py` — PASS.
- `python3 scripts/build-feature-traceability.py` and `python3 scripts/build-feature-traceability.py --check` — PASS, 396 mappings; the generated crosswalk was refreshed for the candidate source fingerprint.
- `npx wrangler deploy --dry-run` — PASS, 776 assets read and dry-run exited without deploying.
- Fresh remote D1 API preflight used SELECT statements only: 95 migrations (latest `0143_editor_component_authored_breakpoint_history.sql`), 48 pages, 55 media rows, 812 editor revisions; `quick_check=ok`, `rows_written=0`, `changed_db=false` for all six statements.
- GitHub has no push workflow runs for exact base `2955198`. The last runtime `388e32c` has its six exact CI checks green. Its Worker version `c970d29e-de4b-44cc-aa6a-fd746724b18b` is at 100%; `/api/health` returned HTTP 200 / `ok: true`.
- No D1 write/migration, R2 operation, deployment, or new paid service was used for this local candidate.
- The explicit release-lease handoff is now received. The candidate still requires a normal expected-HEAD fast-forward, exact-SHA CI, automatic Worker rollout, health and changed-asset hash verification before it can be called released.
- The physical Narrator speech result and physical Windows IME remain unverified; neither is claimed as PASS. No D-06 acceptance ID is promoted.
