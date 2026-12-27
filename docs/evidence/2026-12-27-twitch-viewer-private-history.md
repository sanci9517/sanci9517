# BR-09 private own viewer reward history – source candidate #58

Independent absent TWITCH_VIEWER_REWARD_HISTORY_READY, 0098 review-only
append-only creator consent tied to exact current viewer grant and managed
activation, separate from identity grant, public catalog, points accrual and
redemption. Exact same tenant admin actor and session/role fence; explicit
no-code status, preview/confirm, CAS and revoke. No actual setting changed.
Own viewer-specific private data only: validated Twitch identity and current
short-lived session, exact site/host/identity grant/history grant, issued
in-memory proof on latest session ciphertext/IV and expiry, no caller-chosen
user or site. A single bounded atomic read uses current managed activation,
latest grants, exact session, 0096 self-only index and spendable balance
(held/review-required paid points excluded). Up to 20 own redemption title,
cost, state and timestamps. No raw user/receipt IDs, private admin reasons,
other viewers, email/login, token, or provider data in response. No points
mutation, no web redemption; no real chat or provider calls. No-store, same
origin private route, typed existing secure cookies; current grant/role and
provider validity rechecked before data. Public catalog still uses no cookies
and has no private data. Own private panel uses DOM text, no markup; clears
on hidden/pagehide/failure and after bounded display duration, no periodic
provider polling. Web redemption remains OPEN.

Focused unit/migration and typecheck pending final; actual isolated
Workerd two-creator/provider mock and Chromium pending. All 0096–0098
review-only, flags and credentials absent in production.

Focused after exact #57 source reconciliation: plan22, trace396, TypeScript,
migration safety; 31 unit/migration tests PASS. One actual isolated bundled
Worker/D1 two-Creator fixture PASS: own spendable points and reserved history
vs other tenant fulfilled history, explicitly separate creator grant,
private criteria exact; supplied user target and cross-origin denied before
provider data access, peer session denied, other viewer empty, revocation
during simulated provider validation clears private response, no metadata
leak or ledger/chat effects. Four focused Chromium PASS (separate manual
history grant, existing public/identity behavior, own balance/last20 inert
text and timed stale display clearing). Full exact validation pending.

Exact source 16649344d59271cc44409a628988468bbab6312b validation:
backend 882, Helix 288, extra 38, WEB-013 170, Chromium 203+5,
and isolated bundled Worker 1+36+7+5+6+1 = 56, all PASS.
TypeScript, dry-run Worker bundle, migration safety, plan 22 and 396-row
traceability PASS. Previous #57 identity rollout and all six exact hosted
CI workflows confirmed green. No real settings, provider authorization,
viewer data, points or D1 write changed. #58 source rollout is separately
verified after publication; account acceptance remains open.
