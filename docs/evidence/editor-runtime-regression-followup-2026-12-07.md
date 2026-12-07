# Editor layout regression batch — 2026-12-07

## Scope

Follow-up for the Editor browser/layout runtime release in `8a79ca34adf6e08a733f45641746a9480523024d`. The exact-SHA GitHub run exposed test fixtures that still expected the previous public cache-bust token (`20261206-image-figure-v1`). The affected runtime references correctly use `20261207-editor-fix-batch-v1`; this follow-up updates the assertions only. It does not change Worker runtime behavior or claim completion of D-06.

## Verification

- `npm run test:editor` — PASS, 61/61 test files.
- `npm run test:web013` — PASS, 101/101 tests.
- `tests/browser/editor-structured-content.test.js` — PASS, 9/9 tests, including Save/Publish and desktop/mobile lifecycle coverage.
- Focused cache-key/admin/static-shell contract tests — PASS, 19/19 tests.
- `python3 scripts/check-canonical-plan.py` — PASS, one 13-file canonical master, 396 mappings; acceptance remains NOT CERTIFIED.
- `python3 scripts/audit-active-plan-point.py` — PASS, cursor remains `77.44.7.D`.
- `python3 scripts/build-feature-traceability.py --check` — PASS, 396/396 mappings.
- `python3 tests/plan-contract.test.py` — PASS, 17/17.
- `git diff --check` — PASS.
- Earlier runtime-release checks for `8a79ca34`: `npm run typecheck` and `npm run deploy:safe -- --dry-run` passed; the deployment dry run did not deploy.

## Exact-SHA CI and production

- Exact-SHA GitHub CI on `8a79ca34`: Canonical Plan Active Point, Canonical Creator Platform Plan, Twitch Integration, and Production Worker Source Smoke passed. F0 baseline (`47775264600`) and Editor Core (`47775264655`) failed on stale cache-key expectations; the locally updated fixture assertions now pass in the focused tests above. No `[skip ci]` follow-up workflow is claimed as a hosted pass.
- After the remote branch advanced with Twitch runtime commits, exact-SHA Editor Core on `3f2e1c7ea0f5907c3eb7a37ffcbbb47c8d34d7a4` (`47778614727`) passed its unit, typecheck, Forms, D1, R2, and SANCI showcase steps; its 99-file browser-layout step failed only in `structured Inspector editing survives Save, Publish and public interaction on desktop and mobile` because that fixture still requested the old `/editor-v2/app.js?v=20261206-image-figure-v1` URL. The fixture is updated in this follow-up. The 9/9 local browser run after merging the newest remote runtime source passed.
- Cloudflare deployment `83443308-294f-40e3-8b49-8ad09cb0856f`, created `2026-12-07T07:52:16Z`, routes 100% to Worker version `551d5df9-1476-4004-98e1-96709fd2dea4` (version 4440). The exact-SHA Production Worker Source Smoke (`47775264604`, job `146480911523`) passed at `07:52:29Z`: `/api/health` HTTP 200 and all changed public asset SHA-256 values match the `8a79ca34` source.
- Production D1 preflight for that runtime release used SELECT-only queries: 0 rows written, 0 changes, `changed_db=false`. No R2 mutation or new paid service was used.
- This evidence/test-only follow-up is not a Worker deploy. Save remains separate from Publish.

## Canonical status

The current plan cursor remains `77.44.7.D`. D-06, D-01–D-07, the full D block, full Twitch Management acceptance, and Visual Editor acceptance remain OPEN / NOT CERTIFIED. Manual and physical Editor acceptance remains deferred until the complete planned Editor scope.
