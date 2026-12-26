# D-06 — page revision comparison partial release — 2026-12-26

## Scope and status

This slice implements read-only comparison of one saved page revision with the current Editor draft, including unsaved local edits. It does not certify the full Visual Editor, `77.44.7.D`, or D-06. Save and Publish remain separate; this feature never mutates the draft, saved history, or public snapshot.

## Implementation

- The authenticated Editor route accepts a revision read only when the page is active and belongs to the current authorized site. It checks the requested version and returns the exact same-page snapshot with the current owner scope; invalid versions, another site's page, and anonymous access fail closed.
- Revision history displays a human-readable author label and does not expose the raw `created_by` identifier.
- The Editor compares node additions, removals, and changed nodes, grouping property changes into content, style, layout, behavior, structure, and settings. The result is plain text DOM output. An old result is cleared when the page or current local document changes.
- The comparison text states that it does not save, restore, or publish. Public content remains unchanged.

## Verification

- Source commit: `80c4622a9e150f80e6390de3a4ea376b6c587499` on `v2/foundation`.
- `npm run test:editor`: **863/863 PASS**.
- `npm run typecheck`: **PASS**.
- Revision helper: **2/2 PASS**; Chromium browser regression: **1/1 PASS**.
- Targeted route integration: **2/2 PASS**; `npm run test:editor:publish-guard`: **78 route integrations plus motion validation PASS**.
- Public asset cache contract: **30/30 PASS**; `git diff --check`: **PASS**.
- `npx wrangler deploy --dry-run`: **PASS**. No migration was included.
- Fresh production D1 read-only preflight against `sanci9517-db`: schema inventory returned 114 tables (677 rows read, 0 written); `d1_migrations` count was 81 (81 rows read, 0 written). No D1 or R2 data was changed.
- Exact-SHA GitHub CI for the source commit: Editor Core run `51968281348` **17/17 jobs PASS**; F0 baseline `51968281305` **PASS**; Twitch Integration `51968281237` **PASS**.
- Production Worker source smoke `51968281122` **PASS**: `/api/health` returned HTTP 200 and all changed public source SHA-256 values matched the commit.
- Cloudflare deployment `dd150c87-b13a-42e4-862d-f887b1124137`, Worker version `4ff30d47-7d81-4017-b944-3a6cb0046584`, **100% traffic**.

## Remaining acceptance

No new signed-in manual Creator acceptance was performed in this slice. The previously deferred two-account and full Editor manual acceptance remains outstanding, including the owner's deferred Rive interaction check. D-06 and `77.44.7.D` remain **OPEN / NOT CERTIFIED**.
