# D-06 searchable media rights metadata — 2026-12-16

## Change

The site-scoped Admin Media Library search now matches the asset filename, alt text, caption, source URL, license, and rights holder. The query remains constrained by the authenticated site scope; no global or cross-tenant search was added. This closes the concrete RES-007 search gap where licenses and other stored metadata could be edited but not found through the library search.

Runtime commit: `6541fd9642059c427d0e16619186f5ee5225fe86` (`fix: search media rights metadata`), fast-forward pushed to `v2/foundation`.

## Verification

- `npm run test:media`: **146/146 PASS**, including license, caption, and rights-holder search assertions in the site-scoped metadata test.
- Admin Media Library + pagination real Chromium regressions: **4/4 PASS** on desktop/mobile.
- `npm run test:media:storage`: **4/4 PASS** with isolated real Worker, D1, R2 and Chromium; image, playable media, replacement, and revision-restore flows.
- `npm run typecheck`, `scripts/plan_contract.py`, `scripts/check-canonical-plan.py`, `scripts/audit-active-plan-point.py`, and `git diff --check`: **PASS**.
- Exact-SHA GitHub CI on `6541fd9`: Editor Core [run 49791049824](https://github.com/sanci9517/sanci9517/actions/runs/49791049824), F0 [49791049735](https://github.com/sanci9517/sanci9517/actions/runs/49791049735), Twitch [49791049653](https://github.com/sanci9517/sanci9517/actions/runs/49791049653), canonical plan [49791049826](https://github.com/sanci9517/sanci9517/actions/runs/49791049826), active-point audit [49791049717](https://github.com/sanci9517/sanci9517/actions/runs/49791049717), and Worker source smoke [49791049776](https://github.com/sanci9517/sanci9517/actions/runs/49791049776): **all PASS**.
- Fresh production D1 read-only preflight: latest migration `0078_media_asset_caption.sql`, 42 media records, `quick_check=ok`, zero rows written. No migration or D1/R2 data change was needed.
- `wrangler deploy --dry-run` and `npm run deploy:safe`: **PASS**. The migration safety gate ran; no D1 migration was applied.

## Production verification

- Cloudflare Worker version `b91ebc1f-8fbb-4f0b-95b1-0ffb538cf809` is at **100% traffic** (deployment `9eadda2b-225e-43b2-b444-279434527a4b`).
- Production `/api/health`: HTTP 200, `ok=true`, service `sanci9517-streamer-brand`, version `2.0.0`.
- Production `assets/admin-media.js` SHA-256 matches the repository: `b1400bb878db719d37b253cba800e3bcd88a9b628b92603c8056a09557124127`.

RES-007 remains **PARTIAL**. This verifies metadata search and its regressions; it does not certify complete media rights handling, two-user live acceptance, or the full Visual Editor. The active cursor remains `77.44 / WEB-011 → 77.44.7.D`; D-06 and the full Editor remain **OPEN / NOT CERTIFIED**.
