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

This patch is local on top of the exact current remote `v2/foundation` head `494c6f60cabc1706960fd7cf83131c2a1497290e`; it has not been committed or pushed, and no production Worker deployment was attempted. At 2027-01-02 01:40 UTC, a fresh unauthenticated browser visit to the official public `https://www.twitch.tv/sanci9517` page rendered the exact Sándor channel, the explicit `OFFLINE` state, and the previous Fortnite VOD. This was a direct public page observation, not an authenticated Helix/API check. No paid check was used. The previously authorized normal automatic release can proceed from this offline observation; owner command simulation remains pending.

Before release, SELECT-only production D1 counts were: 95 migrations, 48 pages, 822 editor revisions, 55 media rows, and 1,580 audit rows; latest migration remained `0143_editor_component_authored_breakpoint_history.sql`. Every query reported zero rows written. This patch makes no production database or provider calls.

This work is not owner-simulated acceptance and does not change D-06 or any physical-device/accessibility status.
