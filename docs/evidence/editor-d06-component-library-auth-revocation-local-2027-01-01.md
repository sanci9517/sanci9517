# D-06 Component Library access-revocation race — local regression — 2027-01-01

## Scope and result

Added a focused real-Chromium regression for the main Component Library: a list refresh receives `403 SITE_ACCESS_DENIED` while an older detail request is still pending. The denial clears the previously loaded list and detail, disables creation, and a later successful response from the old request cannot repopulate private content. Refreshing the same denied context does not silently issue another request.

- Focused regression: **1/1 PASS**.
- Complete `tests/browser/editor-component-library.test.js`: **15/15 PASS**.
- `git diff --check`: **PASS**.
- This is local automated coverage of existing client behavior. It makes no runtime change and does not establish owner or production acceptance.

## Exact-source CI and owner observation

The exact parent `1254f0dde868dac743a3803459c703b12726c7ea` had Editor Core run `53124350881` completed **SUCCESS**, with all **19/19 jobs** successful, including Editor layout shard 12. This run predates this regression and is recorded as baseline only; it does not validate the added test.

Aszi's 11:15 native r62 observation is separately scoped: in the unchanged Editor, the Carousel and private visitor A/B view responded to arrow-key navigation, and Escape returned focus to the opener. This is keyboard/focus evidence; it does not prove physical touch, swipe, or drag acceptance.

At the read-only Worker check, deployment `e159a582-ed47-4d12-b0ce-4997524c3510` served version `be6910ca-8ef8-4c23-a5e5-8a4f3c03d943` (#5264) at 100% traffic. No Worker deployment, production D1/R2 operation, or public asset change is part of this test/docs slice.

## Acceptance boundary

No feature-acceptance status is promoted. TEN-05 remains BLOCKED and the D-06 / Visual Editor acceptance remains OPEN / NOT CERTIFIED. The user-facing physical touch/device sweep and the broader owner acceptance still require their existing acceptance gate. No new dependency or paid service was added; cost **0 Ft**.
