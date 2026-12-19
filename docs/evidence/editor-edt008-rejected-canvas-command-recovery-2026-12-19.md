# EDT-008 — Rejected Canvas drag command recovery — 2026-12-19

## Scope

This test-only slice covers the negative command-failure case in the EDT-008 Canvas drag contract. It does not certify native drag at reduced zoom, touch movement, or EDT-008/D-06 as a whole.

## Acceptance evidence

At source commit `a411c103c1ac800f56b5e6a86d166b69d9f9a9ac`, the Chromium test `tests/browser/editor-canvas-alignment.test.js` creates a transient drag preview with a very large but finite pointer coordinate. The canonical `responsive.set` validator rejects the resulting CSS value. The test verifies that the Editor reports the validation error, rerenders the Canvas from its unchanged Page Model, sends no Save request, and leaves the published snapshot unchanged. This confirms the existing command error handler does not leave a false final Canvas position.

The exact test command passed **1/1**:

```sh
CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-canvas-alignment.test.js
```

Additional checks passed: `npm run typecheck`, canonical plan and plan contract, feature traceability rebuild plus `--check`, migration safety gate, and `node --test tests/editor-public-asset-cache-bust.test.js` (**19/19**). The traceability fingerprint for the changed browser test was regenerated.

The exact-SHA GitHub Actions run for `a411c103c1ac800f56b5e6a86d166b69d9f9a9ac` finished with **17 SUCCESS** checks, including `editor-core`, all 12 Editor layout shards and `twitch-integration`; the Twitch deployment check was **SKIPPED** for this test-only commit. Layout shard 4's first run hit an unrelated countdown validation assertion at 390 px / Europe-Budapest. The countdown browser test passed locally **2/2**, then the exact failed shard rerun passed, so no product change was needed for that transient failure.

No runtime source changed; there was no deployment or production data operation. The existing production Worker remained untouched. Full two-tenant/device acceptance, the reduced-zoom native pointer case, and the overall `77.44.7.D` / D-06 acceptance remain OPEN / NOT CERTIFIED.
