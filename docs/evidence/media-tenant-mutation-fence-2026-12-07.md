# Media tenant mutation fence — 2026-12-07

## Scope

`src/routes/admin/media.ts` previously checked the site editor grant at request entry, then performed some writes without checking the same active membership in the D1 write statement. Revoking or downgrading an editor after the initial check could therefore leave a time-of-check/time-of-use window. The change captures the authenticated user and applies `tenantMutationFence(siteId, userId, "editor", membershipEnforced)` to every admin Media mutation: organization create/rename/delete, retention request/cancel, folder assignment, tag/collection batch replacement, archive/restore, alt text, collection membership changes, and media metadata insertion.

Denied upload inserts remove only that request's newly-created random R2 object. Existing object data is never read back or deleted by the authorization fence. Each failed conditional write rechecks the grant to return the current access denial. Batch mutations fence each statement; collection membership uses `HAVING` because an aggregate `SELECT` otherwise yields one row even when its `WHERE` input is empty.

## Regression and checks

- `Media writes recheck the active editor membership at mutation time` downgrades membership immediately before the D1 write. It covers upload, alt text, folder assignment, archive, organization update/create/delete, tag assignment, retention request/cancel, restore, and collection membership. Denied writes leave D1 rows unchanged; the upload test verifies only its own R2 object is cleaned up.
- The first collection-insert race regression exposed an aggregate-query bypass (`WHERE` on an aggregate input did not suppress the aggregate output row). The implementation now uses `HAVING` and the regression passes.
- `npm run test:media`: **PASS**, all seven test files; the Media API file reports 69/69 tests.
- `npm run typecheck`: **PASS**.
- `XDG_CONFIG_HOME=/tmp/wrangler-clean npx wrangler deploy --dry-run`: **PASS**; no production write was performed by the dry run.
- `git diff --no-index --check` against the exact base files: **PASS** (no whitespace/check output).

## Production preflight and release

- Exact base `v2/foundation` head: `4490507723dcb42818bce2151f5f125dd04dc7ab`. Remote file blob hashes before editing matched `src/routes/admin/media.ts` `26f78da8425c6fe4cae4e97f2515e8eadf3bf05c` and `tests/media-api.test.js` `c997db204e91bdff1aac610e913604b280340185`.
- Production D1 read-only preflight used only individual `SELECT COUNT(*)` queries. Counts: `sites=1`, `site_memberships=1`, `media=30`, and `media_folders=0`, `media_tags=0`, `media_collections=0`, `media_asset_tags=0`, `media_collection_assets=0`, `media_retention_requests=0`. Each query reported `rows_written=0`, `changes=0`, `changed_db=false`. No migration or production D1 write was run.
- Cloudflare Workers Builds limit read: `has_reached_build_minutes_limit=false`; no paid service or upgrade was used.
- Runtime commit: `46e9c95e43e34a5dd34818828d4b87d3a751f526` (`fix(media): fence admin mutations by active tenant access`), parent `4490507723dcb42818bce2151f5f125dd04dc7ab`; fast-forwarded with expected-head protection to `v2/foundation`.
- Cloudflare automatic exact-SHA build: `df6b30de-56e2-40d9-b30d-166c8b110087`, source commit exactly `46e9c95e43e34a5dd34818828d4b87d3a751f526`, `npm run typecheck` and `npm run deploy:safe`: **SUCCESS**.
- Deployment `2f1bccbc-6822-4457-89b5-d757dab676aa`, Worker version `a0e4e53a-f2e1-4517-a9b5-dc22e5521d26`, **100% traffic**. Production `/api/health`: HTTP 200, `{"ok":true,"service":"sanci9517-streamer-brand","version":"2.0.0","server":"cloudflare-worker"}`. No public asset was modified by this runtime change.
- Exact-SHA GitHub workflows: F0 baseline `47836072372` **PASS**, Twitch Integration `47836072110` **PASS**, Production Worker source smoke `47836072198` **PASS**. Editor Core `47836072115` remained in progress at the last check; Forms tests/typecheck had passed and browser regression step 11 was running. The full hosted suite is not marked complete until that run reaches a final result.
- Local duration record: `docs/evidence/dev-metrics/runs/2026-12-07/20261207134317-d89f94e3.json` (945 seconds; local session measurement, not active compute time).

## Acceptance boundary

This closes only the Media admin-write race slice. It does not certify full multi-user acceptance, the two-user end-to-end account test, the overall `77.44.7.D`, D-06, the full D block, or the Visual Editor. The active D item and overall Editor remain **OPEN / NOT CERTIFIED**; Save and Publish remain separate.
