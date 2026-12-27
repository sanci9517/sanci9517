# INT-011 — Twitch subscription free-trial metadata
Twitch [changelog](https://dev.twitch.tv/docs/change-log/) 2026-12-11
adds `is_free_trial` to Get Broadcaster Subscriptions and Check User
Subscription. The private site-administrator directory and exact own
subscription read now project optional strict boolean `isFreeTrial`. Legacy
absent value remains unknown, malformed present value fails closed. False
means not a trial, not personal payment (gift, Prime and other conditions
stay distinct). No additional identity, entitlement, payment or gifter
information is returned. Both primary and secondary tenant admin shells
show the same distinct trial status under existing exact grant and target
read boundaries. Public aggregate followers/subscriber counts, loyalty,
automation and permission settings are unchanged. No real account data
modified, no new grant, payment or schema.
Focused owner/tenant audience and discovery source tests 69/69.
Production and full exact-source tests remain pending.

Previous #41 signed Shoutout observation source release:
8401b945fa0a37d30dc14a95e04bf19fd3241186, CF build
6557fa34-a7ef-4ed0-a262-5210710acf80, deployment
71b47813-32dd-4ec2-be53-f6ec4306d4ee, v9bddd1b5-3901-470c-8a87-549733a33699
100% rollout. Health and three changed public JS assets match exact source.
Production read-only metadata unchanged: 1978 rows read, zero writes,
0084/0085 not installed; no provider setup, consent or effects.

Final exact-source local regression: backend 843/843, expanded Helix
288/288, additional schedule/OAuth/ownership/audience/transport/readiness
and admin contracts 143/143 (54 + 18 + 58 + 13), bundled isolated
Workerd/D1 suites 43/43 (1 + 26 + 7 + 5 + 3 + 1), Chromium 178/178
plus 5/5 managed-admin subset, WEB013 170/170, typecheck,
review-only migration gate, safe Wrangler source dryrun, plan 22/22 and
396 mappings. All final checks passed with zero failures/skips. Actual
mobile own subscription test distinguished true/false/absent through
one GET per deliberate lookup, inert channel names, and no inferred
payment. Real tenant fixture returned opposite trial flags for two
independent creators; malformed present flags fail closed, and no
provider identity or settings are added. Scope/catalog and public counters
unchanged. Previous #41 exact final evidence/metric reconciled.
