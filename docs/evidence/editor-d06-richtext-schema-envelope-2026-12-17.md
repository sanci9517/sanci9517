# D-06 / EDT-043: Rich Text schema envelope

## Result

The Editor Save route checked Rich Text table geometry but did not check the document schema envelope. It could therefore persist a `richtext` node with a schema version or document type the current Editor and public renderer do not support.

The server now rejects an explicit `props.richText` value unless it is an object with `schemaVersion: 1` and `type: "richtext-document"`. Save returns `400`; Publish returns `409`. Both boundaries reject before the D1 write batch, leaving the draft, revisions, audit log and published snapshot unchanged. Historical Page Model nodes without a structured `richText` value remain saveable so they can be repaired in the Editor. No data migration was needed.

## Checks

- Regression test covers unsupported schema version and document type for both Save and Publish, verifies zero writes, and preserves save compatibility for legacy pages without structured Rich Text.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/f0-3-route-integration.test.js tests/editor-richtext-table-validation.test.js` — **43/43 PASS**.
- `npm run test:editor:publish-guard` — **46/46 PASS**.
- `npm run test:editor:preferences` — **31/31 PASS**.
- `npm run test:editor` — **730/730 PASS**.
- `npm run typecheck`, `python3 scripts/plan_contract.py --check`, `python3 scripts/build-feature-traceability.py --check`, `git diff --check` — **PASS**; traceability checks **396 mappings**.
- Two-Creator local Worker/D1/R2/Chromium workflow, including registration, isolation, revocation and rollback: **1/1 PASS**, 189.8 s.
- `npx wrangler deploy --dry-run` — **PASS**.

## Release

- Runtime commit: `b54cb10dfd788a5a59e1a8466175f59f12874f05` on `v2/foundation`.
- Cloudflare Worker Build `c3263fb0-6549-4415-b3e4-701aa4cd8751`: **success**, exact commit `b54cb10dfd788a5a59e1a8466175f59f12874f05`, branch `v2/foundation`, `npm run typecheck` then `npm run deploy:safe`.
- Worker version `ce03c351-f658-4a2e-aa75-ec755dea3e65`: **100% traffic**; production `/api/health`: **200**.
- Production D1 SELECT-only preflight and postflight matched: **46 pages, 28 published, 791 revisions**; both reported `rowsWritten: 0`. No production D1 migration or data write was performed.
- Exact-SHA GitHub Actions all **PASS**: [Editor Core #4393](https://github.com/sanci9517/sanci9517/actions/runs/50055616509), [F0 #2667](https://github.com/sanci9517/sanci9517/actions/runs/50055616427), [Canonical plan #1673](https://github.com/sanci9517/sanci9517/actions/runs/50055616391), [Active-point audit #1234](https://github.com/sanci9517/sanci9517/actions/runs/50055616406), [Production source smoke #955](https://github.com/sanci9517/sanci9517/actions/runs/50055617142), [Twitch #3764](https://github.com/sanci9517/sanci9517/actions/runs/50055617148).
- Development measurement: **1,590 seconds** (`docs/evidence/dev-metrics/runs/2026-12-17/20261217123821-92bc9c13.json`).

## Acceptance boundary

This closes one server-side EDT-043 schema-envelope gap. The Editor migration, accessibility, security and device matrix remains incomplete. EDT-043, D-06, 77.44.7.D and overall Visual Editor acceptance remain **OPEN / NOT CERTIFIED**.
