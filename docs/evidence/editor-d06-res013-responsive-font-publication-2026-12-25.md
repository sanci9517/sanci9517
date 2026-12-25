# RES-013 responsive custom font publication — 2026-12-25

Baseline: `a1d8840dbe540e4a6d6d92ac6605c16df99b5af2`. Its five hosted push workflows completed successfully (Editor Core 51786758727, F0 51786758779, Twitch 51786758738, Canonical 51786758829, Active Point 51786758807).

## Reproduced defect and fix

An actual Chromium session using the real local Worker, Miniflare D1 and R2 uploaded an existing repository WOFF2 fixture, edited its weight descriptor, selected it in the Inspector, saved a private draft and reloaded the loaded face. After explicit Publish, the anonymous font descriptor request returned **404**. The saved Inspector token was in `responsive.desktop.fontFamily`, which the public media authorization scan skipped. The scanner now applies desktop, tablet and mobile overrides in the same order as the renderer. A desktop override that supersedes a base font must also prevent the unused base asset from gaining public access.

## Local verification

- New real Chromium/Worker/D1/R2 lifecycle regression: reproduced before patch (404 after Publish), **1/1 PASS** after patch. Exact font bytes, private descriptor, loaded Canvas face, separate draft Save (anonymous bytes and descriptor 404), reload, separate Publish, anonymous descriptor and WOFF2 bytes 200, loaded public FontFace and no page errors verified.
- Media API: **154/154 PASS**, including visible desktop/tablet/mobile inheritance, explicitly overridden mobile, and unused base font denial (both bytes and descriptor). Existing hidden and cross-tenant negatives remain.
- TypeScript, migration safety gate, 22/22 plan tests, 396 traceability mappings, diff checks, Wrangler dry-run: PASS.
- Production D1 SELECT-only release preflight: 45 pages, 40 published, 47 media records, 1 font record, migration 0079 marker 1; reported rows_written=0 and changes=0. No production content or schema changes.
- No new service, paid resource or quota expansion.

The real test uses synthetic local data with a checked-in font, not live creator accounts. Production rollout and exact-SHA hosted CI for this change are not yet claimed. RES-013 partial, D-06 and 77.44.7.D remain OPEN / NOT CERTIFIED.

## Release verified

Commit `d7c379dfd474a2b7dc31b4458f3c3bb96b8df90e` was delivered by fast-forward, Cloudflare build `5b45d2b4-c3e9-4863-a2cf-8e20eeeccf71` SUCCESS. Deployment `7d107b93-4482-4bd5-97ae-1e33a92638c5`, version `012e4ab5-f1a5-40d1-87a7-0db5bf3719a2` at 100%, health 200, D1 read-only postflight 45 pages/40 published/47 media/1 font/0079 marker 1, rows_written=0. All six exact-SHA workflows PASS: Editor Core 51792188166, Canonical audit 51792188099, F0 51792188120, source smoke 51792188183, Twitch 51792188130, Plan 51792188171. This deployment was subsequently superseded by the verified Creator font lifecycle release; the source fix is retained.
