# SANCI native interaction and schedule parity – 2026-12-05

Canonical scope: 38.11 WEB-011 / WEB-029, EDT-018/019/020/041 and current cursor 77.44.7.D (OPEN / NOT_CERTIFIED). The same complete 13-file master remains unchanged: 2,172,499-byte master blob `579ed551bd0001cc117ae5b987c2050d3a352d04`. Source evidence only, not a second plan.

## Runtime
- Native Schedule block: typed initial week/list display and optional visitor toggle, status/platform filters, status/end-time/notes flags, opt-in per-event and weekly iCalendar export. Toggle/export use the already validated, bounded public projection; future scheduled/live records only, unique IDs, escaped and folded iCalendar text, Budapest time/DST conversion, no writes or new provider requests. Visitor week/view survives breakpoint rerender; local errors stay inside the component. Old defaults remain unchanged; new schedule starter opts in explicitly.
- Authored carousel: optional labelled pill buttons with editable label per item, dropdown legacy default, shared click/keyboard/scroll and previous/next state, canvas focus and item identity restoration after reorder. Hoodie and merch galleries use the actual first-party labels. All 19 original local glyph SVGs are optional typed decorative link/button fields; accessible text remains the accessible name.
- Authored link: optional whole-card link via one accessible anchor (CSS pseudo-element); bounded passive parent/source checks, fail closed for mixed interactions, invalid addresses/geometry/state/visibility, no Canvas overlay or other click delegation. Shop and related product cards remain independently editable; 32 native card surfaces verified across desktop/tablet/mobile. No external dependencies.
- Shared shell: native editable glyphs, current canonical page semantics, grouped subroute highlights, mobile directory layout. All 29 original static routes remain untouched unless explicitly opted in. Cache identities refreshed through the Editor, renderer, schedule and shared consumers.
- No production page/shell activation, template overwrite, schema migration, data write or Twitch integration changes. The common shell remains separately opt-in and Save/Publish stays separate.

## Validation
- `npm run test:editor`: 517/517 core tests PASS (15/15 preferences plus Python subreaper tests PASS).
- `npm run test:editor:publish-guard`: 41/41 PASS.
- `npm run test:web013`: 101/101 PASS.
- `npm run test:schedule`: 42 + 13 = 55/55 PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/media-api.test.js tests/integrations-admin-contract.test.js tests/f1-1-page-publication-ui.test.js tests/sanci-native-polish.test.js`: 92/92 PASS.
- `npm run typecheck`, `npx wrangler deploy --dry-run` (1126.29 KiB / gzip 260.89 KiB), traceability generation/check (396 items), master check, 17 plan contract tests, active cursor audit and `git diff --check`: PASS.
- Browser fixtures exercise real whole-card mouse/keyboard navigation, safe fallback, canvas independent selection, pill selection, currently selected shell path, calendar mode/view and actual ICS download. Syntax checks pass; local real Chromium NOT RUN (wrapper target /usr/lib/chromium/chromium missing). Previous release's remote Editor layout matrix is still running at last observation; no full-browser certification.
- Fresh production SELECT-only D1 preflight: 27 pages, 19 published, 0 reserved routes/shell, 27 reads, 0 writes, changed_db=false, size 8,597,504. Cloudflare Builds free limit not reached; no new paid service or upgrade. Previous Worker version b1c49635-753f-4f0e-a1be-260fc680624c at 100%.

## Remaining
Native pages still require full visual/browser and physical-device acceptance, more complex gradients and brand-specific dynamic/provider layout fidelity. Existing pages are not automatically replaced; no claim of pixel equivalence. Deployment verification follows after rollout.
