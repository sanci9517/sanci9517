# BR-08 — separately opted-in public point-drop aggregate

Source only; additive hash-pinned review-only 0092 and independent
TWITCH_MANAGED_BOT_POINT_DROP_PUBLIC_READY absent in production. Existing
OBS consent never implies public consent and public revocation does not
change OBS, session or virtual points. The existing creator admin no-code
session panel offers independent exact preview/confirmation, a manually
opened visitor link only after current public consent, and one-way revoke.
Exact same tenant, host, authenticated actor/session, session revision and
current managed activation, unchanged immutable launch; no data write other
than the explicitly consented per-session grant in a future accepted runtime.

Two source-ready visitor paths: verified custom host `/community/point-drop`
and `/api/public/point-drop/v1`; registered canonical hosted creator slug
`/creator/<slug>/point-drop` and `/creator/<slug>/published-point-drop`.
The hosted path checks persisted registered slug and active site, the custom
host verified domain, no query override/cookie tenant selection. Exact only
GET, current active window, independent durable consent and current managed
activation/registration, absence fails closed generic 404, no provider call,
no write or public caching. Projection only safe command, points per person,
claimed/max, audience and remaining milliseconds. No title, IDs, personal
data or raw or provider data. No automatic navigation change, no actual
publication or Editor modification. The accessible standalone card uses
bounded same-origin read-only refresh (15s), local monotonic countdown, no
cookies, no arbitrary URLs, clears on expiry, withdrawn consent, malformed
payload or network error, no retry when unavailable.

Focused 24 unit/migration tests, 2 Chromium tests (mobile admin separate
consent and visitor custom/hosted card), and isolated real bundled signed two
tenant Worker/D1 test PASS; colliding session IDs, independent OBS/public
permissions, same-domain/canonical-host routing and immutable session
aggregation, hidden scheduled/stop and no provider public read. Full exact
release checks still pending. Managed moderator/chat start/stop/status and
live schema/flag/account acceptance remain OPEN. This source-ready standalone
visitor route does not certify an Editor component or activate any website.

Previous #50 commit 210ad04fb50174c0697472b44e915a6efa28e833,
tree 0aee2541e76844ae156dbe4aea124eed617b29fc; Cloudflare build
84cace66-8a7c-4c4b-aba0-3f1b44c40aea success, deployment
81737b30-8da9-4f78-82c7-0dd5341c51e4 version
dc906d9b-6910-4d58-9c5a-bd20685e9004 100%. Health and exact two JS hashes
2ac1aa79366bae65098b1bf970981e7f6dad69838467d1c7cdf35484d1961a8e
and 9835190149ed7d5f82369a519e5b067127ab7851ce6aa44709fbb7d6eb36d043
matched; 66 actual bindings, no blocked readiness. D1 pre/post unchanged
5506 reads / 0 writes, 0091 and candidate objects absent, no settings changed.

Exact source validation at local 7aecb1bfcf9a81fb49dae72d396f0f89871ab490:
865 backend, 288 Helix, 38 transport/readiness, 170 WEB013, 193 + 5 Chromium,
50 serial actual Worker/D1 across six groups, TypeScript, 22 canonical plan
tests and 396 traceability mappings PASS. Local locked Wrangler dry-run
PASS; candidate readiness flags absent. Real two-Creator fixture includes
domain revocation and hosted registration withdrawal tests. Production
pre-release D1 metadata SELECT 6094 reads / 0 writes: ledger83, 0089–0092
and candidate objects absent, draft21 / active draft6 / activation10, automatic
followers null / queue0 unchanged. No public page or account setting changed.
