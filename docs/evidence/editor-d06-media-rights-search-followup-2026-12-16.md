# D-06 media rights lifecycle search follow-up — 2026-12-16

## Change

The site-scoped Admin Media Library search now also matches rights expiry dates and consent statuses. The search helper text lists the supported metadata. No schema or media data changes were needed.

Runtime commit: `11f5fbfee51b2556344bf0c12fc176ff70d1abc2` (`fix: include rights lifecycle in media search`), pushed to `v2/foundation`.

## Verification

- `npm run test:media`: **146/146 PASS**, including searches for `rights_expires_on` and `rights_consent_status`.
- Admin Media Library Chromium regressions: **3/3 PASS** across desktop/mobile, including updated helper text and metadata editing flows.
- `npm run typecheck`, `scripts/build-feature-traceability.py`, `scripts/plan_contract.py`, `scripts/check-canonical-plan.py`, `scripts/audit-active-plan-point.py`, and `git diff --check`: **PASS**.
- `npx wrangler deploy --dry-run`: **PASS**.
- Exact-SHA GitHub Actions for `11f5fbf`: Editor Core [49815982737](https://github.com/sanci9517/sanci9517/actions/runs/49815982737), F0 [49815983023](https://github.com/sanci9517/sanci9517/actions/runs/49815983023), Twitch [49815982906](https://github.com/sanci9517/sanci9517/actions/runs/49815982906), canonical plan [49815982942](https://github.com/sanci9517/sanci9517/actions/runs/49815982942), active-point audit [49815983469](https://github.com/sanci9517/sanci9517/actions/runs/49815983469), and Worker source smoke [49815982685](https://github.com/sanci9517/sanci9517/actions/runs/49815982685): **all PASS**.
- Fresh production D1 read-only preflight: latest migration `0078_media_asset_caption.sql`, 42 media records, `changed_db=false`, zero rows written. No migration was needed.
- `npm run deploy:safe`: **PASS**. The migration safety gate ran and did not apply a migration.

## Production verification

- Cloudflare Worker version `c8141b29-0197-4379-852c-934dab093e0f` is at **100% traffic** (deployment `70fa72da-8a59-4d4e-a34a-d4a24945f54a`).
- Production `/api/health`: HTTP 200, `ok=true`, service `sanci9517-streamer-brand`, version `2.0.0`.
- Production `assets/admin-media.js` SHA-256 matches the repository: `b1400bb878db719d37b253cba800e3bcd88a9b628b92603c8056a09557124127`.

RES-007 remains **PARTIAL**. This follow-up verifies search for rights lifecycle metadata; it does not certify complete media rights handling, two-user live acceptance, or the full Visual Editor. The active cursor remains `77.44 / WEB-011 → 77.44.7.D`; D-06 and the full Editor remain **OPEN / NOT CERTIFIED**.
