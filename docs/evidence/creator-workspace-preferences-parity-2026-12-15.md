# Creator Admin and Editor preference routing — 2026-12-15

## Change

The shared Creator Admin shell now stores recent routes as canonical, allowlisted Admin identifiers through the signed-in Creator's own site path. Search resolves those entries only to destinations within that Creator workspace. This avoids sending a Creator's preference writes to the operator Admin API and prevents another site from inheriting the recent-route state.

The Visual Editor now maps its account-workspace preference API to a distinct Creator path-bound route. That route uses the existing Creator membership/session SQL fence and stores Editor preferences in `editor_preferences`; it does not mix Editor workspace state with `admin_ui_preferences`. No schema migration, provider mutation, paid service, or production user-data write was introduced.

Runtime commit: `89bf34eb106fc6bddabaaf8e5519d459992193b0` (`fix: isolate Creator workspace preferences`), pushed normally to `v2/foundation`.

## Verification

- `npm run typecheck` — PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-preferences-route.test.js` — 28/28 PASS; includes Creator workspace round-trip, revocation denial, and separation from Admin UI preferences.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/admin-ui-preferences-route.test.js` — 9/9 PASS; includes allowlisted Creator recent route writes and tenant/session fences.
- `node --test tests/editor-public-asset-cache-bust.test.js` — 19/19 PASS.
- `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:admin-shell` — 17/17 PASS, including two-Creator search-history isolation.
- `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — 1/1 PASS; full registration, separate-site data isolation, Editor/browser, revocation, and rollback flow.
- `npm run test:web013:migration-gate` — PASS; safe deploy does not apply D1 migrations.
- `npx wrangler deploy --dry-run --outdir ./work/creator-preferences-dry-run` — PASS; Wrangler read 553 public files.
- `python3 scripts/audit-active-plan-point.py`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/build-feature-traceability.py --check`, and `git diff --check` — PASS; cursor remains `77.44 / WEB-011 -> 77.44.7.D`, functional acceptance remains NOT CERTIFIED.
- Production D1 preflight: `SELECT name FROM d1_migrations ORDER BY name DESC LIMIT 5`; latest applied migration `0075_admin_ui_preferences.sql`; 5 rows read, 0 rows written, 0 changes, `changed_db=false`.

## Release

Cloudflare Worker Build `c13e7e2e-f8a1-4da3-b944-08bd1d799736` completed successfully for the exact runtime commit. Deployment `27608766-bc10-46dd-9d97-01f16669ab29` routes 100% traffic to Worker version `c681a64d-0697-4ea8-8040-374ea3d104dc` (#4821). Production `/api/health` returned HTTP 200. The SHA-256 hashes of the deployed Admin shell and Editor application JavaScript matched the committed source. GitHub Production Worker source smoke, F0 baseline, canonical plan, active-point audit, and Twitch Integration Check all passed for the exact commit.

The exact-SHA [Editor Core Test run 49617930769](https://github.com/sanci9517/sanci9517/actions/runs/49617930769) was still in progress at the end of this block, on `Run Editor browser layout regression`. Its final result is not claimed here. The workflow had not reported a failure; the other exact-SHA workflows listed above completed successfully.

## Acceptance boundary

This is a verified preference-routing increment. It does not certify all Creator Admin features, full Visual Editor acceptance, D-06, or `77.44.7.D`; those remain OPEN / NOT CERTIFIED. The user's later manual feature-by-feature acceptance remains outstanding.
