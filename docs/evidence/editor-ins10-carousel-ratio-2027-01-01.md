# INS-10 Carousel reorder and responsive ratio — scoped owner evidence

## Aszi's Windows Chrome observation

On 2027-01-01, Aszi tested the private QA carousel on the live `8ade068` runtime. The two synthetic slides A and B used their own alt text and captions.

- Inspector `1. elem: Le` moved slide B ahead of slide A. Canvas order, alt text and captions changed together.
- At phone width 390, the mobile ratio `3:4` produced a 366×488 carousel. A `21:1` value was rejected with linked `aria-invalid` feedback and the last accepted `3:4` Canvas geometry remained. Correcting the input to `3 / 4` cleared the message.
- Tablet used `4:3` and rendered at 402.8×302.1. Desktop used `720 / 580` and rendered at 1320×1063.3. The slide order remained B, A at the sampled device widths.
- Two Undo operations restored the original A, B order, alt text and authored ratios. Reload returned the saved QA page to r62, 38 page options, phone390, no selection, `Mentve`, and zero diagnostics.
- This owner check did not Save, Publish, or create a page; it verifies the edit-and-undo slice only.

## Local browser regression

Added an INS-10 positive/negative regression to `tests/browser/editor-content-system.test.js` alongside the existing Carousel and separate Save/Publish lifecycle coverage. It switches the Editor device scope to mobile, accepts `3:4`, rejects `21:1`, checks the linked range message and `aria-invalid`, confirms that the Canvas retains `3 / 4` and the rejected input makes no request, then corrects the field and returns to desktop to verify its independent `720 / 580` ratio. The existing lifecycle assertions now also prove that explicit Save preserves the mobile ratio, Editor reload restores it, and a separately published page opened at 390 px uses `3 / 4` while desktop uses `720 / 580`.

- `node --test --test-name-pattern='typed authored elements survive Inspector edits, reload and separate Publish with real accessible content and interactions' tests/browser/editor-content-system.test.js` — 1/1 PASS.
- The successful run used a detached local worktree at exact base `75bbe7dc5316203b3941d19a40c28f2b9a36e20a`. No runtime source was changed. The exact base's hosted workflows passed after the earlier transient shard retry, but these additional assertions were local-only and are not part of that hosted run.
- This is a local test-and-evidence candidate only. It has not been committed, pushed, or hosted in CI. The owner observation was made before the latest runtime and is not a manual test of this candidate. INS-10 and full D-06 acceptance are not promoted.
