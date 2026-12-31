# D-06 short narrow viewport candidate — 2026-12-31

## Scope and status

This candidate's latest production parent is `388e32c8372c783342d98c2669fc00a3d6a6b740` on the sole `v2/foundation` branch. It records a focused keyboard/pointer focus regression and physical viewport recheck. It does not change the Visual Editor design system, Page Model, API, authorization, migrations, public content, or acceptance classifications. No ID was promoted. `77.44.7.D`, D-06 and full Visual Editor acceptance remain **OPEN / NOT CERTIFIED**.

## Latest owner-reported production recheck (388e32c, 2026-12-31 13:48 CET)

The owner reported a real Windows Chrome check on production after `388e32c` reached 100% Worker traffic, with QA-r62 state restored at the end:

- Desktop 1270×868 CSS px, DPR 1; phone 390×844; a real heading remained selected during interactions.
- Width slider: Tab focused it; after scrolling to 1510, its rect was y=530.7–578.7 and hit-test succeeded. Right/Right/Shift+Right/Shift+Left/Left/Left changed width 390→400→410→510→410→400→390. Focus and heading selection remained; hit-test succeeded after each operation. Scroll was adjusted to keep the control visible (1264, 1277, 1411, 1277, 1264, 1251); final rect y=790–838.2.
- Height slider: Tab focused it; after scrolling to 3007, rect y=758–780. Down/Down/Shift+Down/Shift+Up/Up/Up changed height 844→854→864→964→864→854→844. Final scroll was 2949 and rect y=816.19–838.19 (0.1875px subpixel delta); hit-test succeeded.
- Pointer center-click on both sliders followed by arrow-key cycles retained heading selection and slider focus. Reload ended at QA-r62 Mentve38, 0 errors, 390×844, scroll 0, no selection, and no save/publish action.

This is owner-provided physical evidence; it does not claim independent testing from this workspace or complete manual acceptance. It is not a D-06 or full Editor sign-off.

## Owner-reported physical Windows Chrome observations

The owner reported real Windows Chrome at 200% zoom / DPR 2:

- **250×427 CSS px:** root `scrollWidth=250`, Canvas width 117px, sampled header and bottom controls at least 44px and inside the viewport. Save target x=8–63.83, y=52–96; the icon and label fit inside its bounds, but “Mentés” broke across three lines (`Me/nté/s`).
- **285×322:** root width 285px, Canvas y=113–206 (93px), Inspector target x=233–277 and y=4–48, fully visible. The selected real heading opened in Inspector and the panel closed successfully.
- **320×336:** Canvas height 107px; sampled header controls fully visible; Save label was one line.
- **278×336:** root width 278px, Canvas y=194–226 (32px), Inspector target x=226–270 fully visible; Save stayed within its control but wrapped to two lines.

### Candidate physical recheck (owner report)

The owner then rechecked runtime source `25677b7c06c6f59b2c5544513d21a902e15596e8` in Windows Chrome at 200% zoom / DPR 2. This was the runtime commit later deployed as Worker version `4ba65817-f9b3-46f5-9db3-a41b5bcda9c6` at 100%:

- **250×427 CSS px:** root width 250px, Canvas 117px. Save button 54×44px at x=17.8–71.8, y=52–96. “Mentés” is one line inside the button (text bounds x=22.83–66.77, y=66.7–81.2); Publish is also one line. Both retain their full accessible names. Sampled main hitboxes are at least 44px and inside the viewport.
- **278×336:** Canvas 107px at y=113–220, versus the previous 32px. Sampled header and bottom controls remain in view, and Save is one line.
- **278×322:** Canvas 93px at y=113–206; sampled header and bottom controls remain in view, and Save is one line.
- **278×343:** Canvas 114px. On 278×336, actual Heading click selected the element and Inspector opened with the exact existing long text, then closed successfully.

The owner restored the prior desktop, phone, and QA-r62 state after the checks; no save, publish, or new page was made. These two previously observed defects now pass physical recheck on the candidate. This is focused owner evidence, not full row acceptance: D-06 and full Visual Editor acceptance remain OPEN / NOT CERTIFIED.

## INS-02 typography overflow public parity regression (2026-12-31)

The existing browser regression was rerun with the original focused acceptance test:

```text
CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 --test-name-pattern='native scroll snap, grid flow, logical spacing and per-side border styles survive Editor Save and separate Publish' tests/browser/editor-responsive-layout.test.js
```

Result: **1/1 PASS, 0 failed, 0 skipped**, 64.589 seconds. The test verifies Inspector help; normal desktop wrapping, tablet clip and mobile ellipsis; a desktop two-line clamp taking precedence; full source text and editability; draft Save without changing public output; a separate Publish; and computed CSS plus full-text parity at 390px, 768px and 1366px. It ran against local source `c0df66357da6a37685cf7891de7be4a29374bc3c`, the direct parent of runtime `388e32c8372c783342d98c2669fc00a3d6a6b740`. The app used only isolated local fixture data. Together with the 14:20 owner-reported UI probe, this satisfies the targeted INS-02 row; it does not certify D-06 or the complete Editor.

## Candidate implementation and local regression

The short-viewport compact header now also applies from 240px wide. For 240–279px by up to 360px, the existing page-menu access and dock placement remain, with a shorter Canvas/bottom-action reserve. In the 240–290px short header, Save keeps its visible one-line Hungarian label and accessible name while its decorative icon is removed; Publish retains its accessible name and its compact label fits without horizontal clipping.

The Chromium regression matrix now includes **250×427, 278×336, 278×322, 285×322, 285×427, 320×329 and 320×336**, plus existing desktop, tablet, short viewport and touch cases. It checks root horizontal overflow, Canvas visibility/hit testing/scrolling, the 44px controls and Save/Publish accessible names. The latest run on the combined tree passed **1/1, 0 failed, 0 skipped** (94.0s test duration; 96.0s total). The measured Canvas visibility was 122px at 250×427, 112px at 278×336, 98px at 278×322 and 285×322, 105px at 320×329, and 112px at 320×336. No horizontal overflow; header and mobile controls passed reachability and 44px checks.

The already-released keyboard viewport slider regression was also rerun against the combined tree, including responsive recipes, pointer/keyboard resize, focus retention, Escape cancellation and no implicit save: **1/1 PASS, 0 FAIL, 0 SKIP** (207.7s test duration; 209.5s total). The stylesheet cache-bust regression passed **1/1** (14.5s). `npm run typecheck` passed.

Repository gates passed: `python3 scripts/build-feature-traceability.py --check` (396 mappings), `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py` (cursor `77.44 / WEB-011 → 77.44.7.D`; 180 PARTIAL_SOURCE, 216 UNVERIFIED), and `npm run test:web013:migration-gate`. `npx wrangler deploy --dry-run` exited 0 and read 776 public assets (5,173.63 KiB; 1,087.34 KiB gzip). The pre-release Cloudflare build list was empty. Production D1 received SELECT-only preflight queries; all returned `changed_db=false` and `rows_written=0`. There were no D1 writes or R2 deletions.

Runtime commit `25677b7c06c6f59b2c5544513d21a902e15596e8` was pushed normally to `v2/foundation`. Its candidate Worker was released as version `4ba65817-f9b3-46f5-9db3-a41b5bcda9c6` (#5255) at 100%; production `/api/health` returned HTTP 200. Exact changed public CSS bytes matched SHA-256 `5dc9dcd16bb747c3e07a137f74d5988a09439219225c0d9335fc53f4fd90c29d` both locally and in production. The source-smoke workflow on the exact runtime SHA passed health and exact public source byte checks. Exact Editor Core on current docs SHA `c0df66357da6a37685cf7891de7be4a29374bc3c` passed 19/19 jobs; F0, active-point audit, and canonical-plan hosted checks also passed. Twitch Integration Check on that SHA is still running its real-community staged Worker/D1 integration and schema verification steps; its final result is pending. The runtime SHA's first canonical-plan workflow failed only because the plan was over the 65,536-byte cap; the compacting docs-only follow-up brought the plan to 60,094 bytes and current canonical-plan workflow passed. No feature-acceptance ID was promoted.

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

The Twitch Integration Check's final result is still pending. Production D1 was queried read-only for migration readiness; there were no production D1 writes or R2 deletions. The 396-ID acceptance register and plan cursor are unchanged. Cost: **0 Ft**.


## Owner Windows Chrome follow-up: INS-02 text overflow controls (2026-12-31, 14:20 CET)

Actual live 388e32c on QA r62; the owner reports a 108-character Heading on desktop, tablet and phone. No Save or Publish occurred.

- Desktop: baseline pre-wrap, width 1320px, height 92.375px, line-height 46.2px. clip and ellipsis with no-wrap each measured 46.1875px height, overflow:hidden, and scrollWidth=2081 against 1320px. Two-line clamp computed as -webkit-line-clamp:2, normal wrapping, 92.375px. The Inspector help read: “Az 1 sor egysoros levágást, a 2 vagy több sor normál tördelésű többsoros korlátot jelent; a sorkorlát elsőbbséget élvez.” Six Undo actions restored the saved desktop baseline.
- Tablet: content width 844px and line-height 36.96px. No-wrap clip and ellipsis each measured 37px with scrollWidth=1665 against 844px; original full text remained 108 characters. Clamp 1/2/3 computed 37/74/111px and corresponding line counts. Explicit normal + ellipsis remained no-wrap, consistent with the displayed priority. Empty placeholder — Válassz — was rejected with the inline message “Az üres érték helyett használd az Öröklés visszaállítása gombot.” and preserved the prior ellipsis state. Reset-to-inheritance restored normal, unclamped 111px and visible overflow, clearing the message. Nine Undo actions restored the exact saved tablet baseline.
- Phone: 390px viewport, 316px text width, 67px height, 33.6px line-height, clamp 2 and hidden overflow; the exact original Inspector Heading and all 108 characters remained. Reload returned QA r62, saved, at 390×844 with zero errors.

Current row adjudication stays PARTIAL: the physical Inspector variants, invalid input handling and draft preservation are verified, but these exact clip/ellipsis/wrap/clamp values were not saved and compared in the public renderer. No public page or published revision was changed. The historical Dec27 FAIL cell remains unchanged.
