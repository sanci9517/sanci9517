# RES-013 font picker support (2026-12-22)

## Change

The Visual Editor's registered font choices now include the existing first-party Caveat handwriting font. The Editor Inspector and structured Rich Text/Page Model accept the same `Caveat` family value. Both the Latin and extended-Latin WOFF2 faces are served from the repository's existing static assets and use `font-display: swap`; no remote font provider or new storage path is introduced. The shared Editor/public module release keys were advanced together so browser caches request the updated font allowlists and the existing public renderer.

## Verification

- `npm run test:editor` — 773/773 PASS, including TypeScript `tsc --noEmit`.
- `node --test tests/editor-public-asset-cache-bust.test.js public/editor-v2/tests/font-registry.test.js` — 21/21 PASS.
- `EDITOR_PARTIAL_TYPE_SHARD=0 CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-inspector-partial-types.test.js` — 1/1 PASS. Chromium loaded the local Caveat font, applied it through the Inspector, and verified the save, reload, separate publish, and responsive reset lifecycle.
- Feature traceability regeneration/check — 396 mappings PASS; `RES-013` is `PARTIAL_SOURCE`, acceptance remains `NOT_RECERTIFIED`.
- `python3 tests/plan-contract.test.py` — 22/22 PASS.

## Acceptance boundary

This verifies the first-party Caveat option and cache delivery through the existing Editor and public page paths. It does not establish a user-uploadable font asset registry, licensing/ownership workflows, full per-font weight/style availability, two-Creator production acceptance, or completion of `RES-013`, `77.44.7.D`, D-06, or the Visual Editor. No D1/R2 data or schema changed.

## Production and CI evidence

- Runtime commit: `ac48ce8ba4c3899ed7c177508b73529de685da6c` on `v2/foundation`.
- Cloudflare Worker deployment `2bd804b9-f0e5-45a2-b989-c6b5d8024e59`, version `7bde6674-f1a1-4d9f-b709-ea90f70830dc` (version 4934), serving 100% of traffic. `/api/health` returned HTTP 200 with `ok:true`; the routed Editor index remains authentication-gated (HTTP 410 without a session), while `/editor-v2/app.js` returned HTTP 200.
- Production Worker source smoke run #1041 passed. Downloaded production SHA-256 values matched the repository for `property-values.js`, `property-registry.js`, `schema.js`, `page-renderer.js`, `creator-widgets.css`, `caveat-latin.woff2`, and `caveat-latin-ext.woff2`.
- SELECT-only D1 postflight returned 115 tables and the same latest migration as preflight (`0078_media_asset_caption.sql`, 2026-12-16); `rows_written=0`. No migration or database write was part of this release.
- The first exact-SHA F0 run #2812 exposed an outdated CSS fixture matcher, not a runtime failure. After correcting that matcher, `npm run test:web013` passed 165/165 locally and follow-up F0 run #2813 passed on test commit `93d802dbb66ed299f378ba938ae4cd70d32ed488`.
- Exact-SHA Editor Core run #4539 for the runtime commit was still running when this evidence was recorded. That check and the complete Editor acceptance remain open until all required checks and human acceptance are verified.
