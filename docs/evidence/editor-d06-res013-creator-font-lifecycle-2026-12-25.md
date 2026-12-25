# RES-013 Creator font lifecycle and tenant boundaries — 2026-12-25

Baseline `d7c379dfd474a2b7dc31b4458f3c3bb96b8df90e` fixes native site desktop override publication. Its Cloudflare Build 5b45d2b4-c3e9-4863-a2cf-8e20eeeccf71 completed successfully; deployment 7d107b93-4482-4bd5-97ae-1e33a92638c5, version 012e4ab5-f1a5-40d1-87a7-0db5bf3719a2 100%, health 200, exact source smoke 51792188183 PASS, read-only pre/post D1 totals identical. Full prior Editor CI was still running when this test batch began.

## Reproduced defect and correction

The same feature was not complete on self-service Creator workspaces. A real Chromium library UI upload succeeded, but saving the weight descriptor returned 403 ACCESS_DENIED. The Creator route allowlist also excluded the private descriptor read and exact public descriptor query. The read-only saved-preview and public renderer's CSP allowed the schedule endpoint, but not the same Creator media descriptor endpoint.

The route now allows only the exact GET descriptor query, the existing owner-fenced single-field fontWeight/fontStyle PATCH (the shared media handler validates values and MIME), and the renderer CSP permits the existing same-Creator media path. No wildcard, shared tenant or authentication exception was added. Both creator private access and public delivery still use existing ownership, active membership and visible published-reference checks. No schema change.

## Verified locally

The new `tests/browser/creator-font-lifecycle.test.mjs` now participates in `test:media:storage`. Real Chromium, actual Worker, isolated D1 and R2, independent registered test Creator accounts, synthetic Turnstile only in the local fixture. Reproduction 403; fixed **1/1 PASS**.
- Both Creators upload WOFF2 separately, edit distinct weight/style, select their own font through the Inspector (foreign font excluded), Save, reload, open saved draft preview and load the exact CSS face.
- Anonymous descriptor and bytes return 404 on saved-only draft. A publishes independently, B stays private; after separate B Publish, both public font faces load with exact metadata/bytes at 1366, 768 and 390 CSS pixels.
- Explicit A unpublish withdraws its descriptor and bytes; B remains published. Cross-account GET/PATCH denied, foreign asset ID in own scope denied, anonymous private descriptor denied, malformed/duplicate/unexpected parameters denied, invalid weight rejected.
- Media 154/154, TypeScript, migration safety gate, 22 plan tests, 396 traceability mappings, diff checks, Wrangler deploy dry-run PASS.
- Production D1 SELECT preflight: pages 45, published 40, media 47, font 1, migration 0079 marker 1, rows_written=0, changes=0. No production data writes or new paid resources.

The broad historical Creator workspace browser suite is running; hosted CI and new Worker rollout not yet claimed. This is an automated isolated lifecycle result, not a live real-account manual acceptance. RES-013, D-06 and 77.44.7.D remain OPEN / NOT CERTIFIED.

## Release and broader regression verification

Commit `b80501669707ffde51d94013865066d4ca0b51a7` delivered by fast-forward. Build `7467c9b4-cfe1-4647-912f-6d7f0bbba324` SUCCESS, deployment `38a8363f-330f-4ee7-b1b6-5053d559e9d2`, version `c88bc58c-655e-4950-b9df-ffb23cef6691` 100%; health 200 and same D1 postflight totals, rows_written=0. All six exact-SHA workflows PASS: 51793071375 Plan, 51793071312 Active Audit, 51793071300 F0, 51793071298 source smoke, 51793071325 Twitch, 51793071339 Editor.

The separate broad real Creator workspace browser test originally failed on a visibility wait for the Open Graph title field: clicking the page root's Canvas rectangle can hit a covering child. The targeted test-only repair selects the root by its explicit Layer row and asserts the selected Canvas node before opening Advanced. With this fix the entire broad registration/isolation/revocation/rollback browser test completed **1/1 PASS** (202.3 seconds), including the existing SEO/preview flow. This is a test targeting repair, not proof of a new runtime SEO feature. No real Creator credentials, production data writes or new paid resources.
