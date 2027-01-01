# PUB-08 invalid publication proof map

**Narrow result:** existing controlled local tests cover the requested invalid page/form publication boundary. PUB-08 is updated to **PARTIAL** in the D-06 manual row register to reflect the verified synthetic route coverage; the complete D-06/Editor remains **OPEN / NOT CERTIFIED**. No new product or test code was required.

## Existing proof

### Invalid Form binding, initial and existing page Publish

`tests/f0-3-route-integration.test.js` runs the real route handlers against an in-memory SQLite fixture. Its existing tests cover:

- `initial publication and Editor publication share form binding, site scope, and draft-only semantics`: draft, archived, and cross-site Form bindings reject both initial page publication and existing-page Publish with `FORM_NOT_PUBLISHED`; pages, revisions, publication snapshots and audits stay unchanged. Draft-only page creation succeeds, then the same Form may be published after its own state is explicitly changed to valid.
- `concurrent form archival at the publication transaction boundary blocks initial and existing page publication`: a Form archived after route preflight but before the atomic D1 batch makes both publication paths fail with `FORM_NOT_PUBLISHED`; no page, revision, publication snapshot, or audit write survives. A later valid Form state permits a deliberate retry.
- Existing invalid authored CTA and Card CTA cases preserve their repairable draft, reject Publish, and leave the prior public snapshot and revision unchanged.

Exact check on this candidate:

```sh
node --experimental-loader ./tests/ts-extension-loader.mjs tests/f0-3-route-integration.test.js
```

Result: **52 total, 50 passed, 0 failed, 2 intentionally skipped** (the isolated authored-scope feature-flag fixtures), 2.88 s. The checked test file is unchanged from parent `282252b7104a0522e3c06efe039aa25a9165d8bf`, Git blob `2a70ccc26b58fcbd3b7b7533501746d986e39747`.

### Empty/invalid initial page publication

`tests/web013-tenant-pages-editor.test.js`, test `page creation validates initial publication while keeping draft creation separate`, rejects an empty-heading initial publication with `409 / INCOMPLETE_EDITOR_CONTENT` and a full pages/revisions/audit snapshot comparison. The same content remains saveable as an unpublished draft; valid initial publication still succeeds.

The documented run was **42/42 PASS** on `d98fab132b93298501c40f7ecd7330c1335df7d7`. This test file's Git blob (`d4410929599cbcc4fbba72909ec5e56ea7e16b76`) and the relevant `admin/pages`, `admin/editor`, `editor-publication`, and `editor-validation` blobs are byte-identical at that run and parent `282252b`; the prior result is reused, not rerun.

### Existing published page with an invalid saved draft

`tests/browser/media-worker-storage.test.mjs` contains the real Worker/Miniflare/Chromium case `real Worker image upload, draft usage navigation, Publish and archive with local D1/R2`. The invalid CTA branch saves malformed content as a draft, calls the Worker Publish route directly, expects `409 / INCOMPLETE_EDITOR_CONTENT`, and compares the complete fixture state and anonymous published response with the valid pre-error baseline. The test file is unchanged from parent `282252b` (Git blob `979c1312adcef17d862d144969963242fd89f497`). This map does not claim a new run of that long browser test; the related actual-Worker malformed-CTA repair evidence is historical at [D-02 evidence](editor-d02-malformed-cta-load-repair-2026-11-16.json).

## Acceptance boundary

These are synthetic local route/D1 proofs; they do not prove an owner-operated production publication or certify D-06. No runtime, D1/R2 production data, public asset, protected reference, 396-ID acceptance status, canonical cursor, or release was changed. The separate 396-ID registry remains unchanged. Exact hosted CI for this local evidence-only follow-up was not run.
