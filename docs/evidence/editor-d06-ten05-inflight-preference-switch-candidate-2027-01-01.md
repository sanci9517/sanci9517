# D-06 / TEN-05 — queued preference write on account switch (candidate, 2027-01-01)

**State: targeted technical regression PASS; TEN-05 and D-06 remain OPEN / NOT CERTIFIED.** The candidate is reconciled to exact `v2/foundation` HEAD `d98fab132b93298501c40f7ecd7330c1335df7d7`, preserving the accumulated INS-10 commit and its files. No runtime source, production data, acceptance status, or protected reference was changed.

## Scope

The focused Chromium fixture holds the first user-A layer-tree preference PUT while a second change queues behind it. The shared session then switches to user B before the first response is released.

- **Positive:** the already-started request completes against user A, its original authenticated owner.
- **Negative:** when the queued write resumes, its fresh session check detects the owner change; no second preference PUT is sent and user B's preference remains empty.
- **No-write boundary:** Editor Save stays disabled and the fixture records no Save or Publish request.

This covers one isolated TEN-05 stale asynchronous preference-write path. It does not establish a full tenant role matrix, expired-session acceptance, complete stale-response/export coverage, live production behavior, or owner/physical device acceptance. The design is unchanged.

## Verification

- `node --check tests/browser/editor-layer-tree-persistence.test.js` — PASS.
- `node tests/browser/editor-layer-tree-persistence.test.js` — **31/31 PASS**, including the new account-switch regression.
- `node --experimental-loader ./tests/ts-extension-loader.mjs tests/web013-tenant-pages-editor.test.js` — **42/42 PASS**. Existing coverage includes role downgrade, membership revocation, logout and expired-session races on Save, Publish, unpublish and revision restore; rejected attempts preserve page snapshots, revisions, aliases and audit state.
- The exact-SHA `d98fab13` `public/editor-v2` tree was checked: **390/390 file blob hashes match**. The baseline browser test, `package.json`, and `package-lock.json` blob hashes also match. The candidate adds only the regression test and this evidence note.
- The tenant test file and its relevant `adminEditorRoute`, pages route and session module blob hashes also match the exact SHA.
- The default sandbox cannot bind the local test fixture (`EPERM`); the run used the approved local test execution permission. No external service or production write was involved.

## Release and remaining acceptance

This is a test/evidence-only batch: no Worker deploy, D1/R2 operation, or production mutation is needed. The current production Worker baseline is version `5264` (`be6910ca-8ef8-4c23-a5e5-8a4f3c03d943`) at 100% traffic. Exact branch/CI results are recorded in the thread report. Cost: **0 Ft**.

TEN-05 still needs its remaining owner and cross-device checks. Full D-06 acceptance still needs the row-by-row owner sign-off and physical OS/IME, reduced-motion, screen-reader, swipe/drag and iOS checks. TEN-07/08 are not certified by this slice. The 396-ID acceptance registry is unchanged; no ID is promoted to VERIFIED.
