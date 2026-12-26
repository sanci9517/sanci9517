# BR-05 — welcome admission preserves command receipt budget

An opt-in welcome observes normal chat rather than only intentional command
occurrences. A busy room must not exhaust the existing shared durable receipt
limit solely because most welcome candidates are within the viewer/global
cooldown or quota. The same exact atomic reservation now omits *denied*
welcome rows; explicit commands, keyword rules and other denied command
occurrences retain their existing durable ignored decision. The allowed
CTE is materialized and checks existing indexed viewer/global cooldowns
before aggregate budgets. There is no separate eligibility authority, no
new table or migration, no additional provider read or account change.

A welcome that was reserved, sent, cancelled or uncertain still consumes
its stable durable receipt and existing cooldown; the exact atomic
deduplication and one-shot final grant/activation/send fences are unchanged.
A denied candidate had no effect and no receipt to replay. If an authentic
redelivery remains within the existing freshness window and becomes
eligible, the existing atomic reservation is still required; an already
reserved or uncertain occurrence never replays.

Direct disposable SQLite regression verifies 400 cooldown-denied ordinary
welcome candidates consume zero additional receipt rows while a later
explicit command is admitted and an ordinary denied explicit command has
its original ignored receipt. The actual signed bundled Worker focused
test additionally exercises two creators, stable uncertain send, a burst
of normal chat without added receipts, and successful ordinary command
after the burst. No actual provider call or production data mutation.

Pre-coordination exact source gate: backend 828/828; bundled Workerd/D1
17/17; Chromium 167/167 plus managed subset 5/5; WEB013 169/169;
TypeScript, migration safety gate, Wrangler dryrun, canonical 22 tests
and 396 exact trace mappings all PASS. The candidate remains local pending
the preceding grouped-keyword release and independently advanced Editor.
No source readiness or actual account setting was changed here.

Final combined verification on exact preceding grouped-keyword code with
the independently published Editor axes release preserved: backend
828/828; bundled Workerd/D1 17/17; Chromium 167/167 plus managed subset
5/5; WEB013 169/169; TypeScript, migration safety gate, Wrangler dryrun,
canonical 22 tests and 396 exact trace mappings all PASS. The preceding
exact grouped release `caca5b9b712dc5d603c1596ce6c06c9d1e1b5a33` was
production verified: Cloudflare build ade59027-d951-4617-9ec9-005383eab669
success, deployment 8d15b618-842d-4db3-808d-0a185de71046, Worker
596d4c1a-17e8-418e-859c-43718704610e at 100%; health, both new flow
assets and preceding UTC target asset exact, mutation readiness absent.
D1 read-only ledger 83, review-only 0083/effect objects absent,
draft revision 21 active draft 6 activation 10, native/command/stream
receipts 0, automatic public counter consent null and queue 0,
883 rows read and 0 written. This stage changes runtime source and tests
only, no public asset changes or account settings.
