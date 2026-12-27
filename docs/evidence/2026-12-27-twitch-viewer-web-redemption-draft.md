# BR-09 web redemption source candidate #59 – runtime acceptance remains open

0099 provisional review-only source migration: independent creator grant
tied to current identity and private history grants; permanent idempotent web
claim proof, one use per validated session slot, exact viewer/site/origin,
reward/publication revision/cost and active registration/activation. Original
epoch only; canonical reward guard v3 generated from exact v2, both existing
private and signed-chat branches unchanged, one narrow web eligibility
branch. Trigger inserts canonical redemption; existing debit, held-point
guard, history, completion/refund triggers unchanged. v2 remains present
until all replacement dependencies are created. No production schema or
data changes, no live provider call, no actual consent. NOT registered in
manifest/gate yet, no runtime API.

Remaining: exact v3 compatibility profile in managedViewerRewardsReady
(preserve signed chat functionality with web flag off after migration), exact
proof tests in Workerd/D1 (old v2 signed chat, private and new web paths,
foreign identities, stale grant/session/revision/price, stock/cooldown,
spendable hold, duplicate request and uncertain result). Extend in-memory
verified viewer session proof to exact validation slot, core web claim
atomic CTE + canonical trigger, exact idempotency by site/user/request,
safe public opaque offer version and same-origin confirmed POST; no data
mutation before explicit visitor confirmation. Independent no-code creator
opt-in, source readiness flag absent, D1 migration hash safety gate and
trace. Separate runtime acceptance and actual settings after user resumes.
No provider redemption/monetization and no actual real-money reward.

WIP additional source: v3 capability compatibility retains v2 or exact
v3+web view/table/trigger shape; signed-chat code itself unchanged and
web flag absent. Session proof now exact most recent validation slot/count,
one-use web claim per slot. Core quote hash exact viewer/history/redeem
grant, public reward revision/grant/cost; source reservation uses issued
viewer evidence, active exact CTE, same canonical trigger, stable
site/user/request SHA idempotency, exact prior offer check; no route,
admin UI, grant authoring, actual acceptance yet. Focus 4 synthetic
SQLite/structural tests PASS (guard v2 preserved exactly except web OR
branch, independent append-only web grant, viewer proof and existing
history grant). Typecheck PASS; full Workerd claim roundtrip necessary.

Further source-only WIP: separate admin web redemption grant API and
manual preview/confirm UI, exact creator history grant binding, public
opaque quote metadata without viewer identity, same-origin strict confirmed
POST with current signed viewer session, same canonical idempotent claim
and generic unconfirmed outcome on ambiguity. Browser keeps exact request
ID per offer for manual retry; no automatic retry or provider effect.
Migration 0099 now listed in review-only manifest/gate; exactly the named
v2 guard replacement allowed, no production DDL. Source types/gate and
32 focused structural/unit/migration tests PASS. Still WIP, no actual
Workerd web redemption roundtrip, full previous compatibility tests, focused
browser, canonical trace or release. Next verify actual old signed chat
behavior before/after v3, scope/stock/cooldown/price/holds, duplicate same
request across fresh sessions, revoke mid-provider validation and exact
creator grant. Correct any source/fixture issues; then update plan/evidence
and full exact validation before source-only release. No settings changed.

## Source candidate final focused validation
Exact original focused source 28534e58ad64885348e14decdfa8700beb09b0da:
33 unit/migration/structure tests PASS, SQLite migration chain and both
eligible views compile, foreign keys/integrity clean. Typecheck and gate
PASS. Isolated actual bundled Workerd/D1 BR09 test PASS with mock provider:
same own exact offer confirmed, old signed-chat v2 and post-v3 path remain
compatible, atomic canonical debit, duplicate/manual retry across fresh
sessions, foreign/peer denied, revocation during validation, stock and
point history exact. Focused Chromium 5/5 PASS including separate admin
consent and private visitor quote, exact stable manual retry, no automatic
provider call. Reconciled onto #58 final evidence commit; full exact CI-style
local validation required before release. Earlier WIP paragraphs record
historical progress, not the current implementation state.

## Exact source full verification
Source 3fb305623f0db1847a259eac3a7a69b5db42eba1: 886 backend,
288 Helix, 38 transport/ownership/readiness, 170 WEB013, 205+5 Chromium,
1+37+7+5+6+1 = 57 actual isolated bundled Worker. All 1,649 PASS.
TypeScript, exact dry-run, migration safety, plan 22, trace 396 PASS.
Prior #58 all six hosted CI successful; its exact Worker rollout at 100%
and health/asset verification complete with no schema/flag/account changes.
0099 remains review-only and absent in production; the separate viewer
redemption grant and public reward access remain disabled until approved
runtime acceptance. No provider writes, real redemption, points or settings.
