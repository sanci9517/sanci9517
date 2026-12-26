# BR-04 — explicit, command-scoped read-only named integer counter
The admin integer history is already deployed through owner-approved 0082.
This adds a separately gated managed-only chat reply with explicit
`counterBinding: {counterId, discloseToChat: true}` and `{{counter.value}}`.
Only an ordinary free, always-available reply with static text and this
variable is supported; no unrelated variable, action, point charge, public
catalogue opt-in, typed arguments, subcommand, timer or graph dependency.
A private legacy bot cannot resolve the value. Portable packages reject these
bindings (no tenant ID or consent exported); duplicate requires new binding.

Both admin shells expose the dedicated selector, explicitly loaded only
after click, projecting active names without showing current values in the
binding preview. Separate checkbox permits display in Twitch chat, local
disabled draft only; save and explicit active release remain separate.
Changing/clearing a binding disables its draft and removes catalogue opt-in.
The simulator uses clearly synthetic sample 7, never a real production value.

The managed admission uses a structural placeholder only before durable
quota/cooldown receipt. Actual read is one indexed exact site/counter latest
row after admission; current archived/missing/out-of-bounds returns unavailable,
zero remains distinct, no provider read specifically for the counter. Exact
immutable evidence and nonarchived latest revision/value SQL fence are checked
atomically with the final managed send claim and current registration grant.
Concurrent set with identical value, archive or restore invalidates old
evidence; no retry or mutation of a counter. The separate flag needs
independent schema/admin/tenant/managed readiness. Read-only preflight:
exact 0082 once, counters/quota zero, draft/legacy active/managed active
counter bindings all zero (45 reads, zero writes). No actual counter or
chat disclosure created during this work.

Focused actual SQLite compiler/tenant/revision proof 3/3 PASS prior to
stage proof, focused signed bundled Workerd/D1 two-tenant colliding counter
ID and message ID proof 1/1 PASS, mocked exact 0/-3 replies, identical-value
revision change mid-provider preflight cancels, archived cancels; no new
provider aggregate/stream/schedule read, no paid hold, no production effects.
Primary actual browser and previous counter administration tests 5/5 PASS;
secondary real browser two-tenant scope/explicit checkbox and disabled draft
binding 1/1 PASS (before final UI removal resilience update). Portable and timer
exclusion focused PASS. Final exact whole regression and rollout pending.

Final exact source acceptance: full chatbot backend801/801; actual signed
bundled Workerd12/12; exact Chromium161/161 plus managed subset5/5;
WEB013169/169; TypeScript, migration gate, Wrangler dryrun, canonical
plan22 and 396 source mappings PASS. Fresh read-only D1 preflight
ledger83/0082 exact once, counters/quota/draft/legacy/managed bindings0,
native events/command/stream receipts0, draft21/41 active6 activation10,
130 reads/zero writes. Actual admin configuration paused at owner's request;
source readiness is deployable independently. No production counter creation,
chat disclosure, actual command modification or new site opt-in.

Exact source hashes: primary 2032f15edd585ee7baedeb17bbbba07c5a9c0e79458574f254eaeebe79d5dc1c,
secondary 21e8ca40e004fc838bf50b7add3aa957b5af537b81cfe92c52d03e7d91e69ac0,
named UI 7d53b4e3f9ccee7f11ac1014c90bcff25f806ea00037bfe2474bba7ce0cbed9b,
public catalogue 2c548fc2aa7511b25253273be8feb646b8855d2718c21a246a0489a673acb9bd.

## Production source acceptance
Exact source 1ef13fcac5782bd9376a87a0579568be2c60034b, tree f8a9770d1e33c9b831afd9e68c484484bc9c3090; Cloudflare build 31aa2060-b8ea-45d3-ad07-806e495b06fc succeeded 22:19:21 UTC, deployment d5dbe2c7-7472-4da6-8963-ede00aaac891, version f335fd80-0a0f-4843-9aab-db5f25ccfdea at 100%. Exact named read and named admin readiness plus scoped/membership flags enabled; secondary tenant admin gate unchanged. Health and all four source asset hashes match. Independent D1 SELECT postflight identical to preflight, 130 reads and zero writes. Owner requested pause of all account configuration, intentionally no production login, draft edit, counter creation or disclosure activation. Functional production effect acceptance remains open and no effect is implied.
