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

## Release and remaining acceptance

- Runtime commit `2f7448b443a321d1caf26738449d7f91d89739b7` is pushed to `v2/foundation`.
- Production deployment `7edab8d7-9050-41af-9b64-8f99c7e4322f` serves Worker version `d5f2165c-7337-4297-bb62-c4ca80b93a5d` at 100% traffic. `/api/health` returned HTTP 200.
- Exact-SHA production source smoke run `51785564827` passed after retrying while the deployment propagated; the three changed public assets (`public/assets/page-renderer.js`, `public/editor-v2/app.js`, `public/editor-v2/core/font-registry.js`) matched the commit SHA-256 values.
- The first Editor Core run `51785564822` failed only its offline D1 ledger/bootstrap step because the reconciliation evidence still ended at migration 0078. Fresh read-only 0079 postflight evidence is now recorded, and the ledger tests pass locally (11/11); hosted rerun is still required. Twitch CI run `51785564826` is still in progress.

This remains a partial implementation, not complete RES-013 or D-06 acceptance. The real uploaded-font save/reload and published-page rendering are not claimed by this evidence; Save and Publish remain separate. The D-06 / `77.44.7.D` cursor stays OPEN / NOT CERTIFIED.

## Later exact-SHA CI and runtime follow-up — 2026-12-26

The previously pending Editor Core rerun completed on `dcb5728e5e79ad45282092f17670f650e1008dec`: run `51925533837`, all **17/17 jobs PASS**. Canonical Plan `51925533848`, Active Point Audit `51925533810`, F0 `51925533841`, and Twitch `51925533846` also passed. A later descendant runtime commit `6b4f4b0f5d3bf8f85b45428a3f173a89ed199122` is deployed at 100% as Worker version `4ac0934f-c243-4e09-bde2-33c3781beabe`; its exact-source smoke `51922949087` passed health and changed-asset SHA checks. This resolves the hosted CI-pending note above, but does not close RES-013, D-06, or its real-file user acceptance.
