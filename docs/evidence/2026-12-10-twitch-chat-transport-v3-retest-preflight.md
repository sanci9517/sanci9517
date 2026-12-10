# INT-011 — Twitch chat transport V3: independent retest and production preflight

Status: TARGETED RETEST PASS / RELEASE BLOCKED / PRODUCTION NOT DEPLOYED.

Reviewed production source head: 22ce58c12b2ed80547fad7c54b8cae20fff11cf6. Runtime candidate: [96b07c1360ef0b165e9b09a98f26eddffaaf785d](https://github.com/sanci9517/sanci9517/commit/96b07c1360ef0b165e9b09a98f26eddffaaf785d). Its parent was 69fcea038972453c3146b4f69e2275ae380c40bd; subsequent head change was documentation only.

## Fresh independent checks
GitHub connector source was copied into an isolated local test directory. git hash-object verified all five files against fetched Git blobs:
- src/core/twitch-chat-message.ts: 78b476cfacba5cfd86e980fb2b11748ade7287d7
- src/core/twitch-chatbot-sender.ts: f3ddf104b6acf94c92bfe46d810b5e7a7a79ff18
- tests/twitch-chat-transport-hardening.test.mjs: 1c3505ca328aa662bfcdc585171a1c1c70767e66
- tests/twitch-chat-message.test.js: 4467f6fb5faae64f24cb7d95ff99f3b256696bab
- tests/ts-extension-loader.mjs: ef7a2baeec5fc7eb58fe0d53a96e6d2a0cb6df5b

Node v22.16.0 initially required explicit --experimental-strip-types; the repository workflow uses Node 24. Corrected isolated command: node --experimental-strip-types --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-chat-message.test.js tests/twitch-chat-transport-hardening.test.mjs. Fresh result: 18/18 PASS (5 existing plus 13 hardening tests), zero failures/skips. Strict standalone TypeScript 5.8.3: tsc --strict --noEmit --target es2022 --module esnext --moduleResolution bundler src/core/*.ts, exit 0. No external Twitch requests.

## Production read-only preflight
- D1 ledger query SELECT name FROM d1_migrations ORDER BY name: 74 rows, 0 rows written, changes=0, changed_db=false. Last ledger record 0075_admin_ui_preferences.sql. Candidate has no schema changes; 0074 was not in the last five returned rows and this candidate does not require it.
- Workers build-minute API: has_reached_build_minutes_limit=false. Account subscription API: HTTP 403, cost eligibility not independently confirmed. No new resource, paid upgrade or build started.
- Current Worker deployment: db10fadd-9b8d-48d3-be28-0ca9cfe4eaaf, version 4f09bba5-72fa-4525-a408-e20ebf377778, 100% traffic. No change made.
- Production Git trigger is configured to run npm run typecheck and npm run deploy:safe on v2/foundation; the latter runs the migration safety gate then wrangler deploy. It does not itself run the full integration suite before deployment. No trigger change made.
- Latest observed hosted Twitch Integration Check 48647234723 on a7f2817c72c385325e971da812d3c5d90c60e4d4 SUCCESS; Editor Core 48647234555 FAILURE. Neither result certifies the current candidate.
- git ls-remote for github.com still fails DNS resolution. Full checkout, whole-project typecheck/integration/Chromium, generated traceability gate and Wrangler dry-run remain unexecuted here. Do not fast-forward the auto-deploying production branch merely to obtain tests. No runtime source update, D1/R2 write, provider action, stage change or deployment.

Release next: reconcile with current head preserving both docs-only records; run complete gates and confirm cost eligibility before production ref update. Then confirm exact source deployment and independently scoped live Twitch acceptance. INT-011 / 77.44.7.D and complete chatbot remain OPEN / NOT CERTIFIED.
