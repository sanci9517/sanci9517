# INT-011: signed managed virtual-point command runtime (gated, offline verified)

Exact base `d361befb` (v2/foundation). Code and local SQLite/mocked Twitch only; no live provider call, production D1 operation or schema/flag activation.

## Executable dependency-ready slice

The byte-immutable review-only candidates remain unchanged:
- 0071 SHA-256 `21ab289ac9c4871ab25f8f3cc0b5536e7365b597254af9c838e6e0302cbecfb5`.
- 0072 SHA-256 `bcc17a77a608df208fbdb093aff351d406dbcf4c52fa0220a653a1ef0f1e84cf`.
- No 0073 needed.

`TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY=enabled` is a separately explicit future runtime gate, additionally requiring existing managed loyalty and command readiness, membership enforcement, `TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY=enabled`, full required candidate object/guard presence, exact existing tenant runtime/host bindings and independently authorized admin activation. All remain off/unapplied in production. Site-specific enabled native command with nonzero cost and enabled loyalty is an explicit opt-in via draft publication; immutable snapshot extension `managedCostCommandsV1:{enabled:true}` exists iff at least one enabled paid command. Missing/false/malformed marker or cost without enabled loyalty rejects the snapshot. No new draft structure or private mode change. Ordinary free commands still work. Only existing allowlisted plain chat/reply templates and variables are allowed; paid command containing `points.balance` is rejected (separate spendable self-balance command instead). Original exact operator/channel epoch only, not recovered epoch: 0071 restriction is preserved both admission and final store.

Admission reuses the already verified per-registration HMAC EventSub notification, exact site/channel/source/role and immutable activation, bounded one-shot dedup/cooldown receipt, and no provider I/O before ACK. Preliminary structural validation is not authorization for spend. After durable reservation, check signed caller's actual spendable balance; private content and account IDs cannot be supplied by command arguments. Recheck live context, grants, subscription, flags, exact revision and original epoch. The existing final receipt reserved-to-sending SQL atomically acquires the hold via 0071; insufficient/raced canonical available balance aborts the claim. Require the exact held row and re-fence receipt/current activation/grants/stream/domain immediately after that atomic claim, before the single Twitch chat POST. A missing trigger never authorizes paid POST. A revocation after hold claim but before proof cancels and releases it. Definitive provider sent settles exact canonical virtual-point debit once through 0071/0072; definitive no-send releases without refund; uncertain transport/provider/crash retains durable hold/review and never retries. No new raw content, private bot row, secret or provider payload persistence.

Signed viewer self-balance reads (including builtin balance and keyword graph) and their exact final SQL fences now use canonical balance minus active/review-required holds whenever that table actually exists, even after paid-stage flag is disabled; schema lookup failure fails closed. When table is absent, original canonical read remains compatible. Managed manual reward admission is separately integrated by root to use same held-aware affordability, with existing canonical ledger guard as defense in depth.

## Local verification and limitations

Combined real SQLite signed tests `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-loyalty.test.mjs tests/twitch-managed-bot-command-runtime.test.mjs tests/twitch-managed-bot-command-activation.test.mjs tests/twitch-managed-bot-keyword-flow.test.mjs`: **106/106 PASS**. New cases cover:
- two independently populated tenants with shared ingress and colliding viewer/message/delivery/command identifiers, cross-site wrong HMAC, exact hold present and no debit before mock POST; one sent, one definite dropped; only sent settles, closure/replay never sends twice;
- uncertain mock transport, held balance when stage flag off, explicit same-site review release; no duplicate debit/refund or automatic replay;
- poor viewer blocked before any provider I/O, canonical balance reduced at exact final update, stage removal and tenant revocation before send;
- actual admin activation with exact marker requires both stage flags and installed schemas, draft paid balance variable rejected;
- manual reward cost 25 blocked at canonical 50 minus held 30, cost 20 succeeds without consuming hold;
- incomplete 0072 schema refuses admission; revocation injected immediately after atomic hold before final held proof causes release/no POST;
- additional signed dry-run moderation regular-exemption test (root-owned policy): a tenant-defined regular is exempt only from rule declaring exemption; forged Twitch 'regular' badge does not confer that role; saved draft edit alone does not affect published active policy.

Actual paid claim UPDATE and subsequent held-proof SELECT captured from real local signed two-tenant fixture, replayed under SQLite expression-depth and bind ceilings 100: claim **44 binds / 2901 EXPLAIN opcodes**, one receipt changed; proof **50 binds / 569 opcodes**, one exact row. Both rolled back. This is local SQLite proof of the captured simple paid template, not live D1 acceptance or claim for every combined dynamic template. Typecheck passed during focused work.

## Explicitly still blocked

Both migrations remain review-only and production flags absent. Exact live preflight, migration approval/postconditions, provider-consent/live account acceptance, terminal hold/audit retention policy, recovered provider generation support, and complete client/admin projection acceptance across the broader multi-tenant workspace are not provided by offline evidence. No paid command, provider send or production D1 mutation was activated. No full INT-011 certification.
