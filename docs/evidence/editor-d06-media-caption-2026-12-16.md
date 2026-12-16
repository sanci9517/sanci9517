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

Runtime commit `07b34b30b63940a78f099a090bb069f5aa5cdcd1` was pushed fast-forward to `v2/foundation` and deployed with `npm run deploy:safe` at 2026-12-16 08:22 UTC (Worker version `348272e9-5c9e-4cfc-b60a-3c2ee00adeaf`). Cloudflare then rolled out the same pushed source to version `ed574f9f-78cf-4e77-813a-5d379d4b4fb7`; this is the latest listed version and has 100% traffic. The exact-SHA production source smoke passed after both deployments.

- Fresh pre-deploy D1 snapshot: [production-d1-predeploy-0078-2026-12-16.json](production-d1-predeploy-0078-2026-12-16.json); reconciliation passed with 78 relevant schema objects, no FK failures, and `quick_check=ok`.
- Production `/api/health`: HTTP 200, `{"ok":true,"service":"sanci9517-streamer-brand","version":"2.0.0","server":"cloudflare-worker"}`.
- Live asset SHA-256 matches the commit: `assets/admin-media.js` `b1400bb878db719d37b253cba800e3bcd88a9b628b92603c8056a09557124127`; `editor-refresh.css` `b64a1353644878aab1520314256122c7aca586be396b1a5fc5d561cccb1298a9`; `element-content-controls.js` `ab51908f30387ce4e3ce0952331c9437987105c0d2c688e674e17d88521a913b`; `app.js` `90332aa1e7df679109b41f6d0ab1df7857771b5e768d9782921fc9558ff9df8d`. The other four changed Editor modules also matched their local SHA-256 values.
- Unauthenticated `/admin`, `/admin/media`, and `/admin/editor` requests redirect to `/admin/login`. The interactive signed-in production UI was not inspected in this pass.
- Exact-SHA Actions for `07b34b3`: canonical plan, active-point audit, F0 baseline, production Worker source smoke, and Twitch Integration (`49752461874`) passed. Editor Core (`49752461916`) remains in progress at the Editor browser layout regression; all earlier steps passed. This run is pending, not reported as a failure.

RES-007 and the global D-06 acceptance remain OPEN / NOT CERTIFIED. This caption metadata slice does not certify the full media or Editor acceptance contract. The active cursor remains `77.44 / WEB-011 → 77.44.7.D`.
