# RES-013 private WOFF2 asset slice — 2026-12-22

## Scope

The existing site-scoped Media Library can now store a WOFF2 font through the same D1 asset registry and private R2 object path used by other media. The upload still uses the existing per-file 4 MiB and site quota limits, upload progress, retry, deduplication, rights metadata and archive lifecycle. No schema, migration, service, dependency, or production data change was added.

The server identifies the `wOF2` signature and validates the fixed header length, table count, reserved field, compressed byte range and optional metadata/private blocks before registering the file. A conflicting declared MIME is rejected. The Admin list identifies a font file accessibly and supports an exact `font/woff2` filter.

At the original upload-only checkpoint the public media MIME allowlist deliberately excluded WOFF2. The follow-on implementation below now permits a font only when a same-site, active WOFF2 is referenced by a published and visible page style. The existing license/source/right-holder fields remain visible and warning-producing; their recorded state does not prove permission.

## Verification

- `npm run test:media`: **150/150 PASS**, including real bundled WOFF2 upload, D1/R2 round trip, same-byte distinct tenant IDs, cross-tenant denial, malformed header rejection, MIME mismatch rejection, deduplication and public-delivery denial.
- `CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/admin-media-library.test.js`: **5/5 PASS**, including browser file selection and authenticated WOFF2 upload MIME.
- `npm run test:editor`: **776/776 PASS**.
- `npm run typecheck`: PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**; `python3 scripts/build-feature-traceability.py --check`: **396 mappings PASS**; `git diff --check`: PASS.
- `npm run test:web013:migration-gate`: PASS; no migration is part of this change.
- `npx wrangler deploy --dry-run`: PASS.
- Exact-SHA GitHub Actions for `9143737edd8feef0ca16e47ca9913743abd560ba`: Canonical Creator Platform Plan **#1802 PASS**, F0 **#2823 PASS**, Active Point Audit **#1348 PASS**, Production Worker source smoke **#1045 PASS**, Twitch Integration **#3920 PASS**, Editor Core **#4550 PASS**. The first Editor Core attempt had one unrelated countdown-browser timeout in shard 7; targeted job retry **157622354030 PASS**, and the whole workflow completed successfully.

Production D1 preflight and postflight were read-only: migration 80 `0078_media_asset_caption.sql` remained latest, `rows_written=0`, `changed_db=false`. No D1 migration, R2 object or production record was modified by this code release. Worker version `5fc4b1ac-c16d-444f-897b-26ca0f9b08e3` is at **100%**. Production `/api/health` returned HTTP **200**. The live versioned `admin-media.js` SHA-256 is `01b3ea468b386c0df42df00fc0f83d9b6876fe4065a6c3dfcee0c51012b61d3a`, matching the source bytes.

## Remaining acceptance

This is an upload/storage slice, not custom-font authoring or full Editor acceptance. Full RES-013 / D-06 remains OPEN / NOT CERTIFIED. Next code work must add safe, site-owned font selection and Page Model references, verify all draft/published/revision/library use sites before archive/replacement, keep fonts private until explicit same-site publication, and cover two-tenant save/reload/public-renderer parity. The owner-controlled Editor Canvas/Preview manual check remains outstanding. A separate manual check of this WOFF2 UI slice has been requested and has no user result recorded yet.


## Follow-on implementation — safe custom font selection and publication

The `typography.fontFamily` Inspector now offers the tenant's exact `font/woff2` Media Library filter. Selection stores only `media:<canonical UUID>`; arbitrary CSS, URLs, malformed UUIDs and unsupported media are rejected by Inspector and Rich Text schema validation. Editor Canvas and private preview construct a same-origin authenticated `@font-face` name from that ID. The public renderer resolves the same ID through `/media/{id}` or the Creator published-media route.

Publication validation requires an active WOFF2 owned by the publishing site. Public delivery also scans the published snapshot and authorizes only a reachable, visible node's effective font style (or a rendered Rich Text inline style); draft-only, hidden, archived, foreign-site and unreferenced files remain unavailable. No migration or production data write is needed. Save remains separate from Publish.

Automated evidence for this follow-on: `tests/media-api.test.js` checks matching-role publication, foreign-site rejection, private-before-reference and public-after-visible-reference; `tests/browser/editor-font-asset-picker.test.js` checks exact MIME filtering and stable model-token selection; `public/editor-v2/tests/font-registry.test.js` checks token validation, normalization and safe CSS mapping. `npm run test:media` **150/150 PASS**, `npm run test:editor` **776/776 PASS**, typecheck PASS, cache graph **19/19 PASS**, plan contract **22/22 PASS**, feature traceability **396 mappings PASS**, and Wrangler dry-run PASS. The new browser picker test is in the balanced Editor layout manifest. A CI selector regression in older typography tests was fixed by targeting the required base font control, and the shard coverage tests now pass.

## Follow-on production release and CI

Commit `71b314688762e4f504292d58fba095af177d9362` is on `v2/foundation`. Exact-SHA GitHub Actions: Editor Core **#4556 PASS** (all 16 layout shards and isolated Worker D1/R2 media test), F0 **#2829 PASS**, Twitch Integration **#3926 PASS**. The production Worker source smoke **#1046 PASS** on the source commit `d3271f56fc6746922ea5c40fb03ac696fc664583`; later commits changed only browser test selectors. Canonical Plan **#1803 PASS** and Active Point Audit **#1349 PASS** on that source commit.

`npm run deploy:safe` deployed Worker version `9fff6e23-464d-4869-b8a0-645d620f95b7` at **100%**. `/api/health` returned HTTP **200**. Read-only D1 preflight and postflight both show migration 80 `0078_media_asset_caption.sql` still latest and `rows_written=0`; no D1 migration was applied. Wrangler reported no updated static asset files.

## Remaining acceptance

The Editor/Preview typography checkpoint has reached production; it still needs the owner-controlled manual test: upload/select/save/reload in two separate Creator accounts, verify the same tenant font ID never crosses accounts, inspect the actual Canvas and saved public Preview, and prove that Save alone does not change the public font while explicit Publish does. Then unpublish/revert and verify the font route is denied again if no visible published page references it. The complete D-06 / RES-013 / 77.44.7.D and full Visual Editor acceptance remain OPEN / NOT CERTIFIED.
