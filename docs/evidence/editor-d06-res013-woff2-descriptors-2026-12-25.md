# RES-013 WOFF2 face descriptors — 2026-12-25

## Scope

A custom WOFF2 file remains a private, site-owned media asset. Its metadata now includes a validated CSS font-weight descriptor (`1`–`1000` or an ascending numeric range) and `normal`/`italic` style. The authenticated Editor reads only its own active site asset; the public descriptor endpoint returns a face only when the existing published-reference authorization proves that the asset is reachable from the site's published content. Both renderers pass values through a strict CSS-safe normalizer before producing `@font-face` rules. Existing font references without metadata resolve to `400 normal`.

## Production D1 migration evidence

- Migration: `scripts/pending/0079_media_font_face_descriptors.sql`
- SHA-256: `2fc0f9bdd421c494f76b9e3f05be864e46cab74492aa1b4ce8792a50780d1c64`
- Additive changes: `media.font_weight TEXT NOT NULL DEFAULT '400'`, `media.font_style TEXT NOT NULL DEFAULT 'normal'`, and insert/update guards that reject invalid descriptors and writes to non-font assets.
- Before apply: read-only D1 queries showed 47 `media` rows, two distinct tenant sites, one font row, and no 0079 marker. Existing media table size was 31,677,639 bytes.
- Applied each DDL statement separately, then inserted the migration marker. Seven D1 row writes total were reported across the four DDL statements and marker write. No existing media rows or R2 objects were changed.
- After apply: the marker exists once; both columns exist with the stated defaults; 47 media records remain, including the same single font row; `media_font_face_insert_guard` and `media_font_face_update_guard` exist; all 47 rows retain `400 normal`; table size remains 31,677,639 bytes. D1 database storage increased by 4,096 bytes (27,193,344 to 27,197,440 bytes).
- No database, service, plan, binding, secret, or paid resource was created or upgraded.

## Verification

- `npm run test:media` — PASS, 154/154.
- Focused Editor/cache/route/font tests — PASS, 41/41, including the Chromium font picker test.
- Admin Media Library browser suite — PASS, 5/5, including WOFF2 weight-range and italic metadata save controls.
- `npm run test:media:storage` — PASS, 8/8, real local Worker/D1/R2 browser flows.
- `npm run typecheck` — PASS.
- `npm run test:web013:migration-gate` — PASS; 0079 is exact-hash-pinned as applied manual-only and excluded from automatic migration replay.
- `python3 tests/plan-contract.test.py` — PASS, 22/22; `python3 scripts/build-feature-traceability.py --check` — PASS, 396 mappings.
- `git diff --check` — PASS.
- `WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run` — PASS, 578 public files, 3.49 MiB total / 761 KiB gzip.

The runtime change is still awaiting exact-SHA CI and production Worker rollout verification. No production deployment is claimed by this evidence. The font's real uploaded-file save/reload and published-page rendering still need the planned later acceptance pass; Save and Publish remain separate. This slice is partial and does not close RES-013, 77.44.7.D, or D-06.
