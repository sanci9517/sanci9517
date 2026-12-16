# D-06 media asset captions — 2026-12-16

## Scope

Adds an optional asset-level caption to the shared media registry. Editors can save it in the Admin Media Library, and the Visual Editor media picker displays it with an accessible name. The caption stays separate from `altText` and from captions authored in page content; selecting an asset does not insert or overwrite page content. Save and Publish remain separate actions.

## Production D1 migration

- Migration: `scripts/pending/0078_media_asset_caption.sql`
- SHA-256: `c070e43a78c4e79bc552da24c14ad686652a499a24343a83d0dda064f7ae7d6a`
- Applied manually as one `ALTER TABLE` adding `caption TEXT NOT NULL DEFAULT ''`, two validating triggers (maximum 500 characters), and the `0078_media_asset_caption.sql` ledger marker. No existing media row was updated.
- Read-only preflight: [production-d1-preflight-0078-2026-12-16.json](production-d1-preflight-0078-2026-12-16.json). It confirmed 42 media records, the caption column absent, marker 0077 latest, no foreign-key failures, `quick_check=ok`, and zero rows written.
- Read-only postflight: [d1-ledger-postflight-2026-12-16-0078.json](d1-ledger-postflight-2026-12-16-0078.json). It reconciles 78 relevant schema objects. Follow-up SELECTs confirmed all 42 existing captions are empty, all 42 existing rights states remain `unknown` with blank expiry, 80 migration markers ending at 0078, both caption triggers, no foreign-key failures, and `quick_check=ok`. Every postflight SELECT wrote zero rows; database size remained 15,462,400 bytes.
- The migration is hash-pinned in `scripts/d1/manual-migrations.json`, excluded from auto-applied migrations, and absent from `scripts/d1/review-only-candidates.json` after verification.

## Verification

- `npm run test:media`: 146/146 passed.
- `npm run test:media:storage`: 4/4 passed against the isolated real Worker, D1, R2, and Chromium path.
- Admin Media Library browser tests and Visual Editor media picker pagination tests: 12/12 passed across desktop/mobile cases.
- Editor public asset cache contract: 19/19 passed.
- D1 ledger reconciliation: 11/11 passed.
- Migration gate and live activation contract: passed.
- TypeScript check: passed.
- Canonical plan and exact-SHA CI, deployment, health, and production asset checks: recorded below after release verification.

## Release status

RES-007 and the global D-06 acceptance remain OPEN / NOT CERTIFIED. This caption metadata slice does not certify the full media or Editor acceptance contract. The active cursor remains `77.44 / WEB-011 → 77.44.7.D`.
