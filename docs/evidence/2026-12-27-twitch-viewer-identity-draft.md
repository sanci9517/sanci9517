# BR-09 viewer authentication – source-only #57 candidate (runtime acceptance open)

Separate viewer identity-only Twitch OAuth application and independent creator
grant. No live settings, consent, provider registration or new expenses.
Official provider contracts:
https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/
https://dev.twitch.tv/docs/authentication/getting-tokens-oidc/
https://dev.twitch.tv/docs/authentication/validate-tokens/
Access-token validation supplies exact client, user and scoped identity;
no login/email, ID token not used, refresh token discarded. State+nonce+PKCE,
single-use browser-bound claim before provider exchange; fixed endpoint,
bounded response, no redirect, fail closed. Dedicated viewer app ID distinct
from creator app, explicit registered exact HTTPS redirect allowlist, separate
session encryption key; all five actual production bindings absent.

0097 additive exact review-only schema: append-only independent creator grant,
attempts and short sessions, no admin cookie or provider grants. Current own
admin actor/session authorization, confirmed CAS, active exact managed bot
release, registration connection/version and visible reward catalogue needed.
Revocation and activation drift invalidate previous sessions, regardless of
cookie. Grant version tied to browser attempt, callback, session, encrypted
token and D1 guard. Public own verified custom host and registered hosted slug
routes; callback site recovered only from same origin/state and initiating
secure HttpOnly browser proof, never query site/slug; separate __Host- cookies,
SameSite=Lax, same-origin explicit form POST/Origin check, fixed local return.
No token or viewer ID in public catalogue, HTML, status API or logs (OAuth
protocol URL carries state/code only). Optional login section, boolean status,
explicit logout only. No account/admin grant and no embedded remote page.

15 minute maximum session, exact current provider validation before every
protected identity read, final exact session read and grant/host recheck.
Bounded attempts (per-site30/global200 per5m, site200/global1000 per day),
retained 10000 attempts, 10 validation slots/session minimum 10s; no provider
retry. Expired-only bounded cleanup under absent flag, never deletes current
sessions; local logout exact session only, no provider grant revocation.
Revoked/denied/expired state fails closed; denied callback consumes only exact
same browser state. No production settings, data, D1/schema or provider calls.

Focused 29 unit/migration tests passed before latest tiny denied-callback
change, rerun final. Actual isolated Workerd and Chromium tests pending,
canonical source plan and trace updated. Actual OAuth app, registered redirect
and explicit creator/provider/account acceptance remain OPEN. Viewer-specific
history/balance and redemption still OPEN; need separate private signed
session proof and atomic same ledger, exact reward grant, idempotency, CSRF,
points/stock/eligibility and status confirmation. No Editor involvement.

Focused exact runtime source: 29 unit/migration tests PASS, one actual
isolated bundled Worker/D1 test PASS. Two Creators exact admin grant with
peer denial, mandatory visible reward grant, start cross-origin denial,
wrong browser/host and replay denied before provider exchange; real Worker
routes on verified custom host and hosted slug; callback stores only
encrypted token, separate session cookie, no admin access, peer session
denial, exact revoke and local logout, no ledger/chat effects. Provider
requests were fixture-only, no live identity. Initial local Miniflare
resolution failed from long dependency symlink chain; direct dependency
symlink corrected, no source modification. Chromium primary/tenant and
existing visitor suites 14 passed; dedicated admin panel initially failed
fixture charset (Hungarian label decoded incorrectly). Explicit UTF-8
fixture corrected; dedicated focus now PASS, manual consent/preview,
cancel/confirm/revoke, peer read-only and no provider calls. All full exact
validation and actual rollout remain pending.

Exact source 6412e82cd2fb444ed4e941e7da1d77c1eb7654e1 (tree
2b2d5cef88b9c806f9f80d85aecf92478e5780a1) full local validation PASS:
canonical plan22/trace396, TypeScript, migration safety, Wrangler dry-run;
backend880, Helix288, extra38, WEB013 170, Chromium201+5,
actual isolated bundled Workerd55 (1+35+7+5+6+1); all 1637 tests passed,
zero failures/skips/cancellations. Production preflight SELECT ledger83,
0083–0097 absent; candidate objects and viewer tables zero,
draft21/active draft6/activation10, automatic null/queue0,
9034 reads/0 writes. No source effect flag or credentials enabled.

Previous #56 remote f466f5ebae2d7f506da25960a655a2e8a084cf6b, tree
feae26fef8f443d54e26b53ab150c44c529f2aa4; CF build
b4710fcb-8f6e-4319-b3e4-64dfbb70e109 success, deployment
f0ae635c-c662-427e-b2e2-6b28261204c9 version
87f0e44c-6a78-4229-ac47-9ca52f4e0b6d 100%. Health,
three exact JavaScript hashes, generic public 404, 66 bindings (no blocked
readiness), D1 SELECT pre/post 8446 reads/0 writes unchanged.
All six exact hosted CI passed (Twitch 52059686507, Editor 52059686471).
