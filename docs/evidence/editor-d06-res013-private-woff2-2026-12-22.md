# RES-013 private WOFF2 asset slice — 2026-12-22

## Scope

The existing site-scoped Media Library can now store a WOFF2 font through the same D1 asset registry and private R2 object path used by other media. The upload still uses the existing per-file 4 MiB and site quota limits, upload progress, retry, deduplication, rights metadata and archive lifecycle. No schema, migration, service, dependency, or production data change was added.

The server identifies the `wOF2` signature and validates the fixed header length, table count, reserved field, compressed byte range and optional metadata/private blocks before registering the file. A conflicting declared MIME is rejected. The Admin list identifies a font file accessibly and supports an exact `font/woff2` filter.

The public media MIME allowlist deliberately excludes WOFF2. Uploaded font files remain private and cannot be used from a published page or downloaded cross-site. The Editor font registry still exposes only its existing bundled and system families; page-bound custom font references, browser loading, use/reference indexing and replacement impact remain future RES-013 work. The existing license/source/right-holder fields remain visible and warning-producing; their recorded state does not prove permission.

## Verification

- `npm run test:media`: **150/150 PASS**, including real bundled WOFF2 upload, D1/R2 round trip, same-byte distinct tenant IDs, cross-tenant denial, malformed header rejection, MIME mismatch rejection, deduplication and public-delivery denial.
- `CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/admin-media-library.test.js`: **5/5 PASS**, including browser file selection and authenticated WOFF2 upload MIME.
- `npm run test:editor`: **776/776 PASS**.
- `npm run typecheck`: PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**; `python3 scripts/build-feature-traceability.py --check`: **396 mappings PASS**; `git diff --check`: PASS.
- `npm run test:web013:migration-gate`: PASS; no migration is part of this change.
- `npx wrangler deploy --dry-run`: PASS.

Production D1 read-only preflight returned migration 80 `0078_media_asset_caption.sql` as latest; `rows_written=0`, `changed_db=false`. No D1 migration, R2 object or production record was modified during this work. Production rollout and post-deploy source/health verification are pending the exact-SHA CI gate.

## Remaining acceptance

This is an upload/storage slice, not custom-font authoring or full Editor acceptance. Full RES-013 / D-06 remains OPEN / NOT CERTIFIED. Next code work must add safe, site-owned font selection and Page Model references, verify all draft/published/revision/library use sites before archive/replacement, keep fonts private until explicit same-site publication, and cover two-tenant save/reload/public-renderer parity. The owner-controlled Editor Canvas/Preview manual check reported separately is still outstanding.
