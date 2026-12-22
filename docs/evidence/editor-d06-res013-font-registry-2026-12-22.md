# RES-013 bundled font registry slice — 2026-12-22

## Scope and boundary

The Visual Editor now gets its permitted font-family names, labels, local asset references, source weight ranges, style/synthesis policy and fallback stacks from one registry: `public/editor-v2/core/font-registry.js`. Inspector validation, Rich Text normalization, Canvas rendering and the public Page Model renderer consume that registry. The Editor and public page use the same versioned `type.css`; Caveat's two licensed WOFF2 subsets were moved there from the invitation-only widget stylesheet so the same family is available to ordinary page typography on both surfaces.

Bundled source coverage is recorded accurately: Inter 400–700, Bricolage Grotesque 600–800 and Caveat 600. Normal and italic authoring remain available; CSS synthesis policy is explicit when a bundled face does not contain a requested variant. System families carry their corresponding platform fallback stacks. No font files, npm dependencies, service, D1 schema or R2 objects were added.

The security regression rejects an unregistered family and a CSS/script-like value. The page model still stores the selected family name, not a new asset ID. This is only a bundled-font registry and fallback slice: site-owned font upload, rights workflow, same-site asset IDs, use/reference graph, replacement impact, private asset access denial and their two-tenant lifecycle are still open. RES-013 stays PARTIAL_SOURCE / NOT_RECERTIFIED; D-06 and 77.44.7.D stay OPEN / NOT CERTIFIED. Manual and device acceptance remain deferred until full Visual Editor acceptance.

## Verification

- `node --test public/editor-v2/tests/font-registry.test.js public/editor-v2/tests/inspector-richtext.test.js tests/editor-public-asset-cache-bust.test.js`: 52/52 PASS.
- `npm run test:editor`: 773/773 PASS, including typecheck and public-source smoke coverage.
- `npm run test:web013`: 165/165 PASS; the required deploy:safe migration-safety gate PASS.
- `EDITOR_TYPOGRAPHY_TYPES=heading CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-inspector-typography-partial-types.test.js`: 1/1 PASS; verified family fallback on Editor Canvas and published preview, draft-only Save, reload, separate Publish, and responsive typography/reset flow for a heading. The legacy default matrix covers every PARTIAL element type and is still available without the filter; its local run was stopped after 19 minutes without completing, so this evidence does not claim the full matrix passed.
- `python3 scripts/build-feature-traceability.py --check`: 396 mappings PASS; acceptance remains NOT certified.
- `python3 scripts/plan_contract.py`: PASS.
- `git diff --check`: PASS.

## Release and CI

Runtime commit, required exact-SHA CI, Worker deployment ID/version/traffic, production health, changed-asset hash comparisons and D1 SELECT-only pre/postflight are recorded after the authorized release. The Worker release process uses its existing Cloudflare service and `deploy:safe`; no D1 migration or production write is part of this slice.
