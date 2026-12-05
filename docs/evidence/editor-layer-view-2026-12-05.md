# 77.44.7.D / D-06 / EDT-011–013 — accessible layer view and keyboard hierarchy

Targeted implementation slice; complete D-06 and Editor acceptance remain OPEN / NOT CERTIFIED.

## Implementation and scope

- Base `dc2ed44595e6c26b27d282c66a35e79bd87d7425`, shared `v2/foundation`. Existing Twitch and integration files, backend, dependencies, migrations, master plan and user content unchanged. The only shared package change adds the owned layer-drop unit suite to the existing Editor test command; no new dependency, no broader workflow. Regenerated the 396-entry source crosswalk.
- The layer tree now keeps exactly one visible treeitem in its roving Tab stop when there are visible rows, even if the primary selection is inside a collapsed branch. Focus falls back to the nearest visible ancestor or a matching search row. Existing row/quick-action focus is preserved during same-page renders without stealing focus from search, Canvas or Inspector. Search does not change model selection or persistent expansion.
- New explicit localized view actions: "Kijelölt megkeresése" clears search and opens only the primary selection's ancestors; "Mind kinyit" clears current-page collapse preferences; "Fő ágak összecsukása" collapses nonempty top-level branches while keeping the root open and preserving deeper preferences. Bulk actions are disabled during search, reject over-budget changes atomically, and remain page/account scoped, outside draft history, Save and Publish. Hidden selection is announced; coarse-pointer controls are 44px tall.
- Alt+Left/Right outdent/indent, plus existing Alt+Up/Down reorder, use the same validated hierarchy planner as pointer placement for cross-parent commands. Locks, containment, cycle and subtree depth constraints are retained, and one canonical command yields one undoable edit. Visible focus survives reparenting into a collapsed branch.
- Preference PUT payloads use the acknowledged revision when serialized requests start; same-session rapid interactions no longer produce spurious stale-revision conflicts. Server owner and CAS protection remain unchanged. Other-account and genuine stale-session conflicts still fail closed.
- Coordination with Twitch remains file-scope isolation and expected-head fast-forward. There is no direct access to the other Codex session or unpushed workspace. Previous hosted integration browser failure is separately documented in editor-diagnostics-recovery-2026-12-05.md; do not treat it as fixed by this patch.

## Verification

- `npm run test:editor`: 417/417 main unit checks, preferences and Linux subreaper stages passed. Layer-drop unit suite is now included in the persistent test command. Test includes keyboard history, locked-sibling behavior and full subtree depth cap.
- Chromium 158, 36/36 in one final serial run across editor-breadcrumb, editor-canvas-keyboard-move, editor-element-insertion, editor-layer-duplicate, editor-layer-rename-draft, editor-layer-tree-persistence, editor-mobile-workspace-focus, editor-selection-breadcrumb, editor-selection-draft-guard. Includes real desktop and emulated mobile interaction, visible focus, reveal/expand/collapse, 96-ID budget, preference-account isolation, held first PUT and second acknowledged revision, Undo/Redo, invalid draft guards, and Save/Publish separation. Earlier two assertions expected old exact accessibility shortcut string; updated to require the expanded shortcut list, reran both and entire focused suite successfully. This is not the complete hosted or physical-device suite.
- TypeScript, migration safety, 17/17 plan-contract, canonical master/active-point audit, 396/396 traceability check, diff check, Wrangler 4.130.0 dry-run (402 public assets) PASS. Master remains exact prior blob `2b55b20f9de63f75d77072d4b3e56e365b3f4ed3`.
- Preflight SELECT-only D1 ledger: 40 entries, latest ID 40, 40 rows read, 0 written, changes 0 and changed_db false. Build account minutes-limit flag false. Prior Worker `80a95310-4b24-481c-8b0a-87b59f5fa300`, deployment `94cf1013-c43e-4837-9e01-7f19578a391e` 100%. No direct D1/R2 writes, new dependency, paid infrastructure or manual workflow dispatch; billing summary unverified.
- Exact-source rollout and hosted check status must be read back before being claimed; full Editor acceptance and manual/physical device review deferred per AGENTS.md.

## Exact-source rollout and cross-workstream status (2026-12-05 UTC)

- GitHub normal expected-head non-force update to `4d635eb6f20bfdf2a7fbaf10b33a5a27fad4b86e`; all 11 blob hashes and the exact local tree `92c3cac656e9a20ecc0e79f73e6ab6a4acf391c2` matched before update. Verified shared branch readback. No separate branch or force push.
- Cloudflare build `dc359f78-461b-4f36-a411-3d136425f2eb` stopped/success at 03:23:22 UTC, exact source SHA confirmed by version/build lookup; `npm run typecheck` and `npm run deploy:safe`. Worker `c1603de9-0d66-4f47-8552-6fac66c8ee08`, deployment `93ccbb4f-9895-4694-b8c5-e3c62acec12e` 100%.
- Live health HTTP 200 / ok=true; all four changed runtime assets HTTP 200 and exact SHA-256:
  - `/editor-v2/` f41cdfa6b24b431d90ec00d672a03070d12d190cb89dcfdbdf8c3c29098a1603
  - `/editor-v2/app.js` 45bc0987551ebe4db0d8b60ec09bd3b5811c252df64e97f2f59bcfdea907e267
  - `/editor-v2/editor-layer-drop.css` ef4e06cb3136ae9ce45e56c9899a29b9a3802a8f2800d310013dd4961f125a8f
  - `/editor-v2/core/layer-drop.js` fefdd331e4a7b8a76816bbc9e1ea86c8123035246144739ccaaf766e96e6f0de
- Exact-SHA workflows: 5/6 SUCCESS: Canonical Plan 47472903747, Active Point Audit 47472903623, Twitch Integration Check 47472903575, Production Worker source smoke 47472903578, F0 baseline 47472903642. Editor Core Test 47472903552 FAILURE (job 145525467714): TypeScript and Run editor core tests success; Run Forms schema and route regressions integration-unit stage success; the same admin-integrations.test.js:114 timeout waiting for the "Menetrend adáscíme" textbox recurred. Remaining hosted Editor browser stage skipped, not PASS. Log was read back; no cause asserted, no change to integration files, no manual rerun. Treat as open handoff for Twitch workstream.
- D-06 and complete Visual Editor still OPEN, not certified. Next: continue EDT-012/013 hierarchy/selection acceptance matrix then ordered D-plan work; no owner manual testing until consolidated acceptance. No new spending authorized; billing summary unknown.
