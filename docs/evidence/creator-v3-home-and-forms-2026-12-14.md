# Creator V3 Home and Forms Inspector — 2026-12-14

**Status: PARTIAL / OPEN / NOT CERTIFIED.** This release brings the registered Creator home onto the shared V3 Admin shell and routes the Editor's Forms Inspector through Creator-scoped, session-fenced endpoints. It does not certify full Admin-module parity or close `77.44 / WEB-011 → 77.44.7.D / D-06`.

## Changes

- `/creator/{slug}` now renders the shared Admin V3 home and shell, with the current site's name and site-scoped data. The previous Creator pages/media/navigation/starter tools remain available inside a disclosure while their routes are migrated. The shell includes the path-bound Creator logout control.
- Creator Home reads its own session, pages, site settings, and schedule through Creator routes; unscoped integration metrics are suppressed. Site names are HTML-escaped before insertion.
- Visual Editor Forms Inspector GET/POST/PATCH/DELETE operations use `/creator/{slug}/forms`, with same-origin, active session/site, owner and membership fences. The existing Admin Forms API remains supported.
- Editor's new-page action waits for the user/site preference boot to finish before requesting saved templates.
- The two-Creator Chromium/Worker/D1 flow covers Home routing, own-page creation, editor components/templates, Forms isolation and negative cross-tenant requests, session revocation, logout, and the existing page lifecycle paths.

## Local verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — **1/1 PASS**.
- `npm run test:editor` — **PASS**; Editor core suite reports **728/728**.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/editor-forms-inspector.test.js` — **9/9 PASS**.
- `npm run test:forms` — **121/121 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js tests/forms-contract.test.js` — **54/54 PASS**.
- `npm run test:admin-home` — **29/29 contract tests and 8/8 preferences route tests PASS**.
- `node --test tests/integrations-admin-contract.test.js` — **4/4 PASS** after updating the CI startup assertion for `editorBootReady`.
- `npm run typecheck`, `python scripts/plan_contract.py`, `python scripts/check-canonical-plan.py`, `python scripts/audit-active-plan-point.py`, `npm run test:web013:migration-gate`, `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 547 assets, 3,236.07 KiB upload estimate. No deployment was made by this command.
- Production D1 preflight: `SELECT name FROM d1_migrations ORDER BY name DESC LIMIT 12`; 12 rows read, `rows_written=0`, `changed_db=false`. No migration or data write was run.

## Release and hosted checks

- Runtime commit: `e9236a09de1985496ff388669db5944b98638df7` on `v2/foundation`.
- Cloudflare Workers Build `b0fce974-2d47-4530-8913-9836e5708826` — **success**, exact commit, `npm run typecheck` then `npm run deploy:safe`.
- Deployment `e68f91fb-2809-4b37-b911-22a4fafe4fd8`; version `48f3e67d-a1b2-4165-b90e-2d2d00647bdb`; **100% traffic**.
- Exact-SHA Production Worker source smoke `49386885581` — **success**. Production `/api/health` returned HTTP 200.
- Production SHA-256 equals the working source for `admin-shell.js` (`161366c9…ac1ca6e`), Editor `app.js` (`5c8adf05…b934e562df`), and Forms Inspector (`6a833b41…b3a5b5c11`). Their deployed cache keys were verified. Protected backing `editor-v2/index.html` returns HTTP 410 when fetched directly; its authorization-gated route is covered by the source-smoke workflow.
- The first Editor Core run (`49386885460`) failed only because `tests/integrations-admin-contract.test.js` still asserted the pre-boot-gate source text. Test-only commit `d686676574aca7e34a177ab29a2abc8da89000d4` updates that assertion; it changes no runtime source and is excluded from Cloudflare builds. The d686 F0 run (`49387378888`) and Twitch Integration run (`49387378864`) both **PASS**. The exact-SHA Editor Core run (`49387379006`) is still in `Run Editor browser layout regression`; later schedule/domain/Brand Kit steps have not run yet, so Editor Core is not marked PASS.

## Remaining acceptance

- `77.44.7.D / D-06` stays **OPEN**. Full Editor authoring and lifecycle parity, published Canvas/Public equivalence, and the remaining required desktop/mobile/light/dark/accessibility checks are not certified by this slice.
- The entire Admin module set is not yet available through Creator-scoped routes. The compatibility tools are still folded below the shared V3 Home.
- Live signed-in acceptance by two real Creator accounts, including physical desktop/Android review, remains **UNVERIFIED**; the automated two-tenant Worker/Chromium fixture passed.
- No production D1 migrations, R2 writes, or new services were used.
