# D-06 / EDT-040 — native mask and fold entrance presets

Status: SOURCE CANDIDATE / OPEN / NOT CERTIFIED (not released).

The common finite Motion registry now provides a genuine CSS clip-path reveal and a horizontal perspective fold. Both reuse the existing responsive entry settings, duration, delay, easing, explicit Canvas Play/Pause/Stop and public on-load/in-view motion policy; no arbitrary CSS input or new runtime service. The mask uses a bounded inset from 100% to 0; backward-only fill restores the author's original clip/outline/shadow after completion, including scroll progress after the entry range. The fold uses finite perspective and rotateX, restoring original visual properties at completion. Existing focus safety and reduced-motion rules cancel both and keep the semantic content once. No production data writes/provider requests/migration or paid service.

## Local verification
- Full Editor818/818 and auxiliaries, backend63/63, cache26/26 yts=e graph64/218, typecheck, pinned Wrangler dryrun/diff PASS.
- Real Chromium motion browser suite4/4 PASS19.66s, including explicit no-code mask/fold Canvas replay, actual native clip progress at 50%, perspective fold matrix3d, restored authored clipping and original visual properties, unchanged attention opacity, focused controls and reduced-motion static, actual public reader and scroll timeline. Scoped finite sample1/1 and all16 CSS presets.
- Final cumulative actual two-Creator Worker/D1/R2 combined3/3 PASS274.08s, distinct no-code mask vs fold, published responsive metadata and real public style, static reduced motion. Also includes the independently verified tab and native disclosure effects. D-06 remains OPEN/NOT CERTIFIED.

## Combined release gates (#23–25)
- One cumulative coherent widget-motion runtime after exact prior combined closure `cf5b65a597d95c0ba321f27e6a8866fd71463d38`: native tabs, native disclosures and mask/fold. 74 runtime/test files byte-identical across fresh rebase. Separate evidence for the tab and disclosure lifecycle retained.
- Local cumulative Editor818/818 and auxiliaries, actual combined tab/disclosure focused browser1/1, motion browser4/4, backend63/63, cache26/26, final exact combined actual Creator3/3 PASS274.08s. Prior tab and disclosure independent exact combined3/3 each.
- Rebase gates PASS: plan22/22 (63951 bytes), mapping396/396, migration safety, typecheck, pinned Wrangler dryrun/diff. Production D1 SELECT preflight pages45/published40/media47/font1/0079marker1/submissions0, rows_read185, rows_written0, changes0. Exact hosted CI and live rollout pending; no production writes.
