# SANCI owner Editor page-start capacity

Scope: D-06 / EDT-041; OPEN beyond this focused regression. The authenticated SANCI owner Editor displayed 36/10 and disabled new drafts because the front-end capacity check ran on every workspace. Apply the 10-row UI limit only on the Creator workspace route, consistent with the separate Creator server fence. No authorization, write-fence, page data, live routes or migration changes.

Local checks: Chromium template-start confirms a detached draft above ten in the owner flow, without changing published data; the Creator route test still rejects a new page at its cap without a write. Asset-cache contract 19/19, canonical plan and source inventory, Wrangler dry run, and production D1 SELECT preflight (36 pages, 19 published, zero reserved route slugs; zero writes). The separately requested SANCI drafts require a successful production build and live Editor check before creation.

## Production release verification (2026-12-21 19:30 UTC)

- Exact runtime commit `46f740622993ffa793466ced660d8a85490044db`: Editor Core, Twitch Integration, Canonical Plan, active-point audit, F0 baseline, and Production Worker source smoke all completed successfully.
- A fresh remote production D1 query read only the latest ledger row (`0078_media_asset_caption.sql`): `changed_db=false`, `rows_written=0`. No migration was applied.
- `npm run test:web013:migration-gate`, `npx wrangler deploy --dry-run`, and `npm run deploy:safe` PASS. Wrangler reported no changed static assets to upload.
- Active Worker deployment `ebbd56eb-d9ac-49ae-be00-5754f6746d15`, version `65e147e8-330d-4652-bcdb-57465a94042b`, 100% traffic. `/api/health` returns HTTP 200.
- Live `public/editor-v2/app.js` SHA-256 equals production (`9d060c4e404dbe6a0033f37096fdb6f777959a882a17f86470ef5fd79a9abc1b`); live Editor HTML SHA-256 equals production (`9bafdb669cb3ae1f62d34a9fa1b1d17e4fbcc292a5f6fed92a296c5288650bb0`).
- **Manual owner check: PASS (owner report).** In SANCI's authenticated Editor, a new draft was created in the >10-page workspace, saved, and reopened after reload without publishing. This confirms the owner route no longer applies the Creator-only 10-page limit. The limit remains enforced server-side for Creator tenant workspaces. This is one manual page-lifecycle result, not full EDT-041 acceptance.
- **Owner quota decision:** the owner confirmed that the primary site's 5 GB application media quota should remain; new Creator workspaces retain 100 MB. No storage-cap change or possible R2 overage was introduced. Per-upload and Editor document-size/structure checks remain technical safety bounds, separate from owner-vs-Creator tenant quotas.

## Regression recheck (current `v2/foundation` HEAD)

- `node --test tests/browser/editor-template-start.test.js` — **1/1 PASS**. The owner page-start UI permits creating a draft above ten rows and does not publish it.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/web013-tenant-pages-editor.test.js tests/media-api.test.js` — **126/126 PASS**. This includes the Creator 10-page server-side rejection and media API quota/site-scope regressions.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — **1/1 PASS** (229 s), covering two-Creator registration, isolation, revocation and rollback in Chromium with local D1.
