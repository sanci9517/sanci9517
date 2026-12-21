# D-06 — Responsive Media Library image sources

**Status:** IMPLEMENTED SLICE; full `77.44.7.D`, D-06 and Visual Editor acceptance remain OPEN / NOT CERTIFIED. This slice adds independent tablet and mobile image assets; it does not implement width-density `srcset`/`sizes`, full media usage across every library type, or the remaining EDT-018 acceptance matrix.

## Behavior

- Authored and legacy image Inspectors can select separate tablet and mobile images from the current tenant's Media Library. The desktop image remains the fallback; an omitted responsive asset inherits that fallback.
- Canvas and the published renderer emit native `<picture>` sources at the current 641–1024px tablet and up-to-640px mobile breakpoints. Editor markup uses the private, same-site preview path; public markup uses the published media path.
- Publication validation enforces active same-site image ownership and image MIME for both responsive asset IDs. Media usage and archival guards include both references. A base image remains required as the desktop fallback; a responsive-only image cannot be published.
- Save changes only the draft; the published output changes only after the separate Publish action. No schema migration, D1 write, R2 operation, transformation service, dependency, or paid capability was added.

## Local verification

- `npm run test:editor` — **767/767 PASS**.
- `npm run test:media` — PASS; includes media publication, tenant scope, usage, archive, and migration regression suites.
- `node --test tests/browser/editor-legacy-media-parity.test.js` — **4/4 PASS**.
- `node --test tests/browser/editor-media-source-switch.test.js` — **6/6 PASS**, including 390px/1366px media authoring, draft Save/reload, no public change before Publish, and public picture sources after Publish.
- `npx tsc --noEmit`, `git diff --check`, `python3 tests/plan-contract.test.py` (**22/22**), `python3 scripts/build-feature-traceability.py --check` (**396 mappings**), `python3 scripts/check-canonical-plan.py`, and `npm run test:web013:migration-gate` — PASS.
- Wrangler 4.130.0 `deploy --dry-run` — PASS; 562 public assets, no upload.
- Production D1 migration-ledger check was read-only: latest migration remains `0078_media_asset_caption.sql`, 0 rows written.

## Release state

GitHub exact-SHA CI, Worker Build/deployment, production health and changed-asset hashes are **PENDING**. The pre-change production deployment remains the verified prior release until those checks complete. User drafts were not published by this development task.
