# D-06 — responsive Inspector reset/focus test compatibility (2026-12-30)

**Status: local regression correction PASS; exact-SHA CI follow-up pending.** Active cursor remains `77.44 / WEB-011 → 77.44.7.D`; full Editor and D-06 remain OPEN / NOT CERTIFIED.

## Verified CI failure and cause

On runtime commit `1e7ce572cf2eaa2ee8adc09bc946ae6173c5a730`, five of six exact-SHA workflows passed. Editor Core run `52712280910` failed only `Creator interaction and motion regressions` job `163137227889`, where `tests/browser/creator-sticky-release.test.mjs` timed out selecting the height unit because its Inspector group locator matched a complete text label with English viewport names. The current Inspector correctly appends the Hungarian active view label, for example `GeometriaAsztali`; the test therefore never expanded the group. This was a test locator failure, not a hidden or unusable production control.

## Correction and local checks

The test helper now locates the semantic `<strong>` group title independently of the appended active-view label, asserts exactly one group, expands it, and checks that the height unit selector is visible before use. This keeps the regression sensitive to a genuinely hidden control. The isolated Creator/Worker sticky lifecycle regression passes **1/1** after the correction. The integrated responsive layout browser suite on `1e7ce572` passes **6/6**, including the active-view reset labels, keyboard focus, Undo/Redo, width threshold feedback, and no implicit page writes. No runtime source, Worker binding, D1, R2, publication, or account data changed in this test correction.

The original runtime commit is already deployed on the existing Worker at 100%; the exact Worker asset hashes were read back and match the committed source. This follow-up needs exact-SHA CI, not another Worker deployment.

