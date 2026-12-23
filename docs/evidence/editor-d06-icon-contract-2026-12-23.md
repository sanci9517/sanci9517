# D-06 — icon registry and authored-content contract (2026-12-23)

## Scope

The Visual Editor exposed 24 registered icon choices in its Inspector and live preview, but `CONTENT_FIELDS.icon` accepted only a hard-coded set of 10 IDs. Fourteen displayed choices could therefore fail authored-content normalization and publication validation. The icon field now derives its option map directly from the canonical `ICON_CHOICES` registry. Unknown IDs remain rejected. The Editor and public renderer use a short, shared cache generation for the changed module graph.

This verifies the built-in icon registry/content contract slice. It does not certify the complete D-06 capability set or the Visual Editor as a whole; both remain open.

## Local verification

- `node --test public/editor-v2/tests/element-content.test.js tests/editor-public-asset-cache-bust.test.js` — **95/95 PASS**.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-structured-content.test.js` — **14/14 PASS**, including all 24 icon choices, Save, reload and separate Publish/public rendering.
- `npm run test:editor` — **790/790 PASS**.
- `npm run typecheck` — **PASS**.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**.
- `python3 scripts/build-feature-traceability.py --check` — **396/396 PASS**.
- `python3 scripts/check-canonical-plan.py` and `python3 scripts/audit-active-plan-point.py` — **PASS**; cursor remains `77.44 / WEB-011 → 77.44.7.D`, acceptance remains NOT CERTIFIED.
- `npm run test:web013:migration-gate` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 577 assets read; no deployment or data mutation from the dry-run.
- `git diff --check` — **PASS**.

## Exact commit, CI and production

- Runtime commit: `6df6afc5e4f62601c6d3286da8dd28f32c24d7fe` on `v2/foundation`.
- Exact-SHA GitHub Actions: Editor Core **#4587 PASS** (16/16 layout shards); Twitch Integration **#3957 PASS**; F0 **#2860 PASS**; Canonical Creator Platform Plan **#1819 PASS**; Active Point Audit **#1364 PASS**; Production Worker source smoke **#1065 PASS**.
- Worker deployment `089b619d-4163-45c6-b997-e173d7509c3c`, version `d016d51f-d0dd-476d-834d-42c7e5f10b52` (version number 4965), **100% traffic** at 2026-12-23 11:19 UTC.
- Production `/api/health` returned HTTP 200. Live SHA-256 matched local source for `public/assets/page-renderer.js` (`58f0ae86e9421cb739b91d2a62549cab4f74b57e866c2bbdb8f2acf1afa6586e`) and `public/editor-v2/core/authored-content.js` (`771d56ba87fc6e4205aff7d8fbd58561f8fe629ba1e74c89f28454d4403c027e`); exact-source smoke passed across all changed public assets.
- Read-only production D1 preflight/readback: 44 page rows and 80 applied migrations before and after rollout; both query results reported **0 rows written**. No migration was needed or applied.
- No new paid service or plan was created. No owner/manual acceptance was performed or inferred.
- Development measurement: [2026-12-23 run](dev-metrics/runs/2026-12-23/20261223110403-3d692945.json).

## Remaining acceptance

`RES-011` is **PARTIAL**. The previously documented icon search, category filtering and live preview remain covered by [the earlier icon evidence](d06-icons-2026-12-22.md); this release closes the mismatch between that 24-choice picker and the authored-content validation registry. The complete multi-tenant Visual Editor acceptance and any user-requested manual checks remain open and must not be inferred from these automated results.
