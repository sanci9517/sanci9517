# BR-09 self reward status – source candidate #56

Separate review-only 0096 additive index; independent
TWITCH_MANAGED_BOT_REWARD_STATUS_READY absent. Existing managed loyalty and
viewer reward release required. Explicit no-code draft-only disclosure
in both workspaces, fixed template and voluntary no-argument invocation
by a signed own-channel viewer. No alias, public list, portable
copy/import, timer, flow, paid cost, action or private-path fallback.
No passive point award, provider data lookup, other viewer, title,
reason, ID, or arbitrary target. Chat disclosure is explicit that the
reply is publicly visible. Bounded exact site/platform/user index, last
20 rows only, aggregate four statuses, empty result allowed. Issued
in-memory proof binds current user, message, command, registration,
activation, freshness; final atomic receipt claim compares exact ordered
D1 snapshot and existing exact activation/grant fence. No provider
effects except the future explicitly opted-in signed managed reply.

Unit/migration focused tests passed. Actual isolated Worker and Chromium
tests now passed as detailed below; no actual setting, migrations, consent, public viewer
login or real provider action. Viewer-specific web redeem/history open.

Focused after corrections: 27 unit/migration tests, 12 Chromium (primary
and two-tenant workspace), one actual bundled Worker/D1 test PASS.
Actual Worker: activation denied before 0096; exact index check (equality
rather than Workerd's limited LIKE pattern), own reserved count vs. other
site and other viewer empty, no arbitrary target/shared event, changed
status during final registration preflight cancels send, no name/reason
leak or passive points. Browser verifies local no-code consent, exact
disabled draft, no peer or server change, no list or silent duplicate,
explicit removal; preflight UI state corrected to preserve disabled
controls during re-render. No live account or external calls.

Exact source e3c6e7e19ac8ad84818b90516225663dd768e0f1 (tree
baefc3ca4f67aaedb739af2e2a9999605f1a89ec): full local PASS:
canonical plan22/trace396, TypeScript, migration safety, Wrangler dry-run;
backend876, Helix288, extra38, WEB013 170, Chromium199+5, actual isolated
bundled Workerd54 (1+34+7+5+6+1); all 1630 tests passed, zero fails,
skips or cancellations. Production preflight SELECT: ledger83, candidates
0083–0096 and related objects absent, draft21/active draft6/activation10,
automatic null/queue0, 8446 reads/0 writes. No source effect flag enabled.

Previous #55 commit fe36bbbc9804aaa89302de47fb5d69a3a3a094a1, tree
50f3858c528097f92b5be2f9c2aa14d8d0478512, CF build
a3e0e485-072f-4749-a098-d27678f339c6 success, deployment
4e84cac1-b3a2-4786-95a1-341630cb48e6 version
ede31a10-f8a9-4eda-b098-d27bd2438c0d 100%. Health and exact two JS hashes,
generic public shop 404 and 66 bindings (no blocked readiness), D1
pre/post 7858 reads/0 writes unchanged. All six exact GitHub workflows
successful (Twitch 52058330906, Editor 52058330832); #54 retry also passed.
