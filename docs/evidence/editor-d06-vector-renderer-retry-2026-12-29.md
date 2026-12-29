# EDT-042 vector renderer retry — 2026-12-29

## Scope

This scoped implementation adds an explicit recovery action when a Lottie or Rive renderer cannot load its media. It does not complete EDT-042, D-06, or the Visual Editor acceptance.

## Behavior and privacy

- A renderer failure leaves an accessible retry control and a generic status message.
- Retry starts a fresh load attempt only after an explicit click. It does not implicitly play the animation; the reduced-motion path is preserved.
- Successful loading clears the retry state and restores the original control label.
- Attempt tokens prevent stale asynchronous callbacks from overwriting a newer attempt; stale Rive runtimes are cleaned up.
- Diagnostics expose only the static media type (`lottie` or `rive`) and a stable generic code (`SANCI-EDITOR-RENDER-E001`). No asset ID, URL, raw exception, or server-provided message is forwarded. A throwing diagnostic callback is contained.
- Save and Publish remain separate. This recovery flow performs neither operation.

## Local verification

- `node --test tests/browser/lottie-vector-runtime.test.js tests/browser/rive-vector-runtime.test.mjs tests/editor-public-asset-cache-bust.test.js` — 34/34 PASS.
- `MOTION_TEST_BROWSER=firefox node --test --test-concurrency=1 tests/browser/lottie-vector-runtime.test.js tests/browser/rive-vector-runtime.test.mjs` — 2/2 PASS after the assertion correction.
- Local WebKit launch was unavailable because this environment lacks the documented GTK/Graphene/Harfbuzz/GLES system libraries; no package was installed. The hosted Editor Core workflow supplies the WebKit check.
- `npm run test:editor` — 871/871 PASS.
- `npm run typecheck` — PASS.
- `npm run test:web013:migration-gate` — PASS.
- `python3 scripts/build-feature-traceability.py` — PASS; traceability generated.
- `python3 scripts/check-canonical-plan.py` — PASS; 13 master parts and 396 mappings; acceptance remains NOT CERTIFIED.
- `python3 tests/plan-contract.test.py` — 22/22 PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-lottie-vector.test.mjs` — 1/1 PASS.
- `npx wrangler deploy --dry-run` — PASS; 708 files read, no production deployment by this dry-run.
- `git diff --check` — PASS.

## Incremental retry-status improvement

The follow-up keeps the renderer's live status useful during an explicit retry: it announces `Újrapróbálás folyamatban.`, clears the message after successful recovery, and restores the generic unavailable message after another failed attempt. Lottie and Rive share the same behavior; the retry still does not autoplay and Save/Publish are untouched. The tests hold the retry response open to verify the intermediate announcement, then exercise both failed and successful results.

- `node --test tests/browser/lottie-vector-runtime.test.js tests/browser/rive-vector-runtime.test.mjs tests/editor-public-asset-cache-bust.test.js` — 34/34 PASS.
- `MOTION_TEST_BROWSER=firefox node --test --test-concurrency=1 tests/browser/lottie-vector-runtime.test.js tests/browser/rive-vector-runtime.test.mjs` — 2/2 PASS.
- `npm run test:editor` — 871/871 PASS; `npm run typecheck` — PASS.
- Canonical audit and traceability checks — PASS, 396/396; acceptance remains NOT CERTIFIED.
- Production preflight was freshly repeated with SELECT-only D1 query; five migration rows returned, latest 0142, `rows_written=0`. Wrangler dry-run packaged 708 assets and exited 0. No production D1 write/migration or R2 deletion.
- Current code commit, exact-SHA CI, Worker rollout, production health and changed-asset hash verification have not yet been performed for this incremental change.

## Production safety preflight

Production D1 was queried read-only:

```sql
SELECT id,name,applied_at FROM d1_migrations ORDER BY id DESC LIMIT 5;
```

It returned five rows, latest migration `0142`, `rows_written=0`, and `changed_db=false`. No production migration or D1 write was performed. No R2 deletion was performed.

## Exact-SHA CI and release

- Runtime commit: [`7a4c05d492f6392c42bb7aa9b7c973e3f0fa53fd`](https://github.com/sanci9517/sanci9517/commit/7a4c05d492f6392c42bb7aa9b7c973e3f0fa53fd), pushed by normal fast-forward to `v2/foundation`. Its plan audit (`52628838938`), canonical plan (`52628839029`), F0 (`52628839009`), and Worker source smoke (`52628839006`) passed. The Editor workflow (`52628839050`) failed on a Firefox-specific expectation that a generic 503 console line must appear; the runtime regressions themselves passed in that shard. Twitch (`52628838990`) was still running at the last observation.
- Follow-up test-only commit: [`bae604d3c5ce07233675b16997494db06be3c9a0`](https://github.com/sanci9517/sanci9517/commit/bae604d3c5ce07233675b16997494db06be3c9a0). It now asserts that hostile response content does not appear in the browser console, without requiring a browser-specific generic network log. Chromium and Firefox local media regressions pass. Exact-SHA F0 (`52630489743`), Editor Core (`52630489712`), and Twitch (`52630489752`) are all PASS (3/3).
- Worker: `sanci9517-streamer-brand`; automatic deployment `128cf93c-1a0a-4d28-8891-39ffaee6284c`, version `da4aece0-26d9-4cc3-bd2a-e6dbb9420da4` (#5193), 100% traffic.
- `/api/health?release=7a4c05d49` returned HTTP 200 with `{ "ok": true }`.
- A first cached public-asset read returned stale bytes. A cache-bypassed read (`Cache-Control: no-cache`, nonce query) then matched all changed public files to the local SHA-256 values:

| Public asset | SHA-256 |
|---|---|
| `public/editor-v2/app.js` | `15b941bb487aed1f0cd1b431d4981aa96f22432094f834a9f57b60e6fadb0405` |
| `public/assets/page-renderer.js` | `2c1c0545fcc11510704492238eda4a7490fdcdbd84dfe3c757d0ef98d5fad2f5` |
| `public/editor-v2/core/lottie-vector-runtime.js` | `52bb5dacbc07831d54a6c71ce2da25090f51c05990f6c8344f8b3acd6793d6ef` |
| `public/editor-v2/core/rive-runtime.js` | `dc0462906b45d683485218ad32a1ba8ddc8567cd74126721c77ce908804decc8` |

## Acceptance boundary

No manual browser test was performed for this change. The owner deferred the Rive manual retry test. Verify with an authorized Creator account: cause a Lottie/Rive load failure, invoke Retry, confirm a successful retry does not autoplay under reduced motion, then confirm Save/reload behavior and that the public page changes only after a separate Publish. Use a test page and remove or restore the draft afterward. A second tenant must not gain access to the first tenant's media. These remain manual acceptance items; do not record a manual PASS without owner confirmation.

**Status:** scoped automated function and release evidence PASS; EDT-042, `77.44.7.D`, D-06, and full Visual Editor acceptance remain OPEN / NOT CERTIFIED.

No new paid service, plan upgrade, known new spend, or billable overage was introduced by this work.
