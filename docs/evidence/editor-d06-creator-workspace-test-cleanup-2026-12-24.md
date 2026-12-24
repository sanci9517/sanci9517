# D-06 — Creator workspace Chromium/Miniflare teardown regression (2026-12-24)

## Change

`tests/browser/creator-workspace.test.mjs` now closes Chromium before disposing the Miniflare Worker/D1 bindings used by its request routes. The previous independent cleanup hooks left both processes active with no test result; the same ordering defect and combined-cleanup repair were already confirmed in the neighboring Creator page-lifecycle test.

## Verification

- Project CI-style command, each **1/1 PASS**:
  - `python3 scripts/run-with-linux-subreaper.py node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — 235.3 seconds.
  - The same command with `tests/browser/creator-editor-selected-media.test.mjs` — 23.8 seconds.
  - The same command with `tests/browser/creator-media-rights-publication.test.mjs` — 67.1 seconds.
- The three synthetic Worker/D1/R2 and Chromium runs cover Creator registration/login, tenant isolation, selected-media replacement and MED-10 publication guards. They did not solve or bypass a live Turnstile challenge and did not access production data.
- `git diff --check` — PASS.

This changes only test teardown. No Worker runtime, production D1/R2 state, published content or credentials changed. No Worker deployment was needed. The test-only commit uses the repository's `[skip ci]` rule; the successful local run is not reported as hosted CI. D-06 and the Visual Editor remain **OPEN / NOT CERTIFIED**.
