# SANCI owner Editor page-start capacity

Scope: D-06 / EDT-041; OPEN beyond this focused regression. The authenticated SANCI owner Editor displayed 36/10 and disabled new drafts because the front-end capacity check ran on every workspace. Apply the 10-row UI limit only on the Creator workspace route, consistent with the separate Creator server fence. No authorization, write-fence, page data, live routes or migration changes.

Local checks: Chromium template-start confirms a detached draft above ten in the owner flow, without changing published data; the Creator route test still rejects a new page at its cap without a write. Asset-cache contract 19/19, canonical plan and source inventory, Wrangler dry run, and production D1 SELECT preflight (36 pages, 19 published, zero reserved route slugs; zero writes). The separately requested SANCI drafts require a successful production build and live Editor check before creation.

## Production release verification (2026-12-21 19:30 UTC)

- Exact runtime commit `46f740622993ffa793466ced660d8a85490044db`: Editor Core, Twitch Integration, Canonical Plan, active-point audit, F0 baseline, and Production Worker source smoke all completed successfully.
- A fresh remote production D1 query read only the latest ledger row (`0078_media_asset_caption.sql`): `changed_db=false`, `rows_written=0`. No migration was applied.
- `npm run test:web013:migration-gate`, `npx wrangler deploy --dry-run`, and `npm run deploy:safe` PASS. Wrangler reported no changed static assets to upload.
- Active Worker deployment `ebbd56eb-d9ac-49ae-be00-5754f6746d15`, version `65e147e8-330d-4652-bcdb-57465a94042b`, 100% traffic. `/api/health` returns HTTP 200.
- Live `public/editor-v2/app.js` SHA-256 equals production (`9d060c4e404dbe6a0033f37096fdb6f777959a882a17f86470ef5fd79a9abc1b`); live Editor HTML SHA-256 equals production (`9bafdb669cb3ae1f62d34a9fa1b1d17e4fbcc292a5f6fed92a296c5288650bb0`).
- **Manual owner check remains OPEN:** in SANCI's authenticated Editor, confirm that the >10-page workspace no longer disables creating a draft; save and reload a draft without publishing. The 10-page Creator tenant limit remains enforced server-side. This release verification does not assert that manual UI check or full EDT-041 passed.
