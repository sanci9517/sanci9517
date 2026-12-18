# EDT-001/002 Page Model hierarchy guard — 2026-12-18

## Scope and result

This is a scoped, automated follow-up for 77.44.7.D / D-06. It strengthens the shared server-side Page Model normalizer so a canonical Page Model cannot reach the Editor or public renderer with a disconnected, cyclic, dangling, duplicate-child, mismatched-parent, or invalid-root hierarchy. Unsupported Page Model schema versions fail closed. Existing documents that omit optional legacy `parentId`/leaf `children` fields remain readable; explicit parent links must still agree with the child arrays. No schema migration was introduced.

The authorized Editor Save/reload case proves tenant-scoped schema-v1 round-trip: the route saves and reloads the Page Model, increments the draft revision, and leaves the published snapshot, published revision, and publication flag unchanged. Invalid stored documents return `409 PAGE_NOT_MIGRATED` without rewriting draft/published bytes, creating revisions, or creating audit records. The test includes unsupported schema, non-root `rootId`, absent/wrong root, root/child parent mismatches, dangling and orphan nodes, duplicate child references, and a cycle.

## Verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='EDT-001 Page Model|shared Page Model normalization|published HTML exposes only published SEO metadata|preview and error HTML are noindex' tests/web013-tenant-pages-editor.test.js tests/web013-runtime.test.js` — 4 selected tests passed on the final fixture/normalizer behavior.
- `npm run typecheck` — PASS after the final runtime change.
- `npm run test:web013` — **163/163 PASS**.
- `npm run test:editor` — **735/735 PASS**.
- `python3 scripts/build-feature-traceability.py --check`, `python3 tests/plan-contract.test.py` (22/22), `python3 scripts/check-canonical-plan.py`, and `python3 scripts/audit-active-plan-point.py` — PASS.
- Production D1 read-only preflight: 37 active pages / 37 schema-v1 Page Models; 0 invalid roots, 0 invalid node shapes, 0 invalid hierarchies. `rows_written=0`, `changed_db=false`. The query inspected aggregates only; no page content was returned.
- Post-deployment D1 read-only counts remain 46 pages / 793 revisions; `rows_written=0`, `changed_db=false`. No migration was applied.
- `npx wrangler deploy --dry-run` and the `deploy:safe` migration-safety gate — PASS. GitHub exact-SHA workflows for `e81a7c89d673565606b16205340c3420e2309c93`: Editor Core #4423, F0 #2697, Canonical Plan #1695, active-point audit #1250, Production Source Smoke #967 and Twitch #3794 — all PASS.
- The runtime commit is `d1b0cb131a43bb6c6838fd626eae13286dba9c2d`; the follow-up narrow-screen fix is `e81a7c89d673565606b16205340c3420e2309c93`. Production deployment `d9265ef3-2741-4192-bbc9-d6cd17dcd390` serves Worker version `6b9edd47-30e5-4dfa-97d3-69a32e609125` at **100%**. `/api/health` returns 200. Live `editor-refresh.css` SHA-256 `3319dd3eef40dcc779d6e9e63263a7e9d9a4b72606b261654fc0d6f287787088` and Editor index SHA-256 `b8fb7c8e51ba46f6f8eb5c3c3d02b4d82459b99a855a54850588c86c19a210f6` exactly match the deployed responses.

## Status and remaining acceptance

EDT-001 and EDT-002 are **PARTIAL**. This evidence does not close version migration/backward compatibility, every document lifecycle and schema-invalidity case, browser/physical acceptance, full Page Model round-trip acceptance, or 77.44 / D-06. The saved public snapshot still changes only via explicit Publish.
