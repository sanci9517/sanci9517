# D-06 / EDT-040 — native disclosure panel entrance motion

Status: SOURCE CANDIDATE / OPEN / NOT CERTIFIED (not released).

Accordion and dropdown now share the existing finite panel motion registry (none/fade/rise) through a typed no-code Content Inspector choice. The optional native details/summary controller records the initial state, observes actual `open` attribute changes before paint (native toggle fallback), and plays one cosmetic 180 ms entrance on the actual newly open content, never on initialization or author selection. Closing is native and immediate, single-open groups keep browser exclusivity, no hidden duplicates, delayed dismissal or pointer/focus interception. Focus within the content clears motion, completion/cancellation removes transient markers, reduced-motion is static. Default/legacy disclosures remain unchanged. No schema migration, new service, provider or production data writes.

## Local verification
- Actual Chromium no-code tab + accordion authoring, typed `fade`, initial open static, separate Save/Publish, real button open action/animation event, native single-open, keyboard immediate close, reduced-motion static: 1/1 PASS9.29s. Initial fixture selected an empty zero-geometry newly added disclosure using visibility then selected the first pre-existing button by DOM order; corrected to wait attached and identify newly inserted ID, retaining strict no-dead-button publication guidance. Final actual browser PASS.
- Full Editor818/818, backend63/63 valid typed disclosure (both types) and forged value rejected, cache26/26 yts=d graph64/218, typecheck, pinned Wrangler dryrun/diff final exact after observer refinement PASS.
- Final exact combined isolated Worker/D1/R2 Creator3/3 PASS299.19s (native221.79s, Twitch29.64s, YouTube39.87s). Both accounts configure distinct fade/rise, actual native state opening CSS events and immediate close at 1366/768/390 widths. D-06 remains OPEN/NOT CERTIFIED.

Combined #23–25 runtime rollout and hosted CI evidence: [mask/fold combined release](editor-d06-mask-fold-motion-2026-12-25.md#exact-combined-production-and-hosted-ci--2026-12-25). This scoped slice is not a standalone intermediate production deployment; D-06 remains OPEN/NOT CERTIFIED.
