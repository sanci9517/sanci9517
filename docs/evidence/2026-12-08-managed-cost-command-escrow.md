# INT-011: managed cost-bearing command escrow, review-only primitive

Exact base: `bd48031a` (`v2/foundation`). Date: 2026-12-08. Scope: local SQLite migration candidate and offline focused tests. No production D1 operation, schema-ready flag, live provider request, secret inspection, or supported-command widening.

## Contract implemented

`scripts/pending/0071_twitch_managed_cost_command_escrow.sql`, SHA-256 `21ab289ac9c4871ab25f8f3cc0b5536e7365b597254af9c838e6e0302cbecfb5`.

- Review-only additive table, indexes, view and triggers; no existing object dropped or private workflow predicate changed. Acquisition installed last to avoid admitting holds before settlement, ambiguity and ledger protections exist.
- A hypothetical **explicit** immutable activation extension `managedCostCommandsV1.enabled: true` together with active loyalty, exact receipt/activation/version/site/channel/command, enabled plain chat/reply command, verified registration and challenge proof, unreplaced operator and channel generation, scopes, connection/grant freshness, absence of revocation/conflicts and private bot/subscription is required for a hold. Existing final trusted runtime SQL remains mandatory; direct SQL fixture claims are not evidence of live authentication.
- At reserved-to-sending, atomically reserve available virtual points in a hold. No canonical balance change, no provider retry. The canonical ledger guards prevent all negative entries (including private spend, negative adjustment and rewards) from consuming any same-account active holds. Two sites with colliding viewer/message/delivery/command IDs do not share holds.
- Confirmed `sent` transitions exactly once to settled and inserts canonical spend in the same statement. Fixed definite failed/no-send outcomes release without refund. Earn/adjust-up to 1,000,000 while held cannot cause refund headroom loss because no debit occurred. `uncertain` or retained `sending` at receipt purge moves to `review_required`, never automatically debits, releases or retries. Existing global provider quotas/throttles are unchanged.
- Four unresolved holds per site/viewer and 200 per site, independently scoped, with immutable identity and state. Dedicated `spend:managedcmd:` namespace requires exact settled proof; fabricated debit or refund of a settled managed command is rejected, ordinary private IDs with the same word are not blocked. No chat text/args, rendered message, display name, provider body/token, or webhook secret in new table.
- Keep immutable proof independent from expiring delivery receipts. Site deletion uses FK cascade; terminal/audited retention policy and manual review resolution must be separately reviewed before any actual product enablement.

## Verification

`node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-loyalty.test.mjs`: **29/29 PASS**, including four new candidate cases:
1. two actual independent tenant registrations sharing ingress, same viewer/message/delivery/command IDs; atomic holds, negative spend fencing, exact terminal settlement, duplicate/no-send, source namespace and private prefix regression;
2. cap headroom, definite rate-limit release, ambiguity and crash persistence through receipt expiry; no spend/refund and no overspend;
3. no opt-in, insufficient balance, revoked tenant, signed paid-command admission stays blocked with zero provider calls/debit;
4. account unresolved cap and independent second tenant; cancellation releases a hold slot.

Real SQLite fixture serialized to disposable local scratch, expression depth and bind ceilings set to 100: direct isolated receipt claim (2 binds, 2341 EXPLAIN opcodes) and confirmed settlement (4 binds, 2349 opcodes) each changed exactly one row and settled 30 points; rolled back. This is primitive statement coverage, **not** proof that a future full trusted final SQL/runtime statement fits D1 limits, nor live D1 evidence.

## Explicitly not activated / blockers

- `managedCommandSupported` still rejects nonzero cost, existing runtime still rejects paid send; no configuration decoder, schema flag or runtime is changed. The new marker is a test-only future snapshot, not an available setting.
- Require separate durable available-balance display/command evaluation policy; ensure all user-visible balance, insufficient funds, reward and admin-adjust outcomes correctly distinguish held from spendable funds.
- Exact trusted HMAC-derived native command receipt and final activation/current lineage/stream/domain/grant/provider preflight must remain the only producer; readiness must verify exact required DB objects and fail closed before POST; no broad SQL bypass or raw fixture writer in runtime. Preserve original grant epoch restriction until recovery proof coverage is also verified.
- Audited, same-site authorized operator review of uncertain holds and bounded proof retention/deletion policy still required; no arbitrary resolution or silent loss. If settlement write acknowledgment is uncertain, consult canonical receipt/ledger, never replay provider effect.
- Real final claim with exact HMAC, gate-off/revocation drift, forced concurrent balance change and provider success/definite no-send/uncertain/crash cases must be tested end to end before approval. Production explicit migration authorization and exact postcondition proofs remain outstanding.
- The migration must be hash-pinned as **review-only**, not in automatic/release apply allowlist. It must not be applied or treated as complete user-facing paid commands.
