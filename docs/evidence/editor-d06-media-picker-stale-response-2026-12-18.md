# D-06 Media Picker stale upload response — 2026-12-18

## Defect and correction

An upload can finish after the Editor changes the selected media field. A late successful response already kept the newly selected asset intact, but a retryable failure such as HTTP 429 still wrote the old error over the current field status and exposed a Retry button after the previous file had been discarded. The inert button could not retry anything.

The upload error handler now compares the request's captured selection revision with the live picker revision. Stale failures clear progress/retry state without changing the new field's status or selection. The new regression exercises both late success and retryable late failure at 390 px and 1366 px, verifies the newer asset remains selected, and confirms no extra upload or Page Model callback occurs. The Media Picker module's import cache key is advanced consistently through its runtime import closure.

## Verification

- Regression before fix — **FAIL**, reproducing the overwritten status after the selection changed.
- Focused upload race — **1/1 PASS** at mobile and desktop widths.
- Affected Media Picker, media source switch, Inspector, and publication guidance browser files — **16/16 PASS**.
- Public asset cache-bust contract — **19/19 PASS**.
- `npm run typecheck` — **PASS**.
- `npm run test:editor` — **736/736 PASS**.
- Migration safety gate and `npx wrangler deploy --dry-run` — **PASS**; dry-run packaged 553 assets (3,322.44 KiB; 722.57 KiB gzip).
- Production D1 preflight used only Cloudflare D1 query API `SELECT`s: latest applied migration `0078_media_asset_caption.sql`, 46 pages, 42 media records; all queries reported zero writes and zero changes. No migration or R2 operation was performed.
- Cloudflare Workers Build limits read — the current non-paid build-minute allowance is **not exhausted** and refreshes 2026-12-31.
- Runtime commit `50408ce748b8dad13e4e9dd55bb0d0b99a268133` was pushed to `v2/foundation`; the following commits update this evidence only.
- Cloudflare Workers Build `0f5b0485-6daa-4893-94f0-08b5001f8f07` — **success**, built from the exact runtime commit above. Version `21d7950e-1f38-4da2-b669-94e41dfcbe2e` is serving **100%** of production traffic.
- Production `/api/health` — **HTTP 200**. The exact-SHA Production Worker source smoke workflow — **success**, including live public-source SHA-256 verification.
- GitHub Actions `Twitch Integration Check` — **success**. `Editor Core Test` — **failure** in layout shard 4; its remaining layout shards and the main `editor-core` job passed. The failure was `tests/browser/editor-countdown.test.js` at 390 px, where the focused title field's `aria-invalid` marker was `null` instead of `'true'`; the 1366 px case passed. The same browser test file passed locally at both widths (**2/2**), so this is not yet resolved as a stable reproduction.
- The Countdown regression now checks the rejected text field's invalid marker immediately after the blocked edit, before a separate mobile focus action; it still verifies the saved model remains unchanged and Escape restores the committed text. Focused rerun after this harness-only adjustment — **2/2 PASS**. This adjustment was not part of the hosted run above.

This is a partial D-06 media lifecycle correction. Save remains distinct from Publish. No feature ID or full acceptance status is advanced; D-06, `77.44.7.D`, the complete D block, and Visual Editor remain **OPEN / NOT CERTIFIED** pending completion of hosted CI and the remaining acceptance work.
