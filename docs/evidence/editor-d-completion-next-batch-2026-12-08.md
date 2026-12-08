# Visual Editor D — functional lifecycle continuation, 2026-12-08

Canonical cursor 77.44.7.D / OPEN, main 77.44 / WEB-011.
Exact starting production branch `6534977321746e38518bca38f823151b48dc0313`.
No master edit or blanket acceptance claim. This batch replaces gaps/partial
implementation with bounded end-to-end authoring workflows.

- EDT-040: shared group timeline with time ruler, individual keyframe markers,
  delay-aware seek, zoom, single coordinated preview clock and visibility /
  reduced-motion / selection cancellation. No model or publication mutation.
  [Evidence](editor-d-shared-timeline-2026-12-08.md).
- EDT-043: native table header/data semantics, cell alignment, Tab and Shift+Tab
  navigation without trapping focus at ends, exact cell-local selection across
  Undo/Redo, preserved inline marks, spans and links.
  [Evidence](editor-d-richtext-next-feature-2026-12-08.md).
- EDT-018 / RES-009 / RES-015: draft-only, page-scoped, allowlisted media
  reference replacement. Current tenant/asset HEAD/MIME, exact revision and
  reference-plan CAS, explicit preview/confirmation; one Undo command. No
  changes to the old asset, other pages or published snapshot.
  [Evidence](editor-d-media-replacement-2026-12-08.md).
- EDT-027–033 / WEB-013: independent per-page incarnation and site page-list
  epochs, required write preconditions, atomic rotation, tombstones, stale
  archive/restore/unpublish/reorder protection and local journal base epoch.
  Preserves content revision; old journals without an epoch are export-only
  against new server snapshots. Uses existing private site_settings keys,
  no new migration for this slice.
  [Evidence](editor-d-page-epoch-2026-12-08.md).
- EDT-041 / DSN-010/011/015: immutable component revision history, lazy baseline,
  same-tenant list/preview/restore with exact source/current revision and actor
  fences, current registry-only restore as new revision, no implicit instance
  refresh or page/publication change. Requires candidate 0073 and marker-last
  verification. Unmarked candidate is inert; legacy checkpoint remains. No
  retroactive reconstruction of history that was not recorded. Limits are
  explicit: max 100 versions/component, 10,000/site and 50 MB snapshot payload
  per site; at quota reject atomically rather than silently erase versions.

## Local verification

| Command | Result |
| --- | --- |
| npm run test:editor | PASS 625/625 (23 template, 20 prefs, 582 core) |
| npm run test:forms | PASS 107/107 |
| npm run test:web013 | PASS 145/145 |
| npm run test:editor:publish-guard | PASS 41/41 |
| npm run test:media | PASS 135/135 |
| npm run test:creator-live | PASS 24/24 |
| npm run test:components | PASS 31/31 |
| Admin home/access/domain | PASS 17/17 + 3/3 + 5/5 |
| F1 page/parent/archive/publication/sort regression | PASS 40/40 including duplicate |
| npm run test:schedule | PASS 59/59 |
| Migration candidate tests | PASS 8/8 |
| npm run typecheck | PASS |
| python3 tests/plan-contract.test.py | PASS 17/17 |
| Feature traceability check | PASS 396 mappings |
| Canonical master / active plan audit | PASS structure; functional NOT_CERTIFIED |
| npm run deploy:safe -- --dry-run | PASS; no automatic migration |
| git diff --check | PASS |

Test executions may overlap; no unique-test claim. New browser regressions wired
into existing hosted workflow; local Chromium wrapper targets missing binary
`/usr/lib/chromium/chromium`, so local browser PASS is not claimed. A full
owner/physical browser acceptance is deferred under AGENTS until complete Editor.
The previous release had two old harness failures, already corrected in the
parent; its Editor Core job was still in layout browser step when checked.

Release asset cache graph: 66 module targets / 202 versioned dependent edges,
uniform token `20261208-editor-d-completion-v1` for affected JS; both shell
entries use `20261208-editor-d-shared-timeline-v1` for changed motion CSS.
No new dependency, provider grant, paid service or user-content mutation.

## Read-only production D1 preflight

Latest recorded migration ID 72, 0070; 0073 objects absent, exact scoped component
count 21, trigger prerequisite invalid count 0, no writes or changes. Today UTC
account-wide D1 analytics: 91,497 read rows, 1,529 written rows; 3 DBs
14,790,656 bytes total. Documented free limits 5M read rows/day,
100k written rows/day, 5GB account storage
(https://developers.cloudflare.com/d1/platform/pricing/). Invoice-level billing
not available. Exact migration candidate SHA256
`1716473e91afc280f9c67d07a49db3a6183717803bcecf64b8a307d1b45008d7`.
No migration write has been performed at this source-evidence capture; activation
and exact hosted release verification are recorded separately after successful
deployment. Remaining scope and full functional acceptance are OPEN.
