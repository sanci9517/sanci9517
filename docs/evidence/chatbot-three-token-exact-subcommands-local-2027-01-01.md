# BR-02 exact three-token subcommands — local candidate

**2027-01-01 20:24–21:03 UTC · base revision `0bc0d3fd999e33b0179c4e859f540402b45f8ed0` · local working tree only**

Extended no-code command paths from one/two tokens to a maximum of three ASCII tokens. The compiler resolves the complete route only: a parent and nested route can coexist, extra tokens and unknown children do not fall back to a parent, and a top-level command/alias cannot claim a route root. Existing subcommand restrictions remain: exact static free text, no aliases, arguments, random/calculation variables, paid cost, action, timer or flow reference. Both authoring shells, the starter preview and community draft validator now apply the same bound. Duplicate-name generation keeps every parent token. Compound routes remain excluded from portable V1–V3 formats.

**Local verification:** `npm run test:chatbot` PASS (558/558 source tests and 157/157 Chromium tests); `npm run typecheck` PASS; focused compiler and authoring selection PASS (65/65); `git diff --check` PASS. The focused set includes exact positive/negative route matching, collisions in both orders, saved no-code authoring in both shells, starter/community draft validation and a duplicate route retaining its parent path.

This evidence records the local candidate and its local checks. Existing test dependencies were reused through a temporary local `node_modules` symlink; no package was installed. Editor release gates and owner acceptance remain separate. This BR-02 source slice does not certify 49.7.A, INT-011 or D-06; canonical status remains **OPEN / NOT CERTIFIED**.

## Release preparation — 2027-01-01 21:18 UTC

- The 396-row feature-source crosswalk was regenerated only to refresh hashes for the changed chatbot source and related shell files. `build-feature-traceability.py --check`, the canonical-plan contract and active-point audit then passed; the cursor remains `77.44 / WEB-011` → `77.44.7.D`, and functional acceptance remains **NOT CERTIFIED**. Canonical plan size remains 63,924 bytes.
- `npm run typecheck`, `node scripts/web013-migration-safety-gate.mjs`, `node --test tests/worker-production-source-smoke.test.mjs` (10/10) and `git diff --check` passed. `wrangler deploy --dry-run` passed with Wrangler 4.130.0 after using the existing sibling dependency tree through a temporary symlink; no install or deployment occurred.
- Fresh SELECT-only production D1 baseline: 95 migrations, latest `0143_editor_component_authored_breakpoint_history.sql`, 48 pages, 818 `editor_revisions`, 55 media rows and 1,578 audit rows; `rows_written=0`, `changed_db=false`. No D1/R2/provider write, chatbot action, Save or Publish occurred.
- The current remote `v2/foundation` parent is `0bc0d3fd999e33b0179c4e859f540402b45f8ed0`. The latest independently read Cloudflare Worker deployment is `4cff0042-f951-4979-a617-e15e0dc004a7`, version `2c09b3c7-c3da-42e3-99bf-406ed0ea1816` at 100%; it predates this candidate. No hosted CI or BR-02 deployment is claimed by this local evidence.
