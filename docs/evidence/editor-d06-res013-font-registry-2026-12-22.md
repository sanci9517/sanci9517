# RES-013 bundled font registry slice — 2026-12-22

## Scope and boundary

The Visual Editor now gets its permitted font-family names, labels, local asset references, source weight ranges, style/synthesis policy and fallback stacks from one registry: `public/editor-v2/core/font-registry.js`. Inspector validation, Rich Text normalization, Canvas rendering and the public Page Model renderer consume that registry. The Editor and public page use the same versioned `type.css`; Caveat's two licensed WOFF2 subsets were moved there from the invitation-only widget stylesheet so the same family is available to ordinary page typography on both surfaces.

Bundled source coverage is recorded accurately: Inter 400–700, Bricolage Grotesque 600–800 and Caveat 600. Normal and italic authoring remain available; CSS synthesis policy is explicit when a bundled face does not contain a requested variant. System families carry their corresponding platform fallback stacks. No font files, npm dependencies, service, D1 schema or R2 objects were added.

The security regression rejects an unregistered family and a CSS/script-like value. The page model still stores the selected family name, not a new asset ID. This is only a bundled-font registry and fallback slice: site-owned font upload, rights workflow, same-site asset IDs, use/reference graph, replacement impact, private asset access denial and their two-tenant lifecycle are still open. RES-013 stays PARTIAL_SOURCE / NOT_RECERTIFIED; D-06 and 77.44.7.D stay OPEN / NOT CERTIFIED. Manual and device acceptance remain deferred until full Visual Editor acceptance.

## Verification

- `node --test public/editor-v2/tests/font-registry.test.js public/editor-v2/tests/inspector-richtext.test.js tests/editor-public-asset-cache-bust.test.js`: 52/52 PASS.
- `npm run test:editor`: 773/773 PASS, including typecheck and public-source smoke coverage.
- `npm run test:web013`: 165/165 PASS; the required deploy:safe migration-safety gate PASS.
- `EDITOR_TYPOGRAPHY_TYPES=heading CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-inspector-typography-partial-types.test.js`: 1/1 PASS; verified fallback on Editor Canvas and published preview, draft-only Save, reload, separate Publish, and responsive typography/reset for a heading. The legacy default matrix covers every PARTIAL type; that local unfiltered run was stopped after 19 minutes without completing. On follow-up SHA `9d6e2a1`, Editor Core browser shard 0 passed with the updated stack expectation.
- `CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-inspector-breakpoint-lifecycle.test.js`: 1/1 PASS after updating its computed CSS expectation to `fontFamilyStack('Georgia')`.
- `python3 scripts/build-feature-traceability.py --check`: 396 mappings PASS; acceptance remains NOT certified.
- `python3 scripts/plan_contract.py`: PASS.
- `git diff --check`: PASS.

## Release and CI

- Runtime commit: `a7181c300e8f9170a9805a2ccdc1d97a55cbdea3`, pushed by normal fast-forward to `v2/foundation`.
- Cloudflare Worker deployment `804f8e92-ef2f-4122-9a3e-39d130b5068a`; version `aec3ddb8-9775-4282-b0cf-57e897327c89`, traffic 100% (`2026-12-22T10:06:10Z`). `/api/health` returned 200 and `ok:true`.
- Public SHA-256 comparisons matched local bytes for `font-registry.js`, `canvas-engine.js`, `property-values.js`, `property-registry.js`, `schema.js`, `page-renderer.js`, `type.css`, Caveat Latin and Caveat Latin-extended.
- Production D1 SELECT-only preflight and postflight were identical: migration 80 / `0078_media_asset_caption.sql` and migration 79 / `0077_media_rights_lifecycle.sql`; each query wrote 0 rows. No migration, D1 data write or R2 change was performed.
- Exact-SHA CI on the runtime SHA: Active Point Audit #1342, F0 #2814, Worker source smoke #1042 and Twitch #3911 passed. Editor Core #4541 exposed an outdated fallback expectation in `tests/browser/editor-inspector-partial-types.test.js`; follow-up `9d6e2a1` aligned it to the registry. On that docs/test SHA, Plan #1795, F0 #2815, Twitch #3912 and Active Point Audit #1343 passed. Editor Core's main job and 14 shards passed; shard 14 exposed the second stale Georgia fallback expectation, fixed at `1ec42ac`. Shard 3 reported independent pixel-threshold failures in responsive geometry and pointer movement, pending the full follow-up verification.
- Plan CI #1796 correctly rejected the updated breakpoint test's stale source fingerprint. Traceability was regenerated: `python3 scripts/build-feature-traceability.py --check` confirms 396 mappings and `python3 tests/plan-contract.test.py` passes 22/22; the final docs-only commit records this refreshed mapping and a new exact-SHA CI run.
- The existing Cloudflare service and `deploy:safe` path were used; this release added no D1 migration, production write, new service or dependency.

## Canvas inheritance follow-up

The Editor Canvas now leaves an unauthored `fontFamily` unset, matching the public renderer's inherited typography. It no longer introduces a Canvas-only `system-ui` stack that can change text geometry inside centered Flex/Grid layouts. Explicitly authored families still use the canonical registry stacks. The Editor entry, Canvas engine and public renderer cache URLs were refreshed along the active runtime paths.

- `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js`: 116/116 PASS, including absent-family inheritance and explicit Georgia stack coverage.
- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-name-pattern='responsive layout recipes preserve draft/public isolation' tests/browser/editor-responsive-layout.test.js`: 1/1 PASS; Canvas and public Flex/Grid geometry matched at all tested breakpoints.
- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-name-pattern='without implicit publishing' tests/browser/editor-canvas-keyboard-move.test.js`: 4/4 PASS; desktop pointer scaling, keyboard undo/redo, mobile touch and resize controls remain local draft operations. Pointer geometry allows the documented 6 CSS-pixel alignment threshold.
- `node --test tests/editor-public-asset-cache-bust.test.js`: 19/19 PASS; the active Editor, Canvas and public renderer cache graph is checked.
- `python3 tests/plan-contract.test.py`: 22/22 PASS; `python3 scripts/build-feature-traceability.py --check`: 396 mappings PASS.

The follow-up runtime fix is commit `dbf198ca0a321d0ef07c446ce4d15c118aef759f` on `v2/foundation`, pushed by normal fast-forward. Exact-SHA Editor Core #4547 passed all 17 jobs (main plus 16 shards); F0 #2820 and Twitch #3917 passed. The shard manifest includes the public YouTube feed browser test and the shard-balance/subreaper check passed. The deploy-safe migration gate passed with no D1 migration applied.

Production verification on 2026-12-22: Worker `sanci9517-streamer-brand` version `dcfd9ec8-a311-4b14-a72c-e73285953c31` is the latest deployment at 100%. `/api/health` returned HTTP 200 with `ok:true`. SHA-256 matched the local source for the deployed Canvas engine (`0057f637806eecc102d20eea6c627eaea467ee78d05876864612fb1178f8f606`), Editor entry (`9d6bab99809ddef6773ba78b56ca832a243b260be2fe2e611602386053c6e1c7`) and public page renderer (`2e908608492153dba6cf168b3ea92e31e8f86ac2f54491ab747200ce168942b5`). No production D1 or R2 changes were made.

The Canvas inheritance/runtime follow-up therefore has exact-SHA CI and production source verification. This does not close D-06 / 77.44.7.D: RES-013 stays PARTIAL_SOURCE / NOT_RECERTIFIED, and the full Visual Editor acceptance plus site-owned font upload, rights and lifecycle requirements remain open. Owner-controlled manual Visual Editor acceptance is now the next gate.
