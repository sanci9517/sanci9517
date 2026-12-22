# EDT-018 / D-06: tenant-owned responsive image candidates

Status: implementation and automated checks PASS; D-06 and full Visual Editor acceptance remain OPEN.

## Delivered

- Authored Image Inspector supports up to eight explicitly selected, same-site Media Library image assets as width-descriptor candidates, plus an allowlisted `sizes` profile. Empty draft rows remain editable; invalid populated rows block publication.
- Editor preview resolves candidates through the authenticated admin media route. Public rendering uses the canonical `/media/{assetId}` route and adds `srcset`/`sizes` only from explicitly selected asset IDs. No URL transformation or arbitrary author URL is synthesized.
- Published-media usage checks include candidate asset references, preserving tenant scope and preventing archival while a published image still depends on a candidate.
- Existing tablet/mobile art direction remains separate. Save stays separate from Publish.

## Verification

- `npm run test:editor`: PASS, 771/771.
- `node --test tests/browser/editor-media-source-switch.test.js`: PASS, 6/6; 390px and 1366px preview, Save/reload, separate Publish, source picker regression coverage.
- `npm run test:media`: PASS, 149/149, including published responsive reference visibility, archive protection and cross-site denial.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS.
- `python3 tests/plan-contract.test.py`: PASS, 22/22.
- `python3 scripts/check-canonical-plan.py`: PASS; one master and one cursor, acceptance not certified.
- `python3 scripts/audit-active-plan-point.py`: PASS; 396 mappings, acceptance not certified.
- `python3 scripts/build-feature-traceability.py --check`: PASS.
- Focused D content and public asset cache tests: PASS, 28/28. `git diff --check`: PASS.

## Data and release boundary

No schema or migration changes. No direct D1 or R2 writes. The production D1 migration ledger was read-only checked at 0078.

- Commit `70a827a564e037b24911e4175412e7d76d272d86` on `v2/foundation`.
- Cloudflare deployment `ddec3e5b-abcf-4d5a-b2b5-576aa1724217`, Worker version `9537ac72-7926-4426-94c8-4f3a91f06c82`, 100% traffic.
- Production `/api/health`: HTTP 200. Production Worker source smoke: PASS; exact changed public asset SHA-256 checks matched.
- Exact-SHA GitHub push workflows: Editor Core Test #4531, Twitch Integration Check #3901, F0 baseline #2804, Canonical Creator Platform Plan #1785, Active Point Audit #1334, and Production Worker source smoke #1035 all PASS.

This scoped feature does not close D-06 or certify the complete Visual Editor.
