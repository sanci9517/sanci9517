# INT-011 — Personal Twitch account block/unblock parity

Both creator admin shells now expose a specific, no-code personal Twitch
block-list management panel, distinct from channel moderation. A creator
enters an exact Twitch login, manually checks the current relationship and
separately confirms the intended block or unblock. The previous primary
raw-ID buttons are replaced by this exact panel; the independently audited
legacy first-site API remains for compatibility and is not expanded to
secondary tenants.

Official [Twitch Users API reference](https://dev.twitch.tv/docs/api/reference/users)
and [documentation changelog](https://dev.twitch.tv/docs/change-log/) identify
the target-specific `user_id` filter on Get User Block List (in addition
to `broadcaster_id`). It can verify a single current relationship with
an empty pagination object rather than scanning the full account block
list. The user token must hold `user:manage:blocked_users` for Block and
Unblock; this feature never requests consent automatically. No reason or
harassment-context claim is fabricated.

Server route admits only exact own-account stage and scope, current session,
site/host, expected broadcaster and connection, exact public target login
and ID, explicit confirmed action, and a fresh targeted precondition.
Missing, self, changed, foreign or mismatched targets and invalid/partial
provider projections fail closed. The final single PUT/DELETE is audited
before dispatch and followed by a targeted readback. A changed grant or
uncertain result cannot be replayed automatically; a fresh independent
preview is necessary. No whole-list scan, bulk action, raw token, raw provider
response or target relationship is persisted by the application. No new
schema, readiness flag, real provider setup, real blocking or other account
settings changes were performed.

Local disposable SQLite actual route fixture and both real Chromium shells
exercise two different creators with the same logical target, exact block
and unblock, stages, revoked session/grant, mismatched data, stale snapshots,
explicit confirmation and inert UI. All provider responses are mocked.

The actual bundled Worker test uses fresh disposable Workerd D1 with
two site actors, verified host and separate current account credentials.
It exercises exact preview and readback, both one-shot mutations, a
copied session, a mismatched connection, stale repeat and role revocation
between provider hops. No actual provider calls or production writes.

Exact source test gates: backend 832/832, expanded Helix and tenant routes
282/282, additional OAuth/ownership/chat transport/integration contracts
52/52, actual bundled Workerd/D1 19/19, Chromium 170/170 plus managed
subset 5/5, WEB013 169/169, TypeScript, migration safety, Wrangler dryrun,
canonical 22 tests and 396 trace mappings PASS. Prior #31 exact runtime
rolled out 100%; health and five public JS assets verified, production
D1 SELECT unchanged and no account changes. #30 all six hosted CI PASS.
Independent parallel Editor documentation-only closure
`6458b2ac87b38f8535798097e5cb2d5d0f5b2828` advanced the main branch
during tests; all four remote modified/added paths were individually
verified exact. Candidate runtime source and tests match the tested
bytes (only four documentation/metric paths differ). Exact merged
canonical plan/trace checks also pass. No source effect or new account
permission was activated.
