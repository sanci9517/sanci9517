# D-06 Rive runtime follow-up — 2026-12-26

## Scope and status

This closes the earlier Rive runtime/security spike as an implementation candidate. It does **not** close D-06, certify EDT-040/QA-005, or replace exact-commit CI, production asset-hash/deployment verification, and owner acceptance. No D1 migration or production data write is part of this block.

## Implemented contract

- Rive is a dedicated leaf Page Model node with typed media selection, an exact state-machine name, an accessible name, and a bounded frame-ratio selector. The Media palette exposes the node; Save remains a draft operation.
- `.riv` uploads are limited to 4 MiB, must have the RIVE signature, must use the `.riv` extension, and are stored as `application/octet-stream`. The parser runs in the pinned browser runtime; malformed or unsupported files enter a static unavailable state. This is signature/size admission, not server-side full Rive parsing.
- Publication gives `application/octet-stream` only to a valid, versioned Rive node whose `assetId` and state-machine name pass authored-content validation. Generic references, other media roles, foreign sites, drafts, hidden/detached published references, and unreferenced assets do not receive public media delivery.
- The runtime is pinned to `@rive-app/canvas-lite` 2.61.0, lazy-loaded from the same origin with SHA-256 SRI. Its primary and fallback WASM are same-origin assets. Rive asset CDN, external asset callbacks, automatic events, and autoplay are disabled. Mounting is capped at two nodes; playback needs an explicit button action and stops on page hide, reduced motion, offscreen state, or renderer cleanup.
- Creator Editor CSP permits WASM evaluation and the same-origin `/assets/` runtime/WASM path while keeping script and connection origins constrained. The browser test uses the real tenant media path and the same path-limited policy.

## License and asset identities

The vendored runtime package includes its MIT license at `public/assets/vendor/rive-canvas-lite-2.61.0/LICENSE.md` (SHA-256 `8a1efa755d19446b51a18e1c15f6308728da0b36283c4d38050698ad6954b69a`). The test fixture is Rive's MIT `js/examples/_frameworks/nested_inputs/assets/runtime_nested_inputs.riv` fixture with source and license noted in `tests/fixtures/rive/NOTICE.md`.

| Asset | SHA-256 |
| --- | --- |
| patched `rive.js` | `4108cca40994dc8273b60abee51000406df2be420579088219862d0e3d996356` |
| `rive.wasm` | `d02a30301e387a493f4408d27464ae2ccfe3821b67cf8484614380fd2ebdda5d` |
| `rive_fallback.wasm` | `366214ba2ba68c9f36ce275f139994556ea0a950e17282ce4e68f504138f762d` |
| state-machine fixture | `9dc01b9e224ff551d6974810ffa3da6b9b8e68ccb96b052a92d97f07b95f6cfc` |

## Local verification

- `npm run test:editor`: **863/863 PASS**.
- `npm run test:media`: **162/162 PASS**.
- `npm run typecheck`: PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **30/30 PASS**.
- `public/editor-v2/tests/rive-vector.test.js`: **2/2 PASS**.
- `tests/creator-editor-csp.test.js`: **1/1 PASS**.
- `tests/browser/rive-vector-runtime.test.mjs`: Chromium **1/1 PASS**, Firefox **1/1 PASS**. Both load the actual state-machine fixture and local WASM under the path-limited CSP; explicit start/pause, reduced-motion stop/disable, corrupted Rive fail-closed state, same-origin-only requests, and renderer cleanup are covered.
- Local WebKit launch was unavailable because this host lacks `libgtk-4`, `libgraphene`, `libharfbuzz-icu`, `libmanette`, `libhyphen`, and `libGLESv2`. The exact CI workflow installs Playwright browser dependencies and runs the new test on WebKit; that result is still a gate.
- Pre-deploy production D1 check used only Cloudflare D1 `SELECT`s: 81 applied migrations, 2 sites, 45 pages, 47 media records; all four statements reported `changed_db=false`, `rows_written=0`, and database size 27,197,440 bytes. The table-name check also reported zero writes. D1 Insights showed 132,468 rows read and 760 rows written since 2026-12-25 00:00 UTC, below the included 5M-read/100k-write daily limits. No migration is part of this release.
- `git diff --check`: PASS.

## Release status

## Release and CI follow-up

- The Rive runtime commit `6b4f4b0f5d3bf8f85b45428a3f173a89ed199122` is deployed at 100% as Worker version `4ac0934f-c243-4e09-bde2-33c3781beabe`, deployment `34765f33-861a-4a49-b1e5-da4b30494274` (2026-12-26 08:39:20 UTC). The exact-source Worker smoke workflow `51922949087` passed health HTTP 200 and all changed public source SHA-256 checks.
- Test-only follow-up `d35f26946c3efc075cc6a96ac2e93096731d4b45` seeds the Rive media row in the broad authored-widget publication fixture. `dcb5728e5e79ad45282092f17670f650e1008dec` also updates the Media palette count to 11 and asserts the Rive palette entry is enabled. Targeted `tests/f0-3-route-integration.test.js` is **46/46 PASS** and `tests/browser/editor-element-insertion.test.js` is **12/12 PASS** locally.
- Exact-source CI on `dcb5728e5e79ad45282092f17670f650e1008dec`: Editor Core run `51925533837` **17/17 jobs PASS**, including Creator interaction states, Rive runtime in Chromium/Firefox/WebKit, and real Worker media upload using isolated D1/R2. F0 baseline `51925533841`, Twitch Integration `51925533846`, canonical plan `51925533848`, and active-point audit `51925533810` all **PASS**.
- D1 preflight above remains SELECT-only; this release has no schema migration or production data write.

## Remaining acceptance gates

1. Current-source manual Creator acceptance for create/upload/select/save/reload, draft isolation, publish gating, accessible controls, reduced motion, desktop/mobile frame ratio, and a second tenant's denial. Keep Save and Publish separate. The owner deferred this manual Rive acceptance to a later turn.

Until those checks pass, D-06 remains OPEN / NOT CERTIFIED.

## Test-only keyboard acceptance follow-up (2026-12-30)

The actual browser regression now focuses the native Rive playback button, starts the state machine with Enter, pauses it with Space, and separately retains click start plus the reduced-motion stop/disable negative assertion. `node --test --test-concurrency=1 tests/browser/rive-vector-runtime.test.mjs` passed **2/2** on the current integrated runtime source. This follow-up changes test coverage and evidence only; it makes no product/runtime change and does not constitute hosted CI, a new deployment, physical-device verification, or the deferred owner acceptance. D-06 and the full Editor remain OPEN / NOT CERTIFIED.
