# BR03 English human stream uptime variable

## Scope

Adds `stream.uptime_human_en`, derived from the same numeric `stream.uptime` value as the existing Hungarian `stream.uptime_human`. English output omits zero-valued units and uses singular/plural forms (`0 seconds`, `1 second`, `1 hour 1 minute 1 second`). Existing Hungarian output is retained through one shared formatter.

The value is available only from the same fresh, site/broadcaster-scoped live-stream evidence already used by the uptime variables. Private and managed commands keep the existing signed EventSub contradiction fence. Managed timers admit the variable through their existing stream-variable gate and final stream fence. The English variable cannot be supplied as a caller override.

The private and tenant command pickers include a no-code label and example. The English uptime preset uses the English variable. Timer pickers admit it only for timer configurations that are not offline-only. Portable import recognizes it but retains disabled-only target-local import behavior. No provider endpoint, permission, configuration, schema, database or cost behavior changed.

## Local verification

- Targeted compiler, context, private runtime, managed activation/runtime, timer capability/runtime, and portable-import tests: **216/216 passed**.
- Both affected admin browser files: **21/21 passed**. This includes command picker insert/preview, tenant command insert, live-only timer insert, and rejection from an offline-only timer.
- Full `npm run test:chatbot`: **561/561 Node tests and 157/157 browser tests passed**.
- `npm run typecheck`: passed.
- `npm run test:web013:migration-gate`: passed.
- `python3 tests/plan-contract.test.py`, `python3 scripts/build-feature-traceability.py --check`, `python3 scripts/check-canonical-plan.py`, and `python3 scripts/audit-active-plan-point.py`: passed after regenerating `docs/evidence/feature-traceability.json` for the touched public sources.
- Local `npx --no-install wrangler deploy --dry-run`: passed; no deployment was made.
- `node --check` for the changed browser scripts and `git diff --check`: passed.

## Release state

Runtime commit `d9b5c79be352e5dd4310faf17ec1a65b1fef03e9` is on `v2/foundation` and is the verified remote HEAD. All six exact push workflows completed successfully: F0 baseline checks `53231014691`, Editor Core Test `53231014682`, Twitch Integration Check `53231014707`, Canonical Creator Platform Plan `53231014676`, Canonical Plan Active Point Audit `53231014686`, and Production Worker source smoke `53231014701`. The Twitch workflow's separate explicit staging-deploy job was skipped as expected; the production Worker was released by the normal automatic Cloudflare deployment.

Cloudflare deployment `3998ccad-b5c6-4836-b0be-6f16e16707ab` is at 100% on Worker version `96420984-61b0-4694-8802-cb62f21094eb` (created `2027-01-02T01:42:39.9418Z`). Authenticated script readback contained `stream.uptime_human_en`. The exact-source smoke job `164843852692` reported HTTP 200 and matching public source SHA-256 checks. The official public Twitch page was freshly observed at `01:40 UTC` showing the correct `sanci9517` channel and `OFFLINE`; this was not an authenticated Helix/API check and no paid check was used. No owner command simulation is claimed.

Read-only production D1 counts before and after release were identical: 95 migrations, 48 pages, 822 editor revisions, 55 media rows, and 1,580 audit rows; latest migration remained `0143_editor_component_authored_breakpoint_history.sql`. Every query reported zero rows written. The release made no production database writes or provider calls.

This work is not owner-simulated acceptance and does not change D-06 or any physical-device/accessibility status. D-06 remains `OPEN / NOT CERTIFIED`.
