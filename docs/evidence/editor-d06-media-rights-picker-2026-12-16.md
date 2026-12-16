# D-06 Editor media rights summary — 2026-12-16

## Scope

The shared Visual Editor media picker displays the asset-level license, rights holder, source URL, recorded consent state, and expiry date returned by the existing tenant-scoped media API. Values are rendered only as text. Each card states that the values are recorded metadata, not verification. The existing media selection callback still receives the asset and rights fields, and selecting a file remains available when metadata is present or incomplete. This does not change page content, Save, or separate Publish behavior.

## Verification

- `tests/browser/editor-media-picker-pagination.test.js`: 6/6 PASS, including Chromium at 390px and 1366px, text-only rendering of an HTML-shaped rights holder, accessible rights context, overflow bounds, and successful selection with the rights metadata intact.
- `tests/editor-public-asset-cache-bust.test.js`: 25/25 PASS.
- `npm run typecheck`: PASS.
- `python3 scripts/plan_contract.py`: PASS.
- `python3 scripts/audit-active-plan-point.py`: PASS; cursor remains `77.44 / WEB-011 → 77.44.7.D`, acceptance remains NOT CERTIFIED.
- `git diff --check`: PASS.

## Release status

Production preflight used only SELECT statements: 42 media records, `0078_media_asset_caption.sql` latest, zero media retention requests; all queries reported `rows_written=0` and `changed_db=false`. `wrangler deploy --dry-run` passed. No production D1 or R2 writes were made.

The branch push automatically deployed Worker version `691ca2de-b54b-416f-893e-c5188ec99bc9` in deployment `9bf52fa0-daa2-4318-909d-eba6b1a72dd6` at 100% traffic. `/api/health` returned HTTP 200. Live SHA-256 matched local for `element-content-controls.js` (`de0bd1f2c05b00cd0b8198ad3a727445b7306baa10b054b5f82b2cb45330ec1e`), `editor-refresh.css` (`e43da78d232a34ebac02aa5e383e18ff79834c231df943e69c7990306310518c`), and `app.js` (`ac69e800b476c71f23a83506685764aca02437308864c1a3cbec6c523d71ccfa`).

Exact-SHA workflows for `be37ca2` Canonical Creator Platform Plan, active-point audit, F0 baseline, and Twitch Integration passed. Editor Core failed two media-storage browser flows because adding rights metadata to each button's accessible name broke existing exact filename names. The fix moves rights text to `aria-describedby`, preserving the established button name. Local targeted browser tests passed 14/14, and isolated Worker/D1/R2 media storage passed 4/4 after the fix. The parent runtime commit's plan job initially failed because the plan exceeded its 50,000-byte CI limit; the follow-up reduced redundant summary text while preserving the linked release evidence. Its plan job passes, and the canonical plan is now 49,975 bytes.

The failed Editor Core CI ran against the first rights-picker version, which was automatically deployed. The corrected follow-up has not yet been pushed or deployed.

RES-007 and D-06 remain OPEN / NOT CERTIFIED. This picker improvement does not certify full Editor acceptance.
