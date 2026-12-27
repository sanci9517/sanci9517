# BR-10 separately consented public free quiz – source WIP #66
0104 review-only append-only latest site grant; question and explicitly
closed results have separate consent states, exact session/version and
current channel generation, own admin context, CAS, and expiry (question
deadline; closed result max one hour). Revoke latest never falls back to
older grant. Exact schema profile/final raw SQL, actor/host/session role
fences, custom verified host or registered canonical creator hosted slug.
Public GET only, no cookies/provider calls or personal IDs, question
shows options and total only; correct answer/distribution only separately
consented closed result. Generic unavailable by default, safe responsive
standalone public card and bounded same-origin refresh, expiry/revocation
clears content, no settings or Editor file changes. Both admin shells
explicit preview/confirm, independent revoke. Core SQLite route tests 8/8
PASS; actual Worker/browser fixtures pending. No production migration/flag.

Joint exact runtime source 1c1889b954d8c11f4e467db00f84ee8f2153f2d5,
all six quiz slices: 905 backend + 288 Helix + 79 additional + 170 WEB013
+ 62 isolated bundled Worker + 214 focused Chromium + 5 portable Chromium
= 1,723/1,723 PASS; TypeScript, migration safety, Wrangler dryrun,
canonical 22 tests and 396 source mappings PASS. Source-only deployment
separate from review-only schemas 0101–0105, readiness, actual Creator
consent and provider/account acceptance; all remain OPEN.
