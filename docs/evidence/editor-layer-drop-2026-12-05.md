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

## Exact-source release verification (2026-12-05 UTC)

- Git CLI push needed authentication, so the linked GitHub API created nine byte-identical blobs and exact tested tree `9062d7825fd9263b575a71a02d6a13c7f7d84b5a`. Normal expected-head, non-force update from `201186f5df7f0ad7942e531ff150435ab2befa88` to `01cb203b2cb07743faae31d05b7a03ebaf7a7518` was verified by branch readback. The complete original master and concurrent earlier Twitch commits are untouched.
- Cloudflare build `494cacbf-aaab-4efc-a2d8-03392a619cb6` stopped/success at 03:05:49 UTC, with exact runtime source SHA, `npm run typecheck` and `npm run deploy:safe`. Version-to-build lookup confirms version `80a95310-4b24-481c-8b0a-87b59f5fa300`; deployment `94cf1013-c43e-4837-9e01-7f19578a391e` serves 100% traffic.
- Exact-source HTTP smoke: `/api/health` HTTP 200 / ok=true, and all three changed Editor assets matched SHA-256 on first rollout check:
  - `/editor-v2/` d93c713f0e6d1f9562d51732351377f08c9560ee2fd4a124ea24a718112ff611
  - `/editor-v2/app.js` b62967e67e26389490e5c7740e029b97c1094fb2d9007848c12c55dda465353f
  - `/editor-v2/core/layer-drop.js` 78497237e3aa80c3964ec8081bcf10883562eb9839e6d118c606d0cb687708e8
- Hosted exact-SHA checks: Editor Core Test (47471236136): in_progress; Canonical Plan Active Point Audit (47471236044): success; Twitch Integration Check (47471236094): success; Canonical Creator Platform Plan (47471236020): success; F0 baseline checks (47471236077): success; Production Worker source smoke (47471236115): success. No manual dispatch or rerun. Full Editor Core hosted acceptance not yet certified.
- This releases one EDT-011 slice, without changing Twitch integration, schemas, live content, or explicit Save/Publish semantics. D-06 and entire Visual Editor remain OPEN / NOT CERTIFIED. Next: finish remaining hierarchy matrix and layer tree focus/selection consistency; manual/physical review stays deferred until entire Editor is implemented.
