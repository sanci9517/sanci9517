# Expanded interactive state effects — 2026-12-05

Scope: EDT-039 / active 77.44.7.D, professional responsive state authoring. Implemented in source and tested locally against real Chromium fixtures. Neither the full EDT-039 interaction matrix nor complete Visual Editor acceptance is certified by this slice.

## Implementation

`STATE_PROPERTY_IDS` grows from 10 to **26**. The Inspector, command mutation and renderer share the following 16 additional state-capable typed property descriptors from the existing registry:

| State property | Page Model key |
| --- | --- |
| Font style | `fontStyle` |
| Text shadow | `textShadow` |
| Decoration thickness | `textDecorationThickness` |
| Underline offset | `textUnderlineOffset` |
| All corner radius | `borderRadius` |
| Top left / right corner radius | `borderTopLeftRadius`, `borderTopRightRadius` |
| Bottom right / left corner radius | `borderBottomRightRadius`, `borderBottomLeftRadius` |
| Native visual filter | `filter` |
| Backdrop / glass filter | `backdropFilter` |
| Foreground blend | `mixBlendMode` |
| Background blend | `backgroundBlendMode` |
| Blend-group isolation | `isolation` |
| Transform origin | `transformOrigin` |
| Visual translate | `translate` |

Each property works on hover and keyboard-focus-visible, at desktop/tablet/mobile, with inherited values, independent states, reset, undo/redo and existing draft/publish boundaries. `listStateProperties(node)` retains each property descriptor's node applicability: the eight recent non-root effects are not exposed or admitted on root. Existing 10 state controls, gradients, layered shadows, color tokens and legacy focus-outline support are preserved. The state renderer puts radius/decorating shorthands before per-corner and thickness/offset longhands. It never allows arbitrary CSS, changes to asset IDs/HTML/URLs, layout coordinates, dimensions, visibility or animation options through the state path. Invalid marked state values still reject the authoritative document; defensive rendering ignores malformed narrow overrides in favor of a usable wider valid state. A malformed node ID cannot escape its CSS selector.

Real hover styling is gated by `(hover: hover)` to avoid persistent hover styling after tapping a touch screen. Explicit Editor state preview is independent of pointer capability and actual mouse/keyboard pseudo-states; public focus-visible takes precedence when keyboard focus and real hover coincide. CSS state transforms (`rotate`, `scale`, `translate`, `transformOrigin`) are active only with `(prefers-reduced-motion: no-preference)`, leaving the authored base transform and all non-motion visual/focus cues in place under reduced motion. This complements the existing shared transition suppression. No new runtime dependency or state schema version is introduced.

## Open-source inspection

Inspected actual Tailwind CSS v4.1.17 source [`variants.ts`](https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v4.1.17/packages/tailwindcss/src/variants.ts), 37,909 bytes, specifically interactive hover/focus-visible selectors and motion-safe/reduce media variants, plus the 1,071-byte [MIT license](https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v4.1.17/LICENSE). Adapted the standards-based pseudo-class and media-query concepts to the native Page Model CSS generator. No source was vendored and no dependency added. The existing typed registry, validator and Canvas/public shared style generator remain the only state authority.

## Local verification

- `node --test public/editor-v2/tests/state-tokens.test.js public/editor-v2/tests/visual-effects.test.js public/editor-v2/tests/component-instances.test.js` — **19/19 PASS**. Includes all 26 typed/applicable descriptors, all 16 new values, root exclusions, invalid CSS rejection, defensive responsive fallback, shorthand order, independent focus precedence, atomic reset/undo and legacy compatibility.
- `CHROMIUM_PATH=/tmp/chromium node --test --test-concurrency=1 tests/browser/editor-state-effects.test.js` — **1/1 PASS**, actual Chromium. Edits all 16 new Inspector controls, checks computed CSS, inherited mobile, tablet reset/undo/redo, draft-only Save, reload, explicit Publish, actual public hover and keyboard-focus precedence, reduced-motion parity and touch pointer-capability behavior. A forced state selector test on the touch fixture verifies that no-pointer Editor preview remains possible. Zero browser page errors.
- `CHROMIUM_PATH=/tmp/chromium node --test --test-concurrency=1 tests/browser/editor-inspector-tablet-state-lifecycle.test.js tests/browser/editor-root-style.test.js` — **2/2 PASS**, full pre-existing state lifecycle and authored-root regressions.
- `git diff --check` on the owned files — PASS.

Owner of shared app integration/cache identities, full release testing and production rollout: parent workstream. No production mutation, Git push, new service, D1/R2 migration or direct provider access in this slice. No manual end-user acceptance claimed. Further variants (pressed/loading/disabled/success etc.), arbitrary keyframes and full low-end/browser-engine acceptance remain OPEN.
