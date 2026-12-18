# EDT-037 canvas selection announcement — 2026-12-18

## Scope

The Editor now exposes a polite, atomic screen-reader status for the currently selected canvas/layer node. It announces the bounded node name (or type fallback), the selection count when multiple nodes are selected, and the cleared-selection state. The announcement is updated only when its message changes. It remains separate from the Page Model and does not alter selection, save, publish, or authorization behavior. Keyboard movement continues to report the changed coordinates through the existing live Save status.

## Checks

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-canvas-keyboard-move.test.js` — **4/4 PASS** at 390 and 1366 px, including the accessible node-name announcement, keyboard move/resize, undo/redo and separate Save/Publish assertions.
- `npm run test:editor` — **736/736 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS** with the new Editor app cache identity.
- `npm run typecheck` — **PASS**.
- `npm run test:web013:migration-gate` — **PASS**.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396 source mappings.
- `python3 scripts/audit-active-plan-point.py` — **PASS**, cursor `77.44 / WEB-011 → 77.44.7.D`, acceptance NOT CERTIFIED.
- `python3 scripts/check-canonical-plan.py` — **PASS**.
- `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, Wrangler 4.130.0 read 553 assets, no deployment.
- Fresh remote D1 preflight, SELECT on `sqlite_master` for the migration ledger and Editor tables — **565 rows read, 0 rows written, `changed_db=false`**.

## Release status

Runtime source changed in `public/editor-v2/app.js` and `public/editor-v2/index.html`; `app.js` cache identity is `20261218-canvas-selection-announcement-v1`. This evidence is written before push and deployment verification; hosted CI, exact production Worker version/traffic, health and live asset hashes must be filled only after the runtime commit completes those gates.

The new code is a scoped accessibility improvement and partial automated evidence for `EDT-037`. It does not complete keyboard-only/screen-reader Editor acceptance, D-06, `77.44.7.D`, or the full Visual Editor. Save remains separate from Publish.
