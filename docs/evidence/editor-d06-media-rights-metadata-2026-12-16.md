# D-06 media provenance metadata — 2026-12-16

## Scope

This slice extends the existing tenant-owned Media Registry record with an optional HTTPS source URL, license / reuse terms, and rights holder. Existing records migrate to empty values; the implementation never guesses rights metadata. Each field is returned only through the authenticated Admin media registry, edited separately from alt text, and saved through the existing site membership and write-fence checks. Public media delivery does not expose these values.

The Admin Media Library exposes the three fields alongside the existing alt text and shows accessible, per-field save feedback. The additive migration `0076_media_rights_metadata.sql` was applied manually to production D1 after approval; its SHA-256 remains pinned in the applied/manual registry and it is excluded from automatic replay.

## Metadata readiness follow-up (2026-12-16)

The authenticated media card now shows a warning when an image has no alt description to review or when source URL, license, or rights holder is missing. It explicitly tells creators that an empty alt value can be correct for decorative images, and does not block saving, publishing, or delivery. After each successful metadata save the readiness state updates immediately. Warnings are rendered as text in the tenant-scoped Admin library; public media responses are unchanged. No schema or production data write was needed.

Targeted browser coverage verifies the missing-rights warning and its transition to complete after saving the existing fields; the same test retains mobile and desktop no-overflow checks. `node --test tests/browser/admin-media-library.test.js` 3/3, `npm run test:media` 144/144, `npm run typecheck`, cache contract 22/22, plan contract 22/22, canonical-plan and 396-entry traceability audits pass. The migration-safety gate, Wrangler `deploy:safe -- --dry-run` and `git diff --check` pass. Runtime commit `ea1c606350df868b31736f49bca6fc046edfb009` is on `v2/foundation`. Its Cloudflare deployment reached 100% with Worker version `280d7fb6-de50-4f8b-8d17-df0b40073a2b` at 2026-12-16 06:45 UTC; `/api/health` returned 200 and live `admin-media.js` matched source SHA-256 `05190ba6204b566da786c1b7eeeceee3b314aca6d7c787a07701f292cd95e9f5`. Exact-SHA F0, canonical-plan, active-point audit, and production source smoke passed. Editor Core (`49737547387`) and Twitch (`49737547386`) were still in progress at the evidence update; broad hosted CI is not yet certified.

## Checks

- `tests/media-api.test.js`: 84/84 passed, including validation, listing and site-scoped writes.
- `tests/media-rights-migration.test.js`: migration compatibility and SQL guards (run with the media suite).
- `tests/browser/admin-media-library.test.js`: browser interaction coverage for search, alt text and all rights fields on mobile and desktop.
- `npm run typecheck`: passed.
- `node scripts/web013-migration-safety-gate.mjs`: passed after 0076 moved to the applied/manual registry; it remains excluded from automatic replay.
- `tests/d1-ledger-reconciliation.test.py`: 11/11; current read-only evidence matches 74 relevant schema objects, 78 ledger rows, zero foreign-key errors and `quick_check=ok`. Reconciliation now checks that each active user has some active site membership, including their own tenant.
- Plan contract: 22/22; canonical plan: 13/13 source files and 396 mappings; active point remains `77.44 / WEB-011 → 77.44.7.D`, NOT CERTIFIED.

## Remaining acceptance

RES-007 remains PARTIAL. The branch build briefly deployed Worker #4824 (`477342fe…`) before the D1 schema was noticed, then restored Worker #4823 (`c349d2d2…`) to 100%. After explicit approval, production D1 received the three additive columns and two validation triggers; the `0076_media_rights_metadata.sql` marker was then recorded. Postflight confirmed the expected schema, 42/42 media rows retained, all 42 existing rows kept empty metadata defaults, and `PRAGMA quick_check=ok`. No media objects or account records were changed. The branch build then deployed Worker #4825 (`5393e4ce-f59d-4c99-bef7-9bebb20b7865`) at 100% in deployment `f02c2391-a257-4669-8e75-75c52f615afb`. `/api/health` returned HTTP 200, and live `admin-media.js` SHA-256 matched source (`6955f20fecf535ee154c32a56418869ea8eccbeb3630c5ceb890ed68c3c6a499`). The current exact-SHA Editor Core CI is still completing its browser layout step; all preceding Editor Core steps, Twitch integration, F0 and plan workflows passed. The complete media rights workflow, including captions, rights expiry/consent policy, asset replacement history, legal request and complete D-06 acceptance, remains OPEN / NOT CERTIFIED.
