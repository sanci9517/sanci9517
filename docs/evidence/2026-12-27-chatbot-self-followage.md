# BR-05 — Self-only Twitch followage

The creator may explicitly author a disabled, free reply command for the
requester's own follow duration. It requires a distinct per-command
`followAgeDisclosure: true`, no arguments, aliases, additional dynamic
variables, actions, named-counter operations, fees, timers, graph dependency
or public command listing. The minimum global and viewer cooldowns are
10 and 60 seconds. Primary and tenant editors use the same local-only panel;
the disclosure is not transferable by duplicate or portable import/export.
Preview is synthetic; it does not fetch or expose a real viewer relationship.

The official Twitch [Get Channel Followers](https://dev.twitch.tv/docs/api/reference/channels#get-channel-followers)
endpoint accepts the broadcaster ID and user ID with a user access token
carrying `moderator:read:followers`; an empty result may also represent lack
of permission. After an authentic, fresh signed EventSub message and
durable admission, the exact current broadcaster grant is validated, then
a single bounded GET requests *only* the signed chatter ID and exact
broadcaster ID. Neither command arguments nor another site's identifiers
are accepted. Missing local or provider scope, no positive exact row,
invalid timestamp, non-200, wrong row, stale or revoked grant all result in
no message. No non-follower inference is generated. The short-lived typed
proof is fenced against the actual registration, connection and receipt,
and rechecked before sending. Only relative days/hours/minutes are rendered
from the signed EventSub timestamp; no raw followed_at or viewer profile
is persisted. No new permission is requested, no provider data is read
during authoring, no migration or readiness flag is introduced.

Disposable unit and exact bundled Worker fixture exercise authorization,
scope mismatch, two tenant isolation, duplicate signed deliveries,
unrequested target rejection, empty/wrong positive rows, revoked local
grant, unavailable provider scope and no retained relationship details.
Actual Chromium shells exercise explicit confirmation, draft-local disabled
state, duplicate/public exclusion and isolation. None of these tests use
real credentials, cause a provider action, or modify any user's settings.

Pre-coordination corrected exact candidate verified: backend 831/831,
bundled Workerd/D1 18/18, Chromium 168/168 plus managed subset 5/5,
WEB013 169/169, TypeScript, migration safety, Wrangler dryrun, canonical
22 tests and 396 trace mappings PASS. The initial candidate exposed
three fake DOM compatibility regressions from label prepend; the
accessible label composition was corrected, targeted and complete
browser runs passed. The previous partial metric remains recorded.
The preceding #29 welcome admission release
`e5df61cabdcd2d74457f23dd73154973448b69fb` has 6/6 hosted CI and a verified
100% production rollout. No account state changed. The new independent
Editor Escape release advanced the branch before this candidate's
publication, so no ref update was attempted and exact reconciliation
and full verification are required.

Coordinated parent: independent Editor commit
`7aed1f939d898082c7ccae12fff663c2dc9f770c`, exactly one descendant of
the previous verified release. All six modified paths were reconstructed
from the actual remote commit and individually matched against their
GitHub blob SHA; parent tree `51c177d24f41a5c9a72a1f80d944759487c7ee97`.
The followage delta does not edit Editor source or tests.

Final coordinated verification on the exact independent Editor parent:
backend 831/831, bundled Workerd/D1 18/18, Chromium 168/168 plus managed
subset 5/5, WEB013 169/169, TypeScript, migration safety, Wrangler dryrun,
canonical 22 tests and 396 exact trace mappings all PASS. The Editor
parent itself rolled out successfully at 100%, health and all three
preceding chatbot assets unchanged. The earlier #28 Editor timeout
also passed its exact failed-job rerun; #28 and #29 now have all six
hosted CI workflows green. Production preflight SELECT remains ledger
83, review-only migration/effect objects absent, draft 21/active draft
6/activation 10, consent null, receipts/queue zero, 883 reads/0 writes.
Account settings remain paused.
