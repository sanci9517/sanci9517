# Creator media quota-aware upload errors — 2026-12-18

## Defect and correction

The shared media library renders the API-provided site quota, but upload failures used a fixed `5 GB` message. New Creator workspaces have a separate `100,000,000` byte limit, so an exhausted Creator quota reported the wrong capacity. The upload message now uses the last validated `siteQuotaBytes` from the current library response and falls back to a limit-neutral message if that value is unavailable. Invalid quota payloads clear the cached display value. The shared Admin entry point gets a fresh cache key; Creator continues to use the same tenant-aware module and its scoped `/creator/{slug}/media` route.

## Verification

- `node --test --test-concurrency=1 tests/browser/admin-media-library.test.js` — **4/4 PASS**, including an isolated Creator-scoped upload that receives the `100 MB` API limit, gets the matching `95.4 MiB` exhaustion message, and makes no `/api/admin/media` request.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `npm run typecheck` — **PASS**.
- `git diff --check` — **PASS**.
- No schema, D1, R2, or secret changes. Hosted CI and production release checks have not run for this change yet.

D-06, `77.44.7.D`, and the complete Visual Editor remain **OPEN / NOT CERTIFIED**.
