# D-06 exact CI investigation — 2026-12-31

## Scope and current state

This evidence records the test-harness correction supporting the A11Y-05 rejected video-control choice recovery. It does not change application behavior, the production Worker, D1, or R2. The canonical `77.44 / WEB-011 → 77.44.7.D` acceptance remains OPEN / NOT CERTIFIED.

Runtime candidate `bb0d449d21434eb7bc2bd42c96d4e1a0addb9cdb` remains deployed on Worker deployment `1d93bcd5-e949-452e-a45a-ccdabbbd379a`, version `f303c6b2-98e4-434f-8739-3694d7384551` at 100% traffic. `/api/health` returned HTTP 200. No deployment was started for these test and evidence changes.

## Exact hosted workflow diagnosis

GitHub Editor Core workflow `52940881852` for `bb0d449d` completed with one failed job, `Editor layout shard 0` (`163912103342`). Its layer-reference inventory case expected no API calls from local-only pagination and filtering controls, but observed one `PUT` to `/api/admin/editor/preferences`. The failure was at the final request assertion in `tests/browser/editor-layer-tree-persistence.test.js`; other cases in the shard passed.

The existing test correction in `9aca4b6c9fb3719a4ca37c594c875adb08005269` drains the setup-time account preference debounce before installing that request listener. It waits for network idle, waits longer than the 250 ms debounce, and waits for network idle again. It retains the original assertion that pagination/search/clear make no account preference writes.

The shard 1 job in the latest attempt (`163912103400`) completed successfully. Its `editor-style-copy.test.js` case did not time out in that attempt. To investigate the reported style-preset timeout without changing expected behavior, the exact file was run locally twice: baseline **1/1 PASS**, immediate targeted retry **1/1 PASS**. No style-copy source or assertion was changed.

## Local checks

- `node --test --test-concurrency=1 tests/browser/editor-layer-tree-persistence.test.js` — **30/30 PASS**.
- `node --test --test-name-pattern='layer reference inventory bounds large results to forty visible rows and searches all verified references' tests/browser/editor-layer-tree-persistence.test.js` — **3/3 PASS** across three sequential repetitions.
- `node --test --test-concurrency=1 tests/browser/editor-style-copy.test.js` — baseline **1/1 PASS**, immediate retry **1/1 PASS**.
- `git diff --check` — **PASS** before the recorded commits.

## Hosted checks and limits

For `bb0d449d`, Canonical Plan, Plan Active Point Audit, F0, Worker source smoke, and Twitch Integration completed successfully. Editor Core failed only in shard 0 because the setup-time preference debounce raced the request listener. Commit `9aca4b6c` was test-only and used `[skip ci]`; the corrected test tree was then checked on exact SHA `b6dbe55c8737bc39fd53bf947a518b95303cb673`.

All four hosted workflows for `b6dbe55c` completed successfully: Canonical Creator Platform Plan `52947031162`, F0 baseline checks `52947031167`, Editor Core Test `52947031130`, and Twitch Integration Check `52947031245`. Editor Core passed all 16 layout shards and its native Firefox/WebKit motion job. The corrected layer-reference inventory test passed in shard 0; the style-copy test passed in shard 1. Twitch Integration completed its Worker/D1 integration checks. These are CI results, not an owner manual acceptance.

The Worker was not redeployed for the test/evidence commits. A fresh read-only deployment-list check returned deployment `1d93bcd5-e949-452e-a45a-ccdabbbd379a`, version `f303c6b2-98e4-434f-8739-3694d7384551` at 100%; a direct GET to `/api/health` returned HTTP 200. No production D1/R2 changes were made.

The separate working-tree CSS and page-load-race candidates passed their targeted local Chromium tests (viewport 1/1; page-selection guard 10/10). Those candidate bytes are not part of `b6dbe55c` or its hosted runs; exact-SHA CI, deployment, and physical retest remain pending.

The canonical `77.44 / WEB-011 → 77.44.7.D` acceptance remains OPEN / NOT CERTIFIED. This test-harness correction and its green exact-SHA CI do not close D-06 or certify full Visual Editor acceptance.

Production D1/R2 was not changed. No manual result beyond the owner-provided D-06 evidence is claimed here; full D-06 acceptance remains open.
