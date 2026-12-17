# Editor Core CI dependency and browser cache

## Finding

On exact source commit `c0f2a405b3ae6f48564154ef728371ec7ba1b881`, Editor Core run `49971450951` passed. The layout matrix runs four shards, while shard 0 contains the single exhaustive PARTIAL Inspector browser test. The workflow previously downloaded npm packages and Playwright Chromium afresh in both the core job and each layout shard.

## Change

Both Editor Core jobs now enable the `setup-node` npm cache keyed by `package-lock.json`. Both restore/save the Playwright browser directory using `actions/cache@v4` with a key tied to the same lockfile, before installing Chromium. The Chromium installation and all browser assertions remain in place; this change does not reduce test coverage or alter runtime files.

## Validation and measurement status

- `node --test tests/workflow-artifact-retention.test.mjs` — **5/5 PASS**, including checks for cache paths, lockfile keys, and restore-before-install order.
- PyYAML parse of `.github/workflows/editor-core-test.yml` — **PASS**.
- `git diff --check` — **PASS**.
- Hosted runtime measurement — **PENDING**. No duplicate workflow was dispatched. The next normal Editor Core run will show cache hit behavior and whether startup time improves; this evidence does not claim a measured reduction yet.

This is workflow/test/evidence-only. It does not change the Worker or require a deployment.
