# Creator media quota-aware upload errors — 2026-12-18

## Defect and correction

The shared media library renders the API-provided site quota, but upload failures used a fixed `5 GB` message. New Creator workspaces have a separate `100,000,000` byte limit, so an exhausted Creator quota reported the wrong capacity. The upload message now uses the last validated `siteQuotaBytes` from the current library response and falls back to a limit-neutral message if that value is unavailable. Invalid quota payloads clear the cached display value. The shared Admin entry point gets a fresh cache key; Creator continues to use the same tenant-aware module and its scoped `/creator/{slug}/media` route.

## Verification

- `node --test --test-concurrency=1 tests/browser/admin-media-library.test.js` — **4/4 PASS**, including an isolated Creator-scoped upload that receives the `100 MB` API limit, gets the matching `95.4 MiB` exhaustion message, and makes no `/api/admin/media` request.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `npm run typecheck` — **PASS**.
- `git diff --check` — **PASS**.
- No schema, D1, R2, or secret changes. The pre-deployment D1 preflight used SELECT-only statements and recorded zero writes; `npx wrangler deploy --dry-run` and `node scripts/web013-migration-safety-gate.mjs` passed.

## Release verification

- Commit `9d9ef66017f7bae16322f7492e0767273a1d642d` was pushed to `v2/foundation` by fast-forward.
- Cloudflare Workers Build for this exact commit completed successfully; build `93abe4b7-577f-4000-a2fe-f7029347c264` ran `npm run typecheck` and `npm run deploy:safe`.
- Worker version `5abf3988-2744-4354-892c-28ee697a7ba7` (#4857) received **100%** traffic under deployment `2c228c55-f557-4f02-9126-aa6b9ebaed4b`.
- Production `/api/health` returned HTTP 200. The served `/assets/admin-media.js` SHA-256 exactly matches the committed asset: `c6ff6f75e9cf9229c1e5fdbedb217c7cb82bf07c09a9d2fffa4c515f11f26726`.
- All six exact-SHA GitHub workflows passed: F0 baseline checks, Production Worker source smoke, Editor Core Test (including all 12 layout shards), Twitch Integration Check, Canonical Creator Platform Plan, and Canonical Plan Active Point Audit.
- A separate full `creator-workspace.test.mjs` run previously exceeded its internal 240-second timeout. The focused Creator-scoped upload regression in this change passes and verifies no request falls back to `/api/admin/media`; this does not certify the full workspace flow.

D-06, `77.44.7.D`, and the complete Visual Editor remain **OPEN / NOT CERTIFIED**.
