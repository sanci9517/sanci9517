# D-06 / EDT-040 — native tab panel entrance motion

Status: SOURCE CANDIDATE / OPEN / NOT CERTIFIED (not released).

The existing tab selection engine gains an optional typed no-code `tabPanelMotion` from the shared finite Motion registry (none/fade/rise). Actual changed selection from native click, keyboard or a compatible Page Action may start a 180 ms cosmetic CSS animation on the newly selected native tab panel. The previous panel is hidden and selection/ARIA/tab order change immediately, without a second state engine, hidden text copies or delayed logic. Initial authored selection, URL/load/timer/history restore, repeated same-tab selection and inert design Canvas remain static. Focus within a panel cancels the effect and disallows reactivation on blur; animation completion/cancel clears the transient marker. Reduced motion is static and existing legacy default tabs do not change. No new schema migration, custom code, provider requests or production data writes.

## Local verification
- Full Editor817/817 and auxiliary gates; backend62/62 includes typed valid tab motion and rejection of forged CSS at Publish. Initial focused core failures revealed fake timer DOM objects without dataset and the exact field manifest needed updating; guarded optional dataset without altering timing semantics, updated exact contract, final PASS. Cache25/25 yts=c graph63/216, typecheck/dryrun/diff PASS.
- Actual Chromium no-code new tabs + native button Page Action, explicit Save and separate Publish, same selection not animated, keyboard selection/focus, real CSS start event, hidden inactive panel, reduced motion and history restoration static: 1/1 PASS6.37s.
- Actual isolated Worker/D1/R2 two-Creator first combined fixture PASS173.89s, distinct tenant fade/rise, actual native button state, published source, reduced-motion and real CSS animation events. Final exact combined 3/3 PASS261.20s (native173.89s, Twitch34.73s, YouTube44.06s).
- Exact production CI/live gate pending. D-06 remains OPEN/NOT CERTIFIED.

Combined #23–25 runtime rollout and hosted CI evidence: [mask/fold combined release](editor-d06-mask-fold-motion-2026-12-25.md#exact-combined-production-and-hosted-ci--2026-12-25). This scoped slice is not a standalone intermediate production deployment; D-06 remains OPEN/NOT CERTIFIED.
