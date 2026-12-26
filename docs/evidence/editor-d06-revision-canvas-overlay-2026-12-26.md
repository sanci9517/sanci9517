# D-06 — revision compare Canvas marks — 2026-12-26

## Scope and status

This is a partial 38.14 improvement on the [read-only revision comparison](editor-d06-page-revision-compare-2026-12-26.md). It adds visual marks for added and changed nodes while comparing a saved snapshot to the current draft. Removed nodes remain in the comparison list. It does not provide the full page-level side-by-side/overlay across every 38.14 category and does not certify D-06, `77.44.7.D`, or the Visual Editor.

## Implementation

- The revision diff returns stable node IDs alongside the existing human-readable categories. New and changed nodes get an Editor-only Canvas outline and badge; no historical snapshot is presented as current content.
- Adjacent saved-version comparisons mark the current Canvas only when the newer snapshot is the latest saved revision and the current draft is clean. Older pairs explicitly state why they have no Canvas marks.
- Marks are re-applied after Canvas renders only while a comparison is active, and clear when its page or document changes. The implementation does not mutate Page Model, persistence history, saved data, or published state.
- Save, restore and Publish are untouched. The comparison remains read-only.

## Verification

- Source commits: `a3407f6a39c1a330d7545007821e2afb07f03f47` and `f084ca0741368ab4546caa1e6e25769a167baa30` on `v2/foundation`.
- `npm run test:editor`: **863/863 PASS**; revision helper and public-asset cache tests: **33/33 PASS**; revision comparison Chromium regression: **1/1 PASS**; publish guard: **79/79 PASS**.
- `npm run typecheck`, WEB-013 migration safety gate, 22 plan-contract tests, traceability check, `node --check public/editor-v2/app.js`, `git diff --check`, and `npx wrangler deploy --dry-run`: **PASS**. No D1 migration or production data write was run.
- An earlier exact-SHA Editor Core attempt on `a3407f6` had one unrelated 5-second timeout in `tests/browser/editor-twitch-chat.test.js`; that same browser suite passed locally **4/4**. The final exact-SHA Editor Core run on `f084ca0` passed all jobs.
- Exact-SHA workflows for `f084ca0741368ab4546caa1e6e25769a167baa30`: Editor Core `51985311441`, F0 `51985311439`, Twitch `51985311437`, Canonical Plan `51985311551`, Active Point Audit `51985311446`, and Production Worker source smoke `51985311456`: **all PASS**.
- Cloudflare deployment `62ba9db1-e86f-4837-ac44-82a8588d84e8`, Worker version `02c4a424-633a-48c6-a5a2-52b48560803f`, **100% traffic**. `/api/health` returned HTTP 200. The live `app.js` SHA-256 `cbd9d7c9281a2128d8d098ed0bfb6de868975f072a2c614dcdd148bb260718cd` matches the local source; the exact-SHA production source smoke also passed.

## Remaining acceptance

No new signed-in manual acceptance was performed in this slice. Manual checks remain deferred as requested. Full side-by-side/overlay coverage across content, layout, responsive, style, interaction, motion and source categories remains open. D-06 and `77.44.7.D` remain **OPEN / NOT CERTIFIED**.
