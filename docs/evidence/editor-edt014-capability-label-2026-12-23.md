# EDT-014 / 77.44.1 — palette capability-label slice (2026-12-23)

## Result

The Editor palette exposes insertable types with a label that matches the canonical capability matrix. The browser regression checks every visible palette insertion control against \`getElementCapability(type)\`: PARTIAL renders as **Részleges**, PLANNED as **Tervezett**, and any other status as **Nem elérhető**. The element remains insertable where permitted. Existing lock/visibility and unsupported-publication guards remain exercised by the same insertion suite.

This closes only the status-transparency slice. The broader EDT-014 lock, hierarchy, visibility and all-type acceptance remain partial/open.

## Verification

- \`CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-element-insertion.test.js\`: **12/12 PASS**, including all visible palette insertion types, lock boundaries, Save versus Publish, and responsive Schedule/YouTube insertion paths.
- Runtime source is unchanged. The exact test commit is \`9e38487004190177556085c2d2e0b863ecbc1f00\`; the Worker source remains \`374b3791c71f626a90eef0b5d5777ba0b3c58c2d\`.
- No Worker deployment, D1 write/migration, R2 write or public-page change was made for this test-only slice.

## Hosted CI

- F0 baseline #2856: PASS.
- Twitch Integration Check #3953: PASS.
- Editor Core #4583: **PASS**, editor-core plus all 16 layout shards (17/17 jobs).

## Acceptance boundary

EDT-014 is recorded as **PARTIAL**, alongside the existing lock/visibility evidence in \`editor-d06-edt014-visibility-2026-12-19.md\`. The updated test-only commit \`9e38487004190177556085c2d2e0b863ecbc1f00\` has exact-SHA F0, Twitch and Editor Core CI PASS. This palette regression does not certify all 73 partial types' complete Inspector behavior, lock and hidden-state lifecycle, all device sizes, or the full Visual Editor. The canonical cursor remains \`77.44 / WEB-011 → 77.44.7.D\`, OPEN / NOT CERTIFIED. Owner-controlled bundled manual/device acceptance remains deferred until requested.
