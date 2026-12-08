# EDT-041 / DSN-010/011/015 — automatic component revision history

Date: 2026-12-08. Baseline: `65349773`. Scope: the private site component registry; this is not a public revision endpoint or an automatic page/pinned-instance update. The previous manual JSON checkpoint export/compare/rollback remains supported. No live D1 operation or deployment was performed by this implementation/test work.

## Implemented behavior

- Additive candidate `scripts/pending/0073_editor_component_revision_history.sql`, SHA-256 `1716473e91afc280f9c67d07a49db3a6183717803bcecf64b8a307d1b45008d7`: one history table, two indexes, eight triggers; no existing row changes or backfill. The exact ledger marker is the activation boundary. Triggers are inert before the marker and capture history transactionally when active, including mutations by an older compatible Worker. A pre-existing site's master gets its actual current revision as a baseline on its first post-activation mutation. Earlier unrecorded versions are not fabricated. Unassigned legacy rows remain unassigned.
- Immutable site/component/revision history snapshots capture creation, definition changes, rename, archive, archive-restore and revision rollback as new versions. No UPDATE/DELETE/REPLACE of captured rows; no destructive master deletion or revision/site identity rewrite. Bounds: 100 snapshots/component, 10,000 snapshots/site and 50,000,000 snapshot bytes/site; whole mutation is rejected when full, never evicting records. A capped site does not block a different site. Storage/headroom is a separate operational requirement, not established by these logical caps.
- Existing owner/site/role/session admission and actual D1 commit fences remain mandatory. New detail flag `historyAvailable` and metadata-only GET `?id=…&history=1` scope list to the authorized site's selected active or archived component. List revisions must be contiguous and exact, including the current stored master, or fail closed. No raw history snapshot, actor, or foreign dependency is exposed by this list. Missing/unmarked schema preserves the manual checkpoint library; marked incomplete schema or absent marker with already-recorded data fails closed on write.
- `history-preview` locates an older immutable source on the same component/site, validates its canonical detached tree and dependencies, calculates separate name/structure/content/style change counts, and returns a token binding exact current and source bytes, revision, owner/site/session and history mode. `history-restore` requires that exact token and expected current revision; dependency revalidation and final DB fences guard atomic CAS+snapshot+audit. Restore creates the next master version (same ID), never modifies page draft, public publication, linked pin or detached copy. Archived records have read-only history; ordinary restore to an active master is separate. Manual checkpoint previews cannot authorize a server-history restore and vice versa.
- Editor component library UI loads history explicitly, shows captured start/current and remaining slots (not misleading preactivation history), allows selection of older revisions, requires comparison and confirmation, invalidates the preview on scope/detail/source/revision changes, and verifies the returned same master/new revision. Manual checkpoint stays usable before activation. History restoration is not Save or Publish.

## Local verification, exact commands

- `npm run test:components` — 31/31 pass (including 0034/0073 migration tests, two-tenant route isolation, active membership/session races, stale CAS/token, marker race, dependency race, immutable direct SQL, quota rollback, archive/restore and unchanged pages).
- `node --test public/editor-v2/tests/component-library-ui.test.js public/editor-v2/tests/component-instances.test.js public/editor-v2/tests/editor-templates.test.js` — 33/33 pass (strict metadata-only scoped history admission added).
- `npm run typecheck -- --pretty false` — pass.
- `node scripts/web013-migration-safety-gate.mjs` — pass in review-only posture.
- `node --test tests/twitch-managed-bot-migration-candidates.test.mjs tests/web013-live-activation-contract.test.js` — 10/10 pass in review-only posture.
- `npm run test:editor:templates` — 23/23 pass.
- `node --check tests/browser/editor-component-library.test.js` — pass. `node --test --test-force-exit tests/browser/editor-component-library.test.js` — 0/2 executed successfully: Chromium executable missing (`/usr/bin/chromium` wrapper exits 127: `/usr/lib/chromium/chromium: not found`). Expanded the existing real-editor Playwright specification for disabled/activated history, lazy baseline, rename, metadata list, compare, cancel, target-switch invalidation, explicit restore, and page/pin isolation; assertions were not reached in this environment. Browser acceptance remains open until runnable Chromium is provided; this is not a browser pass.

## Manual rollout requirements (not executed here)

1. Fresh authorized read-only D1 preflight: verify exact installed 0034 schema and ledger; 0073 marker absent and number unallocated in the concurrent migration chain; candidate object names absent (or each existing definition exactly matches the pinned SQL on a resumed install). Check site-scoped current snapshots' basic format/version/name/site binding, byte bound, revision integer validity, and existing-row aggregate/byte integrity without returning snapshots. Confirm `PRAGMA foreign_key_check` empty and current account-wide daily read/write/storage headroom. The candidate doesn't require an immediate baseline write or third-party resources. The following counts are sufficient to detect the trigger's basic JSON prerequisites, not proof of the complete editor subtree validator:

```sql
SELECT COUNT(*) AS n,
 SUM(CASE WHEN json_valid(component_json)=1 THEN CASE WHEN
 json_extract(component_json,'$.format')='sanci-editor-detached-block'
 AND json_extract(component_json,'$.version')=1
 AND json_type(component_json,'$.clipboard')='object'
 AND json_extract(component_json,'$.clipboard.siteId')=site_id
 AND json_extract(component_json,'$.name')=name
 AND length(CAST(component_json AS BLOB))<=160000
 AND length(trim(name)) BETWEEN 1 AND 160
 AND typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647
 THEN 0 ELSE 1 END ELSE 1 END) AS invalid
 FROM editor_components WHERE site_id IS NOT NULL;
```

2. Install only the pinned file's 11 additive DDL statements through the manual-review path, preserving trigger bodies (do not split on semicolons inside `BEGIN…END`). No backfill or other DML. Do not mark activation on partial apply. Read-only postflight checks must match full table/indices/eight trigger definitions, verify zero historical rows and unchanged original master rows, no foreign key violations; only then insert exact `0073_editor_component_revision_history.sql` ledger marker. Re-read marker and definitions. Old Worker writes stay compatible during install and once the marker exists; new Worker is marker/schema gated. Never automatically replay this file from `deploy:safe`.
3. After successful marker verification only, move the exact hash entry from `scripts/d1/review-only-candidates.json` to the end of `scripts/d1/manual-migrations.json`; in `scripts/web013-migration-safety-gate.mjs`, replace 0073 review-only assertion with exact manual presence and no candidate/automatic replay, add its name/path to expected manual chain, remove it from `expectedCandidates` and adjust PASS text. Keep the 0073 filename prohibited in automatic migration path. Update `tests/web013-live-activation-contract.test.js` latest manual number from 0070 to 0073. Rerun gate, tests, and exact rollout postflight and record operational evidence independently. Local 0073 migration test accepts the exact entry in either registry, never in both.
4. Operational follow-up: storage/read/write use remains bounded by configured caps but must be monitored across sites/account overall. At quota exhaustion, no implied cleanup/purge permission: mutations fail visibly; manual checkpoints export current snapshots. Site retirement, retention policy, multi-tenant public discovery and deletion require separately reviewed workflows; actual live browser regression remains open as described above.
