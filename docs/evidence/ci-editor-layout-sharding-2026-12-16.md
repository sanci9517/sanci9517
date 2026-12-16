# Editor browser CI sharding evidence

## Baseline

The exact-SHA Editor Core workflow run `49875091070` passed before this change. Its `editor-core` job took about 81 minutes. The serial `Run Editor browser layout regression` step took about 72 minutes across 101 layout browser-test files and the two preview browser-test files.

The longest individual file was `editor-inspector-partial-types.test.js` at about 27 minutes. Other slow files included `editor-inspector-visual-effects-partial-types.test.js` (~7 minutes), `editor-inspector-background-image-partial-types.test.js` (~5.6 minutes), and `editor-workspace-appearance.test.js` (~5.2 minutes). These durations are read from the completed GitHub Actions job log; they are rounded.

## Change

The first change ran the same package-manifest browser coverage in three independent GitHub-hosted jobs. Shard 0 ran the 27-minute partial-types suite and both preview suites; shards 1 and 2 each ran 50 layout suites. Each test file still ran in its own Node process with test concurrency set to one and Linux child-process reaping enabled. The shard runner rejects missing, duplicate, or extra tests by comparing the shard manifest to both package scripts before it starts a browser.

The serial layout step was removed from the core job. The core workflow still runs its other checks. Failure screenshots remain failure-only with seven-day retention; each shard uses its own artifact name.

## Expected effect and verification limits

The first post-change workflow, run `49895332111` on commit `910278600fb4256252ac4cec4185b99984f633a8`, passed all four jobs. Its `editor-core` job took 10m31s. The layout shards took 35m35s, 27m8s, and 28m19s; the run completed in about 35m40s overall. Against the 81m15s baseline, that is about 45m35s faster (56%). The layout portion fell from about 72 minutes to 35m35s (about 51% faster). The largest shard exceeded the other shards because the isolated long partial-types suite was still followed by the two preview suites.

A follow-up change moves those two preview suites into their own fourth shard, so no work follows the 27-minute matrix suite in shard 0. Its hosted result is pending. If that suite remains near its measured baseline, the workflow should finish around 28–30 minutes, subject to runner queue time and machine variation.

Local checks verify exact manifest coverage, shard selection, test-process isolation arguments, workflow structure, and YAML/JSON syntax. The first three-shard change is verified by the successful hosted workflow above. The four-shard follow-up still needs a successful GitHub Actions run before its expected additional improvement can be treated as measured.
