# D-06 Rive frame-ratio browser regression (2026-12-30)

**Automated slice PASS; EDT-040, 77.44.7.D and D-06 remain PARTIAL / OPEN / NOT CERTIFIED.** This is test-only coverage for the existing Rive ratio control. No runtime, Page Model, database, authored page or published content changed.

## Save / reload / Publish lifecycle regression (2026-12-30)

The full Editor browser fixture now includes the existing self-hosted `runtime-nested-inputs.riv` fixture as a Media Library asset and exercises the production Rive Inspector fields. Chromium verifies that an authored portrait ratio and accessible name appear immediately on the Editor Canvas, are included by draft Save, survive Editor reload, and do not alter the previous public square-ratio/accessible-name snapshot until the separate Publish action. After Publish, the public Canvas exposes the saved portrait ratio and name. The negative pre-Publish assertions ensure Save alone does not publish either value. This does not claim successful playback of a real owner-licensed asset or tenant isolation; those remain manual acceptance.

- `node --test --test-concurrency=1 tests/browser/editor-content-system.test.js`: **2/2 PASS** (Chromium; 321.4 s), including the typed authored content Save/reload/separate Publish route and adjacent repeater regressions.
- `npm run test:editor:rive-browser`: **3/3 PASS** (Chromium), including ratio geometry/invalid ratio fail-closed and runtime interaction/cleanup coverage.
- `python3 tests/plan-contract.test.py`: **22/22 PASS** after regenerating the source fingerprint; `python3 scripts/build-feature-traceability.py --check`: **396/396 PASS**; `git diff --check`: PASS.
- Test-only source SHA-256: `3be7d1067d5505bc372425ab3a8606baf873feb5380de22dab69d4f3d1432e56`. No production Worker runtime or public asset changed. At verification the current deployment was `dc53b480-2faf-47f2-914a-c8616606b643`, version `50a4162e-9f7b-475c-8dd6-263163ab4416` at 100%; `/api/health` returned HTTP 200. No deployment, D1/R2 operation, new service, paid plan or known new cost was incurred by this test/evidence work.

## Contract exercised

The browser mounts the actual `riveHtml` output with the production `element-content.css` and measures rendered canvas geometry at 320px and 280px container widths. The three Inspector values (`square`, `landscape`, `portrait`) resolve to 1:1, 16:9 and 9:16 in the actual DOM. An unsupported `21:1` value renders the visible static unavailable state and has neither an asset mount nor a playback control, so it cannot start Rive or fetch media.

## Verification

- `node --test --test-concurrency=1 tests/browser/rive-vector-runtime.test.mjs` (Chromium): **3/3 PASS**, including the new ratio geometry and fail-closed regression, renderer budget, and existing state-machine / keyboard / reduced-motion / retry / cleanup checks.
- `MOTION_TEST_BROWSER=firefox node --test --test-concurrency=1 tests/browser/rive-vector-runtime.test.mjs`: **3/3 PASS**.
- `MOTION_TEST_BROWSER=webkit ...`: **BLOCKED locally before test execution** because this host lacks Playwright WebKit libraries (`libgtk-4`, `libgraphene`, `libharfbuzz-icu`, `libmanette`, `libhyphen`, `libGLESv2`). The exact hosted Editor Core CI for test commit `1ff0722907ead091e1133d6b5582382bd14a6f49` (run `52724909812`) completed **PASS**; Editor layout shard 14's “Run Firefox and WebKit native motion and local vector acceptance” step completed **PASS**. The CI result is the WebKit proof; local WebKit remains unavailable.
- `node --test public/editor-v2/tests/rive-vector.test.js`: **2/2 PASS**.
- Canonical plan and trace checks: `scripts/check-canonical-plan.py` PASS (13 master parts, 396 mappings; functional acceptance still not certified); `tests/plan-contract.test.py` **22/22 PASS**; `scripts/build-feature-traceability.py --check` PASS (**396/396**); `npm run typecheck` PASS; `git diff --check` PASS.
- Runtime source baseline `3b9e6014f0e7d4281aca24a4b50e5dbdc5e1a240`; Worker runtime, helper and CSS were unchanged. Current Rive runtime SHA-256: `6030f39f399b964c214a8a831e20c7023b1e46c3663d2a167d6c09934a2a79f7`; authored renderer helper SHA-256: `22f363eead49df340275ce24b1b8cd4bf7b51d88d5eafe977c5959fa293f1b20`; CSS SHA-256: `9428c178ad046a81825ba141e16feb5e8eb10465066405aef6481be19c077634`.
- Exact test-SHA workflows for `1ff0722907ead091e1133d6b5582382bd14a6f49`: Editor Core `52724909812`, F0 `52724909715`, and Canonical Creator Platform Plan `52724909679` **PASS**. Twitch Integration `52724909707` was still in progress at that historical readback.
- Follow-up evidence-only commit `f43f6328b390345876ff77d722a2f33f8059ceb8`: Canonical Creator Platform Plan `52727223143`, F0 `52727223107`, Editor Core `52727223159`, and Twitch Integration `52727223111` all completed **PASS**. No runtime source was changed by either evidence commit.

## Release boundary and remaining acceptance

This test/evidence change does not alter the deployed Worker or public assets, so no deployment, D1 preflight, D1 mutation, R2 operation or production content change is required. No new service, paid plan or known cost was introduced. The current manual Creator Rive path (licensed file insert/upload, save/reload, distinct Publish, second-tenant denial, and physical device review) remains a separate owner acceptance gate. D-06 is not closed by this browser regression.
