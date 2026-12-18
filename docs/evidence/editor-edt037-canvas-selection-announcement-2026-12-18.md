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

## Exact-SHA release

- Runtime commit: `adaf160e4d9ae34b73e4ec79a4180fb0f6fa930b`, fast-forward to `v2/foundation`.
- Exact-SHA Editor Core run `50383846643` — **SUCCESS**, all 12 layout shards passed; total workflow time 8:47.
- Exact-SHA Twitch Integration `50383846778` — **SUCCESS**; optional reviewed-Twitch deployment step **SKIPPED**.
- Exact-SHA F0 baseline `50383846115`, Canonical Plan `50383846055`, Active Point Audit `50383846318`, Production Worker source smoke `50383846230` — **SUCCESS**.
- Automatic Cloudflare deployment created `2026-12-18T20:40:14Z`; Worker version `f5e18991-2305-4d51-8c6a-7d63c4c4ea4b`, **100%** traffic.
- `/api/health` — **HTTP 200**.
- Production SHA-256 equals the local commit for `public/editor-v2/index.html` (served at `/editor-v2/`): `45aa6d515b32b38d1ad0082cedd60211da5f156bc7b545cbc6c7ffab053225f3`; and `public/editor-v2/app.js`: `eef21d6aa6ec264ea3cda4efa7b453dad250cbba4c130d79cbcd37ce98e693c0`. The exact-source smoke independently passed.
- Production D1 preflight was SELECT-only: 565 rows read, 0 rows written, `changed_db=false`; no migration or R2 operation.

The new code is a scoped accessibility improvement and partial automated evidence for `EDT-037`. It does not complete keyboard-only/screen-reader Editor acceptance, D-06, `77.44.7.D`, or the full Visual Editor. Save remains separate from Publish.
