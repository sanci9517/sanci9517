# EDT-001/002 Page Model hierarchy guard — 2026-12-18

## Scope and result

This is a scoped, automated follow-up for 77.44.7.D / D-06. It strengthens the shared server-side Page Model normalizer so a canonical Page Model cannot reach the Editor or public renderer with a disconnected, cyclic, dangling, duplicate-child, mismatched-parent, or invalid-root hierarchy. Unsupported Page Model schema versions fail closed. Existing documents that omit optional legacy `parentId`/leaf `children` fields remain readable; explicit parent links must still agree with the child arrays. No schema migration was introduced.

The authorized Editor Save/reload case proves tenant-scoped schema-v1 round-trip: the route saves and reloads the Page Model, increments the draft revision, and leaves the published snapshot, published revision, and publication flag unchanged. Invalid stored documents return `409 PAGE_NOT_MIGRATED` without rewriting draft/published bytes, creating revisions, or creating audit records. The test includes unsupported schema, non-root `rootId`, absent/wrong root, root/child parent mismatches, dangling and orphan nodes, duplicate child references, and a cycle.

## Verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='EDT-001 Page Model|shared Page Model normalization|published HTML exposes only published SEO metadata|preview and error HTML are noindex' tests/web013-tenant-pages-editor.test.js tests/web013-runtime.test.js` — 4 selected tests passed on the final fixture/normalizer behavior.
- `npm run typecheck` — PASS after the final runtime change.
- `npm run test:web013` — final full-suite result is recorded in the release evidence below.
- Production D1 read-only preflight: 37 active pages / 37 schema-v1 Page Models; 0 invalid roots, 0 invalid node shapes, 0 invalid hierarchies. `rows_written=0`, `changed_db=false`. The query inspected aggregates only; no page content was returned.
- Full Editor Core regression, release gates, exact-SHA CI, deployment, health and changed-asset checks are recorded after completion; they do not certify the full D-06 acceptance.

## Status and remaining acceptance

EDT-001 and EDT-002 are **PARTIAL**. This evidence does not close version migration/backward compatibility, every document lifecycle and schema-invalidity case, browser/physical acceptance, full Page Model round-trip acceptance, or 77.44 / D-06. The saved public snapshot still changes only via explicit Publish. Release status is recorded here after the exact commit and production checks complete.
