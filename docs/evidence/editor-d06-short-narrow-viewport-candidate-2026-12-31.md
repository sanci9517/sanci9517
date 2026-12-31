# D-06 short narrow viewport candidate — 2026-12-31

## Scope and status

This candidate is based on the current `v2/foundation` parent `edcae5e202c8be974a9bb6f5e56478dfe82aa510`, which includes the already released viewport-slider keyboard-focus fix. It addresses the remaining short, narrow viewport issues only. It does not change the Visual Editor design system, Page Model, API, authorization, migrations, public content, or acceptance classifications. No ID was promoted. `77.44.7.D`, D-06 and full Visual Editor acceptance remain **OPEN / NOT CERTIFIED**.

## Owner-reported physical Windows Chrome observations

The owner reported real Windows Chrome at 200% zoom / DPR 2:

- **250×427 CSS px:** root `scrollWidth=250`, Canvas width 117px, sampled header and bottom controls at least 44px and inside the viewport. Save target x=8–63.83, y=52–96; the icon and label fit inside its bounds, but “Mentés” broke across three lines (`Me/nté/s`).
- **285×322:** root width 285px, Canvas y=113–206 (93px), Inspector target x=233–277 and y=4–48, fully visible. The selected real heading opened in Inspector and the panel closed successfully.
- **320×336:** Canvas height 107px; sampled header controls fully visible; Save label was one line.
- **278×336:** root width 278px, Canvas y=194–226 (32px), Inspector target x=226–270 fully visible; Save stayed within its control but wrapped to two lines.

These are owner-provided physical observations, not a physical retest of this candidate.

## Candidate implementation and local regression

The short-viewport compact header now also applies from 240px wide. For 240–279px by up to 360px, the existing page-menu access and dock placement remain, with a shorter Canvas/bottom-action reserve. In the 240–290px short header, Save keeps its visible one-line Hungarian label and accessible name while its decorative icon is removed; Publish retains its accessible name and its compact label fits without horizontal clipping.

The Chromium regression matrix now includes **250×427, 278×336, 278×322, 285×322, 285×427, 320×329 and 320×336**, plus existing desktop, tablet, short viewport and touch cases. It checks root horizontal overflow, Canvas visibility/hit testing/scrolling, the 44px controls and Save/Publish accessible names. The latest run on the combined tree passed **1/1, 0 failed, 0 skipped** (94.0s test duration; 96.0s total). The measured Canvas visibility was 122px at 250×427, 112px at 278×336, 98px at 278×322 and 285×322, 105px at 320×329, and 112px at 320×336. No horizontal overflow; header and mobile controls passed reachability and 44px checks.

The already-released keyboard viewport slider regression was also rerun against the combined tree, including responsive recipes, pointer/keyboard resize, focus retention, Escape cancellation and no implicit save: **1/1 PASS, 0 FAIL, 0 SKIP** (207.7s test duration; 209.5s total). The stylesheet cache-bust regression passed **1/1** (14.5s). `npm run typecheck` passed.

Repository gates passed: `python3 scripts/build-feature-traceability.py --check` (396 mappings), `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py` (cursor `77.44 / WEB-011 → 77.44.7.D`; 180 PARTIAL_SOURCE, 216 UNVERIFIED), and `npm run test:web013:migration-gate`. `npx wrangler deploy --dry-run` exited 0 and read 776 public assets (5,173.63 KiB; 1,087.34 KiB gzip). The pre-release Cloudflare build list was empty. Production D1 received SELECT-only preflight queries; all returned `changed_db=false` and `rows_written=0`. There were no D1 writes or R2 deletions.

The runtime commit, exact-SHA hosted CI and candidate Worker release are pending. The prior production Worker #5254 (`024808b1-0464-4a62-b575-ac6a0e697e74`) remains at 100% as the currently deployed version. Production health and post-release public asset hashes are not yet claimed.

```text
python3 scripts/run-with-linux-subreaper.py --test-files node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-mobile-workspace-focus.test.js
```

**Result: 1/1 PASS, 0 FAIL, 0 SKIP** (94.0s test duration; 96.0s total). The added short viewport cases measured:

| Viewport | Visible Canvas | Root horizontal overflow | Main controls |
| --- | ---: | --- | --- |
| 250×427 | 122px | none | 44px+, reachable |
| 278×336 | 112px | none | 44px+, reachable |
| 278×322 | 98px | none | 44px+, reachable |
| 285×322 | 98px | none | 44px+, reachable |
| 320×329 | 105px | none | 44px+, reachable |
| 320×336 | 112px | none | 44px+, reachable |

The test also keeps the 285×427 and neighboring short/desktop-width cases as regression coverage. Chromium test evidence is local automated evidence; it does not replace physical owner acceptance.

## Release and remaining gate

No commit, exact-SHA GitHub CI, push or candidate Worker deployment is claimed yet. Production D1 was queried read-only for migration readiness. The 396-ID acceptance register and plan cursor are unchanged. Cost: **0 Ft**.
