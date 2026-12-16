# Editor browser CI sharding evidence

## Baseline

The exact-SHA Editor Core workflow run `49875091070` passed before this change. Its `editor-core` job took about 81 minutes. The serial `Run Editor browser layout regression` step took about 72 minutes across 101 layout browser-test files and the two preview browser-test files.

The longest individual file was `editor-inspector-partial-types.test.js` at about 27 minutes. Other slow files included `editor-inspector-visual-effects-partial-types.test.js` (~7 minutes), `editor-inspector-background-image-partial-types.test.js` (~5.6 minutes), and `editor-workspace-appearance.test.js` (~5.2 minutes). These durations are read from the completed GitHub Actions job log; they are rounded.

## Change

Run the same package-manifest browser coverage in three independent GitHub-hosted jobs. Shard 0 runs the 27-minute partial-types suite alone plus both preview suites; shards 1 and 2 each run 50 layout suites. Each test file still runs in its own Node process with test concurrency set to one and Linux child-process reaping enabled. The shard runner rejects missing, duplicate, or extra tests by comparing the shard manifest to both package scripts before it starts a browser.

The serial layout step was removed from the core job. The core workflow still runs its other checks. Failure screenshots remain failure-only with seven-day retention; each shard uses its own artifact name.

## Expected effect and verification limits

Based on the previous per-file durations, the three browser jobs are expected to finish in roughly 28–32 minutes, including Chromium and dependency setup, versus about 72 minutes for the former serial browser step. The Editor Core workflow should therefore fall from about 81 minutes to roughly 28–32 minutes, subject to runner queue time and machine variation. This is an estimate, not a measured post-change result.

Local checks verify exact manifest coverage, shard selection, test-process isolation arguments, workflow structure, and YAML/JSON syntax. The full browser suites have not been rerun locally because their measured baseline is about 72 minutes; confirm the actual runtime and all three shard results in the post-change GitHub Actions run before treating the performance estimate as measured.
