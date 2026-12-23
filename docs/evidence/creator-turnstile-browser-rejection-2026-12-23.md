# Creator login: Turnstile rejection diagnosis — 2026-12-23

## Findings

- `GET /admin` on `sanci9517-streamer-brand.sandor-bogadi95.workers.dev` returns an application redirect to `/admin/login`; it is not intercepted by Cloudflare Access. The account-scoped Access API reports `access.api.error.not_enabled`.
- The destination is the platform's own Creator login page. Its Turnstile widget is configured for the exact `workers.dev` hostname, in managed mode. The server requires a successful Siteverify result with that request hostname and action `creator`.
- Read-only production D1 account counts: 2 users, 1 active Creator site, 2 active memberships. `CREATOR_SIGNUP_LIMIT` is 2. No identity data, password, Turnstile secret, membership, or database row was changed. If Aszi has no existing Creator account, registration capacity is full; sign-in with an existing account remains available from another browser.

## Change

The login flow previously displayed the same generic message for invalid credentials and a rejected Turnstile response. The backend now returns a distinct `TURNSTILE_REJECTED` response, and the page explains how to retry if the widget is blocked or fails. A missing widget token also gets a specific message. This does not bypass Turnstile, change account authorization, or alter the signup limit.

## Local checks

- `tests/browser/creator-workspace.test.mjs`: **1/1 PASS**, including invalid, wrong-host and wrong-action Turnstile rejection, and the separate login message.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS; no migrations or D1 changes.
- `python3 scripts/build-feature-traceability.py --check`: **396/396 PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**.
- Read-only D1 schema preflight: **676 rows read, 0 written, 0 changes, `changed_db=false`**.
- `npx wrangler deploy --dry-run`: PASS.

## Release and remaining handoff

Before this auth-message fix is pushed, the current production Worker is version `0c75effd-809f-4d76-8dcc-4ed9c67cd9ec` at 100%; `/api/health` returned HTTP 200 and the deployed stylesheet hash matched the source. Commit `a6b3fced26c0f09ddd0a4cfd157592b9a11a4b3f` passed all six relevant GitHub workflows, including Editor Core, Twitch Integration, F0, canonical plan, active-point audit, and production source smoke. The auth-message code still needs its own commit, CI and automatic production rollout.

After that rollout, Aszi should use the existing Creator username or email and password at the same `/admin` URL in his browser. If the widget is rejected, the new message identifies the Turnstile issue. If it says the credentials failed, Turnstile passed and the account identifier/password needs checking. If Aszi needs a new Creator identity, the current signup limit is full and requires an owner decision about registration capacity. Do not send passwords in chat.

This evidence is not a D-06 acceptance record. Visual Editor acceptance remains **OPEN / NOT CERTIFIED** pending the project-required owner manual checks.
