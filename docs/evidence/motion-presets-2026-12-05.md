# EDT-040 / 77.44.7.D — Finite motion preset expansion (2026-12-05)

Status: implemented and locally verified as one bounded Motion Studio slice. Not the complete Motion Studio, D-06, or Visual Editor acceptance. Owner manual/physical-device acceptance remains deferred, Save ≠ Publish. Release coordination, exact-SHA hosted checks and production smoke belong to the parent batch.

## Reviewed open-source patterns

Actual source and license inspected at Animate.css v4.1.1:
- [fadeInDown CSS](https://raw.githubusercontent.com/animate-css/animate.css/v4.1.1/source/fading_entrances/fadeInDown.css)
- [zoomIn CSS](https://raw.githubusercontent.com/animate-css/animate.css/v4.1.1/source/zooming_entrances/zoomIn.css)
- [pulse CSS](https://raw.githubusercontent.com/animate-css/animate.css/v4.1.1/source/attention_seekers/pulse.css)
- [MIT license](https://raw.githubusercontent.com/animate-css/animate.css/v4.1.1/LICENSE), copyright 2020 Daniel Eden.

These composable CSS animation patterns informed the original, restrained SANCI keyframes. Large percentage translations, hard-coded final opacity/transform, infinite repeat controls, and a third-party runtime were intentionally not adopted. The existing native CSS/WAAPI path needs no new dependency, asset, service, network call, or migration (0 new cost).

## Implemented

- One frozen common set of options and local Hungarian labels for both the Inspector and renderer safety filter. The existing three motions remain compatible; eleven additional finite presets produce fourteen non-empty presets: entry from above, from either side, gentle shrinking, tilt, focus/blur reveal, subtle 3D turn, single pulse, bounce, wiggle, and lateral nudge.
- Six durations (120–800 ms), eight delays (0–1000 ms), six timing curves, seven transition presets (including existing two broad transitions, four new targeted choices and disabled). Unknown animation names, duration, delay, easing and transition values are not emitted from legacy/untrusted model data; existing typed values remain accepted. No arbitrary CSS or looping animation.
- Motion presets run once. Entry effects use underlying authored end values; attention effects use interior keyframes and retain authored opacity throughout. Native individual rotate/scale/translate values compose with keyframe transform. The blur is bounded to 2px at entrance.
- The edit Canvas marker `data-motion-authoring` disables automatic motion; explicit `data-motion-preview="playing"` enables a replay, including time-based playback for an in-view preset. Parent integration provides play/pause/resume/stop. The actual draft preview/public renderers retain the supported scroll-linked view timeline and the fallback load behavior.
- Keyboard focus immediately reveals any delayed/entering public content. Reduced-motion suppresses all entry/attention effects and authored transitions, including an explicit replay. Content stays present as real DOM, with no added external asset/runtime.

## Acceptance evidence (local)

- `node --test public/editor-v2/tests/motion.test.js public/editor-v2/tests/capability-contract.test.js public/editor-v2/tests/visual-effects.test.js public/editor-v2/tests/inspector-richtext.test.js public/editor-v2/tests/style-snapshot.test.js`: **56/56 PASS**. Validates all finite motion options and labels against the shared renderer allowlist, one-to-one CSS keyframes, legacy/invalid rejection, responsive validated Inspector commands, immutable options, trigger contract, and neighboring registry/style behavior.
- `CHROMIUM_PATH=/tmp/chromium node --test --test-concurrency=1 tests/browser/editor-motion.test.js`: **4/4 PASS** with the parent app controls in place. Actual edit canvas remains idle; explicit play, pause, resume, stop, and reduced-motion behavior work; Save/reload restores the new preset and timing. Public malformed persisted animation and transition do not execute; published in-view animation uses the real document scroll timeline. All fourteen CSS presets sampled via real CSSAnimation at completion preserve the authored 0.65 opacity, independent rotate, scale, translate and brightness filter; the four attention effects never fade text. Public keyboard focus and reduced-motion static fallback verified.
- No production data writes, deploy or push performed by this workstream.

Still open: freeform multi-track timeline/keyframe editor, arbitrary stagger sequencing beyond the parent batch, full sponsor marquee/carousel, SVG/Lottie/Rive, advanced cross-page transitions, further performance/low-end browser and whole-editor acceptance. This evidence does not certify those.
