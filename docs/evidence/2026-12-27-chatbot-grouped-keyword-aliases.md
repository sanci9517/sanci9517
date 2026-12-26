# BR-05 — one reply for a group of literal keyword phrases

A creator can author a single managed chatbot rule with 2–8 distinct
whole-word phrases separated by a literal pipe. Unicode NFC/case is
canonical, accents are significant, phrases are 1–40 code points and at
most five contiguous words. No regular expression or arbitrary wildcard.
The ephemeral signed chat candidate set is computed once; any phrase
in the group may match, but exactly one rule in original saved order may
consume the message. Overlap with other enabled rules preserves the
existing first-match semantics. The no-code quickstart and secondary
builder warn/reject overlapping phrases rather than overwriting old drafts.
A grouped greetings preset includes several ordinary Hungarian/English
greetings but remains disabled and requires separate save/activation.

The managed active snapshot uses a V3 keyword extension only if an
alias group is present. V1 literal and V2 graph layouts remain byte-
compatible in releases without groups. Strict decode validates canonical
aliases and rejects ambiguity, altered arrays and mixed envelopes.
Existing tenant grant, 60s rule/viewer cooldown, exact receipt and
one-shot send fences are unchanged. Lower-priority welcome cannot fall
through a selected or blocked alias group. No new D1 schema, OAuth scope,
provider data fetch, separate provider or user account setting. Private
flow runner rejects this managed-only trigger. Unsupported portable
v1/v2/v3 import/export explicitly skips the group rather than losing aliases.

Focused canonical 3/3, actual signed Worker two-tenant 1/1, both native
browser authoring 2/2 and portable exclusion 1/1 PASS. Full coordinated
verification follows before source publishing.

Final coordinated source gate PASS: backend 827/827, actual bundled
Workerd/D1 17/17, Chromium 167/167 plus managed subset 5/5, WEB013 169/169,
TypeScript, migration safety gate, Wrangler dryrun, canonical 22 tests
and 396 exact trace mappings. The preceding welcome/UTC fence release
`bae24ad0b6182e4c5d91494271972c86456601ab` is production verified:
Cloudflare build 8c54d943-fe72-4e0c-8547-c01624641210 success,
deployment b4b943bd-df91-4750-ad6e-77b868f4d33e version
6ff48076-a438-4e1e-bf15-6251b400c53b at 100%, health and all six exact
assets, mutation readiness absent. Independent D1 SELECT ledger 83,
0083 absent/effect objects absent, no native/command/stream receipts,
draft 21 active draft 6 activation 10, auto consent null/queue 0;
883 reads/0 writes. Hosted four independent checks passed, Twitch and
Editor pending. The prior exact proof-only delta was preserved.
Changed asset SHA256:
flow bd8574c495b4d4d85c7aaebdc9884381e1c9a9429d9044192ff2a7cbfa449f55,
shared bce70b8914961a8be5a68e206a1a5616db8ae38e24812f30b000a5ab1478554c.

Parallel Editor lease coordination: the first exact grouped-keyword tree
was not pointed to the branch because independent Editor commit
`a2168bfb644fd9e4c3e9537dc63a739f15229bf2` advanced the main branch.
Its build c95e893b-b73f-4b45-8552-61f643863606 succeeded, version
c2e19b5f-322e-477f-b131-6dcd71fb647b at 100%. All seven changed parent
blobs were verified individually against GitHub and exact tree
383a027a3923f7e614d0d1401c868f8e4f49a99a reconstructed locally. Only the
grouped chatbot source delta was applied, and the shared traceability
manifest regenerated. No independent Editor source, master, or tests
were overwritten. Exact combined verification is underway.

Independent descendant source smoke: the new Editor release preserves
all six exact preceding chatbot/UI assets, public health OK, and the
D1 read-only state still has ledger 83, review-only 0083 absent, no
native/command/stream receipts, draft 21 active draft 6 activation 10,
automatic public counter consent null and queue empty; 883 reads/0
writes. This verifies safe parallel source preservation, not Editor
feature acceptance or live account configuration.

Hosted closure as of 23:17 UTC: exact successor `bae24ad0...`
Twitch Integration Check 52023013454 completed SUCCESS, including the
corrected UTC target tests. F0, canonical plan/audit and production smoke
also passed; Editor 52023013420 remained pending at that check. Thus the
two original temporal/default Twitch failures are corrected by a green
successor, not retroactively rewritten. Their own Editor Core runs passed.

Final coordinated source gate on the exact new Editor parent PASS:
backend 827/827; bundled Workerd/D1 17/17; native Chromium 167/167 plus
managed subset 5/5; WEB013 169/169; TypeScript, migration safety gate,
Wrangler dryrun, canonical 22 tests and 396 exact trace mappings. Exact
two changed asset hashes unchanged from pre-coordination. No Editor
source changes and no account configuration changes.
