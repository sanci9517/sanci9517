# Editor Core browser shard rebalance

## Measured baseline

GitHub Actions Editor Core run `49971450951` passed on source `c0f2a405b3ae6f48564154ef728371ec7ba1b881`. Its isolated all-PARTIAL Inspector test took `1,268,841 ms` (21m 09s) on shard 0. The remaining 100 layout suites took about `2,472 s` combined across shards 1 and 2, while shard 3 contained only two short preview suites. The layout assignments were therefore substantially uneven by elapsed time.

## Change

The PARTIAL Inspector matrix now partitions the current 73 eligible element types into four balanced batches (19, 18, 18, 18). The test still exercises every assigned type through the full existing Inspector, responsive, Save/reload, Publish, Undo/Redo, visibility, hover and keyboard-focus assertions. A contract test proves the four batches cover every eligible type once with no overlap.

The 100 other layout suites were reassigned using their elapsed durations from the same exact-SHA workflow logs. Each new shard is estimated at approximately `935 s` (15m 35s) including an even share of the former long test, plus the small preview workload. That is an estimated reduction of about 26% in the layout critical path; it is not yet a hosted measurement.

## Local checks

- `python3 tests/run-with-linux-subreaper.test.py` — **5/5 PASS**, including exact manifest coverage and all four dry-run commands.
- `node --test tests/workflow-artifact-retention.test.mjs` — **6/6 PASS**, including balanced PARTIAL-type coverage.
- `CHROMIUM_PATH=/usr/bin/chromium EDITOR_PARTIAL_TYPE_SHARD=0 python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-inspector-partial-types.test.js` — **1/1 PASS**, batch 0 covers 19 of 73 eligible types in `420,509 ms` on this local environment.
- PARTIAL type batches 0 and 1 have now run locally; batches 2 and 3 have not. Exact element coverage across all four partitions is validated by the partition contract.
- `git diff --check` — **PASS**.

## Follow-up local shard verification

- After commit `ce0e49f31a09b460552c04b7ee06e7b6d8499314`, `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-editor-layout-shard.py --shard 1` completed **PASS**: all 24 assigned layout test files, the 18-type Inspector batch, and the assigned preview test passed. The two exhaustive browser matrices took `537,609 ms` (background image across all eligible types) and `359,014 ms` (the shard's 18-type Inspector batch) locally. The complete shard took about 24 minutes on this local environment; this is validation, not a hosted CI timing measurement.
- The sharded commit has no GitHub push workflow run yet (`workflow_runs=[]` for exact SHA `ce0e49f31a09b460552c04b7ee06e7b6d8499314`), because it follows the documented `[skip ci]` test-harness convention. Hosted critical-path timing remains unverified until the next normal Editor Core CI run.

This changes only browser-test orchestration and test code. It does not change application runtime files or require a Worker deployment. The hosted timing effect will be measured on the next normal Editor Core run; no duplicate workflow was dispatched.
