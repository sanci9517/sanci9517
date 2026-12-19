# D-06 release preflight — 2026-12-19

**Target:** public `sanci9517/sanci9517`, branch `v2/foundation`  
**Remote base:** `122f45dee29fab7f74337fc74af5adf8fec19743`  
**Preflight candidate:** `2fe5656d35ff62b3fc2f6f5a4c25e4d706889d19`

## Local release checks

- PASS — `npm run typecheck`.
- PASS — `npm run test:editor:publish-guard` (48/48).
- PASS — `npm run deploy:safe -- --dry-run`; the migration safety gate passed, no upload or D1 write occurred, and 553 assets packaged (3326.72 KiB; 722.81 KiB gzip).
- PASS — prior exact-source focused tests for both runtime commits remain valid; no runtime source changed after those tests.
- PASS — `git diff --check`.

## Production preflight

- Latest Worker deployment before this release: `23c0ac3c-dfdd-444b-a3d4-dfbcf041634e`, 100% traffic; deployment `53664f70-17e3-4d3e-ac80-66ef689debb8`.
- Read-only D1 query found latest migration `0078_media_asset_caption.sql`; 5 rows read, 0 written, `changed_db=false`.
- The candidate contains no migration changes. The deploy dry-run and repository gate verified the existing manual migration ledger.

## Release status at preflight

The owner approved this release, including a possible Cloudflare Workers Build minute overage, on 2026-12-19. This document records only pre-push checks. Exact-SHA GitHub Actions, the post-push Worker Build/deployment, production health, and post-deployment checks are pending. It does not certify D-06 or the complete Visual Editor. The approved release will retain the existing Save/Publish boundary and tenant checks.

## Production and CI follow-up

- Runtime release `2fe5656d35ff62b3fc2f6f5a4c25e4d706889d19` was pushed to `v2/foundation` as a normal fast-forward from `122f45dee29fab7f74337fc74af5adf8fec19743`.
- Cloudflare deployment `7c47a0bb-7481-4640-990c-5f067bc8def3` is at 100% on Worker version `722df2d2-0a47-4f93-a772-1524c779b5bd` (#4864), created `2026-12-19T16:10:12Z`.
- Production `/api/health?release=2fe5656d35ff62b3fc2f6f5a4c25e4d706889d19` returned HTTP 200 and `ok:true`. Exact-SHA Production Worker source smoke run `50509163901` succeeded and reported that all checked public source SHA-256 values match.
- Post-release read-only D1 query returned the latest five migration markers through `0078_media_asset_caption.sql`; 5 rows read, 0 written. No migration or R2 operation was performed for this release.
- Initial exact-SHA F0 run `50509163897` failed at `tests/web013-tenant-preview.test.js`: the public Page Model allowlist deliberately omits the private `component` and `detachedBlockVersion` authoring fields, while the assertion required them. The test now explicitly asserts that both fields are absent. `npm run test:web013` passes 163/163 locally.
- Test-only follow-up `7e7fa47147938558359dc862d3c5851b8f5c6c48` was pushed normally. All its exact-SHA workflows passed: F0 `50509595286`, Editor Core `50509595303`, Twitch Integration `50509595274`. On the runtime SHA, Canonical Plan `50509163958`, Active Point Audit `50509163925`, Production Worker source smoke `50509163901`, Twitch Integration `50509163931`, and Editor Core `50509163955` passed; the sole F0 failure was fixed and is green on the latest exact SHA.
- D-06 and complete Visual Editor acceptance remain OPEN / NOT CERTIFIED. This release evidence does not claim otherwise. Worker Build overage was explicitly approved by the owner; Cloudflare Billing Read is unavailable, so actual billed minutes/cost cannot be confirmed here.
