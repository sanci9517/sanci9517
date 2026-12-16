# Editor browser CI sharding evidence

## Baseline

The exact-SHA Editor Core workflow run `49875091070` passed before this change. Its `editor-core` job took about 81 minutes. The serial `Run Editor browser layout regression` step took about 72 minutes across 101 layout browser-test files and the two preview browser-test files.

The longest individual file was `editor-inspector-partial-types.test.js` at about 27 minutes. Other slow files included `editor-inspector-visual-effects-partial-types.test.js` (~7 minutes), `editor-inspector-background-image-partial-types.test.js` (~5.6 minutes), and `editor-workspace-appearance.test.js` (~5.2 minutes). These durations are read from the completed GitHub Actions job log; they are rounded.

## Change

The same package-manifest browser coverage now runs in four independent GitHub-hosted jobs. Shard 0 runs the long partial-types suite alone; shards 1 and 2 each run 50 layout suites; shard 3 runs the two preview suites. Each test file still runs in its own Node process with test concurrency set to one and Linux child-process reaping enabled. The shard runner rejects missing, duplicate, or extra tests by comparing the shard manifest to both package scripts before it starts a browser.

The serial layout step was removed from the core job. The core workflow still runs its other checks. Failure screenshots remain failure-only with seven-day retention; each shard uses its own artifact name.

## Measured result

The first post-change workflow, run `49895332111` on commit `910278600fb4256252ac4cec4185b99984f633a8`, passed its core job and all three layout shards. Its `editor-core` job took 10m31s. The layout shards took 35m35s, 27m8s, and 28m19s; the run completed in about 35m40s overall. Against the 81m15s baseline, that is about 45m35s faster (56%). The layout portion fell from about 72 minutes to 35m35s (about 51% faster).

The four-shard workflow passed on commit `0a773898c6c8c963364e7110ba5014ac7092f140` in run `49902971295`. The core job took 8m37s; layout shard 0 took 28m16s, shard 2 took 20m49s, and the preview shard 3 took 1m. Shard 1 had one transient failure in `editor-countdown.test.js` (mobile, Europe/Budapest: expected `aria-expanded="true"`, received `null`); that shard passed on its isolated retry in 19m48s. All test coverage passed across the completed run and retry.

The ordinary four-shard critical path was 28m16s, determined by shard 0, compared with the 81m15s baseline: an estimated repeat-run saving of about 53 minutes (65%). The run's final success arrived later because GitHub reran the one transiently failing shard. The first and four-shard runs both preserve the same test manifests and isolation, so there is no coverage reduction.

Local checks verify exact manifest coverage, shard selection, test-process isolation arguments, workflow structure, and YAML/JSON syntax. The hosted four-shard run and isolated retry both passed. GitHub emitted a non-blocking Node.js 20 deprecation warning for the v4 Actions (`checkout`, `setup-node`, `upload-artifact`); updating these action versions is a separate maintenance item and was not part of this timing change.
