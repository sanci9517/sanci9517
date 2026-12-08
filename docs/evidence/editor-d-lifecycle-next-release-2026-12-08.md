# Visual Editor D — 2026-12-08 runtime release readback

Scope: [six lifecycle slices](editor-d-lifecycle-next-batch-2026-12-08.md).
Active canonical item 77.44.7.D stays OPEN. No full Editor acceptance.
The matched runtime tree `d8de07d13b8909476561df9df0b91f69716901ee`
was pushed to sole branch v2/foundation as GitHub
[`9c2b44928a61bbe092fdeb5554f4d5486cc31e96`](https://github.com/sanci9517/sanci9517/commit/9c2b44928a61bbe092fdeb5554f4d5486cc31e96)
on top of concurrent documentation-only parent `d6ece833104ec04151f5947c3839115fec249d7c`,
whose master-plan evidence and portable-template release were preserved.
All 108 pushed blobs and the exact local tree SHA were verified before a
non-forced expected-parent ref update. Git fetch and tree comparison passed.
The local shell push lacks authentication; the authorized GitHub app performed
the update instead. No extra branch.

## Cloudflare and read-only production verification

- Worker Builds UUID `32225cb2-993f-44d3-8f23-ddb734bff6d7`, stopped/success,
  exact runtime SHA, completed 2026-12-08 14:09:05 UTC.
- Deployment `5c98d3d4-6582-4f22-b674-53246b4f6ba8`, version
  `8308bd27-4545-4e36-89db-518c13c89413`, 100% traffic. Version-to-build
  API independently confirms the exact runtime SHA.
- [Exact production readback](editor-d-lifecycle-next-production-readback-2026-12-08.json):
  HTTP 200 /api/health, SHA-256 93/93 source assets from existing smoke set
  plus changed public sources, correct personalized shell renderer/style keys,
  410 for all four protected backing HTML paths (including Media), 401 for
  five anonymous admin API reads. No private content requested or mutated.
- Pre and post deployed D1 read-only migration ledger 72 rows, max ID 72;
  zero rows written and zero changes. No migration or paid service added.

## Hosted CI observations and harness catch-up

Exact runtime push started six standard public-repository workflows. At
the recorded snapshot: Canonical Creator Platform Plan and Canonical Plan
Active Point Audit completed successfully; Twitch Integration Check, Editor
Core Test and Production Worker source smoke were still running.
F0 baseline checks (48077824736) failed at the older mock-backed
`tests/f1-1-public-route.test.js` (authenticated preview 503 vs 200).
The runner had passed typecheck, Editor core, tenant, admin, navigation and
all prior F0 steps. Reproduced locally, then fixed only the mock fixture to
model the new exact session and draft-snapshot SQL fence, including bound
token/user/site and exact snapshot fields. No production authorization
change or weakened assertion. Local corrected preview/archive/publication
suite 30/30 PASS; skipped schedule step also ran locally 59/59 PASS.

The existing production-check workflow did not classify
`public/admin-media.html` as protected, so its original exact-runtime
workflow cannot hash that deliberately denied path. Observed live HTTP 410;
corrected the harness to assert 410 permanently and hash the two
browser-loadable Media JS assets, not the protected HTML. Local workflow
contract 8/8 PASS and shell syntax PASS; the corrected complete readback
is 93/93 PASS. Neither old hosted workflow result is relabelled PASS.
No duplicate dispatch or redeployment for this test/docs-only follow-up;
no whole-Editor CI or manual acceptance claim.

Local browser launch remains blocked by missing executable as documented
for the six slices. Real end-to-end authenticated browser acceptance,
physical devices, and the remaining canonical functions still have open
work. No user action requested for partial slices.
