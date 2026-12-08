# EDT-019 — desktop Carousel drag and compatibility rotation

Scope: Visual Editor 77.44.7.D, authored and existing structured-v1 Carousel; local source and test evidence only. No production deploy, new dependency, provider call, database change or runtime write to a Page Model.

## Implementation
- Shared mouse gesture controller for native authored scroll-snap and older discrete-slide renderer, with a deliberate horizontal threshold, delayed pointer capture, real browser scroll coordinates adjusted for Editor canvas scale, nearest-slide settling, optional wrap and RTL reading direction.
- A simple image click still opens the existing authored lightbox. Only the pointer-produced click belonging to an actual drag is suppressed. Keyboard-generated clicks, touch, pen, modified clicks, caption text selection, native scrollbars and single-slide regions keep their existing behavior. Escape, capture loss, cancellation, hidden documents, blur and renderer refresh cancel and clean the gesture. Editor gestures stay in the content boundary rather than initiating node geometry drag.
- Legacy version-1 `contentModel` Carousel now supports explicit `autoRotate` and bounded `rotationSeconds` (5/8/12/20 seconds, default interval 8 seconds while enabled). Existing absent keys remain absent, auto-rotation remains off by default, legacy wrapping defaults remain unchanged. The typed Inspector uses existing element update/history; rotation is preview-paused, reduced-motion-aware, per DOM instance, and pauses on interaction. The shared rotation controller adapter preserves native authored behavior. Existing Save and Publish are kept separate.
- Implementation uses native project platform primitives and no third-party bundled code. Design references: W3C WAI-ARIA APG Carousel Pattern (https://www.w3.org/WAI/ARIA/apg/patterns/carousel/) and Embla Carousel's public drag-threshold documentation (https://www.embla-carousel.com/api/options/#dragthreshold); no external runtime dependency.

## Verification
- 56/56 element-content tests passed, including explicit legacy rotation option validation, backward-compatible markup, history, direction, threshold, click suppression, Editor boundary, touch/pen exclusions, isolation, and cancellation cleanup.
- 93/93 targeted tests passed across element-content, carousel pills/link glyph, invalid structured Inspector, page actions/timer lifecycle, tooltip and D content contract.
- `npm run typecheck` passed (exit 0).
- Added a real-browser authored/legacy/RTL/zoomed Editor-like fixture and extended the existing draft Save/Publish/mobile reduced-motion fixture. Local run of `CHROMIUM_PATH=/usr/bin/chromium node --test --test-name-pattern='desktop carousel drag' tests/browser/editor-structured-content.test.js` was blocked at launch: wrapper exists, but `/usr/lib/chromium/chromium` is missing (exit 127). No browser assertions executed; hosted browser verification remains required. Do not mark the browser gate as passed.
