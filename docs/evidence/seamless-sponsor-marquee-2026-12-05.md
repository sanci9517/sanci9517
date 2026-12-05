# EDT-040 M1 — seamless sponsor/logo marquee (2026-12-05)

## Implemented scope

- Retains persisted `sponsorLayout: grid | strip | marquee` semantics; adds `loop` (Hungarian Inspector: "Folyamatos, körbefutó szalagsáv"). The old `marquee` remains an end-to-end reversing strip.
- Authored, schema-checked select fields: `sponsorCardWidth` compact/standard/wide, `sponsorMotionSpeed` slow/normal/fast (24/48/80 CSS px/s), `sponsorMotionDirection` left/right, `sponsorMotionGap` compact/normal/wide (6/12/24 px), `sponsorEdgeFade` none/soft/strong (0/24/48 px, capped at 20% of the viewport). Existing snapshots default to 12px gap and no fade. Invalid values never reach interpolated CSS/HTML.
- Page Model retains at most 40 authored partner cards, the existing explicit sponsorship disclosure, validated ordinary links (`rel=sponsored`, plus `noopener noreferrer` for new windows), and tenant-controlled image asset IDs/alt text. No invented partner, external image proxy, script, dependency, provider request or public media authorization change.
- Canvas and script-free visitor markup contain the same single real list, with native horizontal scroll and no autoplay. Visitor activation creates at most one bounded visual repeat only when the original has at least two visible authored entries and covers more than the available width. It calculates the exact period from the actual original group width plus card gap, and duration from period/pixel speed. One infinite linear CSS transform moves the rail, in either direction, without an endpoint reversal, jump or per-frame JavaScript.
- The repeat is decorative (`aria-hidden`, `inert`, no links, no IDs/tabindex, empty image alt), not another copy of the actionable or accessible partner list. Mouse hover pauses visual motion; the keyboard-accessible pause button, manual paging, wheel/pointer interaction with the list, or keyboard focus switch to the real, scrollable list. A click on a real link preserves the target during pointer focus. The decorative repeat is not an independent navigation target; visitors can stop the animation to reach each real link. Focus on an actual link brings it into the native viewport. Fade only applies in active loop mode. Static/insufficient content, reduced motion and editor mode do not create decorative copies; native manual controls remain available for overflowing content. CSS also guards reduced motion directly.
- Resize and intersection observers, document visibility and controller lifecycle pause offscreen motion, recalculate with viewport changes and clean up detached controllers; explicit pause carries across responsive visitor DOM replacement. No per-frame measurement loop in the new mode.

## Open-source inspection

Inspected the actual upstream 1.6.5 source of **react-fast-marquee**, Justin Chu, commit `65ba5bf04b4ed0df5030487397627f13ebec0e9b` (MIT, copyright 2020 justin-chu):

- [LICENSE](https://github.com/justin-chu/react-fast-marquee/blob/65ba5bf04b4ed0df5030487397627f13ebec0e9b/LICENSE)
- [src/components/Marquee.tsx](https://github.com/justin-chu/react-fast-marquee/blob/65ba5bf04b4ed0df5030487397627f13ebec0e9b/src/components/Marquee.tsx) — measured container/group widths, resize observation, duration proportional to travel width/speed, visual group filling.
- [src/components/Marquee.scss](https://github.com/justin-chu/react-fast-marquee/blob/65ba5bf04b4ed0df5030487397627f13ebec0e9b/src/components/Marquee.scss) — linear repeating translate, reverse direction, hover pause and edge gradient.

The implementation is project-native JavaScript/CSS, independently written from the relevant concepts. No upstream source was vendored and React/any additional dependency was not introduced. Unlike the reference component's general repeated React children, the project explicitly sanitizes the decorative repeat and retains the native list as the single semantic and interactive source, with static fallback rather than multiplying short groups.

## Verification

- `node --test public/editor-v2/tests/creator-widgets.test.js` — **5/5 PASS**, including legacy layouts, loop, typed values, injection rejection, safe links/media, one server-rendered list, Canvas no controls or clones.
- `CHROMIUM_PATH=/tmp/chromium node --test tests/browser/editor-creator-widgets.test.js` — **1/1 PASS** real Chromium against actual Editor/visitor renderers and in-memory revision endpoint. Extended existing all-eight-widget regression: Inspector loop/gap/fade edits, Canvas static preview, Save/draft isolation/reload, Publish, 8 unique original links, decorative repeat a11y/IDs, safe asset source, right/left actual motion, measured width+gap period and 80 px/s duration, actual CSS seam within 2 px across wrap, hover and explicit keyboard pause, canonical link focus, responsive DOM replacement with persisted pause, reduced motion live and at initial page load, native mobile paging, one-entry static fallback. Existing bounce regression remains intact. `git diff --check` passes for owned files.

Integration: bump cache closure on `public/editor-v2/core/authored-content.js`'s import of `authored-creator-widgets.js`, and entry points referencing `creator-widgets.css`. Shared Inspector reads field definitions automatically; no new module, endpoint, package registration or declaration changes needed.

This is M1 loop behavior, not a certificate of all EDT-040 capabilities, a production site publication, third-party integration, real sponsor content, or comprehensive external assistive-tech/device review. Browser test simulates draft/publish endpoints; production server/media authorization remains covered by its separate regression suite.
