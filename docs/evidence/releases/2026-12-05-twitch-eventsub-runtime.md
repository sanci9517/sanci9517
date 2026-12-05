# Twitch EventSub runtime slice — 2026-12-05

## Release

- Runtime source commit: `b835fb5b86db1acfdbb930c24677ab93f5ea69df` (`feat(twitch): add signed EventSub webhook management`).
- The GitHub `v2/foundation` ref was advanced from `9f83ef0442348fcd6216e35eb595725e9d4a0826` with a non-forced fast-forward update.
- Cloudflare deployment `e00588e1-7b06-4b32-ab1c-209f3164206c` is assigned 100% traffic to Worker version `c4144260-ec46-4761-8090-91955dab75fe` (2026-12-05 21:02:25 UTC).
- Exact-source smoke workflow `47568762860` completed successfully for `b835fb5b86db1acfdbb930c24677ab93f5ea69df`: `/api/health` returned HTTP 200 and every checked public asset SHA-256 matched the source checkout. The first four public-asset attempts observed stale edge bytes; the final retry matched.

## Verification

- Local before-push checks: `npm run typecheck`; Twitch EventSub, signed-webhook, and migration-candidate tests; Twitch integration suite including Chromium browser coverage; feature-traceability generation/check (396 mappings); canonical-plan checks; plan-contract tests; active-plan-point audit; migration-safety gate; `git diff --check`; Wrangler `deploy:safe --dry-run`. All reported pass.
- Exact-SHA GitHub checks: Twitch Integration Check, Canonical Creator Platform Plan, and Canonical Plan Active Point Audit passed. Editor Core Test was still running at the last poll. F0 baseline checks failed only at WEB-013 test 37: the production-config contract had not been updated to allow the new non-secret `TWITCH_EVENTSUB_DELIVERY_READY` flag. The focused corrected contract test and `node scripts/web013-migration-safety-gate.mjs` then passed locally.
- A local full `npm run test:web013` retry could not complete because the workspace dependency install failed (`npm ci`: npm reported “Exit handler never called”); dependent packages (`entities`, `miniflare`) were consequently absent. This is not recorded as a passing full WEB-013 run.

## Production data and readiness

- The production D1 preflight before the runtime release used SELECT-only queries; it found no EventSub receipt table and no migration marker for candidate `0042`. Reported write count and changes were zero.
- Before applying `0042`, a fresh SELECT-only preflight verified the active `site-default` Twitch connection (`sanci9517`, broadcaster `1144260301`), absence of the EventSub table, and 24-hour D1 use of 46,690 rows read / 401 rows written / 9,255 queries. The documented free limits checked for this release are 5,000,000 reads/day, 100,000 writes/day, and 5 GB stored data; storage was 8,597,504 bytes.
- The exact-hash-pinned `scripts/pending/0042_twitch_eventsub_delivery_log.sql` (`d4695e09a366aa7b955fb608a16c984eddf7d0059743696fd87b9c502aee6578`) was applied statement by statement: one table and two indexes. D1 reported 3, 1, and 1 rows written for those DDL statements; the database grew to 8,617,984 bytes. Read-only postflight verified the exact table/index SQL, zero event rows, no foreign-key violations, and no existing site data changes. The DDL is now recorded in the applied manual migration ledger and removed from review-only candidates; it remains outside Wrangler's automatic migrations.
- A new 32-byte random `TWITCH_EVENTSUB_SECRET` was generated inside the Cloudflare tool and stored as a Worker secret; the value was not returned or written to repository files. Secret installation created deployment `0a4296d2-e709-487b-8bfa-1fa96353c41e`, version `727f72bd-9017-42d8-985e-9f41c037b636`, with 100% traffic. No Twitch subscription was created; the administrator can create one explicitly from Integrations.
- The exact-source smoke's HTTP 200 and asset SHA result was captured immediately after source commit `b835fb5b` was deployed and before the secret-only deployment. The current environment cannot make arbitrary outbound HTTP requests (the shell proxy is unavailable and the Cloudflare API wrapper rejects non-API URLs), so a separate post-secret health request was not performed. This limitation is not recorded as a pass.
- The canonical plan remains open at `77.44.7.D`; no Twitch-management, INT-011, D-06, or Visual Editor completion is claimed.

## Follow-up

The WEB-013 contract test now explicitly expects the non-secret EventSub readiness flag to remain in `wrangler.jsonc`. The migration registry, candidate list, safety gate and migration release contracts now describe the verified manual-only 0042 apply. These test/docs follow-ups and this evidence record use a `[skip ci]` commit; they do not require another Worker deployment.

Post-apply checks passed: the EventSub migration, Twitch site-migration, social-provider migration and WEB-013 activation contract tests passed (4/4); the migration safety gate passed; traceability regenerated and checked at 396 mappings; `git diff --check` passed.

The INT-011 work session was closed as partial: 4,525 measured seconds. Its machine record is `docs/evidence/dev-metrics/runs/2026-12-05/20261205200432-c0376008.json`; the interrupted predecessor is also preserved in the metrics archive.
