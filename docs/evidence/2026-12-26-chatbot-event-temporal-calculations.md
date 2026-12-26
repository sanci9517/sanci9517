# BR-03 — event-local countdown and elapsed time

Source-only development; no account configuration, migration, provider
permissions, or external service. Adds two bounded, deterministic template
variables: `time.until` and `time.since`. The time source is the authenticated
chat event, not Worker processing time. A command may have a fixed explicit UTC
date selected by its creator, or accept one explicit ISO timestamp with UTC
offset. Invalid civil dates, rollover, missing offsets, leap seconds, ambiguous
negative zero offsets, unexpected arguments, and missing authenticated event
times fail closed. Canonical targets use UTC seconds, 1970–2100. Countdown rounds
up and elapsed duration rounds down, with explicit expired/future text.

Both no-code shells have the variables and a UTC date-time picker. Changes are
local disabled drafts, not automatically saved or activated. Temporal commands
are free ordinary replies and do not support typed argument policy, other
variable families, actions, subcommands, non-always availability, graph or timer
dependencies. Fixed targets are excluded from portable bundles rather than
silently changed; explicit-argument commands import disabled. No additional
provider request, persistent counter or data migration is needed.

Initial exact parser/decision tests 3/3, both Chromium focused shells 5/5 and
1/1, portable-focused test and actual signed bundled Worker focused test pass.
Exact cumulative suite and deployment verification pending.

Predecessor verification: `2d6d367471fcc67760ff046a983e07c581688c04`
Cloudflare build 29aabb06-1e6b-4be2-a9ca-7f0933e419ac succeeded,
version 13cfb27c-de81-48a0-81b7-94aad7a994bc at 100%, health and all three
source assets exact. Mutation readiness flag absent, D1 SELECT ledger 83,
0083 absent, effect objects absent, no counter or provider events, unchanged
draft revision 21 and activation version 10, zero writes. Hosted canonical
plan, audit, F0, smoke and Twitch check passed. Preceding `29df6464`
canonical plan failure was corrected by that successor. Its Editor Core run
52018020199 also had shard 6 responsive layout assertion and shard 2 player
chat timeout, observed separately; no Editor source is changed by this
chatbot release and no claim of Editor acceptance is made.

Independent current D1 read-only release preflight: ledger 83, review-only
0083 absent and effect objects absent, native event/command/stream receipts 0,
draft revision 21, active draft revision 6, activation epoch 10, public
counter automatic consent null, derived queue empty; 883 rows read, 0 written.

Final predecessor hosted closure (22:44 UTC): all six runs for exact
`2d6d367471fcc67760ff046a983e07c581688c04` succeeded, including Editor Core
52018943160, Twitch 52018943098, canonical audit 52018943081, F0 52018943167,
production smoke 52018943092, and canonical plan 52018943128. This is the
verified successor closure, not a retroactive PASS for `29df6464`.

Final source cache consistency: the portable import module uses exactly the
same v10-temporal shared argument normalizer as both Admin shells; the
regression test pins all three. Final full suite backend 813/813, actual
bundled Workerd 14/14, Chromium 164/164, WEB013 169/169, typecheck,
migration safety gate, Wrangler dryrun, canonical plan 22/22 and all 396
trace mappings passed. Verification metric measures the final gate only,
not total development time. Exact asset SHA256:
primary dbeb2c0d8f7984e4cff3e0da26faa249af0fccce3ec8a93ae902bb5edf416dbf,
secondary 1fcc1f4026d775824910f39631bfa26755e2d1ec5b678096f993bcc1047827fa,
arguments a09cdc63fb90638c1c08fd113856383c52f33ab9be07cafe1a52e2fa2ef69abb,
portable 9d1ff67a72a8d6933569b16c41a767e1d67a16cb373ae3db0d9d4967bcc5b76f.
The separate managed browser subset also passed 5/5, final session exit 0.

Parallel Editor coordination: the first exact release tree was not pointed to
the branch because the expected-head check found the independent
`4f00d1bdcf2a462a48581d10260f0f5d034f6605` Editor resize-handle release.
Its Cloudflare build 55c67e63-dec0-4b37-a474-50eac106c302 was successful,
Worker version 7f622cda-ca75-41c0-aadb-5452e0b0a12a at 100%. All ten changed
parent blobs were checked against GitHub and the verified parent tree
5c2380f59c7c4f10abf62b9877b9de49bb5298f2 was reconstructed locally.
Only the chatbot source delta was applied, and the shared traceability
manifest regenerated. No Editor code, tests, acceptance metadata, or
canonical plan modifications were reverted or altered. Exact coordinated
verification is running before any branch update.

Final coordinated verification on the exact combined Editor parent:
backend 813/813, bundled Workerd/D1 14/14, Chromium 164/164 and managed
subset 5/5, WEB013 169/169, TypeScript, migration safety gate, Wrangler
dryrun, canonical 22 tests and 396 exact trace mappings all PASS. The
previous exact chatbot asset hashes are unchanged; the fresh coordinated
metric measures the combined verification gate.
