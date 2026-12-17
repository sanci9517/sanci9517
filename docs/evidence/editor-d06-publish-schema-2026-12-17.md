# D-06 Rich Text publish schema guard — 2026-12-17

## Scope

This batch closes one server-side gap under EDT-043: drafts may retain recoverable invalid Rich Text inner content for repair, but Publish must reject unsupported blocks, inline nodes, marks, unsafe style shapes, or malformed content before it creates a published snapshot. The check reuses the Editor's canonical `normalizeRichText` validator. Unsupported schema envelopes keep their existing error path.

The Publish API returns HTTP 409 with `INVALID_RICH_TEXT_CONTENT` and a repair instruction. Route tests prove Save still succeeds for three repairable cases (unknown block, raw-HTML-like inline node, unknown mark), and that rejected Publish leaves revision, audit, page snapshot, and public state unchanged.

## Verification

- Route integration and Rich Text table tests: **43/43 PASS**.
- Editor Publish guard route and motion tests: **47/47 PASS**.
- Full Editor suite: **730/730 PASS**.
- TypeScript typecheck: **PASS**.
- Plan contract tests: **22/22 PASS**; source crosswalk check and active cursor audit: **PASS**.
- `npm run test:web013:migration-gate`: **PASS**; no migration was applied.
- Wrangler deployment dry-run: **PASS**, 553 assets read.
- Production D1 read-only compatibility summary: 3 draft Rich Text blocks, all 3 supported schema envelopes, 0 unknown block types; 0 rows written. This query reported no Rich Text blocks in published snapshots.

## CI and release

- Code commit: `75d76e200f4fcd5bdee4208b3c5dce3bc874fa3a`.
- Traceability fingerprint correction: `18d86dd19ab7d12deba34386480af794e7bd6c1c`.
- Exact-SHA workflows at `18d86dd`: Editor Core, F0, Twitch Integration, Canonical Creator Platform Plan, and Canonical Plan Active Point Audit all **PASS**.
- Production Worker source smoke at the code commit: **PASS**.
- `npm run deploy:safe` deployed the exact checked-out `18d86dd` source without applying D1 migrations. Worker version `89e4d7ca-e73d-48b6-85f3-a61e0ee92149` is at **100%** traffic; `/api/health` returned **200**.

## Acceptance boundary

This batch does not certify EDT-043, the complete D-06, or 77.44.7.D. The full Rich Text toolbar, browser paste/keyboard matrix, accessibility parity, Save/reload/Public render acceptance, and the final Editor owner acceptance remain open. No manual browser test was needed for the server-side no-write rejection contract covered here.
