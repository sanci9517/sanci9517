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

## 2026-12-26 follow-up — adjacent saved revisions

Commit `459a47ca6f19c632329e4f25ebf489368493dee8` adds a direct, read-only comparison button between each adjacent pair in the loaded revision history. The Editor performs two exact-version GETs for the active page and rejects either snapshot if page ID, revision number, owner scope, site scope, or canonical document validation differs. A browser regression simulates a foreign owner on the newer snapshot and confirms no diff is rendered. The comparison stays data-only; Save, Restore and Publish are untouched. A dedicated `revision-pair-compare=v1` entry cache key ensures the updated Editor shell is requested.

- Local checks on the follow-up: `npm run test:editor` **863/863 PASS**; three-revision regression plus comparison tests **4/4 PASS**; asset-cache tests **30/30 PASS**; publish guard **79/79 PASS**; typecheck, WEB-013 migration gate, rebuilt traceability, canonical-plan, plan contract (**22/22**), JS syntax and Wrangler dry-run **PASS**. The previously failing structural-parity browser test also **PASS** (1/1; 156.7 s) against the corrected label.
- Production preflight was SELECT-only: 45 `pages`, 706 `editor_revisions`, 81 `d1_migrations`; every query reported zero rows written. No migration or R2 mutation was performed.
- GitHub exact-SHA runs for `459a47ca6f19c632329e4f25ebf489368493dee8`: Canonical Plan `51979234255`, F0 `51979234203`, Active Point Audit `51979234287`, Twitch `51979234243` and Production Worker source smoke `51979234326` **PASS**. Editor Core `51979234215` **FAILED** in layout shard 6 because the adjacent-pair button's visible `v3 ↔ v2` text made the v3 row match the v2 selector. The correction changes its visible label to `Előzővel`, retains exact versions in its accessible name, adds a three-revision browser regression, and bumps the shell asset key.
- Corrective exact-SHA `6a607ee8852f39595e8fae3d83b7ff0668e26120` workflows **all PASS**: Editor Core `51981513786`, F0 `51981513687`, Twitch `51981513743`, Canonical Plan `51981513654`, Active Point Audit `51981513693`, and Production Worker source smoke `51981513779`.
- Cloudflare deployment `b59fd3ee-1e1b-43a2-b132-215bd2385c77`, Worker version `5d69da25-e4ab-419f-a416-4c613bc4911b`, **100%**. Production `/api/health` returned HTTP 200; exact-SHA source smoke verified changed public asset bytes.
- Corrective commit `6a607ee8852f39595e8fae3d83b7ff0668e26120` is also deployed: deployment `1574d19f-dd26-46a3-a83f-fcb4293d7207`, Worker version `c83ada10-3b3a-4cbe-ae6a-64cdd101d6a5`, **100%**. The exact-SHA production source smoke `51981513779` **PASS**; local and live `app.js` SHA-256 both `aa3b6c436c324c8411874ed12b43226ae7e31adbe0785365889b970e88a921b1`; `/api/health` HTTP 200.
- This does not implement the planned side-by-side/overlay visual diff across every 38.14 category and does not complete the entire Editor. Manual acceptance remains deferred as requested. D-06 and `77.44.7.D` remain **OPEN / NOT CERTIFIED**.
