# Editor Core CI shard optimization — 2026-12-17

## Change

The Editor Core workflow now runs coverage-checked layout suites in 11 shards. The PARTIAL Inspector matrix is split across eight batches. Within each Inspector batch, registry types use a snake assignment so early and late registry families are mixed across the same runners. The workflow contract tests verify full layout and Inspector-type coverage with no duplicate or omitted tests.

Commits on `v2/foundation`:

- `79a9aa75b6c2b1a2e0f967b7a6b747e02196caf4` — split slow layout shards.
- `c1008cf9daf38bdae7d146ba7c513e290678d368` — update the expected matrix size in the workflow test.
- `12188fbac338a1ca87da3292ae4983feef5eb8a0` — split the Inspector matrix into eight batches and add the 11-shard coverage check.
- `47a7dd42c366010f2753073e2aed6a02795bce4e` — balance Inspector type families across batches.

## Exact-SHA results

- Before: [Editor Core run #4393](https://github.com/sanci9517/sanci9517/actions/runs/50055616509), commit `b54cb10dfd788a5a59e1a8466175f59f12874f05`, SUCCESS. Wall time 20:07; four layout shards took 20:02, 18:39, 14:57 and 13:01. The main Editor Core job took 8:41.
- After: [Editor Core run #4397](https://github.com/sanci9517/sanci9517/actions/runs/50065937811), commit `47a7dd42c366010f2753073e2aed6a02795bce4e`, SUCCESS. Wall time 15:30; all 11 layout shards and the main Editor Core job passed. The slowest shard took 15:25; the other three slow shards took 12:41, 11:47 and 2:38. Seven shards completed within 2:43. The main Editor Core job took 8:38.
- Wall-time reduction: 4:37 (about 23%) against the measured successful baseline. The slowest layout shard also dropped from 20:02 to 15:25.
- The new commit’s Twitch Integration Check passed in 4:08. F0 is path-filtered and was not triggered by this test/workflow-only commit; its previous exact-SHA result for `12188fb` was SUCCESS.
- Local checks on the final workflow changes: workflow artifact contract 6/6, Linux subreaper/shard contract 6/6, all 11 layout dry-runs, YAML parse, `git diff --check`, and full Editor suite 730/730 PASS.
- Plan integrity follow-up: the initial documentation commit exposed the canonical plan at 50,717 bytes against its `<50,000` guard. Two historical release summaries were condensed while preserving their key results and existing detailed evidence links. The canonical plan is now 49,067 bytes; `tests/plan-contract.test.py` passes 22/22, `scripts/plan_contract.py` passes, and the 396-feature traceability check passes.
- The interim Editor Core runs #4394–#4396 were cancelled as superseded while the shard definition was being corrected; they are not counted as verification.

## Runtime and scope

The change affects only `.github/workflows/**` and `tests/**`; it does not change Worker runtime source or D1/R2 state. No Worker deployment was triggered. Read-only Wrangler production status reports deployment `ecea559e-3c48-4cee-b6f6-3029bf368ffc`, Worker version `ce03c351-f658-4a2e-aa75-ec755dea3e65` at 100%; `/api/health` returned HTTP 200. No change to D-06, EDT-043, 77.44.7.D, or Editor acceptance status is implied: they remain OPEN / NOT CERTIFIED.
