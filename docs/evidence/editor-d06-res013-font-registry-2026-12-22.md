# RES-013 bundled font registry slice — 2026-12-22

## Scope and boundary

The Visual Editor now gets its permitted font-family names, labels, local asset references, source weight ranges, style/synthesis policy and fallback stacks from one registry: `public/editor-v2/core/font-registry.js`. Inspector validation, Rich Text normalization, Canvas rendering and the public Page Model renderer consume that registry. The Editor and public page use the same versioned `type.css`; Caveat's two licensed WOFF2 subsets were moved there from the invitation-only widget stylesheet so the same family is available to ordinary page typography on both surfaces.

Bundled source coverage is recorded accurately: Inter 400–700, Bricolage Grotesque 600–800 and Caveat 600. Normal and italic authoring remain available; CSS synthesis policy is explicit when a bundled face does not contain a requested variant. System families carry their corresponding platform fallback stacks. No font files, npm dependencies, service, D1 schema or R2 objects were added.

The security regression rejects an unregistered family and a CSS/script-like value. The page model still stores the selected family name, not a new asset ID. This is only a bundled-font registry and fallback slice: site-owned font upload, rights workflow, same-site asset IDs, use/reference graph, replacement impact, private asset access denial and their two-tenant lifecycle are still open. RES-013 stays PARTIAL_SOURCE / NOT_RECERTIFIED; D-06 and 77.44.7.D stay OPEN / NOT CERTIFIED. Manual and device acceptance remain deferred until full Visual Editor acceptance.

## Verification

- `node --test public/editor-v2/tests/font-registry.test.js public/editor-v2/tests/inspector-richtext.test.js tests/editor-public-asset-cache-bust.test.js`: 52/52 PASS.
- `npm run test:editor`: 773/773 PASS, including typecheck and public-source smoke coverage.
- `npm run test:web013`: 165/165 PASS; the required deploy:safe migration-safety gate PASS.
- `EDITOR_TYPOGRAPHY_TYPES=heading CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-inspector-typography-partial-types.test.js`: 1/1 PASS; verified fallback on Editor Canvas and published preview, draft-only Save, reload, separate Publish, and responsive typography/reset for a heading. The legacy default matrix covers every PARTIAL type; that local run was stopped after 19 minutes without completing. A later unfiltered Editor lifecycle test is running after updating its expected family stack to match the registry.
- `python3 scripts/build-feature-traceability.py --check`: 396 mappings PASS; acceptance remains NOT certified.
- `python3 scripts/plan_contract.py`: PASS.
- `git diff --check`: PASS.

## Release and CI

- Runtime commit: `a7181c300e8f9170a9805a2ccdc1d97a55cbdea3`, pushed by normal fast-forward to `v2/foundation`.
- Cloudflare Worker deployment `804f8e92-ef2f-4122-9a3e-39d130b5068a`; version `aec3ddb8-9775-4282-b0cf-57e897327c89`, traffic 100% (`2026-12-22T10:06:10Z`). `/api/health` returned 200 and `ok:true`.
- Public SHA-256 comparisons matched local bytes for `font-registry.js`, `canvas-engine.js`, `property-values.js`, `property-registry.js`, `schema.js`, `page-renderer.js`, `type.css`, Caveat Latin and Caveat Latin-extended.
- Production D1 SELECT-only preflight and postflight were identical: migration 80 / `0078_media_asset_caption.sql` and migration 79 / `0077_media_rights_lifecycle.sql`; each query wrote 0 rows. No migration, D1 data write or R2 change was performed.
- Exact-SHA CI on the runtime SHA: Active Point Audit #1342, F0 #2814, Worker source smoke #1042 and Twitch #3911 passed. Editor Core #4541 exposed an outdated fallback expectation in `tests/browser/editor-inspector-partial-types.test.js`; the follow-up updated it to the canonical registry stack. On docs/test SHA `9d6e2a17187c9ac80b8a2f327e5f8f5fa542e1bd`, Plan #1795, F0 #2815, Twitch #3912 and Active Point Audit #1343 passed, and the Editor Core main job plus 14 layout shards passed. Shard 14 found a second stale `Georgia` fallback expectation in the breakpoint lifecycle test; the follow-up now uses the registry stack. Shard 3 had independent pixel-threshold failures in responsive geometry and pointer movement. The exact-SHA Editor Core run on the final test fix will determine whether those measurements are transient or need product/test correction.
- The existing Cloudflare service and `deploy:safe` path were used; this release added no D1 migration, production write, new service or dependency.
