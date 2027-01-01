# D-06 INS-12 audio/video stop regression and scoped owner evidence — 2027-01-01

## Scope

The existing real Worker + isolated D1/R2 + Chromium lifecycle test already covers synthetic WAV, MP3, OGG, and WebM upload; authenticated private preview; authored source and poster Save; Editor reload; explicit Publish; public MIME and exact bytes; and browser playback. This test-only addition makes the manual stop postcondition explicit: after public playback starts, the test calls `pause()` and requires the media element to report `paused === true` for every supported audio and video fixture.

This regression does not change runtime code, Page Model, authorization, D1/R2, Save/Publish semantics, or feature acceptance status.

## Tenant boundary

The normal secondary-site deny remains in place. The existing `tests/web013-tenant-admin-stage.test.js` route test returns **1/1 PASS** and continues to assert **403** for secondary-host `/api/admin/editor` and the other gated Admin surfaces. This preserves the default fail-closed behavior; it is not proof of two-tenant Editor Save/Publish because the compatibility `/creator/{slug}` route is limited to `DEFAULT_SITE_ID`. No grant or auth gate was added, and TEN-10 cross-tenant Editor acceptance remains OPEN.

## Owner-observed, separately scoped evidence (Aszi, 2027-01-01)

- **UI-02:** selected Heading and breadcrumb remained selected across Design/Content and canvas-focus changes; the Editor stayed in its saved state.
- **INS-10:** a temporary reorder to B,A was visible; an invalid mobile 21:1 ratio showed a linked validation error; all three ratio settings remained; two Undo actions restored A,B and the saved state.
- **UI-08:** on Windows Chrome, r62 with `palette-search-hu=v1`, searching `képlapozó` exposed one enabled Carousel / Részleges result with keyboard focus. Return inserted a new unsaved Carousel beside the original, with zero diagnostics; Undo restored the original. Rich Text search and Hungarian no-results behavior also passed. Clear/reload returned to r62, phone390, 38 pages, no selection and zero errors.

These were scoped native observations, not full row acceptance. They did not Save, Publish, create a page, or write production D1. They do not certify UI-02, INS-10, UI-08, D-06, or the full Editor.

## Baseline release and validation

The exact parent `41be543a6d38d10499b71c0baaa7c6d6ec0d8810` had all six hosted workflows green before this test-only commit. Cloudflare Build `498b0046` succeeded; Worker version `be6910ca-8ef8-4c23-a5e5-8a4f3c03d943` (#5264) had 100% traffic. The reported SELECT-only D1 ledger read showed 95 ledger rows, 681 schema objects and 48 page rows, with zero writes. This batch adds no deployment or production data operation.

On the isolated candidate, syntax, `git diff --check`, the canonical plan contract (cursor 77.44.7.D, 396 IDs, 13 master files; acceptance NOT_CERTIFIED), feature traceability (396/396), and the unchanged tenant route test (1/1) passed. The full Miniflare/Chromium media file was not run locally because this environment has a known Miniflare/EPERM hang. The added assertion therefore still requires the new exact-SHA hosted Editor Core run, including shard 12 `test:media:storage`. Do not count the pre-change parent CI as validation of this assertion.

## Status

No feature-acceptance status was promoted. D-06 and the full Visual Editor remain **OPEN / NOT CERTIFIED**. No production D1/R2 write, runtime change, or new cost occurred.
