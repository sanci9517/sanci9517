# Brand visual effects batch — 2026-12-05

Scope: professional Visual Editor authoring, EDT-021–024. Implemented in repository source; local tests run against a fixture, not a production deployment or user acceptance sign-off.

## New responsive Inspector controls

| Inspector property | Page Model key | Allowed authored behavior |
| --- | --- | --- |
| `transform.origin` | `transformOrigin` | Nine percentage anchors (center, edges, corners), for rotation and scaling |
| `transform.translate` | `translate` | None or bounded 8/16 px visual movement in four directions, independent of geometry |
| `filter.backdrop` | `backdropFilter` | Four finite blur strengths, blur + saturation, darkening, or none |
| `filter.mixBlend` | `mixBlendMode` | Eight predefined foreground/underlying content blend modes |
| `background.blend` | `backgroundBlendMode` | Eight predefined background-layer/color blend modes |
| `filter.isolation` | `isolation` | Normal or isolated blend group |
| `typography.decorationThickness` | `textDecorationThickness` | Auto, font-derived, or predefined 1–6 px line thickness |
| `typography.underlineOffset` | `textUnderlineOffset` | Auto or predefined 1–8 px underline spacing |

Existing aspect ratio selection gains 21:9, 9:16, 3:2, 2:3 and 4:5; existing filter gains darkening, muted/vivid saturation, two hue rotations and combined contrast/saturation. The registry grows from 71 to 79 responsive fields, so the existing Inspector marker cap was adjusted to the applicable property count times four scopes (hard ceiling 400). The new controls have Hungarian labels and help, finite validated defaults, responsive inheritance, reset and undo/redo; the two transform controls are intentionally not appearance-clipboard properties (consistent with existing rotation/scale exclusions). The six appearance controls and safe filter presets are included in style snapshots. Pasting a snapshot now reconciles Inspector contract markers for the replaced appearance fields, including deletions, without copying content, geometry or unrelated metadata.

The shared Canvas/public `resolveNodeStyle` and `STYLE_MAP` route the same keys to native CSS; invalid unmarked legacy effect values cannot override a valid wider breakpoint or inject arbitrary CSS/functions. New controls are deliberately excluded from the editor/public root wrapper. Backdrop effects depend on translucent background and underlying visible content; blend effects depend on stacking context and contrast. The feature adds native CSS styling, not an animation timeline, arbitrary CSS, reusable third-party runtime or browser-independent pixel equivalence. Existing hover/focus state controls were not expanded in this batch.

## Open-source reference

Reviewed Tailwind CSS v4.1.17's MIT-licensed [utility source](https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v4.1.17/packages/tailwindcss/src/utilities.ts) and [license](https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v4.1.17/LICENSE), including isolation, transform origin, translate, background/foreground blend, decoration thickness, backdrop blur and underline offset. Adopted the native CSS property and finite utility grouping concepts; implemented original Hungarian registry descriptors, validation via the existing typed select grammar, and Page Model/renderer integration. No Tailwind source was copied into the repository, no dependency was added, and proprietary visual editor UI was not reproduced.

## Verification

- `node --test public/editor-v2/tests/visual-effects.test.js public/editor-v2/tests/style-snapshot.test.js public/editor-v2/tests/capability-contract.test.js` — **26 passed**. Includes all eight new select contracts, unknown/untrusted CSS refusal, three breakpoint inheritance, invalid override fallback, prototype-safe resolution, command atomicity, undo/redo/reset, snapshot preservation and reset-marker reconciliation, and 316 valid tracked fields across all four scopes.
- `CHROMIUM_PATH=/tmp/chromium node --test --test-concurrency=1 tests/browser/editor-custom-visual-effects.test.js` — **1 passed**, real local headless Chromium. Fixture selects all eight new controls plus two newly available existing presets, verifies computed CSS in editor and published renderer, undo/redo, save ≠ publish, reload persistence, publish parity, reset, gradient/shadow compatibility and absence of browser page errors. Production API and visual acceptance on other browser engines are outside this fixture.
