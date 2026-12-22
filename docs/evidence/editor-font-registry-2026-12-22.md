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

This verifies the first-party Caveat option and cache delivery through the existing Editor and public page paths. It does not establish a user-uploadable font asset registry, licensing/ownership workflows, full per-font weight/style availability, two-Creator production acceptance, or completion of `RES-013`, `77.44.7.D`, D-06, or the Visual Editor. No D1/R2 data or schema changed. Production release and exact-SHA CI are pending.
