# 48.A current runtime, schema, CI and Admin review (2026-12-19)

## Repository and release state

- Repository: `sanci9517/sanci9517`, public; default branch `v2/foundation`.
- Remote branch head observed: `96f5a64b9db97ebbedc47b4e9655e4ab91924d449`; the local checkout matched and had no tracked edits before this review. Existing untracked work files were preserved.
- Active ruleset `Only v2/foundation development` permits updates only to `refs/heads/v2/foundation`, rejects non-fast-forward updates, and has no bypass actors.
- Current production deployment: `7156ead4-6382-495d-a6ea-1d175a311e71`; Worker version `57df6362-8a11-49b4-944b-16e26a37f4ca`, 100% traffic. Runtime source commit remains `3fcd572650953ab7ec5a815578b172b987fe7237`; the branch's newer commits are evidence-only.
- Production `/api/health` returned HTTP 200, `ok=true`, version `2.0.0`.
- Exact-SHA workflows for runtime source `3fcd572650953ab7ec5a815578b172b987fe7237`: Editor Core Test `50513825327`, F0 baseline `50513825277`, Twitch Integration Check `50513825334`, and Production Worker source smoke `50513825287` — all completed successfully.

## Production schema readback

Cloudflare D1 Studio used read-only statements only. `d1_migrations` has `id`, `name`, and `applied_at`; the latest recorded migration is `0078_media_asset_caption.sql` (ledger ID 80). The live schema contains the Editor and Admin preference tables. The migration listing recorded zero written rows. No migration or data change was needed or performed.

## Current user-flow checks

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 --test-name-pattern='registration, isolation' tests/browser/creator-workspace.test.mjs` — **1/1 PASS** in 183.8 s; two Creator registration/isolation/revocation/rollback in local Worker + D1/R2 + Chromium. This does not write production data.
- `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:admin-home:browser` — **5/5 PASS**; mobile Home navigation, theme persistence, role-aware search and visible capability boundary.
- `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/admin-shell.test.js` — **13/13 PASS**; shared navigation, role filtering, keyboard search, history, responsive drawer, and account/workspace theme preferences.
- The W13-01 case in `creator-workspace.test.mjs` verifies immediate Save→bound Preview at the saved revision, popup-blocked recovery, unpublished public-route behavior and stale binding rejection with 409. The full two-Creator test passed in this review; it still does not recreate the original owner-reported one-time manual 409.
- `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-public-parity-compare.test.js tests/browser/editor-design-audit.test.js` — **3/3 PASS**; separate bound-draft preview, read-only geometry report, stale-page response rejection, and Design Audit navigation without Page Model writes.
- `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-creator-widgets.test.js tests/browser/editor-layout.test.js tests/browser/editor-responsive-layout.test.js tests/browser/sanci-schedule-fallback.test.js` — **12/12 PASS**; W8-01 sponsor controls, W12-01 narrow Editor shell at 200% zoom, W2-04 text clipping/clamp Save→Publish parity and W15-01 inherited Schedule color contrast.
- `node --experimental-vm-modules --test public/editor-v2/tests/visual-effects.test.js` — **12/12 PASS**; typed responsive styling and text presentation contracts.
- `git diff --check` — **PASS**.

## Remaining blocker and next verification

The original QA-18 W13-01 manual report is a one-time HTTP 409 immediately after Save followed by Preview; the report did not capture a confirmed cause. Current browser automation passes the ordinary save→version-bound preview path and deliberately rejects an outdated preview binding with 409. This does not establish the cause or reproduce the original physical/manual event. Do not weaken stale-revision checks or alter Save/Publish behavior without a reproduced defect.

The QA-18 W2-03 historical geometry comparison also remains unclassified: the original v102 page/viewport snapshot was not present in the current checkout or available attachment directory during this review. The clean-snapshot automation prevents comparing different saved states, but cannot explain the ten historical measurements without their original input.

**Owner evidence needed:** on a signed-in Creator draft, make a harmless edit, choose **Mentés és előnézet**, and report whether the preview opens or returns 409. If it fails, record only the displayed error, approximate time, and whether the draft remains saved; do not publish for this check. To classify W2-03, attach the original v102 page and viewport snapshot used for the ten measurements. Also complete the already-open physical Android/iOS safe-area and keyboard/IME checks. Until these checks and the full D-06 matrix are closed, W13-01, W2-03, D-06, `77.44.7.D`, and the overall Visual Editor remain **OPEN / NOT CERTIFIED**.

No runtime changes, deployments, D1 writes, R2 operations, new dependencies, or cost-bearing services were introduced in this review.
