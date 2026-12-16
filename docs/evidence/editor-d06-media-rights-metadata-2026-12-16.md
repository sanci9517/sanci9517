# D-06 media provenance metadata — 2026-12-16

## Scope

This slice extends the existing tenant-owned Media Registry record with an optional HTTPS source URL, license / reuse terms, and rights holder. Existing records migrate to empty values; the implementation never guesses rights metadata. Each field is returned only through the authenticated Admin media registry, edited separately from alt text, and saved through the existing site membership and write-fence checks. Public media delivery does not expose these values.

The Admin Media Library exposes the three fields alongside the existing alt text and shows accessible, per-field save feedback. The migration is additive and remains a hash-pinned review-only candidate (`0076_media_rights_metadata.sql`); it is excluded from automatic replay and has not been applied to production D1.

## Checks

- `tests/media-api.test.js`: 84/84 passed, including validation, listing and site-scoped writes.
- `tests/media-rights-migration.test.js`: migration compatibility and SQL guards (run with the media suite).
- `tests/browser/admin-media-library.test.js`: browser interaction coverage for search, alt text and all rights fields on mobile and desktop.
- `npm run typecheck`: passed.
- `node scripts/web013-migration-safety-gate.mjs`: passed; 0076 stays review-only.
- Plan contract: 22/22; canonical plan: 13/13 source files and 396 mappings; active point remains `77.44 / WEB-011 → 77.44.7.D`, NOT CERTIFIED.

## Remaining acceptance

RES-007 remains PARTIAL. The candidate migration needs the established independent D1 review and exact-schema postflight before deploying the Worker code that selects these fields. The branch build briefly deployed Worker #4824 (`477342fe…`) before the missing D1 schema was noticed. The deployment was restored to the prior Worker #4823 (`c349d2d2…`) at 100%; `/api/health` returned 200 afterward, and a read-only D1 postflight confirmed all original rows, 0 writes, and no 0076 marker or columns. No media or account data changed. The complete media rights workflow, including captions, asset replacement history, legal request and complete D-06 acceptance, remains OPEN / NOT CERTIFIED.
