# D — Authored structured media: device layout and accessible native lightbox

Date: 2026-12-08. Cursor: 77.44.7.D, EDT-019 / EDT-034 / EDT-038 (existing acceptance scope). Implementation evidence, not full D-06 acceptance or a release record.

## Prior gap and implemented scope

Previously the authored Gallery column Inspector only set desktop columns; the authored renderer unconditionally used two tablet columns and one mobile column. The modern Gallery/Carousel zoom dialog always used circular previous/next arrows. A separate carousel slide picker already had thumbnail buttons, but did not make thumbnails available **inside** the zoom dialog. The following extensions use the existing typed authored-content model, generic Inspector, canonical command and shared Editor/public renderer:

- Gallery: authored tablet column count 1–4 and phone column count 1–2, independently chosen alongside the existing desktop count 2–4. Old documents retain effective defaults 3/2/1, or their previously authored desktop value.
- Gallery and Carousel: typed `lightboxMode` (`arrows`, `thumbnails`, `disabled`) and boolean `lightboxWrap`. Existing records default to arrows and circular navigation; non-default bounded navigation stops at the first/last image, with actual guarded `aria-disabled` controls. Disabling zoom removes the zoom buttons (not the images/captions) and preserves carousel track navigation and the pointer-drag starting surface on the plain images.
- Optional native dialog thumbnail chooser: scoped to direct figures of the exact originating Gallery/Carousel; at most 40 valid slides; uses selected state, roving tabindex, a horizontally scrolling chooser, a live count, native pointer/touch and keyboard button activation, ArrowLeft/ArrowRight (RTL-aware), Home/End, close button and native Escape. The selected thumbnail scrolls into view, and close restores focus to the still-connected originating button. Replaced/disconnected origins or invalidated source buttons close the stale dialog. Single-image behavior and default arrow-only dialog remain compatible.
- Thumbnail sources are reused only from the same existing safe authored image source. Public runtime applies the shared public-media fence and never opens a private Editor preview source; an authenticated Editor canvas may still preview its own existing preview source. Captions and labels are populated as literal text, not HTML. No generated media files, media service, new endpoints, dependencies, migrations, or tenant-state changes.
- These are authored structured-content controls, not changes to legacy content-profile rendering or the carousel track's independent thumbnail selector / rotation / wrap settings. The existing all-or-nothing `content.properties.set` and normalization rules govern persistence, lock, validation, Undo/Redo; no separate Save or Publish path was introduced.

## Changed files

- `public/editor-v2/core/authored-content.js`: field registry/defaults, device-aware renderer, native modal lifecycle and input controller, carousel drag eligibility when zoom is disabled.
- `public/editor-v2/element-content.css`: chooser layout/scroll containment, selected and focus-visible style, bounded control presentation.
- `public/editor-v2/tests/carousel-pills-link-glyph.test.js`: authored bounds/defaults, modes and default markup, typed command atomicity/lock/Undo/Redo/persistence, delegated modal interaction/scoping/private source exclusion/bounded and circular navigation/focus/stale origin, single-image and authenticated preview behavior.
- `tests/editor-d-content-contract.test.js`: exact canonical typed field contract for Gallery/Carousel.
- `tests/browser/editor-gallery-crop-parity.test.js`: fixture regression for Editor and public responsive layout, draft Save → reload → explicit Publish, separate modal/track behavior, real touch chooser and keyboard navigation, focus restoration, responsive redraw invalidation. Fixture cleanup is registered before browser launch so unavailable Chromium does not leave a listening test server.

## Validation (local)

- `node --test public/editor-v2/tests/carousel-pills-link-glyph.test.js public/editor-v2/tests/element-content.test.js tests/editor-d-content-contract.test.js`: **77 passed, 0 failed, 0 skipped** (five newly added focused tests; includes previous authored crop/rotation/picker regressions).
- `npm run typecheck`: **PASS** (`tsc --noEmit`).
- `node --check tests/browser/editor-gallery-crop-parity.test.js` and scoped `git diff --check`: **PASS**.
- Browser execution attempted with `CHROMIUM_PATH=/usr/bin/chromium timeout 45s node --test --test-name-pattern='authored gallery device columns' tests/browser/editor-gallery-crop-parity.test.js`: **BLOCKED before browser assertions**. The installed launcher cannot execute `/usr/lib/chromium/chromium` (`not found`, process exit 127). This is not a browser PASS. The regression remains checked in for a valid browser environment.

The local command/synthetic-DOM evidence demonstrates the implemented behavior, but real-browser end-to-end execution, complete D acceptance, integrated cache/release checks, and exact deployed runtime are separately tracked by the overall batch/release evidence. No production write or publish was performed in this workstream.
