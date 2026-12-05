# EDT-011 — safe layer-drop boundary and touch cancellation (2026-12-05)

Canonical cursor: 77.44.7.D / D-06 / EDT-011. This is a targeted implementation and regression slice, not certification of the complete Editor.

## Implementation and parallel-work boundary

- Started from `201186f5df7f0ad7942e531ff150435ab2befa88` on `v2/foundation`, preserving previous Twitch archive, community and Editor changes. No separate feature branch, no force push, no edits to Twitch, provider routes, brand pages, server, dependencies, migrations, or user content. The shared source crosswalk was regenerated from the complete current tree; the canonical master remains byte-identical (2,159,919 bytes, blob `2b55b20f9de63f75d77072d4b3e56e365b3f4ed3`).
- The existing shared layer drop planner now checks root-relative destination depth and the complete moved subtree against the canonical 128-level hierarchy limit, rejecting inconsistent child references and cycles before advertising a valid cross-parent placement. A depth-128 result is permitted, a depth-129 result rejected. No third-party runtime dependency: the existing owned schema and hierarchy-limit functions are the correct fit.
- Touch commit uses the actual release hit-test rather than a stale preview. A different pointer cannot commit the active gesture; release outside the layer tree cancels, clears markers and leaves history untouched. Layer-tree rerenders invalidate pending drag handles. Mouse and touch continue to execute the canonical history commands. Save and Publish remain separate.
- Coordination is through scoped source changes and the shared branch's fast-forward protocol. The active Codex thread is not directly accessible; this record is a handoff, not a claim of direct conversation. Upcoming integration work can keep its own files; reconcile any concurrent changes before release and regenerate shared evidence from the combined tree.

## Verification

- `npm run test:editor`: 407 passed / 0 failed in the main stage, preference and subreaper stages passed. Layer planner and cache tests: 16/16.
- Real Chromium 158, emulated desktop/mobile pointer input: 15/15 across `editor-element-insertion.test.js`, `editor-layer-tree-persistence.test.js`, `editor-layer-duplicate.test.js`. The shipped system wrapper lacked its actual binary; recovered with an isolated temporary Chromium package, no dependency change in repository. This is not physical-device acceptance or the complete browser suite.
- TypeScript, 17/17 plan-contract, 13-file master, 396/396 traceability, active-point audit, migration safety gate, diff check, Wrangler 4.130.0 dry-run (402 assets) PASS.
- Cloudflare API SELECT-only preflight: D1 ledger 40 entries, latest ID 40, 40 rows read, 0 written, changes 0, changed_db false. Build account limit not reached. Prior active deployment 87f62359-b034-43d5-8f64-7151a47ac94b, Worker 7491b63e-5f1e-4c45-9f4d-1966c8585265, 100%. No R2/D1 mutations. No manual paid workflow dispatch, dependency, or upgrade. Actual billing summary unverified.
- Exact-source push and production rollout follow validated fast-forward and Cloudflare automatic build; no claim of release or hosted CI until read back.
