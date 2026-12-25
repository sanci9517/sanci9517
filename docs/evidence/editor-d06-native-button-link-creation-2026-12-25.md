# D-06 / EDT-019/039/040 — immediate typed palette button and link

Status: SOURCE CANDIDATE / OPEN / NOT CERTIFIED (not released).

An actual fresh palette Button originally started as a legacy node and did not expose native Page Actions until any typed content property was changed. A new palette Button or Link now selects the existing authored content contract on insertion, just like other native widgets. No Page Model type change, no migration, no reclassification of old saved legacy pages and no forced promotion of arbitrary historical imported nodes. The same typed Content Inspector, real Page Action validation, native button/link rendering and motion state API are reused. The default unconfigured new item is editable and Save-able as a draft, but Publish requires a real safe link or compatible Page Action (or a deliberately disabled button); no placeholder visitor navigation is invented. Existing saved legacy content continues its established read/repair behavior.

## Local verification

- Full Editor815/815 and auxiliaries, backend60/60, cache24/24 yts=a graph62/213, typecheck, pinned Wrangler dryrun/diff PASS.
- Real Chromium selected browser suite 31/31 PASS (321.72s) including palette and Page Action lifecycle, all motion keyframes; final focused new palette link 1/1 verifies typed node from creation, original layout order, draft Save but incomplete href Publish blocks before request, ordinary href edit and separate explicit Publish.
- Actual isolated two-Creator Worker/D1/R2 3/3 PASS initial combined (291.20s) without prior href conversion workaround. Final two-Creator native 1/1 PASS 222.94s additionally proves fresh button draft Save allowed, `Művelet nélküli gomb` publication guidance with zero Publish POSTs, direct no-code Page Action plus native trusted feedback, later normal Publish. Final exact combined 3/3 PASS 311.24s (native222.94s, Twitch36.61s, YouTube44.77s).
- No production data writes/provider requests/new paid service. The cumulative release may combine #19–#22 after exact final source gates; D-06 remains OPEN/NOT CERTIFIED.

Combined #19–22 runtime rollout and exact hosted CI evidence: [native dialog / combined release](editor-d06-native-dialog-motion-2026-12-25.md#exact-combined-production-and-hosted-ci--2026-12-25). This scoped slice is not a standalone intermediate production deployment; D-06 remains OPEN/NOT CERTIFIED.
