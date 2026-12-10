# Visual Editor workspace design slice — 2026-12-10

Canonical scope: `docs/SANCI9517-CREATOR-PLATFORM-PLAN.md`, section 38.3.A/B. Status: **PARTIAL / OPEN**. This records the first visual implementation slice; it does not mark the overall workspace redesign, Visual Editor, or manual acceptance complete.

## Implemented

- The desktop navigation rail is tokenized at 60 CSS px, within the plan's 44–60 px guidance.
- Five existing tabs remain visible and labeled. Desktop controls are 48 × 52 CSS px, with 20 px icons and compact labels. This preserves a 44 px minimum target while reducing the old 76 px rail and 64 px controls.
- The compact track is used consistently for the desktop grid and right-dock fallback. The authored page viewport and Page Model are not modified.
- Existing tablet/mobile overrides remain: 72/70 px rail widths and 60/58 px button widths. No touch layout rule was reduced.
- The stylesheet URL is versioned to invalidate cached production CSS.
- A browser regression checks desktop rail width, all five labels, 44 px minimum hit targets, label fit, and the existing full-shell overflow/overlap audit across desktop, tablet, mobile, and effective zoom.

## Verification

- PASS — `EDITOR_LAYOUT_WIDTHS=1920,1600,1440,1280,1024,768,390,320 node --test tests/browser/editor-layout.test.js` — 5/5 tests, including the new compact-rail assertions. The test ran against the candidate CSS and HTML. Exact current-branch layout-test source was used in a temporary harness; surrounding app files came from the existing workspace checkout.
- PASS — `node --test tests/editor-public-asset-cache-bust.test.js` — 1/1 test on the existing workspace checkout.
- PASS — Wrangler 4.130.0 `wrangler deploy --dry-run` built the current workspace and read 478 assets. This was a non-uploading dry run; the checkout was behind the remote branch and had unrelated pre-existing local changes, so it is **not** an exact-current-commit package proof.
- PASS — production D1 read-only preflight: one `SELECT name FROM sqlite_master ... LIMIT 10`; API metadata reported `rows_written: 0` and `changed_db: false`.
- At the remote base commit `1c55c4b4c4b92d68fa6d97ce51ec447c9d6e0b2f`, the Editor Core workflow was red because a privacy assertion searched the serialized response for short page IDs such as `a01`; the current component UUID itself contains that substring. The assertion is changed to compare structured `pageId` values and separately reject raw private page text. This is a test-only false-positive repair; no tenant query or response behavior is changed.

## Still open

The 38.3.A/B/C workspace and visual-system requirements remain open. This slice does not yet deliver the full rail inventory (Components/Templates/Assets), dynamic panel reflow and canvas anchoring acceptance, per-editor theme/density settings, light/system themes, role-based Inspector redesign, or consolidated visual/manual acceptance. No Page Model, Save/Publish, or tenant data was changed. No deployment result is claimed here; exact-commit CI and production rollout must be verified before closing any design milestone.
