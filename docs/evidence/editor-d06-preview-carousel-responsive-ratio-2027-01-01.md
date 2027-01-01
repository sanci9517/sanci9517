# D-06 PRE-06 — direct preview carousel ratio after resize

**Date:** 2027-01-01. **Scope:** one restored synthetic QA page (`r68`) in the authenticated direct embedded preview. The page remained unpublished and unchanged. D-06 remains OPEN / NOT CERTIFIED.

## Native failure report

Aszi measured the same saved carousel at 390, 880 and 1440 CSS pixels in direct `preview=1&embed=1`. Headline scope updated after each resize, but carousel image aspect ratios and heights retained the previous scope. Examples: desktop→tablet gave 766.94px dynamic vs 720.89px fresh; tablet→mobile gave 362.391px vs 567.141px fresh; mobile→tablet gave 1204.469px vs 720.891px fresh; the return to desktop gave 1859.14px vs 1162.469px fresh. This persisted after layout settled. No D1 writes or content changes; QA r68 remained intact.

## Fix and local reproduction

The resize path rebuilt the Page Model for the new device but `capturePublicComponents` restored the old carousel child DOM, including the previous responsive image ratio. The direct embedded preview now keeps only the selected slide index and lets the fresh Page Model DOM and responsive styles stand. Slide scroll/status/picker/pill state is restored on the new track. Other preview state stays fresh; the public route and authenticated draft binding are unchanged.

Extended `tests/browser/editor-draft-preview-binding.test.js` runs the real Worker with isolated SQLite and Chromium. It authors desktop `720:580`, tablet `4:3`, mobile `3:4`; changes 1440→880→390→880→1440 without reload; compares computed ratio and track/image geometry with a fresh direct preview at each scope (≤1px); retains slide 2; verifies the signed binding, anonymous denial, public resize behavior and zero write requests. Targeted real Worker/Chromium suite: **3/3 PASS** (the preview binding file). Full preview/fixed-shell browser suite: **4/4 PASS**. Typecheck, Worker source smoke **10/10**, `git diff --check` and Wrangler dry-run PASS.

## Release status and native retest

Runtime/test commit `c5147b5fd683279e078365fcb191e692f6808f4c` is a normal fast-forward from `c1c95b334dc560bc00b23e166c03f4bcb2ac08a9`. Cloudflare deployment `abdee04b-c0b6-4cb4-b3b6-fb04d53a1534` serves Worker version `38a1ff5c-a7a2-413c-ae7b-63c369d92365` (#5266) at 100%; `/api/health` returned 200 and live `page-renderer.js` SHA-256 `52eacb4620484ff9de0681855af115eb115bbe2b3d157ff094ab2332bfcdf550` matched source. D1 read-only counts before and after deployment were identical: pages 48, editor revisions 818, media 55, audit rows 1578, migrations 95; both queries reported zero writes.

Aszi's actual Windows native retest on the same saved r68 page confirmed: direct embedded preview with slide B selected remained at `2 / 2` across 1440→880→390→880→1440 without reload. Authored ratios and image boxes were desktop `720 / 580`, 1320×1063.328px; tablet `4 / 3`, 829×621.75px; mobile `3 / 4`, 351×468px. Fresh loads at each viewport started at `1 / 2` and matched all 22 nodes' tag, relative geometry and listed computed styles exactly (zero diffs). Console errors/warnings: 0. Temporary tabs closed, viewport reset, r68 remains `Mentve` at phone390, no content or D1 writes. The targeted carousel slice now has native PASS evidence; the overall PRE-06 row remains PARTIAL because this is one synthetic QA page and not the full Canvas/public render matrix. D-06 stays OPEN / NOT CERTIFIED.

Exact-SHA CI for `c5147b5fd683279e078365fcb191e692f6808f4c` passed: F0 `53148514402`, Worker source smoke `53148514306`, Editor Core `53148514271` (19/19 jobs), and Twitch Integration `53148514347` (all steps successful; reviewed-stage deploy correctly skipped). The canonical plan and active-point audit run on the subsequent docs-only commit. [Row register](youfreely-d06-row-evidence-register-2026-12-30.md).
